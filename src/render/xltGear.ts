import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry, continuousTube } from './bodyRefinement';
import { spin } from './broncoGear';
import { closed, dense, quilt, rounded, sheet, well, type Line, type Surface } from './measuredPanels';
import { mirrorGlass } from './mirrors';
import { mountSpare } from './spares';
import { buildStowedPair } from './stowedBoards';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { xltColors as C, xltPlate } from './xltPaint';
import * as S from './xltShape';

// Everything bolted to the Ranger: the rear step bumper and tow bar, tray and soft cover, sports bar, roof
// bars, side steps, mirrors and chassis, and the wheels.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

// --- Rear bumper ----------------------------------------------------------------------------------

/** The bumper's face from above, from the middle round to the wheel, by half-width. */
const FACE: [x: number, z: number][] = [
  [0, 2.835],
  [0.2, 2.835],
  [0.3, 2.834],
  [0.34, 2.833],
  [0.38, 2.832],
  [0.42, 2.831],
  [0.55, 2.826],
  [0.68, 2.813],
  [0.77, 2.79],
  [0.83, 2.752],
  [0.868, 2.69],
  [0.88, 2.65],
  [0.886, 2.62],
];
/** Its top: a low step in the middle, and a wing each side. */
const top = (x: number) => mix(0.038, 0.253, ease(x, 0.29, 0.4));
const foot = (x: number) => mix(-0.025, 0.02, ease(x, 0.3, 0.42)) + 0.07 * ease(x, 0.6, 0.9);

function rear(b: VehicleBuilder, tuning: VehicleTuning): void {
  for (const s of sides) {
    const at = (i: number, y: number, out: number): V => {
      const a = FACE[Math.max(0, i - 1)],
        c = FACE[Math.min(FACE.length - 1, i + 1)],
        l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const nx = i ? -(c[1] - a[1]) / l : 0,
        nz = i ? (c[0] - a[0]) / l : 1;
      return v(s * (FACE[i][0] + nx * out), y, FACE[i][1] + nz * out);
    };
    const row = (f: (x: number) => number, out: number) => FACE.map(([x], i) => at(i, f(x), out));
    /** A row on the way back to the tailgate, level with the top. */
    const inside = (z: number, f: (x: number) => number) =>
      FACE.map(([x, face]) => v(s * Math.min(x, 0.868), f(x), Math.min(z, face - 0.02)));
    b.tag = Z.Rear;
    quilt(
      b,
      [
        inside(2.675, (x) => top(x) + 0.012 * (1 - ease(x, 0.29, 0.4))),
        inside(2.76, (x) => top(x) + 0.004),
        row(top, -0.022),
        row((x) => top(x) - 0.006, -0.006),
        row((x) => top(x) - 0.02, 0),
        row((x) => mix(top(x) - 0.02, foot(x), 0.5), 0.001),
        row((x) => foot(x) + 0.012, -0.004),
        row(foot, -0.016),
        row((x) => foot(x) + 0.01, -0.09),
      ],
      -s,
      C.plastic,
      M.Rubber,
      true,
    );
    // Ribs along the step and the wings.
    for (const z of [2.72, 2.74, 2.76, 2.78, 2.8])
      for (const [from, to] of [
        [0, 0.27],
        [0.42, z > 2.77 ? 0.7 : 0.78],
      ])
        b.block(
          (s * (from + to)) / 2,
          top(to) + 0.006,
          z,
          to - from,
          0.006,
          0.009,
          C.tread,
          M.Rubber,
          Z.Rear,
        );
    // The chrome facing on each wing, with its two parking sensors.
    const chrome: Surface = (x, y) => {
      const i = Math.max(
          1,
          FACE.findIndex((p) => p[0] >= x),
        ),
        t = (x - FACE[i - 1][0]) / (FACE[i][0] - FACE[i - 1][0]);
      return at(i - 1, y, 0.004).lerp(at(i, y, 0.004), t);
    };
    const facing = dense(
      rounded([
        [0.375, 0.024, 0.01],
        [0.425, 0.026, 0.02],
        [0.5, 0.055, 0.04],
        [0.75, 0.063, 0.05],
        [0.85, 0.105, 0.04],
        [0.876, 0.215, 0.01],
        [0.432, 0.208, 0.02],
      ]),
      0.04,
    );
    b.tag = Z.Rear;
    // Seen from behind, x runs the other way on the left.
    sheet(b, -s, facing, chrome, C.chrome, M.Metal, [], 0.04);
    b.chain(
      closed(facing).map(([x, y]) => chrome(x, y)),
      0.003,
      C.chrome,
      M.Metal,
      Z.Rear,
    );
    for (const [x, y] of [
      [0.45, 0.171],
      [0.732, 0.167],
    ]) {
      const p = chrome(x, y);
      b.rod(p, p.clone().add(v(0, 0, 0.005)), 0.0165, C.steel, M.Metal, Z.Rear);
      b.rod(p, p.clone().add(v(0, 0, 0.0062)), 0.0125, C.lampBody, M.Rubber, Z.Rear);
    }
    // The hollow in the inner end of each wing.
    b.push()
      .translate(s * 0.335, 0.162, 2.785)
      .rotate(0, 0, -s * 1.02);
    b.block(0, 0, 0, 0.1, 0.012, 0.07, C.rubber, M.Rubber, Z.Rear, 0.005);
    b.pop();
    // Mud flaps.
    b.block(s * 0.8, -0.05, 2.12, 0.24, 0.3, 0.012, C.rubber, M.Rubber, Z.Trim, 0.003);
    b.block(s * 0.8, -0.05, -1.1, 0.22, 0.2, 0.012, C.rubber, M.Rubber, Z.Trim, 0.003);
  }
  b.block(0, 0.13, 2.66, 0.62, 0.21, 0.02, C.black, M.Rubber, Z.Rear, 0.006);
  xltPlate(b, 0.012, 0.12, 2.682, 1);

  // Tow bar: a deep cross member, the square hitch, and the drop tongue with its ball.
  const t = tuning.hitch!;
  b.block(0, -0.08, 2.6, 1.24, 0.1, 0.09, C.chassis, M.Metal, Z.Rear, 0.006);
  for (const s of sides) b.block(s * 0.44, -0.01, 2.5, 0.014, 0.14, 0.2, C.chassis, M.Metal, Z.Trim);
  b.block(0, -0.06, 2.7, 0.085, 0.085, 0.24, C.chassis, M.Metal, Z.Rear, 0.006);
  b.block(0, -0.06, 2.815, 0.098, 0.098, 0.03, C.steel.clone().multiplyScalar(0.6), M.Metal, Z.Rear, 0.004);
  b.rod(v(-0.075, -0.06, 2.78), v(0.075, -0.06, 2.78), 0.009, C.steel, M.Metal, Z.Rear);
  b.block(-0.2, -0.075, 2.67, 0.09, 0.05, 0.06, C.rubber, M.Rubber, Z.Rear, 0.008);
  const y = t.y - 0.062;
  b.block(0, -0.06, 2.86, 0.05, 0.062, 0.1, C.chassis, M.Metal, Z.Rear, 0.004);
  b.block(0, y, 2.935, 0.075, 0.024, 0.1, C.chassis, M.Metal, Z.Rear, 0.005);
  b.block(
    0,
    (y - 0.06) / 2 - 0.002,
    2.895,
    0.055,
    Math.abs(y + 0.06) + 0.05,
    0.03,
    C.chassis,
    M.Metal,
    Z.Rear,
  );
  b.rod(v(0, y + 0.01, t.z), v(0, t.y - 0.01, t.z), 0.0145, C.steel, M.Metal, Z.Rear);
  b.rod(v(0, y + 0.012, t.z), v(0, y + 0.022, t.z), 0.026, C.steel, M.Metal, Z.Rear);
  b.rod(v(0, y - 0.045, t.z), v(0, y - 0.01, t.z), 0.017, C.steel, M.Metal, Z.Rear);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(t.x, t.y, t.z);
  b.geometry(new THREE.SphereGeometry(0.025, 18, 12), C.chrome);
  b.pop();
}

// --- Tray -----------------------------------------------------------------------------------------

// Ford's figures for the tray: 1,549 mm long at the floor, 1,560 wide, 511 deep, with the rail 1,346 above the
// ground. Ford has 1,139 between the wheel boxes; here they are wider, to clear the game's longer wheel travel.
const FLOOR = 0.316;
/** The lined tray under its cover, and the soft cover itself. */
function tray(b: VehicleBuilder): void {
  const [z0, z1] = [S.CAB + 0.02, 2.66],
    middle = (z0 + z1) / 2,
    long = z1 - z0;
  // The floor narrows between the back wheels, which come up beside it.
  for (const [from, to, wide] of [
    [z0, 1.12, 1.56],
    [1.12, 2.1, 0.86],
    [2.1, z1, 1.56],
  ])
    b.block(0, FLOOR - 0.02, (from + to) / 2, wide, 0.03, to - from, C.black, M.Rubber, Z.Trim);
  b.block(0, FLOOR + 0.239, z0 - 0.005, 1.6, 0.49, 0.02, C.paint, M.Paint, Z.Rear, 0.006);
  for (const s of sides) {
    b.block(s * 0.784, FLOOR + 0.281, middle - 0.03, 0.008, 0.4, long - 0.06, C.black, M.Rubber, Z.Trim);
    // The boxes over the wheels.
    b.block(s * 0.605, 0.47, S.AXLE, 0.35, 0.11, 1.02, C.black, M.Rubber, Z.Trim, 0.02);
    b.block(s * 0.434, 0.39, S.AXLE, 0.008, 0.19, 1.02, C.black, M.Rubber, Z.Trim);
  }
  // The inside of the gate, which leans forward like the outside.
  b.push()
    .translate(0, FLOOR + 0.234, 2.649)
    .rotate(-0.1, 0, 0);
  b.block(0, 0, 0, 1.43, 0.48, 0.016, C.black, M.Rubber, Z.Trim);
  b.pop();
  // The cover: taut in the middle, turned down over its frame along each side, and over the gate.
  const xs = [0, 0.2, 0.4, 0.6, 0.7, 0.76, 0.78, 0.789, 0.789];
  const zs = [1.095, 1.11, 1.3, 1.5, 1.7, 1.9, 2.1, 2.3, 2.5, 2.6, 2.638, 2.652, 2.657, 2.657];
  for (const s of sides) {
    const rows = zs.map((z, j) =>
      xs.map((x, i) => {
        const edge = [0, 0, 0, 0, 0.001, 0.004, 0.012, 0.024, 0.04][i],
          end = j === 0 ? 0.03 : ([0, 0.004, 0.012, 0.034][Math.max(0, j - zs.length + 4)] ?? 0);
        // It lifts a little over its cross bows, and sags between them.
        const bow = 0.004 * Math.cos(((z - 1.15) / 0.5) * 2 * Math.PI) * (1 - (x / 0.8) ** 4);
        return v(s * x, S.rail(z) + 0.024 + 0.006 * (1 - (x / 0.8) ** 2) + bow - Math.max(edge, end), z);
      }),
    );
    b.tag = Z.Rear;
    quilt(b, rows, -s, C.cover, M.Rubber, true);
    // Its underside, closed in so nothing shows from the cab or below.
    quilt(
      b,
      rows.slice(1, -2).map((row) => row.slice(0, 7).map((p) => v(p.x, p.y - 0.012, p.z))),
      s,
      C.black,
      M.Rubber,
      true,
    );
    // The rail's inner edge below it.
    const rim = zs.map((z) => S.tray(s)(Math.min(z, 2.45), S.rail(Math.min(z, 2.45)) - 0.0005));
    press(b, [rim, rim.map((p) => v(s * 0.76, p.y + 0.002, p.z))], v(0, 1, 0), C.black, M.Rubber);
  }
  // The seam across it near the back, and the rubber along the top of the gate.
  const flap = steps(12).map((t) =>
    v(mix(-0.75, 0.75, t), S.rail(2.5) + 0.0295 - 0.006 * (2 * t - 1) ** 2, 2.5),
  );
  b.chain(flap, 0.0022, C.rubber, M.Rubber, Z.Rear);
  b.block(0, S.GATE.top - 0.002, 2.655, 1.44, 0.016, 0.04, C.rubber, M.Rubber, Z.Rear, 0.005);
}

/** The chrome sports bar behind the cab, its stays back to the rails, and the brake lamp on top. */
function hoop(b: VehicleBuilder): void {
  const bend = { min: 0.12, perRadius: 0, share: 0.45 };
  const TOP = 1.25,
    Z0 = 1.168;
  continuousTube(
    b,
    [
      v(-0.785, 0.82, 1.19),
      v(-0.655, TOP - 0.03, Z0),
      v(-0.4, TOP + 0.004, Z0),
      v(0, TOP + 0.01, Z0),
      v(0.4, TOP + 0.004, Z0),
      v(0.655, TOP - 0.03, Z0),
      v(0.785, 0.82, 1.19),
    ],
    0.038,
    C.chrome,
    Z.Rear,
    M.Metal,
    bend,
  );
  for (const s of sides) {
    continuousTube(
      b,
      [v(s * 0.6, TOP - 0.028, Z0), v(s * 0.68, TOP - 0.05, 1.48), v(s * 0.785, 0.82, 1.82)],
      0.036,
      C.chrome,
      Z.Rear,
      M.Metal,
      bend,
    );
    // Black feet on the rails.
    for (const z of [1.19, 1.81])
      b.block(s * 0.79, 0.835, z, 0.1, 0.022, 0.13, C.black, M.Rubber, Z.Rear, 0.008);
  }
  b.block(0, TOP + 0.012, Z0 + 0.024, 0.33, 0.062, 0.062, C.black, M.Rubber, Z.Rear, 0.022);
  b.block(0, TOP + 0.014, Z0 + 0.0555, 0.23, 0.026, 0.006, C.red, M.Red, Z.Rear, 0.002);
}

/** Two black aerofoil bars on clamps at the edge of the roof, and the aerial. */
export const BARS = [-0.02, 0.72];
function roof(b: VehicleBuilder): void {
  const y = 1.374;
  for (const z of BARS) {
    b.tag = Z.Roof;
    const wing: Line = [
      [-0.041, 0],
      [-0.03, 0.011],
      [-0.008, 0.016],
      [0.018, 0.012],
      [0.041, 0.001],
      [0.018, -0.009],
      [-0.008, -0.013],
      [-0.03, -0.009],
      [-0.041, 0],
    ];
    const ends = [-0.69, -0.35, 0, 0.35, 0.69];
    quilt(
      b,
      ends.map((x) => wing.map(([dz, dy]) => v(x, y + dy, z + dz))),
      1,
      C.black,
      M.Metal,
    );
    for (const s of sides) {
      b.block(s * 0.693, y + 0.001, z, 0.01, 0.031, 0.086, C.rubber, M.Rubber, Z.Roof, 0.004);
      // A leaning foot, and the clamp over the top of the door.
      const root = S.roofEdge(z);
      const [x0, x1] = [s * 0.6, s * (S.sideAt(root, z) - 0.02)];
      const loop = (x: number, h: number, w: number, d: number) =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
          [-1, -1],
        ].map(([i, j]) => v(x + (i * w) / 2, h, z + (j * d) / 2));
      quilt(
        b,
        [
          loop(x0, y - 0.008, 0.075, 0.07),
          loop(mix(x0, x1, 0.5), y - 0.05, 0.08, 0.085),
          loop(x1, root + 0.012, 0.085, 0.12),
        ],
        1,
        C.black,
        M.Rubber,
      );
      b.block(x1 + s * 0.01, root + 0.008, z, 0.075, 0.022, 0.13, C.rubber, M.Rubber, Z.Roof, 0.006);
      b.block(
        s * (S.sideAt(root - 0.02, z) + 0.004),
        root - 0.015,
        z,
        0.008,
        0.045,
        0.07,
        C.black,
        M.Metal,
        Z.Roof,
        0.003,
      );
    }
  }
  const at = v(0, S.roofAt(0, -0.24), -0.24);
  b.push()
    .translate(at.x, at.y + 0.012, at.z)
    .rotate(0.25, 0, 0);
  b.block(0, 0, 0, 0.045, 0.036, 0.075, C.rubber, M.Rubber, Z.Roof, 0.016);
  b.pop();
  b.rod(
    at.clone().add(v(0, 0.02, 0.01)),
    at.clone().add(v(0, 0.13, 0.2)),
    0.0035,
    C.rubber,
    M.Rubber,
    Z.Roof,
  );
}

// --- Steps and mirrors ----------------------------------------------------------------------------

/** Black side steps with a bright strip and raised treads. */
function boards(b: VehicleBuilder): void {
  for (const s of sides) {
    const plan: Line = [
      [-1.0, 0.86],
      [-0.9, 0.935],
      [-0.4, 0.95],
      [0.55, 0.95],
      [0.92, 0.935],
      [1.03, 0.86],
    ];
    const y = -0.12;
    const edge = (dy: number, by: number) => plan.map(([z, x]) => v(s * (x - by), y + dy, z));
    b.tag = Z.Sides;
    press(
      b,
      [
        plan.map(([z]) => v(s * 0.78, y, z)),
        edge(0, 0.016),
        edge(-0.008, 0.004),
        edge(-0.035, 0),
        edge(-0.05, 0.014),
      ],
      v(s, 0.4, 0),
      C.plastic,
      M.Rubber,
    );
    press(
      b,
      [edge(-0.05, 0.014), plan.map(([z]) => v(s * 0.78, y - 0.05, z))],
      v(0, -1, 0),
      C.plastic,
      M.Rubber,
    );
    for (const [[z, x], way] of [
      [plan[0], -1],
      [plan[5], 1],
    ] as const)
      press(
        b,
        [
          [v(s * 0.78, y, z), v(s * (x - 0.004), y - 0.004, z)],
          [v(s * 0.78, y - 0.05, z), v(s * (x - 0.014), y - 0.05, z)],
        ],
        v(0, 0, way),
        C.plastic,
        M.Rubber,
      );
    // The bright strip runs along its outer edge.
    b.block(s * 0.941, y - 0.024, 0, 0.022, 0.034, 1.62, C.chrome, M.Metal, Z.Sides, 0.006);
    for (let i = 0; i < 24; i++)
      b.block(s * 0.868, y + 0.003, -0.8 + i * 0.072, 0.03, 0.007, 0.03, C.tread, M.Rubber, Z.Sides);
    for (const z of [-0.6, 0.1, 0.75])
      b.rod(v(s * 0.42, -0.02, z), v(s * 0.84, y - 0.02, z), 0.018, C.chassis);
    // The dark sill between the step and the doors.
    b.block(s * 0.825, -0.065, 0.03, 0.06, 0.12, 2.05, C.black, M.Rubber, Z.Sides, 0.012);
    mirror(b, s);
  }
}

/** A chrome-capped mirror on a black foot, with the indicator in its outer edge. */
function mirror(b: VehicleBuilder, s: number): void {
  const root = S.skin(s)(-0.86, 0.765);
  b.tag = Z.Sides;
  b.block(root.x + s * 0.012, root.y, root.z + 0.01, 0.06, 0.05, 0.11, C.black, M.Rubber, Z.Sides, 0.014);
  const square = (n: number, k = 0.5) => Math.sign(n) * Math.abs(n) ** k;
  // The black lower half runs in to the door.
  const arm = (x: number, y: number, z: number, h: number, d: number) =>
    steps(16).map((t) => {
      const a = t * 2 * Math.PI;
      return v(s * x, y + (h / 2) * square(Math.sin(a), 0.7), z + (d / 2) * square(Math.cos(a), 0.7));
    });
  quilt(
    b,
    [
      arm(0.86, 0.75, -0.84, 0.035, 0.075),
      arm(0.91, 0.745, -0.815, 0.045, 0.09),
      arm(0.97, 0.753, -0.775, 0.05, 0.11),
    ],
    s,
    C.black,
    M.Rubber,
  );
  b.push()
    .translate(s * 0.99, 0.812, -0.72)
    .rotate(0, -s * 0.12, 0);
  const shell = (from: number, to: number, color: THREE.Color, slot: typeof b.slot) => {
    // From the glass round to the front: width, height and depth of each ring.
    const rings: [number, number, number][] = [
      [1, 1, 0.012],
      [1.01, 1.01, -0.01],
      [0.99, 0.97, -0.045],
      [0.93, 0.88, -0.08],
      [0.8, 0.72, -0.105],
      [0.55, 0.46, -0.12],
      [0.2, 0.16, -0.126],
      [0.001, 0.001, -0.1265],
    ];
    const line = (y: number) => {
      const n = 22;
      return rings.map(([w, h, z]) =>
        steps(n).map((t) => {
          const a = mix(from, to, t) * Math.PI * 2;
          return v(0.105 * w * square(Math.cos(a)), y + 0.088 * h * square(Math.sin(a)), z);
        }),
      );
    };
    b.tag = Z.Trim;
    b.slot = slot;
    quilt(b, line(0), -1, color, slot);
  };
  // Chrome over the top, black below.
  shell(-0.03, 0.53, C.chrome, M.Metal);
  shell(0.53, 0.97, C.black, M.Rubber);
  b.block(s * 0.088, -0.026, -0.035, 0.034, 0.03, 0.05, C.lens, M.Amber, Z.Sides, 0.009);
  for (const [wide, high, deep, z, color, slot] of [
    [0.107, 0.09, 0.012, 0.008, C.black, M.Rubber],
    [0.096, 0.079, 0.004, 0.0155, mirrorGlass, M.Mirror],
  ] as const) {
    const slab = new THREE.CylinderGeometry(1, 1, deep, 40).rotateX(Math.PI / 2);
    const p = slab.getAttribute('position');
    for (let i = 0; i < p.count; i++)
      p.setXYZ(i, square(p.getX(i)) * wide, square(p.getY(i)) * high, p.getZ(i) + z);
    slab.computeVertexNormals();
    b.tag = Z.Trim;
    b.slot = slot;
    b.geometry(slab, color);
  }
  b.pop();
}

// --- Chassis --------------------------------------------------------------------------------------

function underside(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  const cast = C.steel.clone().multiplyScalar(0.55),
    dark = C.steel.clone().multiplyScalar(0.72);
  for (const s of sides) {
    const rail: [number, number, number][] = [
      [0.335, 0.13, -2.26],
      [0.335, 0.1, -1.95],
      [0.335, 0.1, -1.25],
      [0.42, 0.0, -0.8],
      [0.42, 0.0, 0.9],
      [0.42, 0.13, 1.3],
      [0.42, 0.13, 1.92],
      [0.42, 0.08, 2.2],
      [0.42, 0.08, 2.58],
    ];
    for (let i = 1; i < rail.length; i++) {
      const a = v(s * rail[i - 1][0], rail[i - 1][1], rail[i - 1][2]),
        c = v(s * rail[i][0], rail[i][1], rail[i][2]),
        m = a.clone().add(c).multiplyScalar(0.5),
        d = c.clone().sub(a);
      b.push().translate(m.x, m.y, m.z).rotate(-Math.atan2(d.y, d.z), Math.atan2(d.x, d.z), 0);
      b.block(0, 0, 0, 0.065, 0.12, d.length() + 0.02, C.chassis, M.Metal, Z.Trim, 0.008);
      b.pop();
    }
    // Body mounts, and the walls round each tyre.
    for (const z of [-0.7, 0.1, 0.85])
      b.block(s * 0.62, 0.03, z, 0.4, 0.05, 0.06, C.chassis, M.Metal, Z.Trim, 0.006);
    b.block(s * 0.6, 0.2, -2.1, 0.46, 0.42, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.62, 0.24, -1.09, 0.46, 0.5, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.375, 0.33, -1.6, 0.012, 0.42, 1.0, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.68, 0.13, 1.105, 0.4, 0.4, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.68, 0.13, 2.12, 0.4, 0.4, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.44, 0.22, S.AXLE, 0.012, 0.14, 1.0, C.well, M.Rubber, Z.Trim);
    // The inside of the panel behind the back wheel.
    b.block(s * 0.862, 0.12, 2.3, 0.01, 0.34, 0.3, C.well, M.Rubber, Z.Trim);
  }
  for (const [z, y] of [
    [-1.95, 0.03],
    [-1.2, -0.02],
    [-0.4, -0.03],
    [0.7, 0.0],
    [1.32, 0.14],
    [1.95, 0.14],
    [2.55, 0.08],
  ])
    b.block(0, y, z, 0.8, 0.06, 0.07, C.chassis, M.Metal, Z.Trim, 0.008);
  for (const [z, wide] of [
    [1.2, 1.3],
    [1.9, 0.9],
    [2.4, 1.3],
  ])
    b.block(0, 0.27, z, wide, 0.05, 0.06, C.chassis, M.Metal, Z.Trim);
  // Bash plate, sump, automatic gearbox and the transfer case.
  b.push().translate(0, 0.0, -1.96).rotate(0.16, 0, 0);
  b.block(0, 0, 0, 0.62, 0.008, 0.56, C.chassis, M.Metal, Z.Trim, 0.002);
  b.pop();
  b.block(0, 0.16, -1.5, 0.34, 0.26, 0.72, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0, 0.12, -1.14), v(0, 0.12, -0.94), 0.17, cast);
  b.block(0, -0.02, -0.68, 0.3, 0.19, 0.54, cast, M.Metal, Z.Trim, 0.05);
  b.block(0.06, 0.0, -0.3, 0.36, 0.2, 0.24, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(-0.12, 0.0, -0.4), v(-0.1, -0.05, -1.45), 0.024, C.steel);
  b.rod(v(0.05, 0.01, -0.18), v(0.05, -0.09, 1.47), 0.034, C.steel);
  // The tank on the left, and the exhaust down the right.
  b.block(-0.62, 0.0, 0.42, 0.34, 0.2, 0.9, C.rubber, M.Metal, Z.Trim, 0.03);
  continuousTube(
    b,
    [
      v(0.28, 0.08, -1.2),
      v(0.31, -0.04, -0.85),
      v(0.31, -0.04, 0.9),
      v(0.3, 0.1, 1.25),
      v(0.3, 0.14, 1.65),
      v(0.5, 0.05, 2.06),
      v(0.72, 0.0, 2.2),
      v(0.74, -0.01, 2.56),
    ],
    0.029,
    C.steel,
    Z.Trim,
    M.Metal,
  );
  b.rod(v(0.31, -0.04, 0.0), v(0.31, -0.04, 0.55), 0.075, dark);
  // The spare slung under the tray, behind the axle.
  b.tag = Z.Trim;
  mountSpare(b, wheel, v(0, 0.085, 2.17), 'down', C.rubber);
  // The recovery eye under the front bumper, and its bolted bracket.
  const w = tuning.winchMount;
  b.block(w.x, w.y + 0.03, w.z + 0.22, 0.07, 0.05, 0.4, C.chassis, M.Metal, Z.Trim, 0.006);
  b.ring(w.x, w.y, w.z + 0.012, 0.024, 0.009, C.steel, M.Metal, 'x', Z.Front);
}

export function addXltGear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  rear(b, tuning);
  tray(b);
  hoop(b);
  roof(b);
  boards(b);
  underside(b, tuning, wheel);
}

/** Two stacked pairs of recovery boards on the tray floor, out of sight under the cover. */
export function buildXltBoards(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: 0,
    y: FLOOR,
    z: 1.84,
    zone: Z.Trim,
    ...(index === 0 ? { covered: true } : { below: 2 }),
  });
}

// --- Wheel ----------------------------------------------------------------------------------------

/** A 265/65R17 road-biased all-terrain. */
function tyre(b: VehicleBuilder, tuning: VehicleTuning): void {
  const r = tuning.wheelRadius,
    half = tuning.wheelWidth / 2;
  const rubber = new THREE.Color('#1D1F20'),
    lug = new THREE.Color('#252728');
  b.tag = Z.Trim;
  const wall: [number, number][] = [
    [0.216, half - 0.026],
    [0.226, half - 0.013],
    [0.246, half - 0.005],
    [0.27, half - 0.0005],
    [0.3, half - 0.0005],
    [0.328, half - 0.006],
    [0.352, half - 0.014],
    [0.368, half - 0.026],
    [r - 0.0115, half - 0.04],
    [r - 0.0095, 0.05],
  ];
  spin(
    b,
    [...wall.map(([radius, x]): [number, number] => [radius, -x]), ...[...wall].reverse()],
    rubber,
    M.Rubber,
  );
  for (const [radius, x] of [
    [0.258, half - 0.002],
    [0.316, half - 0.003],
  ])
    for (const s of sides) b.ring(s * x, 0, 0, radius, 0.0018, lug, M.Rubber, 'x');
  const count = 40;
  b.slot = M.Rubber;
  for (let i = 0; i < count; i++)
    for (const s of sides) {
      b.push().rotate(((i + (s > 0 ? 0.5 : 0)) * 2 * Math.PI) / count, 0, 0);
      const block = (x: number, y: number, z: number, turn: number, tip: number, size: number[]) => {
        b.push()
          .translate(s * x, y, z)
          .rotate(0, s * turn, s * tip);
        b.box(size[0], size[1], size[2], lug);
        b.pop();
      };
      block(0.022, r - 0.0075, 0, 0.35, 0, [0.038, 0.013, 0.05]);
      block(0.064, r - 0.0082, 0.016, -0.25, -0.05, [0.035, 0.013, 0.048]);
      block(0.101, r - 0.0155, 0.002, 0, -0.36, [0.036, 0.016, 0.05]);
      b.pop();
    }
}

/** The 17-inch XLT alloy: six broad spokes, six studs in a deep hub, and a plain cap. */
export function buildXltWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder(),
    half = tuning.wheelWidth / 2;
  const shadow = new THREE.Color('#17191A');
  tyre(b, tuning);
  b.tag = Z.Trim;
  const out = half - 0.012;
  spin(
    b,
    [
      [0.2275, out - 0.018],
      [0.229, out - 0.005],
      [0.226, out],
      [0.214, out],
      [0.208, out - 0.006],
      [0.204, out - 0.026],
    ],
    C.wheel,
    M.Paint,
    56,
  );
  const dish = (r: number) => out - 0.014 - 0.036 * (1 - ease(r, 0.05, 0.2));
  const face = (y: number, z: number, back = 0) => v(dish(Math.hypot(y, z)) - back, y, z);
  const circle = (r: number, n: number): Line =>
    steps(n)
      .slice(1)
      .map((t) => [r * Math.cos(t * 2 * Math.PI), r * Math.sin(t * 2 * Math.PI)]);
  const cut = (a: number, corners: [r: number, off: number, round: number][]) =>
    rounded(
      corners.map(([r, off, round]): [number, number, number] => [
        r * Math.cos(a) - off * Math.sin(a),
        r * Math.sin(a) + off * Math.cos(a),
        round,
      ]),
    );
  // Six openings between six broad spokes, wider at the rim.
  const windows = Array.from({ length: 6 }, (_, i) =>
    cut((i * Math.PI) / 3, [
      [0.189, -0.066, 0.014],
      [0.206, 0, 0.09],
      [0.189, 0.066, 0.014],
      [0.146, 0.059, 0.016],
      [0.124, 0.033, 0.014],
      [0.124, -0.033, 0.014],
      [0.146, -0.059, 0.016],
    ]),
  );
  sheet(b, 1, circle(0.2085, 48), (z, y) => face(y, z), C.wheel, M.Paint, windows, 0.05);
  for (const hole of windows) {
    const edge = closed(hole);
    // Its rolled edge.
    b.chain(
      edge.map(([z, y]) => face(y, z, 0.0015)),
      0.0042,
      C.wheel,
      M.Paint,
      Z.Trim,
    );
    well(
      b,
      edge.map(([z, y]) => face(y, z)),
      edge.map(([z, y]) => face(y * 0.99, z * 0.99, 0.036)),
      C.wheel.clone().multiplyScalar(0.72),
      M.Paint,
    );
  }
  spin(
    b,
    [
      [0.203, 0.04],
      [0.06, 0.035],
    ],
    shadow,
    M.Fabric,
    36,
  );
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3,
      [z, y] = [0.0697 * Math.cos(a), 0.0697 * Math.sin(a)],
      x = dish(0.0697);
    b.rod(v(x - 0.004, y, z), v(x + 0.002, y, z), 0.0145, shadow, M.Rubber, Z.Trim);
    b.rod(v(x, y, z), v(x + 0.016, y, z), 0.0098, C.chrome, M.Metal, Z.Trim);
  }
  spin(
    b,
    [
      [0.042, dish(0) - 0.002],
      [0.041, dish(0) + 0.02],
      [0.037, dish(0) + 0.024],
      [0, dish(0) + 0.025],
    ],
    C.wheel,
    M.Paint,
    36,
  );
  // A shallow channel down the middle of each spoke.
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) * Math.PI) / 3;
    for (const off of [-0.017, 0.017])
      b.chain(
        [0.105, 0.13, 0.155, 0.18, 0.2].map((r) => {
          const w = off * (0.75 + 0.25 * ease(r, 0.1, 0.2));
          return face(r * Math.sin(a) + w * Math.cos(a), r * Math.cos(a) - w * Math.sin(a), 0.001);
        }),
        0.0028,
        C.wheel,
        M.Paint,
        Z.Trim,
      );
  }
  b.rod(v(out - 0.012, 0.198, 0.012), v(out + 0.004, 0.194, 0.012), 0.0035, C.rubber, M.Rubber, Z.Trim);
  return cleanGeometry(b.build());
}
