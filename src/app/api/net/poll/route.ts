import { fail, userFromRequest } from "@/server/auth";
import { PollConn, getHub } from "@/server/hub";
import type { C2S } from "@/shared/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** HTTP fallback transport for networks and proxies that block WebSockets. */
export async function POST(req: Request) {
  const user = await userFromRequest(req);
  if (!user) return fail("Not signed in", 401);
  const body = (await req.json().catch(() => null)) as { sid?: string; msgs?: C2S[] } | null;
  if (!body?.sid) return fail("Bad request");
  const hub = getHub();
  if (hub.revoked.has(body.sid)) return Response.json({ msgs: [], replaced: true });
  let conn = hub.conns.get(user.id) as PollConn | undefined;
  if (!conn || conn.sid !== body.sid) {
      conn = new PollConn(body.sid);
    hub.attach(user.id, user.username, conn);
  }
  conn.lastPoll = Date.now();
  for (const msg of (body.msgs ?? []).slice(0, 100)) await hub.receive(user.id, msg);
  return Response.json({ msgs: conn.drain() });
}
