import * as THREE from 'three';
import { pradoCabin as cabin } from '../data/prado';
import { dialFace, pradoColors as C, print } from './pradoPaint';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];

/**
 * A right-hand-drive 120 Series cabin in dark grey and beige cloth: a hooded cluster of round dials, a tall
 * centre stack with its screen, the gated selector and low-range lever, and five seats. The owner's
 * photographs show only the outside, so the inside is a plain version of the factory one.
 */
export function addPradoInterior(b: VehicleBuilder): void {
  const mat = new THREE.Color('#2A2B2B'),
    pad = new THREE.Color('#25282A'),
    fascia = new THREE.Color('#3A3D3E'),
    silver = new THREE.Color('#8F9596');
  const floor = 0.13;
  const part = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: THREE.Color,
    r = 0,
  ) => b.block(x, y, z, w, h, d, color, M.Rubber, Z.Trim, r);
  const soft = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: THREE.Color,
    r = 0,
  ) => b.block(x, y, z, w, h, d, color, M.Fabric, Z.Trim, r);

  // Floor and tunnel, then the raised load floor between the wheel boxes.
  part(0, floor, 0.03, 1.7, 0.03, 1.84, mat);
  part(0, floor + 0.09, -0.15, 0.3, 0.17, 1.0, mat, 0.04);
  part(0, floor + 0.12, -0.8, 1.6, 0.26, 0.03, mat);
  part(0, 0.4, -0.84, 1.74, 0.58, 0.03, mat);
  part(0, 0.74, -0.86, 1.46, 0.14, 0.03, mat);
  for (const s of sides) part(s * 0.75, 0.755, -0.835, 0.12, 0.18, 0.02, mat);
  soft(0, 0.4, 1.55, 0.95, 0.03, 1.42, C.trim);
  part(0, 0.38, 1.55, 0.95, 0.012, 1.42, mat);
  part(0, 0.27, 0.86, 0.95, 0.28, 0.03, mat);
  for (const s of sides) soft(s * 0.7, 0.4, 2.08, 0.3, 0.03, 0.34, C.trim);

  // Dash: a deep padded top, the fascia, and the hood over the dials.
  part(0, 0.826, -0.735, 1.46, 0.05, 0.3, pad, 0.02);
  part(0, 0.765, -0.68, 1.54, 0.15, 0.16, pad, 0.03);
  part(0, 0.62, -0.68, 1.7, 0.17, 0.13, fascia, 0.03);
  part(0.4, 0.795, -0.61, 0.46, 0.15, 0.05, pad, 0.02);
  part(0.4, 0.88, -0.585, 0.47, 0.022, 0.12, pad, 0.01);
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY,
      z = cabin.dialZ;
    b.rod(v(x, y, z - 0.02), v(x, y, z), radius + 0.004, C.rubber, M.Rubber, Z.Trim);
    b.slot = M.Metal;
    b.tag = Z.Trim;
    b.push().translate(x, y, z + 0.001);
    b.geometry(new THREE.TorusGeometry(radius + 0.002, 0.0032, 8, 56), silver);
    b.pop();
    dialFace(b, key, x, y, z + 0.0015, radius);
  }
  // Centre stack: vents, screen, stereo and three heater knobs, in a silver frame.
  part(0, 0.68, -0.59, 0.33, 0.31, 0.06, silver, 0.02);
  part(0, 0.68, -0.584, 0.3, 0.285, 0.06, fascia, 0.016);
  for (const x of [-0.08, 0.08]) {
    part(x, 0.79, -0.552, 0.125, 0.045, 0.008, C.rubber, 0.003);
    for (const dy of [-0.012, 0, 0.012]) part(x, 0.79 + dy, -0.546, 0.115, 0.003, 0.006, pad);
  }
  part(0, 0.722, -0.552, 0.17, 0.075, 0.008, C.rubber, 0.003);
  print(b, 'screen', 0, 0.722, -0.5465, 0.13, 0.066, Z.Trim, 1, M.DialMarks);
  part(0, 0.65, -0.552, 0.2, 0.045, 0.008, C.rubber, 0.003);
  for (const x of [-0.08, 0.08]) b.rod(v(x, 0.65, -0.55), v(x, 0.65, -0.532), 0.011, silver);
  for (const x of [-0.075, 0, 0.075]) {
    b.rod(v(x, 0.587, -0.555), v(x, 0.587, -0.532), 0.021, pad, M.Rubber, Z.Trim);
    b.ring(x, 0.587, -0.533, 0.02, 0.002, silver, M.Metal, 'z', Z.Trim);
  }
  // Side vents, and the glovebox with its catch.
  for (const x of [-0.68, 0.68]) part(x, 0.79, -0.572, 0.11, 0.06, 0.02, C.rubber, 0.008);
  part(-0.42, 0.655, -0.6, 0.42, 0.16, 0.02, fascia, 0.012);
  part(-0.42, 0.7, -0.587, 0.08, 0.02, 0.01, silver, 0.004);
  addSteeringColumn(b, cabin);
  // Brake and throttle.
  for (const [x, w, h] of [
    [0.31, 0.12, 0.06],
    [0.5, 0.055, 0.12],
  ]) {
    b.rod(v(x, 0.56, -0.75), v(x, floor + 0.18, -0.67), 0.009, C.chassis);
    part(x, floor + 0.17, -0.66, w, h, 0.015, pad, 0.004);
  }

  // Console: the gated selector and the low-range lever, then the lidded box between the seats.
  part(0, 0.345, -0.28, 0.23, 0.16, 0.5, fascia, 0.03);
  part(0, 0.427, -0.31, 0.17, 0.008, 0.28, silver, 0.003);
  part(0, 0.43, -0.31, 0.155, 0.008, 0.265, C.rubber, 0.003);
  part(0, 0.41, 0.2, 0.2, 0.24, 0.4, pad, 0.03);
  for (const [x, z, top, r] of [
    [0.03, -0.33, 0.58, 0.024],
    [-0.04, -0.24, 0.51, 0.018],
  ]) {
    b.rod(v(x, 0.42, z), v(x, top, z + 0.02), 0.008, silver);
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.push().translate(x, top, z + 0.02);
    b.geometry(new THREE.SphereGeometry(r, 14, 10), pad);
    b.pop();
  }

  // Front buckets with bolsters and headrests, and the split bench behind.
  for (const x of [-0.39, 0.39]) {
    part(x, floor + 0.12, 0.09, 0.44, 0.2, 0.44, mat, 0.02);
    soft(x, floor + 0.3, 0.06, 0.5, 0.13, 0.52, C.cloth, 0.05);
    for (const s of sides) soft(x + s * 0.215, floor + 0.335, 0.06, 0.08, 0.1, 0.48, C.trim, 0.035);
    b.seatBack(x, floor + 0.63, 0.36, 0.2);
    soft(0, 0, 0, 0.48, 0.6, 0.12, C.cloth, 0.05);
    for (const s of sides) soft(s * 0.21, -0.03, -0.03, 0.08, 0.5, 0.12, C.trim, 0.035);
    for (const s of sides) b.rod(v(s * 0.06, 0.28, 0), v(s * 0.06, 0.37, 0), 0.006, silver);
    soft(0, 0.41, -0.005, 0.27, 0.16, 0.09, C.cloth, 0.04);
    b.pop();
  }
  part(0, 0.3, 0.8, 1.1, 0.24, 0.36, mat, 0.02);
  soft(0, 0.46, 0.8, 1.34, 0.13, 0.48, C.cloth, 0.05);
  b.seatBack(0, 0.76, 1.09, 0.2);
  soft(0, 0, 0, 1.3, 0.54, 0.12, C.cloth, 0.05);
  for (const x of [-0.18, 0.2]) part(x, 0, -0.061, 0.008, 0.5, 0.004, mat);
  for (const x of [-0.42, 0, 0.42]) soft(x, 0.35, 0, 0.25, 0.14, 0.09, C.cloth, 0.04);
  b.pop();

  for (const s of sides) {
    // Door cards with armrests, switches and pulls.
    for (const [z, long] of [
      [-0.29, 1.0],
      [0.62, 0.62],
    ]) {
      soft(s * 0.825, 0.48, z, 0.02, 0.56, long, C.trim, 0.01);
      soft(s * 0.812, 0.6, z, 0.012, 0.17, long - 0.12, C.cloth, 0.005);
      part(s * 0.785, 0.53, z + 0.04, 0.08, 0.05, long * 0.55, pad, 0.02);
      part(s * 0.8, 0.68, z - long * 0.28, 0.02, 0.03, 0.09, silver, 0.008);
    }
    soft(s * 0.825, 0.69, 1.42, 0.02, 0.3, 1.0, C.trim, 0.01);
    // Sun visors folded up against the lining, and a grab handle.
    soft(s * 0.33, 1.268, -0.2, 0.36, 0.013, 0.14, C.liner, 0.005);
  }
  b.rod(v(0, 1.262, -0.335), v(0, 1.21, -0.33), 0.007, pad, M.Rubber, Z.Trim);
  part(0, 1.195, -0.325, 0.24, 0.06, 0.016, pad, 0.014);
  b.block(0, 1.195, -0.3155, 0.22, 0.045, 0.002, C.chrome, M.Mirror, Z.Trim);
}
