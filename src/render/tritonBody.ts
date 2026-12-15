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
// The reflectors sit on a curved face. Locate each cut, bezel and light
// guide on that same face so the highlights follow the guard in profile.
function headlights(b: Builder, lower: Section, upper: Section) {
  const sample = (row: Section, u: number) => {
    const n = (row.length - 1) * u;
    const i = Math.min(Math.floor(n), row.length - 2);
    return row[i].clone().lerp(row[i + 1], n - i);
  };
  const at = (u: number, t: number, d = 0) => {
    const p = sample(lower, u).lerp(sample(upper, u), t);
    const angle = 0.33 + 1.15 * u;
    return p.add(v(Math.sin(angle) * d, 0, -Math.cos(angle) * d));
  };
  const ribbon = (
    a: number,
    c: number,
    y0: number,
    y1: number,
    d: number,
    col: T.Color,
    slot: VehicleMaterialId,
  ) => {
    const n = Math.ceil(32 * (c - a));
    skin(
      b,
      [y0, y1].map((y) => Array.from({ length: n + 1 }, (_, i) => at(T.MathUtils.lerp(a, c, i / n), y, d))),
      col,
      slot,
    );
  };
  const out = v(1, 0, -1);
  skin(b, [lower, lower.map((_, i) => at(i / (lower.length - 1), 1))], black, M.Rubber);
  ribbon(0.024, 0.961, 0.067, 0.919, 0.0025, glass, M.Metal);
  ribbon(0.04, 0.95, 0.095, 0.137, 0.005, steel, M.Metal);
  ribbon(0.048, 0.935, 0.84, 0.9, 0.006, dark, M.Metal);
  // A trapezoidal main reflector, fluted below the bulb. The inner black
  // wedge tapers out at the bottom of the lens.
  const bowl = [
    [0.111, 0.164],
    [0.204, 0.467],
    [0.275, 0.824],
    [0.551, 0.826],
    [0.605, 0.422],
    [0.488, 0.186],
    [0.272, 0.159],
  ];
  const centre = [0.366, 0.466];
  const outlineAt = (r: number, d: number) =>
    bowl.map(([x, y]) => at(T.MathUtils.lerp(centre[0], x, r), T.MathUtils.lerp(centre[1], y, r), d));
  const rim = outlineAt(1, 0.012),
    inner = outlineAt(0.41, 0.01);
  for (let i = 0; i < rim.length; i++) {
    const j = (i + 1) % rim.length;
    panel(
      b,
      [rim[i], rim[j], inner[j], inner[i]],
      out,
      [steel, dark, trim, dark, steel, silver, dark][i],
      M.Metal,
    );
  }
  b.chain(rim.slice(0, 3), 0.0016, dark, M.Metal, Z.Front);
  for (let i = 0; i < 7; i++) {
    const u = 0.196 + i * 0.039;
    panel(
      b,
      [at(u, 0.172, 0.015), at(u + 0.02, 0.172, 0.015), at(0.31 + 0.017 * i, 0.396, 0.016)],
      out,
      i % 2 ? steel : dark,
      M.Metal,
    );
  }
  panel(b, inner, out, trim, M.Metal);
  // A small clear cap over the halogen globe. Each ring is sampled on
  // the housing surface so the reflector blends into the outer flutes.
  const point = (i: number, r: number, d: number) => {
    const a = (i * Math.PI) / 8;
    return at(0.366 + 0.083 * r * Math.cos(a), 0.497 + 0.294 * r * Math.sin(a), d);
  };
  const brass = new T.Color('#ab9574');
  const iris = new T.Color('#6e7373');
  const pearl = new T.Color('#dbd7cb');
  for (let i = 0; i < 16; i++) {
    const segment = (r: number, s: number, d: number, e: number, col: T.Color, slot: VehicleMaterialId) => {
      panel(b, [point(i, r, d), point(i + 1, r, d), point(i + 1, s, e), point(i, s, e)], out, col, slot);
    };
    segment(1, 0.83, 0.016, 0.019, i < 8 ? iris : steel, M.Metal);
    segment(0.83, 0.58, 0.019, 0.017, [dark, steel, brass, glass][i % 4], M.Metal);
    segment(0.58, 0.31, 0.017, 0.02, i > 8 ? dark : trim, M.Paint);
    panel(
      b,
      [point(i, 0.31, 0.02), point(i + 1, 0.31, 0.02), at(0.366, 0.497, 0.024)],
      out,
      iris,
      M.Headlamp,
    );
  }
  const spark = (u: number, y: number, r: number, col: T.Color) =>
    panel(
      b,
      [at(u - r, y, 0.026), at(u, y + r * 3, 0.026), at(u + r, y, 0.026), at(u, y - r, 0.026)],
      out,
      col,
      M.Paint,
    );
  spark(0.34, 0.604, 0.019, pearl);
  spark(0.406, 0.399, 0.012, white);
  spark(0.27, 0.416, 0.013, brass);
  spark(0.3, 0.36, 0.01, pearl);
  for (let i = 0; i < 5; i++) {
    const u = 0.207 + 0.03 * i;
    panel(
      b,
      [at(u, 0.313, 0.017), at(u + 0.029, 0.342, 0.018), at(u + 0.04, 0.29, 0.019)],
      out,
      i % 2 ? pearl : brass,
      M.Paint,
    );
  }
  // Daytime strip across the clear outer corner, folded back at the tip.
  const guide = [
    [0.284, 0.19],
    [0.357, 0.218],
    [0.409, 0.29],
    [0.443, 0.367],
    [0.464, 0.465],
    [0.503, 0.723],
    [0.532, 0.763],
    [0.663, 0.772],
    [0.804, 0.779],
    [0.93, 0.794],
  ];
  const path = (dy: number) => guide.map(([u, y], i) => at(u, y + dy * (i === 0 ? 0.18 : 1), 0.02));
  skin(b, [path(-0.072), path(0.074)], silver, M.Headlamp);
  skin(b, [path(0.076), path(0.105)], silver, M.Metal);
  ribbon(0.576, 0.933, 0.2, 0.685, 0.007, iris, M.Metal);
  ribbon(0.593, 0.932, 0.245, 0.66, 0.009, steel, M.Metal);
  for (let i = 0; i < 11; i++) {
    const u = 0.58 + i * 0.031;
    ribbon(u, u + 0.017, 0.26, 0.669, 0.011, i % 3 === 0 ? iris : dark, M.Metal);
  }
  // A continuous clear cover catches the sky across the individual cuts.
  const lens = (y: number, d: number) =>
    Array.from({ length: 25 }, (_, i) => {
      const u = 0.026 + (0.94 * i) / 24;
      return at(u, y, d * (0.11 + 0.89 * Math.pow(Math.sin(Math.PI * u), 1.68)));
    });
  skin(
    b,
    [lens(0.067, 0.003), lens(0.39, 0.03), lens(0.68, 0.031), lens(0.93, 0.004)],
    new T.Color('#787a7b'),
    M.Glass,
  );
}

// Flattened staggered openings. Adjacent cells share the horizontal rib.
function inlet(b: Builder) {
  const material = new T.Color('#2a2e31');
  const point = (x: number, y: number, d = 0) => v(x, y, -2.395 + 0.117 * x * x - d);
  const rib = (a: number, c: number, x: number, y: number) => {
    const l = Math.max(0, a),
      r = Math.min(0.449, x);
    if (l >= r) return;
    const slope = (y - c) / (x - a);
    c += slope * (l - a);
    y += slope * (r - x);
    a = l;
    x = r;
    b.slot = M.Rubber;
    b.quad(point(a, c), point(a, c + 0.006), point(x, y + 0.006), point(x, y), trim);
    b.slot = M.Metal;
    b.quad(
      point(a, c + 0.006),
      point(a, c + 0.009, -0.009),
      point(x, y + 0.009, -0.009),
      point(x, y + 0.006),
      material,
    );
  };
  for (let row = 0; row <= 10; row++) {
    const y = 0.148 + row * 0.0185;
    for (let col = -1; col < 4; col++) {
      const x = (col + (row % 2) * 0.5) * 0.152;
      rib(x - 0.027, y, x + 0.027, y);
      if (row === 10) continue;
      rib(x + 0.027, y, x + 0.049, y + 0.0185);
      rib(x - 0.049, y + 0.0185, x - 0.027, y);
    }
  }
}

// Cut a real opening in the painted corner. The outside of the surround
// shares the boundary vertices of the bumper instead of sitting on top of it.
function cornerLamp(b: Builder, bumper: Section[]) {
  const front = v(0, 0, -1);
  const local = (x: number, y: number) => v(x, y, 0);
  const top = [
    local(-0.094, 0.109),
    local(0.034, 0.11),
    local(0.063, 0.104),
    local(0.079, 0.091),
    local(0.086, 0.066),
  ];
  const base = [
    local(-0.067, -0.078),
    local(-0.046, -0.096),
    local(0.033, -0.127),
    local(0.073, -0.136),
    local(0.086, -0.133),
  ];
  const row = (knots: Section) => new T.CatmullRomCurve3(knots, false, 'catmullrom', 0.34).getPoints(12);
  const upper = row(top),
    lower = row(base);
  const inner = [lower[0], local(-0.078, -0.046), local(-0.091, 0.074), upper[0]];
  const outer = [lower[12], local(0.087, -0.085), local(0.088, 0.025), upper[12]];
  const origin = v(0.785, 0.321, -2.202);
  const turn = -0.57;
  const edge = (line: Section) =>
    line.map((p) =>
      p
        .clone()
        .multiplyScalar(1.031)
        .applyAxisAngle(v(0, 1, 0), turn)
        .add(origin),
    );
  const normal = v(0.7, 0, -1);
  press(b, [bumper[4].slice(16, 29), edge(lower)], normal, white);
  press(b, [edge(upper), bumper[7].slice(16, 29)], normal, white);
  press(b, [bumper.slice(4, 8).map((row) => row[16]), edge(inner)], normal, white);
  press(b, [edge(outer), bumper.slice(4, 8).map((row) => row[28])], normal, white);
  b.push().translate(origin.x, origin.y, origin.z).rotate(0, turn, 0);
  const opening = [
    ...upper,
    ...outer.slice(0, 3).reverse(),
    ...lower.slice(0, 12).reverse(),
    ...inner.slice(1),
  ];
  const lip = (r: number, z: number) => opening.map((p) => v(r * p.x, r * p.y, z));
  const ring = [lip(1.031, 0), lip(1, -0.004), lip(0.956, -0.004), lip(0.917, 0)];
  [white, black, trim].forEach((col, i) =>
    press(b, [ring[i], ring[i + 1]], front, col, i === 0 ? M.Paint : M.Rubber),
  );
  for (let i = 1; i < opening.length; i++)
    panel(b, [v(0, 0, 0.002), opening[i - 1], opening[i]], front, trim, M.Rubber);
  const axis = 0.026;
  const cut = (x: number, y: number, z: number) => v(x + axis, y + 0.053, z);
  const bevel = [
    cut(-0.05, -0.042, -0.006),
    cut(-0.05, 0.042, -0.006),
    cut(0.027, 0.042, -0.006),
    cut(0.046, 0.029, -0.006),
    cut(0.05, -0.042, -0.006),
  ];
  panel(b, bevel, front, dark, M.Metal);
  // Offset the prism cuts from row to row so the mirrored facets catch
  // different highlights above and below the small amber bulb.
  const honey = new T.Color('#cd843e');
  const gold = new T.Color('#e4bc86');
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 9; col++) {
      const x = (col - 4.5) * 0.01,
        y = (row - 2) * 0.019;
      const bulb = Math.hypot((col - 4) * 0.68, row - 2.7) < 1.59;
      const mid = cut(x + 0.004, y + 0.012, -0.016 - (col % 3) * 0.0008);
      const edge = [
        cut(x, y, -0.01),
        cut(x, y + 0.019, -0.01),
        cut(x + 0.01, y + 0.019, -0.01),
        cut(x + 0.01, y, -0.01),
      ];
      const tint = bulb ? [gold, honey, amber, honey] : [dark, steel, silver, trim];
      for (let i = 0; i < 4; i++)
        panel(
          b,
          [edge[i], edge[(i + 1) % 4], mid],
          front,
          tint[(i + col + row * 2) % 4],
          bulb && i !== 3 ? M.Amber : M.Metal,
        );
    }
  panel(
    b,
    bevel.map((p) => v(p.x, p.y, -0.02)),
    front,
    new T.Color('#766c5d'),
    M.Glass,
  );
  const centre = v(axis, -0.046, -0.002);
  const lensTint = new T.Color('#857e72');
  const point = (i: number, r: number, d: number) =>
    centre.clone().add(v(r * Math.cos((i * Math.PI) / 10), r * Math.sin((i * Math.PI) / 10), -d));
  for (let i = 0; i < 20; i++) {
    panel(
      b,
      [point(i, 0.048, 0), point(i + 1, 0.048, 0), point(i + 1, 0.042, 0.011), point(i, 0.042, 0.011)],
      front,
      black,
      M.Rubber,
    );
    const colour = i < 10 ? (i % 2 ? dark : steel) : i % 2 ? silver : steel;
    panel(
      b,
      [
        point(i, 0.042, 0.011),
        point(i + 1, 0.042, 0.011),
        point(i + 1, 0.036, 0.013),
        point(i, 0.036, 0.013),
      ],
      front,
      i < 10 ? steel : dark,
      M.Metal,
    );
    panel(
      b,
      [
        point(i, 0.036, 0.013),
        point(i + 1, 0.036, 0.013),
        point(i + 1, 0.013, 0.001),
        point(i, 0.013, 0.001),
      ],
      front,
      colour,
      M.Metal,
    );
    panel(b, [point(i, 0.013, 0.001), point(i + 1, 0.013, 0.001), point(0, 0, 0.006)], front, steel, M.Lamp);
    panel(
      b,
      [point(i, 0.042, 0.011), point(i + 1, 0.042, 0.011), point(0, 0, 0.021)],
      front,
      lensTint,
      M.Glass,
    );
  }
  for (const i of [3, 6, 14])
    panel(
      b,
      [point(i, 0.034, 0.016), point(i + 1, 0.029, 0.017), point(i, 0.019, 0.02)],
      front,
      silver,
      M.Paint,
    );
  b.pop();
}

// Sections start at the radiator opening. The rolled edge, inset, lamp pocket
// and guard are all part of one moulding, including the fold under each lamp.
function frontHalf() {
  const b = new Builder();
  b.tag = Z.Front;
  const bumper = [
    [
      v(0.5, -0.068, -2.37),
      v(0.516, -0.073, -2.366),
      v(0.549, -0.074, -2.35),
      v(0.587, -0.07, -2.32),
      v(0.671, -0.043, -2.267),
      v(0.764, 0.019, -2.19),
      v(0.818, 0.046, -2.12),
      v(0.841, 0.07, -2.069),
      v(0.857, 0.111, -1.995),
    ],
    [
      v(0.433, 0.008, -2.418),
      v(0.475, -0.013, -2.415),
      v(0.53, -0.056, -2.4),
      v(0.588, -0.062, -2.38),
      v(0.673, -0.03, -2.32),
      v(0.77, 0.007, -2.263),
      v(0.836, 0.051, -2.215),
      v(0.865, 0.067, -2.14),
      v(0.888, 0.134, -1.995),
    ],
    [
      v(0.451, 0.068, -2.431),
      v(0.483, 0.065, -2.429),
      v(0.533, 0.061, -2.415),
      v(0.595, 0.055, -2.38),
      v(0.687, 0.075, -2.334),
      v(0.801, 0.097, -2.266),
      v(0.863, 0.116, -2.228),
      v(0.882, 0.126, -2.153),
      v(0.897, 0.158, -1.995),
    ],
    [
      v(0.457, 0.112, -2.408),
      v(0.486, 0.113, -2.406),
      v(0.53, 0.105, -2.403),
      v(0.585, 0.104, -2.375),
      v(0.68, 0.123, -2.304),
      v(0.8, 0.134, -2.21),
      v(0.853, 0.144, -2.167),
      v(0.886, 0.162, -2.136),
      v(0.9, 0.186, -1.995),
    ],
    [
      v(0.487, 0.143, -2.391),
      v(0.506, 0.134, -2.396),
      v(0.531, 0.127, -2.378),
      v(0.55, 0.121, -2.343),
      v(0.655, 0.141, -2.28),
      v(0.773, 0.164, -2.2),
      v(0.853, 0.164, -2.14),
      v(0.888, 0.19, -2.112),
      v(0.902, 0.224, -1.985),
    ],
    [
      v(0.486, 0.224, -2.391),
      v(0.502, 0.212, -2.4),
      v(0.532, 0.194, -2.381),
      v(0.547, 0.184, -2.331),
      v(0.651, 0.193, -2.266),
      v(0.781, 0.206, -2.18),
      v(0.852, 0.212, -2.107),
      v(0.891, 0.244, -2.098),
      v(0.898, 0.292, -1.976),
    ],
    [
      v(0.474, 0.397, -2.4),
      v(0.491, 0.399, -2.408),
      v(0.52, 0.401, -2.381),
      v(0.543, 0.406, -2.335),
      v(0.646, 0.413, -2.278),
      v(0.781, 0.431, -2.193),
      v(0.855, 0.435, -2.132),
      v(0.886, 0.436, -2.092),
      v(0.896, 0.432, -1.96),
    ],
    [
      v(0.474, 0.431, -2.393),
      v(0.49, 0.433, -2.399),
      v(0.524, 0.435, -2.387),
      v(0.555, 0.443, -2.36),
      v(0.661, 0.453, -2.299),
      v(0.782, 0.463, -2.221),
      v(0.856, 0.481, -2.162),
      v(0.884, 0.49, -2.081),
      v(0.89, 0.49, -1.955),
    ],
    [
      v(0.492, 0.48, -2.368),
      v(0.57, 0.489, -2.327),
      v(0.652, 0.502, -2.277),
      v(0.728, 0.515, -2.223),
      v(0.787, 0.524, -2.167),
      v(0.826, 0.525, -2.128),
      v(0.851, 0.535, -2.06),
      v(0.869, 0.547, -1.993),
      v(0.881, 0.556, -1.948),
    ],
  ].map(curve);
  const lower = bumper[8];
  skin(b, bumper.slice(0, 2), white);
  skin(b, bumper.slice(1, 3), white);
  skin(b, bumper.slice(2, 4), white);
  skin(b, bumper.slice(3, 5), white);
  for (const [i, j] of [
    [0, 17],
    [28, 33],
  ]) {
    const surround = bumper.slice(4, 8).map((row) => row.slice(i, j));
    skin(b, surround.slice(0, 3), white);
    skin(b, surround.slice(2), white);
  }
  skin(b, bumper.slice(7), white);
  skin(b, [bumper[0].map((p) => v(p.x * 0.96, 0.07, -1.985)), bumper[0]], trim, M.Rubber);
  // Follow the fine raised edge from the underside of the light to the
  // kick-up below the insert. Two folds let the ridge catch light in profile.
  const crease = [
    v(0.519, 0.405, -2.389),
    v(0.527, 0.363, -2.389),
    v(0.536, 0.209, -2.384),
    v(0.542, 0.165, -2.374),
    v(0.551, 0.142, -2.366),
    v(0.575, 0.135, -2.348),
    v(0.677, 0.153, -2.29),
    v(0.771, 0.167, -2.225),
    v(0.81, 0.167, -2.19),
    v(0.83, 0.155, -2.171),
    v(0.852, 0.128, -2.16),
  ];
  const line = crease.map((p, i) => p.clone().add(v(i < 4 ? 0.007 : 0, i < 4 ? 0 : 0.007, -0.004)));
  press(b, [crease, line], v(0.5, 0, -1), white);
  press(b, [line, line.map((p) => p.clone().add(v(0.006, 0.002, 0.035)))], v(1, 1, -0.1), white);
  const upper = curve([
    v(0.555, 0.632, -2.305),
    v(0.672, 0.634, -2.25),
    v(0.778, 0.638, -2.153),
    v(0.84, 0.644, -1.988),
    v(0.858, 0.651, -1.846),
  ]);
  headlights(b, lower, upper);
  // The centre of the bonnet hangs over the grille. The two pressed
  // ridges run back into the scuttle, dropping to a fine seam at the sides.
  const bonnet = [
    [v(0, 0.63, -2.415), v(0.293, 0.63, -2.39), upper[0], upper[4], upper[8], upper[12], upper[16]],
    [
      v(0, 0.663, -2.413),
      v(0.292, 0.655, -2.388),
      v(0.553, 0.658, -2.305),
      v(0.666, 0.662, -2.24),
      v(0.77, 0.664, -2.135),
      v(0.836, 0.661, -1.979),
      v(0.856, 0.66, -1.817),
    ],
    [
      v(0, 0.689, -2.35),
      v(0.22, 0.69, -2.347),
      v(0.523, 0.7, -2.27),
      v(0.635, 0.71, -2.186),
      v(0.73, 0.697, -2.086),
      v(0.817, 0.683, -1.952),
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
  // Keep the deep black centre slightly proud of the lamps. The lower
  // opening is set back behind the painted uprights and the plate carrier.
  const bow = (p: T.Vector3, depth: number) =>
    Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return v(p.x * t, p.y, p.z - depth * (1 - t * t));
    });
  const edges = bumper.map((row) => row[0]);
  const lowerEdge = bow(edges[3], 0.007);
  const upperEdge = bow(edges[7], 0.044);
  const lipTop = bow(edges[1], 0.006);
  const lipFace = bow(edges[2], 0.006);
  const bottom = bow(edges[0], 0.007);
  skin(b, [bottom.map((p) => v(p.x * 0.96, 0.07, -1.985)), bottom], trim, M.Rubber);
  // The shallow recess underneath the painted lower lip.
  const ledge = bow(v(0.453, -0.012, -2.397), 0.012);
  const roll = bow(v(0.496, -0.054, -2.392), 0.012);
  skin(b, [bottom, roll], white);
  skin(b, [roll, ledge], white);
  for (const x of [0.14, 0.275, 0.378]) {
    b.block(x, -0.056, -2.399 + 0.035 * x * x, 0.045, 0.007, 0.028, steel, M.Paint, Z.Front);
  }
  panel(b, [bottom[8], roll[8], ledge[8], lipTop[8]], v(-1, 0, -1), white);
  skin(b, [ledge, lipTop], steel);
  skin(b, [lipTop, lipFace], white);
  skin(b, [lipFace, lowerEdge], white);
  const inletBase = bow(v(0.42, 0.137, -2.355), 0.023);
  const inletTop = bow(v(0.456, 0.343, -2.346), 0.023);
  skin(b, [lowerEdge, inletBase], trim, M.Rubber);
  skin(b, [inletBase, inletTop], black, M.Rubber);
  inlet(b);
  const side = [edges[3], edges[4], edges[5], v(0.478, 0.341, -2.399)];
  const inside = [inletBase[8], v(0.448, 0.166, -2.354), v(0.456, 0.224, -2.348), inletTop[8]];
  press(b, [side, inside], v(-1, 0, -0.4), trim, M.Rubber);
  const chin = bow(v(0.478, 0.341, -2.399), 0.034);
  skin(b, [inletTop, chin], trim, M.Rubber);
  const plastic = new T.Color('#393a3b');
  skin(b, [chin, bow(edges[6], 0.038), upperEdge], plastic, M.Rubber);
  panel(b, [edges[5], chin[8], edges[6]], v(1, 0, -1), plastic, M.Rubber);
  const deck = bonnet[0].slice(0, 9);

  // The centre of the bonnet overhangs two openings. The upper edge of
  // each one follows the two satin black steps out to the headlamp.
  const bladeSection = (h: number, d: number, flare: number) =>
    deck.map((p, i) => {
      const u = i / 8;
      return v(
        p.x * (0.888 + 0.112 * h),
        0.484 + 0.146 * h + flare * Math.pow(u, 5),
        p.z - d - 0.01 * (1 - h),
      );
    });
  const cut = (y: number, tip: number, span: number, depth: number) =>
    deck.map((p, i) => {
      const u = i / 8;
      return v(p.x * span, y + tip * u ** 6, -2.433 + 0.105 * u * u * span * span - depth);
    });
  const recess = [
    cut(0.469, 0.052, 0.873, 0.002),
    cut(0.477, 0.053, 0.861, 0.011),
    cut(0.487, 0.048, 0.847, 0.01),
    cut(0.501, 0.044, 0.837, 0.004),
    cut(0.553, 0.031, 0.858, 0.004),
  ];
  skin(b, [upperEdge, recess[0]], plastic, M.Rubber);
  skin(b, recess.slice(0, 2), trim, M.Paint);
  skin(b, recess.slice(1, 3), dark, M.Metal);
  skin(b, recess.slice(2, 4), trim, M.Rubber);
  skin(b, recess.slice(3), new T.Color('#0b0c0e'), M.Rubber);
  // The narrow strip of visible mesh above the bumper is in shadow.
  for (let i = 2; i < 8; i++) {
    const x = i * 0.052;
    const z = -2.448 + 0.34 * x * x;
    panel(
      b,
      [
        v(x, 0.5, z),
        v(x + 0.012, 0.525, z + 0.003),
        v(x + 0.016, 0.525, z + 0.004),
        v(x + 0.006, 0.5, z + 0.002),
      ],
      v(0, 0, -1),
      trim,
      M.Rubber,
    );
  }
  const blade = [
    bladeSection(0.426, 0.032, 0.049),
    bladeSection(0.48, 0.039, 0.052),
    bladeSection(0.681, 0.034, 0.039),
    bladeSection(0.708, 0.029, 0.038),
    bladeSection(0.91, 0.021, 0.004),
    bladeSection(0.971, 0.009, 0),
  ];
  skin(b, [recess[4], blade[0]], black, M.Rubber);
  skin(b, blade.slice(0, 2), trim, M.Metal);
  skin(b, blade.slice(1, 3), new T.Color('#333539'), M.Paint);
  skin(b, blade.slice(2, 4), dark, M.Metal);
  skin(b, blade.slice(3, 5), new T.Color('#27292b'), M.Paint);
  skin(b, blade.slice(4), trim, M.Paint);
  skin(b, [blade[5], deck], black, M.Rubber);
  const ends = [...recess, ...blade].map((row) => row[8]);
  // Close the diagonal seam beside the lamp along the actual opening.
  const lampEdge = (t: number) => edges[8].clone().lerp(deck[8], t);
  const sideLine = [
    edges[7],
    edges[8],
    lampEdge(0.12),
    lampEdge(0.25),
    lampEdge(0.4),
    lampEdge(0.51),
    lampEdge(0.56),
    lampEdge(0.697),
    lampEdge(0.741),
    lampEdge(0.914),
    lampEdge(0.971),
  ];
  press(b, [ends, sideLine], v(0.6, 0, -1), trim, M.Paint);
  panel(b, [sideLine[10], ends[10], deck[8]], v(0.7, 0, -1), black, M.Rubber);
  cornerLamp(b, bumper);
  // The leading edge of the wing meets every section of the bumper.
  // Run a raised lip around the opening and return it into the liner.
  b.tag = Z.Sides;
  const lip = curve([
    bumper[0].at(-1)!,
    v(0.896, 0.191, -1.923),
    v(0.9, 0.293, -1.836),
    v(0.903, 0.356, -1.704),
    v(0.904, 0.378, -1.507),
    v(0.903, 0.36, -1.317),
    v(0.902, 0.301, -1.176),
    v(0.895, 0.195, -1.081),
    v(0.886, 0.033, -0.976),
  ]);
  const edge = [...bumper.map((row) => row.at(-1)!), ...bonnet.map((row) => row[24])];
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

  // One black triangular base cradles the three chrome diamonds.
  const front = v(0, 0, -1);
  const outline = [
    v(0, 0.626, -2.457),
    v(-0.102, 0.47, -2.452),
    v(-0.095, 0.457, -2.452),
    v(0.095, 0.457, -2.452),
    v(0.102, 0.47, -2.452),
  ];
  const back = outline.map((p) => v(p.x * 1.08, p.y, -2.417));
  press(b, [outline.concat(outline[0]), back.concat(back[0])], front, trim, M.Rubber);
  panel(b, outline, front, black, M.Rubber);
  for (const a of [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3]) {
    b.push().translate(0, 0.529, -2.461).rotate(0, 0, a);
    const rim = [v(0, 0, 0), v(-0.0245, 0.042, 0), v(0, 0.084, 0), v(0.0245, 0.042, 0)];
    const bevel = rim.map((p) => v(p.x * 0.855, 0.041 + (p.y - 0.041) * 0.855, -0.005));
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      panel(b, [rim[i], bevel[i], bevel[k], rim[k]], front, i < 2 ? steel : silver, M.Metal);
    }
    panel(b, [bevel[0], bevel[1], bevel[2]], front, white);
    panel(b, [bevel[0], bevel[2], bevel[3]], front, silver);
    b.pop();
  }
  b.block(0, 0.324, -2.436, 0.545, 0.115, 0.052, trim, M.Rubber, Z.Front, 0.009);
  plate(b, 0, 0.307, -2.465, Math.PI);
  // The recovery point remains accessible through the lower mesh.
  b.block(0, 0.194, -2.409, 0.227, 0.04, 0.056, trim, M.Rubber, Z.Front, 0.009);
  b.block(0, 0.194, -2.438, 0.186, 0.017, 0.006, black, M.Rubber, Z.Front);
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
