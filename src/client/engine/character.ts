import * as THREE from "three";
import { BASE_COLOR, shapeDef, sizeDef } from "@/shared/constants";
import type { Appearance, PaintOp, Pose } from "@/shared/types";
import { applyTargets, createRig, poseBounds, shapeModel, type Rig, type ShapeModel } from "./models";
import { PaintAtlas } from "./paint";
import { JOINTS, poseTargets, type Targets } from "./poses";

const lambert = (c: THREE.ColorRepresentation, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.userData.deco = true;
  return m;
}
const ball = (r: number, c: THREE.ColorRepresentation, x = 0, y = 0, z = 0) => mesh(new THREE.SphereGeometry(r, 10, 8), lambert(c), x, y, z);
const cyl = (r1: number, r2: number, h: number, c: THREE.ColorRepresentation, x = 0, y = 0, z = 0) => mesh(new THREE.CylinderGeometry(r1, r2, h, 18), lambert(c), x, y, z);
const boxm = (w: number, h: number, d: number, c: THREE.ColorRepresentation, x = 0, y = 0, z = 0) => mesh(new THREE.BoxGeometry(w, h, d), lambert(c), x, y, z);
const torus = (r: number, tube: number, c: THREE.ColorRepresentation, x = 0, y = 0, z = 0, arc = Math.PI * 2) => mesh(new THREE.TorusGeometry(r, tube, 8, 24, arc), lambert(c), x, y, z);

function hatModel(id: string) {
  const g = new THREE.Group();
  switch (id) {
    case "cap":
      g.add(mesh(new THREE.SphereGeometry(0.17, 18, 10, 0, 7, 0, 1.6), lambert("#c8452f"), 0, -0.04, 0), ball(0.03, "#c8452f", 0.03, 0.13, 0));
      g.rotation.z = -0.18;
      break;
    case "party":
      g.add(mesh(new THREE.ConeGeometry(0.11, 0.28, 18), lambert("#7a5bd0"), 0, 0.11, 0), ball(0.045, "#ffd23f", 0, 0.27, 0));
      break;
    case "flower":
      g.add(cyl(0.012, 0.012, 0.16, "#4f8a46", 0, 0.06, 0), ball(0.04, "#ffd23f", 0, 0.16, 0));
      for (let i = 0; i < 5; i++) g.add(ball(0.04, "#f06aa8", Math.cos(i * 1.256) * 0.065, 0.16, Math.sin(i * 1.256) * 0.065));
      break;
    case "beanie":
      g.add(mesh(new THREE.SphereGeometry(0.19, 18, 10, 0, 7, 0, 1.45), lambert("#2f8f8a"), 0, -0.08, 0), ball(0.055, "#f4efe2", 0, 0.13, 0), torus(0.185, 0.028, "#236e6a", 0, -0.055, 0));
      g.children[2].rotation.x = Math.PI / 2;
      break;
    case "chef":
      g.add(cyl(0.13, 0.13, 0.13, "#ffffff", 0, 0.03, 0), ball(0.11, "#ffffff", 0, 0.14, 0), ball(0.09, "#ffffff", 0.09, 0.12, 0), ball(0.09, "#ffffff", -0.09, 0.12, 0));
      break;
    case "tophat":
      g.add(cyl(0.2, 0.2, 0.025, "#26242b"), cyl(0.13, 0.13, 0.24, "#26242b", 0, 0.12, 0), cyl(0.133, 0.133, 0.045, "#c8452f", 0, 0.035, 0));
      break;
    case "propeller": {
      g.add(mesh(new THREE.SphereGeometry(0.17, 18, 10, 0, 7, 0, 1.4), lambert("#3d7fd0"), 0, -0.07, 0), cyl(0.01, 0.01, 0.1, "#333333", 0, 0.14, 0));
      const blades = new THREE.Group();
      blades.name = "spin";
      blades.add(boxm(0.26, 0.01, 0.045, "#ffd23f"), boxm(0.045, 0.01, 0.26, "#e8473a"));
      blades.position.y = 0.19;
      g.add(blades);
      break;
    }
    case "wizard":
      g.add(cyl(0.23, 0.23, 0.02, "#4b3f8f"), mesh(new THREE.ConeGeometry(0.14, 0.4, 18), lambert("#4b3f8f"), 0, 0.2, 0), ball(0.025, "#ffd23f", 0.08, 0.13, 0.08), ball(0.02, "#ffd23f", -0.04, 0.25, 0.07));
      break;
    case "crown":
      g.add(mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.09, 18, 1, true), lambert("#f2c230", { side: THREE.DoubleSide }), 0, 0.03, 0));
      for (let i = 0; i < 6; i++) g.add(mesh(new THREE.ConeGeometry(0.035, 0.09, 6), lambert("#f2c230"), Math.cos(i * 1.047) * 0.13, 0.11, Math.sin(i * 1.047) * 0.13));
      g.add(ball(0.025, "#e8473a", 0, 0.035, 0.14));
      break;
    case "halo":
      g.add(mesh(new THREE.TorusGeometry(0.14, 0.022, 8, 28), lambert("#ffe16b", { emissive: "#c99a12" }), 0, 0.14, 0));
      g.children[0].rotation.x = Math.PI / 2;
      break;
  }
  return g;
}

function faceModel(id: string, z: number, curve: number) {
  const g = new THREE.Group();
  if (id === "none") return g;
  const ink = "#2b2620";
  const front = (x: number, y: number) => Math.max(0, z - (curve ? (x * x + y * y) * 1.9 : 0)) + 0.004;
  const eye = (x: number) => {
    if (id === "sleepy" || (id === "wink" && x > 0)) {
      const arc = torus(0.028, 0.007, ink, x, 0.025, front(x, 0.03), Math.PI);
      if (id === "sleepy") arc.rotation.z = Math.PI;
      return arc;
    }
    const e = ball(0.023, ink, x, 0.035, front(x, 0.035) - 0.006);
    e.scale.set(1, id === "surprised" ? 1.3 : 1.12, 0.55);
    return e;
  };
  const eyes = new THREE.Group();
  eyes.name = "eyes";
  eyes.add(eye(-0.07), eye(0.07));
  g.add(eyes);
  if (id === "surprised") g.add(torus(0.024, 0.008, ink, 0, -0.055, front(0, 0.055)));
  else {
    const wide = id === "grin" ? 0.062 : 0.042;
    const smile = torus(wide, 0.008, ink, 0, -0.028, front(0, 0.06), Math.PI);
    smile.rotation.z = Math.PI;
    g.add(smile);
    if (id === "grin") g.add(boxm(wide * 2, 0.008, 0.008, ink, 0, -0.028, front(0, 0.04)));
    if (id === "tongue") {
      const t = ball(0.022, "#f0687c", 0.012, -0.072, front(0, 0.075));
      t.scale.set(1, 1.2, 0.5);
      g.add(t);
    }
  }
  if (id === "blush")
    for (const s of [-1, 1]) {
      const b = ball(0.026, "#f49aa8", s * 0.115, -0.015, front(0.115, 0.015) - 0.006);
      b.scale.set(1.2, 0.7, 0.3);
      g.add(b);
    }
  return g;
}

/** Hats, faces and glasses are modelled for a head of this radius and scaled to fit. */
const HEAD_REF = 0.22;

export class Character {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private rig: Rig;
  private model: ShapeModel;
  private cur: Targets;
  private head: THREE.Group;
  private eyes: THREE.Object3D | null = null;
  private spinner: THREE.Object3D | null = null;
  readonly atlas: PaintAtlas;
  readonly paintMeshes: THREE.Mesh[] = [];
  pose: Pose = "stand";
  private walk = 0;
  private emote = "";
  private emoteT = 0;
  private swing = 0;
  private material: THREE.MeshLambertMaterial;
  ops: PaintOp[] = [];
  readonly key: string;

  static keyOf(a: Appearance, role: string, team?: string) {
    return `${a.shape}|${a.size}|${a.hat}|${a.glasses}|${a.outfit}|${a.face}|${role}|${team ?? ""}`;
  }

  constructor(
    public appearance: Appearance,
    public role: "hider" | "hunter",
    tile: number,
    shadows = true,
  ) {
    this.key = Character.keyOf(appearance, role);
    const scale = sizeDef(appearance.size).scale;
    this.atlas = new PaintAtlas(appearance.shape, appearance.size, tile, BASE_COLOR);
    const model = (this.model = shapeModel(appearance.shape));
    this.material = new THREE.MeshLambertMaterial({ map: this.atlas.texture, flatShading: model.flat });
    this.group.add(this.body);
    this.group.scale.setScalar(scale);
    this.rig = createRig(model);
    const skin = new THREE.SkinnedMesh(model.geometry, this.material);
    skin.bind(this.rig.skeleton, new THREE.Matrix4());
    skin.boundingSphere = model.sphere;
    skin.castShadow = shadows;
    skin.receiveShadow = false;
    skin.userData.character = this;
    this.body.add(this.rig.root, skin);
    this.paintMeshes.push(skin);
    this.cur = this.targets(0, 0, false);

    const shape = appearance.shape;
    const cubic = shape === "cubic";
    const R = model.headRadius;
    const fit = R.x / HEAD_REF;
    this.head = new THREE.Group();
    this.head.position.copy(model.headCenter).sub(model.bones.find((b) => b.name === "head")!.pivot);
    this.rig.bones.get("head")!.add(this.head);

    const face = faceModel(appearance.face, HEAD_REF, cubic ? 0 : 1);
    face.scale.setScalar(fit);
    face.position.z = R.z - HEAD_REF * fit;
    this.eyes = face.getObjectByName("eyes") ?? null;
    this.head.add(face);

    if (appearance.hat !== "none") {
      const hat = hatModel(appearance.hat);
      hat.scale.setScalar(fit * 1.05);
      hat.position.y = R.y;
      this.spinner = hat.getObjectByName("spin") ?? null;
      this.head.add(hat);
    }
    if (appearance.glasses !== "none") {
      const g = new THREE.Group();
      const z = HEAD_REF + 0.012;
      const color = appearance.glasses === "shades" ? "#1d1c22" : appearance.glasses === "star" ? "#f2b632" : "#3b3130";
      for (const s of appearance.glasses === "monocle" ? [1] : [-1, 1]) {
        if (appearance.glasses === "shades") g.add(boxm(0.1, 0.055, 0.015, color, s * 0.072, 0.035, z));
        else {
          const rim = torus(0.047, 0.009, color, s * 0.072, 0.035, z);
          if (appearance.glasses === "star") rim.geometry = new THREE.TorusGeometry(0.052, 0.012, 6, 5);
          g.add(rim);
        }
      }
      if (appearance.glasses !== "monocle") g.add(boxm(0.05, 0.01, 0.01, color, 0, 0.045, z));
      g.scale.setScalar(fit);
      g.position.z = R.z - HEAD_REF * fit;
      this.head.add(g);
    }
    if (appearance.outfit !== "none") this.addOutfit(appearance.outfit);
    if (role === "hunter") {
      const band = torus(R.x * (cubic ? 1.08 : 0.87), 0.028 * fit, "#e8432e", 0, R.y * 0.52, 0);
      band.rotation.x = Math.PI / 2;
      this.head.add(band);
      const octo = shape === "octopus";
      const hand = model.bones.find((b) => b.name === (octo ? "tent0" : "foreR"))!;
      const glass = new THREE.Group();
      const ring = torus(0.1, 0.018, "#b9772c");
      const lens = mesh(new THREE.CircleGeometry(0.095, 20), lambert("#bfe6f5", { transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
      glass.add(ring, lens, cyl(0.018, 0.02, 0.14, "#6d4627", 0, -0.17, 0));
      // Undo the sculpted arm angle so the magnifier is upright in the hand.
      const upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), octo ? 0 : hand.splay);
      glass.quaternion.copy(upright);
      glass.position
        .copy(model.handEnd)
        .sub(hand.pivot)
        .add(new THREE.Vector3(0, octo ? 0.25 : 0.12, octo ? 0 : 0.1).applyQuaternion(upright));
      this.rig.bones.get(hand.name)!.add(glass);
    }
    this.group.traverse((o) => {
      if (o.userData.deco) o.castShadow = shadows;
    });
    this.applyPose(this.cur);
  }

  private addOutfit(id: string) {
    const { center, front, top, radius: rad } = this.model.torso;
    const c = center.clone().sub(this.model.bones.find((b) => b.name === "chest")!.pivot);
    const g = new THREE.Group();
    g.position.copy(c);
    if (id === "scarf") {
      const ring = torus(rad * 0.68, 0.045, "#d23b32", 0, top * 0.85, 0);
      ring.rotation.x = Math.PI / 2;
      g.add(ring, boxm(0.08, 0.22, 0.03, "#d23b32", 0.08, top * 0.45, front + 0.01));
    } else if (id === "bowtie") {
      for (const s of [-1, 1]) {
        const w = mesh(new THREE.ConeGeometry(0.045, 0.09, 10), lambert("#8e44ad"), s * 0.045, top * 0.72, front);
        w.rotation.z = (s * Math.PI) / 2;
        g.add(w);
      }
      g.add(ball(0.025, "#6c2f86", 0, top * 0.72, front + 0.01));
    } else if (id === "apron") g.add(boxm(rad * 1.3, top * 1.4, 0.025, "#3b7ea1", 0, -top * 0.15, front + 0.01), ball(0.04, "#f2c230", -0.06, 0, front + 0.02), ball(0.035, "#e8473a", 0.07, -0.08, front + 0.02));
    else if (id === "cape") {
      const cape = boxm(rad * 1.8, top * 2.3, 0.02, "#c0262f", 0, -top * 0.25, -front - 0.06);
      cape.rotation.x = 0.16;
      g.add(cape);
    } else if (id === "tutu") g.add(mesh(new THREE.CylinderGeometry(rad * 0.9, rad * 1.65, 0.1, 24, 1, true), lambert("#f7a8c4", { side: THREE.DoubleSide, transparent: true, opacity: 0.9 }), 0, -top * 0.55, 0));
    else if (id === "medal") g.add(boxm(0.04, 0.16, 0.01, "#2f6fb0", 0, top * 0.45, front), cyl(0.055, 0.055, 0.02, "#f2c230", 0, top * 0.1, front + 0.01).rotateX(Math.PI / 2));
    this.rig.bones.get("chest")!.add(g);
  }

  setOps(ops: PaintOp[]) {
    this.ops = ops;
    this.atlas.replay(ops);
  }
  addOps(ops: PaintOp[]) {
    for (const o of ops) {
      this.ops.push(o);
      this.atlas.apply(o);
    }
    this.atlas.commit();
  }

  play(emote: string) {
    this.emote = emote;
    this.emoteT = 0;
  }
  swingArm() {
    this.swing = 0.35;
  }

  /** Height in world units for the current pose (used for labels and camera). */
  get height() {
    return shapeDef(this.appearance.shape).height * sizeDef(this.appearance.size).scale;
  }

  private targets(time: number, speed: number, air: boolean) {
    const t = poseTargets(this.appearance.shape, this.pose);
    if (speed > 0.3 && this.pose !== "lie" && this.pose !== "handstand") {
      const s = Math.sin(this.walk);
      const c = Math.cos(this.walk);
      t.legL[0] += s * 0.7;
      t.legR[0] -= s * 0.7;
      t.shinL[0] += Math.max(0, c) * 0.75;
      t.shinR[0] += Math.max(0, -c) * 0.75;
      t.armL[0] -= s * 0.75;
      t.armR[0] += s * 0.75;
      t.foreL[0] -= 0.45;
      t.foreR[0] -= 0.45;
      t.bodyPos[1] += Math.abs(c) * 0.05;
      t.body[0] += 0.07;
      t.body[2] += s * 0.07;
      t.chest[1] += s * 0.14;
      t.head[2] -= s * 0.06;
    } else if (this.pose === "stand") t.bodyScale[1] = 1 + Math.sin(time * 2.2) * 0.006;
    if (air) {
      t.armL = [0, 0, -2.3];
      t.armR = [0, 0, 2.3];
      t.legL[0] -= 0.35;
      t.shinL[0] += 0.7;
      t.legR[0] += 0.2;
    }
    if (this.emote) {
      const k = this.emoteT;
      const s = Math.sin(k * 10);
      const straight = () => {
        t.foreL = [0, 0, 0];
        t.foreR = [0, 0, 0];
      };
      switch (this.emote) {
        case "wave":
          t.armR = [0, 0, 1.9];
          t.foreR = [0, 0, 0.9 + s * 0.45];
          t.head = [0, 0, 0.15];
          break;
        case "laugh":
          t.head = [-0.3 + s * 0.08, 0, 0];
          t.chest = [-0.12, 0, 0];
          t.bodyPos[1] = Math.abs(Math.sin(k * 16)) * 0.05;
          t.armL = [-0.6, 0, -0.35];
          t.armR = [-0.6, 0, 0.35];
          t.foreL = [-1.2, 0, 0.9];
          t.foreR = [-1.2, 0, -0.9];
          break;
        case "bow": {
          const b = Math.sin(Math.min(1, k / 1.6) * Math.PI);
          t.chest = [b * 1.1, 0, 0];
          t.head = [b * 0.3, 0, 0];
          break;
        }
        case "dance":
          t.body = [0, Math.sin(k * 5) * 0.6, s * 0.12];
          t.chest = [0, 0, -s * 0.18];
          t.armL = [0, 0, -1.4 - s * 0.6];
          t.armR = [0, 0, 1.4 - s * 0.6];
          t.foreL = [0, 0, -0.9 + s * 0.6];
          t.foreR = [0, 0, 0.9 + s * 0.6];
          t.bodyPos[1] = Math.abs(s) * 0.07;
          break;
        case "spin":
          t.body = [0, k * 9, 0];
          t.armL = [0, 0, -1.6];
          t.armR = [0, 0, 1.6];
          straight();
          break;
        case "flex":
          t.armL = [0, 0, -1.5];
          t.armR = [0, 0, 1.5];
          t.foreL = [0, 0, -1.8 + s * 0.2];
          t.foreR = [0, 0, 1.8 - s * 0.2];
          break;
        case "cheer":
          t.armL = [0, 0, -2.6];
          t.armR = [0, 0, 2.6];
          straight();
          t.bodyPos[1] = Math.abs(Math.sin(k * 7)) * 0.3;
          break;
        case "flip":
          t.body = [-((k * 1.3) % 1) * Math.PI * 2, 0, 0];
          t.bodyPos[1] = Math.abs(Math.sin(k * 4)) * 0.7;
          break;
      }
    }
    if (this.swing > 0) {
      t.armR = [-2.2 + this.swing * 2, 0, 0.1];
      t.foreR = [-0.1, 0, 0];
    }
    // Rest the lowest point on the floor and keep the figure centred on its spot.
    const box = poseBounds(this.appearance.shape, this.pose);
    t.bodyPos[0] -= (box.min.x + box.max.x) / 2;
    t.bodyPos[1] -= box.min.y;
    t.bodyPos[2] -= (box.min.z + box.max.z) / 2;
    return t;
  }

  private applyPose(t: Targets, wiggle?: (i: number) => number) {
    this.body.position.set(...t.bodyPos);
    this.body.rotation.set(...t.body);
    this.body.scale.set(...t.bodyScale);
    applyTargets(this.rig, t, wiggle);
  }

  update(dt: number, time: number, speed: number, air = false, loopEmote = false) {
    if (speed > 0.3) this.walk += dt * (6 + speed * 1.6);
    if (this.emote) {
      this.emoteT += dt;
      if ((this.emoteT > 2.2 && !loopEmote) || speed > 0.3) {
        this.emote = "";
        // Drop whole turns so the body doesn't unwind after a spin or flip.
        for (const a of [0, 1]) this.cur.body[a] = Math.atan2(Math.sin(this.cur.body[a]), Math.cos(this.cur.body[a]));
      }
    }
    this.swing = Math.max(0, this.swing - dt);
    const t = this.targets(time, speed, air);
    const k = Math.min(1, dt * 12);
    const spinning = this.emote === "spin" || this.emote === "flip";
    for (const name of ["body", "bodyPos", "bodyScale", "tent", ...JOINTS] as const) {
      const f = (name === "body" && spinning) || (this.swing > 0 && name === "armR") ? 1 : k;
      for (let a = 0; a < 3; a++) this.cur[name][a] += (t[name][a] - this.cur[name][a]) * f;
    }
    this.applyPose(this.cur, (i) => (speed > 0.3 ? Math.sin(this.walk * 1.4 + i * 2.2) * 0.3 : 0) + (this.emote ? Math.sin(time * 9 + i * 2) * 0.3 : 0));
    if (this.eyes) this.eyes.visible = !(this.role === "hider" && (this.pose === "hide" || this.pose === "curl"));
    if (this.spinner) this.spinner.rotation.y += dt * (speed > 0.3 ? 20 : 2);
  }

  dispose() {
    this.rig.skeleton.dispose();
    this.atlas.dispose();
    this.material.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.userData.deco) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  }
}
