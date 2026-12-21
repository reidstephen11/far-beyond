import * as THREE from 'three';
import { vehicles } from '../data/vehicles';
import { print, rangieColors as C } from './rangiePaint';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

/**
 * The early two-door's cabin: tan vinyl buckets in front and a split bench behind, a flat
 * black fascia with the square instrument binnacle in front of the right-hand driver, pendant
 * pedals, the tall gear lever and the transfer lever on the tunnel beside the transmission
 * handbrake, tan door trims, a headlining, and the load floor behind the bench.
 */
export function addRangieInterior(b: VehicleBuilder): void {
  const cabin = vehicles.rangie.cabin;
  const mat = new THREE.Color('#2A2623'),
    dash = new THREE.Color('#26282A'),
    metal = new THREE.Color('#8A8E86'),
    lining = new THREE.Color('#D8D2BE');
  const floor = 0.1;
  // Floor, the transmission tunnel and the toe board.
  b.block(0, floor, 0.1, 1.66, 0.03, 1.4, mat, M.Rubber, Z.Trim);
  // The load floor narrows between the rear wheelhouses rather than passing through the tyres.
  // Its wide part starts behind the wheelhouses (at z 1.8 its front edge showed as a tan line in
  // each rear opening). A step closes it to the cab floor, and a dark pan lies under it, so the
  // underside is not the carpet's colour (both there before v2.16).
  b.block(0, floor + 0.05, 1.325, 0.76, 0.03, 1.05, C.trim, M.Fabric, Z.Trim);
  b.block(0, floor + 0.05, 2.025, 1.66, 0.03, 0.35, C.trim, M.Fabric, Z.Trim);
  b.block(0, floor + 0.025, 0.8, 0.76, 0.05, 0.02, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.028, 1.325, 0.76, 0.01, 1.05, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.028, 2.025, 1.66, 0.01, 0.35, mat, M.Rubber, Z.Trim);
  b.block(0, floor + 0.05, 2.26, 1.5, 0.03, 0.13, C.trim, M.Fabric, Z.Trim);
  b.block(0.02, floor + 0.08, -0.3, 0.3, 0.15, 0.62, mat, M.Rubber, Z.Trim, 0.04);
  b.block(0, floor + 0.08, -0.6, 1.64, 0.16, 0.06, mat, M.Rubber, Z.Trim, 0.02);
  // Dash: a steel lower panel, the padded top under the screen, and the binnacle with the two
  // big dials in front of the driver.
  b.block(0, 0.5, -0.5, 1.64, 0.2, 0.14, dash, M.Paint, Z.Trim, 0.02);
  // Low charcoal shelf under the screen, with a hood over the instruments only.
  b.block(0, 0.815, -0.449, 1.46, 0.053, 0.088, dash, M.Rubber, Z.Trim, 0.018);
  b.block(0, 0.699, -0.476, 1.46, 0.212, 0.052, dash, M.Rubber, Z.Trim, 0.012);
  b.block(0, 0.789, -0.437, 1.44, 0.012, 0.031, C.vinyl, M.Fabric, Z.Trim, 0.004);
  b.block(0.4, 0.762, -0.432, 0.418, 0.244, 0.06, mat, M.Rubber, Z.Trim, 0.017);
  b.block(0.4, 0.88, -0.403, 0.431, 0.023, 0.094, dash, M.Rubber, Z.Trim, 0.011);
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key];
    const y = cabin.dialY,
      z = cabin.dialZ;
    b.block(x, y, z - 0.004, 2 * radius + 0.008, 2 * radius + 0.008, 0.013, dash, M.Rubber, Z.Trim, 0.005);
    print(b, key, x, y, z + 0.003, 2 * radius, 2 * radius, Z.Trim);
    b.slot = M.Metal;
    b.push().translate(x, y, z + 0.005);
    b.geometry(new THREE.TorusGeometry(radius, 0.003, 6, 56), C.steel);
    b.pop();
  }
  // Twin slatted vents flank the instrument binnacle.
  for (const x of [0.082, 0.692]) {
    const width = x > 0.5 ? 0.115 : 0.15;
    b.block(x, 0.82, -0.403, width, 0.041, 0.015, mat, M.Rubber, Z.Trim, 0.006);
    for (const dy of [-0.011, 0, 0.011])
      b.block(x, 0.82 + dy, -0.395, width - 0.01, 0.003, 0.008, metal, M.Metal, Z.Trim);
  }
  // Glovebox, radio and heater slides on the passenger side and in the middle.
  b.block(-0.46, 0.72, -0.448, 0.42, 0.14, 0.012, dash, M.Rubber, Z.Trim, 0.008);
  b.block(-0.46, 0.765, -0.44, 0.06, 0.014, 0.01, C.chrome, M.Metal, Z.Trim, 0.004);
  b.block(0.0, 0.75, -0.448, 0.19, 0.05, 0.012, mat, M.Rubber, Z.Trim, 0.006);
  print(b, 'radio', 0, 0.75, -0.44, 0.126, 0.03, Z.Trim);
  for (const x of [-0.08, 0.08]) {
    b.rod({ x, y: 0.75, z: -0.446 }, { x, y: 0.75, z: -0.426 }, 0.013, C.rubber, M.Rubber, Z.Trim);
    b.ring(x, 0.75, -0.427, 0.012, 0.002, C.chrome, M.Metal, 'z', Z.Trim);
  }
  b.block(0.0, 0.66, -0.448, 0.22, 0.05, 0.012, dash, M.Rubber, Z.Trim, 0.006);
  for (const x of [-0.07, 0.0, 0.07]) b.block(x, 0.665, -0.44, 0.012, 0.02, 0.012, metal, M.Metal, Z.Trim);
  addSteeringColumn(b, cabin);
  // Pendant clutch, brake and throttle.
  for (const [x, w] of [
    [0.25, 0.07],
    [0.39, 0.08],
    [0.53, 0.05],
  ]) {
    b.rod({ x, y: 0.55, z: -0.54 }, { x, y: floor + 0.16, z: -0.48 }, 0.009, metal);
    b.block(x, floor + 0.15, -0.47, w, 0.08, 0.015, mat, M.Rubber, Z.Trim);
  }
  // Two vinyl bucket seats on their frames, with headrests.
  for (const x of [-0.4, 0.4]) {
    b.block(x, floor + 0.12, 0.12, 0.46, 0.18, 0.42, mat, M.Rubber, Z.Trim, 0.02);
    b.block(x, floor + 0.27, 0.11, 0.52, 0.12, 0.52, C.vinyl, M.Fabric, Z.Trim, 0.045);
    b.seatBack(x, floor + 0.569, 0.385, 0.18);
    b.block(0, 0, 0, 0.5, 0.54, 0.12, C.vinyl, M.Fabric, Z.Trim, 0.04);
    b.block(0, 0.35, 0, 0.26, 0.16, 0.1, C.vinyl, M.Fabric, Z.Trim, 0.04);
    b.pop();
    for (const dx of [-0.1, 0, 0.1])
      b.block(x + dx, floor + 0.332, 0.11, 0.012, 0.006, 0.44, mat, M.Fabric, Z.Trim);
  }
  // The tall gear lever, the transfer lever beside it and the handbrake on the tunnel.
  for (const [x, top, z] of [
    [0.04, 0.62, -0.26],
    [-0.08, 0.5, -0.3],
  ]) {
    b.rod({ x, y: floor + 0.16, z: z - 0.14 }, { x, y: top, z }, 0.009, metal);
    b.slot = M.Rubber;
    b.push().translate(x, top, z);
    b.geometry(new THREE.SphereGeometry(0.026, 12, 8), mat);
    b.pop();
  }
  b.block(0, floor + 0.17, -0.4, 0.26, 0.04, 0.16, mat, M.Rubber, Z.Trim, 0.03);
  // A narrow pedestal between the tubs supports the wider bench above them.
  b.block(0, 0.315, 1.1, 0.74, 0.3, 0.42, mat, M.Rubber, Z.Trim, 0.02);
  b.block(0, 0.525, 1.09, 1.25, 0.12, 0.5, C.vinyl, M.Fabric, Z.Trim, 0.045);
  b.seatBack(0, 0.742, 1.258, 0.14);
  b.block(0, 0, 0, 1.25, 0.48, 0.12, C.vinyl, M.Fabric, Z.Trim, 0.04);
  b.pop();
  for (const side of [-1, 1]) {
    // Long door trims with an armrest, a pull and a window winder; the quarter trims behind.
    const x = side * 0.8;
    b.block(x, 0.43, 0.0, 0.02, 0.44, 1.1, C.trim, M.Fabric, Z.Trim, 0.01);
    b.block(x - side * 0.03, 0.56, 0.0, 0.05, 0.035, 0.3, C.vinyl, M.Rubber, Z.Trim, 0.012);
    b.rod({ x: x - side * 0.014, y: 0.6, z: -0.42 }, { x: x - side * 0.05, y: 0.6, z: -0.42 }, 0.007, metal);
    b.rod({ x: x - side * 0.05, y: 0.6, z: -0.42 }, { x: x - side * 0.05, y: 0.53, z: -0.38 }, 0.006, metal);
    b.block(x - side * 0.016, 0.62, 0.44, 0.012, 0.025, 0.08, C.chrome, M.Metal, Z.Trim, 0.005);
    // One quarter trim from the rear door to the tailgate, over the wheel box, in line with the
    // door trims. It starts above the wheelhouse's top (0.465 m); from 0.37 its corner showed tan
    // in the top of the rear opening. Until v2.56 it was two boards 1.5 cm apart in depth that
    // overlapped by 10 cm, so the rear one stood off the front one at the join.
    b.block(x, 0.575, 1.4, 0.02, 0.21, 1.6, C.trim, M.Fabric, Z.Trim, 0.01);
  }
  // Sun visors, the mirror and the headlining under the roof. The visors lie folded up against
  // the headlining from its front edge back (v2.56): at 1.17 and z -0.2 they hung over the top of
  // the screen in the driver's view as a deep panel.
  for (const x of [-0.4, 0.4]) b.block(x, 1.18, -0.135, 0.36, 0.012, 0.13, C.vinyl, M.Fabric, Z.Trim, 0.005);
  b.block(0, 1.14, -0.22, 0.2, 0.05, 0.015, mat, M.Rubber, Z.Trim, 0.012);
  b.block(0, 1.14, -0.2115, 0.18, 0.035, 0.002, C.chrome, M.Mirror, Z.Trim);
  b.block(0, 1.193, 0.8925, 1.4, 0.008, 2.125, lining, M.Fabric, Z.Trim);
  // A dark rail over the tailgate closes the corners behind the headlining.
  b.block(0, 1.2, 1.945, 1.36, 0.022, 0.05, mat, M.Rubber, Z.Trim, 0.004);
}
