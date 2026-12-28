import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";

export type User = typeof users.$inferSelect;

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(password, salt, 32);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createSession(userId: number) {
  const token = randomBytes(24).toString("hex");
  await db.insert(sessions).values({ token, userId });
  return token;
}

export async function userFromToken(token: string | null | undefined): Promise<User | null> {
  if (!token || !/^[0-9a-f]{48}$/.test(token)) return null;
  const rows = await db.select({ u: users }).from(sessions).innerJoin(users, eq(sessions.userId, users.id)).where(eq(sessions.token, token)).limit(1);
  return rows[0]?.u ?? null;
}

export const tokenFromRequest = (req: Request) => req.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
export const userFromRequest = (req: Request) => userFromToken(tokenFromRequest(req));

export const fail = (error: string, status = 400) => Response.json({ error }, { status });
