import * as THREE from "three";
import { DEFAULT_APPEARANCE, POSES, SHAPES } from "@/shared/constants";
import type { Appearance, PaintOp, Pose } from "@/shared/types";
import { Character } from "./character";
import { texture } from "./textures";

function lights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xfffaf0, 0x9a8a78, 2.15));
  const sun = new THREE.DirectionalLight(0xfff1dc, 1.15);
  sun.position.set(3, 6, 5);
  scene.add(sun);
}

/** Small interactive turntable used for customisation and lobby previews. */
export class Preview {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(35, 1, 0.05, 30);
  private char: Character | null = null;
  private raf = 0;
  private spin = 0.3;
  private drag: number | null = null;
  private last = performance.now();
  private pose: Pose = "stand";

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    lights(this.scene);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.12, 32), new THREE.MeshLambertMaterial({ color: "#e2b45a" }));
    disc.position.y = -0.06;
    this.scene.add(disc);
    canvas.onpointerdown = (e) => {
      this.drag = e.clientX;
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (this.drag === null) return;
      this.spin += (e.clientX - this.drag) * 0.012;
      this.drag = e.clientX;
    };
    canvas.onpointerup = () => (this.drag = null);
    this.raf = requestAnimationFrame(this.loop);
  }

  set(a: Appearance, ops: PaintOp[] = []) {
    if (this.char) {
      this.scene.remove(this.char.group);
      this.char.dispose();
    }
    this.char = new Character(a, "hider", 96, false);
    this.char.setOps([...ops]);
    this.char.pose = this.pose;
    this.scene.add(this.char.group);
  }
  setPose(p: Pose) {
    this.pose = p;
    if (this.char) this.char.pose = p;
  }
  play(emote: string) {
    this.char?.play(emote);
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (this.char) {
      if (this.drag === null) this.spin += dt * 0.4;
      this.char.group.rotation.y = this.spin;
      this.char.update(dt, now / 1000, 0);
      const tall = Math.max(1.3, this.char.height);
      this.camera.position.set(0, tall * 0.75, tall * 2.5);
      this.camera.lookAt(0, tall * 0.45, 0);
    }
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.char?.dispose();
    this.renderer.dispose();
  }
}

/** Animated painted room with wandering characters behind the main menu. */
export class MenuScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(45, 1, 0.1, 80);
  private actors: { c: Character; tx: number; tz: number; wait: number }[] = [];
  private raf = 0;
  private last = performance.now();

  constructor(private canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
    this.scene.background = new THREE.Color("#8ec3c9");
    lights(this.scene);
    const plane = (w: number, h: number, t: string, c: string, c2: string, x: number, y: number, z: number, rx = 0, ry = 0, seed = 1) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      if (t !== "art") for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: texture({ t, c, c2, seed }, 256) }));
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      this.scene.add(m);
      return m;
    };
    plane(30, 20, "planks", "#b98a5a", "#8d6440", 0, 0, 2, -Math.PI / 2);
    plane(30, 8, "brick", "#b4614a", "#e6d5bd", 0, 4, -5);
    plane(20, 8, "paint", "#7fa9a2", "#9cc4bc", -10, 4, 2, 0, Math.PI / 2);
    plane(20, 8, "diamond", "#d9c7a0", "#b99a68", 10, 4, 2, 0, -Math.PI / 2);
    plane(2.4, 1.7, "art", "#ffffff", "#000000", -3.6, 2.5, -4.9, 0, 0, 5);
    plane(1.7, 2.1, "art", "#ffffff", "#000000", 0.4, 2.8, -4.9, 0, 0, 23);
    plane(2.6, 1.6, "art", "#ffffff", "#000000", 4.4, 2.3, -4.9, 0, 0, 47);
    plane(7, 4, "diamond", "#a8423b", "#e7b75c", 0, 0.01, 0.5, -Math.PI / 2);
    const paints: PaintOp[][] = [
      [],
      [{ k: "f", s: 1, part: -1, c: "#b4614a", c2: "#e6d5bd", p: "brick" }],
      [],
      [{ k: "f", s: 1, part: -1, c: "#7fa9a2", c2: "#f4efe2", p: "dots" }],
      [{ k: "f", s: 1, part: 0, c: "#e2b04a" }, { k: "f", s: 1, part: 1, c: "#c4553f", c2: "#ffffff", p: "stripes" }],
    ];
    SHAPES.forEach((s, i) => {
      const c = new Character({ ...DEFAULT_APPEARANCE, shape: s.id, hat: ["none", "none", "none", "none", "party"][i] }, i === 2 ? "hunter" : "hider", 96, false);
      c.setOps(paints[i]);
      c.group.position.set((i - 2) * 1.7, 0, (i % 2) * 1.2 - 0.5);
      this.scene.add(c.group);
      this.actors.push({ c, tx: c.group.position.x, tz: c.group.position.z, wait: 1 + i * 0.7 });
    });
    this.raf = requestAnimationFrame(this.loop);
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    if (now - this.last < 30) return;
    const dt = Math.min(0.06, (now - this.last) / 1000);
    this.last = now;
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (this.canvas.width !== Math.floor(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.floor(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.fov = w < h ? 68 : 45;
      this.camera.updateProjectionMatrix();
    }
    const t = now / 1000;
    for (const a of this.actors) {
      const p = a.c.group.position;
      const d = Math.hypot(a.tx - p.x, a.tz - p.z);
      let speed = 0;
      if (d > 0.1) {
        speed = 1.4;
        p.x += ((a.tx - p.x) / d) * dt * speed;
        p.z += ((a.tz - p.z) / d) * dt * speed;
        a.c.group.rotation.y = lerp(a.c.group.rotation.y, Math.atan2(a.tx - p.x, a.tz - p.z), dt * 8);
        a.c.pose = "stand";
      } else {
        a.c.group.rotation.y = lerp(a.c.group.rotation.y, 0, dt * 4);
        a.wait -= dt;
        if (a.wait <= 0) {
          a.wait = 2 + Math.random() * 4;
          const roll = Math.random();
          if (roll < 0.5) {
            a.tx = (Math.random() - 0.5) * 9;
            a.tz = (Math.random() - 0.4) * 3.6;
          } else if (roll < 0.75) a.c.pose = POSES[1 + Math.floor(Math.random() * (POSES.length - 1))].id;
          else a.c.play(["wave", "dance", "laugh", "spin", "cheer"][Math.floor(Math.random() * 5)]);
        }
      }
      a.c.update(dt, t, speed);
    }
    this.camera.position.set(Math.sin(t * 0.12) * 1.4, 2.6, 8.2);
    this.camera.lookAt(0, 1.2, -0.5);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.actors.forEach((a) => a.c.dispose());
    this.renderer.dispose();
  }
}

const lerp = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t);

let portraitRenderer: THREE.WebGLRenderer | null = null;

/** Renders a still image of a painted character (used when identifying players). */
export function renderPortrait(a: Appearance, ops: PaintOp[]) {
  if (!portraitRenderer) {
    portraitRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    portraitRenderer.setSize(200, 240);
  }
  const scene = new THREE.Scene();
  lights(scene);
  const c = new Character(a, "hider", 96, false);
  c.setOps([...ops]);
  c.group.rotation.y = 0.35;
  c.update(0.5, 0, 0);
  scene.add(c.group);
  const tall = c.height;
  const cam = new THREE.PerspectiveCamera(32, 200 / 240, 0.05, 30);
  cam.position.set(0, tall * 0.65, tall * 2.3 + 0.2);
  cam.lookAt(0, tall * 0.5, 0);
  portraitRenderer.render(scene, cam);
  const url = portraitRenderer.domElement.toDataURL();
  c.dispose();
  return url;
}
