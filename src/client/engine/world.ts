import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { MapDef } from "@/shared/maps";
import type { Prim } from "@/shared/prefabs";
import { FIT, texture, textureCanvas, textureKey, type TexSpec } from "./textures";

export interface SurfaceInfo {
  canvas: HTMLCanvasElement;
  t: string;
  c: string;
  c2?: string;
}

function scaleUV(geo: THREE.BufferGeometry, fn: (i: number, u: number, v: number) => [number, number]) {
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = fn(i, uv.getX(i), uv.getY(i));
    uv.setXY(i, u, v);
  }
}

export function primGeometry(p: Prim): THREE.BufferGeometry {
  const t = p.t ?? "plain";
  const fit = FIT.has(t);
  const unitU = t === "mural" ? 4 : 1;
  const unitV = t === "mural" ? p.h : 1;
  let geo: THREE.BufferGeometry;
  if (p.k === "box") {
    geo = new THREE.BoxGeometry(p.w, p.h, p.d);
    if (!fit) {
      const dims = [
        [p.d, p.h],
        [p.d, p.h],
        [p.w, p.d],
        [p.w, p.d],
        [p.w, p.h],
        [p.w, p.h],
      ];
      scaleUV(geo, (i, u, v) => [(u * dims[i >> 2][0]) / unitU, (v * dims[i >> 2][1]) / unitV]);
    }
  } else if (p.k === "sph") {
    geo = new THREE.SphereGeometry(0.5, 20, 14);
    geo.scale(p.w, p.h, p.d);
    scaleUV(geo, (_, u, v) => [u * Math.max(1, Math.round(((p.w + p.d) / 2) * Math.PI)), v * Math.max(1, p.h * 1.5)]);
  } else {
    const len = p.axis === "x" ? p.w : p.axis === "z" ? p.d : p.h;
    const dia = p.axis === "x" ? p.h : p.w;
    geo = p.k === "cone" ? new THREE.ConeGeometry(dia / 2, len, 20) : new THREE.CylinderGeometry(dia / 2, dia / 2, len, 20);
    scaleUV(geo, (_, u, v) => [u * Math.max(1, Math.round(dia * Math.PI)), v * len]);
    if (p.axis === "x") geo.rotateZ(Math.PI / 2);
    if (p.axis === "z") geo.rotateX(Math.PI / 2);
  }
  geo.translate(p.x, p.y + p.h / 2, p.z);
  return geo;
}

export const primSpec = (p: Prim, map: MapDef): TexSpec => ({ t: p.t ?? "plain", c: p.c, c2: p.c2, seed: p.seed, text: p.text, custom: map.textures });

export function buildWorld(map: MapDef, res: number, shadows: boolean) {
  const group = new THREE.Group();
  const meshes: THREE.Mesh[] = [];
  const buckets = new Map<string, { spec: TexSpec; glow: boolean; geos: THREE.BufferGeometry[] }>();
  for (const p of map.prims) {
    const spec = primSpec(p, map);
    const key = textureKey(spec) + (p.glow ? "|g" : "");
    let b = buckets.get(key);
    if (!b) buckets.set(key, (b = { spec, glow: !!p.glow, geos: [] }));
    b.geos.push(primGeometry(p));
  }
  const addMesh = (geo: THREE.BufferGeometry, spec: TexSpec, glow: boolean, cast: boolean) => {
    const map2 = texture(spec, res);
    const mat = new THREE.MeshLambertMaterial({ map: map2 });
    if (glow) {
      mat.emissive = new THREE.Color(0xffffff);
      mat.emissiveMap = map2;
      mat.emissiveIntensity = 0.35;
    }
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast && shadows;
    mesh.receiveShadow = shadows;
    mesh.userData.surface = { canvas: textureCanvas(spec, res), t: spec.t, c: spec.c, c2: spec.c2 } satisfies SurfaceInfo;
    group.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  for (const b of buckets.values()) {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (merged) addMesh(merged, b.spec, b.glow, true);
  }

  const [w, d] = map.size;
  const floorSpec: TexSpec = { t: map.floor.t, c: map.floor.c, c2: map.floor.c2, custom: map.textures };
  const floor = new THREE.PlaneGeometry(w, d);
  scaleUV(floor, (_, u, v) => [u * w, v * d]);
  floor.rotateX(-Math.PI / 2);
  addMesh(floor, floorSpec, false, false);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: new THREE.Color(map.sky).multiplyScalar(0.55) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  group.add(ground);

  const dark = map.id === "sewer";
  group.add(new THREE.HemisphereLight(0xfffaf0, dark ? 0x6a7a66 : 0x9a8a78, dark ? 2.0 : 2.15));
  const sun = new THREE.DirectionalLight(0xfff1dc, dark ? 0.8 : 1.15);
  sun.position.set(w * 0.3, 24, d * 0.2);
  sun.castShadow = shadows;
  const half = Math.max(w, d) / 2 + 2;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 70 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  group.add(sun);

  return {
    group,
    meshes,
    sun,
    dispose() {
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      sun.shadow.map?.dispose();
    },
  };
}
