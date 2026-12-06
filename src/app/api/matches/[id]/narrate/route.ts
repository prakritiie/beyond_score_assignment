/**
 * Wording for a story or catch-up built from real footage.
 * The browser sends only a cutoff and what to describe. This server loads the analysis itself,
 * drops every window that ends after the cutoff, and only then builds the facts the model sees.
 */
import { askGemini } from "@/lib/gemini-text";
import { parseDraft, problemsWith } from "@/lib/guard";
import { factsOf, gateReviews, gateWindows, recapOf, storyOf, viewAt, type RecapLengthId, type Side } from "@/lib/real/analysis";
import { load } from "@/lib/real/server";

const MODELS = [...new Set([process.env.GEMINI_MODEL || "gemini-3.5-flash-lite", "gemini-3.5-flash-lite"])];
const cache = new Map<string, string>();

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const match = await load(id);
  const cutoff = Number(body?.cutoff);
  if (!match || !Number.isFinite(cutoff) || cutoff < 1) return Response.json({ error: "Nothing to describe" }, { status: 400 });

  const side: Side = body?.side === "b" ? "b" : "a";
  const shirt = Number.isInteger(body?.shirt) ? (body.shirt as number) : null;
  const length: RecapLengthId = body?.length === "short" || body?.length === "full" ? body.length : "medium";
  const names = { a: match.teams.a.name, b: match.teams.b.name };

  // The gate: nothing after the cutoff exists beyond this line.
  const view = viewAt(gateWindows(match.windows, cutoff), cutoff, gateReviews(match.reviews, cutoff));

  let facts: string, fallback: string, task: string, maxLength: number;
  if (body?.kind === "recap") {
    const recap = recapOf(view, length, names, { side, shirt });
    facts = factsOf(recap);
    fallback = recap.summary;
    task = `Write a catch-up for a fan who has just arrived, in ${length === "short" ? "two short sentences" : length === "medium" ? "three sentences" : "four or five sentences"}. Describe nothing beyond these facts, do not predict, and do not say what happened after the stated point.`;
    maxLength = length === "short" ? 320 : length === "medium" ? 460 : 700;
  } else if (body?.kind === "story") {
    const story = storyOf(view, side, shirt, names);
    if (!story.beats.length) return Response.json({ text: story.title, source: "written" });
    facts = factsOf(story);
    fallback = `${story.title}.`;
    task = "In at most two short sentences, tell this match so far. Shirt numbers were read by an AI and may be wrong, so never give a player a name. Never link two facts with words such as after, since, because or which led to.";
    maxLength = 340;
  } else return Response.json({ error: "Nothing to describe" }, { status: 400 });

  const written = { text: fallback, source: "written" as const };
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json(written);

  const cacheKey = `${id}:${facts}`;
  const hit = cache.get(cacheKey);
  if (hit) return Response.json({ text: hit, source: "ai" });

  const system = [
    "You are the analyst voice of a football app. Plain, warm and precise; no hype and no emojis.",
    "Use only the FACTS. Never add a name, number, cause, event or statistic that is not in them.",
    "Copy numbers exactly.",
    task,
    'Reply with JSON only: {"text": "..."}.',
  ].join(" ");

  for (const model of MODELS) {
    try {
      const text = parseDraft(await askGemini(key, model, system, facts));
      const problems = text ? problemsWith(text, facts, { maxLength }) : ["unreadable reply"];
      if (text && !problems.length) {
        cache.set(cacheKey, text);
        return Response.json({ text, source: "ai" });
      }
      console.warn(`[narrate] rejected: ${problems.join(", ")}`);
    } catch (error) {
      console.warn(`[narrate] ${model} failed:`, error instanceof Error ? error.message : error);
    }
  }
  return Response.json(written);
}
