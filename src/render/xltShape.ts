import * as T from 'three';
import { curve, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of the PX MkII Ranger XLT, measured from two photographs of the real car. The cameras were worked
 * out from the size of its number plates, Ford's published lengths and points that appear on both sides.
 * Lengths are in metres: x across, y up, z backwards, with the wheels at z ±1.61.
 * They show little of the sides, so the doors, windows, tray and pillars are measured from a photograph of
 * the same model taken side on (Wikimedia Commons, "Ford Ranger Limited Seitenansicht"). The front wheel
 * openings are a little higher than the car's, because the game's springs travel further.
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep;

export const AXLE = 1.61;
/** Shut lines: front of the front door, between the doors, behind the back door, and the end of the cab. */
export const DOOR = -0.985;
export const PILLAR = 0.075;
export const BACK = 0.949;
export const CAB = 1.06;
export const SILL = -0.035;
/** The back corner of the bonnet, on the shoulder. */
export const COWL = -1.235;
/** The front of the bonnet's side edge, over the tip of the lamp. */
export const TIP = -2.12;

/** The body from above, as x and z: round the nose from the middle, then back along the side. */
const NOSE: Line = curve([
  [0, -2.495],
  [0.2, -2.49],
  [0.4, -2.468],
  [0.55, -2.42],
  [0.68, -2.35],
  [0.78, -2.265],
  [0.85, -2.165],
  [0.885, -2.06],
  [0.898, -1.95],
  [0.902, -1.8],
  [0.903, -1.65],
]);
const along = through([
  [-1.65, 0.903],
  [-1.3, 0.904],
  [-0.9, 0.906],
  [0, 0.909],
  [1.1, 0.908],
  [1.7, 0.905],
  [2.2, 0.898],
  [2.5, 0.89],
]);
/** Half-width of the side at its widest, front to back. */
function plan(z: number): number {
  if (z >= -1.65) return along(z);
  const i = NOSE.findIndex((p) => p[1] >= z);
  if (i <= 0) return 0;
  const [a, b] = [NOSE[i - 1], NOSE[i]];
  return mix(a[0], b[0], (z - a[1]) / (b[1] - a[1]));
}
/** The nose leans back as it rises. */
const slope = (z: number) => 0.13 * (1 - ease(z, -2.15, -1.7));

/** How far the side moves in or out with height, from the sill to the edge of the roof. */
const section = through([
  [-0.1, -0.05],
  [-0.035, -0.03],
  [0.05, -0.014],
  [0.13, -0.008],
  [0.2, -0.013],
  [0.3, -0.005],
  [0.42, -0.001],
  [0.52, -0.001],
  [0.6, -0.009],
  [0.69, -0.027],
  [0.74, -0.045],
  [0.78, -0.063],
  [0.87, -0.098],
  [0.985, -0.127],
  [1.1, -0.164],
  [1.2, -0.207],
  [1.26, -0.24],
]);
/** Height of the shoulder where the guard rolls over into the bonnet, and how deep the roll is. */
export const shoulder = through([
  [-2.5, 0.52],
  [-2.3, 0.575],
  [TIP, 0.616],
  [-1.95, 0.64],
  [-1.7, 0.682],
  [-1.4, 0.724],
  [-1.15, 0.757],
  [-0.95, 0.782],
]);
export const deep = through([
  [-2.2, 0.025],
  [-1.9, 0.065],
  [-1.5, 0.1],
  [-0.95, 0.12],
]);
const SHARP = 5.5;

function baseZ(y: number, z: number): number {
  let base = z;
  for (let i = 0; i < 6; i++) base = z - slope(base) * (y - 0.1);
  return base;
}
const wide = (y: number, z: number) => plan(baseZ(y, z));

/** Half-width of the body at a height, windows included. */
export function sideAt(y: number, z: number): number {
  const edge = wide(y, z);
  const door = edge + section(y);
  // The roll ends at the front of the door.
  const back = ease(z, COWL, DOOR - 0.002);
  if (back >= 1) return door;
  const start = shoulder(z) - deep(z);
  if (y <= start) return door;
  const share = Math.min(1, (y - start) / deep(z)),
    guard = (edge + section(start)) * (1 - share ** 2) ** (1 / SHARP);
  return mix(guard, door, back);
}
export const skin =
  (s: number, out = 0): Surface =>
  (z, y) =>
    v(s * (sideAt(y, z) + out), y, z);

/** Height of the tray's rail. */
export const rail = through([
  [1.06, 0.817],
  [1.8, 0.824],
  [2.66, 0.832],
]);
/** The tray's side: like the doors up to the rail, where it rolls over under the cover. */
export function trayAt(y: number, z: number): number {
  const top = rail(z),
    roll = 0.075,
    t = Math.min(1, Math.max(0, (y - top + roll) / roll));
  const straight = y < 0.65 ? y : 0.65 + 0.04 * (1 - Math.exp((0.65 - y) / 0.04));
  return plan(z) + section(straight) - 0.05 * (1 - Math.sqrt(1 - t * t));
}
export const tray =
  (s: number, out = 0): Surface =>
  (z, y) =>
    v(s * (trayAt(y, z) + out), y, z);

/** The foot of the bonnet's shoulder, and the half-width there: the lower edge of the bonnet. */
export const foot = (z: number) => shoulder(z) - deep(z);
export const edge = (z: number) => wide(foot(z), z) + section(foot(z));
const crown = through([
  [-2.45, 0.028],
  [-2.3, 0.045],
  [-2.05, 0.062],
  [-1.7, 0.066],
  [-1.3, 0.058],
  [-1.0, 0.045],
]);
/** The top of the bonnet: a raised middle, and a broader step inside each guard. */
export function bonnet(x: number, z: number): number {
  const a = Math.abs(x),
    share = Math.min(1, a / edge(z)),
    fade = ease(z, -2.36, -2.05);
  const inner = mix(0.15, 0.225, ease(z, -2.3, -1.15)),
    outer = mix(0.53, 0.59, ease(z, -2.1, -1.4));
  const press =
    fade * (0.008 * (1 - ease(a, inner - 0.012, inner + 0.03)) - 0.014 * ease(a, outer - 0.01, outer + 0.05));
  return (
    foot(z) +
    deep(z) * Math.sqrt(1 - share ** SHARP) +
    crown(z) * (1 - share ** 2.4) +
    press * (1 - share ** 6)
  );
}
/** Back edge of the bonnet, curved like the foot of the windscreen. */
export const bonnetBack = (x: number) => -1.335 + (COWL + 1.335) * (x / 0.85) ** 2;
/** Height of the bonnet's front lip: over the grille, then along the top of the lamps. */
export const brow = through([
  [0, 0.541],
  [0.3, 0.538],
  [0.45, 0.535],
  [0.62, 0.56],
  [0.76, 0.582],
  [0.82, 0.598],
]);

/** The nose followed by its distance from the middle of the car. */
const run = NOSE.reduce<number[]>(
  (all, [x, z], i) => (i ? [...all, all[i - 1] + Math.hypot(x - NOSE[i - 1][0], z - NOSE[i - 1][1])] : [0]),
  [],
);
export const nose =
  (s: number, out = 0): Surface =>
  (u, y) => {
    let i = 1;
    while (i < run.length - 1 && run[i] < u) i++;
    const l = run[i] - run[i - 1],
      t = (u - run[i - 1]) / l,
      [ax, az] = NOSE[i - 1],
      [bx, bz] = NOSE[i];
    const nx = -(bz - az) / l,
      nz = (bx - ax) / l,
      x = mix(ax, bx, t),
      z = mix(az, bz, t);
    return v(
      s * (x + section(y) * ease(x, 0.55, 0.8) + Math.abs(nx) * out),
      y,
      z + slope(z) * (y - 0.1) - Math.abs(nz) * out,
    );
  };
/** Distance round the nose at a half-width. */
export function around(x: number): number {
  const i = Math.max(
    1,
    NOSE.findIndex((p) => p[0] >= x),
  );
  return mix(run[i - 1], run[i], (x - NOSE[i - 1][0]) / (NOSE[i][0] - NOSE[i - 1][0]));
}
/** Distance round the nose where the side is at `z`, at a height. */
export function roundTo(y: number, z: number): number {
  const at = baseZ(y, z);
  const i = Math.max(
    1,
    NOSE.findIndex((p) => p[1] >= at),
  );
  return mix(run[i - 1], run[i], (at - NOSE[i - 1][1]) / (NOSE[i][1] - NOSE[i - 1][1]));
}
type Corner = [number, number, number?];
/** An outline given by half-width and height, laid round the nose. */
export const wrap = (line: Corner[]): Corner[] => line.map(([x, y, r]) => [around(x), y, r]);

/** The headlamp's outline, from its bottom inner corner. */
export const HEADLAMP: Corner[] = wrap([
  [0.542, 0.384, 0.02],
  [0.69, 0.411, 0.05],
  [0.79, 0.434, 0.06],
  [0.833, 0.49, 0.04],
  [0.836, 0.578, 0.02],
  [0.812, 0.588, 0.015],
  [0.625, 0.556, 0.1],
  [0.462, 0.53, 0.008],
  [0.51, 0.494, 0.04],
  [0.553, 0.44, 0.03],
]);
export const BULB = { u: around(0.728), y: 0.51 };
/** Outer edge of the chrome round the grille, down its right half from the top. */
export const SURROUND: Corner[] = [
  [0.44, 0.531, 0.045],
  [0.541, 0.43, 0.04],
  [0.523, 0.3, 0.03],
  [0.504, 0.262, 0.03],
  [0.46, 0.1, 0.02],
];
/** The grille's opening inside it. */
export const OPENING: Corner[] = [
  [0.385, 0.478, 0.02],
  [0.482, 0.43, 0.025],
  [0.462, 0.292, 0.03],
  [0.368, 0.272, 0.02],
];

// --- Windscreen, windows and roof -----------------------------------------------------------------

export const SCREEN = { low: 0.802, top: 1.216, foot: 0.74, head: 0.616 };
/** The windscreen, as x and y: curved across and raked back. */
export const screen =
  (out = 0): Surface =>
  (x, y) => {
    const low = -1.27 + 0.15 * (x / 0.74) ** 2,
      top = -0.49 + 0.13 * (x / 0.616) ** 2;
    return v(x, y + out * 0.86, mix(low, top, (y - SCREEN.low) / (SCREEN.top - SCREEN.low)) - out * 0.5);
  };
/** Where the pillar beside the screen turns the corner into the side of the car. */
export const post = through([
  [0.8, -1.0],
  [0.9, -0.85],
  [1.0, -0.69],
  [1.1, -0.505],
  [1.216, -0.255],
]);

/** The roof's edge, where it meets the sides, and its height down the middle. */
export const roofEdge = through([
  [-0.36, 1.2],
  [-0.2, 1.22],
  [0, 1.234],
  [0.35, 1.242],
  [0.7, 1.238],
  [1.0, 1.218],
]);
const top = through([
  [-0.5, 1.228],
  [-0.38, 1.262],
  [-0.15, 1.29],
  [0.2, 1.306],
  [0.5, 1.307],
  [0.8, 1.294],
  [1.03, 1.264],
]);
export function roofAt(share: number, z: number): number {
  const e = roofEdge(z),
    x = Math.abs(share);
  // Two shallow channels run its length.
  const channel =
    0.005 * (ease(x, 0.66, 0.7) - ease(x, 0.76, 0.8)) * ease(z, -0.15, 0.05) * (1 - ease(z, 0.75, 0.9));
  return e + (top(z) - e) * (1 - x ** 2.6) ** 0.6 - channel;
}
/** The back of the cab, which leans forward: its middle, and further forward at the corners. */
export const cabBack =
  (out = 0): Surface =>
  (x, y) =>
    v(-x, y, 1.095 - 0.12 * (y - 0.86) - 0.045 * (Math.abs(x) / 0.72) ** 4 + out);
/** The back edge of the cab's side, as z and y: upright, then forward beside the window. */
export const REAR_POST: Line = [
  [CAB, 0.8],
  [1.054, 0.9],
  [1.044, 1.0],
  [1.025, 1.1],
  [1.002, 1.17],
  [0.975, roofEdge(0.975)],
];
/** Where that edge is at a height. */
export function postBack(y: number): number {
  const i = REAR_POST.findIndex((p) => p[1] >= y);
  if (i < 0) return REAR_POST[REAR_POST.length - 1][0];
  if (!i) return CAB;
  const [a, b] = [REAR_POST[i - 1], REAR_POST[i]];
  return mix(a[0], b[0], (y - a[1]) / (b[1] - a[1]));
}
/** Half-width where the back of the cab turns the corner into its side. */
export const turn = (y: number) => sideAt(y, 0.9) - 0.055;

/** The dark band of both side windows, as z and y. */
export const GLASSHOUSE: [number, number, number?][] = [
  [-0.87, 0.773, 0.015],
  [-0.733, 0.925, 0.03],
  [-0.513, 1.051, 0.1],
  [-0.277, 1.156, 0.1],
  [-0.094, 1.195, 0.1],
  [0.2, 1.206, 0.1],
  [0.72, 1.2, 0.06],
  [0.85, 1.169, 0.05],
  [0.888, 1.02, 0.05],
  [0.87, 0.9, 0.06],
  [0.79, 0.84, 0.08],
  [0.607, 0.803, 0.1],
  [0.19, 0.778],
  [0.07, 0.773],
  [-0.64, 0.755],
];
/** Glass in the front door, and in the back one. */
export const PANES: [number, number, number?][][] = [
  [
    [-0.82, 0.785, 0.015],
    [-0.71, 0.905, 0.03],
    [-0.5, 1.026, 0.1],
    [-0.27, 1.13, 0.1],
    [-0.1, 1.162, 0.05],
    [0.013, 1.168, 0.015],
    [-0.015, 0.785, 0.02],
  ],
  [
    [0.177, 0.795, 0.02],
    [0.18, 1.176, 0.025],
    [0.8, 1.168, 0.04],
    [0.8, 0.866, 0.05],
    [0.607, 0.82, 0.1],
  ],
];

// --- Tail -----------------------------------------------------------------------------------------

/** The tailgate from the side: upright to a fold, then leaning forward to its lip. */
export const tailAt = through([
  [0.12, 2.716],
  [0.25, 2.716],
  [0.37, 2.71],
  [0.465, 2.703],
  [0.485, 2.696],
  [0.6, 2.676],
  [0.72, 2.658],
  [0.8, 2.646],
  [0.84, 2.632],
]);
export const GATE = { half: 0.722, low: 0.255, top: 0.832, fold: 0.475 };
export const tail =
  (out = 0): Surface =>
  (x, y) =>
    v(-x, y, tailAt(y) + 0.012 * (1 - (x / 0.72) ** 2) + out);
/** The corner beside it from above: half-width against distance behind the edge of the gate. */
export const CORNER: Line = curve([
  [0.724, 0],
  [0.78, -0.004],
  [0.828, -0.02],
  [0.86, -0.055],
  [0.876, -0.11],
  [0.883, -0.17],
  [0.887, -0.23],
]);
export const REACH = 0.23;
/** That corner, as a share of the way round to the side, and a height. */
export const corner =
  (s: number, out = 0): Surface =>
  (t, y) => {
    const at = T.MathUtils.clamp(t, 0, 1) * (CORNER.length - 1),
      i = Math.min(CORNER.length - 2, Math.floor(at)),
      k = at - i,
      [ax, az] = CORNER[i],
      [bx, bz] = CORNER[i + 1],
      l = Math.hypot(bx - ax, bz - az);
    const z = tailAt(y) + mix(az, bz, k),
      end = trayAt(y, tailAt(y) - REACH);
    const x = 0.724 + ((mix(ax, bx, k) - 0.724) / 0.163) * (end - 0.724);
    return v(s * (x + (Math.abs(bz - az) / l) * out), y, z + ((bx - ax) / l) * out);
  };

// --- Openings, as z and y, from the front of each arch to its back ----------------------------------

export const FRONT_ARCH: Line = curve([
  [-2.068, 0.02],
  [-2.05, 0.13],
  [-2.005, 0.24],
  [-1.92, 0.345],
  [-1.79, 0.415],
  [-1.64, 0.437],
  [-1.48, 0.428],
  [-1.34, 0.378],
  [-1.235, 0.285],
  [-1.17, 0.17],
  [-1.135, 0.06],
  [-1.12, SILL],
]);
export const FRONT_FLARE: Line = curve([
  [-2.115, 0.03],
  [-2.105, 0.15],
  [-2.075, 0.29],
  [-1.99, 0.42],
  [-1.83, 0.512],
  [-1.64, 0.54],
  [-1.45, 0.527],
  [-1.27, 0.465],
  [-1.145, 0.345],
  [-1.08, 0.2],
  [-1.05, 0.07],
  [-1.04, SILL],
]);
/** The back wheel's opening is the front one's, turned round. */
const mirrored = (line: Line): Line => line.map(([z, y]): [number, number] => [-z, y]).reverse();
export const REAR_ARCH = mirrored(FRONT_ARCH);
export const REAR_FLARE: Line = curve([
  [1.074, SILL],
  [1.08, 0.065],
  [1.115, 0.185],
  [1.185, 0.318],
  [1.3, 0.424],
  [1.46, 0.495],
  [1.64, 0.53],
  [1.83, 0.51],
  [1.99, 0.42],
  [2.075, 0.29],
  [2.115, 0.15],
  [2.125, 0.03],
]);
/** How far the arches stand out from the middle of the car: Ford's 1,860 mm. */
export const FLARE = 0.93;

/** The front door's shut line, from under the door up the front and over the window; the back door's; as z and y. */
export const SHUT: Line = curve([
  [-0.76, 0.0],
  [-0.86, 0.004],
  [-0.925, 0.04],
  [-0.965, 0.13],
  [-0.985, 0.32],
  [-0.985, 0.6],
  [-0.948, 0.8],
  [-0.885, 0.875],
  [-0.77, 0.945],
  [-0.55, 1.08],
  [-0.3, 1.185],
  [-0.1, 1.218],
  [0.3, 1.23],
  [0.76, 1.222],
  [0.89, 1.19],
  [0.93, 1.05],
  [BACK, 0.72],
  [0.94, 0.4],
  [0.92, 0.2],
  [0.895, 0.06],
  [0.84, 0.01],
  [0.76, 0.0],
]);
