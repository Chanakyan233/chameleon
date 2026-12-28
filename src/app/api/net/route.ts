import { installWs } from "@/server/ws";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  installWs();
  return Response.json({ ok: true });
}
