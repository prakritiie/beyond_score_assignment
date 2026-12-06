import { gateReviews, gateWindows } from "@/lib/real/analysis";
import { isRunning, load, remove, update } from "@/lib/real/server";

type Context = { params: Promise<{ id: string }> };
const missing = () => Response.json({ error: "No such match" }, { status: 404 });

/** The browser gets the match without Google's file handle. */
export async function GET(request: Request, { params }: Context) {
  const { id } = await params;
  // A viewer with a spoiler lock gets the match with everything after the cutoff stripped out here, on the server.
  const upTo = Number(new URL(request.url).searchParams.get("upTo"));
  const match = await load(id);
  if (!match) return missing();
  const stalled = (match.status === "analysing" || match.status === "preparing") && !isRunning(id);
  const gated = Number.isFinite(upTo) && upTo > 0 ? { windows: gateWindows(match.windows, upTo), reviews: gateReviews(match.reviews, upTo) } : {};
  return Response.json({ ...match, ...gated, remote: undefined, ...(stalled ? { status: "paused", message: "Analysis was interrupted. Resume to continue." } : {}) });
}

/** The user's own check of an event: confirmed, rejected, or back to unreviewed. */
export async function PATCH(request: Request, { params }: Context) {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (typeof body?.event !== "string" || body.event.length > 60) return Response.json({ error: "No event" }, { status: 400 });
  const match = await update(id, (m) => {
    if (body.review === "confirmed" || body.review === "rejected") m.reviews[body.event] = body.review;
    else delete m.reviews[body.event];
  });
  return match ? Response.json({ reviews: match.reviews }) : missing();
}

export async function DELETE(_request: Request, { params }: Context) {
  const { id } = await params;
  await remove(id);
  return new Response(null, { status: 204 });
}
