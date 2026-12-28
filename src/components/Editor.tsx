"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { api } from "@/client/api";
import { sound } from "@/client/audio";
import { texture } from "@/client/engine/textures";
import { buildWorld } from "@/client/engine/world";
import { TEXTURES, customToMapDef, objectPrims, sanitizeCustomMap } from "@/shared/maps";
import { PREFABS } from "@/shared/prefabs";
import type { CustomMapData, CustomObject, CustomTexture } from "@/shared/types";
import { useApp } from "./context";
import { Modal, Screen, Tabs } from "./ui";

const PAL = ["#f6f3ec", "#2b2620", "#b4614a", "#e6d5bd", "#b98a5a", "#7fa9a2", "#d9c7a0", "#6f9e4c", "#c4553f", "#3d6fa8", "#d8c465", "#6b3e26", "#f7a8c4", "#8d8a83", "#ffc53d", "#8b6fd6"];
const PRIM_TOOLS: [string, string, Partial<CustomObject>][] = [
  ["wall", "🧱 Wall", { w: 4, h: 3, d: 0.3, t: "brick", c: "#b4614a" }],
  ["floor", "🟫 Floor", { w: 5, h: 0.02, d: 5, t: "planks", c: "#b98a5a" }],
  ["block", "⬛ Block", { w: 1, h: 1, d: 1, t: "paint", c: "#7fa9a2" }],
  ["cylinder", "🛢️ Cylinder", { w: 1, h: 1.5, t: "stripes", c: "#c4553f" }],
  ["ball", "⚽ Ball", { w: 1, t: "dots", c: "#3d6fa8" }],
  ["cone", "🔺 Cone", { w: 1.4, h: 1.2, t: "roof", c: "#b8503d" }],
  ["spawn", "🦎 Hider spawn", {}],
  ["hunter", "🔍 Hunter spawn", {}],
  ["spot", "🫣 Hiding spot", {}],
];
const MARKERS: Record<string, string> = { spawn: "#1e9e6a", hunter: "#e8432e", spot: "#ffc53d" };

const blank = (): CustomMapData => ({ size: [28, 24], floor: { c: "#b98a5a", t: "planks" }, sky: "#bfe0ee", objects: [{ p: "hunter", x: 0, y: 0, z: 0, r: 0, s: 1 }], textures: [] });

interface MapRow {
  id: number;
  name: string;
  owner: string;
  ownerId: number;
  published: boolean;
  hidden: boolean;
  plays: number;
  rating: number;
  ratings: number;
  mine: number;
  favourite: boolean;
  reports: number;
}

let pendingEdit: number | null = null;

function TexturePainter({ tex, onSave, onClose }: { tex: CustomTexture; onSave: (t: CustomTexture) => void; onClose: () => void }) {
  const [t, setT] = useState(tex);
  const [color, setColor] = useState(1);
  const down = useRef(false);
  const paint = (i: number) => setT((v) => ({ ...v, px: v.px.slice(0, i) + color.toString(16) + v.px.slice(i + 1) }));
  return (
    <Modal title="Custom texture painter" onClose={onClose}>
      <div className="mx-auto grid w-64 touch-none grid-cols-16 border-2 border-[var(--ink)]" style={{ gridTemplateColumns: "repeat(16, 1fr)" }} onPointerUp={() => (down.current = false)} onPointerLeave={() => (down.current = false)}>
        {[...t.px].map((p, i) => (
          <div
            key={i}
            className="aspect-square cursor-crosshair"
            style={{ background: t.pal[parseInt(p, 16)] }}
            onPointerDown={(e) => {
              down.current = true;
              (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
              paint(i);
            }}
            onPointerEnter={() => down.current && paint(i)}
          />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-8 gap-1">
        {t.pal.map((c, i) => (
          <button key={i} className={`h-7 cursor-pointer rounded border-2 ${color === i ? "border-[var(--coral)] ring-2 ring-[var(--coral)]" : "border-[var(--ink)]"}`} style={{ background: c }} onClick={() => setColor(i)} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-sm">
        <label>
          Edit swatch <input type="color" value={t.pal[color]} onChange={(e) => setT((v) => ({ ...v, pal: v.pal.map((c, i) => (i === color ? e.target.value : c)) }))} />
        </label>
        <button className="btn btn-sm" onClick={() => setT((v) => ({ ...v, px: color.toString(16).repeat(256) }))}>
          Fill
        </button>
        <button
          className="btn btn-sm btn-teal"
          onClick={() => {
            onSave(t);
            onClose();
          }}
        >
          Save
        </button>
      </div>
    </Modal>
  );
}

export function MapEditor() {
  const { go, toast, createRoom, me } = useApp();
  const [name, setName] = useState("My hideout");
  const [mapId, setMapId] = useState<number | null>(null);
  const [published, setPublished] = useState(false);
  const [data, setData] = useState<CustomMapData>(blank);
  const [history, setHistory] = useState<CustomMapData[]>([]);
  const [tool, setTool] = useState<string>("select");
  const [selected, setSelected] = useState<number | null>(null);
  const [panel, setPanel] = useState<"add" | "edit" | "map" | "files">("add");
  const [mine, setMine] = useState<MapRow[]>([]);
  const [painting, setPainting] = useState<number | null>(null);
  const [corner, setCorner] = useState<{ x: number; z: number } | null>(null);
  const host = useRef<HTMLDivElement>(null);
  const three = useRef<{ scene: THREE.Scene; world: ReturnType<typeof buildWorld> | null; overlay: THREE.Group } | null>(null);
  const cam = useRef({ x: 0, z: 0, yaw: 0, pitch: 1.05, dist: 30 });
  const live = useRef({ data, tool, selected, corner });
  useEffect(() => {
    live.current = { data, tool, selected, corner };
  });

  const commit = useCallback((next: CustomMapData) => {
    setHistory((h) => [...h.slice(-40), live.current.data]);
    setData(next);
  }, []);

  const addObjects = useCallback(
    (objs: CustomObject[]) => {
      const d = live.current.data;
      if (d.objects.length + objs.length > 600) return toast("Object limit reached (600)", "bad");
      let base = d.objects;
      if (objs[0]?.p === "hunter") base = base.filter((o) => o.p !== "hunter");
      commit({ ...d, objects: [...base, ...objs] });
      sound.play("pop");
    },
    [commit, toast],
  );

  const place = useCallback(
    (x: number, z: number) => {
      const { tool: t, data: d, corner: c } = live.current;
      const snap = (v: number) => Math.round(v * 2) / 2;
      const px = Math.max(-d.size[0] / 2, Math.min(d.size[0] / 2, snap(x)));
      const pz = Math.max(-d.size[1] / 2, Math.min(d.size[1] / 2, snap(z)));
      if (t === "room" || t === "corridor") {
        if (!c) return setCorner({ x: px, z: pz });
        setCorner(null);
        const x0 = Math.min(c.x, px);
        const x1 = Math.max(c.x, px);
        const z0 = Math.min(c.z, pz);
        const z1 = Math.max(c.z, pz);
        const w = x1 - x0;
        const dp = z1 - z0;
        if (w < 2 || dp < 2) return toast("Make it at least 2×2", "info");
        const wall = (cx: number, cz: number, ww: number, dd: number): CustomObject => ({ p: "wall", x: cx, y: 0, z: cz, r: 0, s: 1, w: ww, h: 3, d: dd, c: "#d9c7a0", t: "wallpaper" });
        const floor: CustomObject = { p: "floor", x: x0 + w / 2, y: 0, z: z0 + dp / 2, r: 0, s: 1, w, h: 0.02, d: dp, c: "#8e4a44", t: "carpet" };
        if (t === "corridor") {
          const along = w >= dp;
          return addObjects([floor, ...(along ? [wall((x0 + x1) / 2, z0, w, 0.3), wall((x0 + x1) / 2, z1, w, 0.3)] : [wall(x0, (z0 + z1) / 2, 0.3, dp), wall(x1, (z0 + z1) / 2, 0.3, dp)])]);
        }
        const door = 2.4;
        const side = (w - door) / 2;
        const walls = [wall((x0 + x1) / 2, z0, w, 0.3), wall(x0, (z0 + z1) / 2, 0.3, dp), wall(x1, (z0 + z1) / 2, 0.3, dp)];
        if (side > 0.2) walls.push(wall(x0 + side / 2, z1, side, 0.3), wall(x1 - side / 2, z1, side, 0.3));
        return addObjects([floor, ...walls]);
      }
      const prim = PRIM_TOOLS.find((p) => p[0] === t);
      addObjects([{ p: t, x: px, y: 0, z: pz, r: 0, s: 1, ...prim?.[2] }]);
    },
    [addObjects, toast],
  );

  // Three.js viewport
  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    el.appendChild(renderer.domElement);
    renderer.domElement.style.touchAction = "none";
    const scene = new THREE.Scene();
    const overlay = new THREE.Group();
    scene.add(overlay);
    three.current = { scene, world: null, overlay };
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
    const ray = new THREE.Raycaster();
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const w = el.clientWidth;
      const h = el.clientHeight;
      const size = renderer.getSize(new THREE.Vector2());
      if (size.x !== w || size.y !== h) {
        renderer.setSize(w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const c = cam.current;
      camera.position.set(c.x + Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist, Math.sin(c.pitch) * c.dist, c.z + Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist);
      camera.lookAt(c.x, 0, c.z);
      renderer.render(scene, camera);
    };
    loop();
    const castAt = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      return ray.ray;
    };
    const ground = (e: PointerEvent) => castAt(e).intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    const pickObject = (e: PointerEvent) => {
      const rr = castAt(e);
      let best = -1;
      let dist = Infinity;
      live.current.data.objects.forEach((o, i) => {
        const prims = MARKERS[o.p] ? [{ x: o.x, y: 0, z: o.z, w: 1, h: 1, d: 1 }] : objectPrims(o);
        for (const p of prims) {
          const box = new THREE.Box3(new THREE.Vector3(p.x - p.w / 2, p.y, p.z - p.d / 2), new THREE.Vector3(p.x + p.w / 2, p.y + p.h, p.z + p.d / 2));
          const hit = rr.intersectBox(box, new THREE.Vector3());
          if (hit) {
            const d = hit.distanceTo(rr.origin) + (o.p === "floor" ? 1.5 : 0);
            if (d < dist) {
              dist = d;
              best = i;
            }
          }
        }
      });
      return best >= 0 ? best : null;
    };
    let drag: { x: number; y: number; moved: number; button: number; obj: number | null; start: CustomMapData | null; offset: THREE.Vector3 } | null = null;
    const down = (e: PointerEvent) => {
      renderer.domElement.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, moved: 0, button: e.button, obj: null, start: null, offset: new THREE.Vector3() };
      if (live.current.tool === "select" && e.button === 0) {
        const i = pickObject(e);
        setSelected(i);
        if (i !== null) setPanel("edit");
        // Only drag objects that were already selected, so panning stays easy.
        if (i !== null && i === live.current.selected) {
          const g = ground(e);
          const o = live.current.data.objects[i];
          if (g) {
            drag.obj = i;
            drag.start = live.current.data;
            drag.offset.set(o.x - g.x, 0, o.z - g.z);
          }
        }
      }
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      const c = cam.current;
      if (drag.obj !== null) {
        const g = ground(e);
        if (g) {
          const i = drag.obj;
          const x = Math.round((g.x + drag.offset.x) * 4) / 4;
          const z = Math.round((g.z + drag.offset.z) * 4) / 4;
          setData((d) => ({ ...d, objects: d.objects.map((o, k) => (k === i ? { ...o, x, z } : o)) }));
        }
      } else if (drag.button === 2) {
        c.yaw -= dx * 0.008;
        c.pitch = Math.max(0.2, Math.min(1.55, c.pitch + dy * 0.008));
      } else if (drag.moved > 6) {
        const k = c.dist * 0.0017;
        c.x -= (Math.cos(c.yaw) * dx + Math.sin(c.yaw) * dy) * k;
        c.z -= (-Math.sin(c.yaw) * dx + Math.cos(c.yaw) * dy) * k;
      }
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      if (drag.moved <= 6 && drag.button === 0 && live.current.tool !== "select") {
        const g = ground(e);
        if (g) place(g.x, g.z);
      }
      if (drag.obj !== null && drag.start && drag.moved > 6) {
        const before = drag.start;
        setHistory((h) => [...h.slice(-40), before]);
      }
      drag = null;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      cam.current.dist = Math.max(6, Math.min(90, cam.current.dist * (e.deltaY > 0 ? 1.1 : 0.9)));
    };
    const menu = (e: Event) => e.preventDefault();
    const c = renderer.domElement;
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("wheel", wheel, { passive: false });
    c.addEventListener("contextmenu", menu);
    return () => {
      cancelAnimationFrame(raf);
      three.current?.world?.dispose();
      three.current = null;
      renderer.dispose();
      renderer.forceContextLoss();
      c.remove();
    };
  }, [place]);

  // Rebuild the preview whenever the map changes.
  useEffect(() => {
    const t = setTimeout(() => {
      const s = three.current;
      if (!s) return;
      if (s.world) {
        s.scene.remove(s.world.group);
        s.world.dispose();
      }
      const def = customToMapDef("custom:0", name, data);
      s.world = buildWorld(def, 128, false);
      s.scene.add(s.world.group);
      s.scene.background = new THREE.Color(data.sky);
    }, 60);
    return () => clearTimeout(t);
  }, [data, name]);

  // Markers and selection highlight.
  useEffect(() => {
    const overlay = three.current?.overlay;
    if (!overlay) return;
    overlay.clear();
    data.objects.forEach((o, i) => {
      if (MARKERS[o.p]) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 12), new THREE.MeshBasicMaterial({ color: MARKERS[o.p] }));
        m.rotation.x = Math.PI;
        m.position.set(o.x, 0.6, o.z);
        overlay.add(m);
      }
      if (i === selected) {
        const box = new THREE.Box3();
        const prims = MARKERS[o.p] ? [{ x: o.x, y: 0, z: o.z, w: 1, h: 1.2, d: 1 }] : objectPrims(o);
        for (const p of prims) box.union(new THREE.Box3(new THREE.Vector3(p.x - p.w / 2, p.y, p.z - p.d / 2), new THREE.Vector3(p.x + p.w / 2, p.y + p.h, p.z + p.d / 2)));
        overlay.add(new THREE.Box3Helper(box.expandByScalar(0.06), new THREE.Color("#ff2d55")));
      }
    });
    if (corner) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.3), new THREE.MeshBasicMaterial({ color: "#ff2d55" }));
      m.position.set(corner.x, 0.2, corner.z);
      overlay.add(m);
    }
  }, [data, selected, corner]);

  const loadMine = useCallback(() => {
    api<{ maps: MapRow[] }>("/api/maps?view=mine")
      .then((r) => setMine(r.maps))
      .catch(() => null);
  }, []);

  const load = useCallback(
    async (id: number) => {
      try {
        const r = await api<{ map: { id: number; name: string; ownerId: number; published: boolean; data: CustomMapData } }>(`/api/maps?id=${id}`);
        const own = r.map.ownerId === me.id;
        setMapId(own ? r.map.id : null);
        setName(own ? r.map.name : `${r.map.name} remix`.slice(0, 40));
        setPublished(own && r.map.published);
        setData(r.map.data);
        setHistory([]);
        setSelected(null);
      } catch (e) {
        toast((e as Error).message, "bad");
      }
    },
    [me.id, toast],
  );

  useEffect(() => {
    loadMine();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the fetch resolves
    if (pendingEdit) void load(pendingEdit);
    pendingEdit = null;
  }, [loadMine, load]);

  const save = async () => {
    try {
      const r = await api<{ id: number }>("/api/maps", { action: "save", id: mapId ?? undefined, name, data: sanitizeCustomMap(data) });
      setMapId(r.id);
      loadMine();
      toast("Map saved", "good");
      return r.id;
    } catch (e) {
      toast((e as Error).message, "bad");
      return null;
    }
  };
  const publish = async () => {
    const id = await save();
    if (!id) return;
    await api("/api/maps", { action: "publish", id, published: !published });
    setPublished(!published);
    loadMine();
    toast(!published ? "Published to the community!" : "Unpublished", "good");
  };
  const playIt = async (practice: boolean) => {
    const id = await save();
    if (id) createRoom("private", { mapId: `custom:${id}`, mapVoting: false }, practice);
  };

  const obj = selected !== null ? data.objects[selected] : null;
  const update = (patch: Partial<CustomObject>) => {
    if (selected === null) return;
    commit({ ...data, objects: data.objects.map((o, i) => (i === selected ? { ...o, ...patch } : o)) });
  };
  const num = (label: string, key: "w" | "h" | "d" | "s" | "y", min: number, max: number, step: number, dflt: number) => (
    <label className="flex items-center gap-2 text-xs">
      <span className="w-12 font-semibold">{label}</span>
      <input type="range" className="flex-1" min={min} max={max} step={step} value={obj?.[key] ?? dflt} onChange={(e) => update({ [key]: Number(e.target.value) })} />
      <span className="w-8 text-right">{obj?.[key] ?? dflt}</span>
    </label>
  );
  const texOptions = TEXTURES.filter((t) => !t.startsWith("custom") || Number(t.slice(6)) < data.textures.length);
  const groups = [...new Set(Object.values(PREFABS).map((p) => p.group))];
  const isPrim = obj && !PREFABS[obj.p] && !MARKERS[obj.p];

  return (
    <Screen
      title="Map Creator"
      onBack={() => go("home")}
      wide
      actions={
        <div className="flex flex-wrap justify-end gap-1">
          <button className="btn btn-sm" disabled={!history.length} onClick={() => {
            setData(history[history.length - 1]);
            setHistory((h) => h.slice(0, -1));
            setSelected(null);
          }}>
            ↩ Undo
          </button>
          <button className="btn btn-sm btn-teal" onClick={save}>
            💾 Save
          </button>
          <button className="btn btn-sm btn-sun" onClick={() => playIt(true)}>
            👁 Preview
          </button>
          <button className="btn btn-sm btn-coral" onClick={() => playIt(false)}>
            ▶ Play with friends
          </button>
          <button className="btn btn-sm btn-grape" onClick={publish}>
            {published ? "Unpublish" : "🌍 Publish"}
          </button>
        </div>
      }
    >
      <div className="flex h-full min-h-[34rem] flex-col gap-3 md:min-h-0 md:flex-row">
        <div className="relative min-h-64 flex-1 overflow-hidden rounded-2xl border-[2.5px] border-[var(--ink)]">
          <div ref={host} className="absolute inset-0" />
          <div className="hud pointer-events-none absolute left-2 top-2 px-2 py-1 text-xs">
            {tool === "select" ? "Tap to select · drag a selected object to move" : tool === "room" || tool === "corridor" ? (corner ? "Tap the opposite corner" : "Tap the first corner") : "Tap the floor to place"} · right-drag rotates
          </div>
          <div className="absolute bottom-2 right-2 flex gap-1">
            <button className="btn btn-sm" onClick={() => (cam.current.yaw += Math.PI / 4)}>⟲</button>
            <button className="btn btn-sm" onClick={() => (cam.current.dist = Math.max(6, cam.current.dist * 0.8))}>＋</button>
            <button className="btn btn-sm" onClick={() => (cam.current.dist = Math.min(90, cam.current.dist * 1.25))}>－</button>
          </div>
        </div>
        <div className="scroll w-full shrink-0 md:w-72">
          <Tabs
            value={panel}
            onChange={setPanel}
            options={[
              ["add", "Add"],
              ["edit", "Edit"],
              ["map", "Map"],
              ["files", "My maps"],
            ]}
          />
          {panel === "add" && (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {[["select", "👆 Select"], ["room", "🚪 Room"], ["corridor", "🛤️ Corridor"], ...PRIM_TOOLS.map((p) => [p[0], p[1]])].map(([id, label]) => (
                  <button key={id} className={`btn btn-sm ${tool === id ? "btn-on" : ""}`} onClick={() => {
                    setTool(id);
                    setCorner(null);
                  }}>
                    {label}
                  </button>
                ))}
              </div>
              {groups.map((g) => (
                <div key={g}>
                  <div className="text-xs font-bold uppercase opacity-60">{g}</div>
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(PREFABS).filter(([, p]) => p.group === g).map(([id, p]) => (
                      <button key={id} title={p.name} className={`btn btn-sm ${tool === id ? "btn-on" : ""}`} onClick={() => setTool(id)}>
                        {p.icon} {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {panel === "edit" &&
            (obj ? (
              <div className="space-y-2">
                <b>{PREFABS[obj.p]?.name ?? PRIM_TOOLS.find((p) => p[0] === obj.p)?.[1]}</b>
                <div className="flex flex-wrap gap-1">
                  <button className="btn btn-sm" onClick={() => update({ r: (obj.r + 1) % 4 })}>⟳ Rotate</button>
                  <button className="btn btn-sm" onClick={() => addObjects([{ ...obj, x: obj.x + 1, z: obj.z + 1 }])}>⧉ Duplicate</button>
                  <button className="btn btn-sm btn-coral" onClick={() => {
                    commit({ ...data, objects: data.objects.filter((_, i) => i !== selected) });
                    setSelected(null);
                  }}>
                    🗑 Delete
                  </button>
                </div>
                {!MARKERS[obj.p] && (
                  <>
                    {num("Scale", "s", 0.4, 3, 0.1, 1)}
                    {num("Height", "y", 0, 4, 0.1, 0)}
                    {isPrim && num("Width", "w", 0.3, 30, 0.1, 1)}
                    {isPrim && !["floor", "ball"].includes(obj.p) && num("Tall", "h", 0.2, 5, 0.1, 1)}
                    {isPrim && ["wall", "floor", "block"].includes(obj.p) && num("Depth", "d", 0.3, 30, 0.1, 1)}
                    <label className="flex items-center gap-2 text-sm">
                      Colour <input type="color" value={obj.c ?? "#d9c7a0"} onChange={(e) => update({ c: e.target.value })} />
                      {obj.c && <button className="btn btn-sm" onClick={() => update({ c: undefined })}>Default</button>}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      Texture
                      <select className="input !py-0.5 flex-1" value={obj.t ?? ""} onChange={(e) => update({ t: e.target.value || undefined })}>
                        <option value="">Default</option>
                        {texOptions.map((t) => (
                          <option key={t} value={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
              </div>
            ) : (
              <p className="text-sm opacity-70">Choose “Select” and tap an object.</p>
            ))}
          {panel === "map" && (
            <div className="space-y-2 text-sm">
              <input className="input w-full" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
              {([0, 1] as const).map((i) => (
                <label key={i} className="flex items-center gap-2">
                  <span className="w-12">{i ? "Depth" : "Width"}</span>
                  <input type="range" className="flex-1" min={12} max={60} step={2} value={data.size[i]} onChange={(e) => {
                    const size: [number, number] = [...data.size];
                    size[i] = Number(e.target.value);
                    commit({ ...data, size });
                  }} />
                  <span>{data.size[i]}m</span>
                </label>
              ))}
              <label className="flex items-center gap-2">
                Floor <input type="color" value={data.floor.c} onChange={(e) => commit({ ...data, floor: { ...data.floor, c: e.target.value } })} />
                <select className="input !py-0.5 flex-1" value={data.floor.t} onChange={(e) => commit({ ...data, floor: { ...data.floor, t: e.target.value } })}>
                  {texOptions.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2">
                Sky <input type="color" value={data.sky} onChange={(e) => commit({ ...data, sky: e.target.value })} />
              </label>
              <div className="font-semibold">Custom textures</div>
              <div className="flex gap-2">
                {data.textures.map((t, i) => (
                  <button key={i} title={`custom${i}`} className="cursor-pointer overflow-hidden rounded border-2 border-[var(--ink)]" onClick={() => setPainting(i)}>
                    <canvas width={48} height={48} ref={(c) => {
                      const img = texture({ t: "custom0", c: "#ffffff", custom: [t] }, 64).image as HTMLCanvasElement;
                      c?.getContext("2d")?.drawImage(img, 0, 0, 48, 48);
                    }} />
                  </button>
                ))}
                {data.textures.length < 4 && (
                  <button className="btn" onClick={() => {
                    commit({ ...data, textures: [...data.textures, { pal: PAL, px: "3".repeat(256) }] });
                    setPainting(data.textures.length);
                  }}>
                    ＋
                  </button>
                )}
              </div>
              <button className="btn btn-sm" onClick={() => {
                commit(blank());
                setMapId(null);
                setName("My hideout");
                setPublished(false);
                setSelected(null);
              }}>
                🆕 New blank map
              </button>
            </div>
          )}
          {panel === "files" && (
            <div className="space-y-2">
              {!mine.length && <p className="text-sm opacity-70">Nothing saved yet.</p>}
              {mine.map((m) => (
                <div key={m.id} className="card flex items-center gap-2 p-2 text-sm">
                  <div className="min-w-0 flex-1 truncate">
                    <b>{m.name}</b>
                    <div className="text-xs opacity-60">{m.hidden ? "hidden by moderation" : m.published ? "published" : "private"}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => load(m.id)}>Open</button>
                  <button className="btn btn-sm" onClick={async () => {
                    if (!confirm(`Delete "${m.name}"?`)) return;
                    await api("/api/maps", { action: "delete", id: m.id });
                    if (m.id === mapId) setMapId(null);
                    loadMine();
                  }}>🗑</button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {painting !== null && data.textures[painting] && <TexturePainter tex={data.textures[painting]} onClose={() => setPainting(null)} onSave={(t) => commit({ ...data, textures: data.textures.map((x, i) => (i === painting ? t : x)) })} />}
    </Screen>
  );
}

export function CommunityMaps() {
  const { go, createRoom, toast, me } = useApp();
  const [view, setView] = useState<"community" | "favourites" | "mine" | "moderation">("community");
  const [rows, setRows] = useState<MapRow[] | null>(null);
  const [search, setSearch] = useState("");
  const load = useCallback(() => {
    api<{ maps: MapRow[] }>(`/api/maps?view=${view}`)
      .then((r) => setRows(r.maps))
      .catch((e) => toast(e.message, "bad"));
  }, [view, toast]);
  useEffect(load, [load]);
  const act = async (body: object, done?: string) => {
    try {
      await api("/api/maps", body);
      if (done) toast(done, "good");
      load();
    } catch (e) {
      toast((e as Error).message, "bad");
    }
  };
  return (
    <Screen title="Community Maps" onBack={() => go("home")} wide actions={<button className="btn btn-sm btn-sun" onClick={() => go("editor")}>🛠️ Create</button>}>
      <Tabs
        value={view}
        onChange={(v) => {
          setRows(null);
          setView(v);
        }}
        options={[["community", "Browse"], ["favourites", "★ Favourites"], ["mine", "My maps"], ...(me.moderator ? [["moderation", "🛡 Moderation"] as ["moderation", string]] : [])]}
      />
      <input className="input mb-3 w-full" placeholder="Search by map or creator" value={search} onChange={(e) => setSearch(e.target.value)} />
      {!rows && <p>Loading…</p>}
      {rows?.length === 0 && <p className="text-sm opacity-70">No maps here yet — be the first to publish one!</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows
          ?.filter((m) => `${m.name} ${m.owner}`.toLowerCase().includes(search.toLowerCase()))
          .map((m) => (
            <div key={m.id} className="card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-bold">{m.name}</div>
                  <div className="text-xs opacity-60">by {m.owner} · {m.plays} plays</div>
                </div>
                <button aria-label="Favourite" className="cursor-pointer text-2xl" onClick={() => act({ action: "favourite", id: m.id, on: !m.favourite })}>
                  {m.favourite ? "★" : "☆"}
                </button>
              </div>
              <div className="my-1 flex items-center gap-1 text-sm">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} disabled={m.ownerId === me.id} className="cursor-pointer disabled:cursor-default" onClick={() => act({ action: "rate", id: m.id, stars: n }, "Thanks for rating!")}>
                    {n <= (m.mine || Math.round(m.rating)) ? "🌟" : "▫️"}
                  </button>
                ))}
                <span className="text-xs opacity-60">{m.rating.toFixed(1)} ({m.ratings})</span>
              </div>
              <div className="flex flex-wrap gap-1">
                <button className="btn btn-sm btn-coral" onClick={() => createRoom("private", { mapId: `custom:${m.id}`, mapVoting: false })}>Host</button>
                <button className="btn btn-sm" onClick={() => createRoom("private", { mapId: `custom:${m.id}` }, true)}>Preview</button>
                <button className="btn btn-sm" onClick={() => {
                  pendingEdit = m.id;
                  go("editor");
                }}>
                  {m.ownerId === me.id ? "Edit" : "Remix"}
                </button>
                {m.ownerId !== me.id && (
                  <button className="btn btn-sm" onClick={() => {
                    const reason = prompt("Why are you reporting this map?");
                    if (reason) void act({ action: "report", id: m.id, reason }, "Report sent. Thank you.");
                  }}>🚩</button>
                )}
              </div>
              {view === "moderation" && (
                <div className="mt-2 rounded-lg bg-black/5 p-2 text-xs">
                  {m.reports} reporter(s) · {m.hidden ? "hidden" : "visible"}
                  <div className="mt-1 flex gap-1">
                    <button className="btn btn-sm" onClick={() => act({ action: "moderate", id: m.id, hidden: !m.hidden })}>{m.hidden ? "Approve" : "Hide"}</button>
                    <button className="btn btn-sm btn-coral" onClick={() => act({ action: "delete", id: m.id })}>Delete</button>
                  </div>
                </div>
              )}
            </div>
          ))}
      </div>
    </Screen>
  );
}
