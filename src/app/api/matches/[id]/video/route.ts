import { load, stream } from "@/lib/real/server";

/** Plays the stored video back, with byte ranges so the player can jump to any second. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const match = await load(id);
  if (!match) return new Response("Not found", { status: 404 });
  const headers = { "content-type": match.mime, "accept-ranges": "bytes", "cache-control": "private, no-store" };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (!range) return new Response(stream(match), { headers: { ...headers, "content-length": String(match.bytes) } });

  const start = range[1] ? Number(range[1]) : Math.max(0, match.bytes - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), match.bytes - 1) : match.bytes - 1;
  if (start > end || start >= match.bytes) return new Response(null, { status: 416, headers: { "content-range": `bytes */${match.bytes}` } });
  return new Response(stream(match, { start, end }), {
    status: 206,
    headers: { ...headers, "content-length": String(end - start + 1), "content-range": `bytes ${start}-${end}/${match.bytes}` },
  });
}
