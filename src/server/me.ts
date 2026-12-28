import { DAILY_POOL, WEEKLY_POOL, levelFromXp, periodKeys, pickMissions } from "@/shared/constants";
import type { User } from "./auth";
import { currentMissions, currentSeason, readStats } from "./progress";

export const isModerator = (u: User) =>
  (process.env.MODERATORS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .includes(u.username.toLowerCase()) && !u.isGuest;

export function mePayload(u: User) {
  const state = currentMissions(u.missions);
  const keys = periodKeys();
  const list = (period: "daily" | "weekly", pool: typeof DAILY_POOL) =>
    pickMissions(pool, period === "daily" ? keys.day : keys.week).map((m) => ({
      ...m,
      progress: state[period].progress[m.id] ?? 0,
      claimed: state[period].claimed.includes(m.id),
    }));
  return {
    id: u.id,
    username: u.username,
    isGuest: u.isGuest,
    xp: u.xp,
    level: levelFromXp(u.xp),
    coins: u.coins,
    data: u.data,
    stats: readStats(u.stats),
    achievements: u.achievements,
    daily: list("daily", DAILY_POOL),
    weekly: list("weekly", WEEKLY_POOL),
    season: currentSeason(u.season),
    moderator: isModerator(u),
  };
}
export type Me = ReturnType<typeof mePayload>;
