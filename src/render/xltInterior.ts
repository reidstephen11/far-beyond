import * as THREE from 'three';
import { xltCabin as cabin } from '../data/xlt';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';
import { disc, print, xltColors as C } from './xltPaint';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];

/**
 * A right-hand-drive cabin in dark plastic with black seat covers, pale pillars and roof lining, as far as
 * they show through the glass in the photographs. The rest is a plain version of the factory one.
 */
export function addXltInterior(b: VehicleBuilder): void {
  const mat = new THREE.Color('#202224'),
    pad = new THREE.Color('#24272A'),
    fascia = new THREE.Color('#34383B'),
    silver = new THREE.Color('#949A9D');
  const floor = 0.09;
  type Size = [x: number, y: number, z: number, w: number, h: number, d: number];
  const part = (size: Size, color: THREE.Color, r = 0) => b.block(...size, color, M.Rubber, Z.Trim, r);
  const soft = (size: Size, color: THREE.Color, r = 0) => b.block(...size, color, M.Fabric, Z.Trim, r);

  // Floor, tunnel, firewall and the panel behind the back seat.
  part([0, floor, 0.06, 1.7, 0.03, 1.98], mat);
  part([0, floor + 0.09, -0.2, 0.3, 0.17, 1.1], mat, 0.04);
  part([0, 0.37, -0.93, 1.74, 0.6, 0.03], mat);
  part([0, 0.7, -0.955, 1.46, 0.13, 0.03], mat);
  for (const s of sides) part([s * 0.76, 0.715, -0.93, 0.14, 0.16, 0.02], mat);
  soft([0, 0.46, 1.03, 1.66, 0.78, 0.03], C.trim);

  // Dash: a deep padded top, the fascia, and the hood over the dials.
  part([0, 0.785, -0.83, 1.46, 0.05, 0.34], pad, 0.02);
  part([0, 0.725, -0.75, 1.62, 0.13, 0.17], pad, 0.03);
  part([0, 0.6, -0.74, 1.7, 0.15, 0.14], fascia, 0.03);
  part([0.38, 0.745, -0.652, 0.36, 0.15, 0.05], pad, 0.02);
  part([0.38, 0.829, -0.64, 0.38, 0.02, 0.12], pad, 0.01);
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY,
      z = cabin.dialZ;
    b.rod(v(x, y, z - 0.02), v(x, y, z), radius + 0.004, C.rubber, M.Rubber, Z.Trim);
    b.slot = M.Metal;
    b.tag = Z.Trim;
    b.push().translate(x, y, z + 0.001);
    b.geometry(new THREE.TorusGeometry(radius + 0.002, 0.0032, 8, 48), silver);
    b.pop();
    disc(b, key, x, y, z + 0.0015, radius, radius, M.DialMarks);
  }
  // Centre stack: screen between two tall vents, then the heater knobs.
  part([0, 0.665, -0.655, 0.4, 0.29, 0.06], silver, 0.02);
  part([0, 0.665, -0.649, 0.375, 0.27, 0.06], fascia, 0.016);
  part([0, 0.728, -0.617, 0.22, 0.125, 0.008], C.rubber, 0.003);
  print(b, 'screen', 0, 0.728, -0.6115, 0.195, 0.108, Z.Trim, 1, M.DialMarks);
  for (const s of sides) {
    part([s * 0.147, 0.73, -0.616, 0.052, 0.12, 0.008], C.rubber, 0.003);
    for (const dy of [-0.036, -0.012, 0.012, 0.036])
      part([s * 0.147, 0.73 + dy, -0.61, 0.045, 0.004, 0.006], pad);
  }
  part([0, 0.64, -0.617, 0.25, 0.026, 0.008], C.rubber, 0.003);
  for (const x of [-0.095, 0, 0.095]) {
    b.rod(v(x, 0.585, -0.62), v(x, 0.585, -0.597), 0.022, pad, M.Rubber, Z.Trim);
    b.ring(x, 0.585, -0.598, 0.021, 0.002, silver, M.Metal, 'z', Z.Trim);
  }
  for (const x of [-0.72, 0.72]) part([x, 0.75, -0.658, 0.1, 0.07, 0.02], C.rubber, 0.008);
  part([-0.44, 0.63, -0.662, 0.42, 0.15, 0.02], fascia, 0.012);
  part([-0.44, 0.672, -0.65, 0.08, 0.02, 0.01], silver, 0.004);
  addSteeringColumn(b, cabin);
  // Brake and throttle.
  for (const [x, w, h] of [
    [0.31, 0.12, 0.06],
    [0.5, 0.055, 0.12],
  ]) {
    b.rod(v(x, 0.52, -0.84), v(x, floor + 0.18, -0.76), 0.009, C.chassis);
    part([x, floor + 0.17, -0.75, w, h, 0.015], pad, 0.004);
  }

  // Console: the selector in its gate, the four-wheel-drive knob and the lidded box between the seats.
  part([0, 0.32, -0.36, 0.23, 0.17, 0.52], fascia, 0.03);
  part([0, 0.407, -0.39, 0.17, 0.008, 0.28], silver, 0.003);
  part([0, 0.41, -0.39, 0.155, 0.008, 0.265], C.rubber, 0.003);
  part([0, 0.385, 0.12, 0.2, 0.24, 0.4], pad, 0.03);
  b.rod(v(0.02, 0.4, -0.42), v(0.02, 0.53, -0.4), 0.008, silver);
  part([0.02, 0.54, -0.4, 0.045, 0.06, 0.05], pad, 0.018);
  b.rod(v(-0.045, 0.412, -0.31), v(-0.045, 0.43, -0.31), 0.022, silver);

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
    // Door cards with armrests, switches and pulls.
    for (const [z, long] of [
      [-0.38, 0.98],
      [0.56, 0.74],
    ]) {
      soft([s * 0.825, 0.44, z, 0.02, 0.6, long], C.trim, 0.01);
      part([s * 0.785, 0.5, z + 0.04, 0.08, 0.05, long * 0.55], pad, 0.02);
      part([s * 0.8, 0.65, z - long * 0.28, 0.02, 0.03, 0.09], silver, 0.008);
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
