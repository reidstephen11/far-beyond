import * as THREE from 'three';
import { xltCabin as cabin } from '../data/xlt';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';
import { closed, even, quilt, rounded, type Line } from './measuredPanels';
import { disc, print, xltColors as C } from './xltPaint';
import { moulding } from './xltSteering';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];

/**
 * A right-hand-drive cabin in dark plastic with black seat covers, pale pillars and roof lining, as far as
 * they show through the glass in Steve's photographs. The dash, wheel, console and doors follow photographs of
 * the same cabin in a 2019 Ranger (Wikimedia Commons, "2019 Ford Ranger 2.2 XL (n)").
 */
export function addXltInterior(b: VehicleBuilder): void {
  const mat = new THREE.Color('#202224'),
    pad = new THREE.Color('#24272A'),
    fascia = new THREE.Color('#34383B'),
    frame = new THREE.Color('#4A4F53'),
    silver = new THREE.Color('#949A9D');
  const floor = 0.09;
  type Size = [x: number, y: number, z: number, w: number, h: number, d: number];
  const part = (size: Size, color: THREE.Color, r = 0) => b.block(...size, color, M.Rubber, Z.Trim, r);
  const soft = (size: Size, color: THREE.Color, r = 0) => b.block(...size, color, M.Fabric, Z.Trim, r);

  // Floor, tunnel, firewall and the panel behind the back seat.
  part([0, floor, 0.06, 1.7, 0.03, 1.98], mat);
  part([0, floor + 0.09, -0.2, 0.3, 0.17, 1.1], mat, 0.04);
  part([0, floor + 0.1, -0.83, 0.4, 0.24, 0.2], mat, 0.04);
  part([0, 0.37, -0.93, 1.74, 0.6, 0.03], mat);
  part([0, 0.7, -1.05, 1.34, 0.03, 0.26], mat);
  for (const s of sides) part([s * 0.76, 0.69, -0.93, 0.14, 0.1, 0.02], mat);
  soft([0, 0.44, 1.02, 1.66, 0.74, 0.03], C.trim);

  // Dash: a deep padded top over a smooth band, with the glovebox below it.
  part([0, 0.783, -0.83, 1.46, 0.05, 0.34], pad, 0.02);
  part([0, 0.779, -1.06, 1.24, 0.05, 0.22], pad, 0.012);
  for (const s of sides) part([s * 0.63, 0.755, -1.06, 0.13, 0.05, 0.22], pad, 0.008);
  part([0, 0.76, -0.75, 1.62, 0.085, 0.2], pad, 0.03);
  part([0, 0.67, -0.735, 1.66, 0.13, 0.13], fascia, 0.02);
  part([0, 0.575, -0.735, 1.68, 0.09, 0.15], pad, 0.03);
  part([-0.45, 0.5, -0.75, 0.62, 0.13, 0.13], pad, 0.03);
  part([-0.44, 0.545, -0.681, 0.1, 0.028, 0.006], C.rubber, 0.003);
  part([0.46, 0.5, -0.76, 0.56, 0.13, 0.1], pad, 0.03);
  // The storage tray on top, in the middle.
  part([0, 0.808, -0.86, 0.26, 0.004, 0.13], C.rubber, 0.0015);

  // The hood: an arch over the dials, open towards the driver.
  const dx = cabin.steeringWheel.centre.x;
  const arch = (half: number, high: number, r: number): Line =>
    rounded([
      [dx - half, 0.64, 0.01],
      [dx + half, 0.64, 0.01],
      [dx + half * 0.94, high - 0.02, r],
      [dx + half * 0.5, high, r],
      [dx - half * 0.5, high, r],
      [dx - half * 0.94, high - 0.02, r],
    ]);
  const outer = even(closed(arch(0.2, 0.852, 0.05)), 56),
    inner = even(closed(arch(0.18, 0.829, 0.044)), 56);
  const rim = (line: Line, z: number) => line.map(([x, y]) => v(x, y, z - (y - 0.64) * -0.1));
  b.tag = Z.Trim;
  quilt(
    b,
    [
      rim(outer, -0.8),
      rim(outer, -0.618),
      rim(even(closed(arch(0.19, 0.841, 0.047)), 56), -0.61),
      rim(inner, -0.618),
      rim(inner, -0.665),
    ],
    1,
    pad,
    M.Rubber,
  );
  moulding(b, arch(0.182, 0.832, 0.045), cabin.dialZ - 0.004, 0.02, C.rubber, 0.002);
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY,
      z = cabin.dialZ;
    b.rod(v(x, y, z - 0.02), v(x, y, z), radius + 0.004, C.rubber, M.Rubber, Z.Trim);
    b.slot = M.Metal;
    b.tag = Z.Trim;
    b.push().translate(x, y, z + 0.001);
    b.geometry(new THREE.TorusGeometry(radius + 0.002, 0.0026, 8, 48), silver);
    b.pop();
    disc(b, key, x, y, z + 0.0015, radius, radius, M.DialMarks);
  }

  /** A round, flat-topped part: `axis` is the way it faces. */
  const round = (at: THREE.Vector3, axis: 'x' | 'y', r: number, deep: number, color: THREE.Color) => {
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.push().translate(at.x, at.y, at.z);
    if (axis === 'x') b.rotate(0, 0, Math.PI / 2);
    b.geometry(new THREE.CylinderGeometry(r, r, deep, 36), color);
    b.pop();
  };
  /** A tall air vent in its grey surround. */
  const vent = (x: number, y: number, z: number, w: number, h: number) => {
    part([x, y, z, w + 0.026, h + 0.026, 0.03], frame, 0.012);
    part([x, y, z + 0.0125, w, h, 0.008], C.rubber, 0.003);
    for (let i = 0; i < 6; i++)
      part([x, y + (i / 5 - 0.5) * (h - 0.024), z + 0.017, w - 0.006, 0.004, 0.007], pad);
    part([x, y, z + 0.021, 0.008, 0.012, 0.006], silver, 0.002);
  };
  /** A round knob facing the seats, ringed in chrome. */
  const knob = (x: number, y: number, z: number, r: number) => {
    b.rod(v(x, y, z - 0.01), v(x, y, z + 0.02), r, C.rubber, M.Rubber, Z.Trim);
    b.ring(x, y, z + 0.019, r - 0.002, 0.0022, silver, M.Metal, 'z', Z.Trim);
    b.block(x, y + r * 0.55, z + 0.0205, 0.0025, r * 0.6, 0.002, C.lamp, M.DialMarks, Z.Trim);
  };
  // Centre stack: the screen between two tall vents, the radio's controls under it, then the heater.
  part([0, 0.7, -0.672, 0.345, 0.205, 0.05], frame, 0.018);
  part([0, 0.7, -0.6535, 0.236, 0.19, 0.03], pad, 0.008);
  for (const s of sides) vent(s * 0.147, 0.705, -0.652, 0.044, 0.142);
  part([0, 0.732, -0.6375, 0.222, 0.118, 0.006], C.rubber, 0.0025);
  print(b, 'screen', 0, 0.732, -0.6342, 0.195, 0.104, Z.Trim, 1, M.DialMarks);
  for (const s of sides) knob(s * 0.09, 0.642, -0.648, 0.0165);
  for (const x of [-0.048, -0.024, 0, 0.024, 0.048]) {
    part([x, 0.642, -0.637, 0.021, 0.022, 0.006], C.rubber, 0.002);
    b.block(x, 0.642, -0.6338, 0.008, 0.002, 0.001, silver, M.DialMarks, Z.Trim);
  }
  part([0, 0.54, -0.682, 0.3, 0.13, 0.06], pad, 0.02);
  part([0, 0.55, -0.654, 0.262, 0.085, 0.008], C.rubber, 0.003);
  for (const s of sides) knob(s * 0.098, 0.553, -0.652, 0.021);
  part([0, 0.57, -0.649, 0.1, 0.022, 0.004], fascia, 0.0015);
  print(b, 'climate', 0, 0.57, -0.6465, 0.09, 0.016, Z.Trim, 1, M.DialMarks);
  for (const x of [-0.045, -0.015, 0.015, 0.045])
    part([x, 0.537, -0.649, 0.026, 0.018, 0.005], fascia, 0.002);
  for (const s of sides) vent(s * 0.725, 0.7, -0.67, 0.062, 0.1);
  // Light switch by the driver's door, and the stalks behind the wheel.
  knob(0.66, 0.588, -0.668, 0.019);
  addSteeringColumn(b, cabin);
  for (const [s, up] of [
    [-1, 0.02],
    [1, 0.02],
  ]) {
    const from = v(dx + s * 0.03, 0.69, -0.487),
      to = v(dx + s * 0.165, 0.71 + up, -0.462);
    b.rod(from, from.clone().lerp(to, 0.7), 0.006, C.rubber, M.Rubber, Z.Trim);
    b.rod(from.clone().lerp(to, 0.68), to, 0.0095, C.rubber, M.Rubber, Z.Trim);
  }
  // Brake and throttle.
  for (const [x, w, h] of [
    [0.31, 0.12, 0.06],
    [0.5, 0.055, 0.12],
  ]) {
    b.rod(v(x, 0.52, -0.84), v(x, floor + 0.18, -0.76), 0.009, C.chassis);
    part([x, floor + 0.17, -0.75, w, h, 0.015], pad, 0.004);
  }

  // Console: the selector in its leather boot, the four-wheel-drive knob, cup holders and the lidded box.
  part([0, 0.31, -0.29, 0.25, 0.18, 0.86], pad, 0.035);
  part([0, 0.4, -0.31, 0.215, 0.012, 0.72], fascia, 0.005);
  part([-0.012, 0.406, -0.45, 0.13, 0.008, 0.2], C.rubber, 0.0035);
  for (const [y, w, d] of [
    [0.418, 0.085, 0.11],
    [0.436, 0.066, 0.086],
    [0.452, 0.048, 0.064],
  ])
    part([-0.012, y, -0.45, w, 0.022, d], C.cloth, 0.01);
  b.rod(v(-0.012, 0.45, -0.45), v(-0.012, 0.51, -0.445), 0.0075, silver);
  part([-0.012, 0.535, -0.437, 0.046, 0.075, 0.056], C.rubber, 0.018);
  part([-0.012, 0.563, -0.428, 0.052, 0.034, 0.078], C.rubber, 0.016);
  b.rod(v(0.075, 0.4, -0.4), v(0.075, 0.424, -0.4), 0.02, C.rubber, M.Rubber, Z.Trim);
  b.ring(0.075, 0.4235, -0.4, 0.0185, 0.002, silver, M.Metal, 'y', Z.Trim);
  part([0.075, 0.427, -0.4, 0.006, 0.006, 0.03], silver, 0.002);
  for (const z of [-0.25, -0.155]) {
    round(v(-0.045, 0.403, z), 'y', 0.045, 0.01, frame);
    round(v(-0.045, 0.404, z), 'y', 0.041, 0.01, C.rubber);
  }
  part([0.075, 0.41, 0.03, 0.05, 0.02, 0.15], C.cloth, 0.009);
  part([0, 0.36, 0.26, 0.21, 0.24, 0.3], pad, 0.03);
  part([0, 0.485, 0.25, 0.215, 0.05, 0.33], C.cloth, 0.022);
  // Seat-belt buckles.
  for (const s of sides) {
    part([s * 0.13, 0.4, 0.13, 0.022, 0.1, 0.05], C.rubber, 0.008);
    part([s * 0.13, 0.452, 0.127, 0.014, 0.006, 0.03], C.red, 0.002);
  }

  // Front buckets with bolsters and headrests, and the bench behind.
  for (const x of [-0.39, 0.39]) {
    part([x, floor + 0.11, 0.04, 0.44, 0.18, 0.44], mat, 0.02);
    soft([x, floor + 0.27, 0.01, 0.5, 0.13, 0.52], C.cloth, 0.05);
    for (const s of sides) soft([x + s * 0.215, floor + 0.305, 0.01, 0.08, 0.1, 0.48], C.cloth, 0.035);
    b.seatBack(x, floor + 0.59, 0.31, 0.2);
    soft([0, 0, 0, 0.48, 0.6, 0.12], C.cloth, 0.05);
    for (const s of sides) soft([s * 0.21, -0.03, -0.03, 0.08, 0.5, 0.12], C.cloth, 0.035);
    for (const s of sides) b.rod(v(s * 0.06, 0.28, 0), v(s * 0.06, 0.37, 0), 0.006, silver);
    soft([0, 0.4, -0.005, 0.27, 0.15, 0.09], C.cloth, 0.04);
    b.pop();
  }
  part([0, 0.25, 0.72, 1.4, 0.24, 0.36], mat, 0.02);
  soft([0, 0.4, 0.7, 1.4, 0.13, 0.46], C.cloth, 0.05);
  b.seatBack(0, 0.69, 0.9, 0.1);
  soft([0, 0, 0, 1.4, 0.5, 0.1], C.cloth, 0.04);
  for (const x of [-0.2, 0.2]) part([x, 0, -0.051, 0.008, 0.46, 0.004], mat);
  for (const x of [-0.42, 0, 0.42]) soft([x, 0.29, -0.012, 0.25, 0.13, 0.08], C.cloth, 0.035);
  b.pop();

  for (const s of sides) {
    // Door cards: a cloth panel, an armrest with switches, a handle in its cup and a grab handle.
    for (const [z, long] of [
      [-0.38, 0.98],
      [0.56, 0.74],
    ]) {
      const front = z - long * 0.5;
      soft([s * 0.825, 0.44, z, 0.02, 0.6, long], C.trim, 0.01);
      part([s * 0.812, 0.7, z, 0.02, 0.07, long - 0.02], pad, 0.009);
      soft([s * 0.813, 0.6, z + 0.09, 0.012, 0.12, long * 0.66], C.cloth, 0.005);
      part([s * 0.785, 0.5, z + 0.04, 0.08, 0.05, long * 0.62], pad, 0.02);
      part([s * 0.782, 0.526, z - long * 0.13, 0.05, 0.006, long * 0.2], C.rubber, 0.002);
      for (const i of [-1, 1])
        part([s * 0.782, 0.531, z - long * (0.13 + i * 0.04), 0.016, 0.006, 0.03], fascia, 0.002);
      part([s * 0.811, 0.655, front + 0.19, 0.014, 0.075, 0.13], frame, 0.006);
      part([s * 0.803, 0.655, front + 0.195, 0.004, 0.056, 0.1], C.rubber, 0.0015);
      part([s * 0.797, 0.655, front + 0.21, 0.01, 0.045, 0.03], silver, 0.004);
      b.chain(
        [
          [0.803, 0.6, 0.17],
          [0.768, 0.57, 0.19],
          [0.757, 0.5, 0.2],
          [0.762, 0.42, 0.22],
          [0.803, 0.38, 0.25],
        ].map(([x, y, back]) => v(s * x, y, front + back)),
        0.012,
        frame,
        M.Rubber,
      );
      round(v(s * 0.808, 0.27, front + 0.22), 'x', 0.075, 0.014, C.rubber);
    }
    // Sun visors folded up against the lining.
    soft([s * 0.33, 1.183, -0.25, 0.36, 0.013, 0.14], C.liner, 0.005);
  }
  // The mirror with the camera behind it, and the round freshener hanging from it.
  b.rod(v(0, 1.2, -0.38), v(0, 1.13, -0.36), 0.007, pad, M.Rubber, Z.Trim);
  part([0, 1.165, -0.42, 0.11, 0.06, 0.06], pad, 0.015);
  part([0, 1.112, -0.35, 0.24, 0.06, 0.016], pad, 0.014);
  b.block(0, 1.112, -0.3405, 0.22, 0.045, 0.002, C.chrome, M.Mirror, Z.Trim);
  b.rod(v(0, 1.09, -0.36), v(0, 1.036, -0.36), 0.0015, C.liner, M.Fabric, Z.Trim);
  b.rod(v(0, 1.005, -0.3588), v(0, 1.005, -0.3612), 0.031, C.liner, M.Fabric, Z.Trim);
  disc(b, 'wax', 0, 1.005, -0.3625, 0.032, 0.032, M.Paint, Z.Trim, -1);
  disc(b, 'wax', 0, 1.005, -0.3575, 0.032, 0.032, M.Paint);
}
