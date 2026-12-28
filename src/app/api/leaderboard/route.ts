import { and, desc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { friendships, users } from "@/db/schema";
import { fail, userFromRequest } from "@/server/auth";
import { readStats } from "@/server/progress";
import { levelFromXp } from "@/shared/constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await userFromRequest(req);
  if (!me) return fail("Not signed in", 401);
  const q = new URL(req.url).searchParams;

  const playerId = Number(q.get("player"));
  if (playerId) {
    const [u] = await db.select().from(users).where(eq(users.id, playerId));
    if (!u) return fail("Player not found", 404);
    return Response.json({ player: { id: u.id, name: u.username, level: levelFromXp(u.xp), xp: u.xp, stats: readStats(u.stats), achievements: Object.keys(u.achievements) } });
  }

  const by = q.get("by");
  const column = by === "wins" ? users.wins : by === "catches" ? users.catches : by === "survivals" ? users.survivals : users.xp;
  let where;
  if (q.get("scope") === "friends") {
    const rows = await db
      .select()
      .from(friendships)
      .where(and(eq(friendships.status, "accepted"), or(eq(friendships.userId, me.id), eq(friendships.friendId, me.id))));
    where = inArray(users.id, [me.id, ...rows.map((r) => (r.userId === me.id ? r.friendId : r.userId))]);
  }
  const rows = await db.select().from(users).where(where).orderBy(desc(column), users.id).limit(50);
  return Response.json({
    rows: rows.map((u) => ({ id: u.id, name: u.username, level: levelFromXp(u.xp), xp: u.xp, wins: u.wins, catches: u.catches, survivals: u.survivals })),
  });
}
