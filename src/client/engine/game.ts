import * as THREE from "three";
import { DIFFICULTY, EYE, HUNTER_SPEED, POSES, SHAPES, SIZES, shapeDef, sizeDef } from "@/shared/constants";
import { builtinMap, customToMapDef, type MapDef } from "@/shared/maps";
import { bodyDims, collides, collidersFor, moveBody, rayBoxes, type Body, type Box } from "@/shared/physics";
import type { C2S, CustomMapData, EntityFull, GalleryItem, PaintOp, PhaseInfo, Pose, RoomView, S2C, Shape, Size } from "@/shared/types";
import { sound } from "../audio";
import { getSettings, onSettings, vibrate, type Action } from "../settings";
import { Character } from "./character";
import { shapeModel } from "./models";
import { buildWorld, type SurfaceInfo } from "./world";

export type Tool = "brush" | "bucket" | "eraser" | "dropper";
export type ViewMode = "play" | "paint" | "freecam" | "spectate" | "blind" | "gallery";
export type UiAction = "players" | "pause" | "chat" | "emote";

export interface Hud {
  info: PhaseInfo | null;
  remaining: number;
  mode: ViewMode;
  role: "hider" | "hunter" | "spectator";
  locked: boolean;
  pose: Pose;
  shape: Shape;
  size: Size;
  cooldown: number;
  tool: Tool;
  brush: number;
  color: string;
  color2: string;
  pattern: string;
  mirror: boolean;
  suggestion: { c: string; c2?: string; p: string; label: string } | null;
  canUndo: boolean;
  canRedo: boolean;
  clones: number;
  found: number;
  subtitles: { id: number; text: string }[];
  spectating: string;
  exhibit: { index: number; total: number; name: string; mine: boolean } | null;
  pointerLocked: boolean;
  moving: boolean;
  airborne: boolean;
  filled: boolean;
}

interface Remote {
  full: EntityFull;
  char: Character;
  x: number;
  y: number;
  z: number;
  yaw: number;
  tx: number;
  ty: number;
  tz: number;
  tyaw: number;
  moving: number;
  label: THREE.Sprite | null;
  marker: THREE.Object3D | null;
}

const PATTERN_FOR: Record<string, string> = { brick: "brick", stripes: "stripes", candy: "stripes", vstripes: "vstripes", checker: "checker", tile: "checker", dots: "dots", wood: "wood", planks: "wood", speckle: "speckle", stone: "speckle", grass: "speckle", leaf: "speckle", carpet: "speckle", diamond: "diamond", wallpaper: "diamond", backrooms: "vstripes", chocolate: "checker" };

const TILE = { low: 64, medium: 112, high: 144 };

function labelSprite(text: string, color = "#2b2620", bg = "rgba(255,250,240,0.92)") {
  const c = document.createElement("canvas");
  const g = c.getContext("2d")!;
  g.font = "700 40px Fredoka, sans-serif";
  c.width = Math.ceil(g.measureText(text).width) + 36;
  c.height = 60;
  g.font = "700 40px Fredoka, sans-serif";
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(0, 0, c.width, c.height, 26);
  g.fill();
  g.fillStyle = color;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, c.width / 2, 33);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
  s.scale.set((c.width / c.height) * 0.24, 0.24, 1);
  s.userData.base = s.scale.clone();
  return s;
}

const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export class Game {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.05, 250);
  private galleryScene = new THREE.Scene();
  private world: ReturnType<typeof buildWorld> | null = null;
  private map: MapDef | null = null;
  private boxes: Box[] = [];
  private viewBoxes: Box[] = [];
  private mapKey = "";
  private customCache = new Map<string, CustomMapData>();
  private room: RoomView | null = null;
  private ents = new Map<string, Remote>();
  private info: PhaseInfo | null = null;
  private remaining = 0;
  private mode: ViewMode = "spectate";
  private body: Body = { x: 0, y: 0, z: 0, vy: 0, ground: true };
  private yaw = 0;
  private pose: Pose = "stand";
  private locked = false;
  private camYaw = 0;
  private camPitch = 0.3;
  private camDist = 3.4;
  private paintDist = 2.3;
  private free = new THREE.Vector3();
  private held = new Set<Action>();
  private joy = { x: 0, y: 0 };
  private pointers = new Map<number, { x: number; y: number; moved: number; button: number; paint: boolean }>();
  private stroke = 0;
  private lastDab: THREE.Vector3 | null = null;
  private pending: PaintOp[] = [];
  private redoStack: PaintOp[][] = [];
  private tool: Tool = "brush";
  private brush = 0.09;
  private color = "#c4553f";
  private color2 = "#e6d5bd";
  private pattern = "solid";
  private mirror = false;
  private suggestion: Hud["suggestion"] = null;
  private cooldownUntil = 0;
  private cooldownLen = 1;
  private found = new Set<string>();
  private subtitles: { id: number; text: string; until: number }[] = [];
  private spectateId = "";
  private gallery: { item: GalleryItem; char: Character; x: number; z: number }[] = [];
  private galleryIndex = 0;
  private effects: { obj: THREE.Object3D; life: number; vel?: THREE.Vector3 }[] = [];
  private raycaster = new THREE.Raycaster();
  private raf = 0;
  private last = performance.now();
  private time = 0;
  private hudAt = 0;
  private netAt = 0;
  private stepAt = 0;
  private lastSent = "";
  private uiOpen = false;
  private lockFailed = false;
  private expectUnlock = false;
  private myOps: PaintOp[] | null = null;
  private lastTick = 0;
  private cleanup: (() => void)[] = [];
  private tile: number;
  private quality = "";

  constructor(
    private container: HTMLElement,
    private send: (m: C2S) => void,
    private onHud: (h: Hud) => void,
    private onUi: (a: UiAction, down: boolean) => void,
  ) {
    const s = getSettings();
    this.renderer = new THREE.WebGLRenderer({ antialias: s.quality !== "low", powerPreference: "high-performance" });
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.tile = TILE[s.textures];
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.style.display = "block";
    this.galleryScene.background = new THREE.Color("#3a2f3d");
    this.galleryScene.add(new THREE.HemisphereLight(0xfffaf0, 0x8a7a6a, 2.15));
    const sun = new THREE.DirectionalLight(0xfff1dc, 1.1);
    sun.position.set(4, 8, 6);
    this.galleryScene.add(sun);
    this.applyGraphics();
    this.bind();
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(container);
    this.cleanup.push(() => ro.disconnect(), onSettings(() => this.applyGraphics()));
    this.resize();
    this.raf = requestAnimationFrame(this.loop);
  }

  private applyGraphics() {
    const s = getSettings();
    const cap = { low: 1, medium: 1.25, high: 1.75, ultra: 2 }[s.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, cap) * s.resolution);
    this.renderer.shadowMap.enabled = s.shadows !== "off";
    const q = `${s.shadows}|${s.textures}`;
    if (q !== this.quality) {
      this.quality = q;
      this.tile = TILE[s.textures];
      const key = this.mapKey;
      this.mapKey = "";
      if (key && this.room) this.setRoom(this.room);
    }
    this.renderer.domElement.style.filter = s.colorMode === "contrast" ? "contrast(1.12) saturate(1.2)" : "";
    this.resize();
  }

  private resize() {
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setUiOpen(open: boolean) {
    this.uiOpen = open;
    if (open) {
      this.held.clear();
      this.unlockPointer();
    }
  }

  private unlockPointer() {
    if (document.pointerLockElement) {
      this.expectUnlock = true;
      document.exitPointerLock();
    }
  }

  /* ---------- world ---------- */

  setRoom(room: RoomView) {
    this.room = room;
    if (room.customMap) this.customCache.set(room.activeMapId, room.customMap);
    if (this.mapKey === room.activeMapId) return;
    let def: MapDef;
    if (room.activeMapId.startsWith("custom:")) {
      const data = this.customCache.get(room.activeMapId);
      if (!data) return;
      def = customToMapDef(room.activeMapId, room.mapName, data);
    } else def = builtinMap(room.activeMapId);
    this.mapKey = room.activeMapId;
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    const s = getSettings();
    this.map = def;
    this.boxes = collidersFor(def);
    // The camera also avoids walk-through scenery (foliage, awnings) so it never ends up inside it.
    this.viewBoxes = collidersFor({ ...def, prims: def.prims.map((p) => ({ ...p, solid: true })) });
    this.world = buildWorld(def, s.textures === "low" ? 128 : 256, s.shadows !== "off");
    this.world.sun.shadow.mapSize.setScalar(s.shadows === "high" ? 2048 : 1024);
    this.scene.add(this.world.group);
    this.scene.background = new THREE.Color(def.sky);
  }

  /* ---------- network ---------- */

  handle(msg: S2C) {
    switch (msg.t) {
      case "phase":
        this.onPhase(msg.info);
        break;
      case "ents":
        msg.list.forEach((e) => this.upsert(e));
        break;
      case "gone":
        msg.ids.forEach((id) => this.drop(id));
        break;
      case "snap":
        this.remaining = msg.remaining;
        for (const [id, x, y, z, yaw, pose, moving] of msg.rows) {
          const r = this.ents.get(id);
          if (!r) continue;
          r.tx = x;
          r.ty = y;
          r.tz = z;
          r.tyaw = yaw;
          r.char.pose = pose;
          r.moving = moving;
        }
        break;
      case "paint": {
        const r = this.ents.get(msg.e);
        r?.char.addOps(msg.ops);
        break;
      }
      case "unpaint": {
        const r = this.ents.get(msg.e);
        r?.char.setOps(r.char.ops.filter((o) => o.s !== msg.s));
        break;
      }
      case "correct":
        Object.assign(this.body, { x: msg.x, y: msg.y, z: msg.z, vy: 0 });
        break;
      case "sound":
        this.hear(msg.kind, msg.x, msg.y, msg.z);
        break;
      case "shot":
        this.shot(msg);
        break;
      case "emote":
        this.ents.get(msg.e)?.char.play(msg.id);
        break;
      case "found":
        if (msg.ids.length > this.found.size) vibrate(80);
        this.found = new Set(msg.ids);
        break;
      case "gallery":
        this.buildGallery(msg.items);
        break;
      case "results": {
        const winners = new Set(msg.results.rows.filter((r) => r.won).map((r) => r.name));
        for (const r of this.ents.values()) if (r.full.name && winners.has(r.full.name)) r.char.play(r.char.appearance.victory);
        sound.play("win");
        break;
      }
    }
  }

  private onPhase(info: PhaseInfo) {
    const prev = this.info;
    if (prev?.me && prev.me !== info.me && !info.reset) vibrate([120, 60, 120]); // caught
    this.flushPaint();
    this.info = info;
    this.remaining = info.remaining;
    if (prev?.phase !== info.phase && info.phase !== "lobby") sound.play("phase");
    if (info.reset) {
      [...this.ents.keys()].forEach((id) => this.drop(id));
      this.redoStack = [];
      this.myOps = null;
      this.locked = false;
      this.pose = "stand";
      this.found.clear();
      this.spectateId = "";
    }
    if (info.me && (info.reset || info.me !== prev?.me)) {
      Object.assign(this.body, { x: info.x, y: info.y, z: info.z, vy: 0, ground: true });
      this.myOps = null;
      this.redoStack = [];
      this.pose = "stand";
      this.locked = false;
      this.camYaw = Math.atan2(info.x, info.z) || 0;
      this.camPitch = 0.3;
    }
    if (info.phase !== "observe") this.clearGallery();
    let mode: ViewMode;
    if (info.phase === "observe") mode = "gallery";
    else if (info.phase === "prep" && info.role === "hunter") mode = "blind";
    else if (!info.me) {
      mode = this.mode === "freecam" ? "freecam" : "spectate";
      if (prev?.me) {
        this.free.set(this.body.x, 3, this.body.z);
      }
    } else mode = this.mode === "paint" && info.role === "hider" && prev?.me === info.me ? "paint" : "play";
    if (info.phase === "results" || info.phase === "lobby" || info.phase === "intermission") {
      if (mode === "paint") mode = "play";
      this.unlockPointer();
    }
    if (mode === "blind") this.unlockPointer();
    this.mode = mode;
    this.emit(true);
  }

  private upsert(full: EntityFull) {
    const mine = full.e === this.info?.me;
    let r = this.ents.get(full.e);
    const key = Character.keyOf(full.a, full.role);
    let ops = full.ops;
    if (mine && this.myOps) ops = this.myOps;
    if (r && r.char.key !== key) {
      this.scene.remove(r.char.group);
      r.char.dispose();
      const char = new Character(full.a, full.role, this.tile, getSettings().shadows !== "off");
      char.pose = r.char.pose;
      char.setOps([...ops]);
      r.char = char;
      this.scene.add(char.group);
      if (mine) sound.play("pop");
    } else if (!r) {
      const char = new Character(full.a, full.role, this.tile, getSettings().shadows !== "off");
      char.pose = full.pose;
      char.setOps([...ops]);
      r = { full, char, x: full.x, y: full.y, z: full.z, yaw: full.yaw, tx: full.x, ty: full.y, tz: full.z, tyaw: full.yaw, moving: 0, label: null, marker: null };
      this.ents.set(full.e, r);
      this.scene.add(char.group);
      if (mine) {
        this.yaw = full.yaw;
        this.pose = full.pose;
        Object.assign(this.body, { x: full.x, y: full.y, z: full.z });
      }
    } else if (!mine && ops.length !== r.char.ops.length) r.char.setOps([...ops]);
    r.full = full;
    if (mine) this.myOps = r.char.ops;
    else {
      r.tx = full.x;
      r.ty = full.y;
      r.tz = full.z;
      r.tyaw = full.yaw;
      r.char.pose = full.pose;
    }
    if (r.label) this.scene.remove(r.label);
    r.label = null;
    if (full.name && !full.own) {
      r.label = labelSprite(full.role === "hunter" ? `🔍 ${full.name}` : full.name, full.role === "hunter" ? "#b3261e" : "#2b2620");
      this.scene.add(r.label);
    }
    if (full.own && !r.marker) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.12, 4), new THREE.MeshBasicMaterial({ color: full.own === "clone" ? "#7fd3ff" : "#ffd23f", transparent: true, opacity: full.own === "clone" ? 0.55 : 0.9 }));
      m.rotation.x = Math.PI;
      r.marker = m;
      this.scene.add(m);
    }
  }

  private drop(id: string) {
    const r = this.ents.get(id);
    if (!r) return;
    this.scene.remove(r.char.group);
    if (r.label) this.scene.remove(r.label);
    if (r.marker) this.scene.remove(r.marker);
    r.char.dispose();
    this.ents.delete(id);
  }

  private get me() {
    return this.info?.me ? this.ents.get(this.info.me) : undefined;
  }

  private get canAct() {
    const p = this.info?.phase;
    return !!this.me && !this.info?.paused && (p === "prep" || p === "hunt" || p === "practice" || p === "intermission") && this.mode !== "blind";
  }

  private get canPaint() {
    return this.canAct && this.me!.full.role === "hider";
  }

  /* ---------- actions (also used by on-screen buttons) ---------- */

  setTool(t: Tool) {
    this.tool = t;
    this.emit(true);
  }
  setBrush(v: number) {
    this.brush = v;
    this.emit(true);
  }
  setColor(c: string) {
    this.color = c;
    if (this.tool === "eraser" || this.tool === "dropper") this.tool = "brush";
    this.emit(true);
  }
  setColor2(c: string) {
    this.color2 = c;
    this.emit(true);
  }
  setPattern(p: string) {
    this.pattern = p;
    this.emit(true);
  }
  toggleMirror() {
    this.mirror = !this.mirror;
    this.emit(true);
  }
  useSuggestion() {
    if (!this.suggestion) return;
    this.pattern = this.suggestion.p;
    this.color = this.suggestion.c;
    this.color2 = this.suggestion.c2 ?? this.color2;
    this.emit(true);
  }

  togglePaint() {
    if (this.mode === "paint") this.mode = "play";
    else if (this.canPaint) {
      this.mode = "paint";
      this.unlockPointer();
      this.camYaw = this.yaw;
      this.camPitch = 0.24;
    }
    this.emit(true);
  }

  view(side: "front" | "back" | "left" | "right" | "top") {
    this.camYaw = this.yaw + { front: 0, back: Math.PI, left: Math.PI / 2, right: -Math.PI / 2, top: 0 }[side];
    this.camPitch = side === "top" ? 1.35 : 0.1;
  }

  fillAll() {
    if (!this.canPaint) return;
    this.addPaint([{ k: "f", s: this.nextStroke(), part: -1, ...this.paintStyle() }]);
    sound.play("pop");
  }

  private nextStroke() {
    this.stroke = Math.max(this.stroke + 1, Date.now() % 1_000_000_000);
    this.redoStack = [];
    return this.stroke;
  }

  private paintStyle() {
    if (this.tool === "eraser") return { c: "base" };
    return this.pattern === "solid" ? { c: this.color } : { c: this.color, c2: this.color2, p: this.pattern };
  }

  private addPaint(ops: PaintOp[]) {
    const me = this.me;
    if (!me) return;
    me.char.addOps(ops);
    this.myOps = me.char.ops;
    this.pending.push(...ops);
    this.emit();
  }

  private flushPaint() {
    while (this.pending.length) this.send({ t: "paint", ops: this.pending.splice(0, 500) });
  }

  undo() {
    const me = this.me;
    if (!me || !this.canPaint || !me.char.ops.length) return;
    this.flushPaint();
    const s = me.char.ops[me.char.ops.length - 1].s;
    this.redoStack.push(me.char.ops.filter((o) => o.s === s));
    me.char.setOps(me.char.ops.filter((o) => o.s !== s));
    this.myOps = me.char.ops;
    this.send({ t: "unpaint", s });
    this.emit(true);
  }

  redo() {
    if (!this.canPaint) return;
    const ops = this.redoStack.pop();
    if (ops) this.addPaint(ops);
    this.emit(true);
  }

  getOps(): PaintOp[] {
    return this.me ? [...this.me.char.ops] : [];
  }

  applyPreset(ops: PaintOp[]) {
    if (!this.canPaint) return;
    const s = this.nextStroke();
    this.addPaint([{ k: "f", s, part: -1, c: "base" }, ...ops.map((o) => ({ ...o, s }))]);
    sound.play("pop");
  }

  setPose(p: Pose) {
    if (!this.canAct) return;
    const a = this.me!.char.appearance;
    const next = bodyDims(a.shape, a.size, p);
    const now = bodyDims(a.shape, a.size, this.pose);
    const fits = (d: { r: number; h: number }) => !collides(this.boxes, this.body.x, this.body.y + 0.05, this.body.z, Math.min(d.r, 0.55) * 0.7, d.h * 0.85);
    if (!fits(next) && fits(now)) return this.say("Not enough room for that pose here");
    this.pose = p;
    this.send({ t: "pose", pose: p });
    sound.play("click");
    this.emit(true);
  }

  private cycle<T>(list: T[], current: T) {
    return list[(list.indexOf(current) + 1) % list.length];
  }

  cyclePose() {
    this.setPose(this.cycle(POSES.map((p) => p.id), this.pose));
  }

  setBody(patch: { shape?: Shape; size?: Size }) {
    const me = this.me;
    if (!me || !this.canPaint) return;
    const a = { ...me.char.appearance, ...patch };
    const d = bodyDims(a.shape, a.size, this.pose);
    if (collides(this.boxes, this.body.x, this.body.y + 0.05, this.body.z, d.r * 0.8, d.h * 0.9)) return this.say("Not enough room to change here");
    this.flushPaint();
    this.send({ t: "appearance", a: patch });
  }

  cycleShape() {
    const me = this.me;
    if (!me) return;
    const allowed = this.room?.practice ? SHAPES.map((s) => s.id) : (this.room?.settings.shapes ?? []);
    this.setBody({ shape: this.cycle(allowed, me.char.appearance.shape) });
  }
  cycleSize() {
    const me = this.me;
    if (!me) return;
    const allowed = this.room?.practice ? SIZES.map((s) => s.id) : (this.room?.settings.sizes ?? []);
    this.setBody({ size: this.cycle(allowed, me.char.appearance.size) });
  }

  clone() {
    if (!this.canPaint) return;
    this.flushPaint();
    this.sendMove(true);
    this.send({ t: "clone", pose: this.pose });
    sound.play("pop");
  }
  unclone() {
    this.send({ t: "unclone" });
  }
  syncClonePose() {
    this.send({ t: "clonepose", pose: this.pose });
  }
  whistle(kind = "whistle") {
    this.send({ t: "whistle", kind });
  }
  emote(id: string) {
    this.send({ t: "emote", id });
  }

  toggleFreecam() {
    if (this.mode === "freecam") this.mode = this.info?.me ? "play" : "spectate";
    else if (this.info?.phase !== "observe" && this.mode !== "blind" && (this.me?.full.role === "hider" || !this.info?.me || this.info?.phase === "results")) {
      this.mode = "freecam";
      this.free.copy(this.camera.position);
    } else if (this.me?.full.role === "hunter") this.say("Hunters can't use the free camera while playing");
    this.emit(true);
  }

  toggleLock() {
    if (!this.canAct) return;
    this.locked = !this.locked;
    sound.play("click");
    this.emit(true);
  }

  jump() {
    if (!this.canAct || this.mode !== "play" || this.locked || !this.body.ground) return;
    const a = this.me!.char.appearance;
    this.body.vy = sizeDef(a.size).jump;
    this.body.ground = false;
    sound.play("jump");
  }

  interact() {
    if (this.me?.full.role === "hunter") this.tag(0, 0);
    else this.toggleLock();
  }

  cycleSpectate(dir = 1) {
    if (this.mode === "gallery") {
      if (this.gallery.length) this.galleryIndex = (this.galleryIndex + dir + this.gallery.length) % this.gallery.length;
    } else {
      const ids = [...this.ents.keys()];
      if (ids.length) this.spectateId = ids[(ids.indexOf(this.spectateId) + dir + ids.length) % ids.length];
    }
    this.emit(true);
  }

  setJoystick(x: number, y: number) {
    this.joy = { x, y };
  }

  /* ---------- raycasting ---------- */

  private cast(nx: number, ny: number) {
    this.raycaster.setFromCamera(new THREE.Vector2(nx, ny), this.camera);
    this.raycaster.near = 0;
    this.scene.updateMatrixWorld();
  }

  private ownHit(nx: number, ny: number) {
    const me = this.me;
    if (!me) return null;
    this.cast(nx, ny);
    return this.raycaster.intersectObjects(me.char.paintMeshes, false)[0] ?? null;
  }

  sample(nx: number, ny: number) {
    if (!this.world) return;
    this.cast(nx, ny);
    this.raycaster.near = this.camera.near;
    const bodies = [...this.ents.values()].flatMap((r) => r.char.paintMeshes);
    const hit = this.raycaster.intersectObjects([...this.world.meshes, ...bodies], false)[0];
    if (!hit?.uv) return;
    const ch = hit.object.userData.character as Character | undefined;
    if (ch) {
      this.color = ch.atlas.sample(hit.uv);
      this.suggestion = null;
    } else {
      const s = (hit.object as THREE.Mesh).userData.surface as SurfaceInfo;
      const u = ((hit.uv.x % 1) + 1) % 1;
      const v = ((hit.uv.y % 1) + 1) % 1;
      const px = Math.min(s.canvas.width - 1, Math.floor(u * s.canvas.width));
      const py = Math.min(s.canvas.height - 1, Math.floor((1 - v) * s.canvas.height));
      const d = s.canvas.getContext("2d")!.getImageData(px, py, 1, 1).data;
      this.color = "#" + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, "0")).join("");
      const p = PATTERN_FOR[s.t];
      // For patterned surfaces offer a one-click matching pattern: brick mortar is the secondary colour.
      this.suggestion = p ? { c: s.c, c2: s.c2 ?? "#ffffff", p, label: `${s.t} pattern` } : { c: s.c, c2: s.c2, p: "solid", label: "base colour" };
    }
    if (this.tool === "dropper") this.tool = "brush";
    sound.play("click");
    this.emit(true);
  }

  /** Map a hit on the posed body back to the same spot on the resting body. */
  private restPoint(hit: THREE.Intersection) {
    const P = (hit.object as THREE.Mesh).geometry.attributes.position;
    const rest = new THREE.Vector3();
    const corner = new THREE.Vector3();
    [hit.face!.a, hit.face!.b, hit.face!.c].forEach((v, k) => rest.addScaledVector(corner.fromBufferAttribute(P, v), hit.barycoord!.getComponent(k)));
    return rest;
  }

  private dab(hit: THREE.Intersection) {
    const rest = this.restPoint(hit);
    const points: THREE.Vector3[] = [];
    if (this.lastDab && this.lastDab.distanceTo(rest) < 0.45) {
      const n = Math.floor(this.lastDab.distanceTo(rest) / (this.brush * 0.5));
      if (!n && this.lastDab.distanceTo(rest) < this.brush * 0.35) return;
      for (let i = 1; i <= Math.max(1, n); i++) points.push(this.lastDab.clone().lerp(rest, i / Math.max(1, n)));
    } else points.push(rest);
    this.lastDab = rest;
    const style = this.paintStyle();
    const q = (v: number) => Math.round(v * 1000) / 1000;
    this.addPaint(points.map((p) => ({ k: "b" as const, s: this.stroke, x: q(p.x), y: q(p.y), z: q(p.z), r: this.brush, ...style, m: this.mirror ? (1 as const) : undefined })));
    if (Math.random() < 0.4) sound.play("paint");
  }

  tag(nx: number, ny: number) {
    const me = this.me;
    if (!me || me.full.role !== "hunter" || !this.canAct || !this.world) return;
    const phase = this.info!.phase;
    if (phase !== "hunt" && phase !== "practice") return;
    if (performance.now() < this.cooldownUntil) return;
    this.cast(nx, ny);
    // Ignore anything between the camera and the player.
    this.raycaster.near = Math.max(0, this.camera.position.distanceTo(me.char.group.position) - 0.6);
    const bodies = [...this.ents.entries()].filter(([id, r]) => id !== this.info!.me && !r.full.own && r.full.role === "hider").flatMap(([id, r]) => r.char.paintMeshes.map((m) => ((m.userData.e = id), m)));
    const hit = this.raycaster.intersectObjects([...bodies, ...this.world.meshes], false)[0];
    const e = (hit?.object.userData.e as string | undefined) ?? null;
    const d = this.raycaster.ray.direction;
    me.char.swingArm();
    vibrate(25);
    sound.play("shot");
    this.send({ t: "tag", e, dx: d.x, dy: d.y, dz: d.z });
    this.cooldownLen = e ? 0.4 : DIFFICULTY[this.room?.settings.difficulty ?? "normal"].missCd;
    this.cooldownUntil = performance.now() + this.cooldownLen * 1000;
  }

  /* ---------- input ---------- */

  private bind() {
    const el = this.renderer.domElement;
    type Events = WindowEventMap & DocumentEventMap;
    const on = <K extends keyof Events>(target: EventTarget, type: K, fn: (e: Events[K]) => void, opts?: AddEventListenerOptions) => {
      target.addEventListener(type, fn as EventListener, opts);
      this.cleanup.push(() => target.removeEventListener(type, fn as EventListener, opts));
    };
    const actionFor = (code: string) => (Object.entries(getSettings().keys).find(([, k]) => k === code)?.[0] ?? null) as Action | null;

    on<"keydown">(window, "keydown", (e) => {
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      sound.unlock();
      const a = actionFor(e.code);
      if (!a) return;
      if (a === "pause") return this.onUi("pause", true);
      if (this.uiOpen) return;
      e.preventDefault();
      this.held.add(a);
      if (e.repeat) return;
      if (a === "players" || a === "chat" || a === "emote") {
        this.held.delete(a);
        return this.onUi(a, true);
      }
      const acts: Partial<Record<Action, () => void>> = {
        jump: () => this.jump(),
        interact: () => this.interact(),
        pose: () => this.cyclePose(),
        shape: () => this.cycleShape(),
        size: () => this.cycleSize(),
        whistle: () => this.whistle(),
        paint: () => this.togglePaint(),
        clone: () => this.clone(),
        freecam: () => this.toggleFreecam(),
        undo: () => this.undo(),
        redo: () => this.redo(),
      };
      acts[a]?.();
    });
    on<"keyup">(window, "keyup", (e) => {
      const a = actionFor(e.code);
      if (!a) return;
      this.held.delete(a);
      if (a === "players") this.onUi("players", false);
    });
    on<"blur">(window, "blur", () => this.held.clear());

    const ndc = (e: PointerEvent): [number, number] => {
      if (document.pointerLockElement === el) return [0, 0];
      const r = el.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1];
    };

    on<"contextmenu">(el, "contextmenu", (e) => e.preventDefault());
    on<"pointerdown">(el, "pointerdown", (e) => {
      sound.unlock();
      (document.activeElement as HTMLElement | null)?.blur?.();
      const p = { x: e.clientX, y: e.clientY, moved: 0, button: e.button, paint: false };
      this.pointers.set(e.pointerId, p);
      if (document.pointerLockElement !== el) el.setPointerCapture(e.pointerId);
      if (this.mode === "paint" && e.button === 0) {
        const [nx, ny] = ndc(e);
        if (this.tool === "dropper") return this.sample(nx, ny);
        const hit = this.ownHit(nx, ny);
        if (!hit) return;
        if (this.tool === "bucket") {
          this.addPaint([{ k: "f", s: this.nextStroke(), part: shapeModel(this.me!.char.appearance.shape).partAt(...this.restPoint(hit).toArray()), ...this.paintStyle() }]);
          sound.play("pop");
        } else {
          p.paint = true;
          this.nextStroke();
          this.lastDab = null;
          this.dab(hit);
        }
      }
    });
    on<"pointermove">(window, "pointermove", (e) => {
      const s = getSettings();
      const locked = document.pointerLockElement === el;
      const p = this.pointers.get(e.pointerId);
      if (!p && !locked) return;
      const dx = locked ? e.movementX : e.clientX - p!.x;
      const dy = locked ? e.movementY : e.clientY - p!.y;
      if (p) {
        p.x = e.clientX;
        p.y = e.clientY;
        p.moved += Math.abs(dx) + Math.abs(dy);
        if (p.paint) {
          const hit = this.ownHit(...ndc(e));
          if (hit) this.dab(hit);
          else this.lastDab = null;
          return;
        }
      }
      const k = 0.0042 * (e.pointerType === "touch" ? s.camSens * 1.4 : s.mouseSens);
      this.camYaw -= dx * k;
      this.camPitch = Math.max(-0.9, Math.min(1.4, this.camPitch + dy * k * (s.invertY ? -1 : 1)));
    });
    const release = (e: PointerEvent) => {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      this.pointers.delete(e.pointerId);
      if (p.paint) {
        this.flushPaint();
        return;
      }
      if (p.moved > 8 || e.type === "pointercancel") return;
      const [nx, ny] = ndc(e);
      if (p.button === 2) return this.sample(nx, ny);
      if (p.button !== 0) return;
      if (this.mode === "spectate" || this.mode === "gallery") return this.cycleSpectate(1);
      if (this.mode !== "play") return;
      if (e.pointerType === "mouse" && !document.pointerLockElement && !this.lockFailed) {
        try {
          const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
          res?.catch?.(() => (this.lockFailed = true));
        } catch {
          this.lockFailed = true;
        }
        return;
      }
      if (this.me?.full.role === "hunter") this.tag(nx, ny);
    };
    on<"pointerup">(window, "pointerup", release);
    on<"pointercancel">(window, "pointercancel", release);
    on<"wheel">(
      el,
      "wheel",
      (e) => {
        e.preventDefault();
        const f = e.deltaY > 0 ? 1.1 : 0.9;
        if (this.mode === "paint") this.paintDist = Math.max(0.9, Math.min(5, this.paintDist * f));
        else this.camDist = Math.max(1.2, Math.min(9, this.camDist * f));
      },
      { passive: false },
    );
    on<"pointerlockchange">(document, "pointerlockchange", () => {
      if (document.pointerLockElement !== el) {
        if (!this.expectUnlock && !this.uiOpen) this.onUi("pause", true);
        this.expectUnlock = false;
      }
      this.emit(true);
    });
    on<"pointerlockerror">(document, "pointerlockerror", () => (this.lockFailed = true));
  }

  /* ---------- effects & audio ---------- */

  private say(text: string) {
    const id = Math.random();
    this.subtitles.push({ id, text, until: performance.now() + 2600 });
    if (this.subtitles.length > 3) this.subtitles.shift();
    this.emit(true);
  }

  private hear(kind: string, x: number, y: number, z: number) {
    const listener = this.me && this.mode !== "freecam" ? this.me.char.group.position : this.camera.position;
    const d = Math.hypot(x - listener.x, y - listener.y, z - listener.z);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const dir = new THREE.Vector3(x - listener.x, 0, z - listener.z).normalize();
    sound.play(kind, 1.2 / (1 + d * 0.11), d < 0.5 ? 0 : dir.dot(right));
    if (getSettings().subtitles) {
      const side = d < 1.2 ? "right here" : dir.dot(fwd) > 0.7 ? "ahead" : dir.dot(fwd) < -0.7 ? "behind" : dir.dot(right) > 0 ? "to the right" : "to the left";
      this.say(`♪ ${kind} — ${side}${d > 12 ? ", far away" : d < 5 ? ", close" : ""}`);
    }
  }

  private shot(m: Extract<S2C, { t: "shot" }>) {
    const from = new THREE.Vector3(m.x, m.y, m.z);
    const to = new THREE.Vector3(m.tx, m.ty, m.tz);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), new THREE.LineBasicMaterial({ color: m.hit ? "#ffd23f" : "#ffffff", transparent: true }));
    this.scene.add(line);
    this.effects.push({ obj: line, life: 0.2 });
    if (m.hit) {
      sound.play("hit", 0.6);
      const cols = ["#ff5d5d", "#ffd23f", "#4fd1c5", "#9f7aea", "#68d391"];
      for (let i = 0; i < 26; i++) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), new THREE.MeshBasicMaterial({ color: cols[i % 5] }));
        p.position.copy(to);
        this.scene.add(p);
        this.effects.push({ obj: p, life: 0.9, vel: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 4, (Math.random() - 0.5) * 4) });
      }
    }
  }

  /* ---------- gallery ---------- */

  private buildGallery(items: GalleryItem[]) {
    this.clearGallery();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(items.length * 2.6 + 20, 16), new THREE.MeshLambertMaterial({ color: "#8e4a52" }));
    floor.rotation.x = -Math.PI / 2;
    this.galleryScene.add(floor);
    items.forEach((item, i) => {
      // One long exhibition row, so labels never overlap each other.
      const x = (i - (items.length - 1) / 2) * 2.6;
      const z = 0;
      const step = 0;
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.5 + step, 28), new THREE.MeshLambertMaterial({ color: item.mine ? "#e8b84a" : "#d9d0c0" }));
      ped.position.set(x, (0.5 + step) / 2, z);
      const char = new Character(item.a, "hider", this.tile, false);
      char.setOps([...item.ops]);
      char.group.position.set(x, 0.5 + step, z);
      const label = labelSprite(`#${i + 1} ${item.name}${item.mine ? " (you)" : ""}`);
      label.position.set(x, 0.5 + step + char.height + 0.3, z);
      this.galleryScene.add(ped, char.group, label);
      this.gallery.push({ item, char, x, z });
    });
    this.galleryIndex = 0;
    this.camYaw = 0;
    this.camPitch = 0.25;
    this.emit(true);
  }

  private clearGallery() {
    if (!this.gallery.length) return;
    this.gallery.forEach((g) => g.char.dispose());
    this.gallery = [];
    this.galleryScene.children.filter((c) => !(c as THREE.Light).isLight).forEach((c) => this.galleryScene.remove(c));
  }

  /* ---------- loop ---------- */

  private sendMove(force = false) {
    if (!this.me || !this.canAct) return;
    const q = (v: number) => Math.round(v * 100) / 100;
    const moving = this.me.moving;
    const msg = { t: "move" as const, x: q(this.body.x), y: q(this.body.y), z: q(this.body.z), yaw: q(this.yaw), m: moving };
    const key = JSON.stringify(msg);
    if (!force && key === this.lastSent && performance.now() - this.stepAt < 900) return;
    this.lastSent = key;
    this.send(msg);
  }

  private move(dt: number) {
    const me = this.me;
    if (!me) return;
    const role = me.full.role;
    const a = me.char.appearance;
    let fx = 0;
    let fz = 0;
    if (this.mode === "play" && !this.uiOpen) {
      fz = (this.held.has("forward") ? 1 : 0) - (this.held.has("back") ? 1 : 0) - this.joy.y;
      fx = (this.held.has("right") ? 1 : 0) - (this.held.has("left") ? 1 : 0) + this.joy.x;
    }
    if (!this.canAct) fx = fz = 0;
    if (this.locked) {
      this.yaw -= fx * dt * 2.2;
      fx = fz = 0;
    }
    let mag = Math.hypot(fx, fz);
    if (mag < 0.12) mag = 0;
    let dx = 0;
    let dz = 0;
    if (mag) {
      if (this.pose !== "stand" && this.pose !== "crouch" && this.pose !== "hide" && this.pose !== "pancake") {
        this.pose = "stand";
        this.send({ t: "pose", pose: "stand" });
      }
      const speed = (role === "hunter" ? HUNTER_SPEED : sizeDef(a.size).speed) * (this.pose === "stand" ? 1 : 0.45) * Math.min(1, mag);
      const s = Math.sin(this.camYaw);
      const c = Math.cos(this.camYaw);
      const wx = (-s * fz + c * fx) / mag;
      const wz = (-c * fz - s * fx) / mag;
      dx = wx * speed * dt;
      dz = wz * speed * dt;
      if (this.pose !== "pancake") this.yaw = lerpAngle(this.yaw, Math.atan2(wx, wz), Math.min(1, dt * 12));
      if (getSettings().autoCamera && !this.pointers.size && fz >= 0) this.camYaw = lerpAngle(this.camYaw, this.yaw + Math.PI, dt * 1.2);
    }
    if (this.info?.paused) return;
    const d = bodyDims(a.shape, a.size, this.pose);
    const r = Math.min(d.r, 0.55);
    const bx = this.body.x;
    const bz = this.body.z;
    moveBody(this.body, dx, dz, dt, r, d.h, this.boxes, this.map!.size);
    me.moving = Math.hypot(this.body.x - bx, this.body.z - bz) > dt * 0.3 ? 1 : 0;
    if (me.moving && this.body.ground && this.time - this.stepAt > 0.34) {
      this.stepAt = this.time;
      sound.play("step");
    }
  }

  private setNear(near: number) {
    if (Math.abs(this.camera.near - near) < 0.001) return;
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
  }

  /** With `cutaway`, the camera keeps its distance and clips away whatever is in front instead of zooming in. */
  private placeCamera(target: THREE.Vector3, dist: number, cutaway = 0) {
    const cp = Math.cos(this.camPitch);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    const hit = rayBoxes(this.viewBoxes, target.x, target.y, target.z, dir.x, dir.y, dir.z, dist + 0.25);
    const blocked = hit - 0.2 < dist;
    // In tight corners keep a readable distance and clip the obstruction away instead.
    const tight = !cutaway && hit - 0.2 < 1;
    const d = cutaway ? dist : tight ? Math.min(dist, 1.6) : Math.min(dist, hit - 0.2);
    this.setNear(cutaway && blocked ? Math.max(0.05, dist - cutaway) : tight ? Math.max(0.05, d - 0.7) : 0.05);
    this.camera.position.copy(target).addScaledVector(dir, d);
    this.camera.position.y = Math.max(0.12, this.camera.position.y);
    this.camera.lookAt(target);
  }

  private updateCamera(dt: number) {
    const look = () => new THREE.Vector3(-Math.sin(this.camYaw) * Math.cos(this.camPitch), -Math.sin(this.camPitch), -Math.cos(this.camYaw) * Math.cos(this.camPitch));
    if (this.mode !== "paint") this.setNear(0.05);
    if (this.mode === "gallery") {
      const g = this.gallery[this.galleryIndex];
      if (g) {
        const t = new THREE.Vector3(g.x, g.char.group.position.y + g.char.height * 0.55, g.z);
        const cp = Math.cos(this.camPitch);
        const want = t.clone().add(new THREE.Vector3(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp).multiplyScalar(this.camDist + g.char.height * 0.3));
        this.camera.position.lerp(want, Math.min(1, dt * 8));
        this.camera.lookAt(t);
      }
      return;
    }
    if (this.mode === "freecam") {
      const f = (this.held.has("forward") ? 1 : 0) - (this.held.has("back") ? 1 : 0) - this.joy.y;
      const s = (this.held.has("right") ? 1 : 0) - (this.held.has("left") ? 1 : 0) + this.joy.x;
      const u = (this.held.has("jump") ? 1 : 0) - (this.held.has("down") ? 1 : 0);
      const fwd = look();
      const right = new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw));
      this.free.addScaledVector(fwd, f * dt * 8).addScaledVector(right, s * dt * 8);
      this.free.y = Math.max(0.3, Math.min(14, this.free.y + u * dt * 6));
      if (this.map) {
        this.free.x = Math.max(-this.map.size[0] / 2, Math.min(this.map.size[0] / 2, this.free.x));
        this.free.z = Math.max(-this.map.size[1] / 2, Math.min(this.map.size[1] / 2, this.free.z));
      }
      this.camera.position.copy(this.free);
      this.camera.lookAt(this.free.clone().add(fwd));
      return;
    }
    if (this.mode === "spectate" || !this.me) {
      if (!this.ents.has(this.spectateId)) this.spectateId = this.ents.keys().next().value ?? "";
      const r = this.ents.get(this.spectateId);
      const t = r ? new THREE.Vector3(r.x, r.y + r.char.height * 0.8, r.z) : new THREE.Vector3(0, 1, 0);
      if (!r) {
        this.camPitch = Math.max(this.camPitch, 0.6);
        this.camYaw += dt * 0.1;
      }
      this.placeCamera(t, r ? this.camDist : 14);
      return;
    }
    const ch = this.me.char;
    const scale = sizeDef(ch.appearance.size).scale;
    const h = shapeDef(ch.appearance.shape).height * scale;
    if (this.mode === "paint") {
      const ph = bodyDims(ch.appearance.shape, ch.appearance.size, this.pose).h;
      if (!this.uiOpen) this.camYaw += ((this.held.has("right") ? 1 : 0) - (this.held.has("left") ? 1 : 0)) * dt * 2.5;
      this.placeCamera(new THREE.Vector3(this.body.x, this.body.y + ph * 0.5, this.body.z), this.paintDist * Math.max(0.65, scale), 0.75 * scale);
      return;
    }
    const t = new THREE.Vector3(this.body.x, this.body.y + (this.me.full.role === "hunter" ? EYE + 0.35 : h * 0.8 + 0.2), this.body.z);
    if (this.me.full.role === "hunter") t.add(new THREE.Vector3(Math.cos(this.camYaw), 0, -Math.sin(this.camYaw)).multiplyScalar(0.32));
    this.placeCamera(t, this.camDist * Math.max(0.6, Math.pow(scale, 0.6)) * (this.me.full.role === "hunter" ? 0.8 : 1));
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const fps = getSettings().fps;
    if (fps && now - this.last < 1000 / fps - 2) return;
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.time += dt;
    if (!this.info || !this.map) return;

    this.move(dt);
    const meId = this.info.me;
    for (const [id, r] of this.ents) {
      if (id === meId) {
        r.x = this.body.x;
        r.y = this.body.y;
        r.z = this.body.z;
        r.yaw = this.yaw;
        r.char.pose = this.pose;
      } else {
        const k = Math.min(1, dt * 12);
        r.x += (r.tx - r.x) * k;
        r.y += (r.ty - r.y) * k;
        r.z += (r.tz - r.z) * k;
        r.yaw = lerpAngle(r.yaw, r.tyaw, k);
      }
      r.char.group.position.set(r.x, r.y, r.z);
      r.char.group.rotation.y = r.yaw;
      const speed = r.moving ? (r.full.role === "hunter" ? HUNTER_SPEED : 4) : 0;
      r.char.update(dt, this.time, speed, id === meId ? !this.body.ground : false, this.info.phase === "results");
      const top = r.y + r.char.height + 0.18;
      if (r.label) {
        r.label.position.set(r.x, top, r.z);
        r.label.visible = getSettings().nametags;
      }
      if (this.found.has(id) && !r.marker) {
        r.marker = labelSprite("✓ found", "#1f7a3d");
        this.scene.add(r.marker);
      }
      // Keep tags a steady on-screen size when the camera is close.
      for (const tag of [r.label, r.marker]) {
        const base = tag?.userData.base as THREE.Vector3 | undefined;
        if (tag && base) tag.scale.copy(base).multiplyScalar(Math.min(1, Math.max(0.3, this.camera.position.distanceTo(tag.position) / 7)));
      }
      if (r.marker) {
        r.marker.position.set(r.x, top + 0.12 + Math.sin(this.time * 3) * 0.04, r.z);
        r.marker.visible = !(id === meId && (this.mode === "paint" || r.full.role === "hunter"));
      }
    }
    for (const g of this.gallery) {
      g.char.group.rotation.y = this.gallery[this.galleryIndex] === g ? g.char.group.rotation.y + dt * 0.7 : 0;
      g.char.update(dt, this.time, 0);
    }
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life -= dt;
      if (fx.vel) {
        fx.vel.y -= 9 * dt;
        fx.obj.position.addScaledVector(fx.vel, dt);
      }
      if (fx.life <= 0) {
        this.scene.remove(fx.obj);
        (fx.obj as THREE.Mesh).geometry.dispose();
        ((fx.obj as THREE.Mesh).material as THREE.Material).dispose();
        this.effects.splice(i, 1);
      }
    }
    this.updateCamera(dt);
    this.renderer.render(this.mode === "gallery" ? this.galleryScene : this.scene, this.camera);

    if (now - this.netAt > 66) {
      this.netAt = now;
      this.sendMove();
      this.flushPaint();
    }
    const secs = Math.ceil(this.remaining);
    if (secs !== this.lastTick && secs <= 5 && secs > 0 && !this.info.paused && this.info.phase !== "results") sound.play("tick");
    this.lastTick = secs;
    this.emit();
  };

  private emit(force = false) {
    const now = performance.now();
    if (!force && now - this.hudAt < 140) return;
    this.hudAt = now;
    this.subtitles = this.subtitles.filter((s) => s.until > now);
    const me = this.me;
    const g = this.gallery[this.galleryIndex];
    const spec = this.ents.get(this.spectateId);
    this.onHud({
      info: this.info,
      remaining: this.remaining,
      mode: this.mode,
      role: me?.full.role ?? (this.info?.role === "hunter" ? "hunter" : "spectator"),
      locked: this.locked,
      pose: this.pose,
      shape: me?.char.appearance.shape ?? "blobby",
      size: me?.char.appearance.size ?? "normal",
      cooldown: Math.max(0, (this.cooldownUntil - now) / 1000 / this.cooldownLen),
      tool: this.tool,
      brush: this.brush,
      color: this.color,
      color2: this.color2,
      pattern: this.pattern,
      mirror: this.mirror,
      suggestion: this.suggestion,
      canUndo: !!me?.char.ops.length,
      canRedo: !!this.redoStack.length,
      clones: [...this.ents.values()].filter((r) => r.full.own === "clone").length,
      found: this.found.size,
      subtitles: this.subtitles,
      spectating: spec?.full.name ?? (spec ? "a chameleon" : ""),
      exhibit: g ? { index: this.galleryIndex + 1, total: this.gallery.length, name: g.item.name, mine: g.item.mine } : null,
      pointerLocked: document.pointerLockElement === this.renderer.domElement,
      moving: !!me?.moving,
      airborne: !this.body.ground,
      filled: !!me?.char.ops.some((o) => o.k === "f" && o.part < 0),
    });
  }

  drawMinimap(canvas: HTMLCanvasElement) {
    const map = this.map;
    if (!map) return;
    const g = canvas.getContext("2d")!;
    const s = canvas.width / Math.max(map.size[0], map.size[1]);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.save();
    g.translate(canvas.width / 2, canvas.height / 2);
    g.fillStyle = "rgba(255,248,235,0.85)";
    g.fillRect((-map.size[0] / 2) * s, (-map.size[1] / 2) * s, map.size[0] * s, map.size[1] * s);
    g.fillStyle = "#8b7565";
    for (const b of this.boxes) if (b.y1 - b.y0 > 1.5 && b.y0 < 1) g.fillRect(b.x0 * s, b.z0 * s, Math.max(1.5, (b.x1 - b.x0) * s), Math.max(1.5, (b.z1 - b.z0) * s));
    for (const [id, r] of this.ents) {
      if (r.full.role !== "hunter" && id !== this.info?.me) continue;
      g.fillStyle = id === this.info?.me ? "#2563eb" : "#dc2626";
      g.beginPath();
      g.arc(r.x * s, r.z * s, 3.5, 0, 7);
      g.fill();
      if (id === this.info?.me) {
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(r.x * s, r.z * s);
        g.lineTo(r.x * s - Math.sin(this.camYaw) * 9, r.z * s - Math.cos(this.camYaw) * 9);
        g.stroke();
      }
    }
    g.restore();
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.unlockPointer();
    this.cleanup.forEach((f) => f());
    [...this.ents.keys()].forEach((id) => this.drop(id));
    this.clearGallery();
    this.world?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
