/** Original low-poly props built from primitives. Shared by renderer, physics and map editor. */
export interface Prim {
  k: "box" | "cyl" | "sph" | "cone";
  /** x/z are centres, y is the bottom of the object. w/h/d are world extents. */
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  c: string;
  c2?: string;
  t?: string;
  solid: boolean;
  axis?: "x" | "z";
  text?: string;
  seed?: number;
  glow?: boolean;
}

type Opt = Partial<Pick<Prim, "c2" | "t" | "solid" | "axis" | "text" | "seed" | "glow">> & { main?: boolean };
type LP = Prim & { main?: boolean };

const mk = (k: Prim["k"], x: number, y: number, z: number, w: number, h: number, d: number, c: string, o: Opt = {}): LP => ({
  k,
  x,
  y,
  z,
  w,
  h,
  d,
  c,
  solid: true,
  ...o,
});
const B = (x: number, y: number, z: number, w: number, h: number, d: number, c: string, o?: Opt) => mk("box", x, y, z, w, h, d, c, o);
const C = (x: number, y: number, z: number, dia: number, h: number, c: string, o?: Opt) => mk("cyl", x, y, z, dia, h, dia, c, o);
const S = (x: number, y: number, z: number, dia: number, c: string, o?: Opt) => mk("sph", x, y, z, dia, dia, dia, c, o);
const N = (x: number, y: number, z: number, dia: number, h: number, c: string, o?: Opt) => mk("cone", x, y, z, dia, h, dia, c, o);
const deco = { solid: false };
const main = { main: true };

const legs = (w: number, d: number, h: number, c: string, t = 0.1) =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sz) => B((sx * (w - t)) / 2, 0, (sz * (d - t)) / 2, t, h, t, c, { t: "wood" })));

const BOOKS = ["#b8433a", "#2f6d8f", "#d9a23b", "#4e7d4a", "#7a4d8b", "#e8dcc0"];

export const PREFABS: Record<string, { name: string; icon: string; group: string; build: () => LP[] }> = {
  sofa: {
    name: "Sofa",
    icon: "🛋️",
    group: "Furniture",
    build: () => [
      B(0, 0, 0, 2.2, 0.45, 0.9, "#c4553f", { ...main, t: "carpet" }),
      B(0, 0.45, -0.32, 2.2, 0.55, 0.26, "#c4553f", { ...main, t: "carpet" }),
      B(-1, 0.45, 0.1, 0.22, 0.25, 0.7, "#a9432f", { t: "carpet" }),
      B(1, 0.45, 0.1, 0.22, 0.25, 0.7, "#a9432f", { t: "carpet" }),
      B(-0.45, 0.45, 0.08, 0.6, 0.15, 0.55, "#e2b04a", { ...deco, t: "dots", c2: "#f7e3a8" }),
    ],
  },
  armchair: {
    name: "Armchair",
    icon: "💺",
    group: "Furniture",
    build: () => [
      B(0, 0, 0, 1, 0.45, 0.9, "#4f7f6b", { ...main, t: "carpet" }),
      B(0, 0.45, -0.32, 1, 0.6, 0.26, "#4f7f6b", { ...main, t: "carpet" }),
      B(-0.42, 0.45, 0.1, 0.18, 0.22, 0.6, "#3f6a58"),
      B(0.42, 0.45, 0.1, 0.18, 0.22, 0.6, "#3f6a58"),
    ],
  },
  chair: {
    name: "Chair",
    icon: "🪑",
    group: "Furniture",
    build: () => [...legs(0.55, 0.55, 0.45, "#8a5a35", 0.07), B(0, 0.45, 0, 0.6, 0.08, 0.6, "#b07a48", { ...main, t: "wood" }), B(0, 0.53, -0.26, 0.6, 0.6, 0.08, "#b07a48", { ...main, t: "wood" })],
  },
  table: {
    name: "Table",
    icon: "🍽️",
    group: "Furniture",
    build: () => [...legs(1.8, 1.1, 0.75, "#7b4b2a"), B(0, 0.75, 0, 1.9, 0.1, 1.2, "#a86b3c", { ...main, t: "wood" }), C(0.3, 0.85, 0.1, 0.22, 0.25, "#5b8db8", deco), S(0.3, 1.1, 0.1, 0.22, "#e6677a", deco)],
  },
  coffeeTable: {
    name: "Coffee table",
    icon: "☕",
    group: "Furniture",
    build: () => [...legs(1.1, 0.7, 0.34, "#7b4b2a", 0.08), B(0, 0.34, 0, 1.2, 0.08, 0.75, "#c08a55", { ...main, t: "wood" }), B(-0.25, 0.42, 0, 0.35, 0.08, 0.25, "#2f6d8f", deco)],
  },
  desk: {
    name: "Desk",
    icon: "📝",
    group: "Furniture",
    build: () => [B(-0.65, 0, 0, 0.35, 0.75, 0.7, "#8d5b36", { t: "wood" }), B(0.75, 0, 0, 0.1, 0.75, 0.7, "#8d5b36", { t: "wood" }), B(0, 0.75, 0, 1.7, 0.08, 0.8, "#a46c40", { ...main, t: "wood" }), B(0, 0.83, -0.2, 0.6, 0.4, 0.06, "#33302e", deco), B(0.5, 0.83, 0.1, 0.25, 0.05, 0.32, "#f4f0e6", deco)],
  },
  bed: {
    name: "Bed",
    icon: "🛏️",
    group: "Furniture",
    build: () => [
      ...legs(1.6, 2.3, 0.3, "#6f4527", 0.12),
      B(0, 0.3, 0, 1.6, 0.25, 2.3, "#efe6d4", { t: "plain" }),
      B(0, 0.55, 0.25, 1.62, 0.1, 1.7, "#5576b5", { ...main, t: "stripes", c2: "#e9edf7" }),
      B(0, 0.55, -0.85, 1.2, 0.18, 0.4, "#fffaf0", deco),
      B(0, 0, -1.2, 1.7, 1.1, 0.12, "#7c4e2d", { t: "wood" }),
    ],
  },
  bookshelf: {
    name: "Bookshelf",
    icon: "📚",
    group: "Furniture",
    build: () => {
      const out: LP[] = [B(0, 0, -0.18, 1.6, 2.2, 0.08, "#6b4126", { ...main, t: "wood" }), B(-0.8, 0, 0, 0.08, 2.2, 0.45, "#7a4a2a", { t: "wood" }), B(0.8, 0, 0, 0.08, 2.2, 0.45, "#7a4a2a", { t: "wood" })];
      for (let s = 0; s < 4; s++) {
        out.push(B(0, s * 0.55, 0, 1.55, 0.07, 0.42, "#8a5631", { t: "wood" }));
        let x = -0.72;
        let i = s * 3;
        while (x < 0.6) {
          const w = 0.09 + ((i * 37) % 7) * 0.012;
          if ((i * 13) % 5 !== 0) out.push(B(x + w / 2, s * 0.55 + 0.07, 0.02, w, 0.3 + ((i * 7) % 4) * 0.035, 0.3, BOOKS[i % BOOKS.length], deco));
          x += w + 0.012;
          i++;
        }
      }
      out.push(B(0, 2.2, 0, 1.68, 0.08, 0.48, "#6b4126", { t: "wood" }));
      return out;
    },
  },
  wardrobe: {
    name: "Wardrobe",
    icon: "🚪",
    group: "Furniture",
    build: () => [B(0, 0, 0, 1.4, 2.1, 0.65, "#8f6a45", { ...main, t: "planks" }), B(-0.06, 0.9, 0.34, 0.05, 0.3, 0.05, "#e2c35a", deco), B(0.06, 0.9, 0.34, 0.05, 0.3, 0.05, "#e2c35a", deco), B(0, 2.1, 0, 1.5, 0.1, 0.72, "#6e4d2e", { t: "wood" })],
  },
  dresser: {
    name: "Dresser",
    icon: "🗄️",
    group: "Furniture",
    build: () => [B(0, 0, 0, 1.3, 0.9, 0.55, "#7fa7b5", { ...main, t: "paint" }), ...[0.2, 0.55].map((y) => B(0, y, 0.29, 0.5, 0.06, 0.05, "#f1d27a", deco)), C(-0.35, 0.9, 0, 0.25, 0.3, "#d9764f"), S(-0.35, 1.2, 0, 0.3, "#5f9a53", deco)],
  },
  lamp: {
    name: "Floor lamp",
    icon: "💡",
    group: "Decor",
    build: () => [C(0, 0, 0, 0.45, 0.08, "#4b4038"), C(0, 0.08, 0, 0.08, 1.4, "#4b4038"), N(0, 1.3, 0, 0.7, 0.5, "#f2d58a", { ...main, t: "paint", solid: false })],
  },
  tv: {
    name: "TV stand",
    icon: "📺",
    group: "Decor",
    build: () => [B(0, 0, 0, 1.6, 0.5, 0.45, "#6e4a31", { t: "wood" }), B(0, 0.5, 0, 1.3, 0.8, 0.1, "#2c2b2e"), B(0, 0.57, 0.06, 1.16, 0.66, 0.02, "#6fa8c9", { ...main, t: "art", seed: 8, solid: false })],
  },
  rug: {
    name: "Rug",
    icon: "🟥",
    group: "Decor",
    build: () => [B(0, 0, 0, 2.6, 0.03, 1.8, "#a8423b", { ...main, t: "diamond", c2: "#e7b75c", solid: false })],
  },
  painting: {
    name: "Painting",
    icon: "🖼️",
    group: "Decor",
    build: () => [B(0, 0.9, 0, 1.5, 1.1, 0.08, "#a5793c", { t: "wood", solid: false }), B(0, 0.98, 0.03, 1.34, 0.94, 0.05, "#f0e5cc", { ...main, t: "art", seed: 3, solid: false })],
  },
  mural: {
    name: "Wall mural",
    icon: "🎨",
    group: "Decor",
    build: () => [B(0, 0.05, 0, 3, 2.3, 0.04, "#e9d9b8", { ...main, t: "art", seed: 17, solid: false })],
  },
  plant: {
    name: "Potted plant",
    icon: "🪴",
    group: "Nature",
    build: () => [C(0, 0, 0, 0.55, 0.45, "#c46a45", { t: "plaster" }), S(0, 0.4, 0, 0.75, "#4f8a46", { ...main, t: "leaf", c2: "#76ad55" }), S(0.12, 0.85, 0.05, 0.5, "#5d9c4c", { t: "leaf", c2: "#86bd5f", solid: false })],
  },
  tree: {
    name: "Tree",
    icon: "🌳",
    group: "Nature",
    build: () => [C(0, 0, 0, 0.4, 1.4, "#80522f", { t: "wood" }), S(0, 1.15, 0, 1.6, "#4c8b45", { ...main, t: "leaf", c2: "#79ae4f", solid: false }), S(0.45, 1.8, 0.2, 1, "#5a9a4a", { t: "leaf", c2: "#8fc25e", solid: false })],
  },
  bush: {
    name: "Bush",
    icon: "🌿",
    group: "Nature",
    build: () => [S(-0.3, -0.2, 0, 0.95, "#4c8444", { ...main, t: "leaf", c2: "#6fa34c", solid: false }), S(0.3, -0.15, 0.1, 0.85, "#569248", { ...main, t: "leaf", c2: "#80b157", solid: false }), S(0, -0.05, -0.2, 0.9, "#467b3f", { t: "leaf", c2: "#6d9e4b", solid: false })],
  },
  flowerbed: {
    name: "Flower bed",
    icon: "🌷",
    group: "Nature",
    build: () => {
      const out: LP[] = [B(0, 0, 0, 1.8, 0.28, 0.8, "#8b5e3c", { t: "planks" })];
      const cols = ["#e85d75", "#f4c542", "#8e6ad8", "#f08a3c", "#ffffff"];
      for (let i = 0; i < 14; i++) {
        const x = -0.75 + (i % 7) * 0.25;
        const z = i < 7 ? -0.17 : 0.17;
        out.push(C(x, 0.28, z, 0.05, 0.25, "#4f8a46", deco), S(x, 0.48, z, 0.17, cols[(i * 3) % 5], deco));
      }
      return out;
    },
  },
  rock: {
    name: "Boulder",
    icon: "🪨",
    group: "Nature",
    build: () => [mk("sph", 0, -0.2, 0, 1.3, 1.05, 1.1, "#8d8a83", { ...main, t: "stone" })],
  },
  crate: {
    name: "Crate",
    icon: "📦",
    group: "Objects",
    build: () => [B(0, 0, 0, 0.9, 0.9, 0.9, "#b9874e", { ...main, t: "planks" })],
  },
  crates: {
    name: "Crate stack",
    icon: "🧱",
    group: "Objects",
    build: () => [B(-0.48, 0, 0, 0.9, 0.9, 0.9, "#b9874e", { ...main, t: "planks" }), B(0.48, 0, 0.08, 0.9, 0.9, 0.9, "#a7773f", { t: "planks" }), B(-0.1, 0.9, 0, 0.8, 0.8, 0.8, "#c69557", { ...main, t: "planks" })],
  },
  box: {
    name: "Cardboard box",
    icon: "📦",
    group: "Objects",
    build: () => [B(0, 0, 0, 0.7, 0.55, 0.6, "#c9a06b", { ...main, t: "plaster" }), B(0, 0.551, 0, 0.14, 0.01, 0.6, "#a67c4a", deco)],
  },
  barrel: {
    name: "Barrel",
    icon: "🛢️",
    group: "Objects",
    build: () => [C(0, 0, 0, 0.8, 1.05, "#9a6438", { ...main, t: "planks" }), C(0, 0.18, 0, 0.83, 0.08, "#4d4a48", { t: "metal", solid: false }), C(0, 0.8, 0, 0.83, 0.08, "#4d4a48", { t: "metal", solid: false })],
  },
  vase: {
    name: "Tall vase",
    icon: "🏺",
    group: "Decor",
    build: () => [C(0, 0, 0, 0.5, 0.15, "#e9e2d0"), S(0, 0.08, 0, 0.7, "#3d6fa8", { ...main, t: "dots", c2: "#f4f0e4" }), C(0, 0.7, 0, 0.25, 0.35, "#e9e2d0")],
  },
  statue: {
    name: "Blank statue",
    icon: "🗿",
    group: "Decor",
    build: () => [B(0, 0, 0, 0.8, 0.45, 0.8, "#b9b2a4", { t: "stone" }), C(0, 0.45, 0, 0.42, 0.55, "#f3efe6", { ...main }), S(0, 0.95, 0, 0.48, "#f3efe6", { ...main })],
  },
  fridge: {
    name: "Fridge",
    icon: "🧊",
    group: "Kitchen",
    build: () => [B(0, 0, 0, 0.95, 2, 0.8, "#dfe8e6", { ...main, t: "metal" }), B(0.32, 1.1, 0.43, 0.06, 0.55, 0.05, "#7b8588", deco), B(-0.2, 1.45, 0.41, 0.2, 0.2, 0.02, "#e8684f", deco)],
  },
  counter: {
    name: "Kitchen counter",
    icon: "🔪",
    group: "Kitchen",
    build: () => [B(0, 0, 0, 2, 0.85, 0.75, "#6f9ca8", { ...main, t: "paint" }), B(0, 0.85, 0, 2.05, 0.1, 0.8, "#e8e1d1", { t: "stone" }), C(-0.5, 0.95, 0, 0.35, 0.22, "#c4483b", deco), S(0.35, 0.95, 0.1, 0.18, "#e99a32", deco), S(0.55, 0.95, -0.05, 0.18, "#d64b3f", deco)],
  },
  stove: {
    name: "Stove",
    icon: "🍳",
    group: "Kitchen",
    build: () => [B(0, 0, 0, 1, 0.9, 0.75, "#e8e4da", { ...main, t: "metal" }), B(0, 0.2, 0.39, 0.7, 0.4, 0.03, "#3b3a3c", deco), ...[-0.22, 0.22].map((x) => C(x, 0.9, 0, 0.33, 0.04, "#2b2a2c", deco)), C(0.22, 0.94, 0, 0.4, 0.22, "#8a9296", deco)],
  },
  bathtub: {
    name: "Bathtub",
    icon: "🛁",
    group: "Bathroom",
    build: () => [B(0, 0.1, 0.42, 1.9, 0.55, 0.14, "#f4f6f5", main), B(0, 0.1, -0.42, 1.9, 0.55, 0.14, "#f4f6f5", main), B(-0.9, 0.1, 0, 0.14, 0.55, 0.72, "#f4f6f5", main), B(0.9, 0.1, 0, 0.14, 0.55, 0.72, "#f4f6f5", main), B(0, 0.05, 0, 1.7, 0.15, 0.72, "#e6eceb"), B(0, 0.2, 0, 1.66, 0.18, 0.7, "#8fd0dc", { t: "water", c2: "#c5ecf0", solid: false }), S(0.4, 0.33, 0.1, 0.22, "#ffd23f", deco)],
  },
  toilet: {
    name: "Toilet",
    icon: "🚽",
    group: "Bathroom",
    build: () => [C(0, 0, 0.1, 0.4, 0.3, "#f1f3f2"), C(0, 0.3, 0.12, 0.62, 0.2, "#fafbfa", main), B(0, 0.3, -0.27, 0.62, 0.7, 0.25, "#f1f3f2", main)],
  },
  sink: {
    name: "Sink & mirror",
    icon: "🚰",
    group: "Bathroom",
    build: () => [C(0, 0, 0, 0.25, 0.7, "#eef1f0"), B(0, 0.7, 0, 0.8, 0.18, 0.55, "#fafbfa", main), B(0, 1.15, -0.24, 0.8, 0.9, 0.05, "#b7d8df", { t: "metal", solid: false })],
  },
  stairs: {
    name: "Stairs",
    icon: "🪜",
    group: "Structure",
    build: () => [...Array(6)].map((_, i) => B(0, 0, 1.25 - i * 0.5, 1.6, 0.28 * (i + 1), 0.5, "#a5744a", { ...main, t: "planks" })),
  },
  pillar: {
    name: "Pillar",
    icon: "🏛️",
    group: "Structure",
    build: () => [B(0, 0, 0, 0.8, 0.2, 0.8, "#c9c1b0", { t: "stone" }), C(0, 0.2, 0, 0.55, 2.6, "#e7e0cf", { ...main, t: "plaster" }), B(0, 2.8, 0, 0.8, 0.2, 0.8, "#c9c1b0", { t: "stone" })],
  },
  fence: {
    name: "Fence",
    icon: "🚧",
    group: "Structure",
    build: () => [...[-0.9, -0.45, 0, 0.45, 0.9].map((x) => B(x, 0, 0, 0.14, 0.8, 0.08, "#f1ead8", { ...main, t: "planks" })), B(0, 0.25, 0, 2, 0.09, 0.05, "#d9d0bb"), B(0, 0.55, 0, 2, 0.09, 0.05, "#d9d0bb")],
  },
  hidenook: {
    name: "Hiding nook",
    icon: "🫣",
    group: "Structure",
    build: () => [B(0, 0, -0.55, 1.4, 1.6, 0.14, "#b85c43", { ...main, t: "brick", c2: "#e8d9c0" }), B(-0.63, 0, 0, 0.14, 1.6, 0.96, "#b85c43", { ...main, t: "brick", c2: "#e8d9c0" }), B(0.63, 0, 0, 0.14, 1.6, 0.96, "#b85c43", { ...main, t: "brick", c2: "#e8d9c0" })],
  },
  house: {
    name: "Little house",
    icon: "🏠",
    group: "Town",
    build: () => [
      B(0, 0, 0, 2.6, 1.8, 2.2, "#e9c58b", { ...main, t: "plaster" }),
      N(0, 1.8, 0, 3.5, 1.3, "#b8503d", { t: "roof", c2: "#8f3a2c", solid: false }),
      B(-0.6, 0, 1.11, 0.65, 1.15, 0.04, "#7a4a2c", { t: "planks", solid: false }),
      B(0.6, 0.65, 1.11, 0.7, 0.6, 0.04, "#8cc7d9", { t: "shoji", c2: "#ffffff", solid: false }),
      B(0.6, 0.5, 1.18, 0.85, 0.14, 0.18, "#6a8f46", { t: "leaf", c2: "#e86a7a", solid: false }),
    ],
  },
  stall: {
    name: "Market stall",
    icon: "🏪",
    group: "Town",
    build: () => [
      B(0, 0, 0.3, 2.2, 0.85, 0.6, "#a8713f", { t: "planks" }),
      B(-1.05, 0, -0.45, 0.1, 2.1, 0.1, "#6d4627"),
      B(1.05, 0, -0.45, 0.1, 2.1, 0.1, "#6d4627"),
      B(0, 2.05, 0, 2.4, 0.14, 1.5, "#d9483b", { ...main, t: "vstripes", c2: "#fbf0dc", solid: false }),
      ...["#e8473a", "#f29b30", "#f4d03f", "#76b852", "#8e5aa8"].flatMap((col, i) => [S(-0.8 + i * 0.4, 0.85, 0.3, 0.22, col, deco), S(-0.72 + i * 0.4, 0.85, 0.45, 0.18, col, deco)]),
    ],
  },
  bridge: {
    name: "Arched bridge",
    icon: "🌉",
    group: "Town",
    build: () => [
      ...[
        [-1.5, 0.15],
        [-0.9, 0.3],
        [0, 0.42],
        [0.9, 0.3],
        [1.5, 0.15],
      ].map(([z, h], i) => B(0, 0, z, 1.6, h, i === 2 ? 1.2 : 0.6, "#a9744a", { ...main, t: "planks" })),
      ...[-0.85, 0.85].map((x) => B(x, 0.55, 0, 0.1, 0.12, 3.4, "#c2493a", { t: "paint", solid: false })),
      ...[-0.85, 0.85].flatMap((x) => [-1.5, 0, 1.5].map((z) => B(x, 0.1, z, 0.1, 0.55, 0.1, "#c2493a", deco))),
    ],
  },
  windmill: {
    name: "Windmill",
    icon: "🌬️",
    group: "Town",
    build: () => [C(0, 0, 0, 1.8, 2.6, "#e8ddc5", { ...main, t: "brick", c2: "#cbbd9f" }), N(0, 2.6, 0, 2.2, 0.9, "#8b3f36", { t: "roof", c2: "#6e2f28", solid: false }), B(0, 2.3, 1, 0.2, 2.2, 0.05, "#f5f0e2", { solid: false }), B(0, 3.3, 1.02, 2.2, 0.2, 0.05, "#f5f0e2", { solid: false })],
  },
  well: {
    name: "Stone well",
    icon: "🪣",
    group: "Town",
    build: () => [C(0, 0, 0, 1.2, 0.75, "#9b968c", { ...main, t: "brick", c2: "#6f6a62" }), B(-0.55, 0.75, 0, 0.1, 1, 0.1, "#6d4627"), B(0.55, 0.75, 0, 0.1, 1, 0.1, "#6d4627"), N(0, 1.7, 0, 1.7, 0.6, "#a5493a", { t: "roof", c2: "#7d352a", solid: false })],
  },
  pipeH: {
    name: "Pipe run",
    icon: "➖",
    group: "Industrial",
    build: () => [mk("cyl", 0, 0.45, 0, 4, 0.55, 0.55, "#7e8c6d", { ...main, t: "metal", axis: "x" }), B(-1.3, 0, 0, 0.18, 0.5, 0.4, "#55524c", { t: "metal" }), B(1.3, 0, 0, 0.18, 0.5, 0.4, "#55524c", { t: "metal" })],
  },
  pipeV: {
    name: "Upright pipe",
    icon: "🚿",
    group: "Industrial",
    build: () => [C(0, 0, 0, 0.6, 3, "#a8653a", { ...main, t: "metal" }), C(0, 0.5, 0, 0.75, 0.14, "#6c4a35", { t: "metal" }), C(0, 2.1, 0, 0.75, 0.14, "#6c4a35", { t: "metal" })],
  },
  valve: {
    name: "Valve",
    icon: "⭕",
    group: "Industrial",
    build: () => [C(0, 0, 0, 0.3, 0.9, "#5f6b70", { t: "metal" }), C(0, 0.9, 0, 0.7, 0.1, "#c4372c", { ...main, t: "metal" }), C(0, 1, 0, 0.18, 0.12, "#8f2a22", deco)],
  },
  machine: {
    name: "Pump machine",
    icon: "⚙️",
    group: "Industrial",
    build: () => [B(0, 0, 0, 1.6, 1.2, 0.9, "#5d7a78", { ...main, t: "metal" }), C(-0.4, 1.2, 0, 0.5, 0.6, "#c58a35", { t: "metal" }), B(0.35, 0.65, 0.47, 0.6, 0.35, 0.03, "#2e3836", deco), S(0.2, 0.75, 0.48, 0.1, "#e5533d", { ...deco, glow: true }), S(0.45, 0.75, 0.48, 0.1, "#72d36b", { ...deco, glow: true })],
  },
  platform: {
    name: "Service platform",
    icon: "🔲",
    group: "Industrial",
    build: () => [B(0, 0.55, 0, 2.6, 0.15, 1.8, "#8a7a55", { ...main, t: "metal" }), ...legs(2.6, 1.8, 0.55, "#4e4a40", 0.12), B(1.55, 0, 0, 0.5, 0.35, 1, "#6e6446", { t: "metal" })],
  },
  locker: {
    name: "Lockers",
    icon: "🔐",
    group: "Industrial",
    build: () => [-0.6, 0, 0.6].flatMap((x, i) => [B(x, 0, 0, 0.58, 1.9, 0.55, ["#4d7e8c", "#8a8f5a", "#4d7e8c"][i], { ...main, t: "metal" }), B(x, 1.45, 0.29, 0.3, 0.2, 0.02, "#2f4a52", deco)]),
  },
  shelf: {
    name: "Storage shelf",
    icon: "🧺",
    group: "Industrial",
    build: () => [
      ...legs(2, 0.7, 2, "#5a5650", 0.08),
      ...[0.35, 1.1, 1.9].map((y) => B(0, y, 0, 2, 0.07, 0.72, "#9b8a68", { ...main, t: "planks" })),
      C(-0.6, 0.42, 0, 0.45, 0.45, "#3f7fa3", deco),
      B(0.4, 0.42, 0, 0.6, 0.4, 0.5, "#c59b63", { t: "plaster", solid: false }),
      C(0.6, 1.17, 0, 0.35, 0.5, "#b84e3d", deco),
      B(-0.35, 1.17, 0, 0.55, 0.35, 0.45, "#7d9c58", deco),
    ],
  },
  reception: {
    name: "Reception desk",
    icon: "🛎️",
    group: "Hotel",
    build: () => [B(0, 0, 0, 3, 1.05, 0.8, "#2f5d73", { ...main, t: "diamond", c2: "#d8b25a" }), B(0, 1.05, 0, 3.15, 0.1, 0.95, "#e7d9bd", { t: "stone" }), C(0.8, 1.15, 0, 0.25, 0.1, "#e0b23c", deco), B(-0.7, 1.15, 0, 0.45, 0.3, 0.05, "#33302e", deco)],
  },
  luggage: {
    name: "Luggage cart",
    icon: "🧳",
    group: "Hotel",
    build: () => [B(0, 0.15, 0, 1.3, 0.1, 0.7, "#8f2f36", { t: "carpet" }), B(-0.62, 0.15, 0, 0.06, 1.5, 0.06, "#d8b25a"), B(0.62, 0.15, 0, 0.06, 1.5, 0.06, "#d8b25a"), B(0, 1.65, 0, 1.3, 0.06, 0.06, "#d8b25a", deco), B(-0.2, 0.25, 0, 0.6, 0.45, 0.45, "#a4633a", { ...main, t: "planks" }), B(0.3, 0.25, 0, 0.35, 0.6, 0.4, "#3c6e91", main), B(-0.15, 0.7, 0, 0.45, 0.3, 0.35, "#d79a3b", main)],
  },
  penguin: {
    name: "Penguin statue",
    icon: "🐧",
    group: "Hotel",
    build: () => [mk("sph", 0, 0, 0, 0.75, 1.1, 0.7, "#27303f", main), mk("sph", 0, 0.08, 0.13, 0.55, 0.8, 0.5, "#f7f5ee", deco), S(0, 0.92, 0, 0.55, "#27303f"), S(-0.12, 1.2, 0.22, 0.09, "#ffffff", deco), S(0.12, 1.2, 0.22, 0.09, "#ffffff", deco), B(0, 1.08, 0.32, 0.2, 0.09, 0.2, "#f29b30", deco)],
  },
  lounger: {
    name: "Pool lounger",
    icon: "🏖️",
    group: "Hotel",
    build: () => [...legs(0.7, 1.7, 0.3, "#f1ead8", 0.08), B(0, 0.3, 0.15, 0.75, 0.1, 1.5, "#2f9ea8", { ...main, t: "stripes", c2: "#f7f2e3" }), B(0, 0.3, -0.75, 0.75, 0.55, 0.14, "#2f9ea8", { ...main, t: "stripes", c2: "#f7f2e3" })],
  },
  parasol: {
    name: "Parasol",
    icon: "⛱️",
    group: "Hotel",
    build: () => [C(0, 0, 0, 0.09, 2, "#e9e2d0"), N(0, 1.85, 0, 2.2, 0.55, "#ef7b45", { ...main, t: "vstripes", c2: "#fff3dc", solid: false })],
  },
  candyCane: {
    name: "Candy cane",
    icon: "🍬",
    group: "Sweets",
    build: () => [C(0, 0, 0, 0.35, 2.4, "#e03c4a", { ...main, t: "candy", c2: "#fff7f2" }), mk("cyl", 0.3, 2.3, 0, 0.9, 0.34, 0.34, "#e03c4a", { t: "candy", c2: "#fff7f2", axis: "x", solid: false })],
  },
  lollipop: {
    name: "Lollipop",
    icon: "🍭",
    group: "Sweets",
    build: () => [C(0, 0, 0, 0.14, 1.6, "#f7f1e8"), mk("sph", 0, 1.3, 0, 1.3, 1.3, 0.4, "#f06aa8", { ...main, t: "candy", c2: "#ffe36e", solid: false })],
  },
  gumdrop: {
    name: "Gumdrop",
    icon: "🟢",
    group: "Sweets",
    build: () => [mk("sph", 0, -0.45, 0, 1.2, 1.3, 1.2, "#59c27a", { ...main, t: "speckle", c2: "#ffffff" })],
  },
  cupcake: {
    name: "Giant cupcake",
    icon: "🧁",
    group: "Sweets",
    build: () => [C(0, 0, 0, 1.1, 0.75, "#8d5a3b", { t: "vstripes", c2: "#b97e54" }), mk("sph", 0, 0.45, 0, 1.4, 0.9, 1.4, "#f7a8c4", { ...main, t: "speckle", c2: "#5ec6e8", solid: false }), S(0, 1.25, 0, 0.3, "#d9303f", deco)],
  },
  chocoBlock: {
    name: "Chocolate block",
    icon: "🍫",
    group: "Sweets",
    build: () => [B(0, 0, 0, 1.6, 0.7, 1, "#6b3e26", { ...main, t: "chocolate", c2: "#4a2a19" })],
  },
  iceCream: {
    name: "Ice cream",
    icon: "🍦",
    group: "Sweets",
    build: () => [C(0, 0, 0, 0.5, 1, "#d9a35b", { t: "checker", c2: "#c08940" }), S(0, 0.8, 0, 1.1, "#a8e0c8", { ...main, t: "speckle", c2: "#5b3a29", solid: false }), S(0, 1.6, 0, 0.8, "#f8a9b8", { ...main, solid: false })],
  },
  cake: {
    name: "Layer cake",
    icon: "🎂",
    group: "Sweets",
    build: () => [C(0, 0, 0, 2.6, 0.8, "#f4d7a5", { ...main, t: "stripes", c2: "#c8627f" }), C(0, 0.8, 0, 1.8, 0.7, "#f7b3c8", { ...main, t: "dots", c2: "#ffffff" }), C(0, 1.5, 0, 1, 0.6, "#bfe6d8", main), C(0, 2.1, 0, 0.1, 0.4, "#ffe36e", deco)],
  },
  lantern: {
    name: "Paper lantern",
    icon: "🏮",
    group: "Street",
    build: () => [C(0, 0, 0, 0.1, 2.2, "#4a3426"), mk("sph", 0.35, 1.55, 0, 0.55, 0.7, 0.55, "#d9362f", { ...main, t: "stripes", c2: "#f06a48", solid: false, glow: true }), B(0.18, 2.2, 0, 0.45, 0.07, 0.07, "#4a3426", deco)],
  },
  vending: {
    name: "Vending machine",
    icon: "🥤",
    group: "Street",
    build: () => [B(0, 0, 0, 1, 1.9, 0.7, "#c9342f", { ...main, t: "paint" }), B(-0.1, 0.8, 0.36, 0.65, 0.9, 0.02, "#dff1f4", deco), ...[0, 1, 2].flatMap((r) => ["#3f8fd2", "#f2a93b", "#57a860"].map((col, i) => C(-0.3 + i * 0.2, 0.85 + r * 0.28, 0.38, 0.11, 0.2, col, deco))), B(0, 0.25, 0.36, 0.6, 0.2, 0.02, "#2d2a2a", deco)],
  },
  torii: {
    name: "Torii gate",
    icon: "⛩️",
    group: "Street",
    build: () => [C(-1.4, 0, 0, 0.35, 2.8, "#cf3f2e", { ...main, t: "paint" }), C(1.4, 0, 0, 0.35, 2.8, "#cf3f2e", { ...main, t: "paint" }), B(0, 2.8, 0, 3.8, 0.25, 0.4, "#3a2c28", deco), B(0, 2.35, 0, 3.2, 0.2, 0.25, "#cf3f2e", deco)],
  },
  noren: {
    name: "Noren curtain",
    icon: "🎏",
    group: "Street",
    build: () => [-0.66, -0.22, 0.22, 0.66].map((x) => B(x, 1.2, 0, 0.4, 0.9, 0.05, "#2e4f7a", { ...main, t: "dots", c2: "#f4efe2", solid: false })),
  },
  bicycle: {
    name: "Bicycle",
    icon: "🚲",
    group: "Street",
    build: () => [mk("cyl", -0.45, 0, 0, 0.65, 0.65, 0.08, "#33302e", { t: "metal", axis: "z" }), mk("cyl", 0.45, 0, 0, 0.65, 0.65, 0.08, "#33302e", { t: "metal", axis: "z" }), B(0, 0.45, 0, 0.9, 0.07, 0.07, "#3d8fb0", { ...main, solid: false }), B(-0.15, 0.45, 0, 0.07, 0.35, 0.07, "#3d8fb0", deco), B(0.45, 0.45, 0, 0.07, 0.45, 0.07, "#3d8fb0", deco)],
  },
  bench: {
    name: "Bench",
    icon: "🪵",
    group: "Street",
    build: () => [B(-0.75, 0, 0, 0.12, 0.45, 0.5, "#4a4744"), B(0.75, 0, 0, 0.12, 0.45, 0.5, "#4a4744"), B(0, 0.45, 0, 1.8, 0.08, 0.55, "#b97b47", { ...main, t: "planks" }), B(0, 0.6, -0.25, 1.8, 0.4, 0.07, "#b97b47", { ...main, t: "planks" })],
  },
  bigfish: {
    name: "Giant fish sign",
    icon: "🐡",
    group: "Street",
    build: () => [mk("sph", 0, 2, 0, 1.8, 1.1, 0.9, "#f08a3c", { ...main, t: "dots", c2: "#fff0d8", solid: false }), B(-1.05, 2.2, 0, 0.5, 0.75, 0.1, "#d9602c", deco), S(0.6, 2.6, 0.38, 0.22, "#ffffff", deco), S(0.63, 2.65, 0.48, 0.1, "#1d1b1b", deco)],
  },
};

/** Instantiate a prefab at a position with quarter-turn rotation, uniform scale and optional colour. */
export function placePrefab(id: string, x: number, z: number, r = 0, s = 1, color?: string, y = 0, tex?: string): Prim[] {
  const def = PREFABS[id];
  if (!def) return [];
  const q = ((r % 4) + 4) % 4;
  return def.build().map((p) => {
    let px = p.x * s;
    let pz = p.z * s;
    for (let i = 0; i < q; i++) [px, pz] = [pz, -px];
    const odd = q % 2 === 1;
    const { main: isMain, ...rest } = p;
    return {
      ...rest,
      x: x + px,
      y: y + p.y * s,
      z: z + pz,
      w: (odd ? p.d : p.w) * s,
      h: p.h * s,
      d: (odd ? p.w : p.d) * s,
      axis: p.axis && odd ? (p.axis === "x" ? "z" : "x") : p.axis,
      c: isMain && color ? color : p.c,
      t: isMain && tex ? tex : p.t,
    };
  });
}
