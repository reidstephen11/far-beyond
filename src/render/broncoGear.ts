import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry, continuousTube } from './bodyRefinement';
import { broncoColors as C } from './broncoPaint';
import { FLOOR, crown } from './broncoShape';
import { curve, quilt, type Line } from './measuredPanels';
import { mirrorHead, stalk } from './mirrors';
import { mountSpare } from './spares';
import { buildStowedPair } from './stowedBoards';
import {
  BodyZone as Z,
  VehicleBuilder,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];
/** Half the distance between the chassis rails: they clear the tyres at full lock with the axle crossed up. */
const RAIL = 0.285;

/**
 * A chrome pressing with a rolled rib along its top and bottom edges: the front and rear bumpers.
 * `plan` runs from the middle to the end, and `out` is -1 for the front of the truck.
 */
export function bumper(
  b: VehicleBuilder,
  plan: Line,
  y: number,
  height: number,
  out: number,
  zone: number,
): void {
  const path = curve(plan),
    h = height / 2;
  const profile = [
    [h - 0.004, -0.05],
    [h, -0.042],
    [h, -0.006],
    [h - 0.003, 0.004],
    [h - 0.011, 0.0085],
    [h - 0.02, 0.005],
    [h - 0.026, 0],
    [0, 0.0015],
    [-h + 0.026, 0],
    [-h + 0.02, 0.005],
    [-h + 0.011, 0.0085],
    [-h + 0.003, 0.004],
    [-h, -0.006],
    [-h, -0.042],
    [-h + 0.004, -0.05],
  ];
  b.tag = zone;
  for (const s of sides) {
    const at = (i: number, dy: number, by: number) => {
      const [ax, az] = path[Math.max(0, i - 1)],
        [cx, cz] = path[Math.min(path.length - 1, i + 1)],
        l = Math.hypot(cx - ax, cz - az),
        [x, z] = path[i];
      // Square to the plan, away from the truck. The two halves meet flat in the middle.
      const nx = i ? (-out * (cz - az)) / l : 0,
        nz = i ? (out * (cx - ax)) / l : out;
      return v(s * (x + nx * by), y + dy, z + nz * by);
    };
    const row = (dy: number, by: number) => path.map((_, i) => at(i, dy, by));
    quilt(
      b,
      profile.map(([dy, by]) => row(dy, by)),
      -s * out,
      C.chrome,
      M.Metal,
    );
    // Its unpolished back.
    press(
      b,
      [row(h - 0.004, -0.05), row(h - 0.03, -0.006), row(-h + 0.03, -0.006), row(-h + 0.004, -0.05)],
      v(0, 0, -out),
      C.steel,
      M.Metal,
    );
    // The rolled end.
    const last = path.length - 1;
    b.chain(
      profile.map(([dy, by]) => at(last, dy, by)),
      0.004,
      C.chrome,
      M.Metal,
      zone,
    );
  }
}

/** The factory front bumper and its two upright guards, with the winch behind and its fairlead between. */
function front(b: VehicleBuilder, tuning: VehicleTuning): void {
  const face = -1.884;
  bumper(
    b,
    [
      [0, face],
      [0.3, face + 0.001],
      [0.55, face + 0.009],
      [0.72, face + 0.028],
      [0.82, face + 0.054],
      [0.868, face + 0.088],
    ],
    0.224,
    0.15,
    -1,
    Z.Front,
  );
  for (const s of sides) {
    // A guard: a rounded chrome tube bent back over the bumper at both ends.
    continuousTube(
      b,
      [
        [0.318, face + 0.034],
        [0.314, face - 0.012],
        [0.29, face - 0.03],
        [0.158, face - 0.03],
        [0.134, face - 0.012],
        [0.13, face + 0.034],
      ].map(([y, z]) => v(s * 0.235, y, z)),
      0.021,
      C.chrome,
      Z.Front,
      M.Metal,
    );
    // Brackets back to the rails.
    b.block(s * RAIL, 0.2, -1.8, 0.05, 0.11, 0.12, C.frame, M.Metal, Z.Trim, 0.006);
    b.rod(v(s * RAIL, 0.19, -1.76), v(s * 0.7, 0.215, face + 0.05), 0.012, C.frame);
  }
  // The winch: its drum and motor sit on the rails behind the bumper.
  b.rod(v(-0.13, 0.225, -1.79), v(0.13, 0.225, -1.79), 0.05, C.steel);
  for (const s of sides) b.rod(v(s * 0.13, 0.225, -1.79), v(s * 0.25, 0.225, -1.79), 0.062, C.frame);
  b.block(0, 0.155, -1.79, 0.56, 0.012, 0.15, C.frame, M.Metal, Z.Trim);
  fairlead(b, tuning.winchMount, face - 0.006);
}

/** A roller fairlead on a bumper's face at z `plate`, with the cable's red hook against it at `m`. */
export function fairlead(b: VehicleBuilder, m: THREE.Vector3Like, plate: number): void {
  b.block(m.x, m.y, plate, 0.25, 0.086, 0.016, C.frame, M.Metal, Z.Front, 0.006);
  b.block(m.x, m.y, plate - 0.0085, 0.17, 0.046, 0.003, C.rubber, M.Rubber, Z.Front);
  for (const s of sides) {
    b.rod(
      v(m.x + s * 0.092, m.y - 0.04, plate - 0.024),
      v(m.x + s * 0.092, m.y + 0.04, plate - 0.024),
      0.012,
      C.steel,
    );
    b.rod(
      v(m.x - 0.082, m.y + s * 0.03, plate - 0.021),
      v(m.x + 0.082, m.y + s * 0.03, plate - 0.021),
      0.0105,
      C.steel,
    );
    b.block(m.x + s * 0.113, m.y, plate - 0.016, 0.014, 0.086, 0.034, C.frame, M.Metal, Z.Front, 0.004);
  }
  // The cable's red hook against the rollers.
  b.rod(v(m.x, m.y, plate), v(m.x, m.y, m.z + 0.008), 0.006, C.steel, M.Metal, Z.Front);
  b.block(m.x, m.y, m.z + 0.006, 0.022, 0.022, 0.022, C.red, M.Paint, Z.Front, 0.004);
  continuousTube(
    b,
    [
      [0, -0.004],
      [-0.02, -0.024],
      [-0.016, -0.047],
      [0.01, -0.05],
      [0.02, -0.027],
    ].map(([dx, dy]) => v(m.x + dx, m.y + dy, m.z)),
    0.0075,
    C.red,
    Z.Front,
    M.Paint,
  );
}

/** The rear bumper, and the tow bar bolted under it. */
function rear(b: VehicleBuilder, tuning: VehicleTuning): void {
  bumper(
    b,
    [
      [0, 2.052],
      [0.4, 2.051],
      [0.7, 2.044],
      [0.8, 2.034],
      [0.858, 2.004],
      [0.878, 1.945],
    ],
    0.148,
    0.106,
    1,
    Z.Rear,
  );
  for (const s of sides) b.block(s * RAIL, 0.14, 1.96, 0.05, 0.07, 0.14, C.frame, M.Metal, Z.Trim, 0.006);
  const t = tuning.towPoint;
  b.block(0, 0.012, 1.93, 0.64, 0.06, 0.06, C.frame, M.Metal, Z.Rear, 0.006);
  for (const s of sides) {
    b.block(s * RAIL, 0.045, 1.93, 0.012, 0.12, 0.09, C.frame, M.Metal, Z.Trim);
    b.ring(s * 0.2, -0.028, 1.95, 0.022, 0.006, C.steel, M.Metal, 'z', Z.Rear);
  }
  b.block(
    t.x,
    t.y + 0.018,
    (1.92 + t.z) / 2,
    0.07,
    0.022,
    t.z - 1.92 + 0.05,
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

/** The inner guards and wheelhouses, which close the body round each tyre. */
function wheelhouses(b: VehicleBuilder): void {
  const dark = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    b.block(x, y, z, w, h, d, C.well, M.Rubber, Z.Trim);
  for (const s of sides) {
    // In front: the inner guard beside the engine, its top, and the walls ahead and behind.
    dark(s * 0.292, 0.27, -1.16, 0.012, 0.56, 1.12);
    dark(s * 0.555, 0.545, -1.152, 0.53, 0.012, 1.1);
    dark(s * 0.545, 0.4, -1.705, 0.51, 0.3, 0.012);
    dark(s * 0.555, 0.3, -0.606, 0.525, 0.49, 0.012);
    // Behind: the wheelhouse stands up into the load space, painted on the inside.
    dark(s * 0.346, 0.315, 1.18, 0.012, 0.3, 0.94);
    dark(s * 0.595, 0.462, 1.18, 0.51, 0.012, 0.94);
    dark(s * 0.582, 0.265, 0.716, 0.476, 0.4, 0.012);
    dark(s * 0.582, 0.265, 1.644, 0.476, 0.4, 0.012);
    b.block(s * 0.336, 0.32, 1.18, 0.008, 0.3, 0.956, C.shade, M.Paint, Z.Trim);
    b.block(s * 0.594, 0.472, 1.18, 0.524, 0.008, 0.956, C.shade, M.Paint, Z.Trim);
    b.block(s * 0.58, 0.32, 0.706, 0.49, 0.3, 0.008, C.shade, M.Paint, Z.Trim);
    b.block(s * 0.58, 0.32, 1.654, 0.49, 0.3, 0.008, C.shade, M.Paint, Z.Trim);
  }
  // The splash panel under the nose, and the radiator's shell behind the grille.
  dark(0, 0.31, -1.75, 1.42, 0.012, 0.1);
  dark(0, 0.4, -1.68, 0.6, 0.42, 0.05);
  // The engine bay's dark top, under the bonnet.
  dark(0, 0.6, -1.12, 1.4, 0.012, 1.14);
}

function underside(b: VehicleBuilder): void {
  // The rails rise over both axles.
  for (const s of sides) {
    const rail: Line = [
      [-1.82, 0.15],
      [-1.52, 0.13],
      [-0.86, 0.12],
      [-0.62, -0.01],
      [0.56, -0.01],
      [0.8, 0.1],
      [1.5, 0.1],
      [1.95, 0.085],
    ];
    for (let i = 1; i < rail.length; i++) {
      const [z0, y0] = rail[i - 1],
        [z1, y1] = rail[i];
      b.push()
        .translate(s * RAIL, (y0 + y1) / 2, (z0 + z1) / 2)
        .rotate(-Math.atan2(y1 - y0, z1 - z0), 0, 0);
      b.block(0, 0, 0, 0.055, 0.11, Math.hypot(z1 - z0, y1 - y0) + 0.02, C.frame, M.Metal, Z.Trim, 0.008);
      b.pop();
    }
    // The body's mounts, outriggers and sill.
    for (const z of [-0.5, 0.45])
      b.block(s * 0.58, 0.015, z, 0.46, 0.06, 0.05, C.frame, M.Metal, Z.Trim, 0.006);
    b.block(s * 0.79, 0.065, 0.05, 0.07, 0.03, 1.28, C.well, M.Metal, Z.Trim);
    // The leaf springs' front and rear hangers.
    for (const z of [0.7, 1.64])
      b.block(s * 0.4, 0.07, z, 0.23, 0.045, 0.05, C.frame, M.Metal, Z.Trim, 0.006);
  }
  for (const [z, y] of [
    [-1.6, 0.13],
    [-0.42, -0.03],
    [0.42, -0.03],
    [1.42, 0.12],
  ])
    b.block(0, y, z, 2 * RAIL, 0.06, 0.07, C.frame, M.Metal, Z.Trim, 0.008);
  // Sump, bell housing, three-speed box, and the transfer case with its offset front output.
  const cast = C.steel.clone().multiplyScalar(0.55);
  b.block(0, 0.12, -1.05, 0.3, 0.24, 0.72, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0, 0.08, -0.72), v(0, 0.08, -0.55), 0.17, cast);
  b.block(0, 0.06, -0.38, 0.24, 0.21, 0.36, cast, M.Metal, Z.Trim, 0.04);
  b.block(0.05, 0.005, -0.12, 0.34, 0.2, 0.2, cast, M.Metal, Z.Trim, 0.04);
  // Propeller shafts to both axles.
  b.rod(v(0.1, 0.01, -0.22), v(0.08, -0.09, -1.0), 0.024, C.steel);
  b.rod(v(0.06, 0.02, -0.02), v(0.08, -0.09, 1.0), 0.028, C.steel);
  // The main tank behind the axle and the auxiliary tank under the driver's seat.
  b.block(-0.04, 0.02, 1.74, 0.56, 0.15, 0.32, C.rubber, M.Metal, Z.Trim, 0.03);
  b.block(-0.62, 0.03, 0.28, 0.34, 0.12, 0.44, C.rubber, M.Metal, Z.Trim, 0.03);
  // One exhaust: both banks join, then a silencer on the right and the pipe up over the axle.
  const pipe = [
    v(0.24, 0.05, -0.72),
    v(0.25, -0.075, -0.5),
    v(0.25, -0.075, 0.42),
    v(0.27, 0.0, 0.78),
    v(0.27, 0.075, 1.0),
    v(0.27, 0.075, 1.36),
    v(0.34, 0.0, 1.6),
    v(0.6, 0.0, 1.76),
    v(0.66, -0.01, 2.0),
  ];
  continuousTube(b, pipe, 0.024, C.steel, Z.Trim, M.Metal);
  b.rod(v(0.25, -0.075, -0.18), v(0.25, -0.075, 0.3), 0.062, C.steel.clone().multiplyScalar(0.75));
}

/** Rectangular chrome mirrors on the doors and the whip aerial on the left guard. */
function fittings(b: VehicleBuilder): void {
  for (const s of sides) {
    const foot = v(s * 0.806, 0.79, -0.13),
      head = v(s * 0.985, 0.918, -0.17);
    b.block(foot.x - s * 0.004, foot.y, foot.z, 0.05, 0.014, 0.075, C.chrome, M.Metal, Z.Sides, 0.006);
    stalk(b, [foot, v(s * 0.862, 0.846, -0.15), head], 0.0065, C.chrome);
    mirrorHead(b, s, head, 0.185, 0.125, 0.034, C.chrome, 0.12);
    // A bright shell over the housing's back.
    b.push()
      .translate(head.x, head.y, head.z)
      .rotate(0, -s * 0.12, 0);
    b.block(0, 0, -0.008, 0.189, 0.129, 0.026, C.chrome, M.Metal, Z.Trim, 0.011);
    b.pop();
  }
  const z = -0.66,
    y = crown(z);
  b.rod(v(-0.775, y - 0.008, z), v(-0.775, y + 0.018, z), 0.014, C.chrome, M.Metal, Z.Front);
  b.rod(v(-0.775, y, z), v(-0.782, y + 0.78, z + 0.12), 0.0028, C.chrome, M.Metal, Z.Front);
  b.rod(v(-0.782, y + 0.774, z + 0.119), v(-0.782, y + 0.785, z + 0.1207), 0.005, C.chrome, M.Metal, Z.Front);
}

/** Behind the tailgate on the left, upright against its bracket, as in Ford's photograph. */
const spare = (tuning: VehicleTuning) => ({ x: -0.325, y: FLOOR + tuning.wheelRadius + 0.004, z: 1.755 });

export function addBroncoGear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  front(b, tuning);
  rear(b, tuning);
  wheelhouses(b);
  underside(b);
  fittings(b);
  const p = spare(tuning);
  b.tag = Z.Rear;
  mountSpare(b, wheel, p, 'back', C.rubber);
  // Its post on the load floor, with a clamp through the hub.
  b.rod(v(p.x, FLOOR, p.z - 0.17), v(p.x, p.y + 0.02, p.z - 0.17), 0.018, C.frame);
  b.rod(v(p.x, p.y, p.z - 0.17), v(p.x, p.y, p.z), 0.014, C.steel);
  b.rod(v(p.x, FLOOR, p.z - 0.42), v(p.x, p.y - 0.08, p.z - 0.17), 0.013, C.frame);
  b.block(p.x, FLOOR + 0.004, p.z - 0.3, 0.12, 0.008, 0.32, C.frame, M.Metal, Z.Trim);
}

/** Two stacked pairs of recovery boards lying on the load floor beside the spare. */
export function buildBroncoBoards(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: 0.166,
    y: FLOOR,
    z: 1.27,
    zone: Z.Trim,
    ...(index === 0 ? { covered: true } : { below: 2 }),
  });
}

// --- Wheel ----------------------------------------------------------------------------------------

/** Draws a turned part of a wheel: `profile` is radius against distance out from its middle. */
export function spin(
  b: VehicleBuilder,
  profile: [number, number][],
  color: THREE.Color,
  slot: VehicleMaterialId,
  steps = 56,
): void {
  b.slot = slot;
  b.push().rotate(0, 0, -Math.PI / 2);
  b.geometry(
    new THREE.LatheGeometry(
      profile.map(([radius, x]) => new THREE.Vector2(radius, x)),
      steps,
    ),
    color,
  );
  b.pop();
}

/** A 31 x 10.50 all-terrain with the thin white stripe of the original tyres. */
export function allTerrain31(b: VehicleBuilder, tuning: VehicleTuning): void {
  const r = tuning.wheelRadius,
    half = tuning.wheelWidth / 2;
  const tyre = new THREE.Color('#1B1D1F'),
    lug = new THREE.Color('#232527'),
    white = new THREE.Color('#E9E7DE');
  b.tag = Z.Trim;
  const wall: [number, number][] = [
    [0.19, half - 0.024],
    [0.2, half - 0.0135],
    [0.221, half - 0.0065],
    [0.252, half - 0.0015],
    [0.29, half - 0.001],
    [0.325, half - 0.006],
    [0.352, half - 0.014],
    [0.371, half - 0.026],
    [r - 0.0125, half - 0.041],
    [r - 0.0105, 0.05],
  ];
  spin(
    b,
    [...wall.map(([radius, x]): [number, number] => [radius, -x]), ...[...wall].reverse()],
    tyre,
    M.Rubber,
  );
  spin(
    b,
    [
      [0.244, half - 0.0024],
      [0.2425, half - 0.0017],
      [0.232, half - 0.0033],
      [0.221, half - 0.0052],
      [0.2195, half - 0.006],
    ],
    white,
    M.Rubber,
  );
  for (const [radius, x] of [
    [0.262, half - 0.001],
    [0.318, half - 0.0045],
  ])
    for (const s of sides) b.ring(s * x, 0, 0, radius, 0.0016, lug, M.Rubber, 'x');
  // Tread: two rows of angled blocks down the middle, and square ones on each shoulder.
  const count = 34;
  b.slot = M.Rubber;
  for (let i = 0; i < count; i++)
    for (const s of sides) {
      b.push().rotate(((i + (s > 0 ? 0.5 : 0)) * 2 * Math.PI) / count, 0, 0);
      b.push()
        .translate(s * 0.024, r - 0.0085, 0)
        .rotate(0, s * 0.38, 0);
      b.box(0.041, 0.015, 0.05, lug);
      b.pop();
      b.push()
        .translate(s * 0.066, r - 0.0092, 0.018)
        .rotate(0, -s * 0.28, -s * 0.05);
      b.box(0.036, 0.015, 0.047, lug);
      b.pop();
      b.push()
        .translate(s * 0.103, r - 0.0165, 0.002)
        .rotate(0, 0, -s * 0.36);
      b.box(0.036, 0.018, i % 2 ? 0.052 : 0.044, lug);
      b.pop();
      b.push()
        .translate(s * (half - 0.0165), r - 0.0385, 0.002)
        .rotate(0, 0, -s * 1.12);
      b.box(0.022, 0.009, i % 2 ? 0.036 : 0.028, lug);
      b.pop();
      b.pop();
    }
}

/**
 * Ford's bright sport wheel cover on a 15 x 8 steel wheel: a dished ring with a band of fine fins,
 * eight ribs, a cone with eight grooves, and a red centre. The tyre is a 31 x 10.50 all-terrain with
 * the thin white stripe of the original.
 */
export function buildBroncoWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder(),
    shadow = new THREE.Color('#2B2E30');
  b.tag = Z.Trim;
  allTerrain31(b, tuning);
  // The cover: its rolled outer edge, the dish, the finned band, and the cone in to the centre.
  const cover: [number, number][] = [
    [0.1965, 0.107],
    [0.1955, 0.1135],
    [0.19, 0.117],
    [0.184, 0.115],
    [0.175, 0.106],
    [0.164, 0.1],
    [0.158, 0.0975],
    [0.1555, 0.0935],
    [0.129, 0.0935],
    [0.127, 0.099],
    [0.123, 0.101],
    [0.09, 0.1135],
    [0.066, 0.12],
    [0.0635, 0.1225],
    [0.058, 0.1235],
    [0.0565, 0.1215],
    [0.037, 0.1215],
    [0.0355, 0.125],
    [0.026, 0.1265],
    [0.024, 0.1245],
    [0, 0.127],
  ];
  spin(b, cover, C.chrome, M.Metal, 64);
  const fins = 96;
  for (let i = 0; i < fins; i++) {
    const rib = i % 12 === 0;
    b.push().rotate((i * 2 * Math.PI) / fins, 0, 0);
    if (rib) b.block(0.0965, 0.1425, 0, 0.012, 0.032, 0.013, C.chrome, M.Metal, Z.Trim, 0.004);
    else if (i % 12 !== 1 && i % 12 !== 11)
      b.block(0.0938, 0.1422, 0, 0.0014, 0.0235, 0.0036, shadow, M.Fabric, Z.Trim);
    b.pop();
  }
  // Eight grooves down the cone, each with a bright rim.
  const slope = Math.atan2(0.0125, 0.033);
  for (let i = 0; i < 8; i++) {
    b.push()
      .rotate(((i + 0.5) * Math.PI) / 4, 0, 0)
      .translate(0.1082, 0.1005, 0)
      .rotate(0, 0, slope);
    b.block(0, 0, 0, 0.007, 0.044, 0.0155, C.chrome, M.Metal, Z.Trim, 0.003);
    b.block(0.0034, 0, 0, 0.0014, 0.037, 0.0085, shadow, M.Fabric, Z.Trim, 0.0004);
    b.pop();
  }
  spin(
    b,
    [
      [0.0562, 0.1222],
      [0.0375, 0.1222],
    ],
    C.red,
    M.Paint,
    40,
  );
  spin(
    b,
    [
      [0.0237, 0.1252],
      [0.012, 0.1276],
      [0, 0.1284],
    ],
    C.red,
    M.Paint,
    32,
  );
  b.rod(v(0.103, 0.1735, 0), v(0.119, 0.1715, 0), 0.0035, C.rubber, M.Rubber, Z.Trim);
  return cleanGeometry(b.build());
}
