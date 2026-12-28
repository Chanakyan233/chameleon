import { getHub } from "@/server/hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const hub = getHub();
  return Response.json({ rooms: hub.publicRooms(), online: hub.conns.size });
}
