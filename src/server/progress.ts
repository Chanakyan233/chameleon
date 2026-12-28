import { and, eq, or } from "drizzle-orm";
import { db } from "@/db";
import { friendships, matchPlayers, relations, users } from "@/db/schema";
import { ACHIEVEMENTS, DAILY_POOL, EMPTY_STATS, WEEKLY_POOL, levelFromXp, periodKeys, pickMissions, type PlayerStats } from "@/shared/constants";
import type { MissionState, SeasonState } from "@/db/schema";
import type { Mode } from "@/shared/types";

export function readStats(raw: unknown): PlayerStats {
  return { ...EMPTY_STATS, ...(raw as Partial<PlayerStats>), modes: { ...((raw as PlayerStats | null)?.modes ?? {}) } };
}

export function currentMissions(m: MissionState): Required<MissionState> {
  const k = periodKeys();
  return {
    daily: m.daily?.key === k.day ? m.daily : { key: k.day, progress: {}, claimed: [] },
    weekly: m.weekly?.key === k.week ? m.weekly : { key: k.week, progress: {}, claimed: [] },
  };
}

export function currentSeason(s: SeasonState | null): SeasonState {
  const id = periodKeys().season;
  return s?.id === id ? s : { id, points: 0, claimed: [] };
}

type Delta = Partial<Record<Exclude<keyof PlayerStats, "modes" | "streak" | "bestStreak">, number>>;

/** Returns newly unlocked achievement ids and adds their coin rewards. */
export function evaluateAchievements(stats: PlayerStats, level: number, have: Record<string, string>) {
  const unlocked: string[] = [];
  let coins = 0;
  for (const a of ACHIEVEMENTS) {
    if (have[a.id]) continue;
    const value = a.stat === "level" ? level : a.stat === "allModes" ? Object.keys(stats.modes).length : stats[a.stat];
    if (value >= a.goal) {
      have[a.id] = new Date().toISOString();
      unlocked.push(a.name);
      coins += a.coins;
    }
  }
  return { unlocked, coins };
}

export interface MatchRecord {
  userId: number;
  mode: Mode;
  mapName: string;
  duration: number;
  players: number;
  score: number;
  catches: number;
  survivals: number;
  won: boolean;
  fooled: number;
  clones: number;
  whistles: number;
  strokes: number;
  identifies: number;
  timesCaught: number;
}

export async function recordMatch(r: MatchRecord) {
  const [u] = await db.select().from(users).where(eq(users.id, r.userId));
  if (!u) return null;
  const stats = readStats(u.stats);
  const delta: Delta = { matches: 1, wins: r.won ? 1 : 0, catches: r.catches, survivals: r.survivals, fooled: r.fooled, clones: r.clones, whistles: r.whistles, strokes: r.strokes, identifies: r.identifies, timesCaught: r.timesCaught };
  for (const [k, v] of Object.entries(delta)) stats[k as keyof Delta] += v ?? 0;
  stats.streak = r.won ? stats.streak + 1 : 0;
  stats.bestStreak = Math.max(stats.bestStreak, stats.streak);
  stats.modes[r.mode] = (stats.modes[r.mode] ?? 0) + 1;

  const xp = 50 + Math.min(400, Math.round(r.score / 3)) + (r.won ? 60 : 0) + r.survivals * 30;
  let coins = 20 + Math.round(r.score / 20) + (r.won ? 30 : 0) + (stats.streak > 1 ? Math.min(50, stats.streak * 10) : 0);

  const missions = currentMissions(u.missions);
  for (const [period, pool] of [
    ["daily", DAILY_POOL],
    ["weekly", WEEKLY_POOL],
  ] as const) {
    const state = missions[period];
    for (const m of pickMissions(pool, state.key)) {
      const inc = delta[m.stat as keyof Delta] ?? 0;
      if (inc) state.progress[m.id] = Math.min(m.goal, (state.progress[m.id] ?? 0) + inc);
    }
  }
  const season = currentSeason(u.season);
  season.points += xp;

  const before = levelFromXp(u.xp);
  const after = levelFromXp(u.xp + xp);
  const achievements = { ...u.achievements };
  const ach = evaluateAchievements(stats, after, achievements);
  coins += ach.coins;

  await db
    .update(users)
    .set({
      xp: u.xp + xp,
      coins: u.coins + coins,
      wins: stats.wins,
      catches: stats.catches,
      survivals: stats.survivals,
      stats: stats as unknown as Record<string, unknown>,
      achievements,
      missions,
      season,
    })
    .where(eq(users.id, u.id));
  await db.insert(matchPlayers).values({ userId: u.id, mode: r.mode, mapName: r.mapName, duration: r.duration, players: r.players, score: r.score, catches: r.catches, survived: r.survivals > 0, won: r.won, xp, coins });
  return { xp, coins, achievements: ach.unlocked, levelUp: after > before ? after : null, level: after };
}

export async function areFriends(a: number, b: number) {
  const rows = await db
    .select()
    .from(friendships)
    .where(and(eq(friendships.status, "accepted"), or(and(eq(friendships.userId, a), eq(friendships.friendId, b)), and(eq(friendships.userId, b), eq(friendships.friendId, a)))))
    .limit(1);
  return rows.length > 0;
}

export async function blockedBy(userId: number) {
  const rows = await db
    .select()
    .from(relations)
    .where(and(eq(relations.userId, userId), eq(relations.kind, "block")));
  return new Set(rows.map((r) => r.targetId));
}
