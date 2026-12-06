/**
 * Asks Gemini to tell the story of facts this server worked out itself.
 * The browser sends only what to describe and a minute; events after that minute
 * are dropped before anything is written, so the model never sees them.
 */

import { changeText, figure, FULL_TIME, playerStory, recap, whatChanged, type RecapLength, type TeamId } from "@/lib/engine";
import { FEED } from "@/lib/feed";
import { parseDraft, problemsWith } from "@/lib/guard";

const MODELS = [...new Set([process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"])];
const cache = new Map<string, string>();

type Job = { facts: string; fallback: string; task: string; maxLength: number; mustHedge?: boolean };

function jobFor(kind: string, minute: number, team: TeamId, number: number, length: RecapLength): Job | null {
  if (kind === "change") {
    const insight = whatChanged(FEED, minute);
    if (insight.kind !== "change") return null;
    const { change } = insight;
    const reading = changeText(FEED, change);
    const rows = change.signals.map((s) => `- ${s.label}: ${change.before.label.toLowerCase()} ${figure(s, s.before)}, ${change.after.label.toLowerCase()} ${figure(s, s.after)}${s.fired ? " (notable)" : ""}`);
    return {
      facts: `Minute: ${minute}\n${rows.join("\n")}\nOur reading: ${reading}`,
      fallback: reading,
      task: "In at most two sentences, explain how these notable changes could be connected and why it matters. This is an interpretation, so use a word such as probably, likely or may.",
      maxLength: 420,
      mustHedge: true,
    };
  }
  if (kind === "story") {
    const story = playerStory(FEED, minute, team, number);
    if (!story.beats.length) return null;
    const stats = story.stats.map((s) => `${s.value} ${s.label}`).join(", ");
    return {
      facts: `Player: ${story.player.name} of ${FEED.teams[team].name}\nUp to minute ${minute}: ${stats}\n${story.beats.map((b) => `- ${b.when} ${b.tag}: ${b.text}`).join("\n")}`,
      fallback: `${story.title}.`,
      task: "In at most two short sentences, tell this player's match so far. Totals cover the whole spell: never link two facts with words such as after, since, because or which led to.",
      maxLength: 340,
    };
  }
  if (kind === "recap") {
    const r = recap(FEED, minute, length, { team, number });
    return {
      facts: [`Up to ${r.when}: ${r.headline}`, r.summary, ...r.sections.flatMap((s) => [s.title, ...s.lines])].join("\n"),
      fallback: r.summary,
      task: `Write a catch-up for a fan who has just arrived, in ${length === "short" ? "two short sentences" : length === "medium" ? "three sentences" : "four or five sentences"}. Describe nothing beyond these facts and do not predict.`,
      maxLength: length === "short" ? 320 : length === "medium" ? 460 : 700,
    };
  }
  return null;
}

async function ask(key: string, model: string, system: string, facts: string) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: `FACTS:\n${facts}` }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.6 },
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`model returned ${res.status}`);
  const data = await res.json();
  return String(data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const minute = Math.floor(Number(body?.minute));
  const team: TeamId = body?.team === "B" ? "B" : "F";
  const number = Number(body?.number);
  const length: RecapLength = body?.length === "short" || body?.length === "full" ? body.length : "medium";
  const known = FEED.teams[team].players.some((p) => p.number === number);
  const job = minute >= 1 && minute <= FULL_TIME && known ? jobFor(String(body?.kind), minute, team, number, length) : null;
  if (!job) return Response.json({ error: "Nothing to describe" }, { status: 400 });

  const written = { text: job.fallback, source: "written" as const };
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json(written);

  const cacheKey = `${body.kind}:${minute}:${team}:${number}:${length}`;
  const hit = cache.get(cacheKey);
  if (hit) return Response.json({ text: hit, source: "ai" });

  const system = [
    "You are the analyst voice of a football app. Plain, warm and precise; no hype and no emojis.",
    "Use only the FACTS. Never add a name, number, cause, event or statistic that is not in them.",
    "Copy numbers exactly.",
    job.task,
    'Reply with JSON only: {"text": "..."}.',
  ].join(" ");

  for (const model of MODELS) {
    try {
      const text = parseDraft(await ask(key, model, system, job.facts));
      const problems = text ? problemsWith(text, job.facts, job) : ["unreadable reply"];
      if (text && !problems.length) {
        cache.set(cacheKey, text);
        return Response.json({ text, source: "ai" });
      }
      console.warn(`[narrate] ${cacheKey} rejected: ${problems.join(", ")}`);
    } catch (error) {
      console.warn(`[narrate] ${model} failed:`, error instanceof Error ? error.message : error);
    }
  }
  return Response.json(written);
}
