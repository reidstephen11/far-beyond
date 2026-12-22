import * as THREE from 'three';
import { bigBroncoCabin as cabin } from '../data/bigBronco';
import { bigBroncoColors as C, printDial } from './bigBroncoPaint';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

const v = (x: number, y: number, z: number) => ({ x, y, z });

/**
 * A stripped left-hand-drive cab: bare black floor, Ford's square dash with a big white tacho, two high-backed
 * buckets with orange harnesses, the automatic's shifter and twin transfer levers on the tunnel.
 */
export function addBigBroncoInterior(b: VehicleBuilder): void {
  const mat = new THREE.Color('#232527'),
    dash = new THREE.Color('#1F2123'),
    metal = new THREE.Color('#8A8E86');
  const floor = 0.2;
  // Floor, tunnel, firewall and toe board.
  b.block(0, floor, 0.0, 1.84, 0.03, 1.28, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.1, -0.02, 0.36, 0.2, 1.2, mat, M.Rubber, Z.Trim, 0.05);
  b.block(0, 0.58, -0.69, 1.68, 0.74, 0.03, mat, M.Rubber, Z.Trim);
  b.push()
    .translate(0, floor + 0.1, -0.62)
    .rotate(-0.7, 0, 0);
  b.block(0, 0, 0, 1.68, 0.02, 0.26, mat, M.Rubber, Z.Trim);
  b.pop();
  // Dash: a padded top under the screen, the flat Ford fascia, and its bright-edged panels.
  b.block(0, 1.022, -0.568, 1.52, 0.05, 0.262, dash, M.Rubber, Z.Trim, 0.02);
  b.block(0, 0.91, -0.5, 1.6, 0.22, 0.14, dash, M.Rubber, Z.Trim, 0.02);
  b.block(0, 0.76, -0.51, 1.6, 0.14, 0.12, dash, M.Rubber, Z.Trim, 0.02);
  for (const [x, w] of [
    [-0.43, 0.56],
    [0.45, 0.6],
  ]) {
    b.block(x, 0.9, -0.428, w, 0.18, 0.006, C.chrome, M.Metal, Z.Trim);
    b.block(x, 0.9, -0.4255, w - 0.014, 0.166, 0.006, mat, M.Rubber, Z.Trim);
  }
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY,
      z = cabin.dialZ;
    b.rod(v(x, y, z - 0.03), v(x, y, z), radius + 0.006, dash, M.Rubber, Z.Trim);
    printDial(b, key, x, y, z + 0.003, radius);
    b.slot = M.Metal;
    b.push().translate(x, y, z + 0.006);
    b.geometry(new THREE.TorusGeometry(radius, key === 'rpm' ? 0.006 : 0.004, 8, 56), C.chrome);
    b.pop();
  }
  // Shift light on the tacho, a row of covered switches and a grab bar for the passenger.
  b.rod(v(-0.318, 1.0, -0.42), v(-0.318, 1.0, -0.37), 0.014, C.chrome, M.Metal, Z.Trim);
  b.rod(v(-0.318, 1.0, -0.37), v(-0.318, 1.0, -0.366), 0.012, C.red, M.Paint, Z.Trim);
  for (let i = 0; i < 6; i++) {
    b.block(-0.1 + i * 0.045, 0.9, -0.42, 0.03, 0.05, 0.016, metal, M.Metal, Z.Trim, 0.004);
    b.block(-0.1 + i * 0.045, 0.908, -0.408, 0.014, 0.026, 0.018, C.red, M.Paint, Z.Trim);
  }
  b.rod(v(0.27, 0.95, -0.385), v(0.63, 0.95, -0.385), 0.013, C.bar, M.Metal, Z.Trim);
  for (const x of [0.27, 0.63]) b.rod(v(x, 0.95, -0.43), v(x, 0.95, -0.385), 0.013, C.bar, M.Metal, Z.Trim);
  addSteeringColumn(b, cabin);
  // Brake and throttle.
  for (const [x, w] of [
    [-0.45, 0.13],
    [-0.27, 0.06],
  ]) {
    b.rod(v(x, 0.7, -0.56), v(x, floor + 0.2, -0.5), 0.009, metal);
    b.block(x, floor + 0.19, -0.49, w, 0.08, 0.015, mat, M.Rubber, Z.Trim, 0.004);
  }
  // Floor shifter with a T-handle, and one transfer lever for each axle.
  b.block(0, floor + 0.24, -0.12, 0.13, 0.08, 0.3, C.bar, M.Metal, Z.Trim, 0.012);
  b.rod(v(0, floor + 0.26, -0.12), v(0, 0.74, -0.15), 0.01, C.chrome, M.Metal, Z.Trim);
  b.rod(v(-0.05, 0.74, -0.15), v(0.05, 0.74, -0.15), 0.013, mat, M.Rubber, Z.Trim);
  for (const x of [0.09, 0.14]) {
    b.rod(v(x, floor + 0.18, -0.3), v(x, 0.66, -0.2), 0.008, metal);
    b.slot = M.Rubber;
    b.push().translate(x, 0.66, -0.2);
    b.geometry(new THREE.SphereGeometry(0.022, 12, 8), mat);
    b.pop();
  }
  for (const x of [-0.42, 0.42]) {
    b.block(x, floor + 0.14, 0.18, 0.44, 0.24, 0.4, mat, M.Rubber, Z.Trim, 0.02);
    b.block(x, floor + 0.32, 0.16, 0.5, 0.14, 0.5, C.seat, M.Fabric, Z.Trim, 0.05);
    for (const dx of [-0.225, 0.225])
      b.block(x + dx, floor + 0.37, 0.16, 0.07, 0.13, 0.48, C.seat, M.Fabric, Z.Trim, 0.03);
    b.seatBack(x, floor + 0.67, 0.39, 0.12);
    b.block(0, 0, 0, 0.46, 0.6, 0.1, C.seat, M.Fabric, Z.Trim, 0.045);
    b.block(0, 0.32, 0, 0.3, 0.2, 0.09, C.seat, M.Fabric, Z.Trim, 0.04);
    for (const dx of [-0.215, 0.215])
      b.block(dx, -0.02, -0.05, 0.06, 0.5, 0.1, C.seat, M.Fabric, Z.Trim, 0.028);
    // Shoulder and lap belts.
    for (const dx of [-0.09, 0.09])
      b.block(dx, -0.02, -0.055, 0.045, 0.5, 0.008, C.harness, M.Fabric, Z.Trim);
    b.pop();
    b.block(x, floor + 0.398, 0.24, 0.4, 0.008, 0.045, C.harness, M.Fabric, Z.Trim);
    b.block(x, floor + 0.404, 0.24, 0.07, 0.014, 0.06, metal, M.Metal, Z.Trim, 0.004);
  }
  // Rear hoop inside the cab, with the harness bar between its legs.
  for (const s of [-1, 1]) {
    b.rod(v(s * 0.74, floor, 0.55), v(s * 0.76, 0.96, 0.55), 0.022, C.bar, M.Metal, Z.Trim);
    b.rod(v(s * 0.76, 0.96, 0.55), v(s * 0.625, 1.38, 0.4), 0.022, C.bar, M.Metal, Z.Trim);
    // Door trims with a strap and a winder.
    b.block(s * 0.9, 0.62, -0.05, 0.02, 0.32, 0.9, C.liner, M.Fabric, Z.Trim, 0.01);
    b.block(s * 0.875, 0.76, 0.02, 0.05, 0.035, 0.32, mat, M.Rubber, Z.Trim, 0.012);
    b.rod(v(s * 0.885, 0.7, -0.33), v(s * 0.85, 0.7, -0.33), 0.007, metal);
    b.rod(v(s * 0.85, 0.7, -0.33), v(s * 0.85, 0.77, -0.3), 0.006, metal);
  }
  b.rod(v(-0.75, 0.98, 0.548), v(0.75, 0.98, 0.548), 0.02, C.bar, M.Metal, Z.Trim);
  b.rod(v(-0.625, 1.38, 0.4), v(0.625, 1.38, 0.4), 0.022, C.bar, M.Metal, Z.Trim);
  // Mirror under the top of the screen.
  b.block(0, 1.355, -0.41, 0.24, 0.055, 0.015, mat, M.Rubber, Z.Trim, 0.012);
  b.block(0, 1.355, -0.4015, 0.22, 0.04, 0.002, C.chrome, M.Mirror, Z.Trim);
}
