import { create, list, MAX_BYTES, MAX_SECONDS, TYPES } from "@/lib/real/server";
import { connection } from "next/server";

export async function GET() {
  await connection();
  const matches = await list();
  return Response.json(matches.map((m) => ({ id: m.id, fileName: m.fileName, teams: m.teams, duration: m.duration, status: m.status })));
}

const clean = (value: string | null, fallback: string) => (value ?? "").replace(/[^\p{L}\p{N} .'&/-]/gu, "").trim().slice(0, 40) || fallback;

/** The video is the raw request body, streamed to disk. */
export async function POST(request: Request) {
  const query = new URL(request.url).searchParams;
  const mime = request.headers.get("content-type")?.split(";")[0] ?? "";
  const duration = Number(query.get("duration"));
  if (!Object.hasOwn(TYPES, mime)) return Response.json({ error: "Use an MP4, WebM or MOV video." }, { status: 415 });
  if (!(duration >= 10)) return Response.json({ error: "The video's length could not be read." }, { status: 400 });
  if (duration > MAX_SECONDS) return Response.json({ error: `Use footage up to ${MAX_SECONDS / 60} minutes for now.` }, { status: 413 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES || !request.body) {
    return Response.json({ error: `Use a file under ${MAX_BYTES / 1024 / 1024} MB.` }, { status: 413 });
  }
  try {
    const match = await create(request.body, {
      fileName: clean(query.get("file"), "match"),
      mime,
      duration,
      teams: {
        a: { name: clean(query.get("a"), "Team A"), colour: clean(query.get("aColour"), "dark shirts") },
        b: { name: clean(query.get("b"), "Team B"), colour: clean(query.get("bColour"), "light shirts") },
      },
    });
    return Response.json(match, { status: 201 });
  } catch {
    return Response.json({ error: "The upload failed. Try again with a smaller file." }, { status: 400 });
  }
}
