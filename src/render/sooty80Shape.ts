import * as T from 'three';
import { curve, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of an 80 Series LandCruiser, measured from seven photographs of one car taken all round
 * it. The cameras were worked out from the 2.85 m wheelbase and forty points seen in several of
 * them. Lengths are in metres: x across, y up, z backwards, with the wheels at z ±1.425.
 * The body sits level with its lower window line at y 0.75, which allows for Sooty's lift.
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep;

export const AXLE = 1.425;
/** Bottom of the doors, and the chrome strip under the windows. */
export const SILL = 0.03;
export const BELT = 0.749;

/** Half-width of the side at its widest, front to back. */
export const plan = through([
  [-2.06, 0.765],
  [-2.02, 0.792],
  [-1.98, 0.815],
  [-1.946, 0.836],
  [-1.884, 0.862],
  [-1.8, 0.88],
  [-1.65, 0.89],
  [-1.45, 0.895],
  [-1.1, 0.898],
  [-0.72, 0.901],
  [0.33, 0.9],
  [1.25, 0.899],
  [1.75, 0.893],
  [1.96, 0.89],
  [2.26, 0.885],
  [2.33, 0.876],
]);

/** How far the side moves in with height: a barrel-sided door, a rolled shoulder, then the windows. */
const section = through([
  [0, -0.098],
  [0.023, -0.076],
  [0.055, -0.053],
  [0.093, -0.033],
  [0.155, -0.012],
  [0.21, -0.003],
  [0.27, -0.0005],
  [0.36, 0],
  [0.48, -0.0055],
  [0.575, -0.014],
  [0.61, -0.022],
  [0.635, -0.0305],
  [0.65, -0.037],
  [0.665, -0.047],
  [0.68, -0.0575],
  [0.695, -0.0655],
  [0.715, -0.074],
  [0.735, -0.0815],
  [0.75, -0.0885],
  [0.8, -0.104],
  [1.0, -0.166],
  [1.254, -0.246],
  [1.33, -0.27],
]);
/** The shoulder on the front guard sweeps down behind the lamp and fades out: its height and depth. */
export const crease = through([
  [-1.96, 0.4],
  [-1.92, 0.425],
  [-1.88, 0.455],
  [-1.84, 0.485],
  [-1.762, 0.54],
  [-1.684, 0.573],
  [-1.569, 0.6],
  [-1.49, 0.614],
  [-1.2, 0.641],
  [-0.95, 0.655],
  [-0.72, 0.665],
]);
const fold = through([
  [-1.95, 0.006],
  [-1.88, 0.01],
  [-1.75, 0.026],
  [-1.6, 0.038],
  [-1.4, 0.046],
  [-0.72, 0.05],
]);
/** The lean of the panel above it, and how much of its height rolls over to the bonnet. */
const above = through([
  [-1.9, 0.12],
  [-1.6, 0.28],
  [-1, 0.4],
  [-0.72, 0.42],
]);
const turnover = through([
  [-2, 0.11],
  [-1.88, 0.1],
  [-1.7, 0.062],
  [-1.5, 0.042],
  [-1.2, 0.03],
  [-0.72, 0.024],
]);
/** The join between guard and bonnet, from the top of the lamp to the foot of the windscreen. */
export const joinY = through([
  [-2.045, 0.562],
  [-2.029, 0.572],
  [-1.984, 0.602],
  [-1.939, 0.624],
  [-1.896, 0.64],
  [-1.853, 0.653],
  [-1.791, 0.667],
  [-1.728, 0.677],
  [-1.608, 0.691],
  [-1.528, 0.698],
  [-1.143, 0.724],
  [-0.972, 0.735],
  [-0.8, 0.744],
  [-0.74, 0.752],
  [-0.69, 0.771],
  [-0.655, 0.794],
]);
export const joinX = through([
  [-2.045, 0.742],
  [-1.98, 0.75],
  [-1.86, 0.756],
  [-1.74, 0.765],
  [-1.5, 0.778],
  [-1.32, 0.789],
  [-1.1, 0.792],
  [-0.9, 0.784],
  [-0.76, 0.774],
  [-0.655, 0.76],
]);
export const NOSE = -2.045;
export const FOOT = -0.655;

/** Half-width of the body at a height, windows included. */
export function sideAt(y: number, z: number): number {
  const wide = plan(z),
    door = wide + section(y),
    rear = ease(z, -0.72, -0.6);
  if (rear >= 1) return door;
  const c = crease(z),
    top = joinY(z),
    start = Math.min(c - 0.07, top - 0.13);
  let guard = wide + section(Math.min(y, 0.36)) - 0.018 * ease(y, 0.27, Math.max(0.44, start));
  guard -= fold(z) * ease(y, start, start + 0.11) + above(z) * Math.max(0, y - start - 0.11);
  const roll = turnover(z),
    u = Math.min(1, Math.max(0, (y - top + roll) / roll));
  if (u > 0) guard = mix(guard, joinX(z), 1 - Math.sqrt(1 - u ** 2.2));
  return mix(guard, door, rear);
}
export const skin =
  (s: number, out = 0): Surface =>
  (z, y) =>
    v(s * (sideAt(y, z) + out), y, z);

// --- Bonnet ---------------------------------------------------------------------------------------

/** Front lip of the bonnet, over the lamps and grille. */
export const LIP = 0.564;
/** Back edge of the bonnet, curved like the foot of the windscreen. */
export const bonnetBack = (x: number) => -0.93 + 0.21 * (x / 0.768) ** 2;
/** Height of the bonnet's raised middle by distance behind its lip. */
const crown = through([
  [0, LIP],
  [0.012, 0.588],
  [0.035, 0.617],
  [0.07, 0.646],
  [0.12, 0.674],
  [0.2, 0.7],
  [0.33, 0.724],
  [0.51, 0.745],
  [0.91, 0.782],
  [1.22, 0.808],
  [1.36, 0.817],
]);
/** A pressed ridge runs each side of the middle; outside it the bonnet falls to the guard. */
const RIDGE = 0.64;
export function bonnet(share: number, z: number, first: number, side: number): number {
  const edge = joinY(side),
    top = crown(z - first);
  const a = Math.abs(share);
  if (a <= RIDGE) return top - 0.005 * (a / RIDGE) ** 2 * ease(z - first, 0, 0.3);
  const u = (a - RIDGE) / (1 - RIDGE);
  return mix(top - 0.005 * ease(z - first, 0, 0.3), edge, 0.45 * u + 0.55 * u ** 2.4);
}

// --- Nose -----------------------------------------------------------------------------------------

/** The nose from above, as x and z at lamp height: nearly flat, then round the corner lamp. */
export const PLAN: Line = curve([
  [0, -2.155],
  [0.2, -2.15],
  [0.404, -2.132],
  [0.6, -2.105],
  [0.7, -2.086],
  [0.745, -2.068],
  [0.775, -2.03],
  [0.803, -1.985],
  [0.825, -1.94],
  [0.843, -1.885],
  [0.852, -1.84],
  [0.857, -1.8],
]);
/** The nose followed by its distance from the middle of the car. */
const run = PLAN.reduce<number[]>(
  (all, [x, z], i) => (i ? [...all, all[i - 1] + Math.hypot(x - PLAN[i - 1][0], z - PLAN[i - 1][1])] : [0]),
  [],
);
const LEAN = 0.1;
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
      nz = (bx - ax) / l,
      z = mix(az, bz, t);
    return v(
      s * (mix(ax, bx, t) + Math.abs(nx) * out),
      y,
      z + LEAN * (y - 0.48) * (1 - ease(z, -2.0, -1.84)) - Math.abs(nz) * out,
    );
  };
/** Distance round the nose at a half-width, or at a distance back along the guard. */
export function around(x: number): number {
  const i = Math.max(
    1,
    PLAN.findIndex((p) => p[0] >= x),
  );
  return mix(run[i - 1], run[i], (x - PLAN[i - 1][0]) / (PLAN[i][0] - PLAN[i - 1][0]));
}
export function aroundTo(z: number): number {
  const i = Math.max(
    1,
    PLAN.findIndex((p) => p[1] >= z),
  );
  return mix(run[i - 1], run[i], (z - PLAN[i - 1][1]) / (PLAN[i][1] - PLAN[i - 1][1]));
}
/** Lamp panel: its inner edge, the split between headlamps and corner lamp, and its heights. */
export const LAMPS = { inner: 0.404, split: 0.748, low: 0.4, top: 0.557 };
/** The corner lamp from its bottom front corner, as distance round the nose and height. */
export const CORNER_LAMP: [number, number, number?][] = [
  [around(LAMPS.split), LAMPS.low],
  [aroundTo(-1.968), LAMPS.low, 0.03],
  [aroundTo(-1.892), 0.44, 0.03],
  [aroundTo(-1.876), 0.5, 0.02],
  [aroundTo(-1.892), LAMPS.top, 0.025],
  [around(LAMPS.split), LAMPS.top],
];

// --- Windscreen, windows and roof -----------------------------------------------------------------

export const SCREEN = { low: 0.8, top: 1.25, foot: 0.757, head: 0.63 };
/** The windscreen, as x and y: curved across and raked back at 45 degrees. */
export const screen =
  (out = 0): Surface =>
  (x, y) => {
    const low = -0.762 + 0.107 * (x / 0.757) ** 2,
      top = -0.325 + 0.11 * (x / 0.63) ** 2;
    return v(x, y + out * 0.7, mix(low, top, (y - SCREEN.low) / (SCREEN.top - SCREEN.low)) - out * 0.71);
  };
/** The bright drip strip, as z and y: up the windscreen pillar and back along the gutter. */
export const DRIP: Line = curve([
  [-0.622, 0.752],
  [-0.536, 0.841],
  [-0.395, 1.001],
  [-0.321, 1.075],
  [-0.246, 1.15],
  [-0.196, 1.192],
  [-0.13, 1.23],
  [-0.053, 1.256],
  [0.064, 1.27],
  [0.221, 1.279],
  [0.534, 1.285],
  [1.166, 1.278],
  [1.731, 1.266],
  [2.001, 1.253],
  [2.049, 1.237],
]);
/** Where the strip runs at a height, on the pillar. */
export function post(y: number): number {
  const i = Math.max(
    1,
    DRIP.findIndex((p) => p[1] >= y),
  );
  return mix(DRIP[i - 1][0], DRIP[i][0], (y - DRIP[i - 1][1]) / (DRIP[i][1] - DRIP[i - 1][1]));
}

/** The roof's edge, just above the gutter, and its height down the middle. */
export const roofEdge = through([
  [-0.215, 1.25],
  [-0.12, 1.263],
  [0, 1.275],
  [0.2, 1.288],
  [0.5, 1.294],
  [1.2, 1.287],
  [1.7, 1.275],
  [2.05, 1.262],
  [2.2, 1.255],
]);
const ridgeline = through([
  [-0.3, 1.279],
  [-0.27, 1.291],
  [-0.2, 1.309],
  [-0.1, 1.328],
  [0, 1.341],
  [0.2, 1.36],
  [0.5, 1.374],
  [1.2, 1.376],
  [1.8, 1.368],
  [2.05, 1.357],
  [2.14, 1.342],
  [2.19, 1.318],
  [2.215, 1.29],
]);
export function roofAt(share: number, z: number): number {
  const e = roofEdge(z),
    x = Math.abs(share);
  // Shallow ribs run along it.
  const rib =
    0.004 * Math.max(0, Math.cos(x * 6.5 * Math.PI)) ** 4 * ease(z, 0.35, 0.5) * (1 - ease(z, 1.85, 2));
  return e + (ridgeline(z) - e) * (1 - x ** 1.8) ** 0.6 + (x < 0.85 ? rib : 0);
}
/** Half-width of the roof at its edge. */
export const roofWide = (z: number) => mix(0.63, sideAt(roofEdge(z), Math.max(z, 0)), ease(z, -0.22, 0.05));

/** Glass in the front door, the back door with its fixed light, and the quarter, as z and y. */
export const PANES: [number, number, number?][][] = [
  [
    [-0.497, 0.762, 0.012],
    [-0.418, 0.904],
    [-0.282, 1.05],
    [-0.169, 1.158, 0.03],
    [-0.105, 1.192, 0.04],
    [-0.014, 1.211, 0.06],
    [0.219, 1.223],
    [0.334, 1.222, 0.02],
    [0.283, 0.762, 0.02],
  ],
  [
    [0.42, 0.762, 0.02],
    [0.465, 1.227, 0.02],
    [1.011, 1.221, 0.012],
    [1.063, 0.762, 0.012],
  ],
  [
    [1.09, 0.762, 0.012],
    [1.04, 1.221, 0.012],
    [1.126, 1.216, 0.02],
    [1.16, 0.762, 0.012],
  ],
  [
    [1.302, 0.78, 0.07],
    [1.264, 1.19, 0.055],
    [1.985, 1.191, 0.065],
    [2.03, 1.115],
    [2.078, 0.78, 0.055],
  ],
];
/** The dark louvred panel behind the quarter window. */
export const LOUVRE: [number, number, number?][] = [
  [1.98, 0.753, 0.01],
  [1.98, 1.214, 0.01],
  [2.068, 1.214, 0.05],
  [2.135, 1.07],
  [2.187, 0.84],
  [2.19, 0.753, 0.055],
];

// --- Tail -----------------------------------------------------------------------------------------

/** The tail stands upright behind the lamps, then leans forward: how far back its corners are. */
export const tailAt = through([
  [0.2, 2.414],
  [0.5, 2.415],
  [0.6, 2.412],
  [0.66, 2.4],
  [0.75, 2.375],
  [0.93, 2.333],
  [1.02, 2.305],
  [1.1, 2.274],
  [1.2, 2.223],
  [1.29, 2.165],
]);
/** Half-width of the tailgate, which narrows with the windows. */
export const gate = through([
  [0.2, 0.73],
  [0.5, 0.732],
  [0.66, 0.735],
  [0.72, 0.728],
  [0.81, 0.705],
  [0.93, 0.676],
  [1.1, 0.636],
  [1.29, 0.598],
]);
/** Top of the tailgate, where the roof ends. */
export const TOP = 1.29;
/** The gap between the lift-up top half and the drop-down bottom half. */
export const SPLIT = 0.507;
const bow = 0.028;
/** The tailgate, as x and y seen from behind. */
export const tail =
  (out = 0): Surface =>
  (x, y) =>
    v(-x, y, tailAt(y) + bow * (1 - Math.min(1, Math.abs(x) / gate(y)) ** 2) + out);
/** The body corner beside it from above: outwards from the tailgate, and distance behind it. */
const CORNER: Line = curve([
  [0, 0],
  [0.13, -0.002],
  [0.3, -0.01],
  [0.5, -0.024],
  [0.7, -0.045],
  [0.85, -0.068],
  [0.95, -0.092],
  [0.99, -0.13],
  [1, -0.18],
  [1, -0.27],
]);
/** The corner as a share of the way round to the side, and a height. */
export const corner =
  (s: number, out = 0): Surface =>
  (t, y) => {
    const at = T.MathUtils.clamp(t, 0, 1) * (CORNER.length - 1),
      i = Math.min(CORNER.length - 2, Math.floor(at)),
      k = at - i,
      [ax, az] = CORNER[i],
      [bx, bz] = CORNER[i + 1];
    const g = gate(y),
      end = sideAt(y, tailAt(y) - 0.27),
      dx = (bx - ax) * (end - g),
      l = Math.hypot(dx, bz - az);
    return v(
      s * (g + mix(ax, bx, k) * (end - g) + (Math.abs(bz - az) / l) * out),
      y,
      tailAt(y) + mix(az, bz, k) + (dx / l) * out,
    );
  };
/** Glass in the tailgate. */
export const BACK: [number, number, number?][] = [
  [-0.628, 0.776, 0.06],
  [0.628, 0.776, 0.06],
  [0.545, 1.255, 0.07],
  [-0.545, 1.255, 0.07],
];

// --- Doors and wheel openings, as z and y ----------------------------------------------------------

/** Front edge of the front door, and the gaps behind it, from the bottom up. */
export const DOOR: Line = curve([
  [-0.64, SILL],
  [-0.68, 0.09],
  [-0.707, 0.17],
  [-0.722, 0.303],
  [-0.717, 0.5],
  [-0.702, 0.614],
  [-0.67, 0.688],
  [-0.625, 0.749],
]);
export const MIDDLE: Line = curve([
  [0.32, SILL],
  [0.323, 0.316],
  [0.328, 0.55],
  [0.34, 0.66],
  [0.357, 0.749],
]);
export const REAR: Line = curve([
  [1.2475, 0.5],
  [1.235, 0.6],
  [1.23, 0.68],
  [1.224, 0.728],
  [1.21, 0.749],
]);

export const FRONT_ARCH: Line = curve([
  [-1.852, 0.262],
  [-1.752, 0.36],
  [-1.6, 0.42],
  [-1.44, 0.443],
  [-1.29, 0.444],
  [-1.14, 0.423],
  [-1.026, 0.374],
  [-0.936, 0.285],
  [-0.883, 0.158],
  [-0.862, 0.02],
]);
export const FRONT_FLARE: Line = curve([
  [-1.94, 0.283],
  [-1.862, 0.362],
  [-1.712, 0.49],
  [-1.625, 0.525],
  [-1.474, 0.559],
  [-1.325, 0.566],
  [-1.17, 0.553],
  [-1.055, 0.52],
  [-0.947, 0.438],
  [-0.857, 0.31],
  [-0.806, 0.16],
  [-0.785, 0.015],
]);
export const REAR_ARCH: Line = curve([
  [0.888, 0.03],
  [0.916, 0.172],
  [0.978, 0.272],
  [1.072, 0.346],
  [1.214, 0.387],
  [1.412, 0.402],
  [1.566, 0.385],
  [1.688, 0.325],
  [1.782, 0.232],
  [1.832, 0.162],
]);
export const REAR_FLARE: Line = curve([
  [0.805, 0.03],
  [0.868, 0.2],
  [0.943, 0.33],
  [1.018, 0.42],
  [1.116, 0.484],
  [1.237, 0.507],
  [1.442, 0.514],
  [1.6, 0.496],
  [1.735, 0.435],
  [1.829, 0.354],
  [1.906, 0.256],
  [1.952, 0.158],
]);
/** How far the broad flares stand out from the middle of the car. */
export const FLARE = 1.004;
