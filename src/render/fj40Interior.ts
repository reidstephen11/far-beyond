import * as THREE from 'three';
import { fj40Cabin } from '../data/vehicles';
import { extrudeX, sideShape } from './bodyShapes';
import { jerryCan } from './bodyKit';
import { fj40Colors as C, faces, printOn } from './fj40Paint';
import * as S from './fj40Shape';
import { along, steps } from './fj40Front';
import { closed, lay, lining, rounded, type Line } from './measuredPanels';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];
const FLOOR = 0.156,
  LOAD = 0.232;

/** A flat shape facing the driver, `z` at its back, with softened edges. */
function facing(
  b: VehicleBuilder,
  shape: THREE.Shape,
  z: number,
  depth: number,
  colour: THREE.Color,
  slot: number,
  bevel = 0.004,
): void {
  b.slot = slot as typeof b.slot;
  b.tag = Z.Trim;
  b.geometry(
    new THREE.ExtrudeGeometry(shape, {
      depth: depth - bevel,
      curveSegments: 10,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelOffset: -bevel,
      bevelSegments: 2,
      steps: 1,
    }).translate(0, 0, z),
    colour,
  );
}
const shapeOf = (line: Line) => new THREE.Shape(line.map(([x, y]) => new THREE.Vector2(x, y)));

/**
 * The painted steel dash with one shield-shaped cluster in front of the driver: a fan speedometer
 * over two small gauges, and a row of lamps below.
 */
function dash(b: VehicleBuilder): void {
  const face = fj40Cabin.dialZ - 0.006,
    dark = new THREE.Color('#1D1F1F');
  extrudeX(
    b,
    sideShape([
      [-0.252, 0.862],
      [-0.235, 0.862, 0.012],
      [face - 0.002, 0.846, 0.02],
      [face - 0.002, 0.612, 0.016],
      [face - 0.03, 0.592, 0.012],
      [-0.252, 0.592],
    ]),
    -0.67,
    0.67,
    C.paint,
    M.Paint,
    Z.Trim,
    0.004,
  );
  // The black crash pad along the top edge.
  b.block(0, 0.862, face - 0.008, 1.33, 0.03, 0.05, dark, M.Rubber, Z.Trim, 0.013);

  // The cluster: a bright rim standing off the dash, with a black panel sunk into it.
  const [cx] = [faces.speed[0]];
  const outline = rounded([
    [cx - 0.112, 0.868, 0.03],
    [cx - 0.146, 0.742, 0.03],
    [cx - 0.142, 0.652, 0.024],
    [cx + 0.142, 0.652, 0.024],
    [cx + 0.146, 0.742, 0.03],
    [cx + 0.112, 0.868, 0.03],
  ]);
  facing(b, shapeOf(outline), face, 0.008, C.steel, M.Metal);
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const [x, y, w, h] = faces[key],
      z = face + 0.0115;
    printOn(b, key, Z.Trim, (a, t) => v(x + (a - 0.5) * w, y + (t - 0.5) * h, z), 1, M.DialMarks);
    const r = key === 'speed' ? 0.034 : 0.014;
    const rim = rounded([
      [x - w / 2, y - h / 2, r * 0.6],
      [x + w / 2, y - h / 2, r * 0.6],
      [x + w / 2, y + h / 2, r],
      [x - w / 2, y + h / 2, r],
    ]);
    b.chain(
      lay(closed(rim), (u, y) => v(u, y, z)),
      0.0046,
      C.chrome,
      M.Metal,
      Z.Trim,
    );
  }
  // The needles' pivots are under small black covers.
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const d = fj40Cabin.dials[key];
    b.rod(v(d.x, d.y!, face + 0.011), v(d.x, d.y!, face + 0.0165), d.radius * 0.17, dark, M.Rubber, Z.Trim);
  }
  // Panel for the warning lamps.
  const L = fj40Cabin.lamps;
  b.block(
    (L.xs[0] + L.xs[6]) / 2,
    L.y,
    face + 0.002,
    L.xs[6] - L.xs[0] + 0.036,
    0.026,
    0.01,
    dark,
    M.Rubber,
    Z.Trim,
    0.004,
  );

  // Pull knobs either side of the cluster.
  for (const [x, y] of [
    [0.176, 0.802],
    [0.176, 0.748],
    [0.176, 0.694],
    [0.588, 0.802],
    [0.588, 0.748],
    [0.588, 0.694],
  ]) {
    b.rod(v(x, y, face), v(x, y, face + 0.004), 0.0145, C.chrome, M.Metal, Z.Trim);
    b.rod(v(x, y, face), v(x, y, face + 0.022), 0.0045, C.chrome, M.Metal, Z.Trim);
    b.rod(v(x, y, face + 0.018), v(x, y, face + 0.029), 0.0115, dark, M.Rubber, Z.Trim);
  }
  // Radio, ashtray and heater levers in the middle.
  b.block(0.03, 0.792, face + 0.003, 0.196, 0.058, 0.012, dark, M.Rubber, Z.Trim, 0.004);
  b.block(0.03, 0.796, face + 0.0098, 0.096, 0.024, 0.002, C.steel, M.Metal, Z.Trim);
  for (const dx of [-0.076, 0.076])
    b.rod(
      v(0.03 + dx, 0.792, face + 0.006),
      v(0.03 + dx, 0.792, face + 0.026),
      0.0105,
      C.chrome,
      M.Metal,
      Z.Trim,
    );
  b.block(0.03, 0.716, face + 0.002, 0.112, 0.044, 0.012, C.paint, M.Paint, Z.Trim, 0.004);
  b.block(0.03, 0.731, face + 0.011, 0.04, 0.008, 0.012, C.chrome, M.Metal, Z.Trim, 0.003);
  for (const y of [0.648, 0.67]) {
    b.block(0.03, y, face + 0.0005, 0.12, 0.007, 0.004, dark, M.Rubber, Z.Trim);
    b.block(
      0.03 + (y > 0.66 ? 0.03 : -0.02),
      y,
      face + 0.01,
      0.012,
      0.014,
      0.018,
      dark,
      M.Rubber,
      Z.Trim,
      0.004,
    );
  }
  // Glovebox with a turn catch, the passenger's grab bar and the data plate.
  const lid = rounded([
    [-0.575, 0.642, 0.018],
    [-0.235, 0.642, 0.018],
    [-0.235, 0.782, 0.018],
    [-0.575, 0.782, 0.018],
  ]);
  b.chain(
    lay(closed(lid), (x, y) => v(x, y, face - 0.0005)),
    0.003,
    dark,
    M.Rubber,
    Z.Trim,
  );
  facing(
    b,
    shapeOf(
      rounded([
        [-0.569, 0.648, 0.015],
        [-0.241, 0.648, 0.015],
        [-0.241, 0.776, 0.015],
        [-0.569, 0.776, 0.015],
      ]),
    ),
    face - 0.003,
    0.0085,
    C.paint,
    M.Paint,
  );
  b.rod(v(-0.405, 0.752, face + 0.004), v(-0.405, 0.752, face + 0.014), 0.0135, C.chrome, M.Metal, Z.Trim);
  b.block(-0.405, 0.752, face + 0.017, 0.007, 0.024, 0.008, C.chrome, M.Metal, Z.Trim);
  printOn(
    b,
    'data',
    Z.Roof,
    (a, t) => v(-0.15 + (a - 0.5) * 0.09, 0.716 + (t - 0.5) * 0.041, face + 0.0012),
    1,
  );
  b.chain(
    [
      v(-0.575, 0.818, face),
      v(-0.565, 0.822, face + 0.036),
      v(-0.245, 0.822, face + 0.036),
      v(-0.235, 0.818, face),
    ],
    0.0095,
    dark,
    M.Rubber,
    Z.Trim,
  );
  // The heater hangs under the middle of the dash.
  b.block(-0.02, 0.5, -0.32, 0.36, 0.17, 0.15, dark, M.Rubber, Z.Trim, 0.018);
  for (let i = -3; i <= 3; i++)
    b.block(-0.02 + i * 0.042, 0.5, -0.243, 0.026, 0.11, 0.004, C.frame, M.Metal, Z.Trim);
}

function controls(b: VehicleBuilder): void {
  const dark = new THREE.Color('#1D1F1F');
  addSteeringColumn(b, fj40Cabin);
  for (const [x, w] of [
    [0.24, 0.07],
    [0.36, 0.07],
    [0.49, 0.05],
  ]) {
    b.rod(v(x, 0.5, -0.38), v(x, FLOOR + 0.13, -0.27), 0.008, C.frame);
    b.block(x, FLOOR + 0.125, -0.264, w, 0.06, 0.014, dark, M.Rubber, Z.Trim, 0.004);
  }
  // The gear lever and the shorter transfer lever, each out of a rubber boot on the tunnel.
  const lever = (from: V3, to: V3, knob: number) => {
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.push().translate(from.x, from.y + 0.022, from.z);
    b.geometry(new THREE.CylinderGeometry(0.018, 0.052, 0.07, 18), dark);
    b.pop();
    b.rod(from, to, 0.0075, C.chrome);
    b.push().translate(to.x, to.y, to.z);
    b.slot = M.Rubber;
    b.geometry(new THREE.SphereGeometry(knob, 16, 12), dark);
    b.pop();
  };
  lever(v(0.03, FLOOR + 0.115, -0.11), v(0.07, 0.6, 0.06), 0.023);
  lever(v(-0.05, FLOOR + 0.115, -0.02), v(-0.06, 0.48, 0.09), 0.019);
}
type V3 = THREE.Vector3;

function floor(b: VehicleBuilder): void {
  // Rubber mat over the front floor, the tunnel, the sloping toe board and the firewall.
  b.block(0, FLOOR - 0.008, 0.12, 1.38, 0.016, 1.12, C.mat, M.Rubber, Z.Trim);
  b.block(0, FLOOR + 0.05, -0.06, 0.34, 0.15, 0.78, C.mat, M.Rubber, Z.Trim, 0.05);
  b.push()
    .translate(0, FLOOR + 0.095, -0.375)
    .rotate(0.62, 0, 0);
  b.block(0, 0, 0, 1.3, 0.27, 0.01, C.mat, M.Rubber, Z.Trim);
  b.pop();
  b.block(0, 0.39, -0.425, 1.3, 0.42, 0.012, C.mat, M.Rubber, Z.Trim);
  b.block(0, 0.67, -0.415, 1.02, 0.2, 0.012, C.mat, M.Rubber, Z.Trim);
  for (const s of sides) {
    // Kick panels beside the feet, up under the dash.
    b.push()
      .translate(s * (S.sideAt(0.4, -0.32) - 0.03), 0.38, -0.32)
      .rotate(0, s * 0.16, 0);
    b.block(0, 0, 0.012, 0.014, 0.46, 0.234, C.paint, M.Paint, Z.Trim);
    b.pop();
    b.block(s * 0.708, FLOOR - 0.008, 0.11, 0.06, 0.016, 1.1, C.paint, M.Paint, Z.Trim);
  }
  // The step up to the ribbed load floor, and the painted wheel boxes.
  b.block(0, (FLOOR + LOAD) / 2, 0.664, 1.44, LOAD - FLOOR + 0.01, 0.012, C.shade, M.Paint, Z.Trim);
  b.block(0, LOAD - 0.006, 1.275, 1.05, 0.012, 1.22, C.shade, M.Paint, Z.Trim);
  b.block(0, LOAD - 0.006, 1.74, 1.42, 0.012, 0.29, C.shade, M.Paint, Z.Trim);
  for (let i = -5; i <= 5; i++)
    b.block(i * 0.088, LOAD + 0.002, 1.28, 0.02, 0.006, 1.16, C.shade, M.Paint, Z.Trim);
  for (const s of sides) {
    b.block(s * 0.5275, 0.345, 1.15, 0.01, 0.23, 0.92, C.paint, M.Paint, Z.Trim, 0.004);
    b.block(s * 0.65, 0.46, 1.15, 0.255, 0.01, 0.92, C.paint, M.Paint, Z.Trim, 0.004);
    b.block(s * 0.645, 0.345, 0.691, 0.245, 0.23, 0.01, C.paint, M.Paint, Z.Trim);
    b.block(s * 0.645, 0.345, 1.609, 0.245, 0.23, 0.01, C.paint, M.Paint, Z.Trim);
  }
}

function seats(b: VehicleBuilder): void {
  const welt = C.vinyl.clone().multiplyScalar(0.66);
  // A bucket for the driver and a wider seat beside it; the fuel tank is the driver's seat base.
  for (const [x, w] of [
    [0.385, 0.48],
    [-0.35, 0.56],
  ]) {
    b.block(x, 0.25, 0.41, w - 0.05, 0.19, 0.42, C.frame, M.Metal, Z.Trim, 0.02);
    b.block(x, 0.402, 0.385, w, 0.125, 0.48, C.vinyl, M.Fabric, Z.Trim, 0.045);
    b.block(x, 0.4665, 0.375, w - 0.13, 0.006, 0.37, C.vinyl, M.Fabric, Z.Trim);
    const ribs = Math.round((w - 0.13) / 0.07);
    for (let i = 0; i <= ribs; i++)
      b.block(x + (i / ribs - 0.5) * (w - 0.13), 0.4685, 0.375, 0.005, 0.005, 0.37, welt, M.Fabric, Z.Trim);
    b.seatBack(x, 0.665, 0.652, 0.2);
    b.block(0, 0, 0, w - 0.01, 0.46, 0.1, C.vinyl, M.Fabric, Z.Trim, 0.042);
    for (let i = 0; i <= ribs; i++)
      b.block((i / ribs - 0.5) * (w - 0.13), 0.0, -0.0495, 0.005, 0.33, 0.005, welt, M.Fabric, Z.Trim);
    b.block(0, 0.166, -0.0495, w - 0.12, 0.005, 0.005, welt, M.Fabric, Z.Trim);
    b.pop();
  }
  // Two side-facing jump seats over the wheel boxes.
  for (const s of sides) {
    b.block(s * 0.605, 0.505, 1.15, 0.31, 0.075, 0.82, C.vinyl, M.Fabric, Z.Trim, 0.028);
    b.block(s * 0.738, 0.7, 1.15, 0.04, 0.17, 0.82, C.vinyl, M.Fabric, Z.Trim, 0.016);
    b.block(s * 0.605, 0.4665, 1.15, 0.24, 0.012, 0.76, C.frame, M.Metal, Z.Trim);
  }
}

function sidesInside(b: VehicleBuilder): void {
  const dark = new THREE.Color('#1D1F1F');
  for (const s of sides) {
    const at = (z: number, y: number, depth: number) => S.skin(s, -depth)(S.uAt(z), y);
    // A vinyl card on the painted door, with its winder, latch and pull.
    const card = rounded([
      [-0.1, 0.235, 0.05],
      [0.555, 0.235, 0.05],
      [0.555, 0.6, 0.03],
      [-0.1, 0.6, 0.03],
    ]).map(([z, y]): [number, number] => [S.uAt(z), y]);
    b.tag = Z.Trim;
    lining(b, s, card, S.skin(s), 0.036, C.vinyl, M.Fabric, [], 0.12);
    const turn = s * Math.atan2(S.sideAt(0.5, 0.4) - S.sideAt(0.5, 0), 0.4);
    const fitting = (z: number, y: number, depth: number, draw: () => void) => {
      const p = at(z, y, depth);
      b.push().translate(p.x, p.y, p.z).rotate(0, turn, 0);
      draw();
      b.pop();
    };
    fitting(0.06, 0.665, 0.036, () => {
      b.block(0, 0, 0, 0.01, 0.074, 0.074, C.chrome, M.Metal, Z.Trim, 0.003);
      b.rod(v(0, 0, 0), v(-s * 0.03, 0, 0), 0.011, C.chrome);
      b.rod(v(-s * 0.026, 0, 0), v(-s * 0.03, -0.078, 0.036), 0.0065, C.chrome);
      b.rod(v(-s * 0.028, -0.078, 0.036), v(-s * 0.062, -0.078, 0.036), 0.0105, dark, M.Rubber);
    });
    fitting(0.44, 0.665, 0.036, () => {
      b.block(0, 0, 0, 0.01, 0.05, 0.074, C.chrome, M.Metal, Z.Trim, 0.003);
      b.rod(v(-s * 0.014, 0, 0.012), v(-s * 0.026, 0.008, -0.07), 0.0065, C.chrome);
    });
    fitting(0.3, 0.55, 0.036, () =>
      b.block(-s * 0.022, 0, 0, 0.044, 0.036, 0.25, C.vinyl, M.Fabric, Z.Trim, 0.014),
    );
    // The tub's inner wall, painted, round to the back doors.
    const wall: Line = [
      ...along(S.DOOR_BACK + 0.02, 1.7, () => 0.622, 0.3),
      ...steps(6).map((t): [number, number] => [S.uCorner(t), 0.622]),
      [S.uTail(0.54), 0.622],
      [S.uTail(0.54), LOAD],
      ...steps(6).map((t): [number, number] => [S.uCorner(1 - t), LOAD]),
      ...along(1.7, S.DOOR_BACK + 0.02, () => LOAD, 0.3),
    ];
    lining(b, s, wall, S.skin(s), 0.026, C.paint, M.Paint, [], 0.16);
    // The ledge where the hardtop is bolted down.
    b.block(s * 0.752, 0.632, 1.16, 0.045, 0.012, 1.0, C.paint, M.Paint, Z.Trim, 0.004);
    // Sun visor against the top of the screen.
    b.push()
      .translate(s * 0.34, 1.352, -0.02)
      .rotate(0.12, 0, 0);
    b.block(0, 0, 0, 0.4, 0.016, 0.15, C.vinyl, M.Fabric, Z.Trim, 0.007);
    b.pop();
  }
  // Mirror hung from the screen's top rail.
  b.rod(v(0, 1.33, -0.13), v(0, 1.272, -0.095), 0.006, C.chrome);
  b.block(0, 1.255, -0.086, 0.2, 0.052, 0.016, dark, M.Rubber, Z.Trim, 0.01);
  b.block(0, 1.255, -0.0772, 0.184, 0.038, 0.002, C.chrome, M.Mirror, Z.Trim);
  // A jerry can strapped in behind the left wheel box.
  jerryCan(b, -0.4, LOAD + 0.237, 1.7, {
    colour: new THREE.Color('#5B6350'),
    zone: Z.Trim,
    width: 0.16,
    ribX: 0.08,
  });
}

export function addFj40Interior(b: VehicleBuilder): void {
  floor(b);
  dash(b);
  controls(b);
  seats(b);
  sidesInside(b);
}
