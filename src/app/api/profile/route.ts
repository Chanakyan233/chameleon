import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { matchPlayers, users, type SaveData } from "@/db/schema";
import { fail, userFromRequest, type User } from "@/server/auth";
import { mePayload } from "@/server/me";
import { currentMissions, currentSeason } from "@/server/progress";
import { COSMETICS, DAILY_POOL, SEASON_REWARDS, SEASON_TIER, WEEKLY_POOL, levelFromXp, pickMissions } from "@/shared/constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const u = await userFromRequest(req);
  if (!u) return fail("Not signed in", 401);
  const history = await db.select().from(matchPlayers).where(eq(matchPlayers.userId, u.id)).orderBy(desc(matchPlayers.id)).limit(20);
  return Response.json({ me: mePayload(u), history });
}

async function save(u: User, patch: Partial<typeof users.$inferInsert>) {
  const [next] = await db.update(users).set(patch).where(eq(users.id, u.id)).returning();
  return Response.json({ me: mePayload(next) });
}

export async function POST(req: Request) {
  const u = await userFromRequest(req);
  if (!u) return fail("Not signed in", 401);
  const text = await req.text();
  if (text.length > 600_000) return fail("Save data too large.");
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
  } catch {
    return fail("Bad request");
  }

  if (body.action === "save") {
    const d = (body.data ?? {}) as SaveData;
    const data: SaveData = { ...u.data };
    if (d.appearance && typeof d.appearance === "object") data.appearance = d.appearance;
    if (Array.isArray(d.palette)) data.palette = d.palette.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 24);
    if (Array.isArray(d.presets)) data.presets = d.presets.slice(0, 6);
    if (d.settings && typeof d.settings === "object") data.settings = d.settings;
    if (typeof d.tutorialDone === "boolean") data.tutorialDone = d.tutorialDone;
    return save(u, { data });
  }

  if (body.action === "buy") {
    const key = String(body.key);
    const item = COSMETICS.find((c) => `${c.slot}:${c.id}` === key);
    const owned = u.data.unlocked ?? [];
    if (!item || item.season) return fail("That item can't be bought.");
    if (owned.includes(key)) return fail("Already owned.");
    if (levelFromXp(u.xp) < item.level) return fail(`Reach level ${item.level} to unlock this.`);
    if (u.coins < item.price) return fail("Not enough coins — play matches to earn more.");
    return save(u, { coins: u.coins - item.price, data: { ...u.data, unlocked: [...owned, key] } });
  }

  if (body.action === "claim") {
    const period = body.period === "weekly" ? "weekly" : "daily";
    const state = currentMissions(u.missions);
    const mission = pickMissions(period === "daily" ? DAILY_POOL : WEEKLY_POOL, state[period].key).find((m) => m.id === body.id);
    if (!mission || state[period].claimed.includes(mission.id) || (state[period].progress[mission.id] ?? 0) < mission.goal) return fail("Mission not complete.");
    state[period].claimed.push(mission.id);
    const season = currentSeason(u.season);
    season.points += mission.xp;
    return save(u, { missions: state, season, coins: u.coins + mission.coins, xp: u.xp + mission.xp });
  }

  if (body.action === "claimSeason") {
    const reward = SEASON_REWARDS.find((r) => r.tier === body.tier);
    const season = currentSeason(u.season);
    if (!reward || season.claimed.includes(reward.tier) || season.points < reward.tier * SEASON_TIER) return fail("Reward not available.");
    season.claimed.push(reward.tier);
    const unlocked = [...(u.data.unlocked ?? [])];
    let coins = u.coins + (reward.coins ?? 0);
    if (reward.item) {
      const item = COSMETICS.find((c) => c.id === reward.item && c.season)!;
      const key = `${item.slot}:${item.id}`;
      if (unlocked.includes(key)) coins += 200;
      else unlocked.push(key);
    }
    return save(u, { season, coins, data: { ...u.data, unlocked } });
  }
  return fail("Unknown action");
}
