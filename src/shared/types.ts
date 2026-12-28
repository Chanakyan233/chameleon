export type Shape = "blobby" | "cubic" | "macho" | "octopus" | "polygon";
export type Size = "petite" | "normal" | "plump";
export type Pose =
  | "stand"
  | "sit"
  | "lie"
  | "curl"
  | "crouch"
  | "hide"
  | "pancake"
  | "star"
  | "cactus"
  | "lean"
  | "overhead"
  | "flamingo"
  | "handstand"
  | "teapot";
export type Mode = "infection" | "double" | "chicken" | "team";
export type Role = "hider" | "hunter" | "spectator";
export type Phase = "lobby" | "prep" | "observe" | "hunt" | "intermission" | "results" | "practice";
export type Difficulty = "easy" | "normal" | "hard";
export type Visibility = "public" | "private" | "friends";

export interface Appearance {
  shape: Shape;
  size: Size;
  hat: string;
  glasses: string;
  outfit: string;
  face: string;
  victory: string;
}

/** Paint operation. Coordinates are in rest-pose body space, so every client replays identically. */
export type PaintOp =
  | { k: "b"; s: number; x: number; y: number; z: number; r: number; c: string; c2?: string; p?: string; m?: 1 }
  | { k: "f"; s: number; part: number; c: string; c2?: string; p?: string };

export interface MatchSettings {
  mode: Mode;
  mapId: string;
  hunters: number;
  maxPlayers: number;
  prepTime: number;
  huntTime: number;
  observeTime: number;
  paintTime: number;
  rounds: number;
  difficulty: Difficulty;
  forcedTaunt: boolean;
  tauntInterval: number;
  clones: number;
  shapes: Shape[];
  sizes: Size[];
  mapVoting: boolean;
}

export interface PlayerView {
  id: number;
  name: string;
  level: number;
  ready: boolean;
  connected: boolean;
  team: number;
  score: number;
  found: number;
  role: Role | null;
  caught: boolean;
  appearance: Appearance;
}

export interface RoomView {
  code: string;
  name: string;
  hostId: number;
  visibility: Visibility;
  practice: boolean;
  auto: boolean;
  settings: MatchSettings;
  players: PlayerView[];
  votes: Record<string, number>;
  myVote: string | null;
  phase: Phase;
  round: number;
  teamScores: [number, number];
  mapName: string;
  activeMapId: string;
  customMap: CustomMapData | null;
  startingIn: number | null;
}

export interface EntityFull {
  e: string;
  a: Appearance;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pose: Pose;
  role: "hider" | "hunter";
  name?: string;
  own?: "avatar" | "clone" | "statue";
  ops: PaintOp[];
}

/** [id, x, y, z, yaw, pose, moving] */
export type SnapRow = [string, number, number, number, number, Pose, number];

export interface GalleryItem {
  gid: string;
  name: string;
  a: Appearance;
  ops: PaintOp[];
  mine: boolean;
}

export interface ResultRow {
  id: number;
  name: string;
  team: number;
  score: number;
  catches: number;
  survived: boolean;
  won: boolean;
  xp: number;
  coins: number;
  achievements: string[];
  levelUp: number | null;
}

export interface MatchResults {
  mode: Mode;
  headline: string;
  duration: number;
  teamScores: [number, number];
  rows: ResultRow[];
}

export interface PhaseInfo {
  phase: Phase;
  remaining: number;
  paused: boolean;
  round: number;
  rounds: number;
  role: Role;
  me: string | null;
  x: number;
  y: number;
  z: number;
  reset: boolean;
}

export type C2S =
  | { t: "create"; visibility: Visibility; settings?: Partial<MatchSettings>; name?: string; practice?: boolean }
  | { t: "join"; code: string }
  | { t: "quick"; mode?: Mode }
  | { t: "leave" }
  | { t: "ready"; v: boolean }
  | { t: "settings"; s: Partial<MatchSettings>; visibility?: Visibility }
  | { t: "vote"; map: string }
  | { t: "appearance"; a: Partial<Appearance> }
  | { t: "start" }
  | { t: "pause" }
  | { t: "end" }
  | { t: "lobby" }
  | { t: "kick"; id: number }
  | { t: "team"; id: number; team: number }
  | { t: "move"; x: number; y: number; z: number; yaw: number; m: number }
  | { t: "pose"; pose: Pose }
  | { t: "paint"; ops: PaintOp[] }
  | { t: "unpaint"; s: number }
  | { t: "tag"; e: string | null; dx: number; dy: number; dz: number }
  | { t: "identify"; e: string; gid: string }
  | { t: "clone"; pose: Pose }
  | { t: "clonepose"; pose: Pose }
  | { t: "unclone" }
  | { t: "whistle"; kind: string }
  | { t: "emote"; id: string }
  | { t: "chat"; text: string }
  | { t: "invite"; id: number }
  | { t: "ping"; ts: number };

export type S2C =
  | { t: "welcome"; id: number; name: string; inRoom: boolean }
  | { t: "room"; room: RoomView }
  | { t: "left"; reason?: string }
  | { t: "phase"; info: PhaseInfo }
  | { t: "ents"; list: EntityFull[] }
  | { t: "gone"; ids: string[] }
  | { t: "snap"; rows: SnapRow[]; remaining: number }
  | { t: "paint"; e: string; ops: PaintOp[] }
  | { t: "unpaint"; e: string; s: number }
  | { t: "correct"; x: number; y: number; z: number }
  | { t: "sound"; kind: string; x: number; y: number; z: number }
  | { t: "emote"; e: string; id: string }
  | { t: "shot"; x: number; y: number; z: number; tx: number; ty: number; tz: number; hit: boolean }
  | { t: "notice"; text: string; tone: "good" | "bad" | "info" }
  | { t: "found"; ids: string[] }
  | { t: "identify"; e: string }
  | { t: "gallery"; items: GalleryItem[] }
  | { t: "chat"; from: number; name: string; text: string }
  | { t: "results"; results: MatchResults }
  | { t: "invite"; from: number; name: string; code: string }
  | { t: "error"; msg: string }
  | { t: "pong"; ts: number };

export interface CustomObject {
  p: string;
  x: number;
  y: number;
  z: number;
  r: number;
  s: number;
  w?: number;
  h?: number;
  d?: number;
  c?: string;
  t?: string;
}

export interface CustomTexture {
  pal: string[];
  px: string;
}

export interface CustomMapData {
  size: [number, number];
  floor: { c: string; t: string };
  sky: string;
  objects: CustomObject[];
  textures: CustomTexture[];
}
