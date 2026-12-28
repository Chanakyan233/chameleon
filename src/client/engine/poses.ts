import type { Pose, Shape } from "@/shared/types";

type V3 = [number, number, number];

/**
 * Joint angles, expressed as if the figure stood straight with arms and legs hanging down.
 * Negative x swings a limb forwards; for left limbs negative z lifts them outwards.
 */
export interface Targets {
  body: V3;
  /** Extra offset on top of the automatic "rest on the floor" placement. */
  bodyPos: V3;
  bodyScale: V3;
  chest: V3;
  head: V3;
  armL: V3;
  foreL: V3;
  armR: V3;
  foreR: V3;
  legL: V3;
  shinL: V3;
  legR: V3;
  shinR: V3;
  /** x: tentacles raised (+) or pressed down (-). */
  tent: V3;
}

export const JOINTS = ["chest", "head", "armL", "foreL", "armR", "foreR", "legL", "shinL", "legR", "shinR"] as const;

const mirror = ([x, y, z]: V3): V3 => [x, -y, -z];

export function poseTargets(shape: Shape, pose: Pose): Targets {
  const t: Targets = {
    body: [0, 0, 0],
    bodyPos: [0, 0, 0],
    bodyScale: [1, 1, 1],
    chest: [0, 0, 0],
    head: [0, 0, 0],
    armL: [0, 0, -0.16],
    foreL: [-0.08, 0, 0.1],
    armR: [0, 0, 0.16],
    foreR: [-0.08, 0, -0.1],
    legL: [0, 0, 0],
    shinL: [0, 0, 0],
    legR: [0, 0, 0],
    shinR: [0, 0, 0],
    tent: [0, 0, 0],
  };
  const arms = (upper: V3, fore: V3) => {
    t.armL = upper;
    t.armR = mirror(upper);
    t.foreL = fore;
    t.foreR = mirror(fore);
  };
  const legs = (thigh: V3, shin: V3) => {
    t.legL = thigh;
    t.legR = mirror(thigh);
    t.shinL = shin;
    t.shinR = mirror(shin);
  };
  if (shape === "macho") arms([0, 0, -0.26], [-0.1, 0, 0.16]);

  switch (pose) {
    case "cactus":
      arms([0, 0, -1.4], [0, 0, -1.5]);
      legs([0, 0, -0.06], [0, 0, 0]);
      t.tent = [0.5, 0, 0];
      break;
    case "lean":
      t.body = [0.35, 0, 0];
      t.chest = [0.6, 0, 0];
      t.head = [0.55, 0, 0];
      arms([-2.45, 0, -0.1], [-0.05, 0, 0]);
      legs([-0.8, 0, -0.04], [0.15, 0, 0]);
      t.tent = [-0.1, 0, 0];
      break;
    case "overhead":
      arms([0, 0, -2.6], [0, 0, -1.75]);
      t.tent = [0.95, 0, 0];
      break;
    case "star":
      arms([0, 0, -1.78], [0, 0, 0]);
      legs([0, 0, -0.52], [0, 0, 0]);
      t.tent = [-0.35, 0, 0];
      break;
    case "sit":
      legs([-1.42, 0, -0.1], [0.12, 0, 0]);
      arms([0.05, 0, -0.32], [-0.2, 0, 0.2]);
      t.tent = [-0.15, 0, 0];
      break;
    case "lie":
      // On one side, lower arm stretched out as a pillow.
      t.body = [0, 0, Math.PI / 2];
      t.armL = [0, 0, -2.95];
      t.foreL = [0, 0, -0.25];
      t.armR = [0, 0, 0.02];
      t.foreR = [0, 0, -0.02];
      t.head = [0, 0, 0.12];
      break;
    case "curl":
      t.body = [1.25, 0, 0];
      t.chest = [0.65, 0, 0];
      t.head = [0.45, 0, 0];
      arms([-1.5, 0, -0.35], [-1.3, 0, 0.5]);
      legs([-2.35, 0, -0.12], [2.55, 0, 0]);
      t.tent = [1.1, 0, 0];
      break;
    case "crouch":
      t.body = [0.35, 0, 0];
      t.chest = [0.3, 0, 0];
      t.head = [-0.45, 0, 0];
      legs([-1.65, 0, -0.3], [2.0, 0, 0]);
      arms([-0.95, 0, -0.2], [-0.7, 0, 0.2]);
      t.tent = [-0.2, 0, 0];
      break;
    case "hide":
      t.chest = [0.25, 0, 0];
      t.head = [0.4, 0, 0];
      arms([-1.55, 0, 0.1], [-1.35, 0, 0.35]);
      legs([-0.35, 0, 0], [0.55, 0, 0]);
      t.tent = [0.5, 0, 0];
      break;
    case "pancake":
      t.bodyScale = [1.06, 1, 0.34];
      arms([0, 0, -0.08], [0, 0, 0.04]);
      break;
    case "flamingo":
      t.legR = [-1.15, 0, 0.12];
      t.shinR = [2.0, 0, 0];
      arms([0, 0, -1.5], [0, 0, 0.12]);
      t.head = [0, 0, 0.18];
      t.body = [0, 0, -0.05];
      t.tent = [0.3, 0, 0];
      break;
    case "handstand":
      t.body = [0, 0, Math.PI];
      arms([0, 0, -2.9], [0, 0, -0.12]);
      legs([0, 0, -0.28], [0, 0, 0]);
      break;
    case "teapot":
      t.armL = [0, 0, -0.95];
      t.foreL = [0, 0, 1.75];
      t.armR = [0, 0, 1.75];
      t.foreR = [0, 0, 0.8];
      t.body = [0, 0, 0.16];
      t.legL = [0, 0, -0.14];
      t.legR = [0, 0, -0.14];
      t.head = [0, 0, -0.16];
      break;
  }
  return t;
}
