import * as THREE from "three";
import { BASE_COLOR, sizeDef } from "@/shared/constants";
import type { PaintOp, Shape, Size } from "@/shared/types";
import { ATLAS_COLS, shapeModel } from "./models";

const CELL = 0.09;

interface TexelMap {
  /** Rest-pose position: where brushes land. */
  pos: Float32Array;
  /** Standing-pose position: where patterns are drawn, so bricks and stripes stay level. */
  pat: Float32Array;
  part: Uint8Array;
  grid: Map<number, number[]>;
}

const maps = new Map<string, TexelMap>();
const cellKey = (x: number, y: number, z: number) => (x + 64) * 16384 + (y + 64) * 128 + (z + 64);

/** For every texel of the atlas, record which spot of the body it colours. */
function texelMap(shape: Shape, tile: number): TexelMap {
  const id = `${shape}|${tile}`;
  const hit = maps.get(id);
  if (hit) return hit;
  const W = tile * ATLAS_COLS;
  const model = shapeModel(shape);
  const P = model.geometry.attributes.position.array;
  const U = model.geometry.attributes.uv;
  const index = model.geometry.index!;
  const pos = new Float32Array(W * W * 3);
  const pat = new Float32Array(W * W * 3);
  const part = new Uint8Array(W * W);
  const used = new Uint8Array(W * W);
  const pix = new Int32Array(W * W);
  let count = 0;
  for (let t = 0; t < index.count; t += 3) {
    const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    const [a, b, c] = ids.map((i) => [U.getX(i) * W, (1 - U.getY(i)) * W]);
    const den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(den) < 1e-9) continue;
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const maxY = Math.min(W - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const l1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / den;
        const l2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / den;
        const l3 = 1 - l1 - l2;
        const o = y * W + x;
        if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02 || used[o]) continue;
        used[o] = 1;
        pix[count++] = o;
        for (let k = 0; k < 3; k++) {
          pos[o * 3 + k] = l1 * P[ids[0] * 3 + k] + l2 * P[ids[1] * 3 + k] + l3 * P[ids[2] * 3 + k];
          pat[o * 3 + k] = l1 * model.stand[ids[0] * 3 + k] + l2 * model.stand[ids[1] * 3 + k] + l3 * model.stand[ids[2] * 3 + k];
        }
        part[o] = model.partAt(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]);
      }
  }
  // Grow every chart outwards until the atlas is full, so no seams show at any distance.
  for (let head = 0; head < count; head++) {
    const o = pix[head];
    const x = o % W;
    for (const n of [x > 0 ? o - 1 : -1, x < W - 1 ? o + 1 : -1, o - W, o + W]) {
      if (n < 0 || n >= W * W || used[n]) continue;
      used[n] = 1;
      pix[count++] = n;
      part[n] = part[o];
      for (let k = 0; k < 3; k++) {
        pos[n * 3 + k] = pos[o * 3 + k];
        pat[n * 3 + k] = pat[o * 3 + k];
      }
    }
  }
  const grid = new Map<number, number[]>();
  for (let i = 0; i < W * W; i++) {
    const key = cellKey(Math.floor(pos[i * 3] / CELL), Math.floor(pos[i * 3 + 1] / CELL), Math.floor(pos[i * 3 + 2] / CELL));
    let list = grid.get(key);
    if (!list) grid.set(key, (list = []));
    list.push(i);
  }
  const map = { pos, pat, part, grid };
  maps.set(id, map);
  return map;
}

const rgb = (hex: string): [number, number, number] => {
  const n = parseInt((hex === "base" ? BASE_COLOR : hex).slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

const mod = (a: number, b: number) => ((a % b) + b) % b;

/** Returns true where the secondary colour applies. Coordinates are world metres. */
function pattern(id: string, x: number, y: number, z: number) {
  const u = x + z * 0.93;
  switch (id) {
    case "brick": {
      const row = Math.floor(y / 0.125);
      return mod(y, 0.125) < 0.018 || mod(u + (row % 2) * 0.125, 0.25) < 0.018;
    }
    case "stripes":
      return mod(y, 1 / 6) < 1 / 12;
    case "vstripes":
      return mod(u, 1 / 6) < 1 / 12;
    case "checker":
      return (Math.floor(x / 0.25) + Math.floor(y / 0.25) + Math.floor(z / 0.25)) % 2 !== 0;
    case "dots": {
      const row = Math.floor(y / 0.25);
      return Math.hypot(mod(u + (row % 2) * 0.125, 0.25) - 0.125, mod(y, 0.25) - 0.125) < 0.055;
    }
    case "wood":
      return mod(u + Math.sin(y * 9) * 0.025, 0.11) < 0.035;
    case "speckle": {
      const h = Math.sin(Math.floor(x * 28) * 12.9898 + Math.floor(y * 28) * 78.233 + Math.floor(z * 28) * 37.719) * 43758.5453;
      return h - Math.floor(h) > 0.72;
    }
    case "diamond": {
      const row = Math.floor(y / 0.25);
      return Math.abs(mod(u + (row % 2) * 0.125, 0.25) - 0.125) / 0.05 + Math.abs(mod(y, 0.25) - 0.125) / 0.07 < 1;
    }
  }
  return false;
}

export class PaintAtlas {
  readonly canvas = document.createElement("canvas");
  readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private img: ImageData;
  private map: TexelMap;
  private dirty = true;
  private scale: number;
  private base: [number, number, number];

  constructor(shape: Shape, size: Size, tile: number, base = BASE_COLOR) {
    this.canvas.width = this.canvas.height = tile * ATLAS_COLS;
    this.ctx = this.canvas.getContext("2d", { willReadFrequently: true })!;
    this.img = this.ctx.createImageData(this.canvas.width, this.canvas.height);
    this.map = texelMap(shape, tile);
    this.scale = sizeDef(size).scale;
    this.base = rgb(base);
    this.clear();
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.commit();
  }

  clear() {
    const d = this.img.data;
    const [r, g, b] = this.base;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
      d[i + 3] = 255;
    }
    this.dirty = true;
  }

  private put(i: number, c: [number, number, number], c2: [number, number, number] | null, pat: string | undefined, alpha: number) {
    const m = this.map;
    let col = c;
    if (c2 && pat && pat !== "solid" && pattern(pat, m.pat[i * 3] * this.scale, m.pat[i * 3 + 1] * this.scale, m.pat[i * 3 + 2] * this.scale)) col = c2;
    const d = this.img.data;
    const o = i * 4;
    d[o] += (col[0] - d[o]) * alpha;
    d[o + 1] += (col[1] - d[o + 1]) * alpha;
    d[o + 2] += (col[2] - d[o + 2]) * alpha;
    this.dirty = true;
  }

  apply(op: PaintOp) {
    const erase = op.c === "base";
    const c = erase ? this.base : rgb(op.c);
    const c2 = !erase && op.c2 ? rgb(op.c2) : null;
    const m = this.map;
    if (op.k === "f") {
      for (let i = 0; i < m.part.length; i++) if (op.part < 0 || m.part[i] === op.part) this.put(i, c, c2, op.p, 1);
      return;
    }
    const dab = (cx: number) => {
      const r = op.r;
      const lo = (v: number) => Math.floor((v - r) / CELL);
      const hi = (v: number) => Math.floor((v + r) / CELL);
      for (let gx = lo(cx); gx <= hi(cx); gx++)
        for (let gy = lo(op.y); gy <= hi(op.y); gy++)
          for (let gz = lo(op.z); gz <= hi(op.z); gz++) {
            const list = m.grid.get(cellKey(gx, gy, gz));
            if (!list) continue;
            for (const i of list) {
              const dist = Math.hypot(m.pos[i * 3] - cx, m.pos[i * 3 + 1] - op.y, m.pos[i * 3 + 2] - op.z);
              if (dist <= r) this.put(i, c, c2, op.p, dist > r * 0.82 ? 0.6 : 1);
            }
          }
    };
    dab(op.x);
    if (op.m) dab(-op.x);
  }

  replay(ops: PaintOp[]) {
    this.clear();
    for (const op of ops) this.apply(op);
    this.commit();
  }

  commit() {
    if (!this.dirty) return;
    this.ctx.putImageData(this.img, 0, 0);
    this.texture.needsUpdate = true;
    this.dirty = false;
  }

  sample(uv: THREE.Vector2) {
    const x = Math.max(0, Math.min(this.canvas.width - 1, Math.floor(uv.x * this.canvas.width)));
    const y = Math.max(0, Math.min(this.canvas.height - 1, Math.floor((1 - uv.y) * this.canvas.height)));
    const o = (y * this.canvas.width + x) * 4;
    return "#" + [0, 1, 2].map((k) => this.img.data[o + k].toString(16).padStart(2, "0")).join("");
  }

  dispose() {
    this.texture.dispose();
  }
}
