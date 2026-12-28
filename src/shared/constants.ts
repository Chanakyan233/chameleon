import type { Appearance, Difficulty, MatchSettings, Mode, Pose, Shape, Size } from "./types";

export const BASE_COLOR = "#fbfaf8";
export const MAX_PLAYERS = 24;
export const EYE = 0.85;

export const SHAPES: { id: Shape; name: string; icon: string; radius: number; height: number; desc: string }[] = [
  { id: "blobby", name: "Blobby", icon: "⚪", radius: 0.28, height: 1.2, desc: "Soft and round. Great all-rounder." },
  { id: "cubic", name: "Cubic", icon: "⬜", radius: 0.3, height: 1.15, desc: "Boxy. Poses as crates and furniture." },
  { id: "macho", name: "Macho", icon: "💪", radius: 0.38, height: 1.3, desc: "Broad shoulders. Passes for chunky objects." },
  { id: "octopus", name: "Octopus", icon: "🐙", radius: 0.4, height: 0.95, desc: "Low and wide. Perfect for bushes and clutter." },
  { id: "polygon", name: "Polygon", icon: "🔷", radius: 0.3, height: 1.2, desc: "Faceted. Blends with rocks and sculptures." },
];

export const SIZES: { id: Size; name: string; scale: number; speed: number; jump: number; desc: string }[] = [
  { id: "petite", name: "Petite", scale: 0.5, speed: 3.5, jump: 4.6, desc: "Half size: fits under beds and tables." },
  { id: "normal", name: "Normal", scale: 1, speed: 4, jump: 5.2, desc: "Standard size." },
  { id: "plump", name: "Plump", scale: 2, speed: 3.6, jump: 6, desc: "Double size: easy to spot, but imitates big furniture." },
];

export const HUNTER_SPEED = 4.8;

export const POSES: { id: Pose; name: string; icon: string; h: number; r: number }[] = [
  { id: "stand", name: "Standing", icon: "🧍", h: 1, r: 1 },
  { id: "sit", name: "Sitting", icon: "🪑", h: 0.72, r: 1 },
  { id: "lie", name: "Lying down", icon: "🛌", h: 0.4, r: 1.15 },
  { id: "curl", name: "Curled up", icon: "🌰", h: 0.45, r: 1 },
  { id: "crouch", name: "Crouching", icon: "🦆", h: 0.78, r: 1 },
  { id: "hide", name: "Hiding", icon: "🙈", h: 0.95, r: 0.9 },
  { id: "pancake", name: "Pancake", icon: "🥞", h: 1, r: 0.55 },
  { id: "star", name: "Starfish", icon: "⭐", h: 1, r: 1.2 },
  { id: "cactus", name: "Strongman", icon: "💪", h: 1, r: 1.2 },
  { id: "overhead", name: "Arms up", icon: "🙆", h: 1.02, r: 1 },
  { id: "lean", name: "Diving", icon: "🤿", h: 0.85, r: 1.3 },
  { id: "flamingo", name: "Flamingo", icon: "🦩", h: 1.05, r: 0.9 },
  { id: "handstand", name: "Handstand", icon: "🤸", h: 1, r: 1 },
  { id: "teapot", name: "Teapot", icon: "🫖", h: 1, r: 1.1 },
];

export const MODES: { id: Mode; name: string; icon: string; tagline: string; rules: string[] }[] = [
  {
    id: "infection",
    name: "Infection",
    icon: "🦠",
    tagline: "Every chameleon you catch joins the hunt.",
    rules: [
      "Players split into hunters and chameleons.",
      "Chameleons paint themselves and hide during preparation.",
      "A caught chameleon becomes a hunter.",
      "Ends when everyone is caught or time runs out. Survivors win.",
    ],
  },
  {
    id: "double",
    name: "Double",
    icon: "👯",
    tagline: "Hide first, then everyone hunts everyone.",
    rules: [
      "Everyone paints and hides during preparation.",
      "Your painted body stays hidden while you return as a seeker.",
      "Find as many other players as you can (+100 each).",
      "First to find everyone wins; otherwise the most finds wins.",
    ],
  },
  {
    id: "chicken",
    name: "Reverse Chicken Race",
    icon: "🐔",
    tagline: "Study the exhibits, then find and identify them.",
    rules: [
      "Limited time to paint yourself and hide.",
      "Every painted character goes on display on a pedestal.",
      "Observe carefully, then hunt for the hidden originals.",
      "+100 for locating someone, +50 for naming who they are.",
    ],
  },
  {
    id: "team",
    name: "Team Battle",
    icon: "⚔️",
    tagline: "Two teams swap between hiding and seeking.",
    rules: [
      "Players are divided into two teams.",
      "One team hides while the other searches.",
      "Roles swap every round.",
      "The team that finds the most chameleons wins.",
    ],
  },
];

export const DIFFICULTY: Record<Difficulty, { name: string; range: number; missCd: number; minimap: boolean; desc: string }> = {
  easy: { name: "Easy", range: 6, missCd: 0.7, minimap: true, desc: "Long tag reach, short miss penalty, minimap." },
  normal: { name: "Normal", range: 4.5, missCd: 1.5, minimap: true, desc: "Balanced." },
  hard: { name: "Hard", range: 3.5, missCd: 3, minimap: false, desc: "Short reach, heavy miss penalty, no minimap." },
};

export const DEFAULT_SETTINGS: MatchSettings = {
  mode: "infection",
  mapId: "mansion",
  hunters: 1,
  maxPlayers: 12,
  prepTime: 60,
  huntTime: 180,
  observeTime: 25,
  paintTime: 90,
  rounds: 1,
  difficulty: "normal",
  forcedTaunt: true,
  tauntInterval: 35,
  clones: 2,
  shapes: ["blobby", "cubic", "macho", "octopus", "polygon"],
  sizes: ["petite", "normal", "plump"],
  mapVoting: true,
};

export const DEFAULT_APPEARANCE: Appearance = {
  shape: "blobby",
  size: "normal",
  hat: "none",
  glasses: "none",
  outfit: "none",
  face: "none",
  victory: "cheer",
};

export const PATTERNS = [
  { id: "solid", name: "Solid" },
  { id: "brick", name: "Brick" },
  { id: "stripes", name: "Stripes" },
  { id: "vstripes", name: "Pinstripe" },
  { id: "checker", name: "Checker" },
  { id: "dots", name: "Dots" },
  { id: "wood", name: "Wood" },
  { id: "speckle", name: "Speckle" },
  { id: "diamond", name: "Wallpaper" },
];

export type Slot = "hat" | "glasses" | "outfit" | "face" | "victory" | "emote";
export interface Cosmetic {
  id: string;
  slot: Slot;
  name: string;
  icon: string;
  price: number;
  level: number;
  season?: boolean;
}

const c = (slot: Slot, id: string, name: string, icon: string, price = 0, level = 1, season = false): Cosmetic => ({
  slot,
  id,
  name,
  icon,
  price,
  level,
  season,
});

export const COSMETICS: Cosmetic[] = [
  c("hat", "none", "No hat", "🚫"),
  c("hat", "cap", "Painter's beret", "🎨"),
  c("hat", "party", "Party cone", "🥳", 60),
  c("hat", "flower", "Flower sprout", "🌸", 90),
  c("hat", "beanie", "Cosy beanie", "🧶", 120, 2),
  c("hat", "chef", "Chef hat", "👨‍🍳", 180, 3),
  c("hat", "tophat", "Top hat", "🎩", 250, 5),
  c("hat", "propeller", "Propeller cap", "🚁", 320, 7),
  c("hat", "wizard", "Wizard hat", "🧙", 400, 9),
  c("hat", "crown", "Golden crown", "👑", 900, 12),
  c("hat", "halo", "Season halo", "😇", 0, 1, true),
  c("glasses", "none", "No glasses", "🚫"),
  c("glasses", "round", "Round specs", "👓"),
  c("glasses", "shades", "Cool shades", "🕶️", 100, 2),
  c("glasses", "star", "Star glasses", "🤩", 220, 4),
  c("glasses", "monocle", "Monocle", "🧐", 260, 6),
  c("outfit", "none", "Plain white", "⚪"),
  c("outfit", "scarf", "Red scarf", "🧣", 80),
  c("outfit", "bowtie", "Bow tie", "🎀", 120, 2),
  c("outfit", "apron", "Artist apron", "🖌️", 200, 3),
  c("outfit", "cape", "Hero cape", "🦸", 350, 6),
  c("outfit", "tutu", "Tutu", "🩰", 300, 5),
  c("outfit", "medal", "Season medal", "🏅", 0, 1, true),
  c("face", "none", "Blank (classic)", "⚪"),
  c("face", "smile", "Smile", "🙂"),
  c("face", "grin", "Big grin", "😁"),
  c("face", "surprised", "Surprised", "😮"),
  c("face", "sleepy", "Sleepy", "😌", 80),
  c("face", "wink", "Wink", "😉", 120, 2),
  c("face", "tongue", "Cheeky tongue", "😛", 200, 4),
  c("face", "blush", "Blushing", "☺️", 240, 5),
  c("victory", "cheer", "Cheer jump", "🙌"),
  c("victory", "spin", "Tornado spin", "🌀", 150, 3),
  c("victory", "dance", "Wiggle dance", "💃", 250, 5),
  c("victory", "flip", "Backflip", "🤸", 450, 8),
  c("emote", "wave", "Wave", "👋"),
  c("emote", "laugh", "Laugh", "😂"),
  c("emote", "bow", "Bow", "🙇"),
  c("emote", "dance", "Dance", "🕺", 100, 2),
  c("emote", "spin", "Spin", "🌀", 140, 3),
  c("emote", "flex", "Flex", "💪", 180, 4),
];

export const TAUNTS = [
  { id: "whistle", name: "Whistle", icon: "😗" },
  { id: "boing", name: "Boing", icon: "🌀" },
  { id: "giggle", name: "Giggle", icon: "🤭" },
  { id: "raspberry", name: "Raspberry", icon: "😝" },
  { id: "honk", name: "Honk", icon: "📯" },
  { id: "meow", name: "Meow", icon: "🐱" },
];

export const QUICK_CHAT = [
  "Ready when you are!",
  "Good luck!",
  "Nice camouflage!",
  "I can see you… 👀",
  "You'll never find me!",
  "So close!",
  "That was hilarious 😂",
  "Good game!",
  "Rematch?",
];

export interface PlayerStats {
  matches: number;
  wins: number;
  catches: number;
  survivals: number;
  fooled: number;
  clones: number;
  whistles: number;
  strokes: number;
  identifies: number;
  timesCaught: number;
  streak: number;
  bestStreak: number;
  published: number;
  friends: number;
  modes: Partial<Record<Mode, number>>;
}

export const EMPTY_STATS: PlayerStats = {
  matches: 0,
  wins: 0,
  catches: 0,
  survivals: 0,
  fooled: 0,
  clones: 0,
  whistles: 0,
  strokes: 0,
  identifies: 0,
  timesCaught: 0,
  streak: 0,
  bestStreak: 0,
  published: 0,
  friends: 0,
  modes: {},
};

type StatKey = Exclude<keyof PlayerStats, "modes">;

export const ACHIEVEMENTS: { id: string; name: string; desc: string; icon: string; stat: StatKey | "allModes" | "level"; goal: number; coins: number }[] = [
  { id: "first_match", name: "Fresh Paint", desc: "Finish your first match", icon: "🎨", stat: "matches", goal: 1, coins: 50 },
  { id: "first_catch", name: "Gotcha!", desc: "Catch your first chameleon", icon: "🔎", stat: "catches", goal: 1, coins: 50 },
  { id: "catch25", name: "Eagle Eye", desc: "Catch 25 chameleons", icon: "🦅", stat: "catches", goal: 25, coins: 200 },
  { id: "catch100", name: "Master Detective", desc: "Catch 100 chameleons", icon: "🕵️", stat: "catches", goal: 100, coins: 600 },
  { id: "survivor", name: "Invisible", desc: "Survive a round", icon: "🫥", stat: "survivals", goal: 1, coins: 80 },
  { id: "survivor15", name: "Part of the Wall", desc: "Survive 15 rounds", icon: "🧱", stat: "survivals", goal: 15, coins: 300 },
  { id: "fool", name: "Double Trouble", desc: "Fool a hunter with a clone", icon: "👯", stat: "fooled", goal: 1, coins: 100 },
  { id: "painter", name: "Prolific Painter", desc: "Make 500 brush strokes", icon: "🖌️", stat: "strokes", goal: 500, coins: 250 },
  { id: "whistler", name: "Songbird", desc: "Whistle 50 times", icon: "🎶", stat: "whistles", goal: 50, coins: 150 },
  { id: "curator", name: "Curator", desc: "Identify 10 hidden players", icon: "🖼️", stat: "identifies", goal: 10, coins: 200 },
  { id: "win1", name: "Winner", desc: "Win a match", icon: "🏆", stat: "wins", goal: 1, coins: 80 },
  { id: "win25", name: "Champion", desc: "Win 25 matches", icon: "👑", stat: "wins", goal: 25, coins: 500 },
  { id: "streak3", name: "On a Roll", desc: "Win 3 matches in a row", icon: "🔥", stat: "bestStreak", goal: 3, coins: 200 },
  { id: "allmodes", name: "Jack of All Modes", desc: "Play all four game modes", icon: "🎲", stat: "allModes", goal: 4, coins: 200 },
  { id: "friend", name: "Better Together", desc: "Make a friend", icon: "🤝", stat: "friends", goal: 1, coins: 80 },
  { id: "mapmaker", name: "Architect", desc: "Publish a custom map", icon: "🏗️", stat: "published", goal: 1, coins: 150 },
  { id: "level10", name: "Seasoned", desc: "Reach level 10", icon: "⭐", stat: "level", goal: 10, coins: 400 },
];

export interface MissionDef {
  id: string;
  text: string;
  stat: StatKey;
  goal: number;
  coins: number;
  xp: number;
}

export const DAILY_POOL: MissionDef[] = [
  { id: "d_play", text: "Play 3 matches", stat: "matches", goal: 3, coins: 60, xp: 80 },
  { id: "d_catch", text: "Catch 3 chameleons", stat: "catches", goal: 3, coins: 70, xp: 90 },
  { id: "d_survive", text: "Survive 1 round", stat: "survivals", goal: 1, coins: 80, xp: 90 },
  { id: "d_win", text: "Win a match", stat: "wins", goal: 1, coins: 80, xp: 100 },
  { id: "d_paint", text: "Make 60 brush strokes", stat: "strokes", goal: 60, coins: 50, xp: 60 },
  { id: "d_whistle", text: "Whistle 5 times", stat: "whistles", goal: 5, coins: 50, xp: 60 },
  { id: "d_clone", text: "Place 3 clones", stat: "clones", goal: 3, coins: 50, xp: 60 },
];

export const WEEKLY_POOL: MissionDef[] = [
  { id: "w_play", text: "Play 15 matches", stat: "matches", goal: 15, coins: 300, xp: 400 },
  { id: "w_catch", text: "Catch 20 chameleons", stat: "catches", goal: 20, coins: 350, xp: 450 },
  { id: "w_survive", text: "Survive 6 rounds", stat: "survivals", goal: 6, coins: 350, xp: 450 },
  { id: "w_win", text: "Win 6 matches", stat: "wins", goal: 6, coins: 400, xp: 500 },
  { id: "w_fool", text: "Fool hunters 4 times", stat: "fooled", goal: 4, coins: 300, xp: 400 },
];

export const SEASON_TIER = 300;
export const SEASON_REWARDS: { tier: number; coins?: number; item?: string }[] = [
  { tier: 1, coins: 50 },
  { tier: 2, coins: 80 },
  { tier: 3, coins: 120 },
  { tier: 4, coins: 150 },
  { tier: 5, item: "medal" },
  { tier: 6, coins: 200 },
  { tier: 7, coins: 250 },
  { tier: 8, coins: 300 },
  { tier: 9, coins: 350 },
  { tier: 10, item: "halo" },
];

export const levelFromXp = (xp: number) => Math.floor(Math.sqrt(xp / 100)) + 1;
export const xpForLevel = (level: number) => (level - 1) * (level - 1) * 100;

function hashStr(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function periodKeys(date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const monday = new Date(date);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return { day, week: "w" + monday.toISOString().slice(0, 10), season: day.slice(0, 7) };
}

export function pickMissions(pool: MissionDef[], key: string, n = 3): MissionDef[] {
  return [...pool].sort((a, b) => hashStr(key + a.id) - hashStr(key + b.id)).slice(0, n);
}

export const shapeDef = (s: Shape) => SHAPES.find((x) => x.id === s) ?? SHAPES[0];
export const sizeDef = (s: Size) => SIZES.find((x) => x.id === s) ?? SIZES[1];
export const poseDef = (p: Pose) => POSES.find((x) => x.id === p) ?? POSES[0];
