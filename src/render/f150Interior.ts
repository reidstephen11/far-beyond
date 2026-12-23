import * as THREE from 'three';
import { f150Cabin as cabin } from '../data/f150';
import { f150Colors as C, print } from './f150Paint';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];

/**
 * The 1977 cab, left-hand drive, in the game's own axes: Ford's flat dash with two bright-edged black
 * panels, a blue bench with cloth down the middle, and the gear and transfer levers on the floor.
 */
export function addF150Interior(b: VehicleBuilder): void {
  const mat = new THREE.Color('#232930'),
    pad = new THREE.Color('#1C1F22'),
    lining = new THREE.Color('#A9B3B8'),
    seam = C.cloth.clone().multiplyScalar(0.72);
  const floor = 0.13;
  const ball = (p: THREE.Vector3, r: number) => {
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.push().translate(p.x, p.y, p.z);
    b.geometry(new THREE.SphereGeometry(r, 14, 10), pad);
    b.pop();
  };
  // Floor, tunnel, firewall and toe board.
  b.block(0, floor, -0.2, 1.84, 0.03, 1.34, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.07, -0.35, 0.38, 0.17, 0.85, mat, M.Rubber, Z.Trim, 0.05);
  b.block(0, 0.51, -0.85, 1.68, 0.74, 0.03, mat, M.Rubber, Z.Trim);
  b.push()
    .translate(0, floor + 0.1, -0.78)
    .rotate(-0.7, 0, 0);
  b.block(0, 0, 0, 1.68, 0.02, 0.26, mat, M.Rubber, Z.Trim);
  b.pop();
  // The dash: a padded top under the screen, the fascia, and its two panels.
  b.block(0, 0.95, -0.728, 1.52, 0.05, 0.262, pad, M.Rubber, Z.Trim, 0.02);
  b.block(0, 0.84, -0.66, 1.6, 0.2, 0.14, pad, M.Rubber, Z.Trim, 0.02);
  b.block(0, 0.7, -0.675, 1.6, 0.12, 0.12, C.vinyl, M.Rubber, Z.Trim, 0.02);
  for (const [x, w] of [
    [-0.43, 0.6],
    [0.42, 0.7],
  ]) {
    b.block(x, 0.836, -0.588, w, 0.176, 0.006, C.chrome, M.Metal, Z.Trim, 0.003);
    b.block(x, 0.836, -0.5855, w - 0.014, 0.162, 0.006, pad, M.Rubber, Z.Trim, 0.003);
  }
  // Square pods with round faces, like the originals.
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY,
      z = cabin.dialZ,
      wide = 2 * radius + 0.014;
    b.block(x, y, z - 0.012, wide, wide, 0.022, C.argent, M.Metal, Z.Trim, 0.008);
    b.block(x, y, z - 0.0105, wide - 0.007, wide - 0.007, 0.022, pad, M.Rubber, Z.Trim, 0.007);
    print(b, key, x, y, z + 0.0015, 2 * radius * 0.98, 2 * radius * 0.98, Z.Trim, 1, M.DialMarks);
  }
  // Radio, heater slides and the glovebox catch on the passenger's side.
  b.block(0.17, 0.875, -0.58, 0.19, 0.06, 0.012, C.chrome, M.Metal, Z.Trim, 0.004);
  print(b, 'radio', 0.17, 0.875, -0.5732, 0.115, 0.039, Z.Trim);
  for (const x of [0.092, 0.248]) b.rod(v(x, 0.875, -0.575), v(x, 0.875, -0.553), 0.011, C.chrome);
  for (const y of [0.8, 0.778]) {
    b.block(0.17, y, -0.5815, 0.15, 0.005, 0.004, C.argent, M.Metal, Z.Trim);
    b.block(y > 0.79 ? 0.14 : 0.2, y, -0.574, 0.014, 0.014, 0.016, C.argent, M.Metal, Z.Trim, 0.003);
  }
  b.block(0.54, 0.836, -0.581, 0.34, 0.1, 0.006, pad, M.Rubber, Z.Trim, 0.003);
  b.rod(v(0.54, 0.868, -0.58), v(0.54, 0.868, -0.568), 0.013, C.chrome);
  addSteeringColumn(b, cabin);
  // Clutch, brake and throttle.
  for (const [x, w] of [
    [-0.57, 0.075],
    [-0.42, 0.085],
    [-0.27, 0.05],
  ]) {
    b.rod(v(x, 0.62, -0.72), v(x, floor + 0.17, -0.65), 0.009, C.frame);
    b.block(x, floor + 0.16, -0.645, w, 0.07, 0.015, pad, M.Rubber, Z.Trim, 0.004);
  }
  // The four-speed's long cranked lever out of its boot, and the shorter transfer lever beside it.
  for (const [foot, bend, top, r] of [
    [v(-0.02, 0.3, -0.42), v(-0.02, 0.48, -0.44), v(-0.05, 0.69, -0.29), 0.026],
    [v(0.11, 0.29, -0.36), v(0.11, 0.42, -0.36), v(0.13, 0.58, -0.28), 0.021],
  ] as const) {
    b.slot = M.Rubber;
    b.push().translate(foot.x, foot.y, foot.z);
    b.geometry(new THREE.CylinderGeometry(0.02, 0.062, 0.07, 14), pad);
    b.pop();
    b.chain([foot, bend, top], 0.0085, C.chrome, M.Metal, Z.Trim);
    ball(top, r);
  }
  // The bench: vinyl ends and edges with a fluted cloth middle, on a dark base.
  b.block(0, floor + 0.13, 0.02, 1.4, 0.23, 0.42, mat, M.Rubber, Z.Trim, 0.02);
  b.block(0, floor + 0.3, 0.0, 1.5, 0.15, 0.54, C.vinyl, M.Fabric, Z.Trim, 0.055);
  b.block(0, floor + 0.374, 0.0, 1.28, 0.012, 0.42, C.cloth, M.Fabric, Z.Trim, 0.005);
  b.seatBack(0, floor + 0.61, 0.27, 0.14);
  b.block(0, 0, 0, 1.5, 0.55, 0.13, C.vinyl, M.Fabric, Z.Trim, 0.055);
  b.block(0, 0.0, -0.063, 1.28, 0.42, 0.012, C.cloth, M.Fabric, Z.Trim, 0.005);
  for (let i = -8; i <= 8; i++) b.block(i * 0.075, 0, -0.0692, 0.005, 0.41, 0.004, seam, M.Fabric, Z.Trim);
  b.pop();
  for (let i = -8; i <= 8; i++)
    b.block(i * 0.075, floor + 0.3805, 0.0, 0.005, 0.004, 0.41, seam, M.Fabric, Z.Trim);
  for (const s of sides) {
    // Door cards with an armrest, winder and latch.
    b.block(s * 0.9, 0.55, -0.21, 0.02, 0.32, 0.86, C.vinyl, M.Fabric, Z.Trim, 0.01);
    b.block(s * 0.87, 0.62, -0.08, 0.065, 0.045, 0.32, C.vinyl, M.Fabric, Z.Trim, 0.016);
    b.rod(v(s * 0.892, 0.69, -0.45), v(s * 0.862, 0.69, -0.45), 0.011, C.chrome);
    b.rod(v(s * 0.862, 0.69, -0.45), v(s * 0.862, 0.62, -0.42), 0.006, C.chrome);
    b.rod(v(s * 0.862, 0.62, -0.42), v(s * 0.834, 0.62, -0.42), 0.01, pad, M.Rubber);
    b.block(s * 0.885, 0.72, -0.17, 0.014, 0.024, 0.1, C.chrome, M.Metal, Z.Trim, 0.006);
    // Sun visors folded up against the lining.
    b.block(s * 0.36, 1.34, -0.47, 0.4, 0.014, 0.15, lining, M.Fabric, Z.Trim, 0.006);
  }
  // The mirror, under the top of the screen.
  b.rod(v(0, 1.355, -0.585), v(0, 1.3, -0.565), 0.007, C.chrome);
  b.block(0, 1.285, -0.56, 0.24, 0.055, 0.015, pad, M.Rubber, Z.Trim, 0.012);
  b.block(0, 1.285, -0.5515, 0.22, 0.04, 0.002, C.chrome, M.Mirror, Z.Trim);
}
