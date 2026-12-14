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
  glass = new T.Color('#49647b');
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
    b.block(s * 0.766, -0.185, 2.012, 0.284, 0.093, 0.005, white);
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

function nose(b: Builder) {
  b.tag = Z.Front;
  b.block(0, 0.326, -1.61, 1.124, 0.536, 1.292, trim, M.Rubber, Z.Front, 0.044);
  b.block(0, 0.308, -2.161, 1.683, 0.431, 0.277, white, M.Paint, Z.Front, 0.072);
  b.block(0, 0.131, -2.19, 1.703, 0.147, 0.301, white, M.Paint, Z.Front, 0.052);
  b.block(0, 0.081, -2.278, 1.182, 0.068, 0.142, trim, M.Rubber, Z.Front, 0.015);
  // Raised bonnet shoulders, rolled leading edge and a falling centre.
  const rows = [
    [-2.312, 0.596, 0.705],
    [-2.28, 0.634, 0.762],
    [-2.16, 0.667, 0.838],
    [-1.82, 0.713, 0.859],
    [-1.2, 0.751, 0.866],
    [-1.005, 0.748, 0.857],
  ];
  for (const s of sides) {
    const out = v(s, 0, 0);
    const hood = ([z, y, w]: number[]) => [
      v(0, y, z),
      v(s * w * 0.57, y + 0.004, z + 0.013),
      v(s * w * 0.7, y + 0.026, z + 0.025),
      v(s * w * 0.913, y + 0.02, z + 0.047),
      v(s * w, y - 0.017, z + 0.079),
    ];
    for (let i = 1; i < rows.length; i++) {
      const a = hood(rows[i - 1]),
        c = hood(rows[i]);
      b.tag = Z.Front;
      for (let j = 1; j < a.length; j++) panel(b, [a[j - 1], a[j], c[j], c[j - 1]], v(0, 1, -0.3), white);
      panel(b, [a[4], c[4], v(c[4].x, 0.53, c[4].z), v(a[4].x, 0.53, a[4].z)], out, white);
      b.rod(a[3], c[3], 0.0035, dark, M.Rubber);
    }
    // Pressed front wings with a flared lip and black inner liner.
    const arch = [
      [-2.074, 0.091],
      [-2.009, 0.152],
      [-1.951, 0.262],
      [-1.881, 0.35],
      [-1.77, 0.409],
      [-1.62, 0.438],
      [-1.4, 0.439],
      [-1.25, 0.415],
      [-1.133, 0.361],
      [-1.059, 0.267],
      [-1.014, 0.146],
      [-0.976, 0.029],
    ];
    const edge = ([z, y]: number[]) => [
      v(0.556 * s, y - 0.009, z),
      v(0.89 * s, y - 0.009, z),
      v(0.903 * s, y + 0.015, z),
      v(0.897 * s, y + 0.064, z),
      v(0.867 * s, y + 0.118, z),
      v(0.858 * s, 0.634 + 0.062 * (z + 2), z),
    ];
    b.tag = Z.Sides;
    for (let i = 1; i < arch.length; i++) {
      const a = edge(arch[i - 1]),
        c = edge(arch[i]);
      panel(b, [a[0], a[1], c[1], c[0]], v(0, -1, 0), trim, M.Rubber);
      for (let j = 2; j < a.length; j++) panel(b, [a[j - 1], a[j], c[j], c[j - 1]], out, white);
    }
    b.block(s * 0.759, 0.017, -1.012, 0.283, 0.257, 0.032, black, M.Rubber);
    b.block(s * 0.813, 0.343, -2.119, 0.135, 0.46, 0.23, white, M.Paint, Z.Front, 0.046);
    b.block(s * 0.866, 0.628, -1.073, 0.022, 0.034, 0.087, steel, M.Lamp, Z.Sides, 0.01);
    b.block(s * 0.878, 0.627, -1.073, 0.006, 0.012, 0.042, amber, M.Amber);
    // Dynamic shield: slim swept lamps above the vertical fog pockets.
    b.push()
      .translate(s * 0.625, 0.555, -2.266)
      .rotate(0, -s * 0.34, 0);
    const face = (p: number[][], depth: number, col: T.Color, mat: VehicleMaterialId) =>
      panel(
        b,
        p.map(([x, y]) => v(x * s, y, depth)),
        v(0, 0, -1),
        col,
        mat,
      );
    b.tag = Z.Front;
    face(
      [
        [-0.253, 0.065],
        [0.225, 0.071],
        [0.164, -0.041],
        [-0.136, -0.084],
      ],
      0,
      black,
      M.Rubber,
    );
    face(
      [
        [-0.204, 0.05],
        [0.206, 0.058],
        [0.148, -0.028],
        [-0.109, -0.063],
      ],
      -0.006,
      steel,
      M.Metal,
    );
    for (const x of [-0.079, 0.027, 0.123]) {
      const r = x > 0.1 ? 0.029 : 0.043;
      b.rod(v(x * s, 0.005, 0), v(x * s, 0.005, -0.011), r, dark, M.Metal);
      b.rod(v(x * s, 0.005, -0.012), v(x * s, 0.005, -0.016), r * 0.8, silver, M.Headlamp);
    }
    b.chain(
      [v(-s * 0.186, 0.035, -0.017), v(-s * 0.105, -0.044, -0.017), v(0.143 * s, -0.017, -0.017)],
      0.007,
      white,
      M.Headlamp,
    );
    b.pop();
    b.push()
      .translate(0.69 * s, 0.348, -2.302)
      .rotate(0, -s * 0.153, 0);
    b.tag = Z.Front;
    face(
      [
        [-0.088, 0.117],
        [0.073, 0.118],
        [0.088, -0.14],
        [-0.033, -0.077],
        [-0.088, -0.016],
      ],
      -0.004,
      black,
      M.Rubber,
    );
    b.block(0, 0.062, -0.011, 0.11, 0.076, 0.019, steel, M.Lamp, Z.Front);
    for (const dx of [-0.03, -0.01, 0.01, 0.03])
      b.block(dx, 0.062, -0.023, 0.006, 0.067, 0.005, amber, M.Amber);
    b.rod(v(0.017 * s, -0.023, -0.005), v(0.017 * s, -0.023, -0.025), 0.041, steel, M.Lamp);
    b.ring(0.017 * s, -0.023, -0.026, 0.042, 0.005, dark);
    b.pop();
    b.chain(
      [
        v(s * 0.437, 0.59, -2.339),
        v(s * 0.563, 0.473, -2.301),
        v(s * 0.546, 0.204, -2.321),
        v(s * 0.396, 0.145, -2.34),
      ],
      0.025,
      white,
      M.Paint,
      Z.Front,
    );
  }
  b.block(0, 0.374, -2.299, 1.077, 0.448, 0.071, black, M.Rubber, Z.Front, 0.017);
  for (let i = 0; i < 5; i++) b.block(0, 0.196 + 0.04 * i, -2.34, 1.046, 0.009, 0.017, trim, M.Rubber);
  for (let i = -8; i <= 8; i++) b.block(i * 0.061, 0.276, -2.339, 0.009, 0.175, 0.014, trim, M.Rubber);
  b.block(0, 0.425, -2.335, 1.078, 0.105, 0.042, trim, M.Rubber, Z.Front, 0.011);
  b.block(0, 0.556, -2.327, 0.954, 0.089, 0.045, dark, M.Metal, Z.Front, 0.012);
  b.block(0, 0.585, -2.351, 0.912, 0.008, 0.011, steel, M.Metal);
  for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
    b.push().translate(0, 0.52, -2.371).rotate(0, 0, a);
    panel(
      b,
      [v(0, 0, 0), v(-0.035, 0.057, 0), v(0, 0.116, 0), v(0.035, 0.057, 0)],
      v(0, 0, -1),
      silver,
      M.Paint,
    );
    b.rod(v(0, 0, -0.002), v(0, 0.108, -0.002), 0.002, steel);
    b.pop();
  }
  plate(b, 0, 0.335, -2.366, Math.PI);
  b.block(0, 0.192, -2.354, 0.254, 0.054, 0.032, steel, M.Metal, Z.Front, 0.01);
  b.block(0, 0.192, -2.372, 0.213, 0.025, 0.007, black, M.Rubber);
}

function cabin(b: Builder, t: VehicleTuning) {
  b.block(0, 0.093, -0.379, 1.677, 0.136, 1.26, white, M.Paint, Z.Sides, 0.046);
  b.block(0, 0.712, 0.183, 1.525, 1.144, 0.094, white, M.Paint, Z.Sides, 0.027);
  b.block(0, 0.868, 0.123, 1.45, 0.826, 0.05, trim, M.Fabric, Z.Trim);
  b.block(0, 1.29, -0.117, 1.49, 0.075, 0.723, white, M.Paint, Z.Roof, 0.036);
  b.block(0, 1.331, -0.095, 1.347, 0.031, 0.612, white, M.Paint, Z.Roof, 0.015);
  const base = (s: number) => v(s * 0.807, 0.742, -1.047),
    header = (s: number) => v(s * 0.691, 1.263, -0.442);
  b.tag = Z.Glass;
  panel(b, [base(-1), base(1), header(1), header(-1)], v(0, 0, -1), glass, M.Glass);
  b.rod(base(-1), base(1), 0.023, black, M.Rubber);
  b.rod(header(-1), header(1), 0.026, trim, M.Rubber);
  b.block(0, 1.257, -0.136, 1.425, 0.028, 0.626, trim, M.Fabric, Z.Trim, 0.012);
  b.block(0, 0.437, -0.963, 1.664, 0.593, 0.137, trim, M.Fabric);
  for (const s of sides) {
    const out = v(s, 0, 0);
    b.block(0.811 * s, 0.426, -0.369, 0.122, 0.655, 1.221, white, M.Paint, Z.Sides, 0.028);
    b.block(0.753 * s, 0.427, -0.36, 0.045, 0.603, 1.173, trim, M.Fabric, Z.Trim, 0.019);
    b.block(0.717 * s, 0.49, -0.351, 0.091, 0.065, 0.486, dark, M.Fabric, Z.Trim, 0.023);
    b.block(0.856 * s, 0.097, -0.379, 0.045, 0.109, 1.197, white, M.Paint, Z.Sides, 0.02);
    b.block(0.862 * s, 0.062, -0.364, 0.142, 0.045, 1.135, trim, M.Rubber, Z.Sides, 0.014);
    // A and B pillars with an inset rubber surround.
    const rail = [
      base(s),
      v(0.753 * s, 1.096, -0.659),
      v(s * 0.723, 1.212, -0.501),
      v(s * 0.699, 1.26, -0.39),
      v(s * 0.723, 1.26, 0.12),
      v(s * 0.837, 0.746, 0.143),
    ];
    b.tag = Z.Glass;
    panel(b, rail.slice(), out, glass, M.Glass);
    const pillar = rail.slice(0, 4);
    b.chain(pillar, 0.043, white, M.Paint, Z.Sides);
    b.chain(
      pillar.map((a) => a.clone().add(v(-0.018 * s, -0.023, 0.042))),
      0.023,
      black,
      M.Rubber,
    );
    b.rod(header(s), rail[3], 0.049, trim, M.Rubber);
    b.rod(rail[3], rail[4], 0.04, white, M.Paint, Z.Roof);
    b.rod(rail[4], rail[5], 0.05, white, M.Paint, Z.Sides);
    b.rod(v(0.728 * s, 1.25, 0.066), v(0.839 * s, 0.744, 0.089), 0.019, black, M.Rubber);
    b.rod(v(s * 0.85, 0.75, 0.154), v(s * 0.837, 0.75, -0.97), 0.016, trim, M.Rubber);
    b.rod(v(s * 0.76, 1.23, 0.193), v(s * 0.817, 0.688, 0.203), 0.053, white, M.Paint);
    b.block(s * 0.848, 0.716, -1.015, 0.039, 0.077, 0.117, white, M.Paint, Z.Sides, 0.012);
    for (const z of [-0.945, 0.158]) b.block(s * 0.873, 0.432, z, 0.004, 0.588, 0.005, dark, M.Rubber);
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
    b.block(0, 0, 0, 0.255, 0.159, 0.145, trim, M.Rubber, Z.Trim, 0.067);
    b.block(0, 0, 0.056, 0.248, 0.148, 0.057, black, M.Rubber, Z.Trim, 0.028);
    b.block(0, 0, 0.079, 0.213, 0.12, 0.022, steel, M.Mirror, Z.Trim, 0.011);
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
