export const ACTIONS = [
  { id: "forward", name: "Move forward", key: "KeyW" },
  { id: "back", name: "Move back", key: "KeyS" },
  { id: "left", name: "Move left", key: "KeyA" },
  { id: "right", name: "Move right", key: "KeyD" },
  { id: "jump", name: "Jump / fly up", key: "Space" },
  { id: "down", name: "Fly down", key: "ShiftLeft" },
  { id: "interact", name: "Interact (lock in place / catch)", key: "KeyE" },
  { id: "pose", name: "Change pose", key: "KeyQ" },
  { id: "shape", name: "Change shape", key: "KeyC" },
  { id: "size", name: "Change size", key: "KeyV" },
  { id: "whistle", name: "Whistle / taunt", key: "KeyF" },
  { id: "paint", name: "Paint mode", key: "KeyR" },
  { id: "clone", name: "Place decoy clone", key: "KeyX" },
  { id: "freecam", name: "Free camera", key: "KeyG" },
  { id: "emote", name: "Emote", key: "KeyB" },
  { id: "undo", name: "Undo paint", key: "KeyZ" },
  { id: "redo", name: "Redo paint", key: "KeyY" },
  { id: "players", name: "Player list", key: "Tab" },
  { id: "chat", name: "Chat", key: "Enter" },
  { id: "pause", name: "Pause menu", key: "Escape" },
] as const;

export type Action = (typeof ACTIONS)[number]["id"];

export interface Settings {
  quality: "low" | "medium" | "high" | "ultra";
  resolution: number;
  shadows: "off" | "low" | "high";
  textures: "low" | "medium" | "high";
  fps: number;
  master: number;
  music: number;
  sfx: number;
  character: number;
  whistle: number;
  mouseSens: number;
  camSens: number;
  autoCamera: boolean;
  invertY: boolean;
  vibration: boolean;
  nametags: boolean;
  minimap: boolean;
  uiScale: number;
  subtitles: boolean;
  colorMode: "default" | "contrast" | "deuteranopia" | "tritanopia";
  colorNames: boolean;
  touch: "auto" | "on" | "off";
  touchSize: number;
  keys: Record<Action, string>;
}

export const DEFAULT_KEYS = Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])) as Record<Action, string>;

export const DEFAULTS: Settings = {
  quality: "high",
  resolution: 1,
  shadows: "low",
  textures: "medium",
  fps: 60,
  master: 0.8,
  music: 0.35,
  sfx: 0.8,
  character: 0.8,
  whistle: 0.9,
  mouseSens: 1,
  camSens: 1,
  autoCamera: false,
  invertY: false,
  vibration: true,
  nametags: true,
  minimap: true,
  uiScale: 1,
  subtitles: true,
  colorMode: "default",
  colorNames: false,
  touch: "auto",
  touchSize: 1,
  keys: DEFAULT_KEYS,
};

export const QUALITY_PRESETS: Record<Settings["quality"], Partial<Settings>> = {
  low: { resolution: 0.75, shadows: "off", textures: "low" },
  medium: { resolution: 1, shadows: "off", textures: "medium" },
  high: { resolution: 1, shadows: "low", textures: "medium" },
  ultra: { resolution: 1.25, shadows: "high", textures: "high" },
};

const KEY = "chameleon_settings";
let current: Settings | null = null;
const listeners = new Set<() => void>();

export function getSettings(): Settings {
  if (current) return current;
  let stored: Partial<Settings> = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    stored = {};
  }
  current = { ...DEFAULTS, ...stored, keys: { ...DEFAULT_KEYS, ...stored.keys } };
  return current;
}

export function setSettings(patch: Partial<Settings>) {
  current = { ...getSettings(), ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

export function onSettings(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export const keyLabel = (code: string) =>
  code.replace(/^Key/, "").replace(/^Digit/, "").replace("ShiftLeft", "L-Shift").replace("ShiftRight", "R-Shift").replace("ControlLeft", "L-Ctrl").replace("Escape", "Esc").replace("Arrow", "");

export const isTouch = () => {
  const s = getSettings().touch;
  return s === "on" || (s === "auto" && typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
};

export function vibrate(ms: number | number[]) {
  if (getSettings().vibration) navigator.vibrate?.(ms);
}
