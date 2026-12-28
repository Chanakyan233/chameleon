import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { maps as mapsTable } from "@/db/schema";
import { COSMETICS, DEFAULT_SETTINGS, DIFFICULTY, EYE, HUNTER_SPEED, MAX_PLAYERS, PATTERNS, POSES, SHAPES, SIZES, TAUNTS, sizeDef } from "@/shared/constants";
import { MAP_IDS, builtinMap, customToMapDef, sanitizeCustomMap, type MapDef } from "@/shared/maps";
import { bodyDims, collides, collidersFor, freeSpot, lineOfSight, nearFree, type Box } from "@/shared/physics";
import type { Appearance, C2S, CustomMapData, EntityFull, GalleryItem, MatchSettings, PaintOp, Phase, Pose, ResultRow, Role, RoomView, S2C, SnapRow, Visibility } from "@/shared/types";
import { recordMatch } from "./progress";

export interface Conn {
  send(msg: S2C): void;
  close(): void;
}

interface Tally {
  catches: number;
  survivals: number;
  fooled: number;
  clones: number;
  whistles: number;
  strokes: number;
  identifies: number;
  timesCaught: number;
}
const emptyTally = (): Tally => ({ catches: 0, survivals: 0, fooled: 0, clones: 0, whistles: 0, strokes: 0, identifies: 0, timesCaught: 0 });

export interface MemberInit {
  id: number;
  name: string;
  level: number;
  appearance: Appearance;
  unlocked: Set<string>;
  blocked: Set<number>;
}

interface Member extends MemberInit {
  conn: Conn | null;
  awaySince: number;
  ready: boolean;
  team: number;
  score: number;
  role: Role;
  caught: boolean;
  avatar: string | null;
  found: Set<string>;
  identified: Set<string>;
  known: Map<string, number>;
  cooldown: number;
  stunUntil: number;
  lastMove: number;
  lastWhistle: number;
  lastChat: number;
  lastEmote: number;
  timesHunter: number;
  brave: number;
  stroke: number;
  sentMap: string;
  tally: Tally;
}

interface Ent {
  e: string;
  owner: number;
  kind: "avatar" | "statue" | "clone";
  role: "hider" | "hunter";
  a: Appearance;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: Pose;
  m: number;
  ops: PaintOp[];
  v: number;
}

const rid = () => Math.random().toString(36).slice(2, 9);
const HEX = /^#[0-9a-f]{6}$/i;
const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const clamp = (n: unknown, lo: number, hi: number, d: number) => (fin(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : d);
const GRACE = 45_000;

export function sanitizeSettings(base: MatchSettings, s: Partial<MatchSettings>): MatchSettings {
  const m = { ...base };
  if (s.mode && ["infection", "double", "chicken", "team"].includes(s.mode)) m.mode = s.mode;
  if (typeof s.mapId === "string" && (MAP_IDS.includes(s.mapId) || /^custom:\d+$/.test(s.mapId))) m.mapId = s.mapId;
  m.hunters = clamp(s.hunters, 1, 12, m.hunters);
  m.maxPlayers = clamp(s.maxPlayers, 2, MAX_PLAYERS, m.maxPlayers);
  m.prepTime = clamp(s.prepTime, 10, 300, m.prepTime);
  m.huntTime = clamp(s.huntTime, 30, 900, m.huntTime);
  m.observeTime = clamp(s.observeTime, 10, 120, m.observeTime);
  m.paintTime = clamp(s.paintTime, 20, 300, m.paintTime);
  m.rounds = clamp(s.rounds, 1, 10, m.rounds);
  m.tauntInterval = clamp(s.tauntInterval, 10, 120, m.tauntInterval);
  m.clones = clamp(s.clones, 0, 2, m.clones);
  if (s.difficulty && s.difficulty in DIFFICULTY) m.difficulty = s.difficulty;
  if (typeof s.forcedTaunt === "boolean") m.forcedTaunt = s.forcedTaunt;
  if (typeof s.mapVoting === "boolean") m.mapVoting = s.mapVoting;
  if (Array.isArray(s.shapes)) {
    const v = SHAPES.map((x) => x.id).filter((x) => s.shapes!.includes(x));
    if (v.length) m.shapes = v;
  }
  if (Array.isArray(s.sizes)) {
    const v = SIZES.map((x) => x.id).filter((x) => s.sizes!.includes(x));
    if (v.length) m.sizes = v;
  }
  return m;
}

export class Room {
  members = new Map<number, Member>();
  settings: MatchSettings;
  hostId = 0;
  phase: Phase = "lobby";
  invited = new Set<number>();
  private ents = new Map<string, Ent>();
  private votes = new Map<number, string>();
  private round = 0;
  private rounds = 1;
  private phaseEnd = 0;
  private pausedLeft: number | null = null;
  private map: MapDef;
  private boxes: Box[];
  private customMap: CustomMapData | null = null;
  private activeMapId: string;
  private teamScores: [number, number] = [0, 0];
  private gallery = new Map<string, number>();
  private galleryItems: Omit<GalleryItem, "mine">[] = [];
  private nextTaunt = 0;
  private matchStart = 0;
  private startingAt = 0;
  private busy = false;
  private firstFinder = 0;
  private lastResults: S2C | null = null;

  constructor(
    public code: string,
    public name: string,
    public visibility: Visibility,
    public practice: boolean,
    public auto: boolean,
    settings: Partial<MatchSettings>,
  ) {
    this.settings = sanitizeSettings(DEFAULT_SETTINGS, settings);
    this.map = builtinMap(this.settings.mapId);
    // Custom maps are loaded asynchronously; until then the placeholder keeps its own id.
    this.activeMapId = this.map.id;
    this.boxes = collidersFor(this.map);
  }

  /* ---------- membership ---------- */

  get size() {
    return this.members.size;
  }
  get connectedCount() {
    return [...this.members.values()].filter((m) => m.conn).length;
  }
  get mapName() {
    return this.map.name;
  }

  async add(init: MemberInit, conn: Conn) {
    const team = [...this.members.values()].filter((m) => m.team === 0).length <= this.members.size / 2 ? 0 : 1;
    const m: Member = {
      ...init,
      conn,
      awaySince: 0,
      ready: false,
      team,
      score: 0,
      role: "spectator",
      caught: false,
      avatar: null,
      found: new Set(),
      identified: new Set(),
      known: new Map(),
      cooldown: 0,
      stunUntil: 0,
      lastMove: Date.now(),
      lastWhistle: 0,
      lastChat: 0,
      lastEmote: 0,
      timesHunter: 0,
      brave: 0,
      stroke: -1,
      sentMap: "",
      tally: emptyTally(),
    };
    this.members.set(m.id, m);
    if (!this.hostId || !this.members.has(this.hostId)) this.hostId = m.id;
    if (this.practice && this.phase === "lobby") {
      await this.start(m.id);
      return;
    }
    this.sendRoom();
    if (this.phase !== "lobby") {
      this.sendPhase(m, true);
      this.sync(m);
    }
    this.system(`${m.name} joined${this.phase !== "lobby" ? " as a spectator" : ""}.`);
  }

  reconnect(id: number, conn: Conn) {
    const m = this.members.get(id);
    if (!m) return false;
    m.conn = conn;
    m.awaySince = 0;
    m.known.clear();
    m.sentMap = "";
    this.sendRoom();
    if (this.phase !== "lobby") {
      this.sendPhase(m, true);
      this.sync(m);
      if (this.phase === "observe") this.sendGallery(m);
      if (this.phase === "results" && this.lastResults) conn.send(this.lastResults);
      conn.send({ t: "found", ids: [...m.found] });
    }
    return true;
  }

  disconnect(id: number) {
    const m = this.members.get(id);
    if (!m) return;
    m.conn = null;
    m.awaySince = Date.now();
    m.ready = false;
    this.sendRoom();
  }

  remove(id: number, reason?: string) {
    const m = this.members.get(id);
    if (!m) return;
    m.conn?.send({ t: "left", reason });
    this.members.delete(id);
    this.votes.delete(id);
    for (const [e, ent] of this.ents) if (ent.owner === id) this.ents.delete(e);
    if (this.hostId === id) this.hostId = [...this.members.values()].find((x) => x.conn)?.id ?? this.members.keys().next().value ?? 0;
    this.system(`${m.name} left.`);
    if (this.phase !== "lobby" && this.phase !== "results" && !this.practice) {
      if (this.members.size < 2) void this.finish();
      else this.checkRoundOver();
    }
    this.syncAll();
    this.sendRoom();
  }

  /* ---------- messaging ---------- */

  private broadcast(msg: S2C) {
    for (const m of this.members.values()) m.conn?.send(msg);
  }
  private notice(m: Member | undefined, text: string, tone: "good" | "bad" | "info" = "info") {
    m?.conn?.send({ t: "notice", text, tone });
  }
  private announce(text: string, tone: "good" | "bad" | "info" = "info") {
    this.broadcast({ t: "notice", text, tone });
  }
  private system(text: string) {
    this.broadcast({ t: "chat", from: 0, name: "", text });
  }

  view(m: Member): RoomView {
    const votes: Record<string, number> = {};
    for (const v of this.votes.values()) votes[v] = (votes[v] ?? 0) + 1;
    const needsMap = m.sentMap !== this.activeMapId;
    return {
      code: this.code,
      name: this.name,
      hostId: this.hostId,
      visibility: this.visibility,
      practice: this.practice,
      auto: this.auto,
      settings: this.settings,
      players: [...this.members.values()].map((p) => ({
        id: p.id,
        name: p.name,
        level: p.level,
        ready: p.ready,
        connected: !!p.conn,
        team: p.team,
        score: p.score,
        found: p.tally.catches,
        role: this.phase === "lobby" ? null : p.role,
        caught: p.caught,
        appearance: p.appearance,
      })),
      votes,
      myVote: this.votes.get(m.id) ?? null,
      phase: this.phase,
      round: this.round,
      teamScores: this.teamScores,
      mapName: this.map.name,
      activeMapId: this.activeMapId,
      customMap: needsMap ? this.customMap : null,
      startingIn: this.startingAt ? Math.max(0, Math.ceil((this.startingAt - Date.now()) / 1000)) : null,
    };
  }

  sendRoom() {
    for (const m of this.members.values()) {
      if (!m.conn) continue;
      m.conn.send({ t: "room", room: this.view(m) });
      m.sentMap = this.activeMapId;
    }
  }

  private remaining() {
    if (this.pausedLeft !== null) return this.pausedLeft / 1000;
    return this.phaseEnd ? Math.max(0, (this.phaseEnd - Date.now()) / 1000) : 0;
  }

  private sendPhase(m: Member, reset: boolean) {
    const av = m.avatar ? this.ents.get(m.avatar) : null;
    if (reset) m.known.clear();
    m.conn?.send({
      t: "phase",
      info: {
        phase: this.phase,
        remaining: this.remaining(),
        paused: this.pausedLeft !== null,
        round: this.round,
        rounds: this.rounds,
        role: av ? av.role : m.role === "hunter" ? "hunter" : "spectator",
        me: m.avatar,
        x: av?.x ?? this.map.hunterSpawn[0],
        y: av?.y ?? 0,
        z: av?.z ?? this.map.hunterSpawn[1],
        reset,
      },
    });
  }

  private visible(m: Member, ent: Ent) {
    if (this.phase === "lobby" || this.phase === "observe") return false;
    // Blindfold: hider data is never even sent to hunters while chameleons prepare.
    if (this.phase === "prep" && m.role === "hunter") return ent.role === "hunter";
    return true;
  }

  private full(m: Member, ent: Ent): EntityFull {
    const own = ent.owner === m.id;
    const named = ent.kind === "avatar" && (ent.role === "hunter" || m.role === "hider" || this.phase === "results" || this.phase === "intermission");
    const reveal = this.phase === "results" || this.phase === "intermission";
    return {
      e: ent.e,
      a: ent.a,
      x: ent.x,
      y: ent.y,
      z: ent.z,
      yaw: ent.yaw,
      pose: ent.pose,
      role: ent.role,
      name: named || (reveal && ent.kind !== "clone") ? this.members.get(ent.owner)?.name : undefined,
      own: own ? ent.kind : undefined,
      ops: ent.ops,
    };
  }

  private sync(m: Member) {
    if (!m.conn) return;
    const fresh: EntityFull[] = [];
    for (const ent of this.ents.values()) {
      if (!this.visible(m, ent)) continue;
      if (m.known.get(ent.e) !== ent.v) {
        fresh.push(this.full(m, ent));
        m.known.set(ent.e, ent.v);
      }
    }
    const gone: string[] = [];
    for (const e of m.known.keys()) {
      const ent = this.ents.get(e);
      if (!ent || !this.visible(m, ent)) gone.push(e);
    }
    for (const e of gone) m.known.delete(e);
    if (gone.length) m.conn.send({ t: "gone", ids: gone });
    if (fresh.length) m.conn.send({ t: "ents", list: fresh });
  }

  private syncAll() {
    for (const m of this.members.values()) this.sync(m);
  }

  /* ---------- match flow ---------- */

  private async loadMap(id: string) {
    if (id.startsWith("custom:")) {
      const mapId = Number(id.slice(7));
      const [row] = await db.select().from(mapsTable).where(eq(mapsTable.id, mapId));
      const data = row && !row.hidden && (row.published || this.members.has(row.ownerId)) ? sanitizeCustomMap(row.data) : null;
      if (row && data) {
        this.customMap = data;
        this.map = customToMapDef(id, row.name, data);
        this.activeMapId = id;
        this.boxes = collidersFor(this.map);
        await db
          .update(mapsTable)
          .set({ plays: sql`${mapsTable.plays} + 1` })
          .where(eq(mapsTable.id, mapId));
        return;
      }
      id = "mansion";
    }
    this.customMap = null;
    this.map = builtinMap(id);
    this.activeMapId = id;
    this.boxes = collidersFor(this.map);
  }

  async previewMap() {
    if (this.phase !== "lobby") return;
    await this.loadMap(this.settings.mapId);
    this.sendRoom();
  }

  async start(by: number) {
    if (this.busy || by !== this.hostId || (this.phase !== "lobby" && this.phase !== "results")) return;
    const host = this.members.get(by);
    if (!this.practice) {
      if (this.connectedCount < 2) return this.notice(host, "You need at least 2 players to start.", "bad");
      const waiting = [...this.members.values()].filter((m) => m.conn && m.id !== this.hostId && !m.ready);
      if (waiting.length && this.phase === "lobby") return this.notice(host, `Waiting for: ${waiting.map((w) => w.name).join(", ")}`, "bad");
    }
    this.busy = true;
    try {
      let mapId = this.settings.mapId;
      if (this.settings.mapVoting && this.votes.size) {
        const count = new Map<string, number>();
        for (const v of this.votes.values()) count.set(v, (count.get(v) ?? 0) + 1);
        const best = Math.max(...count.values());
        const top = [...count.entries()].filter((x) => x[1] === best).map((x) => x[0]);
        mapId = top.includes(mapId) ? mapId : top[Math.floor(Math.random() * top.length)];
      }
      await this.loadMap(mapId);
      this.votes.clear();
      this.startingAt = 0;
      this.teamScores = [0, 0];
      this.firstFinder = 0;
      this.lastResults = null;
      this.matchStart = Date.now();
      const list = [...this.members.values()];
      for (const m of list) {
        m.score = 0;
        m.tally = emptyTally();
      }
      // Rebalance teams if one side is empty.
      if (this.settings.mode === "team" && (list.every((m) => m.team === 0) || list.every((m) => m.team === 1))) list.forEach((m, i) => (m.team = i % 2));
      this.rounds = this.settings.mode === "team" ? Math.max(2, this.settings.rounds + (this.settings.rounds % 2)) : this.settings.rounds;
      this.round = 1;
      this.startRound();
    } finally {
      this.busy = false;
    }
  }

  private setPhase(phase: Phase, seconds: number) {
    this.phase = phase;
    this.phaseEnd = seconds ? Date.now() + seconds * 1000 : 0;
    this.pausedLeft = null;
  }

  private legalAppearance(m: Member, role: "hider" | "hunter"): Appearance {
    const a = { ...m.appearance };
    if (role === "hunter") return { ...a, size: "normal" };
    // Fairness: hiders wear no accessories.
    return {
      ...a,
      hat: "none",
      glasses: "none",
      outfit: "none",
      shape: this.settings.shapes.includes(a.shape) ? a.shape : this.settings.shapes[0],
      size: this.settings.sizes.includes(a.size) ? a.size : this.settings.sizes[0],
    };
  }

  private spawn(m: Member, role: "hider" | "hunter", at?: { x: number; y: number; z: number; yaw: number }): Ent {
    const a = this.legalAppearance(m, role);
    const { r, h } = bodyDims(a.shape, a.size, "stand");
    let pos: [number, number];
    if (at) pos = [at.x, at.z];
    else if (role === "hunter") pos = nearFree(this.boxes, this.map.hunterSpawn[0] + (Math.random() - 0.5) * 3, this.map.hunterSpawn[1] + (Math.random() - 0.5) * 2, r + 0.05, h);
    else if (this.map.spawns.length) {
      const s = this.map.spawns[Math.floor(Math.random() * this.map.spawns.length)];
      pos = nearFree(this.boxes, s[0], s[1], r + 0.05, h);
    } else pos = freeSpot(this.map, this.boxes, r, h, this.map.hunterSpawn, 7);
    const ent: Ent = { e: rid(), owner: m.id, kind: "avatar", role, a, x: pos[0], y: at?.y ?? 0, z: pos[1], yaw: at?.yaw ?? Math.random() * 6.28, pose: "stand", m: 0, ops: [], v: 1 };
    this.ents.set(ent.e, ent);
    m.avatar = ent.e;
    m.role = role;
    m.lastMove = Date.now();
    return ent;
  }

  private startRound() {
    this.ents.clear();
    this.gallery.clear();
    this.galleryItems = [];
    const list = [...this.members.values()];
    for (const m of list) {
      m.found = new Set();
      m.identified = new Set();
      m.caught = false;
      m.avatar = null;
      m.brave = 0;
      m.cooldown = 0;
      m.stunUntil = 0;
      m.ready = false;
    }
    const mode = this.settings.mode;
    let hunters = new Set<number>();
    if (!this.practice && mode === "infection") {
      const n = Math.max(1, Math.min(this.settings.hunters, list.length - 1));
      hunters = new Set(
        [...list]
          .map((m) => ({ m, k: m.timesHunter + Math.random() * 0.9 }))
          .sort((a, b) => a.k - b.k)
          .slice(0, n)
          .map((x) => x.m.id),
      );
    } else if (!this.practice && mode === "team") {
      const hiding = (this.round - 1) % 2;
      hunters = new Set(list.filter((m) => m.team !== hiding).map((m) => m.id));
    }
    for (const m of list) {
      const role = hunters.has(m.id) ? "hunter" : "hider";
      if (role === "hunter") m.timesHunter++;
      this.spawn(m, role);
    }
    if (this.practice) this.setPhase("practice", 0);
    else this.setPhase("prep", mode === "chicken" ? this.settings.paintTime : this.settings.prepTime);
    for (const m of list) {
      this.sendPhase(m, true);
      m.conn?.send({ t: "found", ids: [] });
    }
    this.sendRoom();
    this.syncAll();
  }

  private freeze() {
    for (const m of this.members.values()) {
      const ent = m.avatar ? this.ents.get(m.avatar) : null;
      if (ent) {
        ent.kind = "statue";
        ent.m = 0;
        ent.v++;
      }
      m.avatar = null;
    }
  }

  private beginHunt(spawnSeekers: boolean) {
    this.setPhase("hunt", this.settings.huntTime);
    this.nextTaunt = Date.now() + this.settings.tauntInterval * 1000;
    if (spawnSeekers) for (const m of this.members.values()) this.spawn(m, "hunter");
    for (const m of this.members.values()) this.sendPhase(m, spawnSeekers);
    this.sendRoom();
    this.syncAll();
    this.announce("The hunt is on!", "info");
    this.checkRoundOver();
  }

  private sendGallery(m: Member) {
    m.conn?.send({ t: "gallery", items: this.galleryItems.map((g) => ({ ...g, mine: this.gallery.get(g.gid) === m.id })) });
  }

  private advance() {
    const mode = this.settings.mode;
    if (this.phase === "prep") {
      if (mode === "double") {
        this.freeze();
        this.beginHunt(true);
      } else if (mode === "chicken") {
        const statues = [...this.members.values()].map((m) => ({ m, ent: m.avatar ? this.ents.get(m.avatar) : undefined })).filter((x) => x.ent);
        this.freeze();
        this.galleryItems = statues
          .sort(() => Math.random() - 0.5)
          .map(({ m, ent }) => {
            const gid = rid();
            this.gallery.set(gid, m.id);
            return { gid, name: m.name, a: ent!.a, ops: ent!.ops };
          });
        this.setPhase("observe", this.settings.observeTime);
        for (const m of this.members.values()) {
          this.sendPhase(m, true);
          this.sendGallery(m);
        }
        this.sendRoom();
      } else this.beginHunt(false);
    } else if (this.phase === "observe") this.beginHunt(true);
    else if (this.phase === "hunt") this.endRound();
    else if (this.phase === "intermission") {
      this.round++;
      this.startRound();
    } else if (this.phase === "results") this.toLobby();
  }

  private checkRoundOver() {
    if (this.practice || (this.phase !== "hunt" && this.phase !== "prep")) return;
    const mode = this.settings.mode;
    const all = [...this.ents.values()];
    if (mode === "infection" || mode === "team") {
      const hiders = all.filter((e) => e.kind === "avatar" && e.role === "hider");
      if (!hiders.length) return this.endRound();
      if (!all.some((e) => e.kind === "avatar" && e.role === "hunter")) {
        if (mode === "team" || hiders.length < 2) return this.endRound();
        const pick = hiders[Math.floor(Math.random() * hiders.length)];
        const m = this.members.get(pick.owner)!;
        this.ents.delete(pick.e);
        this.spawn(m, "hunter", pick);
        this.notice(m, "All hunters left — you are now the hunter!", "info");
        this.sendPhase(m, false);
        this.syncAll();
      }
    } else if (this.phase === "hunt") {
      const statues = all.filter((e) => e.kind === "statue");
      const seekers = [...this.members.values()].filter((m) => m.conn && m.role === "hunter");
      const done = seekers.every((m) => statues.every((s) => s.owner === m.id || (m.found.has(s.e) && (mode !== "chicken" || m.identified.has(s.e)))));
      if (seekers.length && done) this.endRound();
    }
  }

  private endRound() {
    if (this.phase === "intermission" || this.phase === "results") return;
    const mode = this.settings.mode;
    for (const ent of this.ents.values()) {
      const m = this.members.get(ent.owner);
      if (!m) continue;
      if ((mode === "infection" || mode === "team") && ent.kind === "avatar" && ent.role === "hider") {
        m.tally.survivals++;
        m.score += 150;
      }
      if (ent.kind === "statue" && ![...this.members.values()].some((o) => o.found.has(ent.e))) {
        m.tally.survivals++;
        m.score += 100;
      }
    }
    if (this.round < this.rounds) {
      this.setPhase("intermission", 10);
      for (const m of this.members.values()) this.sendPhase(m, false);
      // Re-send entities so hiding spots (and names) are revealed.
      for (const m of this.members.values()) m.known.clear();
      this.syncAll();
      this.sendRoom();
      this.announce(`Round ${this.round} over — hiding spots revealed!`);
    } else void this.finish();
  }

  async finish() {
    if (this.phase === "lobby" || this.phase === "results" || this.busy) return;
    this.busy = true;
    const mode = this.settings.mode;
    const list = [...this.members.values()];
    const duration = Math.round((Date.now() - this.matchStart) / 1000);
    const survivors = list.filter((m) => m.avatar && this.ents.get(m.avatar)?.role === "hider");
    const top = (pool: Member[]) => {
      const best = Math.max(0, ...pool.map((m) => m.score));
      return best > 0 ? pool.filter((m) => m.score === best) : [];
    };
    let winners: Member[] = [];
    let headline = "Match over!";
    if (mode === "team") {
      const [a, b] = this.teamScores;
      if (a === b) headline = `It's a draw, ${a} – ${b}!`;
      else {
        const w = a > b ? 0 : 1;
        winners = list.filter((m) => m.team === w);
        headline = `${w === 0 ? "🟠 Orange" : "🔵 Blue"} team wins ${Math.max(a, b)} – ${Math.min(a, b)}!`;
      }
    } else if (mode === "infection" && this.rounds === 1) {
      if (survivors.length) {
        winners = survivors;
        headline = `The chameleons survived: ${survivors.map((s) => s.name).join(", ")}`;
      } else {
        winners = top(list.filter((m) => m.tally.catches > 0));
        headline = "The hunters caught every chameleon!";
      }
    } else {
      const first = mode === "double" ? this.members.get(this.firstFinder) : undefined;
      winners = first ? [first] : mode === "double" ? list.filter((m) => m.tally.catches > 0 && m.tally.catches === Math.max(...list.map((x) => x.tally.catches))) : top(list);
      headline = winners.length ? `${winners.map((w) => w.name).join(" & ")} win${winners.length === 1 ? "s" : ""}!` : "Nobody found anybody!";
    }
    this.setPhase("results", this.auto ? 25 : 90);
    for (const m of list) {
      m.ready = false;
      this.sendPhase(m, false);
      m.known.clear();
    }
    this.syncAll();
    try {
      const counted = !this.practice && list.length >= 2 && duration >= 10;
      const rows: ResultRow[] = [];
      for (const m of list) {
        const won = winners.includes(m);
        const reward = counted
          ? await recordMatch({ userId: m.id, mode, mapName: this.map.name, duration, players: list.length, score: m.score, won, ...m.tally }).catch((err) => {
              console.error("recordMatch failed", err);
              return null;
            })
          : null;
        if (reward) m.level = reward.level;
        rows.push({ id: m.id, name: m.name, team: m.team, score: m.score, catches: m.tally.catches, survived: m.tally.survivals > 0, won, xp: reward?.xp ?? 0, coins: reward?.coins ?? 0, achievements: reward?.achievements ?? [], levelUp: reward?.levelUp ?? null });
      }
      rows.sort((a, b) => b.score - a.score);
      this.lastResults = { t: "results", results: { mode, headline, duration, teamScores: this.teamScores, rows } };
      this.broadcast(this.lastResults);
      this.sendRoom();
    } finally {
      this.busy = false;
    }
  }

  toLobby() {
    this.setPhase("lobby", 0);
    this.ents.clear();
    for (const m of this.members.values()) {
      m.avatar = null;
      m.role = "spectator";
      this.sendPhase(m, true);
    }
    this.sendRoom();
  }

  /* ---------- client actions ---------- */

  async handle(id: number, msg: C2S) {
    const m = this.members.get(id);
    if (!m) return;
    const now = Date.now();
    const host = id === this.hostId;
    const av = m.avatar ? this.ents.get(m.avatar) : undefined;
    const playing = (this.phase === "prep" || this.phase === "hunt" || this.phase === "practice" || this.phase === "intermission") && this.pausedLeft === null;

    switch (msg.t) {
      case "ready":
        m.ready = !!msg.v;
        this.sendRoom();
        break;
      case "settings": {
        if (!host || this.phase !== "lobby") return;
        const before = this.settings.mapId;
        this.settings = sanitizeSettings(this.settings, msg.s ?? {});
        if (msg.visibility && ["public", "private", "friends"].includes(msg.visibility)) this.visibility = msg.visibility;
        if (before !== this.settings.mapId) await this.loadMap(this.settings.mapId);
        this.sendRoom();
        break;
      }
      case "vote":
        if (this.phase !== "lobby" || !(MAP_IDS.includes(msg.map) || msg.map === this.settings.mapId)) return;
        this.votes.set(id, msg.map);
        this.sendRoom();
        break;
      case "team": {
        if (this.phase !== "lobby" || (!host && msg.id !== id)) return;
        const t = this.members.get(msg.id);
        if (t) t.team = msg.team === 1 ? 1 : 0;
        this.sendRoom();
        break;
      }
      case "start":
        await this.start(id);
        break;
      case "pause":
        if (!host || this.phase === "lobby" || this.phase === "results" || this.practice) return;
        if (this.pausedLeft === null) this.pausedLeft = Math.max(0, this.phaseEnd - now);
        else {
          this.phaseEnd = now + this.pausedLeft;
          this.pausedLeft = null;
          this.nextTaunt = now + this.settings.tauntInterval * 1000;
          for (const x of this.members.values()) x.lastMove = now;
        }
        for (const x of this.members.values()) this.sendPhase(x, false);
        this.announce(this.pausedLeft === null ? "Match resumed" : "Host paused the match");
        break;
      case "end":
        if (host && !this.practice) await this.finish();
        break;
      case "lobby":
        if (host && this.phase === "results") this.toLobby();
        break;
      case "kick":
        if (host && msg.id !== id) this.remove(msg.id, "The host removed you from the room.");
        break;
      case "appearance": {
        const a = msg.a ?? {};
        const next = { ...m.appearance };
        if (a.shape && SHAPES.some((s) => s.id === a.shape)) next.shape = a.shape;
        if (a.size && SIZES.some((s) => s.id === a.size)) next.size = a.size;
        for (const slot of ["hat", "glasses", "outfit", "face", "victory"] as const) {
          const item = COSMETICS.find((c) => c.slot === slot && c.id === a[slot]);
          if (item && ((item.price === 0 && item.level === 1 && !item.season) || m.unlocked.has(`${slot}:${item.id}`))) next[slot] = item.id;
        }
        if (this.phase === "lobby" || this.phase === "results" || this.phase === "intermission") {
          m.appearance = next;
          this.sendRoom();
          return;
        }
        if (!av || av.role !== "hider" || !playing) return;
        if (!this.settings.shapes.includes(next.shape) && !this.practice) next.shape = av.a.shape;
        if (!this.settings.sizes.includes(next.size) && !this.practice) next.size = av.a.size;
        const d = bodyDims(next.shape, next.size, av.pose);
        if (collides(this.boxes, av.x, av.y + 0.05, av.z, d.r * 0.75, d.h * 0.85)) {
          this.notice(m, "Not enough room to change here — step into the open.", "bad");
          av.v++;
        } else {
          m.appearance = next;
          av.a = this.legalAppearance(m, "hider");
          av.v++;
        }
        this.syncAll();
        break;
      }
      case "move": {
        if (!av || !playing || !fin(msg.x) || !fin(msg.y) || !fin(msg.z) || !fin(msg.yaw)) return;
        if (this.phase === "prep" && av.role === "hunter") return;
        const dt = Math.min(1.5, (now - m.lastMove) / 1000);
        const speed = av.role === "hunter" ? HUNTER_SPEED : sizeDef(av.a.size).speed;
        const allowed = speed * 1.35 * dt + 0.9;
        const d = bodyDims(av.a.shape, av.a.size, av.pose);
        const stunned = now < m.stunUntil && Math.hypot(msg.x - av.x, msg.z - av.z) > 0.2;
        const cheating =
          Math.hypot(msg.x - av.x, msg.z - av.z) > allowed ||
          msg.y > 6 ||
          msg.y < -0.1 ||
          Math.abs(msg.x) > this.map.size[0] / 2 ||
          Math.abs(msg.z) > this.map.size[1] / 2 ||
          (collides(this.boxes, msg.x, msg.y + 0.12, msg.z, d.r * 0.45, d.h * 0.5) && !collides(this.boxes, av.x, av.y + 0.12, av.z, d.r * 0.45, d.h * 0.5));
        if (cheating || stunned) {
          m.conn?.send({ t: "correct", x: av.x, y: av.y, z: av.z });
          m.lastMove = now;
          return;
        }
        m.lastMove = now;
        av.x = msg.x;
        av.y = msg.y;
        av.z = msg.z;
        av.yaw = msg.yaw;
        av.m = msg.m ? 1 : 0;
        break;
      }
      case "pose":
        if (av && playing && POSES.some((p) => p.id === msg.pose)) {
          av.pose = msg.pose;
          // Entity version unchanged: poses travel with snapshots.
        }
        break;
      case "paint": {
        if (!av || av.role !== "hider" || !playing || !Array.isArray(msg.ops)) return;
        const ok: PaintOp[] = [];
        for (const o of msg.ops.slice(0, 600)) {
          if (!o || !fin(o.s) || !HEX.test(o.c === "base" ? "#000000" : String(o.c))) continue;
          if (o.c2 !== undefined && !HEX.test(o.c2)) continue;
          if (o.p !== undefined && !PATTERNS.some((p) => p.id === o.p)) continue;
          if (o.k === "b" && fin(o.x) && fin(o.y) && fin(o.z) && fin(o.r) && o.r >= 0.01 && o.r <= 0.6 && Math.abs(o.x) < 3 && Math.abs(o.y) < 3 && Math.abs(o.z) < 3)
            ok.push({ k: "b", s: o.s, x: o.x, y: o.y, z: o.z, r: o.r, c: o.c, c2: o.c2, p: o.p, m: o.m ? 1 : undefined });
          else if (o.k === "f" && fin(o.part) && o.part >= -1 && o.part < 16) ok.push({ k: "f", s: o.s, part: o.part, c: o.c, c2: o.c2, p: o.p });
          if (fin(o.s) && o.s !== m.stroke) {
            m.stroke = o.s;
            m.tally.strokes++;
          }
        }
        if (av.ops.length + ok.length > 5000) return this.notice(m, "Paint layer is full — use a full-body fill or undo.", "bad");
        av.ops.push(...ok);
        for (const x of this.members.values()) if (x.id !== id && x.known.has(av.e)) x.conn?.send({ t: "paint", e: av.e, ops: ok });
        break;
      }
      case "unpaint":
        if (!av || av.role !== "hider" || !playing) return;
        av.ops = av.ops.filter((o) => o.s !== msg.s);
        for (const x of this.members.values()) if (x.id !== id && x.known.has(av.e)) x.conn?.send({ t: "unpaint", e: av.e, s: msg.s });
        break;
      case "clone": {
        if (!av || av.role !== "hider" || !playing) return;
        const max = this.practice ? 2 : this.settings.clones;
        const mine = [...this.ents.values()].filter((e) => e.kind === "clone" && e.owner === id);
        if (mine.length >= max) return this.notice(m, max ? `You can only have ${max} clone${max > 1 ? "s" : ""}.` : "Clones are disabled in this match.", "bad");
        const ent: Ent = { ...av, e: rid(), kind: "clone", pose: POSES.some((p) => p.id === msg.pose) ? msg.pose : av.pose, a: { ...av.a }, ops: [...av.ops], m: 0, v: 1 };
        this.ents.set(ent.e, ent);
        m.tally.clones++;
        this.syncAll();
        this.notice(m, `Decoy placed (${mine.length + 1}/${max})`, "good");
        break;
      }
      case "clonepose":
        if (!POSES.some((p) => p.id === msg.pose) || !playing) return;
        for (const e of this.ents.values()) if (e.kind === "clone" && e.owner === id) e.pose = msg.pose;
        break;
      case "unclone":
        if (!playing) return;
        for (const [e, ent] of this.ents) if (ent.kind === "clone" && ent.owner === id) this.ents.delete(e);
        this.syncAll();
        break;
      case "tag":
        if (av && av.role === "hunter" && playing && (this.phase === "hunt" || this.phase === "practice")) this.tag(m, av, msg);
        break;
      case "identify": {
        if (this.settings.mode !== "chicken" || !m.found.has(msg.e) || m.identified.has(msg.e)) return;
        m.identified.add(msg.e);
        const ent = this.ents.get(msg.e);
        if (ent && this.gallery.get(msg.gid) === ent.owner) {
          m.score += 50;
          m.tally.identifies++;
          this.notice(m, "Correct identification! +50", "good");
        } else this.notice(m, "Wrong portrait — no bonus this time.", "bad");
        this.sendRoom();
        this.checkRoundOver();
        break;
      }
      case "whistle": {
        if (!playing || now - m.lastWhistle < 1800 || !TAUNTS.some((t) => t.id === msg.kind)) return;
        const src = av?.role === "hider" ? av : [...this.ents.values()].find((e) => e.kind === "statue" && e.owner === id);
        if (!src) return;
        m.lastWhistle = now;
        m.tally.whistles++;
        this.broadcast({ t: "sound", kind: msg.kind, x: src.x, y: src.y, z: src.z });
        if (this.phase === "hunt" && m.brave < 5) {
          m.brave++;
          m.score += 10;
          this.notice(m, "Brave taunt! +10", "good");
        }
        break;
      }
      case "emote":
        if (!av || now - m.lastEmote < 1200 || !COSMETICS.some((c) => c.slot === "emote" && c.id === msg.id && ((c.price === 0 && c.level === 1) || m.unlocked.has(`emote:${c.id}`)))) return;
        m.lastEmote = now;
        for (const x of this.members.values()) if (x.id === id || x.known.has(av.e)) x.conn?.send({ t: "emote", e: av.e, id: msg.id });
        break;
      case "chat": {
        const text = String(msg.text ?? "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 180);
        if (!text || now - m.lastChat < 600) return;
        m.lastChat = now;
        for (const x of this.members.values()) if (!x.blocked.has(id)) x.conn?.send({ t: "chat", from: id, name: m.name, text });
        break;
      }
    }
  }

  private tag(m: Member, hunter: Ent, msg: Extract<C2S, { t: "tag" }>) {
    const now = Date.now();
    if (now < m.cooldown || now < m.stunUntil) return;
    const rules = DIFFICULTY[this.settings.difficulty];
    const ey = hunter.y + EYE;
    const len = Math.hypot(msg.dx, msg.dy, msg.dz) || 1;
    const [dx, dy, dz] = [msg.dx / len, msg.dy / len, msg.dz / len].map((v) => (Number.isFinite(v) ? v : 0));
    const target = msg.e ? this.ents.get(msg.e) : undefined;
    const miss = () => {
      m.cooldown = now + rules.missCd * 1000;
      this.broadcast({ t: "shot", x: hunter.x, y: ey, z: hunter.z, tx: hunter.x + dx * rules.range, ty: ey + dy * rules.range, tz: hunter.z + dz * rules.range, hit: false });
    };
    if (!target || target.role !== "hider" || target.owner === m.id || !m.known.has(target.e)) return miss();
    const d = bodyDims(target.a.shape, target.a.size, target.pose);
    const flat = Math.hypot(target.x - hunter.x, target.z - hunter.z) - d.r;
    const reach = flat <= rules.range + 0.6 && Math.abs(target.y - hunter.y) < 3.5;
    const clear = [0.5, 0.92, 0.12].some((k) => lineOfSight(this.boxes, hunter.x, ey, hunter.z, target.x, target.y + d.h * k, target.z));
    if (!reach || !clear) {
      m.cooldown = now + 400;
      return this.notice(m, reach ? "Something is in the way!" : "Too far away — get closer.", "info");
    }
    const owner = this.members.get(target.owner);
    this.broadcast({ t: "shot", x: hunter.x, y: ey, z: hunter.z, tx: target.x, ty: target.y + d.h / 2, tz: target.z, hit: true });

    if (target.kind === "clone") {
      this.ents.delete(target.e);
      m.cooldown = now + (rules.missCd + 1.5) * 1000;
      if (owner) {
        owner.tally.fooled++;
        owner.score += 50;
        this.notice(owner, `Your decoy fooled ${m.name}! +50`, "good");
      }
      this.notice(m, "Fooled! That was only a decoy.", "bad");
      this.broadcast({ t: "sound", kind: "boing", x: target.x, y: target.y, z: target.z });
      this.syncAll();
      return;
    }

    if (target.kind === "statue") {
      if (m.found.has(target.e)) return;
      m.found.add(target.e);
      m.tally.catches++;
      m.score += 100;
      if (owner) owner.tally.timesCaught++;
      this.broadcast({ t: "sound", kind: "caught", x: target.x, y: target.y, z: target.z });
      m.conn?.send({ t: "found", ids: [...m.found] });
      if (this.settings.mode === "chicken") {
        this.notice(m, "Located one! +100 — now name them.", "good");
        m.conn?.send({ t: "identify", e: target.e });
      } else {
        this.announce(`🔎 ${m.name} found ${owner?.name ?? "someone"}!`, "info");
        const others = [...this.ents.values()].filter((e) => e.kind === "statue" && e.owner !== m.id);
        if (others.every((e) => m.found.has(e.e))) {
          if (!this.firstFinder) this.firstFinder = m.id;
          m.score += 200;
          this.announce(`🏆 ${m.name} found everybody first!`, "good");
          this.sendRoom();
          return this.endRound();
        }
      }
      this.sendRoom();
      this.checkRoundOver();
      return;
    }

    // A live chameleon.
    m.tally.catches++;
    m.score += 100;
    if (this.settings.mode === "team") this.teamScores[m.team]++;
    this.broadcast({ t: "sound", kind: "caught", x: target.x, y: target.y, z: target.z });
    if (this.practice || !owner) return;
    owner.tally.timesCaught++;
    owner.caught = true;
    this.ents.delete(target.e);
    owner.avatar = null;
    for (const [e, ent] of this.ents) if (ent.kind === "clone" && ent.owner === owner.id) this.ents.delete(e);
    this.announce(`🔎 ${m.name} caught ${owner.name}!`, "info");
    if (this.settings.mode === "infection") {
      owner.role = "hunter";
      const stillHiding = [...this.ents.values()].some((e) => e.kind === "avatar" && e.role === "hider");
      if (stillHiding) {
        this.spawn(owner, "hunter", target);
        owner.stunUntil = now + 3000;
        owner.cooldown = now + 3000;
        this.notice(owner, "You were caught! You are now a hunter.", "bad");
      }
    } else {
      owner.role = "spectator";
      this.notice(owner, "You were caught! Spectating your team.", "bad");
    }
    this.sendPhase(owner, false);
    this.sendRoom();
    this.syncAll();
    this.checkRoundOver();
  }

  /* ---------- tick ---------- */

  tick(now: number) {
    for (const m of this.members.values()) if (!m.conn && now - m.awaySince > GRACE) this.remove(m.id);
    if (this.auto && this.phase === "lobby") {
      const list = [...this.members.values()].filter((m) => m.conn);
      const all = list.length >= 2 && list.every((m) => m.ready);
      if (all && !this.startingAt) {
        this.startingAt = now + 5000;
        this.sendRoom();
      } else if (!all && this.startingAt) {
        this.startingAt = 0;
        this.sendRoom();
      } else if (this.startingAt && now >= this.startingAt) {
        this.startingAt = 0;
        void this.start(this.hostId);
      }
    }
    if (this.phase === "lobby") return;
    if (this.pausedLeft === null && this.phaseEnd && now >= this.phaseEnd && !this.busy) this.advance();
    if (this.phase === "hunt" && this.settings.forcedTaunt && this.pausedLeft === null && now >= this.nextTaunt) {
      this.nextTaunt = now + this.settings.tauntInterval * 1000;
      for (const e of this.ents.values()) {
        if (e.role !== "hider" || e.kind === "clone") continue;
        const kind = TAUNTS[Math.floor(Math.random() * TAUNTS.length)].id;
        this.broadcast({ t: "sound", kind, x: e.x, y: e.y, z: e.z });
      }
      this.announce("📣 Forced taunt! Listen carefully…");
    }
    const remaining = this.remaining();
    for (const m of this.members.values()) {
      if (!m.conn) continue;
      const rows: SnapRow[] = [];
      for (const e of this.ents.values()) {
        if (e.e === m.avatar || !m.known.has(e.e)) continue;
        rows.push([e.e, Math.round(e.x * 100) / 100, Math.round(e.y * 100) / 100, Math.round(e.z * 100) / 100, Math.round(e.yaw * 100) / 100, e.pose, e.m]);
      }
      m.conn.send({ t: "snap", rows, remaining });
    }
  }
}
