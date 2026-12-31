import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { cleanGeometry } from './bodyRefinement';
import { spin } from './broncoGear';
import { closed, rounded, sheet, well, type Line } from './measuredPanels';
import { sooty80Colors as C } from './sooty80Paint';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Sooty's black beadlock wheel and 315/75R16 mud tyre. Axle along x, outer face at +x.
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const rubber = new THREE.Color('#27282A'),
  lug = new THREE.Color('#35363A'),
  black = new THREE.Color('#33363A'),
  shadow = new THREE.Color('#131415'),
  copper = new THREE.Color('#C67C4E');

/** Letters as strokes on a grid one wide and one high. */
const GLYPHS: Record<string, number[][]> = {
  M: [
    [0, 0, 0, 1],
    [0, 1, 0.5, 0.35],
    [0.5, 0.35, 1, 1],
    [1, 1, 1, 0],
  ],
  U: [
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [1, 0, 1, 1],
  ],
  D: [
    [0, 0, 0, 1],
    [0, 1, 0.75, 1],
    [0.75, 1, 1, 0.5],
    [1, 0.5, 0.75, 0],
    [0.75, 0, 0, 0],
  ],
  T: [
    [0, 1, 1, 1],
    [0.5, 1, 0.5, 0],
  ],
  E: [
    [1, 1, 0, 1],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0.5, 0.8, 0.5],
  ],
  R: [
    [0, 0, 0, 1],
    [0, 1, 1, 1],
    [1, 1, 1, 0.5],
    [1, 0.5, 0, 0.5],
    [0.4, 0.5, 1, 0],
  ],
  A: [
    [0, 0, 0.5, 1],
    [0.5, 1, 1, 0],
    [0.25, 0.4, 0.75, 0.4],
  ],
  I: [[0.5, 0, 0.5, 1]],
  N: [
    [0, 0, 0, 1],
    [0, 1, 1, 0],
    [1, 0, 1, 1],
  ],
};

function tyre(b: VehicleBuilder, tuning: VehicleTuning): void {
  const r = tuning.wheelRadius,
    half = tuning.wheelWidth / 2;
  b.tag = Z.Trim;
  /** Radius of the tread across its width: nearly flat, then rolling off at the shoulder. */
  const crown = (x: number) =>
    r - 0.0035 * (x / 0.1) ** 2 - 0.011 * THREE.MathUtils.smoothstep(x, 0.1, 0.158);
  // From the bead, out over the sidewall, to the floor of the tread.
  const wall: [number, number][] = [
    [0.207, half - 0.03],
    [0.223, half - 0.018],
    [0.238, half - 0.009],
    [0.262, half - 0.002],
    [0.3, half + 0.002],
    [0.335, half + 0.001],
    [0.372, half - 0.005],
    [0.4, half - 0.015],
    [0.419, half - 0.031],
    [r - 0.0165, half - 0.056],
    [r - 0.0145, 0.05],
  ];
  spin(
    b,
    [...wall.map(([radius, x]): [number, number] => [radius, -x]), ...[...wall].reverse()],
    rubber,
    M.Rubber,
    48,
  );
  /** How far out the sidewall is at a radius. */
  const out = (radius: number) => {
    const i = Math.max(
      1,
      wall.findIndex((p) => p[0] >= radius),
    );
    const [a, c] = [wall[i - 1], wall[i]];
    return mix(a[1], c[1], (radius - a[0]) / (c[0] - a[0]));
  };
  for (const [radius, w] of [
    [0.247, 0.0022],
    [0.338, 0.0026],
  ])
    for (const s of sides) b.ring(s * (out(radius) + 0.0005), 0, 0, radius, w, lug, M.Rubber, 'x');

  b.slot = M.Rubber;
  const spot = (x: number, a: number, radius: number) => v(x, radius * Math.cos(a), radius * Math.sin(a));
  /** A raised block: outline corners as (x, angle), with its top on `top` and its foot in the groove. */
  const block = (
    s: number,
    a0: number,
    rows: [x: number, from: number, to: number, top: number, foot: number][],
  ) => {
    const at = (x: number, a: number, radius: number) => spot(s * x, a0 + s * a, radius);
    // The far half is the near half turned round, not mirrored, so both face out the same way.
    const quad = (p: THREE.Vector3, q: THREE.Vector3, t: THREE.Vector3, u: THREE.Vector3, color = lug) =>
      b.quad(u, t, q, p, color);
    for (let i = 1; i < rows.length; i++) {
      const [p, q] = [rows[i - 1], rows[i]];
      // The block narrows a little to its top.
      const e = 0.004;
      const [pa, pb, qa, qb] = [
        at(p[0], p[1] + e, p[3]),
        at(p[0], p[2] - e, p[3]),
        at(q[0], q[1] + e, q[3]),
        at(q[0], q[2] - e, q[3]),
      ];
      quad(pa, qa, qb, pb);
      quad(at(p[0], p[1], p[4]), at(q[0], q[1], q[4]), qa, pa, rubber);
      quad(pb, qb, at(q[0], q[2], q[4]), at(p[0], p[2], p[4]), rubber);
      if (i === 1) quad(at(p[0], p[2], p[4]), at(p[0], p[1], p[4]), pa, pb, rubber);
      if (i === rows.length - 1) quad(at(q[0], q[1], q[4]), at(q[0], q[2], q[4]), qb, qa, rubber);
    }
  };
  /** A flat raised bar on the sidewall between two points given as (radius, angle). */
  const bar = (
    s: number,
    [r0, a0]: number[],
    [r1, a1]: number[],
    wide: number,
    high: number,
    color = lug,
  ) => {
    const p = [r0 * Math.cos(a0), r0 * Math.sin(a0)],
      q = [r1 * Math.cos(a1), r1 * Math.sin(a1)],
      l = Math.hypot(q[0] - p[0], q[1] - p[1]),
      [nx, ny] = [(-(q[1] - p[1]) / l) * (wide / 2), ((q[0] - p[0]) / l) * (wide / 2)];
    const at = ([y, z]: number[], k: number, lift: number) => {
      const [yy, zz] = [y + nx * k, z + ny * k];
      return v(s * (out(Math.hypot(yy, zz)) + lift), yy, zz);
    };
    const [top, low] = [
      [at(p, -0.8, high), at(p, 0.8, high), at(q, 0.8, high), at(q, -0.8, high)],
      [at(p, -1, -0.002), at(p, 1, -0.002), at(q, 1, -0.002), at(q, -1, -0.002)],
    ];
    const face = (four: THREE.Vector3[], tint: THREE.Color) =>
      s < 0
        ? b.quad(four[0], four[1], four[2], four[3], tint)
        : b.quad(four[3], four[2], four[1], four[0], tint);
    face(top, color);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face([low[i], low[j], top[j], top[i]], rubber);
    }
  };

  const count = 34,
    pitch = (2 * Math.PI) / count,
    floor = r - 0.019;
  for (let i = 0; i < count; i++)
    for (const s of sides) {
      const a = (i + (s > 0 ? 0.5 : 0)) * pitch,
        long = i % 2 ? 1 : 0;
      const row = (
        x: number,
        from: number,
        to: number,
        foot = floor,
      ): [number, number, number, number, number] => [x, from * pitch, to * pitch, crown(x), foot];
      // Two staggered rows down the middle, notched into each other.
      block(s, a, [row(0.004, -0.42, 0.3), row(0.028, -0.3, 0.42), row(0.05, -0.36, 0.32)]);
      block(s, a, [row(0.057, -0.2, 0.55), row(0.078, -0.08, 0.62), row(0.099, -0.06, 0.6)]);
      // The shoulder block folds over the edge, down the wall and back in to it.
      const low = 0.4 - 0.012 * long;
      block(s, a, [
        row(0.106, -0.34 - 0.06 * long, 0.34, 0.42),
        row(0.134, -0.36 - 0.06 * long, 0.36, 0.4),
        [0.149, (-0.36 - 0.06 * long) * pitch, 0.36 * pitch, r - 0.0165, low - 0.012],
        [0.1575, -0.3 * pitch, 0.34 * pitch, 0.414, low - 0.012],
        [0.1575, -0.3 * pitch, 0.34 * pitch, low, low - 0.012],
        [0.139, -0.3 * pitch, 0.34 * pitch, low - 0.008, low - 0.012],
      ]);
      // The zigzag blocks on the upper wall.
      if (s > 0) {
        const z = (radius: number, k: number) => [radius, a + k * pitch];
        bar(s, z(0.4, -0.3), z(0.398, 0.3), 0.013, 0.007);
        bar(s, z(0.398, 0.24), z(0.357, -0.22), 0.013, 0.0065);
        bar(s, z(0.355, -0.24), z(0.353, 0.32), 0.012, 0.0055);
      } else bar(s, [0.402, a - 0.2 * pitch], [0.36, a + 0.12 * pitch], 0.026, 0.004);
    }
  // Raised lettering, twice round the outer wall.
  const text = 'MUD TERRAIN',
    [wide, high, low] = [0.02, 0.034, 0.277];
  for (const turn of [0, Math.PI])
    [...text].forEach((ch, i) => {
      const at = (x: number, y: number) => {
        // Read from outside, the letters run clockwise with their feet towards the axle.
        const radius = low + y * high;
        return [radius, turn - ((i - (text.length - 1) / 2) * 0.031 + (x - 0.5) * wide) / (low + high / 2)];
      };
      for (const [x0, y0, x1, y1] of GLYPHS[ch] ?? []) bar(1, at(x0, y0), at(x1, y1), 0.0058, 0.0026);
    });
}

/** A black beadlock: bolted ring, deep barrel, ten triangular windows, and a chrome hub with a copper dial. */
export function buildVehicleWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  tyre(b, tuning);
  b.tag = Z.Trim;
  const face = 0.158;
  // The clamp ring, then the barrel stepping down to the centre.
  spin(
    b,
    [
      [0.222, face - 0.026],
      [0.2285, face - 0.018],
      [0.2285, face - 0.005],
      [0.2255, face],
      [0.187, face],
      [0.184, face - 0.003],
      [0.1835, face - 0.016],
      [0.18, face - 0.018],
      [0.1795, face - 0.036],
      [0.1735, face - 0.042],
      [0.173, face - 0.074],
    ],
    black,
    M.Paint,
    56,
  );
  const count = 28;
  for (let i = 0; i < count; i++) {
    b.push()
      .rotate((i * 2 * Math.PI) / count, 0, 0)
      .translate(face, 0.2065, 0)
      .rotate(0, 0, -Math.PI / 2);
    b.slot = M.Paint;
    b.push()
      .translate(0, 0.0006, 0)
      .rotate(-Math.PI / 2, 0, 0);
    b.geometry(new THREE.CircleGeometry(0.0108, 8), shadow);
    b.pop();
    b.slot = M.Metal;
    b.push().translate(0, 0.0042, 0);
    b.geometry(new THREE.CylinderGeometry(0.0062, 0.0074, 0.008, 6), C.chrome);
    b.pop();
    b.pop();
  }
  // The pressed centre, with its windows wide at the barrel and pointed at the hub.
  const dish = (radius: number) =>
    face - 0.072 + 0.014 * (1 - THREE.MathUtils.smoothstep(radius, 0.085, 0.135));
  const at = (y: number, z: number, back = 0) => v(dish(Math.hypot(y, z)) - back, y, z);
  const circle = (radius: number, n: number): Line =>
    Array.from({ length: n }, (_, i) => [
      radius * Math.cos((i / n) * 2 * Math.PI),
      radius * Math.sin((i / n) * 2 * Math.PI),
    ]);
  const windows = Array.from({ length: 10 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 5,
      turn = (radius: number, off: number): [number, number] => [
        radius * Math.cos(a) - off * Math.sin(a),
        radius * Math.sin(a) + off * Math.cos(a),
      ];
    return rounded([
      [...turn(0.158, -0.0415), 0.006],
      [...turn(0.1665, 0)],
      [...turn(0.158, 0.0415), 0.006],
      [...turn(0.128, 0.0145)],
      [...turn(0.099, 0.0045), 0.004],
      [...turn(0.099, -0.0045), 0.004],
      [...turn(0.128, -0.0145)],
    ] as [number, number, number?][]);
  });
  sheet(b, 1, circle(0.1745, 48), (z, y) => at(y, z), black, M.Paint, windows, 0.05);
  for (const hole of windows) {
    const edge = closed(hole);
    well(
      b,
      edge.map(([z, y]) => at(y, z)),
      edge.map(([z, y]) => at(y, z, 0.013)),
      black,
      M.Paint,
    );
  }
  spin(
    b,
    [
      [0.174, 0.03],
      [0.05, 0.026],
    ],
    shadow,
    M.Fabric,
    32,
  );
  // Six black nuts round the raised middle.
  const hub = dish(0);
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3,
      [y, z] = [0.0705 * Math.cos(a), 0.0705 * Math.sin(a)];
    b.rod(v(hub - 0.002, y, z), v(hub + 0.003, y, z), 0.0135, shadow, M.Metal, Z.Trim);
    b.rod(v(hub, y, z), v(hub + 0.017, y, z), 0.0095, black, M.Metal, Z.Trim);
  }
  // The chrome free-wheeling hub, its bolts, and the copper dial.
  spin(
    b,
    [
      [0.054, hub - 0.002],
      [0.054, hub + 0.012],
      [0.05, hub + 0.018],
      [0.0485, hub + 0.034],
      [0.045, hub + 0.04],
      [0.03, hub + 0.041],
    ],
    C.chrome,
    M.Metal,
    36,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      [y, z] = [0.0385 * Math.cos(a), 0.0385 * Math.sin(a)];
    b.rod(v(hub + 0.04, y, z), v(hub + 0.0445, y, z), 0.0052, C.steel, M.Metal, Z.Trim);
  }
  spin(
    b,
    [
      [0.031, hub + 0.04],
      [0.031, hub + 0.049],
      [0.029, hub + 0.0515],
      [0, hub + 0.0515],
    ],
    copper,
    M.Metal,
    28,
  );
  b.push().rotate(0.6, 0, 0);
  b.block(hub + 0.053, 0, 0, 0.005, 0.044, 0.0085, copper, M.Metal, Z.Trim, 0.002);
  b.pop();
  b.rod(v(face - 0.03, 0.176, 0.02), v(face - 0.008, 0.172, 0.02), 0.0035, C.rubber, M.Rubber, Z.Trim);
  return cleanGeometry(b.build());
}
