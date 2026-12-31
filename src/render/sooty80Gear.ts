import * as THREE from 'three';
import { hitchPoint } from '../data/trailers';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { continuousTube } from './bodyRefinement';
import { rect } from './dentsideCab';
import { closed, dense, quilt, rounded, sheet, well, type Line } from './measuredPanels';
import { mirrorGlass } from './mirrors';
import { sooty80Colors as C, sooty80Plate } from './sooty80Paint';
import * as S from './sooty80Shape';
import { mountSpare } from './spares';
import { buildStowedPair } from './stowedBoards';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Everything bolted to Sooty MkII: the folded bars and their lamps, sliders, snorkel, towing mirrors,
// platform rack, awning, spare on its swing arm, tow bar and chassis.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const ring = (r: number, n: number, x = 0, y = 0): Line =>
  steps(n)
    .slice(1)
    .map((t) => [x + r * Math.cos(t * 2 * Math.PI), y + r * Math.sin(t * 2 * Math.PI)]);

/** A thick tube swept along straights with rounded bends. `reach` is how far back each bend starts. */
function pipe(b: VehicleBuilder, points: V[], r: number, reach: number, zone: number, sidesOf = 16): V[] {
  const path: V[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [a, c, d] = [points[i - 1], points[i], points[i + 1]],
      near = Math.min(reach, a.distanceTo(c) * 0.48, d.distanceTo(c) * 0.48),
      from = c.clone().add(a.clone().sub(c).setLength(near)),
      to = c.clone().add(d.clone().sub(c).setLength(near)),
      bend = new THREE.QuadraticBezierCurve3(from, c, to);
    for (const t of steps(6)) path.push(bend.getPoint(t));
  }
  path.push(points[points.length - 1]);
  let across = v(1, 0, 0);
  const rows = path.map((p, i) => {
    const way = path[Math.min(i + 1, path.length - 1)]
      .clone()
      .sub(path[Math.max(0, i - 1)])
      .normalize();
    across = across.clone().addScaledVector(way, -across.dot(way)).normalize();
    const up = way.clone().cross(across);
    return steps(sidesOf).map((t) =>
      p
        .clone()
        .addScaledVector(across, r * Math.cos(t * 2 * Math.PI))
        .addScaledVector(up, r * Math.sin(t * 2 * Math.PI)),
    );
  });
  b.tag = zone;
  quilt(b, rows, 1, C.powder, M.Rubber);
  return path;
}

// --- Folded steel bars ----------------------------------------------------------------------------

/** One upright cut through a bar: its face, its edges, and where its top and foot run back to. */
interface Station {
  x: number;
  z: number;
  top: number;
  chin: number;
  foot: number;
  back: [x: number, z: number];
}
const station = (
  x: number,
  z: number,
  top: number,
  chin: number,
  foot: number,
  back: [number, number],
): Station => ({ x, z, top, chin, foot, back });

const FRONT_BAR = [
  station(0, -2.32, 0.38, 0.125, 0.1, [0, -2.13]),
  station(0.408, -2.32, 0.38, 0.125, 0.1, [0.408, -2.12]),
  station(0.62, -2.2504, 0.377, 0.185, 0.14, [0.6, -2.05]),
  station(0.88, -2.165, 0.37, 0.262, 0.222, [0.77, -1.99]),
  station(0.985, -2.072, 0.363, 0.292, 0.268, [0.79, -1.96]),
  station(0.998, -1.955, 0.357, 0.318, 0.304, [0.83, -1.945]),
];
const REAR_BAR = [
  station(0, 2.49, 0.275, 0.1, 0.071, [0, 2.29]),
  station(0.57, 2.49, 0.275, 0.1, 0.071, [0.57, 2.29]),
  station(0.89, 2.414, 0.275, 0.15, 0.123, [0.76, 2.26]),
  station(0.972, 2.325, 0.27, 0.168, 0.145, [0.78, 2.2]),
  station(0.965, 2.0, 0.262, 0.175, 0.152, [0.8, 1.99]),
];

/** A bar of folded plate, drawn inside and out because it shows from underneath as well. */
function folded(b: VehicleBuilder, bar: Station[], way: number, zone: number): void {
  for (const s of sides) {
    b.tag = zone;
    // Each cut runs from the back of the top, over the face, to the back of the foot.
    const cut = ({ x, z, top, chin, foot, back: [bx, bz] }: Station) => {
      const run = v(s * (bx - x), 0, bz - z).normalize(),
        at = (y: number, set: number) => v(s * x, y, z).addScaledVector(run, set);
      return [
        v(s * bx, top, bz),
        at(top, 0.022),
        at(top - 0.02, 0),
        at(chin, 0),
        at(foot, 0.055),
        at(foot + 0.004, 0.13),
      ];
    };
    const cuts = bar.map(cut);
    const facing = [v(0, 1, 0), v(0, 1, way), v(0, 0, way), v(0, -1, way), v(0, -1, 0)];
    for (let i = 1; i < cuts.length; i++)
      for (let k = 0; k < 5; k++) {
        const rows = [i - 1, i].map((n) => [cuts[n][k], cuts[n][k + 1]]);
        const out = facing[k].clone();
        // The wings face more and more to the side.
        if (k > 0 && k < 4) {
          const [p, q] = [cuts[i - 1][3], cuts[i][3]],
            n = v(-(q.z - p.z), 0, q.x - p.x).normalize();
          if (n.z * way < 0 || (Math.abs(n.z) < 0.1 && n.x * s < 0)) n.negate();
          out.setX(n.x).setZ(n.z);
          if (k === 2) out.y = 0;
        }
        out.normalize();
        press(b, rows, out, C.powder, M.Rubber);
        press(
          b,
          rows.map((row) => row.map((p) => p.clone().addScaledVector(out, -0.004))),
          out.clone().negate(),
          C.powder,
          M.Rubber,
        );
      }
    // The closed end.
    const end = cuts[cuts.length - 1],
      middle = end.reduce((sum, p) => sum.add(p), v(0, 0, 0)).multiplyScalar(1 / end.length);
    press(b, [end, end.map(() => middle)], v(0, 0, -way), C.powder, M.Rubber);
  }
}

/** A point on the flat of a bar's wing, at a half-width and height. */
const wing =
  (bar: Station[], from: number, to: number, s: number) =>
  (x: number, y: number, out = 0): V => {
    const [a, c] = [bar[from], bar[to]],
      l = Math.hypot(c.x - a.x, c.z - a.z),
      way = Math.sign(a.z);
    return v(
      s * (x + (Math.abs(c.z - a.z) / l) * out),
      y,
      mix(a.z, c.z, (x - a.x) / (c.x - a.x)) + (way * (c.x - a.x) * out) / l,
    );
  };

// --- Front ----------------------------------------------------------------------------------------

/** Lens centres of the two round driving lamps between the hoops. */
export const SOOTY80_DRIVING_LAMPS = [-0.139, 0.139].map((x) => ({ x, y: 0.514, z: -2.25 }));

function drivingLamp(b: VehicleBuilder, { x, y, z }: { x: number; y: number; z: number }): void {
  const turned = (dz: number, slot: typeof b.slot, color: THREE.Color, geometry: THREE.BufferGeometry) => {
    b.slot = slot;
    b.tag = Z.Front;
    b.push()
      .translate(x, y, z + dz)
      .rotate(0, Math.PI, 0);
    b.geometry(geometry, color);
    b.pop();
  };
  // A finned body behind a deep black bezel, with the orange ring round it.
  b.rod(v(x, y, z + 0.13), v(x, y, z + 0.02), 0.082, C.black, M.Metal, Z.Front);
  for (const dz of [0.052, 0.068, 0.084, 0.1])
    b.rod(v(x, y, z + dz), v(x, y, z + dz + 0.006), 0.1, C.powder, M.Metal, Z.Front);
  turned(
    0.02,
    M.Rubber,
    C.black,
    new THREE.CylinderGeometry(0.112, 0.108, 0.05, 40, 1, true).rotateX(-Math.PI / 2),
  );
  turned(0.018, M.Paint, C.orange, new THREE.TorusGeometry(0.112, 0.0045, 8, 40));
  turned(-0.004, M.Rubber, C.black, new THREE.TorusGeometry(0.107, 0.006, 8, 40));
  turned(0.004, M.DrivingLamp, C.steel, new THREE.CircleGeometry(0.104, 40));
  // Its cluster of small round reflectors.
  const spots: [number, number][] = [[0, 0]];
  for (const [r, n] of [
    [0.034, 6],
    [0.067, 12],
    [0.092, 0],
  ])
    for (let i = 0; i < n; i++)
      spots.push([r * Math.cos((i / n) * 2 * Math.PI), r * Math.sin((i / n) * 2 * Math.PI)]);
  for (const [dx, dy] of spots) {
    const spot = new THREE.RingGeometry(0.0095, 0.0155, 10).translate(dx, dy, 0);
    turned(0.0028, M.DrivingLamp, C.bowl, spot);
    turned(0.0026, M.DrivingLamp, C.lamp, new THREE.CircleGeometry(0.0095, 10).translate(dx, dy, 0));
  }
  // The steel cradle on top of the bar.
  b.block(x, 0.386, z + 0.06, 0.15, 0.008, 0.05, C.steel, M.Metal, Z.Front, 0.002);
  for (const edge of sides) {
    b.rod(
      v(x + 0.072 * edge, 0.388, z + 0.06),
      v(x + 0.112 * edge, 0.45, z + 0.06),
      0.007,
      C.steel,
      M.Metal,
      Z.Front,
    );
    b.rod(
      v(x + 0.112 * edge, 0.45, z + 0.06),
      v(x + 0.112 * edge, y, z + 0.06),
      0.007,
      C.steel,
      M.Metal,
      Z.Front,
    );
    b.rod(
      v(x + 0.098 * edge, y, z + 0.06),
      v(x + 0.122 * edge, y, z + 0.06),
      0.012,
      C.steel,
      M.Metal,
      Z.Front,
    );
  }
}

function frontBar(b: VehicleBuilder, tuning: VehicleTuning): void {
  folded(b, FRONT_BAR, -1, Z.Front);
  for (const s of sides) {
    const face = wing(FRONT_BAR, 1, 3, s);
    b.tag = Z.Front;
    // A round fog lamp set into the wing.
    const [fx, fy] = [0.6, 0.272];
    for (const [r, out, color, slot] of [
      [0.056, 0.003, C.rubber, M.Rubber],
      [0.044, 0.006, C.steel, M.Metal],
      [0.039, 0.0075, C.lens, M.Headlamp],
      [0.02, 0.0085, C.lamp, M.Headlamp],
    ] as const)
      sheet(b, s, ring(r, 28, fx, fy), (x, y) => face(x, y, out), color, slot, [], 0.06);
    b.chain(
      closed(ring(0.052, 28, fx, fy)).map(([x, y]) => face(x, y, 0.004)),
      0.0055,
      C.black,
      M.Rubber,
      Z.Front,
    );
    // The long indicator further out.
    const lens = rect(0.725, 0.309, 0.835, 0.341, 0.013);
    b.tag = Z.Front;
    sheet(b, s, dense(lens, 0.05), (x, y) => face(x, y, 0.008), C.amber, M.Amber, [], 0.06);
    b.chain(
      closed(dense(lens, 0.05)).map(([x, y]) => face(x, y, 0.004)),
      0.0045,
      C.black,
      M.Rubber,
      Z.Front,
    );
    for (let i = 1; i < 9; i++)
      b.rod(
        face(0.73 + i * 0.0112, 0.314, 0.0082),
        face(0.73 + i * 0.0112, 0.336, 0.0082),
        0.001,
        C.amber,
        M.Amber,
        Z.Front,
      );

    // The outer hoop comes off the middle one, runs level over the lamps and bends down to the wing.
    continuousTube(
      b,
      [
        v(s * 0.905, 0.35, -2.09),
        v(s * 0.778, 0.6, -2.118),
        v(s * 0.68, 0.622, -2.14),
        v(s * 0.29, 0.612, -2.205),
      ],
      0.0255,
      C.powder,
      Z.Front,
      M.Rubber,
      { min: 0.1, perRadius: 0, share: 0.45 },
    );
    // Uprights back to the chassis, and the plate closing the side of the skid pan.
    b.block(s * 0.34, 0.2, -2.12, 0.05, 0.2, 0.34, C.chassis, M.Metal, Z.Trim, 0.006);
    for (const way of sides) {
      const x = s * 0.4 + way * 0.003;
      press(
        b,
        [
          [v(x, 0.13, -2.262), v(x, 0.3, -2.262)],
          [v(x, -0.012, -1.97), v(x, 0.2, -1.97)],
        ],
        v(way, 0, 0),
        C.powder,
        M.Rubber,
      );
    }
    for (const [y, z] of [
      [0.05, -2.02],
      [0.075, -2.09],
    ])
      b.rod(v(s * 0.4, y, z), v(s * 0.412, y, z), 0.011, C.steel, M.Metal, Z.Front);
  }
  // The middle hoop, leaning in from its feet.
  continuousTube(
    b,
    [v(-0.432, 0.37, -2.25), v(-0.255, 0.692, -2.19), v(0.255, 0.692, -2.19), v(0.432, 0.37, -2.25)],
    0.029,
    C.powder,
    Z.Front,
    M.Rubber,
    { min: 0.13, perRadius: 0, share: 0.45 },
  );
  for (const s of sides) b.ring(s * 0.43, 0.381, -2.249, 0.031, 0.005, C.powder, M.Rubber, 'y', Z.Front);

  // The skid pan under the winch, with its four slots.
  const pan = (out: number) => (x: number, t: number) =>
    v(x, mix(0.106, -0.02, t) - out, mix(-2.268, -1.962, t));
  const plate: Line = dense(rect(-0.4, 0, 0.4, 1, 0.01), 0.2);
  const slots = [-0.27, -0.09, 0.09, 0.27].map((x) => {
    const r = 0.05;
    return ring(1, 20).map(([a, c]): [number, number] => [x + a * r, 0.42 + c * 0.24 + Math.sign(c) * 0.02]);
  });
  b.tag = Z.Front;
  sheet(b, -1, plate, pan(0.006), C.powder, M.Rubber, slots, 0.2);
  sheet(b, 1, plate, pan(0), C.powder, M.Rubber, slots, 0.2);
  for (const slot of slots)
    well(
      b,
      closed(slot).map(([x, t]) => pan(0.006)(x, t)),
      closed(slot).map(([x, t]) => pan(-0.002)(x, t)),
      C.black,
      M.Rubber,
    );

  // The winch behind the bar, and the black fairlead over its opening.
  const m = tuning.winchMount;
  b.rod(v(-0.14, 0.2, -2.2), v(0.14, 0.2, -2.2), 0.05, C.steel);
  for (const s of sides) b.rod(v(s * 0.14, 0.2, -2.2), v(s * 0.3, 0.2, -2.2), 0.068, C.chassis);
  const hawse = dense(rect(m.x - 0.152, m.y - 0.046, m.x + 0.152, m.y + 0.046, 0.022), 0.08),
    mouth = dense(rect(m.x - 0.1, m.y - 0.017, m.x + 0.1, m.y + 0.017, 0.016), 0.08);
  const on = (z: number) => (x: number, y: number) => v(x, y, z);
  b.tag = Z.Front;
  sheet(b, 1, hawse, on(-2.338), C.black, M.Metal, [mouth], 0.09);
  quilt(
    b,
    [closed(hawse).map(([x, y]) => v(x, y, -2.338)), closed(hawse).map(([x, y]) => v(x, y, -2.319))],
    -1,
    C.black,
    M.Metal,
  );
  well(
    b,
    closed(mouth).map(([x, y]) => v(x, y, -2.338)),
    closed(mouth).map(([x, y]) => v(x, y, -2.3225)),
    C.black,
    M.Metal,
  );
  sheet(b, 1, mouth, on(-2.3225), C.rubber, M.Rubber, [], 0.1);
  for (const s of sides)
    b.rod(v(m.x + s * 0.13, m.y, -2.336), v(m.x + s * 0.13, m.y, -2.345), 0.0085, C.steel, M.Metal, Z.Front);
  b.block(m.x + 0.02, m.y - 0.032, -2.34, 0.07, 0.014, 0.003, C.lens, M.Metal, Z.Front, 0.002);
  // The grey rope runs across to a red hook on the right.
  continuousTube(
    b,
    [v(0.05, m.y, -2.322), v(0.075, m.y - 0.004, -2.352), v(0.16, 0.13, -2.362), v(0.31, 0.092, -2.33)],
    0.0065,
    C.steel,
    Z.Front,
    M.Rubber,
    { min: 0.02, perRadius: 0, share: 0.45 },
  );
  b.rod(v(0.15, 0.134, -2.362), v(0.25, 0.107, -2.345), 0.0105, C.rubber, M.Rubber, Z.Front);
  continuousTube(
    b,
    [
      v(0.312, 0.094, -2.33),
      v(0.335, 0.05, -2.325),
      v(0.395, 0.042, -2.31),
      v(0.432, 0.082, -2.295),
      v(0.405, 0.12, -2.29),
    ],
    0.0145,
    C.hook,
    Z.Front,
    M.Paint,
    { min: 0.03, perRadius: 0, share: 0.45 },
  );
  b.ring(0.313, 0.09, -2.33, 0.019, 0.0085, C.hook, M.Paint, 'z', Z.Front);
  b.block(0.375, 0.094, -2.29, 0.03, 0.05, 0.05, C.black, M.Metal, Z.Front, 0.006);

  sooty80Plate(b, 0, 0.291, -2.332, -1);
  for (const lamp of SOOTY80_DRIVING_LAMPS) drivingLamp(b, lamp);

  // The tall aerial on its spring, on the left of the middle hoop.
  const [ax, az] = [-0.47, -2.165];
  b.block(ax, 0.625, az, 0.075, 0.03, 0.06, C.powder, M.Rubber, Z.Front, 0.006);
  b.rod(v(ax, 0.63, az), v(ax, 0.78, az + 0.002), 0.017, C.rubber, M.Rubber, Z.Front);
  for (let i = 0; i < 9; i++)
    b.ring(ax, 0.656 + 0.0125 * i, az + 0.001, 0.0205, 0.0036, C.powder, M.Rubber, 'y', Z.Front);
  b.rod(v(ax, 0.775, az + 0.002), v(ax, 0.8, az + 0.003), 0.021, C.black, M.Metal, Z.Front);
  b.rod(v(ax, 0.8, az + 0.003), v(ax, 1.2, az + 0.02), 0.0155, C.black, M.Rubber, Z.Front);
  for (const y of [0.83, 0.852])
    b.rod(v(ax, y, az + 0.004), v(ax, y + 0.007, az + 0.004), 0.0162, C.hook, M.Paint, Z.Front);
  b.rod(v(ax, 1.2, az + 0.02), v(ax, 1.215, az + 0.021), 0.018, C.black, M.Metal, Z.Front);
  b.rod(v(ax, 1.21, az + 0.021), v(ax, 1.78, az + 0.06), 0.0055, C.black, M.Rubber, Z.Front);
}

// --- Sides ----------------------------------------------------------------------------------------

/** Tube sliders with a stepped plate, on outriggers from the chassis. */
function sliders(b: VehicleBuilder): void {
  for (const s of sides) {
    const y = -0.012;
    continuousTube(
      b,
      [
        v(s * 0.985, 0.075, -0.742),
        v(s * 0.992, y, -0.68),
        v(s * 0.992, y, 0.7),
        v(s * 0.9, y, 0.79),
        v(s * 0.8, y, 0.79),
      ],
      0.0265,
      C.powder,
      Z.Sides,
      M.Rubber,
      { min: 0.07, perRadius: 0, share: 0.45 },
    );
    b.rod(v(s * 0.985, 0.0755, -0.7425), v(s * 0.985, 0.077, -0.7435), 0.021, C.rubber, M.Rubber, Z.Sides);
    b.rod(v(s * 0.87, y - 0.004, -0.72), v(s * 0.87, y - 0.004, 0.78), 0.022, C.powder, M.Rubber, Z.Sides);
    // The plate between the tubes, with a row of long slots and raised teeth.
    const plate = dense(rect(-0.7, 0.868, 0.72, 0.985, 0.01), 0.24),
      slots = Array.from({ length: 6 }, (_, i) =>
        rounded([
          [-0.645 + i * 0.23, 0.905, 0.018],
          [-0.485 + i * 0.23, 0.905, 0.018],
          [-0.485 + i * 0.23, 0.947, 0.018],
          [-0.645 + i * 0.23, 0.947, 0.018],
        ]),
      );
    for (const [dy, way] of [
      [0.022, 1],
      [0.016, -1],
    ]) {
      b.tag = Z.Sides;
      sheet(b, -s * way, plate, (z, x) => v(s * x, y + dy, z), C.powder, M.Rubber, slots, 0.24);
    }
    for (let i = 0; i < 24; i++)
      for (const x of [0.888, 0.963])
        b.block(s * x, y + 0.024, -0.66 + i * 0.058, 0.016, 0.006, 0.016, C.powder, M.Rubber, Z.Sides);
    for (const z of [-0.52, -0.08, 0.34, 0.62])
      b.rod(v(s * 0.44, 0.0, z), v(s * 0.98, y - 0.004, z), 0.021, C.chassis, M.Metal, Z.Trim);
  }
}

/** The four-inch snorkel: out of the right guard through a bolted plate, then up the pillar. */
function snorkel(b: VehicleBuilder): void {
  const at = (z: number, y: number, out: number) => S.skin(1, out)(z, y);
  // The plate follows the guard.
  const plate = dense(
    rounded([
      [-1.375, 0.63, 0.03],
      [-1.31, 0.588, 0.03],
      [-0.86, 0.606, 0.03],
      [-0.755, 0.625, 0.02],
      [-0.745, 0.7, 0.02],
      [-1.3, 0.688, 0.03],
    ]),
    0.07,
  );
  b.tag = Z.Front;
  sheet(b, 1, plate, (z, y) => at(z, y, 0.009), C.powder, M.Rubber, [], 0.09);
  const edge = closed(plate);
  quilt(
    b,
    [edge.map(([z, y]) => at(z, y, 0.009)), edge.map(([z, y]) => at(z, y, -0.002))],
    -1,
    C.powder,
    M.Rubber,
  );
  for (const [z, y] of [
    [-1.3, 0.606],
    [-1.15, 0.611],
    [-1.0, 0.617],
    [-0.85, 0.625],
  ])
    b.rod(at(z, y, 0.008), at(z, y, 0.014), 0.0085, C.steel, M.Metal, Z.Front);
  const r = 0.0535;
  const path = pipe(
    b,
    [
      v(0.745, 0.652, -1.286),
      v(0.888, 0.668, -1.285),
      v(0.89, 0.712, -0.708),
      v(0.79, 1.0, -0.425),
      v(0.742, 1.21, -0.215),
      v(0.735, 1.375, -0.125),
    ],
    r,
    0.1,
    Z.Sides,
    20,
  );
  // The open end, cut off level, with a dark mouth and a rolled rim.
  const top = path[path.length - 1],
    way = top
      .clone()
      .sub(path[path.length - 2])
      .normalize();
  b.push().translate(top.x, top.y, top.z).rotate(Math.atan2(way.z, way.y), 0, 0);
  b.ring(0, 0, 0, r - 0.002, 0.004, C.powder, M.Rubber, 'y', Z.Sides);
  b.pop();
  b.rod(
    top.clone().addScaledVector(way, -0.012),
    top.clone().addScaledVector(way, -0.004),
    r - 0.002,
    C.rubber,
    M.Rubber,
    Z.Sides,
  );
  // Clamps to the pillar.
  for (const [p, y] of [
    [v(0.8, 0.965, -0.459), 0.965],
    [v(0.741, 1.225, -0.206), 1.225],
  ] as const) {
    const root = S.skin(1, -0.005)(p.z + 0.03, y);
    b.rod(p, root, 0.013, C.black, M.Metal, Z.Sides);
  }
}

/** Big black towing mirrors, each on two arms from the front corner of the window. */
function mirrors(b: VehicleBuilder): void {
  for (const s of sides) {
    // The moulded foot over the window's front corner.
    const foot = S.skin(s, 0.0)(-0.535, 0.83);
    b.push()
      .translate(foot.x + s * 0.012, foot.y, foot.z)
      .rotate(0, 0, s * 0.28);
    b.block(0, 0, 0, 0.05, 0.13, 0.12, C.black, M.Rubber, Z.Sides, 0.018);
    b.pop();
    for (const y of [0.812, 0.868]) {
      b.block(s * 0.905, y, -0.532, 0.21, 0.03, 0.05, C.black, M.Rubber, Z.Sides, 0.01);
      b.rod(v(s * 0.845, y - 0.02, -0.532), v(s * 0.845, y + 0.02, -0.532), 0.02, C.black, M.Rubber, Z.Sides);
    }
    // The head: a deep shell with rounded edges, its face towards the driver.
    b.push()
      .translate(s * 1.06, 0.88, -0.545)
      .rotate(0, -s * 0.12, 0);
    const [w, h] = [0.098, 0.142];
    const rim: Line = dense(
      rounded([
        [-w, -h, 0.045],
        [w, -h, 0.035],
        [w, h, 0.045],
        [-w, h, 0.045],
      ]),
      0.09,
    );
    const outline = (k: number): Line => rim.map(([x, y]) => [x * k, y * k]);
    const shell: [number, number][] = [
      [0.955, 0.062],
      [1, 0.05],
      [1.0, -0.005],
      [0.97, -0.035],
      [0.88, -0.062],
      [0.7, -0.08],
      [0.4, -0.09],
      [0.01, -0.093],
    ];
    b.tag = Z.Sides;
    quilt(
      b,
      shell.map(([k, z]) => closed(outline(k)).map(([x, y]) => v(x, y, z))),
      -1,
      C.powder,
      M.Rubber,
    );
    const back = outline(0.955);
    sheet(b, -1, back, (x, y) => v(x, y, 0.062), C.black, M.Rubber, [], 0.12);
    // A tall flat glass over a small wide-angle one.
    for (const [y, tall] of [
      [0.028, 0.17],
      [-0.095, 0.05],
    ])
      b.block(0, y, 0.0635, 0.162, tall, 0.004, mirrorGlass, M.Mirror, Z.Trim, 0.012);
    b.pop();
  }
}

// --- Roof -----------------------------------------------------------------------------------------

/** Top of the rack's deck, its ends, and its half-width. */
const DECK = 1.436,
  [RACK_FRONT, RACK_BACK] = [-0.2, 1.93],
  WIDE = 0.705;
/** Middle of the light bar across the front of the rack. */
export const SOOTY80_LIGHT_BAR = { y: 1.4, z: -0.268, wide: 1.26 };

function rack(b: VehicleBuilder): void {
  const mid = (RACK_FRONT + RACK_BACK) / 2,
    long = RACK_BACK - RACK_FRONT;
  const bar = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.005,
    color = C.powder,
  ) => b.block(x, y, z, w, h, d, color, M.Metal, Z.Roof, r);
  for (const s of sides) {
    // A deep channel each side with a slot along its face.
    bar(s * WIDE, DECK - 0.014, mid, 0.036, 0.052, long, 0.007);
    bar(s * (WIDE + 0.0175), DECK - 0.012, mid, 0.003, 0.013, long - 0.05, 0, C.rubber);
    // Legs from the gutter, each with a foot and two bolts.
    for (const z of [0.12, 0.62, 1.2, 1.76]) {
      const gutter = S.skin(s, 0.008)(z, S.roofEdge(z) - 0.006);
      const [low, high] = [v(gutter.x, gutter.y, z), v(s * (WIDE - 0.004), DECK - 0.03, z)];
      b.push()
        .translate((low.x + high.x) / 2, (low.y + high.y) / 2, z)
        .rotate(0, 0, -Math.atan2(high.x - low.x, high.y - low.y));
      b.block(0, 0, 0, 0.012, low.distanceTo(high), 0.085, C.powder, M.Metal, Z.Roof, 0.003);
      b.block(s * 0.007, -0.03, 0, 0.012, 0.045, 0.1, C.black, M.Metal, Z.Roof, 0.004);
      for (const dz of [-0.026, 0.026])
        b.rod(v(s * 0.012, 0.012, dz), v(s * 0.016, 0.012, dz), 0.0065, C.steel, M.Metal, Z.Roof);
      b.pop();
    }
    // A backbone rail under the deck, clear of the roof.
    bar(s * 0.43, DECK - 0.036, mid, 0.036, 0.022, long - 0.1, 0.004);
  }
  for (const z of [RACK_FRONT, RACK_BACK]) bar(0, DECK - 0.014, z, WIDE * 2 + 0.036, 0.052, 0.034, 0.007);
  // Planks across the truck, each with a slot down its middle.
  for (let i = 0; i < 15; i++) {
    const z = mix(RACK_FRONT + 0.09, RACK_BACK - 0.09, i / 14);
    bar(0, DECK - 0.012, z, WIDE * 2 - 0.03, 0.022, 0.078, 0.004);
    b.block(0, DECK - 0.0005, z, WIDE * 2 - 0.05, 0.002, 0.012, C.rubber, M.Rubber, Z.Roof);
    for (const s of sides)
      b.block(s * (WIDE - 0.026), DECK - 0.03, z, 0.03, 0.016, 0.06, C.black, M.Metal, Z.Roof);
  }

  // The 50-inch light bar: finned behind, two rows of lamps in front.
  const { y, z, wide } = SOOTY80_LIGHT_BAR;
  b.block(0, y, z + 0.012, wide, 0.078, 0.052, C.black, M.Metal, Z.Roof, 0.01);
  for (const dy of [-0.026, -0.009, 0.009, 0.026])
    b.block(0, y + dy, z + 0.044, wide - 0.05, 0.006, 0.022, C.powder, M.Metal, Z.Roof);
  b.block(0, y, z - 0.014, wide - 0.028, 0.064, 0.004, C.steel, M.Metal, Z.Roof);
  for (let i = 0; i < 30; i++)
    for (const dy of [-0.0155, 0.0155])
      b.block(
        mix(-0.5, 0.5, i / 29) * (wide - 0.075),
        y + dy,
        z - 0.017,
        0.034,
        0.026,
        0.004,
        C.lens,
        M.DrivingLamp,
        Z.Roof,
      );
  for (const s of sides) {
    b.block(s * (wide / 2 + 0.004), y, z + 0.012, 0.014, 0.086, 0.062, C.powder, M.Metal, Z.Roof, 0.005);
    b.block(s * 0.6, y + 0.004, z + 0.05, 0.03, 0.05, 0.06, C.powder, M.Metal, Z.Roof, 0.004);
  }

  // The awning in its hard case along the left.
  const case_: Line = dense(
    rounded([
      [-0.07, -0.06, 0.022],
      [0.064, -0.06, 0.018],
      [0.064, 0.056, 0.02],
      [0.01, 0.07, 0.03],
      [-0.07, 0.044, 0.035],
    ]),
    0.06,
  );
  const [cx, cy] = [-0.83, 1.47];
  b.tag = Z.Roof;
  const slice = (z: number, k = 1) => closed(case_).map(([x, y0]) => v(cx + x * k, cy + y0 * k, z));
  quilt(
    b,
    [-0.12, 0.4, 1.0, 1.6, 1.96].map((z0) => slice(z0)),
    1,
    C.canvas,
    M.Rubber,
  );
  for (const [z0, way] of [
    [-0.12, -1],
    [1.96, 1],
  ]) {
    quilt(b, [slice(z0 - way * 0.03, 1.05), slice(z0 + way * 0.008, 1.05)], way, C.black, M.Rubber);
    press(
      b,
      [slice(z0 + way * 0.008, 1.05), slice(z0, 0).map((p) => p.setZ(z0 + way * 0.008))],
      v(0, 0, way),
      C.black,
      M.Rubber,
    );
  }
  b.chain(
    [v(cx - 0.0705, cy - 0.022, -0.09), v(cx - 0.0705, cy - 0.022, 1.93)],
    0.003,
    C.rubber,
    M.Rubber,
    Z.Roof,
  );
  for (const z0 of [0.15, 0.92, 1.7]) {
    b.block(-0.765, DECK - 0.03, z0, 0.13, 0.01, 0.07, C.powder, M.Metal, Z.Roof, 0.002);
    b.block(-0.744, cy - 0.01, z0, 0.012, 0.1, 0.07, C.powder, M.Metal, Z.Roof, 0.002);
    b.block(cx - 0.068, cy - 0.004, z0, 0.012, 0.1, 0.03, C.black, M.Rubber, Z.Roof, 0.003);
  }

  // Small camp lights along the edges, and one looking back.
  for (const [s, z0] of [
    [1, 0.4],
    [1, 1.5],
  ]) {
    b.block(s * (WIDE + 0.03), DECK - 0.03, z0, 0.03, 0.03, 0.16, C.black, M.Metal, Z.Roof, 0.005);
    b.block(s * (WIDE + 0.046), DECK - 0.03, z0, 0.004, 0.02, 0.146, C.lens, M.Lamp, Z.Roof, 0.002);
  }
  b.block(0.68, DECK - 0.03, 1.72, 0.09, 0.05, 0.05, C.amber, M.Amber, Z.Roof, 0.01);
  b.block(0, DECK - 0.018, RACK_BACK + 0.028, 0.36, 0.036, 0.03, C.black, M.Metal, Z.Roof, 0.006);
  b.block(0, DECK - 0.018, RACK_BACK + 0.0445, 0.34, 0.024, 0.004, C.lens, M.Lamp, Z.Roof, 0.002);
}

/** Two stacked pairs of orange recovery boards, side by side at the back of the rack. */
export function buildSooty80Boards(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: index ? 0.32 : -0.24,
    y: DECK,
    z: 1.1,
    zone: Z.Roof,
    supports: [0.75, 1.45],
  });
}

// --- Rear -----------------------------------------------------------------------------------------

function rearBar(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  folded(b, REAR_BAR, 1, Z.Rear);
  for (const s of sides) {
    // Lamps let into the wings.
    const face = wing(REAR_BAR, 1, 2, s);
    const lens = (x0: number, x1: number, color: THREE.Color, slot: typeof b.slot, out: number) => {
      b.tag = Z.Rear;
      const shape = dense(rect(x0, 0.184, x1, 0.226, 0.008), 0.06);
      sheet(b, -s, shape, (x, y) => face(x, y, out), color, slot, [], 0.08);
    };
    lens(0.62, 0.83, C.black, M.Rubber, 0.003);
    lens(0.63, 0.735, C.red, M.Red, 0.006);
    lens(0.742, 0.778, C.lens, M.Lamp, 0.006);
    lens(0.785, 0.82, C.amber, M.Amber, 0.006);
    // Recovery points with shackles, and a row of slots between them.
    b.block(s * 0.44, 0.12, 2.51, 0.03, 0.09, 0.07, C.black, M.Metal, Z.Rear, 0.008);
    continuousTube(
      b,
      [
        v(s * 0.418, 0.115, 2.525),
        v(s * 0.412, 0.05, 2.53),
        v(s * 0.468, 0.05, 2.53),
        v(s * 0.462, 0.115, 2.525),
      ],
      0.0095,
      C.hook,
      Z.Rear,
      M.Paint,
      { min: 0.03, perRadius: 0, share: 0.49 },
    );
    b.rod(v(s * 0.405, 0.116, 2.525), v(s * 0.475, 0.116, 2.525), 0.0095, C.steel, M.Metal, Z.Rear);
    for (let j = 0; j < 4; j++)
      b.block(s * (0.15 + j * 0.055), 0.185, 2.4915, 0.024, 0.075, 0.004, C.rubber, M.Rubber, Z.Rear, 0.001);
    b.block(s * 0.4, 0.13, 2.2, 0.06, 0.14, 0.36, C.chassis, M.Metal, Z.Trim, 0.006);
  }
  // Raised tread on top of the bar.
  for (let i = 0; i < 4; i++)
    b.block(0, 0.277, 2.38 + i * 0.024, 1.1, 0.004, 0.01, C.powder, M.Rubber, Z.Rear);

  // The swing arm: a hinge post on the right, a deep beam and an A-frame up to the wheel.
  const hub = v(0.37, 0.753, 2.639);
  b.rod(v(0.841, 0.24, 2.4), v(0.841, 0.385, 2.4), 0.042, C.powder, M.Rubber, Z.Rear);
  b.rod(v(0.841, 0.384, 2.4), v(0.841, 0.398, 2.4), 0.03, C.steel, M.Metal, Z.Rear);
  b.block(0.36, 0.325, 2.445, 0.98, 0.07, 0.06, C.powder, M.Rubber, Z.Rear, 0.008);
  for (const [x, x1] of [
    [0.72, hub.x + 0.085],
    [0.02, hub.x - 0.085],
  ])
    b.rod(v(x, 0.34, 2.45), v(x1, hub.y + 0.02, 2.47), 0.024, C.powder, M.Rubber, Z.Rear);
  b.block(hub.x, 0.545, 2.46, 0.4, 0.045, 0.03, C.powder, M.Rubber, Z.Rear, 0.006);
  b.block(hub.x, hub.y, 2.474, 0.23, 0.2, 0.03, C.black, M.Metal, Z.Rear, 0.01);
  b.rod(v(hub.x, hub.y, 2.48), v(hub.x, hub.y, hub.z - 0.03), 0.07, C.black, M.Metal, Z.Rear);
  // Its latch on the left.
  b.block(-0.15, 0.31, 2.46, 0.09, 0.05, 0.07, C.steel, M.Metal, Z.Rear, 0.006);
  b.rod(v(-0.16, 0.325, 2.497), v(-0.3, 0.345, 2.49), 0.0105, C.black, M.Rubber, Z.Rear);
  b.tag = Z.Rear;
  mountSpare(b, wheel, hub, 'back', C.rubber);
  // The plate stands on a bracket from the middle of the wheel.
  b.block(hub.x, hub.y - 0.07, hub.z + 0.18, 0.08, 0.17, 0.012, C.black, M.Metal, Z.Rear, 0.004);
  b.block(hub.x, hub.y - 0.126, hub.z + 0.189, 0.39, 0.15, 0.008, C.powder, M.Metal, Z.Rear, 0.003);
  sooty80Plate(b, hub.x, hub.y - 0.126, hub.z + 0.198, 1);
  b.block(hub.x, hub.y - 0.045, hub.z + 0.212, 0.15, 0.016, 0.034, C.black, M.Rubber, Z.Rear, 0.004);

  // The tow hitch: a square tube under the bar, a rising tongue and the ball.
  const ball = hitchPoint(tuning),
    plate = ball.y - 0.062;
  b.block(0, 0.045, 2.36, 0.082, 0.082, 0.3, C.chassis, M.Metal, Z.Rear, 0.006);
  const tongue = [
    [0.045, 2.42],
    [0.045, 2.54],
    [plate, 2.6],
    [plate, ball.z + 0.035],
  ];
  for (let i = 1; i < tongue.length; i++) {
    const [y0, z0] = tongue[i - 1],
      [y1, z1] = tongue[i];
    b.push()
      .translate(0, (y0 + y1) / 2, (z0 + z1) / 2)
      .rotate(-Math.atan2(y1 - y0, z1 - z0), 0, 0);
    b.block(0, 0, 0, 0.06, 0.03, Math.hypot(y1 - y0, z1 - z0) + 0.016, C.powder, M.Metal, Z.Rear, 0.005);
    b.pop();
  }
  b.rod(v(ball.x, plate - 0.03, ball.z), v(ball.x, ball.y - 0.015, ball.z), 0.014, C.steel, M.Metal, Z.Rear);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(ball.x, ball.y, ball.z);
  b.geometry(new THREE.SphereGeometry(0.025, 16, 10), C.chrome);
  b.pop();
}

// --- Chassis --------------------------------------------------------------------------------------

function underside(b: VehicleBuilder, tuning: VehicleTuning): void {
  const cast = C.steel.clone().multiplyScalar(0.5),
    dark = C.steel.clone().multiplyScalar(0.7);
  for (const s of sides) {
    // The chassis rail kicks up over each axle.
    const rail: [number, number, number][] = [
      [0.31, 0.13, -2.2],
      [0.31, 0.3, -1.84],
      [0.31, 0.32, -1.04],
      [0.36, 0.0, -0.72],
      [0.43, 0.0, -0.5],
      [0.43, 0.0, 0.68],
      [0.43, 0.32, 0.98],
      [0.43, 0.32, 1.9],
      [0.43, 0.11, 2.12],
      [0.43, 0.11, 2.38],
    ];
    for (let i = 1; i < rail.length; i++) {
      const a = v(s * rail[i - 1][0], rail[i - 1][1], rail[i - 1][2]),
        c = v(s * rail[i][0], rail[i][1], rail[i][2]),
        m = a.clone().add(c).multiplyScalar(0.5),
        d = c.clone().sub(a);
      b.push()
        .translate(m.x, m.y, m.z)
        .rotate(-Math.atan2(d.y, Math.hypot(d.x, d.z)), Math.atan2(d.x, d.z), 0);
      b.block(0, 0, 0, 0.075, 0.14, d.length() + 0.05, C.chassis, M.Metal, Z.Trim, 0.008);
      b.pop();
    }
    for (const z of [-0.6, 0.1, 0.72])
      b.block(s * 0.62, 0.045, z, 0.42, 0.05, 0.06, C.chassis, M.Metal, Z.Trim, 0.006);
    // Walls ahead of, beside and behind each tyre.
    b.block(s * 0.57, 0.34, -1.93, 0.42, 0.25, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.58, 0.3, -0.84, 0.46, 0.54, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.365, 0.36, -1.39, 0.012, 0.4, 1.09, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.65, 0.26, 0.86, 0.36, 0.48, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.66, 0.33, 1.92, 0.36, 0.34, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.478, 0.4, 1.4, 0.012, 0.24, 1.06, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.68, 0.507, 1.4, 0.4, 0.012, 1.08, C.trim, M.Fabric, Z.Trim, 0.004);
  }
  for (const [z, y] of [
    [-2.05, 0.17],
    [-1.0, 0.2],
    [-0.5, -0.02],
    [0.52, 0.0],
    [1.02, 0.34],
    [1.85, 0.34],
    [2.25, 0.11],
  ])
    b.block(0, y, z, z < -0.9 ? 0.62 : 0.84, 0.07, 0.08, C.chassis, M.Metal, Z.Trim, 0.008);
  // Engine and sump, bell housing, gearbox and transfer case.
  b.block(0, 0.2, -1.42, 0.3, 0.24, 0.76, cast, M.Metal, Z.Trim, 0.04);
  b.block(0, 0.08, -1.2, 0.26, 0.1, 0.34, C.rubber, M.Metal, Z.Trim, 0.03);
  b.rod(v(0, 0.14, -1.03), v(0, 0.12, -0.84), 0.17, cast);
  b.block(0, 0.04, -0.6, 0.27, 0.2, 0.52, cast, M.Metal, Z.Trim, 0.05);
  b.block(0.05, -0.012, -0.12, 0.35, 0.18, 0.4, cast, M.Metal, Z.Trim, 0.04);
  const axle = tuning.wheels[0].z;
  b.rod(v(0.08, -0.06, -0.3), v(0.08, -0.196, axle), 0.028, C.steel);
  b.rod(v(0.08, -0.05, 0.05), v(0.08, -0.196, -axle), 0.031, C.steel);
  // The main tank, the sub-tank behind the axle, and the exhaust down the right.
  b.block(0, 0.02, 0.5, 0.5, 0.17, 0.5, C.rubber, M.Metal, Z.Trim, 0.03);
  b.block(-0.62, 0.05, 0.28, 0.3, 0.15, 0.74, C.black, M.Metal, Z.Trim, 0.03);
  b.block(0, 0.2, 2.06, 0.74, 0.2, 0.3, C.rubber, M.Metal, Z.Trim, 0.03);
  continuousTube(
    b,
    [
      v(0.24, 0.1, -1.05),
      v(0.27, -0.06, -0.72),
      v(0.3, -0.07, 0.74),
      v(0.23, 0.09, 1.15),
      v(0.23, 0.09, 1.65),
      v(0.34, -0.02, 1.95),
      v(0.72, -0.02, 2.12),
      v(0.78, -0.03, 2.44),
    ],
    0.034,
    C.steel,
    Z.Trim,
    M.Metal,
  );
  b.rod(v(0.3, -0.066, 0.12), v(0.3, -0.069, 0.56), 0.075, dark);
  for (const [a, c] of [
    [v(0.23, 0.12, 1.45), v(0.23, 0.42, 1.45)],
    [v(0.5, -0.01, 2.04), v(0.46, 0.12, 2.06)],
  ])
    b.rod(a, c, 0.009, C.black, M.Rubber, Z.Trim);
  // Seats for the coils, and the damper mounts beside them.
  for (const w of tuning.wheels) {
    const side = Math.sign(w.x),
      sx = w.x - side * 0.42,
      rail = side * (w.front ? 0.31 : 0.43),
      dz = w.front ? 0.16 : -0.16,
      dx = sx + (w.front ? 0.02 : -0.1) * side;
    b.block(sx, 0.26, w.z, 0.165, 0.025, 0.2, C.black, M.Metal, Z.Trim, 0.006);
    for (const z of [w.z - 0.075, w.z + 0.075]) b.rod(v(rail, 0.34, z), v(sx, 0.25, z), 0.017, C.chassis);
    b.rod(v(rail, 0.34, w.z + dz), v(dx, 0.32, w.z + dz), 0.017, C.chassis);
    b.block(dx, 0.32, w.z + dz, 0.07, 0.04, 0.07, C.black, M.Metal, Z.Trim, 0.005);
  }
}

export function addSooty80Gear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  frontBar(b, tuning);
  sliders(b);
  snorkel(b);
  mirrors(b);
  rack(b);
  rearBar(b, tuning, wheel);
  underside(b, tuning);
}
