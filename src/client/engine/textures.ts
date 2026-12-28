import * as THREE from "three";
import type { CustomTexture } from "@/shared/types";

export interface TexSpec {
  t: string;
  c: string;
  c2?: string;
  seed?: number;
  text?: string;
  custom?: CustomTexture[];
}

/** Textures that stretch across a face instead of tiling per metre. */
export const FIT = new Set(["art", "sign"]);

const canvasCache = new Map<string, HTMLCanvasElement>();
const textureCache = new Map<string, THREE.CanvasTexture>();

export function shade(hex: string, amt: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
  return "#" + [f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function rng(seed: number) {
  let s = (seed * 2654435761) % 2147483647 || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const textureKey = (s: TexSpec) => `${s.t}|${s.c}|${s.c2 ?? ""}|${s.seed ?? ""}|${s.text ?? ""}|${s.t.startsWith("custom") ? (s.custom?.[Number(s.t.slice(6))]?.px ?? "") + (s.custom?.[Number(s.t.slice(6))]?.pal.join("") ?? "") : ""}`;

export function textureCanvas(spec: TexSpec, res: number): HTMLCanvasElement {
  const key = `${textureKey(spec)}|${res}`;
  const hit = canvasCache.get(key);
  if (hit) return hit;
  const { t, c } = spec;
  const S = t === "mural" || t === "art" || t === "sign" ? res * 2 : res;
  const W = S;
  const H = t === "sign" ? Math.max(32, S / 4) : S;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const r = rng(hash(key));
  const c2 = spec.c2 ?? shade(c, -0.12);
  const u = W / 100;
  g.fillStyle = c;
  g.fillRect(0, 0, W, H);

  const rect = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(x * u, y * u, w * u, h * u);
  };
  const dot = (x: number, y: number, rad: number, col: string) => {
    g.fillStyle = col;
    g.beginPath();
    g.arc(x * u, y * u, rad * u, 0, 7);
    g.fill();
  };
  // Visible brushwork: soft translucent dabs, wrapped so tiles stay seamless.
  const brush = (n: number, alpha: number, len = 14, width = 4) => {
    for (let i = 0; i < n; i++) {
      const x = r() * 100;
      const y = r() * 100;
      const a = (r() - 0.5) * 0.7;
      g.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha})`;
      g.lineWidth = (width * (0.5 + r())) * u;
      g.lineCap = "round";
      const l = len * (0.4 + r());
      for (const ox of [-100, 0, 100])
        for (const oy of [-100, 0, 100]) {
          g.beginPath();
          g.moveTo((x + ox) * u, (y + oy) * u);
          g.lineTo((x + ox + Math.cos(a) * l) * u, (y + oy + Math.sin(a) * l) * u);
          g.stroke();
        }
    }
  };

  switch (t) {
    case "plain":
      brush(14, 0.025);
      break;
    case "plaster":
    case "paint":
      brush(t === "paint" ? 90 : 50, t === "paint" ? 0.06 : 0.04, 18, 6);
      if (spec.c2) {
        g.globalAlpha = 0.35;
        for (let i = 0; i < 14; i++) dot(r() * 100, r() * 100, 4 + r() * 8, c2);
        g.globalAlpha = 1;
      }
      break;
    case "brick":
      rect(0, 0, 100, 100, c2);
      for (let row = 0; row < 8; row++) {
        const off = row % 2 ? 12.5 : 0;
        for (let i = -1; i < 4; i++) rect(i * 25 + off + 0.8, row * 12.5 + 0.8, 23.4, 10.9, shade(c, (r() - 0.5) * 0.12));
      }
      brush(40, 0.05, 8, 3);
      break;
    case "planks":
      for (let row = 0; row < 5; row++) {
        rect(0, row * 20, 100, 20, shade(c, (r() - 0.5) * 0.09));
        rect(0, row * 20, 100, 0.9, shade(c, -0.2));
        rect(r() * 100, row * 20, 0.9, 20, shade(c, -0.2));
      }
      brush(50, 0.05, 30, 1.2);
      break;
    case "wood":
      for (let x = 0; x < 100; x += 3) rect(x, 0, 1.5 + r() * 2, 100, shade(c, (r() - 0.6) * 0.14));
      break;
    case "wallpaper":
    case "diamond":
      for (let y = 0; y <= 4; y++)
        for (let x = 0; x <= 4; x++) {
          const px = x * 25 + (y % 2 ? 12.5 : 0);
          const py = y * 25;
          g.fillStyle = c2;
          g.beginPath();
          g.moveTo(px * u, (py - 7) * u);
          g.lineTo((px + 5) * u, py * u);
          g.lineTo(px * u, (py + 7) * u);
          g.lineTo((px - 5) * u, py * u);
          g.fill();
          if (t === "wallpaper") dot(px, py + 12.5, 1.6, c2);
        }
      brush(20, 0.03);
      break;
    case "tile":
      rect(0, 0, 100, 100, c2);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) rect(x * 25 + 0.7, y * 25 + 0.7, 23.6, 23.6, shade(c, (r() - 0.5) * 0.05));
      break;
    case "checker":
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) rect(x * 25, y * 25, 25, 25, c2);
      brush(20, 0.04);
      break;
    case "stripes":
      for (let i = 0; i < 6; i++) rect(0, i * (100 / 6), 100, 100 / 12, c2);
      brush(20, 0.03);
      break;
    case "vstripes":
      for (let i = 0; i < 6; i++) rect(i * (100 / 6), 0, 100 / 12, 100, c2);
      brush(20, 0.03);
      break;
    case "dots":
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) dot(x * 25 + (y % 2 ? 18.75 : 6.25), y * 25 + 12.5, 5, c2);
      brush(16, 0.03);
      break;
    case "speckle":
      brush(20, 0.04);
      for (let i = 0; i < 90; i++) dot(r() * 100, r() * 100, 0.6 + r() * 1.4, c2);
      break;
    case "candy":
      g.fillStyle = c2;
      for (let i = -4; i < 8; i += 2) {
        g.beginPath();
        g.moveTo(i * 25 * u, 0);
        g.lineTo((i + 1) * 25 * u, 0);
        g.lineTo(((i + 1) * 25 + 100) * u, 100 * u);
        g.lineTo((i * 25 + 100) * u, 100 * u);
        g.fill();
      }
      brush(12, 0.05);
      break;
    case "chocolate":
      for (let y = 0; y < 3; y++)
        for (let x = 0; x < 3; x++) {
          rect(x * 33.3 + 2, y * 33.3 + 2, 29, 29, c2);
          rect(x * 33.3 + 6, y * 33.3 + 6, 22, 22, shade(c, 0.04));
        }
      break;
    case "stone":
      for (let i = 0; i < 45; i++) dot(r() * 100, r() * 100, 4 + r() * 9, shade(c, (r() - 0.5) * 0.14));
      brush(30, 0.04, 6, 2);
      break;
    case "grass":
    case "leaf":
      for (let i = 0; i < (t === "leaf" ? 130 : 220); i++) {
        g.fillStyle = r() > 0.6 ? c2 : shade(c, (r() - 0.5) * 0.14);
        g.beginPath();
        g.ellipse(r() * W, r() * H, (t === "leaf" ? 4.5 : 0.8) * u, (t === "leaf" ? 2.4 : 3.2) * u, t === "leaf" ? r() * 3 : (r() - 0.5) * 0.8, 0, 7);
        g.fill();
      }
      break;
    case "water":
      g.strokeStyle = c2;
      g.lineWidth = 1.6 * u;
      for (let i = 0; i < 22; i++) {
        const x = r() * 90;
        const y = r() * 96 + 2;
        g.beginPath();
        g.moveTo(x * u, y * u);
        g.quadraticCurveTo((x + 5) * u, (y - 3) * u, (x + 10) * u, y * u);
        g.stroke();
      }
      break;
    case "carpet":
      for (let i = 0; i < 900; i++) rect(r() * 100, r() * 100, 1.1, 1.1, shade(c, (r() - 0.5) * 0.16));
      break;
    case "metal":
      brush(70, 0.05, 30, 1);
      for (const x of [6, 94]) for (const y of [6, 94]) dot(x, y, 2.2, shade(c, -0.18));
      break;
    case "shoji":
      for (let i = 0; i <= 4; i++) {
        rect(i * 25 - 1, 0, 2, 100, shade(c, -0.28));
        rect(0, i * 25 - 1, 100, 2, shade(c, -0.28));
      }
      brush(16, 0.03);
      break;
    case "backrooms":
      for (let x = 0; x < 100; x += 12.5) {
        rect(x, 0, 1.2, 100, c2);
        for (let y = 0; y < 100; y += 12.5) {
          g.strokeStyle = c2;
          g.lineWidth = u;
          g.beginPath();
          g.moveTo((x + 3.5) * u, (y + 3) * u);
          g.lineTo((x + 6.2) * u, (y + 7) * u);
          g.lineTo((x + 9) * u, (y + 3) * u);
          g.stroke();
        }
      }
      for (let i = 0; i < 6; i++) dot(r() * 100, r() * 100, 3 + r() * 5, "rgba(110,90,20,0.07)");
      break;
    case "roof":
      for (let row = 0; row < 7; row++) for (let i = -1; i < 7; i++) dot(i * 16.6 + (row % 2) * 8.3, row * 16.6, 8.6, shade(row % 2 ? c : c2, (r() - 0.5) * 0.08));
      break;
    case "art": {
      const a = rng((spec.seed ?? 1) + 11);
      const palettes = [
        ["#264653", "#2a9d8f", "#e9c46a", "#f4a261", "#e76f51"],
        ["#f6bd60", "#f7ede2", "#f5cac3", "#84a59d", "#f28482"],
        ["#3d5a80", "#98c1d9", "#e0fbfc", "#ee6c4d", "#293241"],
        ["#606c38", "#283618", "#fefae0", "#dda15e", "#bc6c25"],
      ];
      const p = palettes[Math.floor(a() * 4)];
      rect(0, 0, 100, 100, p[2]);
      for (let i = 0; i < 16; i++) {
        g.fillStyle = p[Math.floor(a() * 5)];
        if (a() > 0.5) dot(a() * 100, a() * 100, 5 + a() * 18, g.fillStyle);
        else rect(a() * 90, a() * 90, 8 + a() * 40, 6 + a() * 30, g.fillStyle);
      }
      brush(30, 0.09, 24, 5);
      break;
    }
    case "mural": {
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, shade(c, -0.08));
      sky.addColorStop(0.7, shade(c, 0.12));
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      for (let i = 0; i < 6; i++) {
        const x = r() * 100;
        const y = 8 + r() * 30;
        for (let k = 0; k < 4; k++) dot(x + k * 4 - 6, y + (k % 2) * 2, 4 + r() * 2, "rgba(255,255,255,0.85)");
      }
      for (const [y, col] of [
        [68, shade(c2, 0.14)],
        [80, c2],
        [93, shade(c2, -0.09)],
      ] as const) {
        g.fillStyle = col;
        g.beginPath();
        g.moveTo(0, H);
        for (let x = 0; x <= 100; x += 2) g.lineTo(x * u, (y + Math.sin((x / 100) * Math.PI * 4 + y) * 6) * u);
        g.lineTo(W, H);
        g.fill();
      }
      brush(60, 0.04, 14, 4);
      break;
    }
    case "sign": {
      brush(16, 0.06, 20, 8);
      g.strokeStyle = spec.c2 ?? "#ffffff";
      g.lineWidth = H * 0.05;
      g.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H - H * 0.16);
      g.fillStyle = spec.c2 ?? "#ffffff";
      let size = H * 0.55;
      const text = spec.text ?? "";
      g.font = `900 ${size}px 'Fredoka','Hiragino Sans','Noto Sans JP',sans-serif`;
      const w = g.measureText(text).width;
      if (w > W * 0.88) size *= (W * 0.88) / w;
      g.font = `900 ${size}px 'Fredoka','Hiragino Sans','Noto Sans JP',sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, W / 2, H / 2 + H * 0.03);
      break;
    }
    default:
      if (t.startsWith("custom")) {
        const tx = spec.custom?.[Number(t.slice(6))];
        if (tx) for (let i = 0; i < 256; i++) rect((i % 16) * 6.25, Math.floor(i / 16) * 6.25, 6.4, 6.4, tx.pal[parseInt(tx.px[i], 16)] ?? "#ffffff");
      }
  }
  canvasCache.set(key, canvas);
  return canvas;
}

export function texture(spec: TexSpec, res: number) {
  const key = `${textureKey(spec)}|${res}`;
  let tex = textureCache.get(key);
  if (!tex) {
    tex = new THREE.CanvasTexture(textureCanvas(spec, res));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    textureCache.set(key, tex);
  }
  return tex;
}
