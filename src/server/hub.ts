import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { COSMETICS, DEFAULT_APPEARANCE, SHAPES, SIZES, levelFromXp } from "@/shared/constants";
import type { Appearance, C2S, S2C } from "@/shared/types";
import { areFriends, blockedBy } from "./progress";
import { Room, type Conn, type MemberInit } from "./room";

export class PollConn implements Conn {
  queue: S2C[] = [];
  lastPoll = Date.now();
  closed = false;
  constructor(public sid: string) {}
  send(msg: S2C) {
    if (this.closed) return;
    if (msg.t === "snap") {
      const i = this.queue.findIndex((q) => q.t === "snap");
      if (i >= 0) this.queue.splice(i, 1);
    }
    this.queue.push(msg);
    if (this.queue.length > 500) this.queue.splice(0, this.queue.length - 500);
  }
  close() {
    this.closed = true;
  }
  drain() {
    this.lastPoll = Date.now();
    return this.queue.splice(0);
  }
}

export class Hub {
  rooms = new Map<string, Room>();
  conns = new Map<number, Conn>();
  private userRoom = new Map<number, string>();
  private chains = new Map<number, Promise<unknown>>();
  private rate = new Map<number, { t: number; n: number }>();
  revoked = new Set<string>();

  constructor() {
    const timer = setInterval(() => this.tick(), 66);
    timer.unref?.();
  }

  private tick() {
    const now = Date.now();
    // Duck-typed on purpose: route and instrumentation bundles each have their own PollConn class.
    for (const [id, c] of this.conns) if ("lastPoll" in c && now - (c as PollConn).lastPoll > 9000) this.detach(id, c);
    for (const [code, room] of this.rooms) {
      try {
        room.tick(now);
      } catch (e) {
        console.error("room tick failed", e);
      }
      for (const [uid, c] of this.userRoom) if (c === code && !room.members.has(uid)) this.userRoom.delete(uid);
      if (!room.size) this.rooms.delete(code);
    }
  }

  roomOf(userId: number) {
    const code = this.userRoom.get(userId);
    const room = code ? this.rooms.get(code) : undefined;
    return room?.members.has(userId) ? room : undefined;
  }

  attach(userId: number, name: string, conn: Conn) {
    const old = this.conns.get(userId);
    if (old && old !== conn) {
      old.send({ t: "error", msg: "You connected from another tab or device." });
      old.close();
      if ("sid" in old) this.revoked.add((old as PollConn).sid);
    }
    this.conns.set(userId, conn);
    const room = this.roomOf(userId);
    conn.send({ t: "welcome", id: userId, name, inRoom: !!room });
    room?.reconnect(userId, conn);
  }

  detach(userId: number, conn: Conn) {
    if (this.conns.get(userId) !== conn) return;
    this.conns.delete(userId);
    conn.close();
    this.roomOf(userId)?.disconnect(userId);
  }

  presence(userId: number) {
    if (!this.conns.has(userId)) return "offline";
    const room = this.roomOf(userId);
    if (!room) return "online";
    return room.phase === "lobby" ? "in lobby" : "in match";
  }

  publicRooms() {
    return [...this.rooms.values()]
      .filter((r) => r.visibility === "public" && !r.practice && r.connectedCount > 0)
      .map((r) => ({ code: r.code, name: r.name, mode: r.settings.mode, map: r.mapName, players: r.size, max: r.settings.maxPlayers, phase: r.phase }));
  }

  /** Messages from one user are processed strictly in order. */
  receive(userId: number, msg: C2S) {
    if (!msg || typeof msg.t !== "string") return Promise.resolve();
    const now = Date.now();
    const r = this.rate.get(userId) ?? { t: now, n: 0 };
    if (now - r.t > 1000) {
      r.t = now;
      r.n = 0;
    }
    this.rate.set(userId, r);
    if (++r.n > 120) return Promise.resolve();
    const next = (this.chains.get(userId) ?? Promise.resolve()).then(() => this.dispatch(userId, msg)).catch((e) => console.error("message failed", msg.t, e));
    this.chains.set(userId, next);
    return next;
  }

  private async profile(userId: number): Promise<MemberInit | null> {
    const [u] = await db.select().from(users).where(eq(users.id, userId));
    if (!u) return null;
    const unlocked = new Set(u.data.unlocked ?? []);
    const appearance = { ...DEFAULT_APPEARANCE, ...(u.data.appearance as Partial<Appearance>) };
    if (!SHAPES.some((s) => s.id === appearance.shape)) appearance.shape = DEFAULT_APPEARANCE.shape;
    if (!SIZES.some((s) => s.id === appearance.size)) appearance.size = DEFAULT_APPEARANCE.size;
    for (const slot of ["hat", "glasses", "outfit", "face", "victory"] as const) {
      const item = COSMETICS.find((c) => c.slot === slot && c.id === appearance[slot]);
      if (!item || ((item.price > 0 || item.level > 1 || item.season) && !unlocked.has(`${slot}:${item.id}`))) appearance[slot] = DEFAULT_APPEARANCE[slot];
    }
    return { id: u.id, name: u.username, level: levelFromXp(u.xp), appearance, unlocked, blocked: await blockedBy(u.id) };
  }

  private code() {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code = "";
    do code = Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
    while (this.rooms.has(code));
    return code;
  }

  private leave(userId: number) {
    const room = this.roomOf(userId);
    this.userRoom.delete(userId);
    room?.remove(userId);
    if (room && !room.size) this.rooms.delete(room.code);
  }

  private async enter(userId: number, room: Room) {
    const conn = this.conns.get(userId);
    const init = await this.profile(userId);
    if (!conn || !init) return;
    this.leave(userId);
    this.rooms.set(room.code, room);
    this.userRoom.set(userId, room.code);
    // Add first so owners can use their own unpublished maps.
    await room.add(init, conn);
    if (room.phase === "lobby") await room.previewMap();
  }

  private async dispatch(userId: number, msg: C2S) {
    const conn = this.conns.get(userId);
    if (!conn) return;
    const error = (m: string) => conn.send({ t: "error", msg: m });
    switch (msg.t) {
      case "ping":
        conn.send({ t: "pong", ts: msg.ts });
        return;
      case "create": {
        const p = await this.profile(userId);
        if (!p) return;
        const vis = msg.practice ? "private" : ["public", "private", "friends"].includes(msg.visibility) ? msg.visibility : "private";
        const name = String(msg.name ?? "").trim().slice(0, 30) || `${p.name}'s room`;
        const room = new Room(this.code(), name, vis, !!msg.practice, false, msg.settings ?? {});
        await this.enter(userId, room);
        return;
      }
      case "join": {
        const room = this.rooms.get(String(msg.code ?? "").trim().toUpperCase());
        if (!room || room.practice) return error("No room found with that code.");
        if (room.members.has(userId)) {
          room.reconnect(userId, conn);
          return;
        }
        if (room.size >= room.settings.maxPlayers) return error("That room is full.");
        if (room.visibility === "friends" && !room.invited.has(userId) && !(await areFriends(userId, room.hostId))) return error("That room is for the host's friends only.");
        const blocked = await blockedBy(room.hostId);
        if (blocked.has(userId)) return error("You can't join that room.");
        await this.enter(userId, room);
        return;
      }
      case "quick": {
        const open = [...this.rooms.values()]
          .filter((r) => r.visibility === "public" && !r.practice && r.connectedCount > 0 && r.size < r.settings.maxPlayers && (!msg.mode || r.settings.mode === msg.mode))
          .sort((a, b) => Number(b.phase === "lobby") - Number(a.phase === "lobby") || b.size - a.size)[0];
        const room = open ?? new Room(this.code(), "Quick Match", "public", false, true, { mode: msg.mode ?? "infection", prepTime: 45, huntTime: 150 });
        if (room.members.has(userId)) return;
        await this.enter(userId, room);
        return;
      }
      case "leave":
        this.leave(userId);
        conn.send({ t: "left" });
        return;
      case "invite": {
        const room = this.roomOf(userId);
        if (!room || room.practice) return error("Create or join a room before inviting friends.");
        const target = this.conns.get(msg.id);
        if (!target) return error("That friend is offline.");
        if (!(await areFriends(userId, msg.id))) return error("You can only invite friends.");
        if ((await blockedBy(msg.id)).has(userId)) return error("Could not send invite.");
        room.invited.add(msg.id);
        const name = room.members.get(userId)?.name ?? "A friend";
        target.send({ t: "invite", from: userId, name, code: room.code });
        conn.send({ t: "notice", text: "Invite sent!", tone: "good" });
        return;
      }
      default:
        await this.roomOf(userId)?.handle(userId, msg);
    }
  }
}

export function getHub(): Hub {
  const g = globalThis as typeof globalThis & { __chameleonHub?: Hub };
  return (g.__chameleonHub ??= new Hub());
}
