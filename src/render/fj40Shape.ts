import * as T from 'three';
import { rounded, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of the FJ40's body, in metres: x across, y up from the body origin 0.12 m above the
 * parked hubs, z backwards, with the wheels at z ±1.1425 (2,285 mm). The positions were solved from
 * nine photographs of 1977 to 1982 hardtops at once: the same 50 points on the body were marked in
 * each picture, and the cameras and the points worked out together, scaled by the wheelbase. The points agree
 * to about 1 cm. Widths are held to the published 1,665 mm over the guards.
 * Photographs (Wikimedia Commons): "Toyota Land Cruiser (49597700216)" (square-on side), "1982 Toyota
 * Land Cruiser FJ40 in Freeborn Red", "1980 Toyota Land Cruiser (FJ40) hardtop" (New South Wales),
 * "1978 Toyota Land Cruiser FJ40 4.2", "1977 Toyota FJ40 (36350153406)", "Mondial de l'Automobile
 * 2012 (8676479996)" and "Toyota Land Cruiser (FJ) (8178126239)".
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep;

/** Bottom of the sills and the guards' feet. */
export const SILL = 0.04;
/** The seam between the tub and the hardtop, level with the bonnet's side seam. */
export const BELT = 0.63;
export const BONNET_SEAM = 0.614;
/** The rain gutter under the roof cap. */
export const GUTTER = 1.344;

/** Shut lines: the door's front and back edges and its foot; the bonnet's back edge and its apron. */
export const DOOR = -0.22;
export const DOOR_BACK = 0.643;
export const DOOR_LOW = 0.172;
export const DOOR_TOP = 1.336;
export const BONNET = -0.425;
export const APRON = -0.664;
export const NOSE = -1.508;

// --- Skin: the sides, the round corners and the back ----------------------------------------------

/**
 * Half-width of the body at the belt. The tub's sides are parallel; the doors and the cowl draw in
 * towards the nose, which is what makes the real truck look narrow-shouldered from the front.
 */
export const halfWidth = through([
  [-1.52, 0.508],
  [-1.2, 0.558],
  [-0.664, 0.645],
  [-0.22, 0.717],
  [0.1, 0.756],
  [0.4, 0.782],
  [0.62, 0.791],
  [0.8, 0.792],
  [1.7, 0.792],
]);
const CORNER = 0.2,
  BACK = 1.92;
const PLAN: Line = [];
for (let z = -1.51; z < BACK - CORNER - 0.001; z += 0.03) PLAN.push([halfWidth(z), z]);
for (let i = 0; i <= 14; i++) {
  const a = (i / 14) * (Math.PI / 2);
  PLAN.push([0.792 - CORNER + CORNER * Math.cos(a), BACK - CORNER + CORNER * Math.sin(a)]);
}
// A hair of slope keeps distance and length in step across the flat back.
PLAN.push([0, BACK + 0.0002]);
const RUN = [0];
for (let i = 1; i < PLAN.length; i++)
  RUN.push(RUN[i - 1] + Math.hypot(PLAN[i][0] - PLAN[i - 1][0], PLAN[i][1] - PLAN[i - 1][1]));
/** Distance round the body from the nose to the middle of the back. */
export const ROUND = RUN[RUN.length - 1];

/** The corner's circle, so the shading round it is exact. */
const TURN = RUN[RUN.length - 16],
  AWAY = RUN[RUN.length - 2];
function plan(u: number): { x: number; z: number; nx: number; nz: number } {
  if (u >= AWAY) return { x: Math.max(0, ROUND - u), z: BACK, nx: 0, nz: 1 };
  if (u > TURN) {
    const a = ((u - TURN) / (AWAY - TURN)) * (Math.PI / 2);
    return {
      x: 0.792 - CORNER + CORNER * Math.cos(a),
      z: BACK - CORNER + CORNER * Math.sin(a),
      nx: Math.cos(a),
      nz: Math.sin(a),
    };
  }
  let i = 1;
  while (i < RUN.length - 17 && RUN[i] < u) i++;
  const z = mix(PLAN[i - 1][1], PLAN[i][1], (u - RUN[i - 1]) / (RUN[i] - RUN[i - 1]));
  const slope = (halfWidth(z + 0.004) - halfWidth(z - 0.004)) / 0.008,
    l = Math.hypot(1, slope);
  return { x: halfWidth(z), z, nx: 1 / l, nz: -slope / l };
}
/** How far round the body the side is at `z`, ahead of the corner. */
export function uAt(z: number): number {
  let i = 1;
  while (i < RUN.length - 17 && PLAN[i][1] < z) i++;
  const t = (z - PLAN[i - 1][1]) / (PLAN[i][1] - PLAN[i - 1][1]);
  return T.MathUtils.clamp(mix(RUN[i - 1], RUN[i], t), 0, TURN);
}
/** How far along the car a place on the way round is. */
export const zAt = (u: number) => plan(u).z;
/** Where on the way round the back is at `x`, and the angle (0 side, 1 back) round the corner. */
export const uTail = (x: number) => ROUND - x;
export const uCorner = (t: number) => mix(TURN, AWAY, t);

/** The hardtop leans in: 28 mm a side at the gutter and 42 mm at the back. Below the belt the sides are upright. */
function lean(y: number, z: number, nz: number): number {
  const rise = Math.max(0, y - 0.639);
  // Bends over 13 mm, not at a point.
  const up = Math.min(1.02, (rise * rise) / (rise + 0.0065) / (GUTTER - 0.645));
  const side = 0.028 * ease(z, -0.2, 0.62);
  return up * mix(side, 0.042, nz * nz) + 0.007 * ease(SILL + 0.09 - y, 0, 0.09) * (1 - nz);
}
/** The skin by distance round the body and height, moved `out` metres outwards. */
export function skinAt(u: number, y: number, out = 0): T.Vector3 {
  const p = plan(u);
  const by = out - lean(y, p.z, Math.max(0, p.nz));
  return v(p.x + p.nx * by, y, p.z + p.nz * by);
}
export const skin =
  (s: number, out: number | ((u: number, y: number) => number) = 0): Surface =>
  (u, y) => {
    const p = skinAt(u, y, typeof out === 'number' ? out : out(u, y));
    p.x *= s;
    return p;
  };
/** Half-width of the side at a height and distance along the car. */
export const sideAt = (y: number, z: number, out = 0) => skinAt(uAt(z), y, out).x;

/** 1 inside a rounded box (centre, half sizes, corner radius), easing to 0 over `soft` metres outside it. */
export function inBox(
  x: number,
  y: number,
  [cx, cy, hx, hy, r]: readonly [number, number, number, number, number],
  soft: number,
): number {
  const dx = Math.max(Math.abs(x - cx) - hx + r, 0),
    dy = Math.max(Math.abs(y - cy) - hy + r, 0);
  return 1 - ease(Math.hypot(dx, dy) - r, -soft, 0);
}

// --- Doors ----------------------------------------------------------------------------------------

/** Heights of the fold across the door: it stands out above the first and is flush below the second. */
export const FOLD = { top: 0.638, low: 0.592, front: -0.17, back: 0.596 };
/**
 * The door's pressed shape: a flange round the edge, a panel standing 7 mm proud inside it, and
 * the lower half of that panel set back under the fold.
 */
export const DOOR_PANEL = { front: -0.1935, back: 0.6165, low: 0.197, high: 0.803, soft: 0.014 };
export function doorPress(z: number, y: number): number {
  const P = DOOR_PANEL;
  const box = [
    (P.front + P.back) / 2,
    (P.low + P.high) / 2,
    (P.back - P.front) / 2,
    (P.high - P.low) / 2,
    0.075,
  ] as const;
  const panel = inBox(z, y, box, P.soft);
  const fold =
    ease(z, FOLD.front - 0.02, FOLD.front + 0.03) * (1 - ease(z, FOLD.back - 0.03, FOLD.back + 0.02));
  return 0.002 + 0.0075 * panel - 0.007 * fold * panel * (1 - ease(y, FOLD.low, FOLD.top - 0.006));
}
/** The windscreen's lean: the front of its frame at a height. */
export const SCREEN = { y: 0.872, z: -0.288, top: GUTTER, back: -0.158 };
export const screenZ = (y: number) =>
  SCREEN.z + ((SCREEN.back - SCREEN.z) * (y - SCREEN.y)) / (SCREEN.top - SCREEN.y);
/** The door's front edge above the hinges runs up behind the frame. */
export const doorFront = (y: number) => (y < 0.86 ? DOOR : mix(DOOR, -0.1, (y - 0.86) / 0.476));
export const FRAME_X = 0.716;

// --- Openings -------------------------------------------------------------------------------------

/** The rear wheel opening as z and y, from its front to its back. */
export const REAR_ARCH: Line = rounded([
  [0.727, SILL],
  [0.776, 0.176, 0.06],
  [0.876, 0.352, 0.1],
  [0.99, 0.387, 0.07],
  [1.338, 0.387, 0.09],
  [1.452, 0.316, 0.08],
  [1.556, 0.158],
]);

// --- Bonnet and cowl ------------------------------------------------------------------------------

/** Height along the middle, on the raised centre. */
const ridge = through([
  [-1.5, 0.696],
  [-1.45, 0.706],
  [-1.25, 0.735],
  [-0.95, 0.777],
  [-0.65, 0.81],
  [-0.425, 0.83],
  [-0.29, 0.862],
  [-0.22, 0.872],
]);
/** Height of the shoulders either side of it, before they roll down to the seam. */
const shoulder = through([
  [-1.5, 0.646],
  [-1.45, 0.655],
  [-1.25, 0.692],
  [-0.95, 0.742],
  [-0.65, 0.786],
  [-0.425, 0.816],
  [-0.29, 0.858],
  [-0.22, 0.87],
]);
/** Half the width of the raised centre. */
const raised = through([
  [-1.5, 0.215],
  [-1.2, 0.25],
  [-0.85, 0.31],
  [-0.425, 0.4],
  [-0.22, 0.42],
]);
/** How far in from the side the shoulder starts to roll over. */
const roll = through([
  [-1.5, 0.05],
  [-1.3, 0.07],
  [-0.9, 0.11],
  [-0.55, 0.135],
  [-0.425, 0.13],
  [-0.29, 0.06],
  [-0.22, 0.03],
]);
/** Shares of the way across at which the bonnet and the cowl are sampled: 0 the middle, 1 the seam. */
export const ACROSS = [
  0, 0.1, 0.2, 0.28, 0.34, 0.39, 0.43, 0.47, 0.51, 0.55, 0.6, 0.66, 0.72, 0.77, 0.8, 0.82, 0.84, 0.86, 0.88,
  0.9, 0.92, 0.94, 0.96, 0.98, 1,
];
/** A point on the bonnet or the cowl: `z` along the car and `t` from the middle (0) round to the side seam (1). */
export function bonnetAt(t: number, z: number, out = 0): T.Vector3 {
  const edge = halfWidth(z) + 0.004,
    r = Math.min(roll(z), edge * 0.5),
    flat = edge - r;
  const h = shoulder(z),
    top = ridge(z),
    c = raised(z);
  // The last part of the run goes round the shoulder, by angle, so the curve is even.
  const bend = 0.8;
  if (t > bend) {
    const a = ((t - bend) / (1 - bend)) * (Math.PI / 2),
      drop = h - BONNET_SEAM;
    const sag = 0.004;
    return v(
      flat + (r + out) * Math.sin(a),
      h - sag - (drop - sag) * (1 - Math.cos(a)) + out * Math.cos(a),
      z,
    );
  }
  const x = (t / bend) * flat;
  const soft = mix(0.07, 0.11, ease(z, -1.4, -0.7));
  const up = 1 - ease(x, c - soft * 0.35, c + soft * 0.65);
  const crown = 0.006 * (1 - (x / flat) ** 2);
  return v(x, mix(h, top, up) + crown * (0.4 + 0.6 * up) - 0.004 * (x / flat) ** 3 + out, z);
}
/** Height of the bonnet or cowl over a point beside the middle. */
export function bonnetY(x: number, z: number): number {
  const edge = halfWidth(z) + 0.004,
    r = Math.min(roll(z), edge * 0.5);
  return bonnetAt(Math.min(1, (x / (edge - r)) * 0.8), z).y;
}

// --- Front ----------------------------------------------------------------------------------------

/** The front panel's outline, right half. */
export const PANEL = { x: 0.514, top: 0.639, shoulder: 0.352, foot: 0.216, footX: 0.37 };
export const LAMP = { x: 0.388, y: 0.475, r: 0.0885, z: NOSE - 0.012 };
/** The oval lamp surround of the 1975 to 1978 trucks, and the mesh between the lamps. */
export const BEZEL = { x: 0.507, high: 0.1185, mesh: 0.232, meshHigh: 0.087 };
/** The air intake under the raised centre of the bonnet. */
export const INTAKE = { x: 0.21, low: 0.648 };

// --- Front guards ---------------------------------------------------------------------------------

/** The guard's top along its outer edge as z and y, from the tip back to its foot. */
export const GUARD: Line = [
  [-1.497, 0.348],
  [-1.482, 0.374],
  [-1.45, 0.41],
  [-1.39, 0.45],
  [-1.292, 0.494],
  [-1.195, 0.521],
  [-1.08, 0.533],
  [-0.95, 0.536],
  [-0.84, 0.534],
  [-0.77, 0.519],
  [-0.705, 0.476],
  [-0.64, 0.4],
  [-0.56, 0.286],
  [-0.471, 0.158],
  [-0.402, 0.062],
  [-0.386, 0.04],
];
/** The guard's outer edge seen from above: half the published width, drawn in at the front corner. */
export const guardOut = through([
  [-1.5, 0.742],
  [-1.485, 0.768],
  [-1.45, 0.796],
  [-1.39, 0.818],
  [-1.3, 0.828],
  [-1.15, 0.8325],
  [-0.38, 0.8325],
]);

// --- Roof -----------------------------------------------------------------------------------------

export const ROOF = { front: -0.197, back: 1.904 };
/** Half the roof cap's width at its lip. */
export const roofHalf = (z: number) => 0.79 - 0.052 * ease(0.62 - z, 0, 0.95);
const climb = through([
  [0, 0],
  [0.006, 0.02],
  [0.02, 0.043],
  [0.05, 0.072],
  [0.1, 0.095],
  [0.18, 0.115],
  [0.32, 0.133],
  [0.55, 0.146],
  [0.9, 0.151],
]);
/** Height of the roof's skin over the gutter, by the distance in from its nearest edge. */
export const roofRise = (from: number) => climb(from);
/** The lens centres of the headlamps, for the lights. */
export const HEADLAMPS = [-1, 1].map((s) => ({ x: s * LAMP.x, y: LAMP.y, z: LAMP.z - 0.03 }));
