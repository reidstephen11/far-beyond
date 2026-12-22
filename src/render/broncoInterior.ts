import * as THREE from 'three';
import { broncoCabin } from '../data/bronco';
import { broncoColors as C, print } from './broncoPaint';
import { BONNET, DOOR, DOOR_BACK, FLOOR, belt, gateZ, sideAt } from './broncoShape';
import { extrudeX, sideShape } from './bodyShapes';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];

/**
 * The cabin of a 1972 wagon: a white steel instrument panel under a black pad, one big round
 * speedometer in front of the driver on the left with a matching rev counter beside it, the
 * three-speed lever on the column, the transfer lever on the floor, two saddle vinyl buckets, and a
 * bare load floor behind them.
 */
export function addBroncoInterior(b: VehicleBuilder): void {
  const cabin = broncoCabin;
  const mat = new THREE.Color('#292724'),
    pad = new THREE.Color('#1F2122'),
    lining = new THREE.Color('#DDD8C6'),
    seam = C.vinyl.clone().multiplyScalar(0.72);
  const floor = 0.085;
  // Cab floor with its tunnel, the firewall, and the step up to the load floor.
  b.block(0, floor - 0.012, 0.06, 1.62, 0.024, 1.22, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.06, -0.28, 0.36, 0.16, 0.6, mat, M.Rubber, Z.Trim, 0.05);
  b.block(0, 0.44, BONNET - 0.02, 1.62, 0.7, 0.012, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.05, 0.672, 1.62, 0.13, 0.012, C.shade, M.Paint, Z.Trim);
  b.block(0, FLOOR - 0.008, 1.18, 0.68, 0.016, 1.02, C.shade, M.Paint, Z.Trim);
  b.block(0, FLOOR - 0.008, 1.795, 1.64, 0.016, 0.29, C.shade, M.Paint, Z.Trim);
  b.block(0, FLOOR - 0.022, 1.18, 0.7, 0.01, 1.02, C.well, M.Rubber, Z.Trim);
  b.block(0, FLOOR - 0.022, 1.79, 1.64, 0.01, 0.29, C.well, M.Rubber, Z.Trim);
  for (let i = -3; i <= 3; i++) b.block(i * 0.096, FLOOR, 1.25, 0.016, 0.005, 1.1, C.shade, M.Paint, Z.Trim);

  // The dash: a white panel tilted a little to the driver, and the black pad over it.
  const face = cabin.dialZ;
  extrudeX(
    b,
    sideShape([
      [-0.41, 0.822],
      [-0.33, 0.834, 0.02],
      [-0.262, 0.834, 0.02],
      [-0.262, 0.812, 0.008],
      [face - 0.004, 0.812],
      [face - 0.004, 0.62, 0.012],
      [face - 0.03, 0.595, 0.012],
      [-0.41, 0.595],
    ]),
    -0.765,
    0.765,
    pad,
    M.Rubber,
    Z.Trim,
    0.004,
  );
  b.block(-0.37, 0.716, face - 0.004, 0.66, 0.176, 0.014, lining, M.Paint, Z.Trim, 0.01);
  b.block(0.4, 0.772, face - 0.006, 0.7, 0.092, 0.06, pad, M.Rubber, Z.Trim, 0.025);
  b.block(0.4, 0.672, face - 0.002, 0.62, 0.096, 0.014, lining, M.Paint, Z.Trim, 0.008);
  b.block(0.4, 0.672, face + 0.007, 0.46, 0.078, 0.008, lining, M.Paint, Z.Trim, 0.006);
  b.block(0.4, 0.692, face + 0.014, 0.05, 0.016, 0.012, C.chrome, M.Metal, Z.Trim, 0.004);
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY;
    b.rod(v(x, y, face - 0.004), v(x, y, face + 0.0045), radius + 0.003, pad, M.Rubber, Z.Trim);
    print(b, key, x, y, face + 0.0055, 2 * radius * 0.98, 2 * radius * 0.98, Z.Trim);
    b.slot = M.Metal;
    b.push().translate(x, y, face + 0.0065);
    b.geometry(new THREE.TorusGeometry(radius, 0.0042, 8, 56), C.chrome);
    b.pop();
  }
  // Radio, its knobs, and the heater and light pulls along the bottom.
  b.block(-0.1, 0.705, face + 0.004, 0.142, 0.05, 0.01, pad, M.Rubber, Z.Trim, 0.004);
  print(b, 'radio', -0.1, 0.705, face + 0.0098, 0.096, 0.029, Z.Trim);
  for (const x of [-0.16, -0.04]) b.rod(v(x, 0.705, face), v(x, 0.705, face + 0.022), 0.0095, C.chrome);
  for (const x of [-0.14, -0.1, -0.06]) {
    b.rod(v(x, 0.652, face), v(x, 0.652, face + 0.02), 0.004, C.chrome);
    b.rod(v(x, 0.652, face + 0.016), v(x, 0.652, face + 0.024), 0.0095, pad, M.Rubber);
  }
  addSteeringColumn(b, cabin);
  // The gear lever on the right of the column.
  const wheel = cabin.steeringWheel,
    joint = v(wheel.centre.x, wheel.centre.y, wheel.centre.z).lerp(
      v(wheel.columnBase.x, wheel.columnBase.y, wheel.columnBase.z),
      0.3,
    );
  const knob = v(joint.x + 0.19, joint.y + 0.045, joint.z + 0.02);
  b.rod(joint, knob, 0.0055, C.chrome);
  b.slot = M.Rubber;
  b.push().translate(knob.x, knob.y, knob.z);
  b.geometry(new THREE.SphereGeometry(0.017, 14, 10), pad);
  b.pop();
  // Clutch, brake and throttle.
  for (const [x, w] of [
    [-0.53, 0.066],
    [-0.38, 0.076],
    [-0.25, 0.046],
  ]) {
    b.rod(v(x, 0.5, -0.5), v(x, floor + 0.15, -0.4), 0.008, C.frame);
    b.block(x, floor + 0.14, -0.395, w, 0.066, 0.014, mat, M.Rubber, Z.Trim, 0.004);
  }
  // The transfer lever, out of a boot on the tunnel.
  b.slot = M.Rubber;
  b.push().translate(0.02, floor + 0.165, -0.12);
  b.geometry(new THREE.CylinderGeometry(0.022, 0.058, 0.07, 16), pad);
  b.pop();
  b.rod(v(0.02, floor + 0.19, -0.12), v(-0.02, 0.52, -0.05), 0.0075, C.chrome);
  b.push().translate(-0.02, 0.527, -0.049);
  b.slot = M.Rubber;
  b.geometry(new THREE.SphereGeometry(0.021, 14, 10), pad);
  b.pop();

  // Two buckets on steel frames, with fluted middles.
  for (const s of sides) {
    const x = s * 0.4;
    for (const dx of [-0.17, 0.17])
      b.block(x + dx, floor + 0.075, 0.17, 0.03, 0.15, 0.36, C.frame, M.Metal, Z.Trim);
    b.block(x, floor + 0.215, 0.15, 0.5, 0.135, 0.49, C.vinyl, M.Fabric, Z.Trim, 0.05);
    b.block(x, floor + 0.286, 0.15, 0.3, 0.008, 0.4, C.vinyl, M.Fabric, Z.Trim);
    for (const dx of [-0.15, -0.075, 0, 0.075, 0.15])
      b.block(x + dx, floor + 0.2895, 0.15, 0.005, 0.004, 0.4, seam, M.Fabric, Z.Trim);
    b.seatBack(x, floor + 0.5, 0.425, 0.17);
    b.block(0, 0, 0, 0.48, 0.5, 0.12, C.vinyl, M.Fabric, Z.Trim, 0.05);
    for (const dx of [-0.13, -0.065, 0, 0.065, 0.13])
      b.block(dx, 0.02, -0.0595, 0.005, 0.38, 0.004, seam, M.Fabric, Z.Trim);
    b.pop();
  }

  for (const s of sides) {
    // Painted door inners with a vinyl card, an armrest, the winder and the latch handle.
    const x = 0.8,
      long = DOOR_BACK - DOOR - 0.04,
      middle = (DOOR + DOOR_BACK) / 2;
    b.block(s * x, 0.47, middle, 0.016, 0.59, long, C.paint, M.Paint, Z.Trim, 0.006);
    b.block(s * (x - 0.011), 0.46, middle, 0.012, 0.4, long - 0.16, C.vinyl, M.Fabric, Z.Trim, 0.005);
    b.block(s * (x - 0.05), 0.53, 0.17, 0.075, 0.045, 0.3, C.vinyl, M.Fabric, Z.Trim, 0.018);
    b.rod(v(s * (x - 0.012), 0.61, -0.12), v(s * (x - 0.036), 0.61, -0.12), 0.011, C.chrome);
    b.rod(v(s * (x - 0.036), 0.61, -0.12), v(s * (x - 0.036), 0.54, -0.08), 0.006, C.chrome);
    b.rod(v(s * (x - 0.036), 0.54, -0.08), v(s * (x - 0.066), 0.54, -0.08), 0.01, pad, M.Rubber);
    b.block(s * (x - 0.02), 0.61, 0.36, 0.014, 0.024, 0.1, C.chrome, M.Metal, Z.Trim, 0.006);
    // The top of the door and the inside of the rear panel, painted.
    const inner = (from: number, to: number, y: number, low: number, colour = C.paint) => {
      const at = Math.min(sideAt(0.7, from), sideAt(0.7, to)) - 0.03;
      b.block(s * at, (y + low) / 2, (from + to) / 2, 0.014, y - low, to - from, colour, M.Paint, Z.Trim);
    };
    inner(DOOR_BACK + 0.02, 0.72, belt(0.6) - 0.012, 0.1);
    inner(0.7, 1.66, belt(1.2) - 0.012, 0.46);
    inner(1.64, 1.9, belt(1.8) - 0.012, FLOOR);
    b.block(s * 0.79, 0.756, 1.24, 0.06, 0.008, 1.34, C.paint, M.Paint, Z.Trim);
    // Kick panels ahead of the doors.
    b.block(s * 0.81, 0.42, -0.5, 0.014, 0.66, 0.11, C.paint, M.Paint, Z.Trim);
    // Sun visors folded up against the headlining.
    b.block(s * 0.36, 1.288, 0.02, 0.4, 0.014, 0.15, lining, M.Fabric, Z.Trim, 0.006);
  }
  // The inside of the tailgate.
  b.block(0, 0.5, 1.944, 1.33, 0.48, 0.014, C.paint, M.Paint, Z.Trim, 0.005);
  // Headlining, the mirror on the top rail, and the bow over the seats.
  const back = gateZ(1.3) - 0.05,
    ahead = -0.1;
  b.block(0, 1.302, (ahead + back) / 2, 1.44, 0.01, back - ahead, lining, M.Fabric, Z.Trim);
  b.block(0, 1.29, DOOR_BACK, 1.44, 0.03, 0.05, C.roof, M.Paint, Z.Trim, 0.008);
  b.rod(v(0, 1.28, -0.11), v(0, 1.222, -0.075), 0.007, C.chrome);
  b.block(0, 1.205, -0.066, 0.21, 0.054, 0.016, pad, M.Rubber, Z.Trim, 0.01);
  b.block(0, 1.205, -0.0572, 0.194, 0.04, 0.002, C.chrome, M.Mirror, Z.Trim);
}
