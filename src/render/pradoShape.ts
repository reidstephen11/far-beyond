import * as T from 'three';
import { curve, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of the 120 Series Prado, measured from three photographs of the owner's car. The cameras
 * were worked out from the 2.79 m wheelbase, the 17-inch wheels and points seen in more than one of
 * them. Lengths are in metres: x across, y up, z backwards, with the wheels at z ±1.395.
 * The wheel openings are 15 mm higher than the car's, because the game's springs travel further.
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep;

export const AXLE = 1.395;
/** Shut lines: front of the front door, between the doors, and the tail of the side panels. */
export const DOOR = -0.83;
export const PILLAR = 0.27;
export const SILL = 0.07;
/** The back corner of the bonnet, on the shoulder. */
export const COWL = -0.93;
/** The fold pressed along the doors. */
export const FOLD = 0.375;

/** Half-width of the side at its widest, front to back. The nose turns in sharply round the lamps. */
export const plan = through([
  [-2.03, 0],
  [-2.022, 0.2],
  [-2.0, 0.4],
  [-1.965, 0.55],
  [-1.915, 0.68],
  [-1.86, 0.76],
  [-1.79, 0.815],
  [-1.7, 0.85],
  [-1.55, 0.874],
  [-1.3, 0.888],
  [-1.0, 0.898],
  [-0.6, 0.907],
  [0, 0.913],
  [1.1, 0.913],
  [1.6, 0.908],
  [1.95, 0.9],
]);
/** The nose leans back as it rises. */
export const lean = (y: number, z: number) => 0.3 * (y - 0.45) * (1 - ease(z, -1.75, -1.35));

/** How far the side moves in or out with height, from the sill to the edge of the roof. */
const section = through([
  [0.03, -0.045],
  [0.07, -0.03],
  [0.13, -0.013],
  [0.22, -0.003],
  [0.34, 0.001],
  [FOLD - 0.004, 0],
  [FOLD + 0.004, -0.008],
  [0.5, -0.007],
  [0.62, -0.014],
  [0.72, -0.027],
  [0.8, -0.045],
  [0.87, -0.066],
  [1.0, -0.109],
  [1.15, -0.159],
  [1.3, -0.21],
  [1.36, -0.232],
]);
/** Height of the shoulder where the guard rolls over into the bonnet, and how deep the roll is. */
export const shoulder = through([
  [-2.0, 0.63],
  [-1.9, 0.668],
  [-1.8, 0.694],
  [-1.684, 0.716],
  [-1.44, 0.772],
  [-1.137, 0.822],
  [-0.93, 0.852],
  [-0.8, 0.866],
]);
export const deep = through([
  [-1.72, 0.058],
  [-1.5, 0.09],
  [-1.2, 0.125],
  [-0.9, 0.14],
]);
const SHARP = 7;

/** Half-width of the body at a height, windows included. */
export function sideAt(y: number, z: number): number {
  const wide = plan(z - lean(y, z));
  const door = wide + section(y);
  // The roll ends at the foot of the windscreen pillar.
  const back = ease(z, COWL, -0.866);
  if (back >= 1) return door;
  const start = shoulder(z) - deep(z);
  if (y <= start) return door;
  const share = Math.min(1, (y - start) / deep(z)),
    guard = (wide + section(start)) * (1 - share) ** (1 / SHARP);
  return mix(guard, door, back);
}
export const skin =
  (s: number, out = 0): Surface =>
  (z, y) =>
    v(s * (sideAt(y, z) + out), y, z);

/** The foot of that shoulder, and the half-width there: the lower edge of the bonnet. */
export const foot = (z: number) => shoulder(z) - deep(z);
export const edge = (z: number) => plan(z - lean(foot(z), z)) + section(foot(z));
/** The top of the bonnet: a broad raised middle between two soft creases. */
export function bonnet(x: number, z: number): number {
  const a = Math.abs(x),
    start = foot(z),
    share = Math.min(1, a / edge(z));
  const pad = 0.02 * (1 - ease(a, 0.46, 0.6)) * ease(z, -1.98, -1.6) - 0.006 * (1 - ease(a, 0, 0.5));
  return start + deep(z) * (1 - share ** SHARP) + pad;
}
/** Back edge of the bonnet, curved like the foot of the windscreen. */
export const bonnetBack = (x: number) => -1.045 + (COWL + 1.045) * (x / 0.87) ** 2;
/** Height of the bonnet's front lip: over the grille, then along the top of the lamps. */
export const brow = through([
  [0, 0.618],
  [0.46, 0.616],
  [0.6, 0.63],
  [0.75, 0.645],
  [0.83, 0.658],
]);

/** The nose, as x and y: it faces forward in the middle and turns to the side round the lamps. */
export const PLAN: Line = curve([
  [0, -2.03],
  [0.2, -2.022],
  [0.4, -2.0],
  [0.55, -1.965],
  [0.68, -1.915],
  [0.76, -1.86],
  [0.815, -1.79],
  [0.85, -1.7],
  [0.866, -1.6],
]);
/** The nose followed by its distance from the middle of the car. */
const run = PLAN.reduce<number[]>(
  (all, [x, z], i) => (i ? [...all, all[i - 1] + Math.hypot(x - PLAN[i - 1][0], z - PLAN[i - 1][1])] : [0]),
  [],
);
export const nose =
  (s: number, out = 0): Surface =>
  (u, y) => {
    let i = 1;
    while (i < run.length - 1 && run[i] < u) i++;
    const t = (u - run[i - 1]) / (run[i] - run[i - 1]),
      [ax, az] = PLAN[i - 1],
      [bx, bz] = PLAN[i],
      l = run[i] - run[i - 1];
    // Square to the plan, away from the car.
    const nx = -(bz - az) / l,
      nz = (bx - ax) / l;
    const z = mix(az, bz, t);
    const w = Math.max(0, ease(mix(ax, bx, t), 0.55, 0.8));
    return v(
      s * (mix(ax, bx, t) + section(y) * w + Math.abs(nx) * out),
      y,
      z + 0.3 * (y - 0.45) - Math.abs(nz) * out,
    );
  };
/** Distance round the nose at a half-width. */
export function around(x: number): number {
  const i = Math.max(
    1,
    PLAN.findIndex((p) => p[0] >= x),
  );
  return mix(run[i - 1], run[i], (x - PLAN[i - 1][0]) / (PLAN[i][0] - PLAN[i - 1][0]));
}

/** The headlamp's outline on the nose, from its bottom inner corner. */
export const HEADLAMP: [number, number, number?][] = [
  [0.462, 0.378, 0.02],
  [0.66, 0.385, 0.05],
  [0.8, 0.42, 0.06],
  [0.87, 0.52, 0.05],
  [0.935, 0.655, 0.01],
  [0.74, 0.637, 0.1],
  [0.5, 0.602, 0.02],
];
/** Lens centres, for the beams. */
export const BULB = { u: 0.62, y: 0.5 };

// --- Windscreen, windows and roof -----------------------------------------------------------------

export const SCREEN = { low: 0.834, top: 1.272, foot: 0.735, head: 0.618 };
/** The windscreen, as x and y: curved across and raked back. */
export const screen =
  (out = 0): Surface =>
  (x, y) => {
    const low = -1.0 + 0.075 * (x / 0.735) ** 2,
      top = -0.335 + 0.085 * (x / 0.618) ** 2;
    return v(x, y + out * 0.84, mix(low, top, (y - SCREEN.low) / (SCREEN.top - SCREEN.low)) - out * 0.55);
  };
/** Where the pillar beside the screen turns the corner into the side of the car. */
export const post = (y: number) => mix(-0.868, -0.185, (y - SCREEN.low) / (SCREEN.top - SCREEN.low));

/** The roof's edge, where it meets the sides, and its height down the middle. */
export const roofEdge = through([
  [-0.25, 1.262],
  [-0.1, 1.303],
  [0.1, 1.334],
  [0.5, 1.352],
  [1.2, 1.356],
  [1.75, 1.344],
  [2.06, 1.318],
]);
const crown = through([
  [-0.35, 1.285],
  [-0.25, 1.32],
  [-0.05, 1.363],
  [0.3, 1.402],
  [0.8, 1.42],
  [1.3, 1.42],
  [1.8, 1.405],
  [2.08, 1.378],
]);
export function roofAt(share: number, z: number): number {
  const e = roofEdge(z);
  // Two shallow channels run its length.
  const x = Math.abs(share),
    channel = 0.006 * (ease(x, 0.7, 0.74) - ease(x, 0.8, 0.84)) * ease(z, 0, 0.25) * (1 - ease(z, 1.8, 2));
  return e + (crown(z) - e) * (1 - x ** 2.5) ** 0.6 - channel;
}

/** The dark band of windows, doors and quarter light together, as z and y. */
export const GLASSHOUSE: [number, number, number?][] = [
  [-0.63, 0.79, 0.015],
  [-0.56, 0.93, 0.03],
  [-0.38, 1.112, 0.1],
  [-0.13, 1.233, 0.1],
  [0.1, 1.288, 0.1],
  [0.32, 1.311, 0.1],
  [1.1, 1.322, 0.1],
  [1.775, 1.302, 0.075],
  [1.908, 1.055, 0.05],
  [1.67, 0.876, 0.09],
  [1.18, 0.859],
  [0.28, 0.813],
];
/** Glass in the front door, the back door with its fixed light, and the quarter. */
export const PANES: [number, number, number?][][] = [
  [
    [-0.6, 0.808, 0.015],
    [-0.54, 0.926, 0.03],
    [-0.372, 1.097, 0.1],
    [-0.127, 1.216, 0.1],
    [0.09, 1.268, 0.06],
    [0.2, 1.28, 0.02],
    [0.225, 0.829, 0.02],
  ],
  [
    [0.325, 0.834, 0.02],
    [0.352, 1.292, 0.03],
    [0.972, 1.303, 0.012],
    [0.94, 0.862, 0.012],
  ],
  [
    [0.965, 0.864, 0.012],
    [0.998, 1.303, 0.012],
    [1.094, 1.303, 0.02],
    [1.15, 0.872, 0.012],
  ],
  [
    [1.198, 0.877, 0.02],
    [1.142, 1.305, 0.03],
    [1.764, 1.29, 0.075],
    [1.892, 1.054, 0.05],
    [1.662, 0.892, 0.09],
  ],
];

// --- Tail -----------------------------------------------------------------------------------------

/** The tail leans forward as it rises: how far back its corners are. */
export const tailAt = through([
  [0.2, 2.31],
  [0.45, 2.318],
  [0.66, 2.314],
  [0.85, 2.285],
  [1.046, 2.228],
  [1.218, 2.142],
  [1.34, 2.062],
]);
/** The tail from above: half-width against distance behind the corner. */
export const CORNER: Line = curve([
  [0.7, 0.014],
  [0.75, 0.002],
  [0.8, -0.028],
  [0.838, -0.08],
  [0.86, -0.145],
  [0.875, -0.215],
  [0.883, -0.29],
]);
const across = through([
  [0, 0.046],
  [0.3, 0.044],
  [0.5, 0.036],
  [0.7, 0.014],
]);
/** Half-width of the back door, which narrows with the windows. */
export const gate = (y: number) =>
  0.7 *
  through([
    [0.3, 1],
    [0.75, 1],
    [0.95, 0.955],
    [1.34, 0.83],
  ])(y);
/** The back door and its glass, as x and y, seen from behind. */
export const tail =
  (out = 0): Surface =>
  (x, y) =>
    v(-x, y, tailAt(y) + across((Math.abs(x) / gate(y)) * 0.7) + out);
/** The corner beside it, as a share of the way round to the side, and a height. */
export const corner =
  (s: number, out = 0): Surface =>
  (t, y) => {
    const at = T.MathUtils.clamp(t, 0, 1) * (CORNER.length - 1),
      i = Math.min(CORNER.length - 2, Math.floor(at)),
      k = at - i,
      [ax, az] = CORNER[i],
      [bx, bz] = CORNER[i + 1],
      l = Math.hypot(bx - ax, bz - az);
    const g = gate(y),
      z = tailAt(y) + mix(az, bz, k),
      end = sideAt(y, tailAt(y) - 0.29);
    const x = g + ((mix(ax, bx, k) - 0.7) / 0.183) * (end - g);
    return v(s * (x + (Math.abs(bz - az) / l) * out), y, z + ((bx - ax) / l) * out);
  };

// --- Openings, as z and y, from the front of each arch to its back ----------------------------------

export const FRONT_ARCH: Line = curve([
  [-1.838, 0.2],
  [-1.785, 0.292],
  [-1.7, 0.375],
  [-1.573, 0.427],
  [-1.42, 0.447],
  [-1.263, 0.446],
  [-1.15, 0.418],
  [-1.055, 0.355],
  [-0.985, 0.262],
  [-0.94, 0.165],
  [-0.91, SILL],
]);
export const FRONT_FLARE: Line = curve([
  [-1.86, 0.36],
  [-1.8, 0.455],
  [-1.7, 0.535],
  [-1.56, 0.578],
  [-1.4, 0.594],
  [-1.25, 0.597],
  [-1.1, 0.589],
  [-0.98, 0.53],
  [-0.9, 0.44],
  [-0.848, 0.3],
  [-0.842, SILL],
]);
export const REAR_ARCH: Line = curve([
  [0.948, SILL],
  [0.985, 0.18],
  [1.055, 0.29],
  [1.168, 0.388],
  [1.3, 0.45],
  [1.465, 0.472],
  [1.6, 0.448],
  [1.705, 0.375],
  [1.785, 0.26],
  [1.84, 0.14],
  [1.862, 0.06],
]);
export const REAR_FLARE: Line = curve([
  [0.885, SILL],
  [0.888, 0.25],
  [0.905, 0.4],
  [1.01, 0.512],
  [1.18, 0.586],
  [1.33, 0.612],
  [1.5, 0.62],
  [1.64, 0.603],
  [1.76, 0.55],
  [1.85, 0.47],
  [1.895, 0.43],
]);
/** How far the flares stand out from the middle of the car. */
export const FLARE = 0.9375;
