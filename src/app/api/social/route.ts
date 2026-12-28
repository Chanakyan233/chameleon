import { and, eq, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { friendships, relations, reports, users } from "@/db/schema";
import { fail, userFromRequest } from "@/server/auth";
import { getHub } from "@/server/hub";
import { areFriends, evaluateAchievements, readStats } from "@/server/progress";
import { levelFromXp } from "@/shared/constants";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const pair = (a: number, b: number) => or(and(eq(friendships.userId, a), eq(friendships.friendId, b)), and(eq(friendships.userId, b), eq(friendships.friendId, a)));

export async function GET(req: Request) {
  const me = await userFromRequest(req);
  if (!me) return fail("Not signed in", 401);
  const rows = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.userId, me.id), eq(friendships.friendId, me.id)));
  const rel = await db.select().from(relations).where(eq(relations.userId, me.id));
  const ids = [...new Set([...rows.map((r) => (r.userId === me.id ? r.friendId : r.userId)), ...rel.map((r) => r.targetId)])];
  const people = ids.length ? await db.select({ id: users.id, username: users.username, xp: users.xp }).from(users).where(inArray(users.id, ids)) : [];
  const hub = getHub();
  const info = (id: number) => {
    const p = people.find((x) => x.id === id);
    return { id, name: p?.username ?? "?", level: levelFromXp(p?.xp ?? 0), presence: hub.presence(id) };
  };
  return Response.json({
    friends: rows.filter((r) => r.status === "accepted").map((r) => info(r.userId === me.id ? r.friendId : r.userId)),
    incoming: rows.filter((r) => r.status === "pending" && r.friendId === me.id).map((r) => info(r.userId)),
    outgoing: rows.filter((r) => r.status === "pending" && r.userId === me.id).map((r) => info(r.friendId)),
    blocked: rel.filter((r) => r.kind === "block").map((r) => info(r.targetId)),
    muted: rel.filter((r) => r.kind === "mute").map((r) => info(r.targetId)),
  });
}

async function befriended(id: number) {
  const [u] = await db.select().from(users).where(eq(users.id, id));
  if (!u) return;
  const stats = readStats(u.stats);
  stats.friends += 1;
  const achievements = { ...u.achievements };
  const { coins } = evaluateAchievements(stats, levelFromXp(u.xp), achievements);
  await db
    .update(users)
    .set({ stats: stats as unknown as Record<string, unknown>, achievements, coins: u.coins + coins })
    .where(eq(users.id, id));
}

export async function POST(req: Request) {
  const me = await userFromRequest(req);
  if (!me) return fail("Not signed in", 401);
  const body = (await req.json().catch(() => ({}))) as { action?: string; id?: number; username?: string; reason?: string };
  let id = Number(body.id) || 0;
  if (!id && body.username) {
    const [u] = await db
      .select()
      .from(users)
      .where(sql`lower(${users.username}) = ${String(body.username).trim().toLowerCase()}`);
    if (!u) return fail("No player with that name.");
    id = u.id;
  }
  if (!id || id === me.id) return fail("Pick another player.");
  const [target] = await db.select().from(users).where(eq(users.id, id));
  if (!target) return fail("Player not found.");

  switch (body.action) {
    case "request": {
      if (await areFriends(me.id, id)) return fail("You're already friends.");
      const blocked = await db
        .select()
        .from(relations)
        .where(and(eq(relations.kind, "block"), or(and(eq(relations.userId, id), eq(relations.targetId, me.id)), and(eq(relations.userId, me.id), eq(relations.targetId, id)))));
      if (blocked.length) return fail("Can't send a request to this player.");
      const [existing] = await db.select().from(friendships).where(pair(me.id, id));
      if (existing && existing.userId === id) {
        await db.update(friendships).set({ status: "accepted" }).where(pair(me.id, id));
        await Promise.all([befriended(me.id), befriended(id)]);
        return Response.json({ message: `You and ${target.username} are now friends!` });
      }
      await db.insert(friendships).values({ userId: me.id, friendId: id }).onConflictDoNothing();
      return Response.json({ message: `Friend request sent to ${target.username}.` });
    }
    case "accept": {
      const updated = await db
        .update(friendships)
        .set({ status: "accepted" })
        .where(and(eq(friendships.userId, id), eq(friendships.friendId, me.id), eq(friendships.status, "pending")))
        .returning();
      if (!updated.length) return fail("No pending request.");
      await Promise.all([befriended(me.id), befriended(id)]);
      return Response.json({ message: "Friend added!" });
    }
    case "decline":
    case "remove":
      await db.delete(friendships).where(pair(me.id, id));
      return Response.json({ message: "Removed." });
    case "block":
    case "mute": {
      await db.insert(relations).values({ userId: me.id, targetId: id, kind: body.action }).onConflictDoNothing();
      if (body.action === "block") {
        await db.delete(friendships).where(pair(me.id, id));
        getHub().roomOf(me.id)?.members.get(me.id)?.blocked.add(id);
      }
      return Response.json({ message: `${target.username} ${body.action === "block" ? "blocked" : "muted"}.` });
    }
    case "unblock":
    case "unmute": {
      const kind = body.action === "unblock" ? "block" : "mute";
      await db.delete(relations).where(and(eq(relations.userId, me.id), eq(relations.targetId, id), eq(relations.kind, kind)));
      if (kind === "block") getHub().roomOf(me.id)?.members.get(me.id)?.blocked.delete(id);
      return Response.json({ message: "Done." });
    }
    case "report": {
      const reason = String(body.reason ?? "").trim().slice(0, 300) || "Unspecified";
      await db.insert(reports).values({ reporterId: me.id, targetUserId: id, reason });
      return Response.json({ message: "Thanks — your report was recorded." });
    }
  }
  return fail("Unknown action");
}
