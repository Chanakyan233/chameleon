import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { createSession, fail, hashPassword, tokenFromRequest, userFromRequest, verifyPassword } from "@/server/auth";
import { mePayload } from "@/server/me";

export const dynamic = "force-dynamic";

const findByName = async (name: string) => (await db.select().from(users).where(sql`lower(${users.username}) = ${name.toLowerCase()}`).limit(1))[0];

export async function GET(req: Request) {
  const u = await userFromRequest(req);
  return u ? Response.json({ me: mePayload(u) }) : fail("Not signed in", 401);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { action?: string; username?: string; password?: string };
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");

  if (body.action === "logout") {
    const token = tokenFromRequest(req);
    if (token) await db.delete(sessions).where(eq(sessions.token, token));
    return Response.json({ ok: true });
  }

  if (body.action === "password") {
    const u = await userFromRequest(req);
    if (!u?.passwordHash || !verifyPassword(String((body as { current?: string }).current ?? ""), u.passwordHash)) return fail("Current password is wrong.", 401);
    if (password.length < 6 || password.length > 100) return fail("Password must be at least 6 characters.");
    await db.update(users).set({ passwordHash: hashPassword(password) }).where(eq(users.id, u.id));
    // Sign out every other device.
    await db.delete(sessions).where(and(eq(sessions.userId, u.id), ne(sessions.token, tokenFromRequest(req)!)));
    return Response.json({ ok: true });
  }

  if (body.action === "guest") {
    for (let i = 0; i < 8; i++) {
      const adjective = ["Sneaky", "Painty", "Wiggly", "Quiet", "Blobby", "Sly", "Dotty", "Comfy"][Math.floor(Math.random() * 8)];
      const name = `${adjective}${Math.floor(1000 + Math.random() * 9000)}`;
      const [u] = await db.insert(users).values({ username: name, isGuest: true }).onConflictDoNothing().returning();
      if (u) return Response.json({ token: await createSession(u.id), me: mePayload(u) });
    }
    return fail("Could not create a guest, try again.", 500);
  }

  if (body.action === "register") {
    if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) return fail("Username: 3–16 letters, numbers or underscores.");
    if (password.length < 6 || password.length > 100) return fail("Password must be at least 6 characters.");
    const current = await userFromRequest(req);
    const existing = await findByName(username);
    if (existing && existing.id !== current?.id) return fail("That username is taken.");
    const passwordHash = hashPassword(password);
    // A guest who registers keeps all progress.
    const [u] = current?.isGuest
      ? await db.update(users).set({ username, passwordHash, isGuest: false }).where(eq(users.id, current.id)).returning()
      : await db.insert(users).values({ username, passwordHash }).onConflictDoNothing().returning();
    if (!u) return fail("That username is taken.");
    return Response.json({ token: await createSession(u.id), me: mePayload(u) });
  }

  if (body.action === "login") {
    const u = await findByName(username);
    if (!u?.passwordHash || !verifyPassword(password, u.passwordHash)) return fail("Wrong username or password.", 401);
    return Response.json({ token: await createSession(u.id), me: mePayload(u) });
  }
  return fail("Unknown action");
}
