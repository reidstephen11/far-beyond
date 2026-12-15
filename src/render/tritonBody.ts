import { cabFrame, mirrorInsert, outline, press, windscreenPost } from './bodyPanels';
import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { tritonCabin } from '../data/triton';
import {
  VehicleBuilder as Builder,
  VehicleMaterial as M,
  BodyZone as Z,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { addDialFaces, addSteeringColumn } from './vehicleInstruments';
import { buildStowedPair } from './stowedBoards';
import { projector } from './projector';
import { printedPanel } from './tritonSigns';

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const white = new T.Color('#eef5fa'),
  black = new T.Color('#121720'),
  trim = new T.Color('#252c36'),
  steel = new T.Color('#bcc7d2'),
  silver = new T.Color('#e4ecf1'),
  dark = new T.Color('#3c4651'),
  red = new T.Color('#bd1021'),
  amber = new T.Color('#fab045'),
  glass = new T.Color('#243746');
const sides = [-1, 1];

// Panels face out even when reflected across the centre of the vehicle.
function panel(
  b: Builder,
  points: T.Vector3[],
  out: T.Vector3,
  paint: T.Color,
  slot: VehicleMaterialId = M.Paint,
) {
  b.slot = slot;
  const [a, c, d] = points;
  if (c.clone().sub(a).cross(d.clone().sub(a)).dot(out) < 0) points.reverse();
  for (let i = 2; i < points.length; i++) b.tri(points[0], points[i - 1], points[i], paint);
}

function lock(b: Builder) {
  b.block(0, 0, 0, 0.105, 0.124, 0.024, black, M.Rubber, Z.Trim, 0.021);
  b.ring(0, 0, 0.016, 0.048, 0.006, silver);
  b.block(0, 0, 0.019, 0.061, 0.075, 0.018, steel, M.Metal);
  b.block(0, 0.008, 0.033, 0.07, 0.016, 0.015, dark, M.Metal);
  b.rod(v(0, -0.02, 0.03), v(0, -0.02, 0.038), 0.009, black);
}

function serviceBody(b: Builder) {
  const nose = 0.3,
    tail = 2.72;
  // The canopy is straight below the latch rail and pulls in under the rack.
  const profile = [
    [0.435, 0.93],
    [0.72, 0.93],
    [0.99, 0.905],
    [1.23, 0.858],
    [1.425, 0.8],
  ];
  for (let i = 1; i < profile.length; i++) {
    const [y0, w0] = profile[i - 1],
      [y1, w1] = profile[i];
    const top = (1.425 - y1) / 0.99,
      bottom = (1.425 - y0) / 0.99;
    b.tag = Z.Rear;
    printedPanel(
      b,
      'rear',
      [v(-w1, y1, tail), v(w1, y1, tail), v(w0, y0, tail), v(-w0, y0, tail)],
      white,
      0,
      top,
      1,
      bottom,
    );
    panel(b, [v(-w1, y1, nose), v(w1, y1, nose), v(w0, y0, nose), v(-w0, y0, nose)], v(0, 0, -1), white);
    for (const s of sides) {
      b.tag = Z.Sides;
      const l = s < 0 ? nose : tail,
        r = s < 0 ? tail : nose;
      printedPanel(
        b,
        s < 0 ? 'left' : 'right',
        [v(s * w1, y1, l), v(s * w1, y1, r), v(s * w0, y0, r), v(s * w0, y0, l)],
        white,
        0,
        top,
        1,
        bottom,
      );
      for (const z of [nose, tail]) b.rod(v(s * w0, y0, z), v(s * w1, y1, z), 0.005, dark, M.Rubber);
    }
  }
  b.block(0, 1.425, 1.51, 1.6, 0.015, 2.42, white, M.Paint, Z.Roof);
  b.block(0, 0.4, 1.51, 1.855, 0.068, 2.42, white, M.Paint, Z.Rear, 0.008);
  b.block(0, 0.435, 1.51, 1.862, 0.009, 2.427, trim, M.Rubber);
  b.push().translate(0, 0.562, tail);
  lock(b);
  b.pop();
  for (const s of sides) {
    b.push()
      .translate(s * 0.93, 0.562, 1.51)
      .rotate(0, (s * Math.PI) / 2, 0);
    lock(b);
    b.pop();
    const x = s * 0.738;
    printedPanel(
      b,
      'bull',
      [
        v(x - 0.064, 1.414, 2.724),
        v(x + 0.064, 1.414, 2.724),
        v(x + 0.064, 1.349, 2.724),
        v(x - 0.064, 1.349, 2.724),
      ],
      white,
    );
    for (const z of [0.395, 2.62]) {
      b.block(s * 0.645, 1.46, z, 0.081, 0.069, 0.081, dark, M.Metal);
      b.block(s * 0.77, 1.51, z, 0.021, 0.1, 0.078, steel, M.Metal, Z.Roof, 0.009);
      b.block(s * 0.777, 1.531, z, 0.013, 0.025, 0.044, black, M.Rubber);
    }
    b.block(s * 0.856, 0.273, 0.578, 0.042, 0.052, 0.554, white);
    for (const z of [0.345, 0.819]) b.block(s * 0.86, 0.322, z, 0.035, 0.09, 0.041, steel, M.Metal);
    // Folded wheel guards, mudflaps and under-tray battery box.
    for (const end of sides) {
      b.push()
        .translate(s * 0.766, 0.177, 1.5 + end * 0.431)
        .rotate(-end * 0.36, 0, 0);
      b.block(0, 0, 0, 0.318, 0.428, 0.021, white, M.Paint, Z.Sides, 0.006);
      b.block(s * 0.154, 0, 0, 0.016, 0.432, 0.043, steel, M.Metal);
      b.pop();
    }
    b.block(s * 0.766, -0.111, 2.0, 0.31, 0.26, 0.02, trim, M.Rubber);
    const flap = 0.766 * s;
    printedPanel(
      b,
      'flap',
      [
        v(flap - 0.145, -0.119, 2.012),
        v(flap + 0.145, -0.119, 2.012),
        v(flap + 0.145, -0.233, 2.012),
        v(flap - 0.145, -0.233, 2.012),
      ],
      white,
    );
    for (const i of [-1, 0, 1])
      b.rod(v(flap + 0.109 * i, -0.034, 2.008), v(flap + 0.109 * i, -0.034, 2.017), 0.008, steel);
    b.block(0.68 * s, 0.184, 0.602, 0.257, 0.311, 0.519, dark, M.Metal, Z.Sides, 0.041);
    for (const z of [0.433, 0.769])
      b.block(0.69 * s, 0.19, z, 0.267, 0.319, 0.032, steel, M.Metal, Z.Sides, 0.015);
    b.block(s * 0.674, 0.223, 2.23, 0.27, 0.273, 0.286, trim, M.Rubber, Z.Trim, 0.016);
    b.block(s * 0.81, 0.223, 2.23, 0.014, 0.052, 0.276, steel, M.Metal);
    // Stepped rear valance and segmented combination lights.
    b.block(s * 0.694, 0.24, 2.585, 0.459, 0.271, 0.268, white, M.Paint, Z.Rear, 0.019);
    b.block(s * 0.694, 0.204, 2.731, 0.46, 0.045, 0.07, white, M.Paint, Z.Rear, 0.012);
    b.block(s * 0.696, 0.307, 2.719, 0.343, 0.113, 0.036, black, M.Rubber, Z.Rear, 0.016);
    for (const [i, col] of [silver, red, amber].entries()) {
      b.block(
        s * (0.59 + i * 0.105),
        0.307,
        2.74,
        0.1,
        0.084,
        0.017,
        col,
        [M.Lamp, M.Red, M.Amber][i],
        Z.Rear,
      );
      for (let j = -2; j <= 2; j++)
        b.block(s * (0.59 + i * 0.105) + j * 0.019, 0.307, 2.75, 0.003, 0.073, 0.003, col, M.Metal);
    }
  }
  for (const z of [0.395, 2.62]) b.block(0, 1.494, z, 1.56, 0.042, 0.072, silver, M.Metal, Z.Roof, 0.009);
  b.block(0, 0.3, 2.625, 1.39, 0.149, 0.164, white, M.Paint, Z.Rear, 0.018);
  b.block(0, 0.145, 2.582, 0.11, 0.18, 0.11, trim, M.Metal);
  b.block(0, 0.073, 2.639, 0.097, 0.078, 0.159, black, M.Metal);
  b.ring(0, 0.065, 2.724, 0.045, 0.012, steel, M.Metal, 'x');
  b.block(-0.694, 0.11, 2.698, 0.443, 0.171, 0.071, white, M.Paint, Z.Rear, 0.016);
  plate(b, -0.694, 0.1, 2.742, 0);
}

function plate(b: Builder, x: number, y: number, z: number, turn: number) {
  b.push().translate(x, y, z).rotate(0, turn, 0);
  b.block(0, 0, 0, 0.39, 0.137, 0.02, black, M.Rubber, Z.Trim, 0.008);
  printedPanel(
    b,
    'plate',
    [v(-0.184, 0.059, 0.011), v(0.184, 0.059, 0.011), v(0.184, -0.059, 0.011), v(-0.184, -0.059, 0.011)],
    white,
  );
  b.pop();
}

export function tritonBoards(index: number) {
  // Stowed in the canopy, leaving the two ladder bars free.
  return buildStowedPair('maxtrax', { x: index ? 0.36 : -0.36, y: 0.44, z: 1.5, zone: Z.Trim });
}

// The front is a set of cross-sections running from the grille round to the
// guard. Adjacent sections share vertices, so reflections follow the panel.
type Section = T.Vector3[];
function skin(b: Builder, rows: Section[], col: T.Color, slot: VehicleMaterialId = M.Paint) {
  const g = new T.BufferGeometry(),
    indices: number[] = [];
  const w = rows[0].length;
  g.setFromPoints(rows.flat());
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < w; i++) {
      const d = j * w + i,
        a = d - w - 1;
      indices.push(a, d - 1, d, a, d, a + 1);
    }
  g.setIndex(indices);
  g.computeVertexNormals();
  b.slot = slot;
  b.geometry(g, col);
}
function curve(points: Section) {
  return new T.CatmullRomCurve3(points, false, 'catmullrom', 0.42).getPoints((points.length - 1) * 4);
}
function frontHalf() {
  const b = new Builder();
  b.tag = Z.Front;
  // Outer corner and lower lip. The grille narrows at the sill, and the
  // corners turn away from the centre well before the wheel opening.
  const bumper = [
    [
      v(0.365, 0.054, -2.312),
      v(0.51, 0.057, -2.29),
      v(0.68, 0.074, -2.228),
      v(0.79, 0.091, -2.139),
      v(0.857, 0.111, -1.995),
    ],
    [
      v(0.396, 0.075, -2.38),
      v(0.54, 0.078, -2.353),
      v(0.704, 0.092, -2.299),
      v(0.81, 0.109, -2.209),
      v(0.888, 0.134, -1.995),
    ],
    [
      v(0.428, 0.126, -2.402),
      v(0.568, 0.127, -2.373),
      v(0.726, 0.131, -2.322),
      v(0.832, 0.14, -2.228),
      v(0.897, 0.158, -1.995),
    ],
    [
      v(0.454, 0.157, -2.397),
      v(0.574, 0.157, -2.366),
      v(0.724, 0.166, -2.311),
      v(0.83, 0.176, -2.227),
      v(0.9, 0.186, -1.995),
    ],
    [
      v(0.486, 0.19, -2.367),
      v(0.564, 0.184, -2.338),
      v(0.71, 0.208, -2.266),
      v(0.816, 0.222, -2.204),
      v(0.902, 0.224, -1.985),
    ],
    [
      v(0.511, 0.266, -2.358),
      v(0.556, 0.257, -2.334),
      v(0.708, 0.277, -2.26),
      v(0.823, 0.281, -2.196),
      v(0.898, 0.292, -1.976),
    ],
    [
      v(0.516, 0.405, -2.36),
      v(0.555, 0.41, -2.337),
      v(0.711, 0.412, -2.278),
      v(0.822, 0.418, -2.206),
      v(0.896, 0.432, -1.96),
    ],
    [
      v(0.51, 0.438, -2.364),
      v(0.56, 0.449, -2.345),
      v(0.708, 0.458, -2.299),
      v(0.822, 0.467, -2.21),
      v(0.89, 0.49, -1.955),
    ],
    [
      v(0.486, 0.465, -2.358),
      v(0.559, 0.47, -2.348),
      v(0.709, 0.48, -2.301),
      v(0.818, 0.492, -2.212),
      v(0.881, 0.54, -1.948),
    ],
  ].map(curve);
  skin(b, bumper, white);
  // Turn the moulded lip back under the front apron.
  skin(b, [bumper[0].map((p) => v(p.x * 0.96, 0.07, -1.985)), bumper[0]], trim, M.Rubber);
  b.chain(bumper[3], 0.003, steel, M.Paint, Z.Front);
  const lower = bumper.at(-1)!;
  const upper = curve([
    v(0.379, 0.641, -2.389),
    v(0.536, 0.643, -2.36),
    v(0.706, 0.646, -2.302),
    v(0.81, 0.651, -2.199),
    v(0.858, 0.647, -1.825),
  ]);
  const at = (u: number, t: number, offset = 0) => {
    const i = Math.min(15, Math.floor(u * 16)),
      f = u * 16 - i;
    const p = lower[i]
      .clone()
      .lerp(lower[i + 1], f)
      .lerp(upper[i].clone().lerp(upper[i + 1], f), t);
    return p.add(v(offset * u, 0, -offset * (1 - u * u)));
  };
  // The thin lenses taper to a point in the wings. Keep the silver light
  // guides on the lens surface all the way round, including the return.
  skin(b, [lower, upper], black, M.Rubber);
  const strip = (
    u0: number,
    u1: number,
    t0: number,
    t1: number,
    depth: number,
    col: T.Color,
    mat: VehicleMaterialId,
  ) => {
    skin(
      b,
      [t0, t1].map((t) =>
        Array.from({ length: 17 }, (_, i) => at(T.MathUtils.lerp(u0, u1, i / 16), t, depth)),
      ),
      col,
      mat,
    );
  };
  // The inner high beam and larger dipped lens sit under one swept brow.
  strip(0.045, 0.95, 0.09, 0.9, 0.005, trim, M.Metal);
  strip(0.06, 0.923, 0.77, 0.88, 0.009, steel, M.Metal);
  strip(0.07, 0.655, 0.12, 0.195, 0.01, silver, M.Headlamp);
  strip(0.7, 0.93, 0.22, 0.74, 0.011, glass, M.Metal);
  for (const u of [0.748, 0.78, 0.812, 0.844, 0.876, 0.908])
    strip(u, u + 0.012, 0.28, 0.68, 0.014, steel, M.Metal);
  b.chain(
    [
      at(0.642, 0.155, 0.014),
      at(0.698, 0.21, 0.014),
      at(0.773, 0.762, 0.015),
      at(0.849, 0.812, 0.016),
      at(0.925, 0.81, 0.016),
    ],
    0.006,
    silver,
    M.Headlamp,
    Z.Front,
  );
  // Fluted reflector on the inboard side, round dipped lens outboard.
  const cup = [
    at(0.096, 0.767, 0.014),
    at(0.34, 0.767, 0.014),
    at(0.329, 0.248, 0.014),
    at(0.137, 0.248, 0.014),
  ];
  const bulb = [at(0.19, 0.58, 0.02), at(0.278, 0.58, 0.02), at(0.278, 0.376, 0.02), at(0.201, 0.376, 0.02)];
  const front = v(0, 0, -1);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    panel(b, [cup[i], cup[j], bulb[j], bulb[i]], front, [dark, steel, silver, steel][i], M.Metal);
  }
  panel(b, bulb, front, steel, M.Headlamp);
  for (const u of [0.175, 0.208, 0.241, 0.274, 0.307])
    strip(u, u + 0.008, 0.627, 0.752, 0.02, steel, M.Metal);
  b.chain(
    [
      at(0.36, 0.755, 0.018),
      at(0.36, 0.245, 0.018),
      at(0.58, 0.245, 0.018),
      at(0.65, 0.43, 0.018),
      at(0.65, 0.742, 0.018),
    ],
    0.0035,
    steel,
    M.Metal,
    Z.Front,
  );
  projector(b, at(0.496, 0.5, 0.023), v(0.48, 0, -0.89), 0.052, 0.047);
  strip(0.673, 0.71, 0.32, 0.7, 0.014, steel, M.Metal);
  strip(0.68, 0.706, 0.36, 0.654, 0.018, amber, M.Amber);
  // The centre of the bonnet hangs over the grille. The two pressed
  // ridges run back into the scuttle, dropping to a fine seam at the sides.
  const bonnet = [
    [v(0, 0.639, -2.415), v(0.2, 0.64, -2.408), upper[0], upper[4], upper[8], upper[12], upper[16]],
    [
      v(0, 0.663, -2.413),
      v(0.207, 0.664, -2.405),
      v(0.4, 0.668, -2.386),
      v(0.551, 0.674, -2.356),
      v(0.695, 0.675, -2.289),
      v(0.791, 0.671, -2.18),
      v(0.856, 0.66, -1.817),
    ],
    [
      v(0, 0.689, -2.35),
      v(0.22, 0.69, -2.347),
      v(0.443, 0.699, -2.32),
      v(0.57, 0.71, -2.288),
      v(0.677, 0.697, -2.216),
      v(0.778, 0.688, -2.07),
      v(0.855, 0.667, -1.777),
    ],
    [
      v(0, 0.716, -2.181),
      v(0.238, 0.714, -2.17),
      v(0.48, 0.726, -2.139),
      v(0.598, 0.742, -2.084),
      v(0.68, 0.719, -2.024),
      v(0.792, 0.694, -1.956),
      v(0.86, 0.676, -1.721),
    ],
    [
      v(0, 0.738, -1.831),
      v(0.25, 0.731, -1.814),
      v(0.506, 0.747, -1.808),
      v(0.621, 0.765, -1.776),
      v(0.687, 0.74, -1.742),
      v(0.805, 0.717, -1.698),
      v(0.866, 0.682, -1.574),
    ],
    [
      v(0, 0.758, -1.379),
      v(0.25, 0.753, -1.38),
      v(0.54, 0.76, -1.38),
      v(0.654, 0.773, -1.38),
      v(0.719, 0.755, -1.377),
      v(0.82, 0.733, -1.363),
      v(0.87, 0.706, -1.298),
    ],
    [
      v(0, 0.751, -1.008),
      v(0.255, 0.748, -1.009),
      v(0.563, 0.749, -1.005),
      v(0.7, 0.759, -1.001),
      v(0.761, 0.749, -0.996),
      v(0.836, 0.74, -0.991),
      v(0.867, 0.731, -0.97),
    ],
  ].map(curve);
  bonnet[0].splice(8, 17, ...upper);
  skin(b, bonnet, white);
  b.chain(
    bonnet.map((row) => row[20]),
    0.0025,
    trim,
    M.Rubber,
  );
  b.chain(bonnet[0], 0.0045, black, M.Rubber);
  // A bowed two-level grille, with the horizontal bars following its face.
  const centre = (p: T.Vector3) =>
    Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return v(p.x * t, p.y, p.z - 0.042 * (1 - t * t));
    });
  const grille = bumper.map((row) => centre(row[0]));
  grille.push(bonnet[0].slice(0, 9));
  skin(b, [grille[0].map((p) => v(p.x * 0.96, 0.07, -1.985)), grille[0]], trim, M.Rubber);
  skin(b, grille.slice(0, 2), trim, M.Rubber);
  skin(b, grille.slice(1, 4), white);
  skin(b, grille.slice(3), black, M.Rubber);
  // Each slat has a shadow underneath and a separate rolled leading edge.
  function blade(row: number, start: number, end: number, reach: number, colour: T.Color, edge: T.Color) {
    const section = (f: number, depth: number) =>
      grille[row].map((p, i) =>
        p
          .clone()
          .lerp(grille[row + 1][i], T.MathUtils.lerp(start, end, f))
          .add(v(0, 0, -depth)),
      );
    const base = section(0, 0.002),
      lip = section(0.2, reach),
      top = section(0.83, reach + 0.002);
    skin(b, [base, lip], black, M.Rubber);
    skin(b, [lip, top], colour, M.Metal);
    skin(b, [top, section(1, 0.004)], edge, M.Metal);
  }
  for (const t of [0.2, 0.69]) blade(4, t, t + 0.17, 0.012, trim, dark);
  for (const t of [0.055, 0.3, 0.545, 0.79]) blade(5, t, t + 0.101, 0.012, trim, dark);
  blade(6, 0, 1, 0.018, dark, steel);
  blade(7, 0.08, 0.96, 0.018, trim, dark);
  blade(8, 0.045, 0.385, 0.024, steel, silver);
  blade(8, 0.555, 0.901, 0.023, steel, silver);
  // Each chrome cheek runs from the grille into the return below the
  // headlight, pinches at the bumper and flares down around the fog lamp.
  const cheek = [
    [0.356, 0.39, 0.638, -2.396, -2.39],
    [0.41, 0.455, 0.54, -2.39, -2.38],
    [0.442, 0.5, 0.47, -2.383, -2.365],
    [0.457, 0.548, 0.438, -2.388, -2.357],
    [0.467, 0.57, 0.398, -2.393, -2.352],
    [0.46, 0.562, 0.366, -2.397, -2.36],
    [0.428, 0.532, 0.274, -2.396, -2.367],
    [0.432, 0.538, 0.251, -2.402, -2.374],
    [0.458, 0.571, 0.211, -2.4, -2.36],
    [0.512, 0.679, 0.17, -2.4, -2.344],
    [0.613, 0.752, 0.135, -2.371, -2.32],
    [0.753, 0.769, 0.114, -2.302, -2.287],
  ];
  const fold = (t: number, depth: number) =>
    cheek.map(([a, c, y, za, zc]) => v(T.MathUtils.lerp(a, c, t), y, T.MathUtils.lerp(za, zc, t) - depth));
  const flutes = [
    fold(-0.06, -0.042),
    fold(0, 0.002),
    fold(0.137, 0.018),
    fold(0.32, 0.025),
    fold(0.7, 0.019),
    fold(0.9, 0.014),
    fold(1, 0.002),
    fold(1.06, -0.067),
  ];
  [black, trim, steel, silver, steel, dark, trim].forEach((col, i) =>
    press(b, [flutes[i], flutes[i + 1]], front, col, i === 3 ? M.Paint : M.Metal),
  );
  // The apron tucks under the lower intake, with a separate folded pan.
  const pan = [
    v(0.347, 0.053, -2.334),
    v(0.398, 0.077, -2.39),
    v(0.432, 0.13, -2.41),
    v(0.449, 0.15, -2.402),
  ].map(centre);
  skin(b, pan.slice(0, 2), dark, M.Rubber);
  skin(b, pan.slice(1, 3), steel, M.Metal);
  skin(b, pan.slice(2), silver, M.Metal);
  for (const x of [0.137, 0.333]) {
    const z = -2.455 + 0.042 * (x / 0.428) ** 2;
    b.rod(v(x, 0.115, z + 0.024), v(x, 0.115, z + 0.001), 0.011, dark, M.Metal, Z.Front);
  }

  // Deep two-stage surround for the indicator and the driving lamp.
  b.push().translate(0.695, 0.322, -2.308).rotate(0, -0.445, 0);
  const pocket = [
    v(-0.093, 0.091, 0),
    v(-0.073, 0.115, 0),
    v(0.059, 0.115, 0),
    v(0.085, 0.096, 0),
    v(0.083, -0.122, 0),
    v(0.064, -0.129, 0),
    v(-0.061, -0.08, 0),
    v(-0.093, -0.044, 0),
  ];
  const lipAt = (r: number, z: number) => pocket.map((p) => v(p.x * r, p.y * r, z));
  const outlines = [
    lipAt(1.16, 0.068),
    lipAt(1.1, -0.004),
    lipAt(1.025, -0.014),
    lipAt(0.985, -0.014),
    lipAt(0.89, 0),
  ];
  for (const line of outlines) line.push(line[0]);
  [white, trim, dark, black].forEach((colour, i) =>
    press(b, [outlines[i], outlines[i + 1]], front, colour, i === 0 ? M.Paint : M.Metal),
  );
  panel(b, pocket, front, black, M.Rubber);
  b.block(-0.004, 0.064, -0.004, 0.134, 0.065, 0.018, steel, M.Metal, Z.Front, 0.008);
  b.block(-0.004, 0.064, -0.015, 0.119, 0.041, 0.006, amber, M.Amber, Z.Front);
  for (let j = -4; j <= 4; j++)
    b.block(j * 0.013 - 0.004, 0.064, -0.019, 0.003, 0.041, 0.004, steel, M.Metal, Z.Front);
  projector(b, v(-0.004, -0.024, -0.012), front, 0.054, 0.05, false, true);
  b.pop();
  // The leading edge of the wing meets every section of the bumper.
  // Run a raised lip around the opening and return it into the liner.
  b.tag = Z.Sides;
  const lip = curve([
    bumper[0][16],
    v(0.896, 0.191, -1.923),
    v(0.9, 0.293, -1.836),
    v(0.903, 0.356, -1.704),
    v(0.904, 0.378, -1.507),
    v(0.903, 0.36, -1.317),
    v(0.902, 0.301, -1.176),
    v(0.895, 0.195, -1.081),
    v(0.886, 0.033, -0.976),
  ]);
  const edge = [...bumper.map((row) => row[16]), ...bonnet.map((row) => row[24])];
  const rim = lip.map((p, i) => {
    const a = (Math.PI * i) / (lip.length - 1);
    return p
      .clone()
      .add(v(0.007 * Math.sin(a), 0, 0))
      .addScaledVector(v(0, Math.sin(a), -Math.cos(a)), 0.036 * Math.sin(a));
  });
  const inner = lip.map((p) => v(0.545, p.y, p.z));
  skin(b, [inner, lip], black, M.Rubber);
  skin(b, [lip.map((p) => p.clone().add(v(-0.021, -0.009, 0))), lip], trim, M.Rubber);
  skin(b, [lip, rim], white);
  // Match all of the bumper and bonnet knots, then follow the door
  // shut line down to the sill. The arch opens towards both ends.
  edge.push(v(0.872, 0.117, -0.97));
  const steps = [1, 1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 2, 3, 5, 5, 5];
  const outer = [edge[0]];
  steps.forEach((n, i) => {
    for (let j = 1; j <= n; j++) outer.push(edge[i].clone().lerp(edge[i + 1], j / n));
  });
  const shoulder = rim.map((p, i) =>
    p
      .clone()
      .lerp(outer[i], 0.31)
      .add(v(-0.024 * Math.sin((Math.PI * i) / (rim.length - 1)), 0.001, 0)),
  );
  skin(b, [rim, shoulder, outer], white);
  b.block(0.759, 0.017, -1.012, 0.283, 0.257, 0.032, black, M.Rubber);
  b.block(0.877, 0.628, -1.073, 0.022, 0.034, 0.087, steel, M.Lamp, Z.Sides, 0.01);
  b.block(0.889, 0.627, -1.073, 0.006, 0.012, 0.042, amber, M.Amber);
  return b.build();
}

function nose(b: Builder) {
  b.block(0, 0.307, -1.557, 1.08, 0.525, 1.226, trim, M.Rubber, Z.Front, 0.04);
  b.tag = Z.Front;
  // Reflect the finished panels and their normals. Reverse the triangle
  // order on the passenger side so the outer skin still faces out.
  const right = frontHalf();
  const left = right.clone().scale(-1, 1, 1);
  const count = left.getAttribute('position').count;
  const reverse = [];
  for (let i = 0; i < count; i += 3) reverse.push(i, i + 2, i + 1);
  left.setIndex(reverse);
  const start = b.vertexCount;
  const tags = right.getAttribute('tag');
  b.geometry(right, white).geometry(left, white);
  for (let i = 0; i < 2 * count; i++) b.tags[start + i] = tags.getX(i % count);

  // Recess the three diamonds against a dark, tapered boss.
  for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
    b.push().translate(0, 0.519, -2.448).rotate(0, 0, a);
    const front = v(0, 0, -1);
    panel(
      b,
      [
        v(0, -0.024, 0.003),
        v(-0.048, 0.048, 0.003),
        v(-0.014, 0.106, 0.003),
        v(0.014, 0.106, 0.003),
        v(0.048, 0.048, 0.003),
      ],
      front,
      black,
      M.Rubber,
    );
    const rim = [v(0, 0, 0), v(-0.028, 0.048, 0), v(0, 0.096, 0), v(0.028, 0.048, 0)];
    const bevel = rim.map((p) => v(p.x * 0.84, 0.048 + (p.y - 0.048) * 0.86, -0.006));
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      panel(b, [rim[i], bevel[i], bevel[k], rim[k]], front, i < 2 ? dark : steel, M.Metal);
    }
    panel(b, [bevel[0], bevel[1], bevel[2]], front, silver);
    panel(b, [bevel[0], bevel[2], bevel[3]], front, steel);
    b.pop();
  }
  plate(b, 0, 0.333, -2.427, Math.PI);
  b.block(0, 0.2, -2.428, 0.254, 0.048, 0.038, steel, M.Metal, Z.Front, 0.01);
  b.block(0, 0.2, -2.448, 0.213, 0.022, 0.007, black, M.Rubber);
}

function cabin(b: Builder, t: VehicleTuning) {
  b.block(0, 0.093, -0.379, 1.677, 0.136, 1.26, white, M.Paint, Z.Sides, 0.046);
  b.block(0, 0.712, 0.183, 1.525, 1.144, 0.094, white, M.Paint, Z.Sides, 0.027);
  b.block(0, 0.868, 0.123, 1.45, 0.826, 0.05, trim, M.Fabric, Z.Trim);
  // A single crowned roof panel rolls into the windscreen header.
  b.tag = Z.Roof;
  const roof = [
    [-0.454, 1.278, 0.703],
    [-0.431, 1.298, 0.724],
    [-0.39, 1.311, 0.733],
    [-0.255, 1.33, 0.741],
    [0.019, 1.335, 0.748],
    [0.161, 1.326, 0.749],
    [0.223, 1.298, 0.75],
    [0.235, 1.25, 0.75],
  ].map(([z, y, w]) =>
    curve([
      v(-w, y - (z === -0.454 ? 0.009 : 0.039), z + 0.013),
      v(-w + 0.046, y - 0.014, z + 0.007),
      v(-0.53, y - 0.004, z),
      v(0, y, z - 0.008),
      v(0.53, y - 0.004, z),
      v(w - 0.046, y - 0.014, z + 0.007),
      v(w, y - (z === -0.454 ? 0.009 : 0.039), z + 0.013),
    ]),
  );
  skin(b, roof, white);
  const base = (s: number) => v(s * 0.807, 0.742, -1.047),
    header = (s: number) => v(s * 0.691, 1.263, -0.442);
  b.tag = Z.Glass;
  panel(b, [base(-1), base(1), header(1), header(-1)], v(0, 0, -1), glass, M.Glass);
  b.rod(base(-1), base(1), 0.023, black, M.Rubber);
  b.rod(header(-1), header(1), 0.013, trim, M.Rubber);
  press(b, [roof[0], roof[0].map((p) => v(p.x * 0.984, 1.263, -0.442))], v(0, 0, -1), white);
  b.block(0, 1.256, -0.113, 1.392, 0.032, 0.625, trim, M.Fabric, Z.Trim, 0.012);
  b.block(0, 0.437, -0.963, 1.664, 0.593, 0.137, trim, M.Fabric);
  for (const s of sides) {
    const out = v(s, 0, 0);
    b.block(0.811 * s, 0.426, -0.369, 0.122, 0.655, 1.221, white, M.Paint, Z.Sides, 0.028);
    b.block(0.753 * s, 0.427, -0.36, 0.045, 0.603, 1.173, trim, M.Fabric, Z.Trim, 0.019);
    b.block(0.717 * s, 0.49, -0.351, 0.091, 0.065, 0.486, dark, M.Fabric, Z.Trim, 0.023);
    b.block(0.856 * s, 0.097, -0.379, 0.045, 0.109, 1.197, white, M.Paint, Z.Sides, 0.02);
    // Ribbed side step on two brackets under the rocker panel.
    b.block(0.897 * s, 0.021, -0.36, 0.19, 0.048, 1.169, trim, M.Rubber, Z.Trim, 0.022);
    b.block(0.987 * s, 0.023, -0.36, 0.012, 0.018, 1.112, steel, M.Metal);
    for (const z of [-0.817, 0.097]) b.block(0.753 * s, 0.026, z, 0.324, 0.059, 0.064, black, M.Metal);
    for (let i = 0; i < 4; i++)
      b.block((0.898 + 0.021 * i) * s, 0.046, -0.36, 0.009, 0.006, 1.081, dark, M.Rubber);
    const side = (y: number, z: number) => v(s * (0.863 - 0.211 * (y - 0.742)), y, z);
    const wind = outline(
      [
        [0.763, -0.928, 0.054],
        [1.153, -0.47, 0.099],
        [1.233, -0.328, 0.085],
        [1.24, 0.063, 0.056],
        [0.763, 0.096, 0.022],
      ],
      side,
    );
    const line = roof.map((r) => r[s < 0 ? 0 : 24]);
    const edge = line.map((p) => side(p.y - 0.015, p.z));
    const post = side(0.732, -1.049);
    b.tag = Z.Sides;
    cabFrame(b, out, [post, ...edge, side(0.734, 0.232)], [wind], white, black, glass);
    press(b, [line, edge], v(s, 1, 0), white);
    windscreenPost(b, out, base(s), header(s), post, edge, white, trim);
    b.rod(side(0.755, -0.934), side(0.755, 0.137), 0.012, trim, M.Rubber);
    b.rod(side(0.748, 0.158), side(1.258, 0.133), 0.003, dark, M.Rubber);
    panel(
      b,
      [side(0.761, -0.929), side(0.879, -0.79), side(0.761, -0.777)].map((p) =>
        p.addScaledVector(out, 0.003),
      ),
      out,
      black,
      M.Rubber,
    );
    b.block(s * 0.848, 0.716, -1.015, 0.039, 0.077, 0.117, white, M.Paint, Z.Sides, 0.012);
    for (const z of [-0.945, 0.158]) b.block(s * 0.873, 0.432, z, 0.004, 0.588, 0.007, dark, M.Rubber);
    b.block(s * 0.878, 0.63, -0.023, 0.017, 0.061, 0.142, steel, M.Paint);
    b.block(s * 0.893, 0.63, -0.023, 0.042, 0.034, 0.191, trim, M.Rubber, Z.Trim, 0.015);
    b.push()
      .translate(s * 0.873, 0.42, -0.385)
      .rotate(0, (s * Math.PI) / 2, 0);
    printedPanel(
      b,
      'door',
      [v(-0.256, 0.171, 0), v(0.256, 0.171, 0), v(0.256, -0.171, 0), v(-0.256, -0.171, 0)],
      white,
    );
    b.pop();
    b.push()
      .translate(s * 0.873, 0.567, -0.824)
      .rotate(0, (s * Math.PI) / 2, 0);
    printedPanel(
      b,
      'badge',
      [v(-0.085, 0.019, 0), v(0.085, 0.019, 0), v(0.085, -0.019, 0), v(-0.085, -0.019, 0)],
      white,
    );
    b.pop();
    // Black mirror pod with recessed silver glass.
    b.rod(v(s * 0.803, 0.799, -0.829), v(s * 0.985, 0.811, -0.766), 0.038, black, M.Rubber);
    b.push()
      .translate(s * 0.989, 0.858, -0.774)
      .rotate(0, -s * 0.22, 0);
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.geometry(new T.SphereGeometry(1, 20, 12).scale(0.137, 0.091, 0.095).translate(0, 0.008, 0.01), trim);
    b.block(0, 0, 0.072, 0.248, 0.148, 0.065, black, M.Rubber, Z.Trim, 0.028);
    mirrorInsert(b, 0.215, 0.121, 0.106, 0.048, black);
    b.pop();
    // Seat cushions, bolsters, exposed headrest posts and headrests.
    b.block(s * 0.405, 0.326, -0.216, 0.5, 0.148, 0.484, trim, M.Fabric, Z.Trim, 0.066);
    b.seatBack(s * 0.405, 0.637, 0.043, 0.153);
    b.block(0, 0, 0, 0.468, 0.568, 0.117, dark, M.Fabric, Z.Trim, 0.057);
    for (const j of sides) {
      b.block(j * 0.196, 0, -0.033, 0.101, 0.545, 0.155, trim, M.Fabric, Z.Trim, 0.045);
      b.rod(v(j * 0.062, 0.255, 0), v(j * 0.062, 0.372, 0), 0.008, steel);
    }
    b.block(0, 0.407, 0, 0.251, 0.196, 0.123, trim, M.Fabric, Z.Trim, 0.052);
    b.pop();
    const x = 0.348 * s;
    b.rod(v(x + 0.2, 0.767, -1.055), v(x - 0.134, 0.811, -0.997), 0.008, trim, M.Rubber);
    b.rod(v(x + 0.084, 0.802, -1.019), v(x - 0.345, 0.825, -0.993), 0.009, black, M.Rubber);
  }
  b.block(0, 0.241, -0.346, 0.257, 0.164, 0.837, trim, M.Rubber, Z.Trim, 0.032);
  b.rod(v(0, 0.31, -0.362), v(0, 0.502, -0.312), 0.019, steel);
  b.block(0, 0.514, -0.312, 0.074, 0.071, 0.073, black, M.Rubber, Z.Trim, 0.033);
  b.block(0, 0.569, -0.786, 1.626, 0.331, 0.383, trim, M.Fabric, Z.Trim, 0.06);
  b.block(0, 0.692, -0.801, 1.62, 0.101, 0.429, dark, M.Fabric, Z.Trim, 0.036);
  b.block(0.404, 0.716, -0.636, 0.41, 0.229, 0.141, black, M.Rubber, Z.Trim, 0.038);
  b.block(0.404, 0.819, -0.679, 0.429, 0.051, 0.291, trim, M.Rubber, Z.Trim, 0.024);
  b.block(0, 0.619, -0.582, 0.285, 0.185, 0.054, black, M.Rubber, Z.Trim, 0.02);
  b.block(0, 0.62, -0.553, 0.231, 0.126, 0.011, dark, M.Fabric);
  for (const x of [-0.708, -0.19, 0.19, 0.697]) {
    b.block(x, 0.648, -0.58, 0.076, 0.128, 0.049, black, M.Rubber, Z.Trim, 0.021);
    for (let i = 0; i < 6; i++) b.block(x, 0.61 + i * 0.015, -0.553, 0.061, 0.004, 0.013, steel, M.Metal);
  }
  for (const x of [-0.097, 0, 0.097]) {
    b.rod(v(x, 0.474, -0.621), v(x, 0.474, -0.55), 0.033, black, M.Rubber);
    b.ring(x, 0.474, -0.548, 0.031, 0.003, steel);
  }
  addDialFaces(b, tritonCabin, t.engine.redlineRpm, true);
  for (const key of ['speed', 'rpm'] as const) {
    const { x, radius } = tritonCabin.dials[key],
      y = tritonCabin.dialY,
      z = tritonCabin.dialZ + 0.0045;
    const r = radius - 0.002;
    printedPanel(
      b,
      key,
      [v(x - r, y + r, z), v(x + r, y + r, z), v(x + r, y - r, z), v(x - r, y - r, z)],
      white,
    );
  }
  addSteeringColumn(b, tritonCabin);
}

export function buildTritonBody(t: VehicleTuning, spare: T.BufferGeometry) {
  const b = new Builder();
  for (const s of sides) {
    b.block(s * 0.435, 0.045, 0.1, 0.094, 0.17, 4.7, trim, M.Rubber, Z.Trim);
    b.block(s * 0.435, 0.211, 1.487, 0.093, 0.205, 2.39, trim, M.Rubber, Z.Trim);
  }
  for (const z of [0.37, 0.987, 1.91, 2.563]) b.block(0, 0.319, z, 1.613, 0.096, 0.079, dark, M.Metal);
  b.block(0, 0, -0.48, 0.58, 0.194, 1.04, trim, M.Metal, Z.Trim, 0.033);
  b.push()
    .translate(0, 0.07, 2.135)
    .rotate(0, 0, -Math.PI / 2)
    .geometry(spare.clone(), white)
    .pop();
  nose(b);
  cabin(b, t);
  serviceBody(b);
  return b.build();
}

// Road tread, pressed silver disc with sixteen vents and six exposed nuts.
export function tritonWheel(t: VehicleTuning) {
  const b = new Builder(),
    r = t.wheelRadius,
    w = t.wheelWidth;
  const tyre = new T.Color('#202327');
  b.tag = Z.Trim;
  b.slot = M.Rubber;
  const profile = [
    [0.198, -0.424],
    [0.267, -0.516],
    [r - 0.05, -0.49],
    [r - 0.012, -0.41],
    [r - 0.009, 0],
    [r - 0.012, 0.41],
    [r - 0.05, 0.49],
    [0.267, 0.516],
    [0.198, 0.424],
  ];
  b.push().rotate(0, 0, -Math.PI / 2);
  b.geometry(
    new T.LatheGeometry(
      profile.map(([a, x]) => new T.Vector2(a, w * x)),
      56,
    ),
    tyre,
  );
  b.pop();
  for (let i = 0; i < 44; i++) {
    for (const s of sides) {
      b.push()
        .rotate(((i + s * 0.12) * Math.PI) / 22, 0, 0)
        .translate(s * w * 0.241, r - 0.012, 0)
        .rotate(0, s * 0.14, 0);
      b.box(w * 0.37, 0.021, 0.041, tyre);
      b.pop();
    }
  }
  b.ring(0, 0, 0, r - 0.009, 0.008, tyre, M.Rubber, 'x');
  for (const s of sides) {
    b.ring(s * 0.099, 0, 0, 0.21, 0.011, silver, M.Paint, 'x');
    b.ring(s * 0.115, 0, 0, 0.275, 0.003, tyre, M.Rubber, 'x');
  }
  b.slot = M.Paint;
  b.push().rotate(0, 0, -Math.PI / 2);
  b.geometry(
    new T.LatheGeometry(
      [
        [0.212, 0.102],
        [0.195, 0.086],
        [0.185, 0.052],
        [0.15, 0.056],
        [0.113, 0.094],
        [0.063, 0.09],
        [0, 0.089],
      ].map(([a, x]) => new T.Vector2(a, x)),
      48,
    ),
    steel,
  );
  b.pop();
  b.ring(0.093, 0, 0, 0.106, 0.006, silver, M.Paint, 'x');
  for (let i = 0; i < 16; i++) {
    const y = 0.167 * Math.sin((i * Math.PI) / 8),
      z = 0.167 * Math.cos((i * Math.PI) / 8);
    b.rod(v(0.052, y, z), v(0.062, y, z), 0.018, black, M.Rubber);
  }
  for (let i = 0; i < 6; i++) {
    const y = 0.072 * Math.sin((i * Math.PI) / 3),
      z = 0.072 * Math.cos((i * Math.PI) / 3);
    b.rod(v(0.09, y, z), v(0.101, y, z), 0.019, dark);
    b.rod(v(0.101, y, z), v(0.117, y, z), 0.013, silver, M.Paint);
  }
  b.rod(v(0.086, 0, 0), v(0.117, 0, 0), 0.049, steel, M.Paint);
  b.rod(v(0.117, 0, 0), v(0.123, 0, 0), 0.041, dark);
  return b.build();
}
