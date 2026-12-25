import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { ROUND_BEND, cleanGeometry, continuousTube } from './bodyRefinement';
import { fairlead, spin } from './broncoGear';
import { closed, quilt, rounded, sheet, well, type Line } from './measuredPanels';
import { mirrorGlass } from './mirrors';
import { pradoColors as C, pradoPlate, print } from './pradoPaint';
import * as S from './pradoShape';
import { mountSpare } from './spares';
import { buildStowedPair } from './stowedBoards';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Everything bolted to the Prado: the steel bar and its lamps, rear bumper, steps, snorkel, rack, awning,
// spare, tow bar and chassis, and the wheels.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

// --- Bull bar -------------------------------------------------------------------------------------

/** Lens centres of the two round driving lamps, which come on with high beam. */
export const PRADO_DRIVING_LAMPS = [-0.275, 0.275].map((x) => ({ x, y: 0.505, z: -2.4 }));

/** The folded steel bar, station by station from the middle: x, z, and its top, chin and foot. */
const BAR: [x: number, z: number, top: number, chin: number, foot: number][] = [
  [0, -2.35, 0.39, 0.13, 0.075],
  [0.5, -2.335, 0.395, 0.145, 0.09],
  [0.62, -2.3, 0.4, 0.165, 0.115],
  [0.885, -2.12, 0.41, 0.235, 0.2],
  [0.945, -2.03, 0.412, 0.262, 0.236],
];

function bar(b: VehicleBuilder, tuning: VehicleTuning): void {
  const paint = C.powder;
  // Folded plate has a back as well: it shows through the wheel openings and from underneath.
  const plate = (rows: V[][], out: V) => {
    press(b, rows, out, paint, M.Rubber);
    const inside = out.clone().normalize().multiplyScalar(-0.004);
    press(
      b,
      rows.map((row) => row.map((p) => p.clone().add(inside))),
      out.clone().negate(),
      paint,
      M.Rubber,
    );
  };
  for (const s of sides) {
    b.tag = Z.Front;
    const p = (i: number, y: number, back = 0) => v(s * BAR[i][0], y, BAR[i][1] + back);
    for (let i = 1; i < BAR.length; i++) {
      const pair = [i - 1, i];
      const row = (f: (n: number) => V) => pair.map(f);
      const strip = plate;
      strip([row((n) => p(n, BAR[n][2], 0.17)), row((n) => p(n, BAR[n][2], 0.016))], v(0, 1, 0));
      strip([row((n) => p(n, BAR[n][2], 0.016)), row((n) => p(n, BAR[n][2] - 0.014, 0))], v(s * 0.3, 1, -1));
      strip(
        [row((n) => p(n, BAR[n][2] - 0.014)), row((n) => p(n, BAR[n][3]))],
        v(s * (i > 1 ? 1 : 0), 0, -1),
      );
      strip([row((n) => p(n, BAR[n][3])), row((n) => p(n, BAR[n][4], 0.07))], v(0, -1, -1));
      strip([row((n) => p(n, BAR[n][4], 0.07)), row((n) => p(n, BAR[n][4], 0.17))], v(0, -1, 0));
    }
    // The wing runs back to the wheel opening and is cut away under its end.
    const wing: V[] = [
      p(4, 0.412),
      v(s * 0.957, 0.405, -1.66),
      v(s * 0.957, 0.375, -1.655),
      v(s * 0.957, 0.27, -1.8),
      p(4, 0.236),
    ];
    for (let i = 2; i < wing.length; i++)
      plate(
        [
          [wing[i - 1], wing[0]],
          [wing[i], wing[0]],
        ],
        v(s, 0, 0),
      );
    const rim = wing.map((q) => v(q.x - s * 0.1, q.y, q.z));
    for (let i = 1; i < wing.length; i++)
      plate([wing.slice(i - 1, i + 1), rim.slice(i - 1, i + 1)], v(0, i === 1 ? 1 : -1, i === 1 ? 0 : 1));

    // A sunken panel in each wing, with a fog lamp and a small round indicator.
    const [a, c] = [BAR[2], BAR[3]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]),
      nx = -(c[1] - a[1]) / l,
      nz = (c[0] - a[0]) / l;
    // `t` is the share of the way along the wing.
    const face = (t: number, y: number, out = 0) =>
      v(s * (mix(a[0], c[0], t) + Math.abs(nx) * out), y, mix(a[1], c[1], t) - Math.abs(nz) * out);
    const panel = rounded([
      [0.06, 0.235, 0.03],
      [0.52, 0.262, 0.03],
      [0.9, 0.285, 0.03],
      [0.9, 0.365, 0.03],
      [0.06, 0.355, 0.03],
    ]);
    const ring = closed(panel);
    b.chain(
      ring.map(([t, y]) => face(t, y, 0.002)),
      0.006,
      paint,
      M.Rubber,
      Z.Front,
    );
    b.tag = Z.Front;
    sheet(b, s, panel, (t, y) => face(t, y, 0.0015), C.black, M.Rubber, [], 0.1);
    const round = (t: number, y: number, r: number, color: THREE.Color, slot: typeof b.slot) => {
      const disc = (out: number, radius: number, tint: THREE.Color, material: typeof b.slot) => {
        const p = face(t, y, out);
        b.slot = material;
        b.tag = Z.Front;
        b.push()
          .translate(p.x, p.y, p.z)
          .rotate(0, Math.atan2(s * Math.abs(nx), -Math.abs(nz)), 0);
        b.geometry(new THREE.CircleGeometry(radius, 32), tint);
        b.pop();
      };
      disc(0.003, r + 0.008, C.chrome, M.Metal);
      disc(0.0045, r + 0.003, C.black, M.Rubber);
      disc(0.006, r, color, slot);
    };
    round(0.32, 0.303, 0.036, C.steel, M.Lamp);
    round(0.72, 0.322, 0.026, C.lamp, M.Amber);

    // The upright plate, and the hoop from its top round to the wing.
    const foot = v(s * 0.5, 0.39, -2.33),
      head = v(s * 0.462, 0.665, -2.262);
    b.push()
      .translate((foot.x + head.x) / 2, (foot.y + head.y) / 2, (foot.z + head.z) / 2)
      .rotate(0.24, 0, s * 0.137);
    b.block(0, 0, 0, 0.045, 0.3, 0.075, paint, M.Rubber, Z.Front, 0.008);
    b.pop();
    b.block(s * 0.505, 0.262, -2.345, 0.075, 0.25, 0.02, paint, M.Rubber, Z.Front, 0.006);
    continuousTube(
      b,
      [
        v(s * 0.44, 0.65, -2.255),
        v(s * 0.66, 0.65, -2.2),
        v(s * 0.905, 0.65, -2.085),
        v(s * 0.925, 0.4, -2.075),
      ],
      0.028,
      paint,
      Z.Front,
      M.Rubber,
      { min: 0.12, perRadius: 0, share: 0.45 },
    );
    // Brackets back to the chassis.
    b.block(s * 0.37, 0.2, -2.1, 0.06, 0.16, 0.36, C.chassis, M.Metal, Z.Trim, 0.006);
  }
  continuousTube(
    b,
    [v(-0.45, 0.65, -2.255), v(0, 0.65, -2.275), v(0.45, 0.65, -2.255)],
    0.028,
    paint,
    Z.Front,
    M.Rubber,
  );
  // A lower rail across the lamps' feet.
  b.rod(v(-0.49, 0.425, -2.3), v(0.49, 0.425, -2.3), 0.02, paint, M.Rubber, Z.Front);

  // The winch: drum and motor behind the bar, its control box between the lamps, the fairlead below.
  b.rod(v(-0.15, 0.21, -2.22), v(0.15, 0.21, -2.22), 0.055, C.steel);
  for (const s of sides) b.rod(v(s * 0.15, 0.21, -2.22), v(s * 0.3, 0.21, -2.22), 0.07, C.chassis);
  b.block(0, 0.462, -2.33, 0.2, 0.1, 0.11, C.black, M.Rubber, Z.Front, 0.014);
  b.block(0, 0.466, -2.387, 0.15, 0.05, 0.006, C.rubber, M.Rubber, Z.Front, 0.002);
  for (const x of [-0.055, 0, 0.055]) {
    b.rod(v(x, 0.51, -2.33), v(x, 0.535, -2.33), 0.01, x ? C.red : C.steel, M.Paint, Z.Front);
    if (x)
      b.chain(
        [v(x, 0.53, -2.33), v(x * 1.6, 0.5, -2.27), v(x * 1.4, 0.36, -2.24)],
        0.006,
        C.rubber,
        M.Rubber,
        Z.Front,
      );
  }
  fairlead(b, tuning.winchMount, -2.36);
  pradoPlate(b, 0, 0.322, -2.365, -1);
  // A plain maker's tag on the driver's side of the bar.
  b.block(-0.34, 0.2, -2.35, 0.075, 0.04, 0.006, C.steel, M.Metal, Z.Front, 0.002);

  for (const [i, { x, y, z }] of PRADO_DRIVING_LAMPS.entries()) {
    // Round lamps: a finned black body, an orange ring, and a cover over the lens.
    b.rod(v(x, y, z + 0.115), v(x, y, z + 0.012), 0.088, C.black, M.Rubber, Z.Front);
    for (const dz of [0.03, 0.05, 0.07]) b.ring(x, y, z + dz, 0.1, 0.007, C.black, M.Rubber, 'z', Z.Front);
    const round = (r: number, dz: number, slot: typeof b.slot, geometry?: THREE.BufferGeometry) => {
      b.slot = slot;
      b.tag = Z.Front;
      b.push()
        .translate(x, y, z + dz)
        .rotate(0, Math.PI, 0);
      b.geometry(geometry ?? new THREE.CircleGeometry(r, 40), geometry ? C.amber : C.black);
      b.pop();
    };
    b.push()
      .translate(x, y, z + 0.016)
      .rotate(Math.PI / 2, 0, 0);
    b.slot = M.Rubber;
    b.geometry(new THREE.CylinderGeometry(0.112, 0.112, 0.024, 40), C.black);
    b.pop();
    round(0, 0.012, M.Paint, new THREE.TorusGeometry(0.113, 0.0065, 8, 40));
    round(0.106, 0, M.DrivingLamp);
    // The cover stops just short of the edge, so a bright ring still shows when the lamp is on.
    round(0.1, -0.003, M.Rubber);
    if (i) print(b, 'grin', x, y, z - 0.0052, 0.13, 0.13, Z.Front, -1);
    // Its foot on the bar.
    b.block(x, 0.41, z + 0.07, 0.05, 0.07, 0.05, C.black, M.Metal, Z.Front, 0.006);
  }

  // The UHF whip on its spring, on the left of the hoop.
  const root = v(-0.76, 0.675, -2.165);
  b.block(root.x, root.y + 0.006, root.z, 0.05, 0.012, 0.05, paint, M.Rubber, Z.Front, 0.003);
  b.rod(root, root.clone().add(v(0, 0.06, 0)), 0.012, C.rubber, M.Rubber, Z.Front);
  b.rod(
    root.clone().add(v(0, 0.06, 0)),
    root.clone().add(v(0, 0.23, 0.01)),
    0.016,
    C.rubber,
    M.Rubber,
    Z.Front,
  );
  for (let i = 0; i < 6; i++)
    b.ring(root.x, root.y + 0.075 + i * 0.012, root.z, 0.0165, 0.0025, C.steel, M.Metal, 'y', Z.Front);
  b.rod(
    root.clone().add(v(0, 0.23, 0.01)),
    root.clone().add(v(0.01, 0.92, 0.1)),
    0.0042,
    C.rubber,
    M.Rubber,
    Z.Front,
  );
}

// --- Rear -----------------------------------------------------------------------------------------

/** The body-colour bumper, its black step and corner reflectors, and the tow bar. */
function rear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  // From the middle round to the wheel: x, z, and the height of its top.
  const line: [number, number, number][] = [
    [0, 2.425, 0.272],
    [0.3, 2.423, 0.272],
    [0.55, 2.415, 0.272],
    [0.66, 2.405, 0.274],
    [0.71, 2.398, 0.3],
    [0.735, 2.392, 0.395],
    [0.77, 2.376, 0.425],
    [0.81, 2.345, 0.43],
    [0.845, 2.3, 0.431],
    [0.87, 2.23, 0.431],
    [0.888, 2.13, 0.431],
    [0.898, 2.02, 0.43],
    [0.908, 1.93, 0.429],
    // Two stations on the back edge of the flare: level with it, then tucked under.
    [0.92, 1.89, 0.43],
    [0.92, 1.88, 0.43],
  ];
  const foot = (z: number) => 0.05 - 0.02 * THREE.MathUtils.smoothstep(-z, -2.3, -1.95);
  for (const s of sides) {
    const at = (i: number, t: number, out: number) => {
      const a = line[Math.max(0, i - 1)],
        c = line[Math.min(line.length - 1, i + 1)],
        l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const [x, z, top] = line[i];
      const tucked = i === line.length - 1;
      if (i >= line.length - 2) {
        const y = mix(top, foot(z), t),
          k = THREE.MathUtils.clamp((0.43 - y) / 0.37, 0, 1),
          root = S.sideAt(0.43, 1.895) + 0.009,
          wide = mix(root, S.FLARE, Math.sin((k * Math.PI) / 2) ** 0.85);
        return v(
          s * (wide + (tucked ? -0.006 : 0.0004) + Math.min(out, 0) * 0.5),
          y,
          mix(1.895, 1.862, k) - (tucked ? 0.03 : 0),
        );
      }
      const nx = i ? -(c[1] - a[1]) / l : 0,
        nz = i ? (c[0] - a[0]) / l : 1;
      return v(s * (x + nx * out), mix(top, foot(z), t), z + nz * out);
    };
    b.tag = Z.Rear;
    const row = (t: number, out: number) => line.map((_, i) => at(i, t, out));
    quilt(
      b,
      [
        row(0, -0.06),
        row(0.0, -0.022),
        row(0.03, -0.008),
        row(0.1, 0),
        row(0.45, 0.004),
        row(0.52, 0.001),
        row(0.56, -0.005),
        row(0.85, -0.018),
        row(0.95, -0.034),
        row(1, -0.06),
      ],
      -s,
      C.paint,
      M.Paint,
      true,
    );
    press(b, [row(1, -0.06), row(0.8, -0.1)], v(0, -1, 0), C.well, M.Rubber);
    // Closes the gap up to the body behind the wheel.
    const last = line.length - 1;
    press(
      b,
      [
        [at(last, 0, -0.03), at(last, 1, -0.05)],
        [at(last, 0, -0.2), at(last, 1, -0.2)],
      ],
      v(0, 0, -1),
      C.well,
      M.Rubber,
    );
    // Red reflector, wrapped round the corner.
    const lens = [4, 5, 6, 7, 8];
    b.tag = Z.Rear;
    const strip = (y: number, out: number) =>
      lens.map((i) => {
        const p = at(i, 0, out);
        return v(p.x, y, p.z);
      });
    quilt(
      b,
      [strip(0.275, 0.002), strip(0.272, 0.011), strip(0.2, 0.011), strip(0.197, 0.002)],
      -s,
      C.red,
      M.Red,
    );
    // Mud flaps.
    b.block(s * 0.79, -0.03, 1.9, 0.25, 0.27, 0.012, C.rubber, M.Rubber, Z.Trim, 0.003);
    b.block(s * 0.79, -0.04, -0.925, 0.24, 0.23, 0.012, C.rubber, M.Rubber, Z.Trim, 0.003);
  }
  // The step: a black ribbed tread along the top.
  b.block(0, 0.27, 2.36, 1.38, 0.016, 0.1, C.black, M.Rubber, Z.Rear, 0.005);
  for (let i = 0; i < 5; i++)
    b.block(0, 0.2795, 2.326 + i * 0.017, 1.3, 0.004, 0.007, C.rubber, M.Rubber, Z.Rear);
  b.block(0, 0.17, 2.29, 1.4, 0.2, 0.1, C.well, M.Rubber, Z.Trim);

  // The black garnish and the plate under it, low on the left of the door.
  const x = -0.48;
  b.block(x, 0.415, 2.362, 0.41, 0.31, 0.03, C.black, M.Rubber, Z.Rear, 0.012);
  b.push().translate(x, 0.545, 2.385).rotate(-0.12, 0, 0);
  b.block(0, 0, 0, 0.415, 0.12, 0.055, C.black, M.Rubber, Z.Rear, 0.02);
  print(b, 'tail', 0.0, -0.014, 0.0285, 0.33, 0.0715, Z.Rear);
  b.pop();
  pradoPlate(b, x, 0.365, 2.386, 1);

  // Tow bar: a square tube, the tongue and its ball.
  const t = tuning.towPoint;
  b.block(0, 0.0, 2.26, 0.98, 0.06, 0.06, C.chassis, M.Metal, Z.Rear, 0.006);
  b.block(0, 0.0, 2.36, 0.08, 0.075, 0.2, C.chassis, M.Metal, Z.Rear, 0.006);
  for (const s of sides) b.block(s * 0.44, 0.04, 2.24, 0.014, 0.12, 0.14, C.chassis, M.Metal, Z.Trim);
  const tongue = [
    [0.02, 2.4],
    [0.02, 2.5],
    [t.y + 0.02, 2.56],
    [t.y + 0.02, t.z + 0.03],
  ];
  for (let i = 1; i < tongue.length; i++) {
    const [y0, z0] = tongue[i - 1],
      [y1, z1] = tongue[i];
    b.push()
      .translate(0, (y0 + y1) / 2, (z0 + z1) / 2)
      .rotate(-Math.atan2(y1 - y0, z1 - z0), 0, 0);
    b.block(0, 0, 0, 0.062, 0.028, Math.hypot(y1 - y0, z1 - z0) + 0.016, C.powder, M.Metal, Z.Rear, 0.006);
    b.pop();
  }
  b.rod(v(-0.055, 0.0, 2.42), v(0.055, 0.0, 2.42), 0.009, C.steel, M.Metal, Z.Rear);
  b.block(0.12, 0.005, 2.32, 0.07, 0.05, 0.05, C.rubber, M.Rubber, Z.Rear, 0.008);
  b.rod(v(t.x, t.y + 0.03, t.z), v(t.x, t.y + 0.07, t.z), 0.014, C.steel, M.Metal, Z.Rear);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(t.x, t.y + 0.09, t.z);
  b.geometry(new THREE.SphereGeometry(0.025, 16, 10), C.powder);
  b.pop();

  // The spare on its carrier.
  const p = v(0.135, 0.638, 2.535);
  b.rod(v(p.x, p.y, 2.35), v(p.x, p.y, p.z - 0.03), 0.085, C.black, M.Metal, Z.Rear);
  b.tag = Z.Rear;
  mountSpare(b, wheel, p, 'back', C.rubber);
}

// --- Sides and roof -------------------------------------------------------------------------------

/** Black steps under the doors with a grid of raised treads, on brackets from the chassis. */
function boards(b: VehicleBuilder): void {
  for (const s of sides) {
    b.tag = Z.Sides;
    const plan: Line = [
      [-0.85, 0.895],
      [-0.72, 0.975],
      [-0.3, 0.985],
      [0.5, 0.985],
      [0.86, 0.975],
      [0.95, 0.9],
    ];
    const y = 0.012;
    const edge = (dy: number, by: number) => plan.map(([z, x]) => v(s * (x - by), y + dy, z));
    press(
      b,
      [
        plan.map(([z]) => v(s * 0.8, y, z)),
        edge(0, 0.016),
        edge(-0.008, 0.004),
        edge(-0.035, 0),
        edge(-0.055, 0.014),
      ],
      v(s, 0.4, 0),
      C.black,
      M.Rubber,
    );
    press(
      b,
      [edge(-0.055, 0.014), plan.map(([z]) => v(s * 0.8, y - 0.055, z))],
      v(0, -1, 0),
      C.black,
      M.Rubber,
    );
    for (const [z, x, way] of [
      [plan[0][0], plan[0][1], -1],
      [plan[5][0], plan[5][1], 1],
    ])
      press(
        b,
        [
          [v(s * 0.8, y, z), v(s * (x - 0.004), y - 0.004, z)],
          [v(s * 0.8, y - 0.055, z), v(s * (x - 0.014), y - 0.055, z)],
        ],
        v(0, 0, way),
        C.black,
        M.Rubber,
      );
    for (let i = 0; i < 22; i++) {
      const z = -0.7 + i * 0.072;
      b.block(s * 0.925, y + 0.003, z, 0.075, 0.007, 0.03, C.powder, M.Rubber, Z.Sides);
    }
    for (const z of [-0.5, 0.1, 0.65]) b.rod(v(s * 0.42, 0.0, z), v(s * 0.86, -0.025, z), 0.018, C.chassis);
    // The dark sill between the step and the doors.
    b.block(s * 0.845, 0.055, 0.03, 0.05, 0.075, 1.74, C.black, M.Rubber, Z.Sides, 0.012);

    // Chrome mirrors.
    const p = S.skin(s)(-0.665, 0.845);
    b.block(p.x + s * 0.02, p.y - 0.005, p.z, 0.075, 0.05, 0.09, C.black, M.Rubber, Z.Sides, 0.014);
    const head = v(s * 1.005, 0.87, -0.635);
    b.push()
      .translate(head.x, head.y, head.z)
      .rotate(0, -s * 0.15, 0);
    b.slot = M.Metal;
    b.tag = Z.Trim;
    const shell = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
    const q = shell.getAttribute('position');
    for (let i = 0; i < q.count; i++) {
      // A squared-off dome, from the glass round to its front.
      const square = (n: number) => Math.sign(n) * Math.abs(n) ** 0.5;
      const [px, py, pz] = [q.getX(i), q.getY(i), q.getZ(i)],
        r = Math.hypot(px, pz) || 1;
      q.setXYZ(i, square(px / r) * r * 0.107, square(pz / r) * r * 0.086, -py * 0.095);
    }
    shell.computeVertexNormals();
    b.geometry(shell, C.chrome);
    // The black rim behind it and the glass, to the same outline.
    for (const [wide, high, deep, z, color, slot] of [
      [0.109, 0.088, 0.016, 0.006, C.black, M.Rubber],
      [0.099, 0.078, 0.004, 0.015, mirrorGlass, M.Mirror],
    ] as const) {
      const slab = new THREE.CylinderGeometry(1, 1, deep, 40).rotateX(Math.PI / 2);
      const p = slab.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [x, y] = [p.getX(i), p.getY(i)],
          square = (n: number) => Math.sign(n) * Math.abs(n) ** 0.5;
        p.setXYZ(i, square(x) * wide, square(y) * high, p.getZ(i) + z);
      }
      slab.computeVertexNormals();
      b.slot = slot;
      b.geometry(slab, color);
    }
    b.pop();
  }
}

/** Height of the rack's deck. */
const DECK = 1.495;
function rack(b: VehicleBuilder): void {
  const front = 0.0,
    back = 1.92,
    [left, right] = [-0.655, 0.72];
  const tube = (from: V, to: V, r = 0.016) => b.rod(from, to, r, C.powder, M.Metal, Z.Roof);
  // A frame with cross bars, mesh in between, and feet on the roof.
  continuousTube(
    b,
    [
      v(left, DECK, back),
      v(left, DECK, front),
      v(right, DECK, front),
      v(right, DECK, back),
      v(left + 0.02, DECK, back),
    ],
    0.019,
    C.powder,
    Z.Roof,
    M.Metal,
    ROUND_BEND,
  );
  const bars = [0.3, 0.62, 0.94, 1.26, 1.58];
  for (const z of bars) tube(v(left, DECK - 0.006, z), v(right, DECK - 0.006, z), 0.014);
  for (let i = 1; i < 14; i++) {
    const x = mix(left, right, i / 14);
    b.block(x, DECK, (front + back) / 2, 0.008, 0.006, back - front, C.powder, M.Metal, Z.Roof);
  }
  for (let i = 1; i < 24; i++)
    b.block(
      (left + right) / 2,
      DECK - 0.004,
      mix(front, back, i / 24),
      right - left,
      0.005,
      0.007,
      C.powder,
      M.Metal,
      Z.Roof,
    );
  for (const z of [0.18, 0.94, 1.72])
    for (const s of sides) {
      const x = s < 0 ? -0.6 : 0.6,
        roof = S.roofAt(Math.abs(x) / S.sideAt(S.roofEdge(z), z), z);
      b.block(x, (roof + DECK) / 2 - 0.006, z, 0.045, DECK - roof, 0.09, C.black, M.Rubber, Z.Roof, 0.01);
    }

  // The awning in its bag, along the left. The bag sags a little between its brackets.
  const bag = rounded([
    [-0.075, -0.062, 0.05],
    [0.062, -0.07, 0.05],
    [0.066, 0.06, 0.045],
    [-0.06, 0.068, 0.05],
  ]);
  const ring = closed(bag);
  const stations = [-0.2, -0.17, 0.05, 0.35, 0.7, 1.05, 1.4, 1.7, 1.9, 1.95];
  const [cx, cy] = [-0.765, 1.512];
  b.tag = Z.Roof;
  const rows = stations.map((z, i) => {
    const end = i === 0 || i === stations.length - 1,
      puff = end ? 0.86 : 1 + 0.03 * Math.sin(i * 2.1);
    return ring.map(([x, y]) => v(cx + x * puff, cy + y * puff + 0.006 * Math.sin(i * 1.7), z));
  });
  quilt(b, rows, 1, C.canvas, M.Fabric);
  for (const [r, out] of [
    [rows[0], -1],
    [rows[rows.length - 1], 1],
  ] as const) {
    const middle = v(cx, cy, r[0].z);
    press(b, [r, r.map(() => middle)], v(0, 0, out), C.canvas, M.Fabric);
  }
  // Its zip, its label and the brackets to the rack.
  b.chain(
    stations.slice(1, -1).map((z) => v(cx - 0.0755, cy - 0.02, z)),
    0.0035,
    C.rubber,
    M.Rubber,
    Z.Roof,
  );
  for (const z of [0.15, 0.94, 1.74]) {
    b.block(-0.69, DECK - 0.03, z, 0.08, 0.012, 0.06, C.powder, M.Metal, Z.Roof, 0.003);
    b.block(cx, cy, z, 0.152, 0.146, 0.026, C.black, M.Fabric, Z.Roof, 0.03);
  }

  // A second, shorter bag on the right at the back, and the low rail in front of it.
  b.block(0.665, DECK + 0.082, 1.45, 0.17, 0.14, 0.92, C.black, M.Fabric, Z.Roof, 0.03);
  for (const z of [1.12, 1.45, 1.78])
    b.block(0.665, DECK + 0.082, z, 0.176, 0.146, 0.025, C.canvas, M.Fabric, Z.Roof, 0.03);
  for (const z of [1.1, 1.45, 1.8]) tube(v(0.56, DECK, z), v(0.56, DECK + 0.05, z), 0.009);
  tube(v(0.56, DECK + 0.05, 1.1), v(0.56, DECK + 0.05, 1.8), 0.01);
}

/** The black snorkel, out of the right guard and up the pillar to a head facing forward. */
function snorkel(b: VehicleBuilder): void {
  const on = (z: number, y: number, out: number) => S.skin(1, out)(z, y);
  b.tag = Z.Sides;
  // A moulded base on the guard, narrowing into the pipe.
  const path: [V, number, number][] = [
    [on(-1.3, 0.665, 0.0), 0.02, 0.05],
    [on(-1.24, 0.675, 0.014), 0.034, 0.07],
    [on(-1.08, 0.705, 0.026), 0.044, 0.074],
    [on(-0.95, 0.755, 0.034), 0.046, 0.07],
    [v(0.862, 0.855, -0.815), 0.045, 0.06],
    [v(0.825, 0.99, -0.63), 0.044, 0.054],
    [v(0.782, 1.13, -0.43), 0.044, 0.052],
    [v(0.758, 1.225, -0.31), 0.045, 0.052],
    [v(0.75, 1.285, -0.272), 0.047, 0.052],
  ];
  const n = 14;
  const rows = path.map(([p, across, along], i) => {
    const a = path[Math.max(0, i - 1)][0],
      c = path[Math.min(path.length - 1, i + 1)][0];
    const way = c.clone().sub(a).normalize(),
      wide = v(1, 0, 0).addScaledVector(way, -way.x).normalize(),
      deep = way.clone().cross(wide);
    return steps(n).map((t) => {
      const r = t * 2 * Math.PI,
        e = (q: number) => Math.sign(q) * Math.abs(q) ** 0.8;
      return p
        .clone()
        .addScaledVector(wide, across * e(Math.cos(r)))
        .addScaledVector(deep, along * e(Math.sin(r)));
    });
  });
  quilt(b, rows, 1, C.black, M.Rubber);
  press(b, [rows[0], rows[0].map(() => path[0][0])], v(0, 0, -1), C.black, M.Rubber);
  // The clamp, and the ram head with its slotted mouth.
  b.rod(v(0.75, 1.262, -0.283), v(0.75, 1.288, -0.27), 0.06, C.rubber, M.Rubber, Z.Sides);
  b.push().translate(0.75, 1.352, -0.275).rotate(0.12, 0, 0);
  b.block(0, 0, 0, 0.126, 0.145, 0.135, C.black, M.Rubber, Z.Sides, 0.036);
  b.block(0, 0.004, -0.066, 0.1, 0.112, 0.012, C.rubber, M.Rubber, Z.Sides, 0.004);
  for (let i = -2; i <= 2; i++)
    b.block(0, 0.004 + i * 0.021, -0.073, 0.096, 0.004, 0.005, C.powder, M.Rubber, Z.Sides);
  b.pop();
  const hold = v(0.742, 1.19, -0.33);
  b.block(hold.x + 0.004, hold.y, hold.z, 0.04, 0.024, 0.05, C.rubber, M.Rubber, Z.Sides, 0.004);
}

// --- Chassis --------------------------------------------------------------------------------------

function underside(b: VehicleBuilder): void {
  const cast = C.steel.clone().multiplyScalar(0.55),
    dark = C.steel.clone().multiplyScalar(0.72);
  for (const s of sides) {
    const rail: [number, number, number][] = [
      [0.36, 0.13, -2.12],
      [0.36, 0.1, -1.75],
      [0.36, 0.1, -1.05],
      [0.42, 0.0, -0.65],
      [0.42, 0.0, 0.72],
      [0.42, 0.13, 1.08],
      [0.42, 0.13, 1.72],
      [0.42, 0.06, 2.0],
      [0.42, 0.06, 2.28],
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
    // Body mounts, inner sills, and the walls ahead of and behind each tyre.
    for (const z of [-0.6, 0.15, 0.75])
      b.block(s * 0.62, 0.055, z, 0.4, 0.05, 0.06, C.chassis, M.Metal, Z.Trim, 0.006);
    // Closes the front of the wheel opening behind the bar.
    b.block(s * 0.625, 0.315, -1.86, 0.45, 0.19, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.64, 0.3, -0.89, 0.46, 0.42, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.375, 0.33, -1.38, 0.012, 0.42, 1.0, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.68, 0.26, 0.93, 0.4, 0.4, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.68, 0.27, 1.9, 0.4, 0.42, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.47, 0.33, 1.4, 0.012, 0.36, 0.98, C.well, M.Rubber, Z.Trim);
    // The boxes over the back tyres, trimmed inside.
    b.block(s * 0.68, 0.532, 1.41, 0.38, 0.012, 1.0, C.trim, M.Fabric, Z.Trim, 0.004);
  }
  for (const [z, y] of [
    [-1.8, 0.02],
    [-1.0, -0.02],
    [-0.2, -0.03],
    [0.65, 0.0],
    [1.12, 0.14],
    [1.78, 0.12],
    [2.2, 0.06],
  ])
    b.block(0, y, z, 0.8, 0.06, 0.07, C.chassis, M.Metal, Z.Trim, 0.008);
  // Bash plate, sump, automatic gearbox and the transfer case.
  b.push().translate(0, 0.005, -1.72).rotate(0.18, 0, 0);
  b.block(0, 0, 0, 0.62, 0.008, 0.52, C.steel, M.Metal, Z.Trim, 0.002);
  b.pop();
  b.block(0, 0.16, -1.3, 0.34, 0.26, 0.62, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0, 0.12, -1.0), v(0, 0.12, -0.8), 0.17, cast);
  b.block(0, 0.05, -0.55, 0.3, 0.2, 0.5, cast, M.Metal, Z.Trim, 0.05);
  b.block(0.06, 0.0, -0.18, 0.36, 0.2, 0.24, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(-0.12, 0.0, -0.28), v(-0.1, -0.05, -1.24), 0.024, C.steel);
  b.rod(v(0.05, 0.01, -0.06), v(0.05, -0.09, 1.27), 0.034, C.steel);
  // The main tank on the left, the second one behind the axle.
  b.block(-0.62, 0.03, 0.35, 0.34, 0.2, 0.78, C.rubber, M.Metal, Z.Trim, 0.03);
  b.block(0, 0.1, 2.02, 0.76, 0.2, 0.34, C.rubber, M.Metal, Z.Trim, 0.03);
  continuousTube(
    b,
    [
      v(0.28, 0.08, -1.0),
      v(0.31, -0.04, -0.7),
      v(0.31, -0.04, 0.7),
      v(0.3, 0.1, 1.05),
      v(0.3, 0.14, 1.4),
      v(0.44, 0.03, 1.86),
      v(0.68, 0.02, 2.02),
      v(0.72, 0.01, 2.36),
    ],
    0.029,
    C.steel,
    Z.Trim,
    M.Metal,
  );
  b.rod(v(0.31, -0.04, 0.0), v(0.31, -0.04, 0.5), 0.075, dark);
}

export function addPradoGear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  bar(b, tuning);
  rear(b, tuning, wheel);
  boards(b);
  rack(b);
  snorkel(b);
  underside(b);
}

/** Two stacked pairs of recovery boards on the rack, beside the awning. */
export function buildPradoBoards(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: -0.05,
    y: DECK + 0.01,
    z: 0.78,
    zone: Z.Roof,
    supports: [0.3, 0.62, 0.94, 1.26],
    ...(index === 0 ? { covered: true } : { below: 2 }),
  });
}

// --- Wheel ----------------------------------------------------------------------------------------

/** A 265/70R17 all-terrain. */
function tyre(b: VehicleBuilder, tuning: VehicleTuning): void {
  const r = tuning.wheelRadius,
    half = tuning.wheelWidth / 2;
  const rubber = new THREE.Color('#1D1F20'),
    lug = new THREE.Color('#262829');
  b.tag = Z.Trim;
  const wall: [number, number][] = [
    [0.216, half - 0.026],
    [0.226, half - 0.013],
    [0.246, half - 0.005],
    [0.275, half - 0.0005],
    [0.31, half - 0.0005],
    [0.338, half - 0.006],
    [0.362, half - 0.013],
    [0.379, half - 0.025],
    [r - 0.0125, half - 0.041],
    [r - 0.0105, 0.05],
  ];
  spin(
    b,
    [...wall.map(([radius, x]): [number, number] => [radius, -x]), ...[...wall].reverse()],
    rubber,
    M.Rubber,
  );
  for (const [radius, x] of [
    [0.262, half - 0.002],
    [0.325, half - 0.003],
  ])
    for (const s of sides) b.ring(s * x, 0, 0, radius, 0.0018, lug, M.Rubber, 'x');
  const count = 36;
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
      block(0.024, r - 0.0085, 0, 0.42, 0, [0.041, 0.015, 0.05]);
      block(0.066, r - 0.0092, 0.018, -0.3, -0.05, [0.035, 0.015, 0.049]);
      block(0.102, r - 0.0165, 0.002, 0, -0.36, [0.038, 0.018, i % 2 ? 0.054 : 0.045]);
      block(half - 0.0165, r - 0.0385, 0.002, 0, -1.12, [0.026, 0.01, i % 2 ? 0.038 : 0.029]);
      b.pop();
    }
}

/**
 * The 17-inch alloy: a bolted black outer ring, twelve windows between bronze-grey spokes, six studs and a
 * black cap.
 */
export function buildPradoWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder(),
    half = tuning.wheelWidth / 2;
  const ring = new THREE.Color('#232527'),
    shadow = new THREE.Color('#141617');
  tyre(b, tuning);
  b.tag = Z.Trim;
  // The black ring round the rim, then the barrel dropping to the spokes.
  const out = half - 0.012;
  spin(
    b,
    [
      [0.237, out - 0.016],
      [0.2375, out - 0.004],
      [0.234, out],
      [0.2, out],
      [0.196, out - 0.004],
      [0.194, out - 0.03],
    ],
    ring,
    M.Metal,
    56,
  );
  for (let i = 0; i < 24; i++) {
    b.push()
      .rotate((i * Math.PI) / 12, 0, 0)
      .translate(out + 0.002, 0.217, 0)
      .rotate(0, 0, -Math.PI / 2);
    b.slot = M.Metal;
    b.geometry(new THREE.CylinderGeometry(0.0058, 0.0062, 0.006, 6), C.steel);
    b.pop();
  }
  // The face dishes in to the hub; windows are cut through it.
  const dish = (r: number) => out - 0.03 - 0.034 * (1 - THREE.MathUtils.smoothstep(r, 0.07, 0.195));
  const face = (y: number, z: number, back = 0) => v(dish(Math.hypot(y, z)) - back, y, z);
  const circle = (r: number, n: number): Line =>
    steps(n)
      .slice(1)
      .map((t) => [r * Math.cos(t * 2 * Math.PI), r * Math.sin(t * 2 * Math.PI)]);
  const windows = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 6,
      turn = (r: number, off: number): [number, number] => [
        r * Math.cos(a) - off * Math.sin(a),
        r * Math.sin(a) + off * Math.cos(a),
      ];
    return rounded([
      [...turn(0.189, -0.0385), 0.03],
      [...turn(0.189, 0.0385), 0.03],
      [...turn(0.098, 0.0165), 0.018],
      [...turn(0.098, -0.0165), 0.018],
    ] as [number, number, number][]);
  });
  // Seen from outside, z runs along the page and y up it.
  sheet(b, 1, circle(0.1955, 48), (z, y) => face(y, z), C.wheel, M.Metal, windows, 0.06);
  for (const hole of windows) {
    const edge = closed(hole);
    well(
      b,
      edge.map(([z, y]) => face(y, z)),
      edge.map(([z, y]) => face(y * 0.99, z * 0.99, 0.034)),
      C.wheel.clone().multiplyScalar(0.7),
      M.Metal,
    );
  }
  spin(
    b,
    [
      [0.193, 0.045],
      [0.06, 0.04],
    ],
    shadow,
    M.Fabric,
    36,
  );
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      [y, z] = [0.0697 * Math.cos(a), 0.0697 * Math.sin(a)],
      x = dish(0.0697);
    b.rod(v(x - 0.004, y, z), v(x + 0.0025, y, z), 0.0135, shadow, M.Rubber, Z.Trim);
    b.rod(v(x, y, z), v(x + 0.017, y, z), 0.0095, C.steel, M.Metal, Z.Trim);
  }
  spin(
    b,
    [
      [0.052, dish(0) - 0.002],
      [0.05, dish(0) + 0.024],
      [0.046, dish(0) + 0.028],
      [0, dish(0) + 0.029],
    ],
    C.black,
    M.Metal,
    36,
  );
  spin(
    b,
    [
      [0.036, dish(0) + 0.0295],
      [0.033, dish(0) + 0.0295],
    ],
    C.steel,
    M.Metal,
    36,
  );
  b.rod(v(out - 0.012, 0.19, 0.012), v(out + 0.008, 0.186, 0.012), 0.0035, C.rubber, M.Rubber, Z.Trim);
  return cleanGeometry(b.build());
}
