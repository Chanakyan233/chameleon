import { poseDef, shapeDef, sizeDef } from "./constants";
import type { MapDef } from "./maps";
import type { Pose, Shape, Size } from "./types";

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

export interface Body {
  x: number;
  y: number;
  z: number;
  vy: number;
  ground: boolean;
}

const STEP = 0.32;

export function collidersFor(map: MapDef): Box[] {
  return map.prims
    .filter((p) => p.solid && p.h > 0.05)
    .map((p) => {
      const k = p.k === "box" ? 1 : p.k === "cyl" && p.axis ? 0.95 : 0.82;
      const w = p.w * k;
      const d = p.d * k;
      return { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y, y1: p.y + p.h, z0: p.z - d / 2, z1: p.z + d / 2 };
    });
}

export function bodyDims(shape: Shape, size: Size, pose: Pose) {
  const s = shapeDef(shape);
  const k = sizeDef(size).scale;
  const p = poseDef(pose);
  return { r: s.radius * k * p.r, h: s.height * k * p.h };
}

function hits(b: Box, x: number, y: number, z: number, r: number, h: number) {
  if (b.y1 <= y + 0.02 || b.y0 >= y + h) return false;
  const cx = x < b.x0 ? b.x0 : x > b.x1 ? b.x1 : x;
  const cz = z < b.z0 ? b.z0 : z > b.z1 ? b.z1 : z;
  return (x - cx) ** 2 + (z - cz) ** 2 < r * r;
}

export function collides(boxes: Box[], x: number, y: number, z: number, r: number, h: number) {
  for (const b of boxes) if (hits(b, x, y, z, r, h)) return true;
  return false;
}

export function moveBody(body: Body, dx: number, dz: number, dt: number, r: number, h: number, boxes: Box[], size: [number, number]) {
  // Split long moves so thin walls can never be tunnelled through.
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(0.08, r * 0.7)));
  const stuck = collides(boxes, body.x, body.y, body.z, r * 0.9, h);
  for (let i = 0; i < steps; i++) {
    for (const axis of ["x", "z"] as const) {
      const d = (axis === "x" ? dx : dz) / steps;
      if (!d) continue;
      const nx = axis === "x" ? body.x + d : body.x;
      const nz = axis === "z" ? body.z + d : body.z;
      if (stuck || !collides(boxes, nx, body.y, nz, r, h)) {
        body.x = nx;
        body.z = nz;
        continue;
      }
      let top = body.y;
      for (const b of boxes) if (hits(b, nx, body.y, nz, r, h)) top = Math.max(top, b.y1);
      if (body.ground && top - body.y <= STEP && !collides(boxes, nx, top + 0.01, nz, r, h)) {
        body.x = nx;
        body.z = nz;
        body.y = top + 0.001;
      }
    }
  }
  const lx = size[0] / 2 - r;
  const lz = size[1] / 2 - r;
  body.x = Math.max(-lx, Math.min(lx, body.x));
  body.z = Math.max(-lz, Math.min(lz, body.z));

  body.vy -= 15 * dt;
  let ny = body.y + body.vy * dt;
  body.ground = false;
  if (body.vy <= 0) {
    let floor = 0;
    for (const b of boxes) {
      if (b.y1 > body.y + 0.05 || b.y1 <= floor) continue;
      const cx = body.x < b.x0 ? b.x0 : body.x > b.x1 ? b.x1 : body.x;
      const cz = body.z < b.z0 ? b.z0 : body.z > b.z1 ? b.z1 : body.z;
      if ((body.x - cx) ** 2 + (body.z - cz) ** 2 < r * r * 0.8) floor = b.y1;
    }
    if (ny <= floor) {
      ny = floor;
      body.vy = 0;
      body.ground = true;
    }
  } else if (!stuck && collides(boxes, body.x, ny, body.z, r, h)) {
    ny = body.y;
    body.vy = 0;
  }
  body.y = ny;
}

/** Distance along a normalised ray to the first collider, or `max`. */
export function rayBoxes(boxes: Box[], ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
  let best = max;
  const ix = 1 / (dx || 1e-9);
  const iy = 1 / (dy || 1e-9);
  const iz = 1 / (dz || 1e-9);
  for (const b of boxes) {
    const tx1 = (b.x0 - ox) * ix;
    const tx2 = (b.x1 - ox) * ix;
    const ty1 = (b.y0 - oy) * iy;
    const ty2 = (b.y1 - oy) * iy;
    const tz1 = (b.z0 - oz) * iz;
    const tz2 = (b.z1 - oz) * iz;
    const tmin = Math.max(Math.min(tx1, tx2), Math.min(ty1, ty2), Math.min(tz1, tz2));
    const tmax = Math.min(Math.max(tx1, tx2), Math.max(ty1, ty2), Math.max(tz1, tz2));
    if (tmax >= Math.max(0, tmin) && tmin > 0 && tmin < best) best = tmin;
  }
  return best;
}

export function lineOfSight(boxes: Box[], ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 0.3) return true;
  return rayBoxes(boxes, ax, ay, az, dx / len, dy / len, dz / len, len) >= len - 0.25;
}

export function freeSpot(map: MapDef, boxes: Box[], r: number, h: number, awayFrom?: [number, number], minDist = 0): [number, number] {
  const [w, d] = map.size;
  for (let i = 0; i < 300; i++) {
    const x = (Math.random() - 0.5) * (w - 2);
    const z = (Math.random() - 0.5) * (d - 2);
    if (awayFrom && i < 200 && Math.hypot(x - awayFrom[0], z - awayFrom[1]) < minDist) continue;
    if (!collides(boxes, x, 0, z, r + 0.1, h)) return [x, z];
  }
  return awayFrom ?? [0, 0];
}

/** Find a collision-free point near the requested spot (spiral search). */
export function nearFree(boxes: Box[], x: number, z: number, r: number, h: number): [number, number] {
  for (let i = 0; i < 120; i++) {
    const a = i * 2.4;
    const d = Math.sqrt(i) * 0.45;
    const nx = x + Math.cos(a) * d;
    const nz = z + Math.sin(a) * d;
    if (!collides(boxes, nx, 0, nz, r, h)) return [nx, nz];
  }
  return [x, z];
}
