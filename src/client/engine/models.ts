import * as THREE from "three";
import type { Pose, Shape } from "@/shared/types";
import { JOINTS, poseTargets, type Targets } from "./poses";

/**
 * Characters are sculpted as one seamless surface: a signed distance field of a round head,
 * soft torso and tapered limbs is blended together, meshed once per shape, and skinned to a
 * small skeleton. Paint always lives in the rest pose, so it follows the body when it bends.
 */

/** The paint canvas is `tile * ATLAS_COLS` pixels wide. */
export const ATLAS_COLS = 4;

type Vec = [number, number, number];

interface LimbDef {
  /** Upper and lower bone names (tentacles use a single bone). */
  bones: string[];
  from: Vec;
  to: Vec;
  r0: number;
  r1: number;
  /** Rotation about z from "hanging down" to the sculpted rest direction. */
  splay: number;
}

interface ShapeDef {
  /** Distance norm: 2 is round, higher is boxier. */
  norm: number;
  cell: number;
  flat?: boolean;
  head: { c: Vec; r: Vec; blend: number };
  torso: { y0: number; y1: number; w0: number; w1: number; r: number; depth: number };
  neck: number;
  waist: number;
  limbs: LimbDef[];
  limbBlend: number;
  hipBlend: number;
}

const ARM = 1.05;
const LEG = 0.2;

function biped(o: { shoulder: [number, number]; armLen: number; armR: [number, number]; hip: [number, number]; legLen: number; legR: [number, number] }): LimbDef[] {
  const out: LimbDef[] = [];
  for (const s of [-1, 1]) {
    const from: Vec = [s * o.shoulder[0], o.shoulder[1], 0];
    out.push({ bones: s < 0 ? ["armL", "foreL"] : ["armR", "foreR"], from, to: [from[0] + s * Math.sin(ARM) * o.armLen, from[1] - Math.cos(ARM) * o.armLen, 0], r0: o.armR[0], r1: o.armR[1], splay: s * ARM });
  }
  for (const s of [-1, 1]) {
    const from: Vec = [s * o.hip[0], o.hip[1], 0];
    out.push({ bones: s < 0 ? ["legL", "shinL"] : ["legR", "shinR"], from, to: [from[0] + s * Math.sin(LEG) * o.legLen, from[1] - Math.cos(LEG) * o.legLen, 0], r0: o.legR[0], r1: o.legR[1], splay: s * LEG });
  }
  return out;
}

const DEFS: Record<Shape, ShapeDef> = {
  blobby: {
    norm: 2,
    cell: 0.025,
    head: { c: [0, 1.045, 0], r: [0.148, 0.152, 0.148], blend: 0.04 },
    torso: { y0: 0.55, y1: 0.8, w0: 0.045, w1: 0.075, r: 0.104, depth: 1.06 },
    neck: 0.9,
    waist: 0.62,
    limbs: biped({ shoulder: [0.125, 0.82], armLen: 0.41, armR: [0.076, 0.064], hip: [0.068, 0.53], legLen: 0.46, legR: [0.08, 0.064] }),
    limbBlend: 0.055,
    hipBlend: 0.075,
  },
  cubic: {
    norm: 7,
    cell: 0.025,
    head: { c: [0, 0.98, 0], r: [0.155, 0.15, 0.15], blend: 0.012 },
    torso: { y0: 0.51, y1: 0.7, w0: 0.06, w1: 0.075, r: 0.115, depth: 1.1 },
    neck: 0.82,
    waist: 0.6,
    limbs: biped({ shoulder: [0.14, 0.745], armLen: 0.34, armR: [0.066, 0.06], hip: [0.09, 0.48], legLen: 0.4, legR: [0.078, 0.07] }),
    limbBlend: 0.02,
    hipBlend: 0.03,
  },
  macho: {
    norm: 2,
    cell: 0.026,
    head: { c: [0, 1.165, 0], r: [0.135, 0.14, 0.135], blend: 0.04 },
    torso: { y0: 0.56, y1: 0.89, w0: 0.045, w1: 0.17, r: 0.13, depth: 1.05 },
    neck: 1.02,
    waist: 0.68,
    limbs: biped({ shoulder: [0.25, 0.915], armLen: 0.42, armR: [0.112, 0.08], hip: [0.085, 0.53], legLen: 0.45, legR: [0.104, 0.072] }),
    limbBlend: 0.06,
    hipBlend: 0.075,
  },
  polygon: {
    norm: 2,
    cell: 0.062,
    flat: true,
    head: { c: [0, 1.045, 0], r: [0.16, 0.16, 0.16], blend: 0.01 },
    torso: { y0: 0.52, y1: 0.8, w0: 0.05, w1: 0.085, r: 0.115, depth: 1 },
    neck: 0.89,
    waist: 0.62,
    limbs: biped({ shoulder: [0.14, 0.815], armLen: 0.37, armR: [0.088, 0.074], hip: [0.085, 0.5], legLen: 0.42, legR: [0.095, 0.075] }),
    limbBlend: 0.03,
    hipBlend: 0.05,
  },
  octopus: {
    norm: 2,
    cell: 0.026,
    head: { c: [0, 0.68, 0], r: [0.25, 0.25, 0.25], blend: 0.05 },
    torso: { y0: 0.26, y1: 0.36, w0: 0.0, w1: 0.0, r: 0.17, depth: 1 },
    neck: 0.47,
    waist: 0.32,
    limbs: Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3 + Math.PI / 6;
      return { bones: [`tent${i}`], from: [Math.sin(a) * 0.1, 0.17, Math.cos(a) * 0.1] as Vec, to: [Math.sin(a) * 0.36, 0.055, Math.cos(a) * 0.36] as Vec, r0: 0.088, r1: 0.05, splay: a };
    }),
    limbBlend: 0.05,
    hipBlend: 0.05,
  },
};

export interface BoneDef {
  name: string;
  parent: string | null;
  pivot: THREE.Vector3;
  splay: number;
}

export interface ShapeModel {
  geometry: THREE.BufferGeometry;
  flat: boolean;
  bones: BoneDef[];
  /** Body section at a rest-pose point (0 torso, 1 head, 2+ limbs), used by the paint bucket. */
  partAt: (x: number, y: number, z: number) => number;
  /** Per vertex position in the standing pose, so patterns line up with walls. */
  stand: Float32Array;
  sphere: THREE.Sphere;
  headCenter: THREE.Vector3;
  headRadius: THREE.Vector3;
  torso: { center: THREE.Vector3; front: number; top: number; radius: number };
  handEnd: THREE.Vector3;
}

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function sculpt(def: ShapeDef) {
  const n = def.norm;
  const len = (a: number, b: number, c: number) => (n === 2 ? Math.sqrt(a * a + b * b + c * c) : Math.pow(Math.pow(Math.abs(a), n) + Math.pow(Math.abs(b), n) + Math.pow(Math.abs(c), n), 1 / n));
  const limbs = def.limbs.map((l) => {
    const axis = new THREE.Vector3(...l.to).sub(new THREE.Vector3(...l.from));
    const length = axis.length();
    axis.normalize();
    // Local frame: u across, v along the limb, w towards the viewer.
    const w = Math.abs(axis.z) > 0.3 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
    const u = new THREE.Vector3().crossVectors(axis, w).normalize();
    w.crossVectors(u, axis).normalize();
    return { ...l, axis, length, u, w };
  });
  const T = def.torso;
  const H = def.head;
  const torso = (x: number, y: number, z: number) => {
    const t = Math.min(1, Math.max(0, (y - T.y0) / (T.y1 - T.y0)));
    const w = T.w0 + (T.w1 - T.w0) * t;
    return len(Math.max(Math.abs(x) - w, 0), y < T.y0 ? y - T.y0 : y > T.y1 ? y - T.y1 : 0, z * T.depth) - T.r;
  };
  const head = (x: number, y: number, z: number) => (len((x - H.c[0]) / H.r[0], (y - H.c[1]) / H.r[1], (z - H.c[2]) / H.r[2]) - 1) * Math.min(...H.r);
  const limb = (i: number, x: number, y: number, z: number) => {
    const l = limbs[i];
    const dx = x - l.from[0];
    const dy = y - l.from[1];
    const dz = z - l.from[2];
    const v = dx * l.axis.x + dy * l.axis.y + dz * l.axis.z;
    const t = Math.min(1, Math.max(0, v / l.length));
    const u = dx * l.u.x + dy * l.u.y + dz * l.u.z;
    const w = dx * l.w.x + dy * l.w.y + dz * l.w.z;
    return len(u, v < 0 ? v : v > l.length ? v - l.length : 0, w) - (l.r0 + (l.r1 - l.r0) * t);
  };
  const along = (i: number, x: number, y: number, z: number) => {
    const l = limbs[i];
    return ((x - l.from[0]) * l.axis.x + (y - l.from[1]) * l.axis.y + (z - l.from[2]) * l.axis.z) / l.length;
  };
  /** Distances to every section: torso, head, then limbs. */
  const parts = (x: number, y: number, z: number) => [torso(x, y, z), head(x, y, z), ...limbs.map((_, i) => limb(i, x, y, z))];
  const field = (x: number, y: number, z: number) => {
    let d = torso(x, y, z);
    if (limbs.length === 4) {
      d = smin(smin(d, limb(0, x, y, z), def.limbBlend), limb(1, x, y, z), def.limbBlend);
      // Legs stay crisply separated from each other, but flow into the hips.
      d = smin(d, smin(limb(2, x, y, z), limb(3, x, y, z), 0.012), def.hipBlend);
    } else for (let i = 0; i < limbs.length; i++) d = smin(d, limb(i, x, y, z), def.limbBlend);
    return smin(d, head(x, y, z), def.head.blend);
  };
  return { limbs, parts, field, along };
}

/** Naive surface nets, with vertices pulled exactly onto the surface. */
function polygonise(field: (x: number, y: number, z: number) => number, lo: Vec, hi: Vec, cell: number) {
  const N = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 1);
  const at = (i: number, j: number, k: number) => i + N[0] * (j + N[1] * k);
  const val = new Float32Array(N[0] * N[1] * N[2]);
  for (let k = 0; k < N[2]; k++) for (let j = 0; j < N[1]; j++) for (let i = 0; i < N[0]; i++) val[at(i, j, k)] = field(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const id = new Int32Array(val.length).fill(-1);
  const pos: Vec[] = [];
  const nor: Vec[] = [];
  const grad = (p: Vec): Vec => {
    const e = 0.002;
    const g: Vec = [field(p[0] + e, p[1], p[2]) - field(p[0] - e, p[1], p[2]), field(p[0], p[1] + e, p[2]) - field(p[0], p[1] - e, p[2]), field(p[0], p[1], p[2] + e) - field(p[0], p[1], p[2] - e)];
    const l = Math.hypot(...g) || 1;
    return [g[0] / l, g[1] / l, g[2] / l];
  };
  for (let k = 0; k < N[2] - 1; k++)
    for (let j = 0; j < N[1] - 1; j++)
      for (let i = 0; i < N[0] - 1; i++) {
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let count = 0;
        for (let c = 0; c < 8; c++)
          for (let axis = 0; axis < 3; axis++) {
            if (c & (1 << axis)) continue;
            const d = c | (1 << axis);
            const a = val[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
            const b = val[at(i + (d & 1), j + ((d >> 1) & 1), k + (d >> 2))];
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            sx += i + (c & 1) + (axis === 0 ? t : 0);
            sy += j + ((c >> 1) & 1) + (axis === 1 ? t : 0);
            sz += k + (c >> 2) + (axis === 2 ? t : 0);
            count++;
          }
        if (!count) continue;
        const p: Vec = [lo[0] + (sx / count) * cell, lo[1] + (sy / count) * cell, lo[2] + (sz / count) * cell];
        let g = grad(p);
        for (let it = 0; it < 3; it++) {
          const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, field(...p)));
          for (let a = 0; a < 3; a++) p[a] -= g[a] * d;
          g = grad(p);
        }
        id[at(i, j, k)] = pos.length;
        pos.push(p);
        nor.push(g);
      }
  const tris: [number, number, number][] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push([a, c, b], [a, d, c]);
    else tris.push([a, b, c], [a, c, d]);
  };
  for (let k = 1; k < N[2] - 1; k++)
    for (let j = 1; j < N[1] - 1; j++)
      for (let i = 1; i < N[0] - 1; i++) {
        const s = val[at(i, j, k)] < 0;
        if (s !== val[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !s);
        if (s !== val[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !s);
        if (s !== val[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !s);
      }
  return { pos, nor, tris };
}

/** Pack chart rectangles into the unit square; returns positions and the shared scale. */
function pack(sizes: { w: number; h: number }[], pad: number) {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b].h - sizes[a].h);
  const attempt = (scale: number) => {
    const out: { x: number; y: number }[] = [];
    let x = 0;
    let y = 0;
    let row = 0;
    for (const i of order) {
      const w = sizes[i].w * scale + pad;
      const h = sizes[i].h * scale + pad;
      if (w > 1) return null;
      if (x + w > 1) {
        x = 0;
        y += row;
        row = 0;
      }
      if (y + h > 1) return null;
      out[i] = { x: x + pad / 2, y: y + pad / 2 };
      x += w;
      row = Math.max(row, h);
    }
    return out;
  };
  let lo = 0.01;
  let hi = 4;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (attempt(mid)) lo = mid;
    else hi = mid;
  }
  return { at: attempt(lo)!, scale: lo };
}

function build(shape: Shape): ShapeModel {
  const def = DEFS[shape];
  const { limbs, parts, field, along } = sculpt(def);
  const lo: Vec = [Infinity, Infinity, Infinity];
  const hi: Vec = [-Infinity, -Infinity, -Infinity];
  const grow = (p: Vec, r: number) => {
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p[k] - r);
      hi[k] = Math.max(hi[k], p[k] + r);
    }
  };
  const m = def.cell * 2;
  grow(def.head.c, Math.max(...def.head.r) + m);
  grow([-def.torso.w1, def.torso.y0, 0], def.torso.r + m);
  grow([def.torso.w1, def.torso.y1, 0], def.torso.r + m);
  for (const l of def.limbs) {
    grow(l.from, l.r0 + m);
    grow(l.to, l.r1 + m);
  }
  const { pos, nor, tris } = polygonise(field, lo, hi, def.cell);

  // Bones
  const bones: BoneDef[] = [
    { name: "hips", parent: null, pivot: new THREE.Vector3(0, def.torso.y0, 0), splay: 0 },
    { name: "chest", parent: "hips", pivot: new THREE.Vector3(0, def.waist, 0), splay: 0 },
    { name: "head", parent: "chest", pivot: new THREE.Vector3(0, def.neck, 0), splay: 0 },
  ];
  for (const l of limbs) {
    const from = new THREE.Vector3(...l.from);
    bones.push({ name: l.bones[0], parent: l.bones[0].startsWith("arm") ? "chest" : "hips", pivot: from, splay: l.splay });
    if (l.bones[1]) bones.push({ name: l.bones[1], parent: l.bones[0], pivot: from.clone().lerp(new THREE.Vector3(...l.to), 0.5), splay: l.splay });
  }
  const boneIndex = new Map(bones.map((b, i) => [b.name, i]));

  const weigh = (p: Vec) => {
    const d = parts(...p);
    const w = new Map<number, number>();
    const add = (bone: string, v: number) => {
      const i = boneIndex.get(bone)!;
      w.set(i, (w.get(i) ?? 0) + v);
    };
    const body = Math.min(d[0], ...d.slice(2));
    // The head stays a rigid ball; only the thin neck crease blends.
    const headW = 1 / (1 + Math.exp((d[1] - body) / 0.012));
    add("head", headW);
    // Arms only pull on the shoulders, never on the base of the neck.
    const shoulder = limbs.length === 4 ? smooth(0.35, 1, Math.abs(p[0]) / def.limbs[1].from[0]) : 1;
    const soft = d.map((v, i) => (i === 1 ? 0 : Math.exp(-(v - body) / 0.03) * (i === 2 || i === 3 ? shoulder : 1)));
    const total = soft.reduce((a, b) => a + b, 0);
    soft.forEach((s, i) => {
      if (i === 1) return;
      const v = (s / total) * (1 - headW);
      if (i === 0) {
        const c = smooth(def.waist - 0.09, def.waist + 0.09, p[1]);
        add("chest", v * c);
        add("hips", v * (1 - c));
        return;
      }
      const l = limbs[i - 2];
      const lower = l.bones[1] ? smooth(0.32, 0.68, along(i - 2, ...p)) : 0;
      add(l.bones[0], v * (1 - lower));
      if (lower) add(l.bones[1], v * lower);
    });
    const top = [...w.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((a, b) => a + b[1], 0);
    return top.map(([i, v]) => [i, v / sum] as [number, number]);
  };

  // Unwrap: every section is split into six flat charts facing along its own axes.
  const frames = [null, null, ...limbs].map((l) => (l ? [l.u, l.axis, l.w] : [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]));
  const charts = new Map<number, { tris: [number, number, number][]; part: number; axis: number; min: [number, number]; max: [number, number] }>();
  const project = (p: Vec, part: number, axis: number): [number, number] => {
    const f = frames[part];
    const c = f.map((v) => v.x * p[0] + v.y * p[1] + v.z * p[2]);
    return axis === 0 ? [c[2], c[1]] : axis === 1 ? [c[0], c[2]] : [c[0], c[1]];
  };
  for (const t of tris) {
    const c = [0, 1, 2].map((k) => (pos[t[0]][k] + pos[t[1]][k] + pos[t[2]][k]) / 3) as Vec;
    const d = parts(...c);
    const part = d.indexOf(Math.min(...d));
    const nrm = [0, 1, 2].map((k) => nor[t[0]][k] + nor[t[1]][k] + nor[t[2]][k]);
    const local = frames[part].map((v) => v.x * nrm[0] + v.y * nrm[1] + v.z * nrm[2]);
    const axis = local.map(Math.abs).indexOf(Math.max(...local.map(Math.abs)));
    const key = part * 6 + axis * 2 + (local[axis] > 0 ? 1 : 0);
    let chart = charts.get(key);
    if (!chart) charts.set(key, (chart = { tris: [], part, axis, min: [Infinity, Infinity], max: [-Infinity, -Infinity] }));
    chart.tris.push(t);
    for (const v of t) {
      const q = project(pos[v], part, axis);
      for (let k = 0; k < 2; k++) {
        chart.min[k] = Math.min(chart.min[k], q[k]);
        chart.max[k] = Math.max(chart.max[k], q[k]);
      }
    }
  }
  const list = [...charts.values()];
  const packed = pack(
    list.map((c) => ({ w: c.max[0] - c.min[0], h: c.max[1] - c.min[1] })),
    0.016,
  );

  const P: number[] = [];
  const Nn: number[] = [];
  const U: number[] = [];
  const SI: number[] = [];
  const SW: number[] = [];
  const index: number[] = [];
  const weights = pos.map(weigh);
  list.forEach((chart, ci) => {
    const remap = new Map<number, number>();
    for (const t of chart.tris)
      for (const v of t) {
        let n = remap.get(v);
        if (n === undefined) {
          n = P.length / 3;
          remap.set(v, n);
          P.push(...pos[v]);
          Nn.push(...nor[v]);
          const q = project(pos[v], chart.part, chart.axis);
          U.push(packed.at[ci].x + (q[0] - chart.min[0]) * packed.scale, 1 - (packed.at[ci].y + (q[1] - chart.min[1]) * packed.scale));
          for (let k = 0; k < 4; k++) {
            SI.push(weights[v][k]?.[0] ?? 0);
            SW.push(weights[v][k]?.[1] ?? 0);
          }
        }
        index.push(n);
      }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(SI, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(SW, 4));
  geometry.setIndex(index);

  const T = def.torso;
  const model: ShapeModel = {
    geometry,
    flat: !!def.flat,
    bones,
    partAt: (x, y, z) => {
      const d = parts(x, y, z);
      return d.indexOf(Math.min(...d));
    },
    stand: new Float32Array(P.length),
    // Generous fixed bounds: covers every pose without recomputing each frame.
    sphere: new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 1.6),
    headCenter: new THREE.Vector3(...def.head.c),
    headRadius: new THREE.Vector3(...def.head.r),
    torso: { center: new THREE.Vector3(0, (T.y0 + T.y1) / 2, 0), front: T.r / T.depth, top: (T.y1 - T.y0) / 2 + T.r, radius: (T.w0 + T.w1) / 2 + T.r },
    handEnd: new THREE.Vector3(...(shape === "octopus" ? limbs[0].to : limbs[1].to)),
  };
  const rig = createRig(model);
  applyTargets(rig, poseTargets(shape, "stand"));
  posedVertices(model, rig, 1, (i, v) => v.toArray(model.stand, i * 3));
  return model;
}

const models = new Map<Shape, ShapeModel>();
export function shapeModel(shape: Shape): ShapeModel {
  let m = models.get(shape);
  if (!m) models.set(shape, (m = build(shape)));
  return m;
}

/* ---------- skeleton ---------- */

export interface Rig {
  root: THREE.Bone;
  skeleton: THREE.Skeleton;
  bones: Map<string, THREE.Bone>;
  splay: Map<string, number>;
}

export function createRig(model: ShapeModel): Rig {
  const bones = new Map<string, THREE.Bone>();
  const pivots = new Map(model.bones.map((b) => [b.name, b.pivot]));
  for (const b of model.bones) {
    const bone = new THREE.Bone();
    bone.name = b.name;
    bone.position.copy(b.pivot);
    if (b.parent) {
      bone.position.sub(pivots.get(b.parent)!);
      bones.get(b.parent)!.add(bone);
    }
    bones.set(b.name, bone);
  }
  const inverses = model.bones.map((b) => new THREE.Matrix4().makeTranslation(-b.pivot.x, -b.pivot.y, -b.pivot.z));
  return { root: bones.get("hips")!, skeleton: new THREE.Skeleton([...bones.values()], inverses), bones, splay: new Map(model.bones.map((b) => [b.name, b.splay])) };
}

const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const euler = new THREE.Euler();
const Z = new THREE.Vector3(0, 0, 1);

export function applyTargets(rig: Rig, t: Targets, wiggle?: (i: number) => number) {
  for (const name of JOINTS) {
    const bone = rig.bones.get(name);
    if (!bone) continue;
    const splay = rig.splay.get(name)!;
    qa.setFromEuler(euler.set(...t[name]));
    if (splay) {
      qb.setFromAxisAngle(Z, -splay);
      // Upper joints swing the sculpted limb down to "hanging"; lower joints bend inside that frame.
      if (name.startsWith("fore") || name.startsWith("shin")) qa.multiply(qb).premultiply(qb.invert());
      else qa.multiply(qb);
    }
    bone.quaternion.copy(qa);
  }
  for (let i = 0; rig.bones.has(`tent${i}`); i++) {
    const angle = rig.splay.get(`tent${i}`)!;
    rig.bones.get(`tent${i}`)!.quaternion.setFromAxisAngle(new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)), -(t.tent[0] + (wiggle?.(i) ?? 0)));
  }
}

function posedVertices(model: ShapeModel, rig: Rig, stride: number, fn: (i: number, v: THREE.Vector3) => void) {
  rig.root.updateMatrixWorld(true);
  const mats = rig.skeleton.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, rig.skeleton.boneInverses[i]));
  const P = model.geometry.attributes.position;
  const I = model.geometry.attributes.skinIndex;
  const W = model.geometry.attributes.skinWeight;
  const src = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const out = new THREE.Vector3();
  for (let i = 0; i < P.count; i += stride) {
    src.fromBufferAttribute(P, i);
    out.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const w = W.getComponent(i, k);
      if (w) out.addScaledVector(tmp.copy(src).applyMatrix4(mats[I.getComponent(i, k)]), w);
    }
    fn(i, out);
  }
}

const placements = new Map<string, THREE.Box3>();

/** Bounds of a posed figure, used to rest it exactly on the floor and centre it on its spot. */
export function poseBounds(shape: Shape, pose: Pose): THREE.Box3 {
  const key = `${shape}|${pose}`;
  let box = placements.get(key);
  if (!box) {
    const model = shapeModel(shape);
    const t = poseTargets(shape, pose);
    const rig = createRig(model);
    applyTargets(rig, t);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...t.body));
    const scale = new THREE.Vector3(...t.bodyScale);
    box = new THREE.Box3();
    posedVertices(model, rig, 2, (_, v) => box!.expandByPoint(v.multiply(scale).applyQuaternion(q)));
    placements.set(key, box);
  }
  return box;
}
