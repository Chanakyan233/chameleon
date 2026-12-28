import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { mapFavourites, mapRatings, maps, reports, users } from "@/db/schema";
import { fail, userFromRequest, type User } from "@/server/auth";
import { isModerator } from "@/server/me";
import { evaluateAchievements, readStats } from "@/server/progress";
import { levelFromXp } from "@/shared/constants";
import { sanitizeCustomMap } from "@/shared/maps";

export const dynamic = "force-dynamic";

const cleanName = (s: unknown) =>
  String(s ?? "")
    .replace(/[<>]/g, "")
    .replace(/\b(fuck|shit|bitch|cunt|nigg\w*|faggot)\w*/gi, "***")
    .trim()
    .slice(0, 40) || "Untitled map";

async function listing(user: User, ids?: number[], mineOnly = false) {
  if (ids && !ids.length) return [];
  const rows = await db
    .select({
      id: maps.id,
      name: maps.name,
      ownerId: maps.ownerId,
      owner: users.username,
      published: maps.published,
      hidden: maps.hidden,
      plays: maps.plays,
      rating: sql<number>`coalesce((select avg(stars) from map_ratings r where r.map_id = maps.id), 0)::float`,
      ratings: sql<number>`(select count(*) from map_ratings r where r.map_id = maps.id)::int`,
      mine: sql<number>`coalesce((select stars from map_ratings r where r.map_id = maps.id and r.user_id = ${user.id}), 0)::int`,
      favourite: sql<boolean>`exists(select 1 from map_favourites f where f.map_id = maps.id and f.user_id = ${user.id})`,
      reports: sql<number>`(select count(distinct reporter_id) from reports p where p.map_id = maps.id)::int`,
    })
    .from(maps)
    .innerJoin(users, eq(maps.ownerId, users.id))
    .where(ids ? inArray(maps.id, ids) : mineOnly ? eq(maps.ownerId, user.id) : and(eq(maps.published, true), eq(maps.hidden, false)))
    .orderBy(desc(maps.plays), desc(maps.updatedAt))
    .limit(60);
  return rows;
}

export async function GET(req: Request) {
  const me = await userFromRequest(req);
  if (!me) return fail("Not signed in", 401);
  const q = new URL(req.url).searchParams;
  const id = Number(q.get("id"));
  if (id) {
    const [m] = await db.select().from(maps).where(eq(maps.id, id));
    if (!m || (m.ownerId !== me.id && (!m.published || m.hidden) && !isModerator(me))) return fail("Map not available", 404);
    return Response.json({ map: { id: m.id, name: m.name, ownerId: m.ownerId, published: m.published, data: sanitizeCustomMap(m.data) } });
  }
  const view = q.get("view");
  if (view === "mine") return Response.json({ maps: await listing(me, undefined, true) });
  if (view === "favourites") {
    const fav = await db.select().from(mapFavourites).where(eq(mapFavourites.userId, me.id));
    return Response.json({ maps: (await listing(me, fav.map((f) => f.mapId))).filter((m) => (m.published && !m.hidden) || m.ownerId === me.id) });
  }
  if (view === "moderation") {
    if (!isModerator(me)) return fail("Moderators only", 403);
    const rep = await db.select({ mapId: reports.mapId }).from(reports);
    return Response.json({ maps: await listing(me, [...new Set(rep.map((r) => r.mapId).filter((x): x is number => !!x))]) });
  }
  return Response.json({ maps: await listing(me) });
}

export async function POST(req: Request) {
  const me = await userFromRequest(req);
  if (!me) return fail("Not signed in", 401);
  const text = await req.text();
  if (text.length > 200_000) return fail("Map is too large.");
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return fail("Bad request");
  }
  const id = Number(body.id) || 0;
  const [existing] = id ? await db.select().from(maps).where(eq(maps.id, id)) : [];
  if (id && !existing) return fail("Map not found", 404);
  const owned = existing?.ownerId === me.id;

  switch (body.action) {
    case "save": {
      const data = sanitizeCustomMap(body.data);
      if (!data) return fail("Invalid map data.");
      const name = cleanName(body.name);
      if (existing && owned) {
        await db.update(maps).set({ name, data, updatedAt: new Date() }).where(eq(maps.id, id));
        return Response.json({ id });
      }
      const count = await db.select({ id: maps.id }).from(maps).where(eq(maps.ownerId, me.id));
      if (count.length >= 30) return fail("You've reached the 30 map limit.");
      const [row] = await db.insert(maps).values({ ownerId: me.id, name, data }).returning();
      return Response.json({ id: row.id });
    }
    case "publish": {
      if (!owned) return fail("Not your map.", 403);
      const published = !!body.published;
      await db.update(maps).set({ published }).where(eq(maps.id, id));
      if (published && !existing.published) {
        const stats = readStats(me.stats);
        stats.published += 1;
        const achievements = { ...me.achievements };
        const { coins } = evaluateAchievements(stats, levelFromXp(me.xp), achievements);
        await db
          .update(users)
          .set({ stats: stats as unknown as Record<string, unknown>, achievements, coins: me.coins + coins })
          .where(eq(users.id, me.id));
      }
      return Response.json({ ok: true });
    }
    case "delete":
      if (!owned && !isModerator(me)) return fail("Not your map.", 403);
      await db.delete(maps).where(eq(maps.id, id));
      return Response.json({ ok: true });
    case "rate": {
      const stars = Math.round(Number(body.stars));
      if (!existing || owned || !(stars >= 1 && stars <= 5)) return fail(owned ? "You can't rate your own map." : "Bad rating.");
      await db
        .insert(mapRatings)
        .values({ mapId: id, userId: me.id, stars })
        .onConflictDoUpdate({ target: [mapRatings.mapId, mapRatings.userId], set: { stars } });
      return Response.json({ ok: true });
    }
    case "favourite":
      if (!existing) return fail("Map not found", 404);
      if (body.on) await db.insert(mapFavourites).values({ mapId: id, userId: me.id }).onConflictDoNothing();
      else await db.delete(mapFavourites).where(and(eq(mapFavourites.mapId, id), eq(mapFavourites.userId, me.id)));
      return Response.json({ ok: true });
    case "report": {
      if (!existing) return fail("Map not found", 404);
      await db.insert(reports).values({ reporterId: me.id, mapId: id, reason: String(body.reason ?? "Inappropriate").slice(0, 300) });
      const all = await db.select().from(reports).where(eq(reports.mapId, id));
      // Community moderation: three distinct reporters hide the map pending review.
      if (new Set(all.map((r) => r.reporterId)).size >= 3) await db.update(maps).set({ hidden: true }).where(eq(maps.id, id));
      return Response.json({ ok: true });
    }
    case "moderate": {
      if (!isModerator(me) || !existing) return fail("Moderators only", 403);
      await db.update(maps).set({ hidden: !!body.hidden }).where(eq(maps.id, id));
      if (!body.hidden) await db.delete(reports).where(eq(reports.mapId, id));
      return Response.json({ ok: true });
    }
  }
  return fail("Unknown action");
}
