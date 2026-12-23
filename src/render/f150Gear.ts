import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { cleanGeometry, continuousTube } from './bodyRefinement';
import { allTerrain31, bumper, fairlead, spin } from './broncoGear';
import { f150Colors as C, print } from './f150Paint';
import * as S from './f150Shape';
import type { Line } from './measuredPanels';
import { mirrorHead, stalk } from './mirrors';
import { mountSpare } from './spares';
import { buildStowedPair } from './stowedBoards';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Everything bolted to the F-150, in the game's own axes: the wheels are at z ±1.486.
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];
/** The tray floor's top, ribs included. */
const FLOOR = S.FLOOR + S.OFFSET.y + 0.008;

/** The chrome front bumper with its black strip and two guards, and the winch's fairlead between. */
function front(b: VehicleBuilder, tuning: VehicleTuning): void {
  const face = -2.258,
    y = 0.205;
  bumper(
    b,
    [
      [0, face],
      [0.35, face + 0.002],
      [0.65, face + 0.014],
      [0.82, face + 0.034],
      [0.92, face + 0.066],
      [0.955, face + 0.115],
    ],
    y,
    0.18,
    -1,
    Z.Front,
  );
  for (const s of sides) {
    // A rubber strip along its middle, and an upright guard with a rubber face.
    b.chain(
      [
        [0.155, 0],
        [0.35, 0.002],
        [0.65, 0.014],
        [0.82, 0.034],
        [0.9, 0.056],
      ].map(([x, z]) => v(s * x, y + 0.018, face + z - 0.004)),
      0.0115,
      C.rubber,
      M.Rubber,
      Z.Front,
    );
    b.block(s * 0.4, y + 0.012, face - 0.012, 0.075, 0.2, 0.05, C.chrome, M.Metal, Z.Front, 0.016);
    b.block(s * 0.4, y + 0.012, face - 0.036, 0.034, 0.17, 0.012, C.rubber, M.Rubber, Z.Front, 0.005);
    b.block(s * 0.34, 0.12, -2.13, 0.055, 0.12, 0.17, C.frame, M.Metal, Z.Trim, 0.006);
    b.rod(v(s * 0.34, 0.15, -2.1), v(s * 0.78, 0.205, face + 0.06), 0.012, C.frame);
  }
  // The winch's drum and motor sit on the rails behind it.
  b.rod(v(-0.15, 0.215, -2.15), v(0.15, 0.215, -2.15), 0.05, C.steel);
  for (const s of sides) b.rod(v(s * 0.15, 0.215, -2.15), v(s * 0.29, 0.215, -2.15), 0.062, C.frame);
  b.block(0, 0.145, -2.14, 0.68, 0.012, 0.16, C.frame, M.Metal, Z.Trim);
  fairlead(b, tuning.winchMount, face - 0.008);
}

/** The chrome step bumper with its ribbed tread and number plate, and the tow bar under it. */
function rear(b: VehicleBuilder, tuning: VehicleTuning): void {
  const face = 2.745;
  bumper(
    b,
    [
      [0, face],
      [0.5, face],
      [0.8, face - 0.004],
      [0.89, face - 0.022],
      [0.925, face - 0.075],
    ],
    0.155,
    0.145,
    1,
    Z.Rear,
  );
  b.block(0, 0.223, 2.68, 1.8, 0.012, 0.11, C.chrome, M.Metal, Z.Rear, 0.004);
  b.block(0, 0.2295, 2.685, 0.5, 0.005, 0.08, C.rubber, M.Rubber, Z.Rear);
  for (const s of sides) {
    b.block(s * 0.67, 0.2295, 2.685, 0.38, 0.005, 0.08, C.rubber, M.Rubber, Z.Rear);
    b.block(s * 0.4, 0.13, 2.62, 0.055, 0.1, 0.18, C.frame, M.Metal, Z.Trim, 0.006);
  }
  print(b, 'plate', 0, 0.156, face + 0.0045, 0.2, 0.0937, Z.Rear);
  const t = tuning.towPoint;
  b.block(0, 0.02, 2.6, 0.86, 0.06, 0.06, C.frame, M.Metal, Z.Rear, 0.006);
  for (const s of sides) {
    b.block(s * 0.4, 0.05, 2.6, 0.012, 0.12, 0.09, C.frame, M.Metal, Z.Trim);
    b.ring(s * 0.2, -0.022, 2.62, 0.022, 0.006, C.steel, M.Metal, 'z', Z.Rear);
  }
  b.block(
    t.x,
    t.y + 0.018,
    (2.59 + t.z) / 2,
    0.07,
    0.022,
    t.z - 2.59 + 0.05,
    C.frame,
    M.Metal,
    Z.Rear,
    0.006,
  );
  b.rod(v(t.x, t.y + 0.026, t.z), v(t.x, t.y + 0.07, t.z), 0.013, C.steel, M.Metal, Z.Rear);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(t.x, t.y + 0.09, t.z);
  b.geometry(new THREE.SphereGeometry(0.025, 16, 10), C.chrome);
  b.pop();
}

function underside(b: VehicleBuilder): void {
  const cast = C.steel.clone().multiplyScalar(0.55),
    dark = C.steel.clone().multiplyScalar(0.75);
  for (const s of sides) {
    // The rails step in between the front wheels and rise over both axles.
    const rail: [x: number, y: number, z: number][] = [
      [0.34, 0.12, -2.2],
      [0.34, 0.15, -1.8],
      [0.34, 0.15, -1.2],
      [0.4, 0.03, -0.75],
      [0.4, 0.03, 0.8],
      [0.4, 0.15, 1.15],
      [0.4, 0.15, 1.85],
      [0.4, 0.1, 2.3],
      [0.4, 0.1, 2.64],
    ];
    for (let i = 1; i < rail.length; i++) {
      const a = v(s * rail[i - 1][0], rail[i - 1][1], rail[i - 1][2]),
        c = v(s * rail[i][0], rail[i][1], rail[i][2]),
        m = a.clone().add(c).multiplyScalar(0.5),
        d = c.clone().sub(a);
      b.push().translate(m.x, m.y, m.z).rotate(-Math.atan2(d.y, d.z), Math.atan2(d.x, d.z), 0);
      b.block(0, 0, 0, 0.06, 0.13, d.length() + 0.02, C.frame, M.Metal, Z.Trim, 0.008);
      b.pop();
    }
    // Cab mounts and the inner sills.
    for (const z of [-0.62, 0.36])
      b.block(s * 0.64, 0.075, z, 0.46, 0.06, 0.06, C.frame, M.Metal, Z.Trim, 0.006);
    b.block(s * 0.9, 0.1, -0.12, 0.09, 0.05, 1.22, C.well, M.Metal, Z.Trim);
    b.block(s * 0.4, 0.29, 1.49, 0.06, 0.16, 1.94, C.well, M.Metal, Z.Trim);
    // Tray bearers, and the walls ahead of and behind each back tyre.
    b.block(s * 0.78, 0.2, 0.91, 0.32, 0.3, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.78, 0.22, 2.02, 0.32, 0.25, 0.012, C.well, M.Rubber, Z.Trim);
    // The same behind the front tyre, and the inner guard over its suspension.
    b.block(s * 0.67, 0.33, -0.88, 0.54, 0.5, 0.012, C.well, M.Rubber, Z.Trim);
    b.block(s * 0.406, 0.4, -1.44, 0.012, 0.4, 1.1, C.well, M.Rubber, Z.Trim);
  }
  for (const [z, y] of [
    [-1.95, 0.12],
    [-0.3, 0.02],
    [0.62, 0.02],
    [1.05, 0.13],
    [1.95, 0.15],
    [2.45, 0.1],
  ])
    b.block(0, y, z, 0.78, 0.06, 0.07, C.frame, M.Metal, Z.Trim, 0.008);
  for (const z of [0.6, 1.0, 1.9, 2.4]) b.block(0, 0.34, z, 1.0, 0.05, 0.06, C.well, M.Metal, Z.Trim);
  // Sump, bell housing, four-speed and the transfer case with its front output on the right.
  b.block(0, 0.14, -1.5, 0.34, 0.26, 0.74, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0, 0.1, -1.14), v(0, 0.1, -0.96), 0.19, cast);
  b.block(0, 0.07, -0.76, 0.25, 0.24, 0.42, cast, M.Metal, Z.Trim, 0.04);
  b.block(0.06, 0.0, -0.44, 0.36, 0.23, 0.22, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0.16, 0.0, -0.54), v(0.12, -0.09, -1.36), 0.025, C.steel);
  b.rod(v(0.05, 0.02, -0.34), v(0.05, -0.09, 1.36), 0.032, C.steel);
  // Fuel tanks: behind the cab on the left, and behind the axle.
  b.block(-0.66, 0.17, 0.66, 0.4, 0.22, 0.42, C.rubber, M.Metal, Z.Trim, 0.03);
  b.block(0, 0.12, 2.18, 0.68, 0.2, 0.4, C.rubber, M.Metal, Z.Trim, 0.03);
  // One exhaust, with its silencer on the right, out behind the back wheel.
  continuousTube(
    b,
    [
      v(0.28, 0.06, -1.15),
      v(0.29, -0.06, -0.85),
      v(0.29, -0.06, 0.55),
      v(0.3, 0.06, 0.95),
      v(0.3, 0.14, 1.25),
      v(0.3, 0.14, 1.7),
      v(0.46, 0.0, 1.98),
      v(0.72, 0.01, 2.1),
      v(0.87, 0.02, 2.3),
    ],
    0.027,
    C.steel,
    Z.Trim,
    M.Metal,
  );
  b.rod(v(0.29, -0.06, -0.1), v(0.29, -0.06, 0.45), 0.068, dark);
}

/** Square chrome mirrors on three-legged arms, and the whip aerial on the right guard. */
function fittings(b: VehicleBuilder): void {
  for (const s of sides) {
    const head = v(s * 1.075, 1.0, -0.6),
      root = v(s * 1.035, 0.965, -0.592);
    for (const [x, y, z] of [
      [0.9, 0.862, -0.7],
      [0.9, 0.862, -0.5],
      [0.955, 0.745, -0.6],
    ])
      stalk(b, [v(s * x, y, z), root], 0.0065, C.chrome);
    mirrorHead(b, s, head, 0.17, 0.2, 0.03, C.chrome, 0.12);
    // A bright shell over the housing's back.
    b.push()
      .translate(head.x, head.y, head.z)
      .rotate(0, -s * 0.12, 0);
    b.block(0, 0, -0.007, 0.175, 0.205, 0.024, C.chrome, M.Metal, Z.Trim, 0.01);
    b.pop();
  }
  const x = 0.83,
    z = -0.93,
    y = S.bonnet(x, z - S.OFFSET.z) + S.OFFSET.y;
  b.rod(v(x, y - 0.006, z), v(x, y + 0.02, z), 0.014, C.chrome, M.Metal, Z.Front);
  b.rod(v(x, y, z), v(x + 0.008, y + 0.78, z + 0.12), 0.0028, C.chrome, M.Metal, Z.Front);
}

export function addF150Gear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  front(b, tuning);
  rear(b, tuning);
  underside(b);
  fittings(b);
  // The spare stands across the tray behind the driver, clamped to a post.
  const p = v(-0.375, FLOOR + tuning.wheelRadius + 0.004, 0.72);
  b.tag = Z.Rear;
  mountSpare(b, wheel, p, 'back', C.rubber);
  const post: Line = [
    [FLOOR - 0.01, p.z - 0.165],
    [p.y + 0.02, p.z - 0.165],
  ];
  b.rod(v(p.x, ...post[0]), v(p.x, ...post[1]), 0.018, C.frame);
  b.rod(v(p.x, p.y, p.z - 0.165), v(p.x, p.y, p.z), 0.014, C.steel);
}

/** Two stacked pairs of recovery boards lying on the tray floor. */
export function buildF150Boards(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: 0.3,
    y: FLOOR,
    z: 1.42,
    zone: Z.Trim,
    ...(index === 0 ? { covered: true } : { below: 2 }),
  });
}

/**
 * Ford's plain steel wheel, white with eight oval vents, under a small bright hubcap with a red ring.
 * The tyre is the 1972 Bronco's 31 x 10.50 all-terrain.
 */
export function buildF150Wheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder(),
    white = new THREE.Color('#DDDFDB'),
    shadow = new THREE.Color('#1F2224');
  b.tag = Z.Trim;
  allTerrain31(b, tuning);
  // The rim: its lip, the drop inside it, and the disc in to the hubcap.
  const rim: Line = [
    [0.1965, 0.107],
    [0.1955, 0.1135],
    [0.191, 0.116],
    [0.186, 0.113],
    [0.181, 0.1],
    [0.177, 0.072],
    [0.17, 0.064],
    [0.158, 0.064],
    [0.148, 0.07],
    [0.128, 0.079],
    [0.106, 0.081],
    [0.09, 0.076],
    [0.07, 0.076],
  ];
  spin(b, rim, white, M.Paint, 56);
  for (let i = 0; i < 8; i++) {
    b.push().rotate(((i + 0.5) * Math.PI) / 4, 0, 0);
    b.block(0.0655, 0.1605, 0, 0.004, 0.017, 0.052, shadow, M.Fabric, Z.Trim, 0.002);
    b.pop();
  }
  const cap: Line = [
    [0.0965, 0.077],
    [0.0965, 0.087],
    [0.093, 0.093],
    [0.084, 0.101],
    [0.07, 0.1055],
    [0.056, 0.107],
    [0.054, 0.1055],
    [0.043, 0.1055],
    [0.041, 0.108],
    [0.024, 0.1115],
    [0, 0.1125],
  ];
  spin(b, cap, C.chrome, M.Metal, 48);
  spin(
    b,
    [
      [0.0537, 0.1064],
      [0.0433, 0.1064],
    ],
    C.red,
    M.Paint,
    40,
  );
  b.rod(v(0.09, 0.178, 0), v(0.113, 0.1735, 0), 0.0035, C.rubber, M.Rubber, Z.Trim);
  return cleanGeometry(b.build());
}
