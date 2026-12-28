import { PREFABS, placePrefab, type Prim } from "./prefabs";
import type { CustomMapData, CustomObject, CustomTexture } from "./types";

export interface MapDef {
  id: string;
  name: string;
  icon: string;
  desc: string;
  size: [number, number];
  floor: { c: string; t: string; c2?: string };
  sky: string;
  prims: Prim[];
  hunterSpawn: [number, number];
  spawns: [number, number][];
  textures?: CustomTexture[];
}

type Style = { c: string; t: string; c2?: string; h?: number };

class Builder {
  prims: Prim[] = [];
  add(k: Prim["k"], x: number, y: number, z: number, w: number, h: number, d: number, c: string, t = "plain", o: Partial<Prim> = {}) {
    this.prims.push({ k, x, y, z, w, h, d, c, t, solid: true, ...o });
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: string, t = "plain", o: Partial<Prim> = {}) {
    return this.add("box", x, y, z, w, h, d, c, t, o);
  }
  floor(x0: number, z0: number, x1: number, z1: number, c: string, t: string, c2?: string, lift = 0) {
    return this.box((x0 + x1) / 2, lift, (z0 + z1) / 2, x1 - x0, 0.015, z1 - z0, c, t, { c2, solid: false });
  }
  /** Wall running along X at depth z. Gaps are [centre, width] doorways. */
  hwall(z: number, x0: number, x1: number, s: Style, gaps: [number, number][] = []) {
    let cur = x0;
    for (const [g, w] of [...gaps].sort((a, b) => a[0] - b[0])) {
      if (g - w / 2 > cur) this.box((cur + g - w / 2) / 2, 0, z, g - w / 2 - cur, s.h ?? 3, 0.3, s.c, s.t, { c2: s.c2 });
      cur = g + w / 2;
    }
    if (x1 > cur) this.box((cur + x1) / 2, 0, z, x1 - cur, s.h ?? 3, 0.3, s.c, s.t, { c2: s.c2 });
    return this;
  }
  vwall(x: number, z0: number, z1: number, s: Style, gaps: [number, number][] = []) {
    let cur = z0;
    for (const [g, w] of [...gaps].sort((a, b) => a[0] - b[0])) {
      if (g - w / 2 > cur) this.box(x, 0, (cur + g - w / 2) / 2, 0.3, s.h ?? 3, g - w / 2 - cur, s.c, s.t, { c2: s.c2 });
      cur = g + w / 2;
    }
    if (z1 > cur) this.box(x, 0, (cur + z1) / 2, 0.3, s.h ?? 3, z1 - cur, s.c, s.t, { c2: s.c2 });
    return this;
  }
  border(w: number, d: number, s: Style) {
    const hw = w / 2 + 0.15;
    const hd = d / 2 + 0.15;
    return this.hwall(-hd, -hw, hw, s).hwall(hd, -hw, hw, s).vwall(-hw, -hd, hd, s).vwall(hw, -hd, hd, s);
  }
  put(id: string, x: number, z: number, r = 0, s = 1, c?: string, y = 0, t?: string) {
    this.prims.push(...placePrefab(id, x, z, r, s, c, y, t));
    return this;
  }
  art(x: number, z: number, r: number, seed: number, y = 0, s = 1) {
    const before = this.prims.length;
    this.put("painting", x, z, r, s, undefined, y);
    this.prims[before + 1].seed = seed;
    return this;
  }
  sign(x: number, y: number, z: number, w: number, h: number, d: number, text: string, bg: string, fg = "#ffffff") {
    return this.box(x, y, z, w, h, d, bg, "sign", { text, c2: fg, solid: false });
  }
}

function mansion(): MapDef {
  const b = new Builder();
  const brick: Style = { c: "#b4614a", t: "brick", c2: "#e6d5bd" };
  const inner: Style = { c: "#d9c7a0", t: "wallpaper", c2: "#b99a68" };
  const teal: Style = { c: "#7fa9a2", t: "paint", c2: "#96bfb6" };
  b.border(40, 32, brick);
  // Floors
  b.floor(-20, -16, -7, -4, "#8b5a37", "planks")
    .floor(-7, -16, 8, -4, "#b98a5a", "planks")
    .floor(8, -16, 20, -4, "#e9e1cf", "checker", "#5d6f73")
    .floor(-20, -4, 20, 2, "#8e4a44", "diamond", "#c9925c")
    .floor(-20, 2, -9, 16, "#a7b4cc", "carpet")
    .floor(-9, 2, -2, 16, "#cfe5e6", "tile", "#ffffff")
    .floor(-2, 2, 6, 16, "#8f8a80", "stone")
    .floor(6, 2, 20, 16, "#6f9e4c", "grass", "#8dba5e");
  b.hwall(-4, -20, 20, inner, [[-13, 2.6], [0, 4.5], [14, 3]]);
  b.hwall(2, -20, 20, teal, [[-14, 2.6], [-5.5, 2.4], [2, 2.6], [13, 6]]);
  b.vwall(-7, -16, -4, { c: "#8c4b3f", t: "wallpaper", c2: "#b56d55" }, [[-9, 2.6]]);
  b.vwall(8, -16, -4, { c: "#e3d9ad", t: "vstripes", c2: "#d5c688" }, [[-8, 2.6]]);
  b.vwall(-9, 2, 16, { c: "#9aa8c8", t: "dots", c2: "#e9ecf5" });
  b.vwall(-2, 2, 16, { c: "#bfdde0", t: "tile", c2: "#ffffff" });
  b.vwall(6, 2, 16, brick, [[10, 2.6]]);
  // Library
  for (const x of [-18.4, -16.6, -14.8, -13, -11.2]) b.put("bookshelf", x, -15.5);
  b.put("bookshelf", -19.5, -11, 1).put("bookshelf", -19.5, -9, 1).put("desk", -15, -9.5).put("chair", -15, -8.5, 2).put("armchair", -10, -12, 3).put("lamp", -8.2, -14).put("rug", -14, -9.5).put("bookshelf", -13, -12.4).put("vase", -8, -5);
  // Living room
  b.put("sofa", 0, -10, 2).put("coffeeTable", 0, -12).put("tv", 0, -15.4).put("armchair", -4, -12, 1).put("armchair", 4, -12, 3, 1, "#d99b3d").put("rug", 0, -11.5, 0, 1.6).put("plant", -5.8, -15).put("plant", 6.8, -15).put("lamp", 3, -9.5).put("statue", -5.8, -5.2).put("vase", 6.8, -5.2);
  b.art(-3.2, -15.8, 0, 5, 0.3).art(3.4, -15.8, 0, 11, 0.4).art(7.8, -13, 3, 23).art(-6.8, -13, 1, 31);
  // Kitchen
  b.put("counter", 10, -15.4).put("counter", 12.2, -15.4).put("stove", 14.2, -15.4).put("counter", 16.2, -15.4).put("fridge", 19.3, -14.6, 3).put("table", 14, -9.5).put("chair", 13.3, -8.4, 2).put("chair", 14.8, -8.4, 2).put("chair", 13.3, -10.7).put("chair", 14.8, -10.7).put("barrel", 18.9, -5.2).put("barrel", 18, -5).put("box", 9, -5).put("plant", 19.2, -10);
  // Hall & staircase
  b.put("stairs", -17.5, -1, 1);
  b.box(-19.4, 0, -1, 1.3, 1.68, 1.6, "#a5744a", "planks");
  b.put("statue", -10, 1.2).put("statue", 10, 1.2, 0, 1, "#d9c7a0").put("vase", -6, -3.2).put("vase", 6, -3.2).put("bench", -2, 1.3, 2).put("plant", 18.8, -3).put("plant", 18.8, 1).put("crate", -16.5, 1.2);
  b.art(-8, -3.8, 0, 41).art(8, -3.8, 0, 43).art(6, 1.8, 2, 47).art(-10, 1.8, 2, 53, 0.2);
  // Bedroom
  b.put("bed", -17.5, 13.5, 2).put("wardrobe", -19.4, 7, 1).put("dresser", -11, 15.4, 2).put("desk", -10, 6, 3).put("chair", -11, 6, 1).put("rug", -14.5, 8, 0, 1.2, "#4d6aa8").put("box", -19.2, 3).put("box", -18.4, 3.2, 1, 0.8).put("lamp", -19.2, 15).put("plant", -9.8, 15.2);
  b.art(-14.5, 15.8, 2, 61);
  // Bathroom
  b.put("bathtub", -5.5, 14.8).put("toilet", -8.2, 8, 1).put("sink", -2.6, 7, 3).put("sink", -2.6, 9, 3).put("wardrobe", -8.3, 12, 1, 1, "#e9eeee").put("box", -3, 3, 0, 0.9, "#8fc0c9").put("rug", -5.5, 10, 1, 0.8, "#5aa5b0").put("vase", -8.3, 3);
  // Storage
  b.put("shelf", -0.8, 4, 1).put("shelf", -0.8, 7, 1).put("crates", 3.5, 14.5).put("crates", 0, 15, 2).put("crate", 5, 8).put("crate", 5.1, 12).put("barrel", -1.2, 10.5).put("barrel", -1.2, 11.5).put("box", 2.2, 9).put("box", 2.9, 9.3, 1).put("box", 2.5, 9, 0, 0.8, undefined, 0.55).put("locker", 3.5, 2.6).put("statue", 4.9, 15);
  // Garden
  b.put("tree", 9, 13).put("tree", 17.5, 14).put("tree", 18, 5).put("bush", 12, 15).put("bush", 13.3, 15.2).put("bush", 19, 9).put("bush", 7.2, 4).put("flowerbed", 10, 6).put("flowerbed", 15, 9, 1).put("fence", 12, 11).put("rock", 15.5, 14.5).put("rock", 7.3, 15, 1, 0.7).put("well", 12, 8.5).put("bench", 19, 12, 3).put("plant", 7, 8);
  return { id: "mansion", name: "Hide-and-Seek Mansion", icon: "🏰", desc: "Library, lounge, kitchen, bedroom, bathroom, stairs, storage and garden.", size: [40, 32], floor: { c: "#a57b52", t: "planks" }, sky: "#bfe0ee", prims: b.prims, hunterSpawn: [0, -1], spawns: [] };
}

function country(): MapDef {
  const b = new Builder();
  b.border(40, 36, { c: "#9fd0ea", t: "mural", c2: "#7fae57", h: 3.6 });
  b.floor(-20, -2.4, 20, 2.4, "#58a9c9", "water", "#8fd0e2")
    .floor(-20, -3, 20, -2.4, "#b9b2a0", "stone")
    .floor(-20, 2.4, 20, 3, "#b9b2a0", "stone")
    .floor(-9.2, -18, -6.8, -3, "#cdae7e", "speckle", "#b08d5f")
    .floor(6.8, 3, 9.2, 18, "#cdae7e", "speckle", "#b08d5f")
    .floor(-20, -11, 20, -9, "#cdae7e", "speckle", "#b08d5f", 0.003)
    .floor(-20, 9, 20, 11, "#cdae7e", "speckle", "#b08d5f", 0.003);
  b.put("bridge", -8, 0).put("bridge", 8, 0);
  b.put("house", -16, -14).put("house", -11.5, -14.5, 0, 1, "#e9a0a0").put("house", -2, -15, 0, 1.1, "#a9cbe0").put("house", 4, -14, 0, 0.9, "#c7dc9b").put("house", 17, -13, 3, 1, "#f0d47a").put("house", -17, 14, 2, 1, "#d6b3e0").put("house", -3, 15, 2, 1, "#f3ead6").put("house", 15.5, 14.5, 2, 1.15, "#e7b07a").put("house", -17, -6.5, 1, 0.9, "#b8d8c8");
  for (const [x, z, r] of [[1, -6.5, 0], [4.2, -6.5, 0], [12, -6.5, 0], [1, 6.2, 2], [-3, 6.2, 2]] as const) b.put("stall", x, z, r, 1, ["#d9483b", "#3f8f6b", "#3d6fa8", "#e19a35", "#8e5aa8"][Math.abs(Math.round(x)) % 5]);
  b.put("windmill", 16, 6).put("well", -12, 6).put("tree", -19, -17).put("tree", 8, -16.5).put("tree", 19, -6).put("tree", -19, 6).put("tree", -9, 16.5).put("tree", 19, 17).put("tree", 3, 13.5, 0, 0.8);
  for (const [x, z] of [[-14, -6], [-13, 14.5], [10.5, -15.5], [19, 10], [-19, -11.8], [12, 6]]) b.put("bush", x, z);
  b.put("flowerbed", -13, 12).put("flowerbed", -15, 8, 1).put("flowerbed", 2, 12).put("flowerbed", 12, -13).put("fence", -15, 5).put("fence", -13, 5).put("fence", 2, 10.8).put("fence", 12.5, -11.5).put("fence", 19, 3.5, 1);
  // Miniature model buildings on a display table
  b.box(11, 0, 14, 4, 0.5, 2.6, "#8a5a35", "planks");
  b.put("house", 9.9, 14, 0, 0.35, "#e85d75", 0.5).put("house", 11.3, 13.6, 1, 0.4, "#5a9ac2", 0.5).put("windmill", 12.6, 14.4, 0, 0.32, undefined, 0.5);
  b.put("crates", -5, -7).put("barrel", -3.6, -7).put("barrel", 14, 7).put("crate", 6, -5).put("rock", -18, 3.8, 0, 0.8).put("rock", 14, -4, 1).put("bench", -4, 12.2).put("statue", 0, -10).put("lantern", -6.5, -4.5).put("lantern", 6.5, 4.5, 2).put("box", -10, -4).put("vase", 13, 3.8);
  b.art(-19.8, -8, 1, 9, 0.8, 1.6).art(19.8, 0.5, 3, 19, 0.8, 1.6);
  return { id: "country", name: "Indoor Country", icon: "🏡", desc: "A miniature village indoors: houses, gardens, market stalls, canal and bridges.", size: [40, 36], floor: { c: "#77a852", t: "grass", c2: "#93c266" }, sky: "#d7ecf4", prims: b.prims, hunterSpawn: [-8, 10], spawns: [] };
}

function sewer(): MapDef {
  const b = new Builder();
  const wall: Style = { c: "#6f7a64", t: "brick", c2: "#454d3f" };
  const moss: Style = { c: "#8a5a47", t: "brick", c2: "#4e4038" };
  b.border(40, 34, wall);
  b.floor(-20, -2, 20, 2, "#3f7f72", "water", "#62a393").floor(-2, -17, 2, -2, "#3f7f72", "water", "#62a393", 0.003).floor(-12, 2, -9, 17, "#3f7f72", "water", "#62a393", 0.003);
  b.floor(-20, -3.2, -2, -2, "#8d877a", "stone").floor(2, -3.2, 20, -2, "#8d877a", "stone").floor(-9, 2, 20, 3.2, "#8d877a", "stone").floor(11, -17, 20, -9, "#7b7462", "metal", undefined, 0.006).floor(3, 8, 20, 17, "#8a7f66", "planks", undefined, 0.006);
  b.hwall(-9, -20, -2.2, wall, [[-16, 2.6], [-7, 2.6]]);
  b.hwall(-9, 2.2, 20, moss, [[7, 2.6], [15, 2.4]]);
  b.vwall(-11, -17, -9, moss, [[-13, 2.4]]);
  b.vwall(11, -17, -9, wall, [[-13, 2.4]]);
  b.hwall(8, -20, -13, moss, [[-17, 2.4]]);
  b.hwall(8, -8, 20, wall, [[-5, 2.6], [6, 2.4], [16, 2.6]]);
  b.vwall(3, 8, 17, moss, [[13, 2.4]]);
  b.vwall(-3, 11, 17, wall);
  b.vwall(9, 3.2, 8, moss).vwall(-14, -9, -5.5, moss).vwall(14, -6, -2.5, wall).hwall(12.5, 9, 15, wall);
  for (const x of [-15, -6, 7, 15]) b.put("pipeH", x, -8.5);
  b.put("pipeH", -16, 3).put("pipeH", 15, 7.4).put("pipeH", -19.4, -13, 1).put("pipeH", 19.4, 0, 1, 1, "#a8653a");
  for (const [x, z] of [[-19, -4], [-9, -16], [9.5, -3.8], [19, -8], [-13, 7], [1.5, 8.8], [19, 16], [-2, 16]]) b.put("pipeV", x, z);
  b.put("valve", -4, -8.3).put("valve", 12, 4).put("valve", -19, 6.5);
  b.put("machine", 17, -15.8).put("machine", 14, -15.8).put("locker", 19.4, -12, 3).put("shelf", 12, -12, 1).put("machine", -17, -15.8, 0, 1, "#8a6a4a").put("locker", -13, -16.4).put("crates", -19, -11, 1);
  b.put("platform", -15, 13).put("platform", 8, 15.5).put("platform", 16, -5).put("platform", -6, -15.5);
  b.put("barrel", -8, -15).put("barrel", -7, -16).put("barrel", 5, -16).put("barrel", 5.9, -15.5).put("barrel", -19, 16).put("barrel", -17.9, 16.2).put("barrel", 19, 3.8).put("crate", -6, 6.8).put("crate", 6.5, 3.8).put("crates", 12, 16).put("crates", -6, 16).put("crate", 18.8, 9).put("box", 5, 9).put("box", 4.2, 9.2).put("rock", -18, -1, 0, 0.8).put("rock", 10.5, 16).put("rock", 9, -16).put("shelf", 2, 16.3).put("desk", 17, 16.2, 2).put("chair", 17, 15, 0).put("lamp", 19, 13).put("statue", -10, 13.5, 0, 1, "#8a9a7a");
  b.sign(0, 2, -16.85, 3, 0.7, 0.06, "PUMP 7", "#d8a32a", "#2b2a22").sign(-19.85, 1.8, 13, 0.06, 0.7, 2.4, "KEEP DRY", "#b8443a");
  b.art(8, 8.2, 0, 71).art(-6, -9.2, 2, 73, 0.2);
  return { id: "sewer", name: "Sewer", icon: "🚰", desc: "Brick tunnels, water channels, pipes, pump rooms and service platforms.", size: [40, 34], floor: { c: "#6e6c5e", t: "stone" }, sky: "#27322e", prims: b.prims, hunterSpawn: [0, 5], spawns: [] };
}

function backrooms(): MapDef {
  const b = new Builder();
  const wall: Style = { c: "#d8c465", t: "backrooms", c2: "#c4ad4c" };
  const alt: Style = { c: "#cdb955", t: "vstripes", c2: "#d9c86c" };
  const N = 8;
  const S = 5;
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  b.border(N * S, N * S, wall);
  // Spanning-tree maze, then knock out extra walls so it reads as rooms.
  const open = new Set<string>();
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const x = cur % N;
    const z = Math.floor(cur / N);
    const next = [x > 0 ? cur - 1 : -1, x < N - 1 ? cur + 1 : -1, z > 0 ? cur - N : -1, z < N - 1 ? cur + N : -1].filter((n) => n >= 0 && !seen.has(n));
    if (!next.length) {
      stack.pop();
      continue;
    }
    const n = next[Math.floor(rnd() * next.length)];
    open.add(`${Math.min(cur, n)}-${Math.max(cur, n)}`);
    seen.add(n);
    stack.push(n);
  }
  for (let z = 0; z < N; z++)
    for (let x = 0; x < N; x++) {
      const id = z * N + x;
      const cx = -20 + x * S;
      const cz = -20 + z * S;
      for (const [other, vertical, ok] of [
        [id + 1, true, x < N - 1],
        [id + N, false, z < N - 1],
      ] as const) {
        if (!ok) continue;
        const isOpen = open.has(`${id}-${other}`);
        if (!isOpen && rnd() < 0.42) continue;
        const gap: [number, number][] = isOpen ? [[(vertical ? cz : cx) + 1.2 + rnd() * 2.6, 2.4]] : [];
        const style = rnd() < 0.2 ? alt : wall;
        if (vertical) b.vwall(cx + S, cz, cz + S, style, gap);
        else b.hwall(cz + S, cx, cx + S, style, gap);
      }
      const roll = rnd();
      const px = cx + 0.8;
      const pz = cz + 0.8;
      if (roll < 0.08) b.put("chair", px, pz, Math.floor(rnd() * 4));
      else if (roll < 0.14) b.put("crate", px, pz, 0, 0.9, "#c9b35a");
      else if (roll < 0.19) b.put("box", px, pz, 1);
      else if (roll < 0.23) b.put("vase", px, pz, 0, 1, "#d8c465");
      else if (roll < 0.27) b.put("lamp", px, pz);
      else if (roll < 0.33) b.box(cx + 2.5, 0, cz + 2.5, 0.8, 3, 0.8, "#d8c465", "backrooms", { c2: "#c4ad4c" });
      else if (roll < 0.36) b.put("table", cx + 1.6, cz + 1.2, 0, 0.9, "#b7a04a");
      else if (roll < 0.39) b.put("plant", px, pz);
      // Flickering-free ceiling lamps drawn as floor glow
      if ((x + z) % 2 === 0) b.floor(cx + 1.8, cz + 2.2, cx + 3.2, cz + 2.8, "#fff6c2", "plain", undefined, 0.004);
    }
  // Secret area
  b.box(17.5, 0, 17.5, 1.6, 0.9, 1.6, "#b84a42", "carpet").put("statue", 19, 19, 0, 1, "#d8c465").sign(19.85, 1.5, 16, 0.06, 0.5, 1.6, "LEVEL ?", "#3b3524", "#e8d56a");
  b.art(-19.8, -17, 1, 83).put("sofa", -16, 19, 2, 1, "#b7a04a").put("fridge", 18.8, -19.2, 0, 1, "#d8d2a0").put("shelf", -19.2, 8, 1);
  return { id: "backrooms", name: "Backrooms", icon: "🟨", desc: "Endless yellow corridors, repeating walls, maze passages and a secret room.", size: [N * S, N * S], floor: { c: "#b9a552", t: "carpet" }, sky: "#efe6ae", prims: b.prims, hunterSpawn: [-17.5, -17.5], spawns: [] };
}

function hotel(): MapDef {
  const b = new Builder();
  const lobby: Style = { c: "#e9dcc3", t: "diamond", c2: "#c9a86a" };
  const corridor: Style = { c: "#3f6f8c", t: "vstripes", c2: "#4f83a1" };
  b.border(44, 34, { c: "#f0e3c8", t: "paint", c2: "#e2cfa9" });
  b.floor(-22, -17, 22, -6, "#8a5b6e", "carpet")
    .floor(-22, -6, 22, -2, "#a53b44", "diamond", "#e0b864")
    .floor(-22, -2, -8, 17, "#c59a68", "planks")
    .floor(-8, -2, 8, 17, "#ece7dc", "checker", "#3c5668")
    .floor(8, -2, 22, 17, "#cfe8e8", "tile", "#ffffff");
  b.hwall(-6, -22, 22, corridor, [[-16.5, 2.4], [-5.5, 2.4], [5.5, 2.4], [16.5, 2.4]]);
  b.hwall(-2, -22, 22, lobby, [[-15, 3], [0, 7], [15, 3]]);
  for (const x of [-11, 0, 11]) b.vwall(x, -17, -6, { c: "#d9b6c0", t: "dots", c2: "#f6e6ea" });
  b.vwall(-8, -2, 17, lobby, [[6, 3.4]]).vwall(8, -2, 17, { c: "#9fd1d4", t: "tile", c2: "#ffffff" }, [[6, 3.4]]);
  b.hwall(12, -8, 8, corridor, [[-5, 2.4], [5, 2.4]]);
  // Guest rooms
  [-16.5, -5.5, 5.5, 16.5].forEach((x, i) => {
    const col = ["#5576b5", "#b5556c", "#4f9a72", "#c58a35"][i];
    b.put("bed", x - 2.8, -15.6, 0, 1, col).put("wardrobe", x + 3.8, -16.3).put("dresser", x + 4.7, -9, 3).put("lamp", x - 0.8, -16.3).put("rug", x, -11, 0, 1, col).put("armchair", x - 4.3, -8, 1, 1, col).put("box", x + 2.5, -7, 0, 0.9, col);
    b.art(x, -16.8, 0, 90 + i);
  });
  // Corridor
  b.put("plant", -21, -5.2).put("plant", 0, -5.3).put("plant", 21, -5.2).put("luggage", -10, -2.8).put("vase", 10.5, -5.4).put("penguin", -2.5, -2.6).put("penguin", 2.5, -5.4);
  // Lobby & reception
  b.put("reception", 0, 9.5, 2).put("penguin", -2.4, 10.8, 2).put("penguin", 0, 2.5, 0, 1.6).put("sofa", -5, 1, 0, 1, "#2f5d73").put("sofa", 5, 1, 0, 1, "#2f5d73").put("coffeeTable", -5, 2.6).put("coffeeTable", 5, 2.6).put("luggage", -5.5, 8, 1).put("plant", -7.2, 11).put("plant", 7.2, 11).put("plant", -7.2, -1.2).put("plant", 7.2, -1.2).put("pillar", -4, 5.5).put("pillar", 4, 5.5);
  b.sign(0, 2.1, 11.8, 4.5, 0.7, 0.06, "PENGUIN HOTEL", "#1f3f57", "#ffe9a8");
  // Service area
  b.put("shelf", -2, 16.2).put("shelf", 1, 16.2).put("luggage", 6, 16).put("barrel", -7.2, 16).put("crates", -5.5, 16.2).put("box", 3, 13).put("box", 3.8, 13.2).put("locker", 7.6, 14.5, 3).put("machine", -7.2, 13.5, 1);
  // Restaurant
  for (const [x, z] of [[-18.5, 3], [-12.5, 3], [-18.5, 9], [-12.5, 9]]) b.put("table", x, z).put("chair", x - 0.5, z - 1.1).put("chair", x + 0.5, z + 1.1, 2).put("chair", x + 1.4, z, 3);
  b.put("counter", -19, 15).put("counter", -16.8, 15).put("stove", -14.9, 15.4, 2).put("fridge", -13.4, 16.3, 2).put("fridge", -12.3, 16.3, 2, 1, "#c4483b").put("plant", -21, -1).put("plant", -9, 16).put("barrel", -21.2, 12);
  b.art(-21.8, 6, 1, 101).art(-21.8, 12, 1, 103).sign(-15, 2.2, -1.8, 3, 0.6, 0.06, "THE ICY SPOON", "#8a3b2e", "#fff3d6");
  // Pool
  b.floor(11, 3, 19, 11, "#3fb4d4", "water", "#9be3ee", 0.01);
  b.box(15, 0, 2.8, 8.4, 0.35, 0.4, "#f4f1e8", "tile").box(15, 0, 11.2, 8.4, 0.35, 0.4, "#f4f1e8", "tile").box(10.8, 0, 7, 0.4, 0.35, 8.8, "#f4f1e8", "tile").box(19.2, 0, 7, 0.4, 0.35, 8.8, "#f4f1e8", "tile");
  b.put("lounger", 10, 14.5, 2).put("lounger", 12, 14.5, 2).put("lounger", 16, 14.5, 2, 1, "#e0644f").put("parasol", 14, 15.2).put("parasol", 20.5, 13).put("lounger", 20.8, 6, 3).put("lounger", 20.8, 8, 3).put("plant", 21, 16).put("plant", 9, 16).put("penguin", 21, 0, 3).put("bush", 18, 16.4).put("penguin", 15, 7, 0, 0.8);
  return { id: "hotel", name: "Penguin Hotel", icon: "🐧", desc: "Reception, guest rooms, restaurant, pool, lobby, corridors and service areas.", size: [44, 34], floor: { c: "#c9b191", t: "carpet" }, sky: "#cfe6f5", prims: b.prims, hunterSpawn: [0, 6], spawns: [] };
}

function sugarland(): MapDef {
  const b = new Builder();
  b.border(42, 36, { c: "#f7b3c8", t: "candy", c2: "#fff4f7", h: 3.2 });
  b.floor(-21, -2, 21, 2, "#f6d9a0", "speckle", "#e0648c").floor(-2, -18, 2, 18, "#f6d9a0", "speckle", "#e0648c", 0.003).floor(8, 8, 18, 15, "#6b3e26", "water", "#8a5636", 0.006).floor(-19, -16, -9, -8, "#b9e4d0", "checker", "#f7fff9", 0.006);
  // Candy houses
  b.put("house", -15, -13, 0, 1.15, "#f7a8c4", 0, "candy").put("house", -7, -14, 0, 1, "#a8dcf0", 0, "dots").put("house", 9, -13.5, 0, 1.1, "#fbe38a", 0, "stripes").put("house", 16, -9, 3, 1, "#c7a8f0", 0, "speckle").put("house", -16, 12, 1, 1.1, "#9fe0b2", 0, "checker");
  // Candy shops
  b.put("stall", -12, 4.5, 2, 1, "#f06aa8").put("stall", -7.5, 4.5, 2, 1, "#5ec6e8").put("stall", 8, -4.5, 0, 1, "#ff9f45").put("stall", 13, -4.5, 0, 1, "#9b6ad8");
  b.sign(-9.8, 2.5, 4.2, 3.4, 0.6, 0.06, "SWEET SHOP", "#c8407a", "#fff3f8");
  // Chocolate fort
  const choc: Style = { c: "#6b3e26", t: "chocolate", c2: "#4a2a19", h: 2 };
  b.hwall(6, 5, 20, choc, [[10, 2.6]]).vwall(5, 6, 18, choc, [[13, 2.4]]).vwall(20, 6, 10, choc);
  b.put("chocoBlock", 17, 16.5).put("chocoBlock", 17, 16.5, 1, 0.8, undefined, 0.7).put("chocoBlock", 7, 16.8).put("chocoBlock", -5, -6).put("chocoBlock", 6, 4, 1);
  // Colourful climbing platforms
  [["#f06a6a", 0.3], ["#f7a440", 0.6], ["#f4d94b", 0.9], ["#67c56f", 1.2], ["#4fb0e8", 1.5]].forEach(([c, h], i) => b.box(-19 + i * 1.4, 0, 2.8 + (i % 2) * 0.5, 1.3, h as number, 1.6, c as string, "dots", { c2: "#ffffff" }));
  b.box(-12, 0, -4.6, 3, 0.5, 2, "#c7a8f0", "stripes", { c2: "#fff1a8" });
  b.put("cake", 0, -9).put("cake", -4, 13, 0, 0.8).put("cupcake", 4, -7).put("cupcake", -9, 8.5, 0, 1.2).put("cupcake", 12, 3.8, 0, 0.8, "#a8dcf0").put("cupcake", 19, -16).put("iceCream", -19, -5).put("iceCream", 6, -16).put("iceCream", 18, 3, 0, 1.2, "#f7d96a").put("iceCream", -3, 7);
  for (const [x, z, c] of [[-19, 16, "#5ec6e8"], [-11, 16, "#f06aa8"], [3, 16, "#ffb347"], [19, -3.5, "#8ed66b"], [-3, -16, "#c78cf0"], [12, -17, "#f06a6a"], [-20, -16, "#ffb347"]] as const) b.put("lollipop", x, z, 0, 1.2, c);
  for (const [x, z] of [[-4, -3], [4, -3], [-4, 3], [4, 3], [-4, 10], [4, -12], [-12, -6], [15, -16]]) b.put("candyCane", x, z, x < 0 ? 0 : 2);
  const gums: [number, number, string][] = [[-10, -17, "#59c27a"], [-8.8, -16.6, "#f06a6a"], [-9.4, -15.6, "#f7c440"], [19, 17, "#a06ad8"], [14, 2.8, "#f06a6a"], [-18, 7, "#4fb0e8"], [10, 17, "#f7c440"], [11.2, 16.5, "#59c27a"], [-6, 17, "#f06aa8"], [20, -13, "#4fb0e8"]];
  for (const [x, z, c] of gums) b.put("gumdrop", x, z, 0, 1, c);
  // Hidden grotto behind the giant cake
  b.hwall(-14, -3, 4, { c: "#8ed66b", t: "candy", c2: "#e8ffe0", h: 1.8 }, [[-1.8, 1.4]]).vwall(4, -18, -14, { c: "#8ed66b", t: "candy", c2: "#e8ffe0", h: 1.8 });
  b.put("statue", 2, -17, 0, 1, "#f7a8c4").put("fence", -13, 9, 0, 1, "#f7a8c4").put("barrel", -20, 9, 0, 1, "#f06aa8").put("box", 7, 9, 0, 1, "#c7a8f0").put("crate", 9, 16.8, 0, 1, "#f7b3c8");
  return { id: "sugarland", name: "Sugarland", icon: "🍭", desc: "Candy houses, chocolate fort, sweet shops, colourful platforms and secret nooks.", size: [42, 36], floor: { c: "#f4b8cd", t: "speckle", c2: "#ffffff" }, sky: "#d9efff", prims: b.prims, hunterSpawn: [0, 0], spawns: [] };
}

function osaka(): MapDef {
  const b = new Builder();
  b.border(48, 34, { c: "#7b6f68", t: "brick", c2: "#554b46", h: 3.6 });
  b.floor(-24, -5, 24, 5, "#a9a39a", "tile", "#8d877f").floor(-24, -17, 24, -5, "#77726b", "stone").floor(-24, 5, 24, 17, "#77726b", "stone").floor(-24, -0.25, 24, 0.25, "#d9b84a", "plain", undefined, 0.004);
  const shop = (x: number, side: -1 | 1, w: number, c: string, t: string, name: string, sign: string, kind: number) => {
    const front = side * 5.6;
    const back = side * 12;
    const mid = (front + back) / 2;
    const s: Style = { c, t, c2: "#f1e6cf", h: 3.2 };
    b.hwall(back, x - w / 2, x + w / 2, s).vwall(x - w / 2 + 0.15, Math.min(front, back), Math.max(front, back), s).vwall(x + w / 2 - 0.15, Math.min(front, back), Math.max(front, back), s);
    b.floor(x - w / 2, Math.min(front, back), x + w / 2, Math.max(front, back), "#b08a62", "planks", undefined, 0.006);
    b.sign(x, 2.4, front, w, 0.75, 0.12, name, sign);
    b.box(x, 3.15, front - side * 0.45, w, 0.12, 1.2, sign, "vstripes", { c2: "#f7efdd", solid: false });
    b.put("noren", x, front - side * 0.02, side > 0 ? 2 : 0, Math.min(1.4, w / 3), sign);
    const bz = back - side * 0.7;
    const rot = side > 0 ? 2 : 0;
    if (kind === 0) b.put("counter", x, mid, rot, 1, sign).put("chair", x - 0.8, mid - side * 1.1).put("chair", x + 0.8, mid - side * 1.1).put("stove", x - 1.2, bz, rot).put("barrel", x + 1.6, bz);
    if (kind === 1) b.put("shelf", x - 1, bz, rot).put("shelf", x + 1.2, bz, rot, 0.9).put("box", x - 1.6, mid).put("crates", x + 1.3, mid, 1, 0.8);
    if (kind === 2) b.put("table", x - 1, mid, 0, 0.8).put("table", x + 1.2, mid + side * 1.6, 0, 0.8).put("vase", x + w / 2 - 0.8, front + side).put("plant", x - w / 2 + 0.7, bz);
    if (kind === 3) b.put("dresser", x, bz, rot).put("statue", x - 1.6, mid).put("vase", x + 1.6, mid, 0, 1.2, "#c9342f").put("armchair", x + 1.2, bz, rot, 1, "#3d6fa8");
    b.art(x, back - side * 0.18, rot, Math.abs(Math.round(x * 3 + side * 40)) + 7, 0.5);
  };
  shop(-18, -1, 7, "#c99b6a", "planks", "たこ焼き まる", "#c9342f", 0);
  shop(-8.5, -1, 8, "#d8cbb0", "shoji", "らーめん 虹", "#2e4f7a", 2);
  shop(1.5, -1, 7, "#8fb3a3", "paint", "文具 ぱれっと", "#3f8f6b", 1);
  shop(11.5, -1, 8, "#b4614a", "brick", "お好み焼き 風", "#d9772f", 0);
  shop(20.5, -1, 6, "#a9a0c8", "diamond", "骨董 ねこ", "#6b4a8b", 3);
  shop(-17.5, 1, 8, "#e0b9b9", "dots", "だんご茶屋", "#b8456a", 2);
  shop(-7.5, 1, 7, "#9aa8c8", "stripes", "おもちゃ 星", "#d9a12f", 1);
  shop(2.5, 1, 8, "#c9b07a", "wallpaper", "うどん 雲", "#33705a", 0);
  shop(12.5, 1, 7, "#d9c7a0", "vstripes", "雑貨 みどり", "#4d7e3a", 3);
  shop(20.5, 1, 6, "#b9cbd2", "tile", "寿司 なみ", "#2b6f8f", 0);
  for (const x of [-20, -12, -4, 4, 12, 20]) b.put("lantern", x, -4.6, 0).put("lantern", x + 3, 4.6, 2);
  b.put("torii", -22.5, 0, 1).put("torii", 22.5, 0, 1).put("bigfish", -8.5, -5.2).put("vending", -22.8, -5.6).put("vending", -13.6, 5.6, 2, 1, "#2f6fb0").put("vending", 16.7, -5.6).put("vending", 17.4, 5.6, 2, 1, "#f1f0ea").put("bicycle", -13.5, -4.3).put("bicycle", 7, 4.4).put("bicycle", 16, -4.2, 0, 1, "#c9342f").put("bench", -2, 3.8, 2).put("bench", 9, -3.8).put("plant", -13, -5.2).put("plant", 7, -5.2).put("stall", -2, -1.8, 0, 1, "#c9342f").put("barrel", 6.5, -5.8).put("crates", -3, 5.9, 0, 0.8);
  // Back alleys
  for (const [x, z] of [[-22, -15], [-14, -15.5], [-2, -13.5], [15, -15], [22, -14], [-20, 15], [-4, 14], [8, 15.5], [23, 13]]) b.put("crates", x, z, Math.abs(x) % 4);
  for (const [x, z] of [[-10, -15], [6, -14], [-13, 14], [2, 15.5], [17, 14]]) b.put("barrel", x, z).put("box", x + 1, z + 0.4).put("pipeV", x - 1.5, z + 1);
  b.put("shelf", -18, -13).put("fence", 11, 14).put("bush", -23, 8).put("tree", 23, -9, 0, 0.9).put("statue", 0, 13, 0, 1, "#b9b2a4");
  b.sign(0, 2.3, -16.85, 6, 1, 0.06, "道頓ぼり風 商店街", "#1f2d44", "#ffd65c");
  return { id: "osaka", name: "Osaka", icon: "🏮", desc: "A lively shopping street with restaurants, shops, alleys, lanterns and signs.", size: [48, 34], floor: { c: "#8f8a82", t: "stone" }, sky: "#f5cfa8", prims: b.prims, hunterSpawn: [-19, 0], spawns: [] };
}

const BUILDERS: Record<string, () => MapDef> = { mansion, country, sewer, backrooms, hotel, sugarland, osaka };
export const MAP_IDS = Object.keys(BUILDERS);
export const MAP_INFO = [
  { id: "mansion", name: "Hide-and-Seek Mansion", icon: "🏰", tags: "Living room · Kitchen · Library · Garden" },
  { id: "country", name: "Indoor Country", icon: "🏡", tags: "Village · Market · Bridges · Gardens" },
  { id: "sewer", name: "Sewer", icon: "🚰", tags: "Tunnels · Channels · Pipes · Pump rooms" },
  { id: "backrooms", name: "Backrooms", icon: "🟨", tags: "Yellow maze · Repeating walls · Secrets" },
  { id: "hotel", name: "Penguin Hotel", icon: "🐧", tags: "Reception · Rooms · Restaurant · Pool" },
  { id: "sugarland", name: "Sugarland", icon: "🍭", tags: "Candy houses · Chocolate fort · Platforms" },
  { id: "osaka", name: "Osaka", icon: "🏮", tags: "Shop street · Alleys · Lanterns · Signs" },
];

const cache = new Map<string, MapDef>();
export function builtinMap(id: string): MapDef {
  const key = BUILDERS[id] ? id : "mansion";
  let m = cache.get(key);
  if (!m) cache.set(key, (m = BUILDERS[key]()));
  return m;
}

/* ---------- Custom maps (pure data, never executable) ---------- */

export const EDITOR_PRIMS = ["wall", "floor", "block", "cylinder", "ball", "cone", "spawn", "hunter", "spot"] as const;
export const TEXTURES = ["plain", "plaster", "paint", "brick", "wood", "planks", "wallpaper", "diamond", "tile", "checker", "stripes", "vstripes", "dots", "speckle", "candy", "chocolate", "stone", "grass", "leaf", "water", "carpet", "metal", "shoji", "backrooms", "roof", "art", "mural", "custom0", "custom1", "custom2", "custom3"];

const HEX = /^#[0-9a-fA-F]{6}$/;
const num = (v: unknown, lo: number, hi: number, dflt: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : dflt);
const col = (v: unknown, dflt: string) => (typeof v === "string" && HEX.test(v) ? v : dflt);

/** Whitelist-based sanitiser: anything not recognised is dropped. */
export function sanitizeCustomMap(input: unknown): CustomMapData | null {
  if (!input || typeof input !== "object") return null;
  const m = input as Record<string, unknown>;
  const rawSize = Array.isArray(m.size) ? m.size : [];
  const size: [number, number] = [Math.round(num(rawSize[0], 12, 60, 30)), Math.round(num(rawSize[1], 12, 60, 30))];
  const floor = (m.floor ?? {}) as Record<string, unknown>;
  const objects: CustomObject[] = [];
  for (const raw of Array.isArray(m.objects) ? m.objects.slice(0, 600) : []) {
    if (!raw || typeof raw !== "object") continue;
    const o = raw as Record<string, unknown>;
    const p = String(o.p);
    if (!(Object.prototype.hasOwnProperty.call(PREFABS, p) || (EDITOR_PRIMS as readonly string[]).includes(p))) continue;
    const obj: CustomObject = {
      p,
      x: num(o.x, -size[0] / 2, size[0] / 2, 0),
      y: num(o.y, 0, 6, 0),
      z: num(o.z, -size[1] / 2, size[1] / 2, 0),
      r: Math.round(num(o.r, 0, 3, 0)),
      s: num(o.s, 0.4, 3, 1),
    };
    if (o.w !== undefined) obj.w = num(o.w, 0.2, 40, 1);
    if (o.h !== undefined) obj.h = num(o.h, 0.02, 6, 1);
    if (o.d !== undefined) obj.d = num(o.d, 0.2, 40, 1);
    if (typeof o.c === "string" && HEX.test(o.c)) obj.c = o.c;
    if (typeof o.t === "string" && TEXTURES.includes(o.t)) obj.t = o.t;
    objects.push(obj);
  }
  const textures: CustomTexture[] = (Array.isArray(m.textures) ? m.textures.slice(0, 4) : []).map((raw) => {
    const t = (raw ?? {}) as Record<string, unknown>;
    const pal = (Array.isArray(t.pal) ? t.pal.slice(0, 16) : []).map((c) => col(c, "#ffffff"));
    while (pal.length < 16) pal.push("#ffffff");
    const px = typeof t.px === "string" && /^[0-9a-f]{256}$/.test(t.px) ? t.px : "0".repeat(256);
    return { pal, px };
  });
  const tex = typeof floor.t === "string" && TEXTURES.includes(floor.t) ? floor.t : "planks";
  return { size, floor: { c: col(floor.c, "#b98a5a"), t: tex }, sky: col(m.sky, "#bfe0ee"), objects, textures };
}

export function objectPrims(o: CustomObject): Prim[] {
  if (PREFABS[o.p]) return placePrefab(o.p, o.x, o.z, o.r, o.s, o.c, o.y, o.t);
  const odd = o.r % 2 === 1;
  const w = (odd ? (o.d ?? 1) : (o.w ?? 1)) * o.s;
  const d = (odd ? (o.w ?? 1) : (o.d ?? 1)) * o.s;
  const h = (o.h ?? 1) * o.s;
  const base = { x: o.x, y: o.y, z: o.z, w, h, d, c: o.c ?? "#d9c7a0", t: o.t ?? "plain", solid: true };
  switch (o.p) {
    case "wall":
    case "block":
      return [{ ...base, k: "box" }];
    case "floor":
      return [{ ...base, k: "box", h: 0.015, solid: false }];
    case "cylinder":
      return [{ ...base, k: "cyl", d: w }];
    case "ball":
      return [{ ...base, k: "sph", d: w, h: w }];
    case "cone":
      return [{ ...base, k: "cone", d: w, solid: false }];
    default:
      return [];
  }
}

export function customToMapDef(id: string, name: string, data: CustomMapData): MapDef {
  const [w, d] = data.size;
  const b = new Builder();
  b.border(w, d, { c: "#c9b79a", t: "brick", c2: "#efe4d0", h: 3 });
  const spawns: [number, number][] = [];
  let hunterSpawn: [number, number] = [0, 0];
  for (const o of data.objects) {
    if (o.p === "spawn" || o.p === "spot") spawns.push([o.x, o.z]);
    else if (o.p === "hunter") hunterSpawn = [o.x, o.z];
    else b.prims.push(...objectPrims(o));
  }
  return { id, name, icon: "🛠️", desc: "Community map", size: data.size, floor: data.floor, sky: data.sky, prims: b.prims, hunterSpawn, spawns, textures: data.textures };
}
