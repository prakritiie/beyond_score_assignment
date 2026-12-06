import { load, start } from "@/lib/real/server";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return Response.json({ error: "Add GEMINI_API_KEY to .env.local and restart the server." }, { status: 503 });
  if (!(await load(id))) return Response.json({ error: "No such match" }, { status: 404 });
  start(id, key);
  return Response.json({ started: true }, { status: 202 });
}
