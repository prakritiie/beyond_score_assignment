/**
 * Server only. Stores uploaded matches on this machine and analyses them window by window.
 *
 * Why a local job store: a long video cannot be analysed inside one web request, and results
 * must survive a page reload. This assumes one long-running Node server (npm run dev / start);
 * it would not work on serverless hosting.
 */

import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { EVENT_TYPES, normalise, planWindows, timecode, type Review, type Window } from "./analysis";

export type Sheet = { name: string; colour: string };

export type Match = {
  id: string;
  createdAt: number;
  fileName: string;
  mime: string;
  bytes: number;
  duration: number;
  teams: { a: Sheet; b: Sheet };
  status: "uploaded" | "preparing" | "analysing" | "paused" | "done";
  message: string;
  windows: Window[];
  reviews: Record<string, Review>;
  remote?: { name: string; uri: string; uploadedAt: number };
};

export const MAX_BYTES = 600 * 1024 * 1024;
export const MAX_SECONDS = 25 * 60;
export const TYPES: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

/** Busy or out of quota hands over to the next. Lighter models are left out: their timestamps were unusable in testing. */
const MODELS = [...new Set([process.env.GEMINI_VIDEO_MODEL || "gemini-3.6-flash", "gemini-3.8-flash"])];
const BASE = "https://generativelanguage.googleapis.com";

const ROOT = path.join(process.cwd(), "data", "matches");
const validId = (id: string) => /^[a-f0-9]{12}$/.test(id);
const folder = (id: string) => path.join(ROOT, id);

export const videoPath = (match: Match) => path.join(folder(match.id), `video.${TYPES[match.mime]}`);

export async function load(id: string): Promise<Match | null> {
  if (!validId(id)) return null;
  try {
    return JSON.parse(await fs.readFile(path.join(folder(id), "match.json"), "utf8")) as Match;
  } catch {
    return null;
  }
}

// One write at a time per match, so a review cannot overwrite a finished window.
const queues = new Map<string, Promise<unknown>>();

export function update(id: string, change: (match: Match) => void): Promise<Match | null> {
  const next = (queues.get(id) ?? Promise.resolve()).then(async () => {
    const match = await load(id);
    if (!match) return null;
    change(match);
    const file = path.join(folder(id), "match.json");
    await fs.writeFile(`${file}.tmp`, JSON.stringify(match));
    await fs.rename(`${file}.tmp`, file);
    return match;
  });
  queues.set(id, next.catch(() => null));
  return next;
}

export async function list(): Promise<Match[]> {
  const ids = await fs.readdir(ROOT).catch(() => [] as string[]);
  const matches = await Promise.all(ids.map(load));
  return matches.filter((m): m is Match => Boolean(m)).sort((a, b) => b.createdAt - a.createdAt);
}

export async function create(body: ReadableStream<Uint8Array>, info: Pick<Match, "fileName" | "mime" | "duration" | "teams">): Promise<Match> {
  const id = randomBytes(6).toString("hex");
  const match: Match = { ...info, id, createdAt: Date.now(), bytes: 0, status: "uploaded", message: "Uploaded.", windows: planWindows(info.duration), reviews: {} };
  await fs.mkdir(folder(id), { recursive: true });
  try {
    let size = 0;
    await pipeline(
      Readable.fromWeb(body as Parameters<typeof Readable.fromWeb>[0]),
      async function* (source) {
        for await (const chunk of source) {
          size += chunk.length;
          if (size > MAX_BYTES) throw new Error("too large");
          yield chunk;
        }
      },
      createWriteStream(videoPath(match)),
    );
    match.bytes = size;
    if (!size) throw new Error("empty");
    await fs.writeFile(path.join(folder(id), "match.json"), JSON.stringify(match));
    return match;
  } catch (error) {
    await fs.rm(folder(id), { recursive: true, force: true });
    throw error;
  }
}

export async function remove(id: string) {
  if (validId(id)) await fs.rm(folder(id), { recursive: true, force: true });
}

export const stream = (match: Match, range?: { start: number; end: number }) => Readable.toWeb(createReadStream(videoPath(match), range)) as ReadableStream<Uint8Array>;

class GeminiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function google(url: string, init: RequestInit & { headers: Record<string, string> }) {
  const res = await fetch(url, init);
  if (res.ok) return res;
  const detail = await res.json().catch(() => null);
  throw new GeminiError(detail?.error?.message ?? res.statusText, res.status);
}

/** Sends the video to Google once. Files there expire after 48 hours. */
async function ensureRemote(key: string, match: Match) {
  if (match.remote && Date.now() - match.remote.uploadedAt < 40 * 3600_000) return match.remote;
  const start = await google(`${BASE}/upload/v1beta/files`, {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "content-type": "application/json",
      "x-goog-upload-protocol": "resumable",
      "x-goog-upload-command": "start",
      "x-goog-upload-header-content-length": String(match.bytes),
      "x-goog-upload-header-content-type": match.mime,
    },
    body: JSON.stringify({ file: { display_name: match.id } }),
  });
  const target = start.headers.get("x-goog-upload-url");
  if (!target) throw new GeminiError("The upload was not accepted.", 502);
  const sent = await google(target, {
    method: "POST",
    headers: { "x-goog-upload-offset": "0", "x-goog-upload-command": "upload, finalize" },
    body: await fs.readFile(videoPath(match)),
  });
  let file = (await sent.json()).file as { name: string; uri: string; state: string };
  for (let tries = 0; file.state === "PROCESSING" && tries < 150; tries++) {
    await new Promise((done) => setTimeout(done, 3000));
    file = await (await google(`${BASE}/v1beta/${file.name}`, { headers: { "x-goog-api-key": key } })).json();
  }
  if (file.state !== "ACTIVE") throw new GeminiError("Google could not process this video.", 502);
  const remote = { name: file.name, uri: file.uri, uploadedAt: Date.now() };
  await update(match.id, (m) => (m.remote = remote));
  return remote;
}

function prompt(match: Match, window: Window) {
  const { a, b } = match.teams;
  return [
    `You are logging footage of a football match, from ${timecode(window.from)} to ${timecode(window.to)} of the video.`,
    `Team A is ${a.name}, wearing ${a.colour}. Team B is ${b.name}, wearing ${b.colour}.`,
    "Report only what is visible. If unsure, leave it out or mark confidence low. Never guess names.",
    "All times are positions in the video as MM:SS (not the match clock).",
    'scoreboard: every time the on-screen score graphic is readable and has changed, plus once near the start and once near the end. a is Team A\'s score, b is Team B\'s. clock is the match clock shown; half is "1st" or "2nd" if shown. Empty if there is no graphic.',
    `events: types ${EVENT_TYPES.join(", ")}. team is the side doing it (for a foul, the side that fouled), "unknown" if unclear. shirt only if that player's number is clearly readable, else null.`,
    "Set replay true for slow motion, a repeat from another angle, or anything already shown. Report goal only if the ball goes in or players clearly celebrate it.",
    'play: consecutive stretches of live, real-time play only (no replays, crowd shots or stoppages). team is the side with the ball. third is where the ball is from that side\'s point of view: "defensive", "middle" or "attacking". channel is "left", "centre" or "right" from that side\'s point of view while facing the goal it attacks, or "unknown".',
  ].join("\n");
}

const object = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties) });
const text = { type: "string" };
const SCHEMA = object({
  scoreboard: { type: "array", items: object({ time: text, clock: text, half: text, a: { type: "integer" }, b: { type: "integer" } }) },
  events: {
    type: "array",
    items: object({
      time: text,
      type: { type: "string", enum: [...EVENT_TYPES] },
      team: { type: "string", enum: ["A", "B", "unknown"] },
      shirt: { type: ["integer", "null"] },
      replay: { type: "boolean" },
      confidence: { type: "string", enum: ["high", "medium", "low"] },
      seen: text,
    }),
  },
  play: {
    type: "array",
    items: object({
      from: text,
      to: text,
      team: { type: "string", enum: ["A", "B"] },
      third: { type: "string", enum: ["defensive", "middle", "attacking"] },
      channel: { type: "string", enum: ["left", "centre", "right", "unknown"] },
    }),
  },
});

/** The model receives only this window's slice of the video, so it cannot know what comes later. */
async function watch(key: string, model: string, match: Match, uri: string, window: Window) {
  const res = await google(`${BASE}/v1beta/interactions`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      input: [
        { type: "video", uri, mime_type: match.mime, processing: { type: "static", fps: 2, start_offset: `${window.from}s`, end_offset: `${window.to}s` } },
        { type: "text", text: prompt(match, window) },
      ],
      response_format: { type: "text", mime_type: "application/json", schema: SCHEMA },
    }),
    signal: AbortSignal.timeout(180_000),
  });
  const data = (await res.json()) as { steps?: { type?: string; content?: { text?: string }[] }[] };
  const reply = (data.steps ?? [])
    .filter((s) => s.type === "model_output")
    .flatMap((s) => s.content ?? [])
    .map((c) => c.text ?? "")
    .join("");
  const parsed = normalise(window, JSON.parse(reply.replace(/^\s*```(?:json)?|```\s*$/g, "")));
  if (!parsed) throw new GeminiError("The reply was not in the expected shape.", 502);
  return parsed;
}

async function analyseWindow(key: string, match: Match, uri: string, window: Window) {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    for (const model of MODELS) {
      try {
        return { ...(await watch(key, model, match, uri, window)), model };
      } catch (error) {
        last = error;
        console.warn(`[analyse] ${match.id} ${window.from}s ${model}:`, error instanceof Error ? error.message : error);
      }
    }
    await new Promise((done) => setTimeout(done, 15_000));
  }
  throw last;
}

// Survives hot reloads in development, so a job is never started twice.
const running: Set<string> = ((globalThis as { analysing?: Set<string> }).analysing ??= new Set());
export const isRunning = (id: string) => running.has(id);

/** Starts (or resumes) analysis and returns at once. Finished windows are never sent again. */
export function start(id: string, key: string) {
  if (running.has(id)) return;
  running.add(id);
  void (async () => {
    try {
      let match = await update(id, (m) => Object.assign(m, { status: "preparing", message: "Sending the video to Google Gemini…" }));
      if (!match) return;
      const remote = await ensureRemote(key, match);
      let failures = 0;
      for (let i = 0; i < match.windows.length; i++) {
        if (match.windows[i].state === "done") continue;
        const window = match.windows[i];
        match = await update(id, (m) => Object.assign(m, { status: "analysing", message: `Watching ${timecode(window.from)} to ${timecode(window.to)}` }));
        if (!match) return; // deleted while running
        try {
          const result = await analyseWindow(key, match, remote.uri, window);
          match = await update(id, (m) => (m.windows[i] = { from: window.from, to: window.to, state: "done", ...result }));
          failures = 0;
        } catch (error) {
          const status = error instanceof GeminiError ? error.status : 0;
          const message = status === 429 ? "The free Gemini limit is used up. Resume after it resets." : status === 503 ? "Gemini is busy. Resume in a few minutes." : "This part could not be analysed.";
          match = await update(id, (m) => (m.windows[i] = { ...window, state: "failed", error: message }));
          // No point hammering a limit or an outage.
          if (status === 429 || ++failures >= 3) {
            await update(id, (m) => Object.assign(m, { status: "paused", message }));
            return;
          }
        }
        if (!match) return;
      }
      const missed = match.windows.filter((w) => w.state !== "done").length;
      await update(id, (m) => Object.assign(m, missed ? { status: "paused", message: `${missed} part(s) still need analysing.` } : { status: "done", message: "Analysis complete." }));
    } catch (error) {
      console.warn(`[analyse] ${id} stopped:`, error instanceof Error ? error.message : error);
      const status = error instanceof GeminiError ? error.status : 0;
      await update(id, (m) => Object.assign(m, { status: "paused", message: status === 429 ? "The free Gemini limit is used up. Resume after it resets." : "Analysis stopped. Check your connection and key, then resume." }));
    } finally {
      running.delete(id);
    }
  })();
}
