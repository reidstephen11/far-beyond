import * as T from 'three';
import { curve, rounded, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of the first-generation Bronco's body, in metres: x across, y up, z backwards, with the
 * wheels at z ±1.1685. Heights were scaled off a square-on photograph of a stock 1970 wagon, using
 * its 92 in wheelbase, then raised with the 3.5 in suspension lift. Widths come from Ford's own
 * front and rear photographs of the 1970 to 1974 trucks and the published 68.8 in overall width.
 * https://www.curbsideclassic.com/curbside-classics-american/curbside-classic-1970-ford-bronco-the-dick-clark-of-suvs
 * https://hagerty.com/media/?p=139994
 * The front opening is 14 mm longer ahead of the wheel than the stock one, to clear the 31s at full
 * lock, and the rear one 14 mm longer at each end. The rear tyres still tuck up behind the panel, as on
 * the real truck.
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ease = T.MathUtils.smoothstep,
  mix = T.MathUtils.lerp;

export const AXLE = 1.1685;

/** Shut lines: the door's front and back edges and its foot, and the back of the bonnet. */
export const DOOR = -0.45;
export const DOOR_BACK = 0.552;
export const DOOR_LOW = 0.155;
export const SILL = 0.055;
export const BONNET = -0.545;
/** The top of the load floor behind the seats. */
export const FLOOR = 0.187;

/** The bright strip along the side. */
export const strip = through([
  [-1.8, 0.627],
  [-1.2, 0.622],
  [-0.45, 0.61],
  [0.55, 0.602],
  [1.3, 0.594],
  [2, 0.589],
]);
/** The fold low on the side. */
const CREASE = 0.36;

// --- Skin: the painted metal from the grille, along the side and round to the tailgate -------------

/** The body seen from above, from the middle of the nose round to the middle of the tail. */
const PLAN = curve([
  [0, -1.803],
  [0.25, -1.802],
  [0.5, -1.799],
  [0.68, -1.791],
  [0.755, -1.777],
  [0.812, -1.746],
  [0.843, -1.7],
  [0.856, -1.64],
  [0.862, -1.55],
  [0.868, -1.35],
  [0.871, -1.17],
  [0.871, -0.8],
  [0.87, -0.45],
  [0.87, 0.05],
  [0.871, 0.55],
  [0.872, 1.17],
  [0.871, 1.6],
  [0.869, 1.8],
  [0.865, 1.885],
  [0.853, 1.937],
  [0.822, 1.967],
  [0.77, 1.979],
  [0.6, 1.984],
  [0.3, 1.986],
  [0, 1.986],
]);
const RUN = [0];
for (let i = 1; i < PLAN.length; i++)
  RUN.push(RUN[i - 1] + Math.hypot(PLAN[i][0] - PLAN[i - 1][0], PLAN[i][1] - PLAN[i - 1][1]));
/** Distance round the plan from the middle of the nose to the middle of the tail. */
export const ROUND = RUN[RUN.length - 1];

function plan(u: number): { x: number; z: number } {
  let i = 1;
  while (i < RUN.length - 1 && RUN[i] < u) i++;
  const t = (u - RUN[i - 1]) / (RUN[i] - RUN[i - 1]);
  return { x: mix(PLAN[i - 1][0], PLAN[i][0], t), z: mix(PLAN[i - 1][1], PLAN[i][1], t) };
}
/** Where on the way round the side is at `z`. */
export function uAt(z: number): number {
  let low = 0,
    high = ROUND;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (plan(mid).z < z) low = mid;
    else high = mid;
  }
  return low;
}
/** Where on the way round the nose is at `x` (or the tail, measured back from its middle). */
export const uNose = (x: number) => x + 0.0004 * (x / 0.6);
export const uTail = (x: number) => ROUND - uNose(x);

const lean = through([
  [0, 0],
  [0.03, 0.0015],
  [0.08, 0.008],
  [0.14, 0.02],
]);
const under = through([
  [0, 0],
  [0.025, 0.0018],
  [0.055, 0.0066],
  [0.085, 0.0105],
  [0.15, 0.0155],
  [0.22, 0.022],
  [0.3, 0.034],
]);
/** How far the metal stands in from the plan at a height. */
function tuck(y: number, z: number): number {
  const d = y - strip(z);
  if (d > 0) return lean(Math.min(d, 0.14));
  if (y < CREASE) return under(Math.min(CREASE - y, 0.3));
  return -0.003 * Math.sin((Math.PI * (strip(z) - y)) / (strip(z) - CREASE));
}
/** The skin by distance round the body and height, moved `out` metres outwards. */
export function skinAt(u: number, y: number, out = 0): T.Vector3 {
  const e = 0.012,
    a = plan(Math.max(0, u - e)),
    c = plan(Math.min(ROUND, u + e)),
    p = plan(u);
  const l = Math.hypot(c.x - a.x, c.z - a.z) || 1;
  const by = out - tuck(y, p.z);
  return v(p.x + ((c.z - a.z) / l) * by, y, p.z - ((c.x - a.x) / l) * by);
}
export const skin =
  (s: number, out = 0): Surface =>
  (u, y) => {
    const p = skinAt(u, y, out);
    p.x *= s;
    return p;
  };
/** Half-width of the side at a height and distance along the car. */
export const sideAt = (y: number, z: number, out = 0) => skinAt(uAt(z), y, out).x;

// --- Tops of the guards, the bonnet and the cowl --------------------------------------------------

/** The bottom of the glass, along the doors and round the tail. */
export const belt = through([
  [-0.45, 0.776],
  [0.55, 0.774],
  [2, 0.764],
]);
/** The crown of the front guard. */
export const crown = through([
  [-1.62, 0.77],
  [-1.3, 0.782],
  [-0.9, 0.789],
  [-0.6, 0.789],
  [-0.45, 0.785],
]);
/** Where the side turns over into the top of the guard. */
export const turn = through([
  [-1.8, 0.662],
  [-1.7, 0.692],
  [-1.6, 0.713],
  [-1.3, 0.727],
  [-0.9, 0.735],
  [-0.45, 0.737],
]);
/** The bonnet's side gap: its distance from the middle, and its height. */
export const gapX = through([
  [-1.8, 0.695],
  [-1.6, 0.7],
  [-0.4, 0.728],
]);
const gapY = through([
  [-1.66, 0.75],
  [-1.3, 0.772],
  [-0.9, 0.79],
  [-0.4, 0.807],
]);
/** The top of the nose panel, under the bonnet's lip. */
export const LIP = 0.661;
const ROLL = { z: -1.665, depth: 0.128 };

/** The bonnet's edge from its lip (0), over the rolled front (1), and back to the cowl (2). */
export function bonnetEdge(t: number): { y: number; z: number; top: number } {
  const y = gapY(ROLL.z);
  if (t >= 1) {
    const z = mix(ROLL.z, BONNET, t - 1);
    return { y: gapY(z), z, top: 1 };
  }
  const a = (t * Math.PI) / 2;
  const z = ROLL.z - ROLL.depth * Math.cos(a) ** 0.85,
    top = Math.sin(a) ** 0.85;
  return { y: mix(LIP + 0.004, y, top), z, top };
}
/** How far the pressed centre and the crown stand above the edge. */
export function bonnetRise(x: number, z: number, top: number): number {
  const edge = 1 - (x / gapX(z)) ** 2;
  const wide = mix(0.3, 0.4, ease(z, -1.55, -0.7));
  return (
    top * 0.012 * edge + 0.017 * ease(z, -1.63, -1.48) * (1 - ease(Math.abs(x), wide - 0.03, wide + 0.035))
  );
}
/** The bonnet is bowed forward in the middle, like the nose under it. */
export const noseBow = (x: number) => 0.01 * (x / 0.7) ** 2;

/** The panel between the bonnet and the windscreen. */
export const cowl = (x: number, z: number) => {
  const back = gapY(BONNET) + bonnetRise(x, BONNET, 1);
  return mix(back, SCREEN.y + 0.004, ease(z, BONNET, SCREEN.z - 0.01));
};

// --- Openings ------------------------------------------------------------------------------------

/** Wheel openings as z and y, from the front of each to its back. */
export const FRONT_ARCH: Line = rounded([
  [-1.552, 0.2],
  [-1.5, 0.385, 0.09],
  [-1.385, 0.467, 0.09],
  [-1.0, 0.467, 0.15],
  [-0.79, 0.35, 0.16],
  [-0.646, SILL],
]);
export const REAR_ARCH: Line = rounded([
  [0.742, SILL],
  [0.79, 0.172, 0.07],
  [0.91, 0.274, 0.1],
  [1.345, 0.28, 0.13],
  [1.525, 0.213, 0.09],
  [1.606, 0.058],
]);

export const GRILLE = { x: 0.727, low: 0.35, high: 0.648, bar: 0.499 };
export const LAMP = { x: 0.603, y: 0.499, z: -1.806 };

// --- Cab and hardtop ------------------------------------------------------------------------------

export const SCREEN = { y: 0.802, z: -0.406, top: 1.319, back: -0.128 };
export const screenZ = (y: number) => mix(SCREEN.z, SCREEN.back, (y - SCREEN.y) / (SCREEN.top - SCREEN.y));
/** Half-width of the glass and pillars. */
export const cabX = (y: number) => 0.8 - 0.118 * (y - 0.774);
export const cab =
  (s: number, inset = 0): Surface =>
  (z, y) =>
    v(s * (cabX(y) - inset), y, z);
/** The hardtop's back slopes forward: how far back it is at a height. */
export const gateZ = (y: number) => 1.945 - 0.1825 * (y - 0.774);
export const ROOF_EDGE = 1.306;

const CORNER = 0.045,
  STRAIGHT = 1.8,
  TURN = 1.9,
  BACK = TURN + (CORNER * Math.PI) / 2,
  ACROSS = 0.755;
/** Distances round the hardtop's rear post: from behind the side window, round the corner, a little across the back. */
export const POST = [
  STRAIGHT - 0.006,
  STRAIGHT,
  ...Array.from({ length: 8 }, (_, i) => mix(TURN, BACK, i / 7)),
  BACK + 0.02,
];
/** Distance round the hardtop to the middle of its back. */
export const HARDTOP = BACK + ACROSS;
/** Where on the hardtop's back `x` is at a height. */
export const uBack = (x: number, y: number) => BACK + ACROSS * (1 - x / (cabX(y) - CORNER));
/** The hardtop, from the back of the door round the corner to the middle of the liftgate. */
export const hardtop =
  (s: number, inset = 0): Surface =>
  (u, y) => {
    const x = cabX(y),
      back = gateZ(y);
    if (u <= STRAIGHT) return v(s * (x - inset), y, u);
    if (u <= TURN)
      return v(s * (x - inset), y, mix(STRAIGHT, back - CORNER, (u - STRAIGHT) / (TURN - STRAIGHT)));
    if (u <= BACK) {
      const a = (u - TURN) / CORNER,
        r = CORNER - inset;
      return v(s * (x - CORNER + r * Math.cos(a)), y, back - CORNER + r * Math.sin(a));
    }
    return v(s * (x - CORNER) * (1 - (u - BACK) / ACROSS), y, back - inset);
  };

/** The roof's edge seen from above, and its height over that edge. */
export const ROOF = { front: -0.182, back: 1.874, side: 0.757 };
export const roofFront = (x: number) => ROOF.front + 0.035 * (x / ROOF.side) ** 2;
export const roofLip = through([
  [-0.18, 1.312],
  [0.6, 1.316],
  [1.874, 1.31],
]);
const rise = through([
  [0, 0],
  [0.008, 0.016],
  [0.03, 0.036],
  [0.07, 0.055],
  [0.15, 0.071],
  [0.35, 0.084],
  [0.8, 0.09],
]);
const section = through([
  [0, 1],
  [0.5, 0.955],
  [0.72, 0.86],
  [0.86, 0.7],
  [0.94, 0.48],
  [0.98, 0.25],
  [1, 0],
]);
export const roofTop = (x: number, z: number) =>
  0.012 +
  rise(Math.max(0, Math.min(z - roofFront(x), ROOF.back - z))) *
    section(Math.min(1, Math.abs(x) / ROOF.side));
