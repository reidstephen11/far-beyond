import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { extrudeX, sideShape } from './bodyShapes';
import { ROUND_BEND, cleanGeometry, continuousTube } from './bodyRefinement';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { print, rangiePlate, rangieColors as C } from './rangiePaint';
import { quilt, through } from './measuredPanels';
import { GUTTER, NOSE, TAIL } from './rangieShape';
import { mountSpare, spareRadius, spareSidewall } from './spares';
import { buildStowedPair } from './stowedBoards';

type V = { x: number; y: number; z: number };
type Pt = [number, number];
const v = (x: number, y: number, z: number): V => ({ x, y, z });
/** Height of the rack's deck slats, 60 mm over the roof's crown (a literal: rangieBody imports this file). */
const DECK = 1.345;

/** Red bow shackle on a recovery point, its pin across the car. */
function shackle(b: VehicleBuilder, x: number, y: number, z: number, facing: number): void {
  b.block(x, y + 0.03, z, 0.06, 0.09, 0.04, C.steel, M.Metal, Z.Trim);
  b.ring(x, y - 0.03, z + facing * 0.03, 0.04, 0.01, C.red, M.Paint, 'x', Z.Trim);
  b.rod(v(x - 0.045, y, z + facing * 0.03), v(x + 0.045, y, z + facing * 0.03), 0.01, C.steel);
}

// ARB 3430020, scaled from the Classic's front, side and fitted views.
// https://arbeurope.com/land-rover-range-rover-classic-1970-1996/bumpers-protection-equipment/
const UPRIGHT = 0.405,
  EDGE = 0.845,
  DECK_Y = 0.173,
  RAIL_Y = 0.495;
const wingSlope = 0.108 / (EDGE - UPRIGHT);
const powder = new THREE.Color('#303336');

// These points also locate the high beams and the bulbs that can break on impact.
export const RANGIE_DRIVING_LAMPS = [-0.275, 0.275].map((x) => v(x, 0.351, -2.306));

/** One tapered wing. The bottom fold rises towards the wheel and wraps behind the indicator. */
function barWing(b: VehicleBuilder, side: number, face: number) {
  const corner = face + wingSlope * (EDGE - UPRIGHT);
  const section = (x: number, z: number, fold: number, bottom: number) => [
    v(x, DECK_Y, NOSE),
    v(x, DECK_Y, z + 0.006),
    v(x, DECK_Y - 0.006, z),
    v(x, fold, z),
    v(x, bottom, z + 0.065),
    v(x, bottom, NOSE),
  ];
  const inner = section(side * UPRIGHT, face, 0.03, -0.018);
  const outer = section(side * EDGE, corner, 0.087, 0.035);
  const [left, right] = side > 0 ? [inner, outer] : [outer, inner];
  b.tag = Z.Front;
  b.slot = M.Metal;
  for (let i = 0; i < left.length - 1; i++) b.quad(left[i], right[i], right[i + 1], left[i + 1], powder);

  const x = side * EDGE;
  extrudeX(
    b,
    sideShape([
      [corner, DECK_Y, 0.006],
      [corner, 0.087],
      [corner + 0.065, 0.035],
      [NOSE + 0.14, 0.012, 0.01],
      [NOSE + 0.14, DECK_Y, 0.008],
    ]),
    x - 0.005,
    x + 0.005,
    powder,
    M.Metal,
    Z.Front,
    0.002,
  );
  // Close the return between the front guard and the end cap.
  b.block(side * 0.814, DECK_Y - 0.005, NOSE + 0.068, 0.064, 0.01, 0.14, powder, M.Metal, Z.Front);

  // The plate bracket and small enamel badge follow the sweep of the wings.
  const centre = side < 0 ? 0.645 : 0.519;
  b.push()
    .translate(side * centre, 0, face + (centre - UPRIGHT) * wingSlope)
    .rotate(0, -side * Math.atan(wingSlope), 0);
  if (side < 0) rangiePlate(b, 0, 0.096, -0.008, -1);
  else {
    b.push().translate(0, 0.117, -0.002).rotate(0, Math.PI, 0);
    print(b, 'bar', 0, 0, 0, 0.103, 0.051, Z.Front);
    b.pop();
  }
  b.pop();
}

/** Pierced plate tied to the chassis, with a broad cap wrapped over the top tube. */
function barUpright(b: VehicleBuilder, x: number, face: number) {
  const rail = face + 0.038;
  const plate = sideShape(
    [
      [face - 0.011, DECK_Y],
      [rail - 0.025, RAIL_Y, 0.01],
      [rail + 0.024, RAIL_Y, 0.01],
      [NOSE - 0.053, DECK_Y],
      [NOSE + 0.098, 0.108],
      [NOSE + 0.098, -0.014],
      [face + 0.077, -0.065, 0.017],
      [face - 0.011, 0.029],
    ],
    [
      [
        [face + 0.022, DECK_Y + 0.025, 0.012],
        [rail - 0.005, RAIL_Y - 0.045, 0.01],
        [rail + 0.019, RAIL_Y - 0.045, 0.01],
        [NOSE - 0.09, DECK_Y + 0.025, 0.012],
      ],
    ],
  );
  plate.holes.push(new THREE.Path().absarc(-face - 0.09, -0.03, 0.015, 0, Math.PI * 2, false));
  extrudeX(b, plate, x - 0.007, x + 0.007, C.bar, M.Metal, Z.Front, 0.002, [], 1);
  const strap = new THREE.Shape();
  strap.moveTo(-face + 0.017, DECK_Y - 0.021);
  strap.lineTo(-rail + 0.031, RAIL_Y);
  strap.absarc(-rail, RAIL_Y, 0.031, 0, Math.PI, false);
  strap.lineTo(-NOSE + 0.044, DECK_Y);
  strap.lineTo(-NOSE + 0.055, DECK_Y);
  strap.absarc(-rail, RAIL_Y, 0.024, Math.PI, 0, true);
  strap.lineTo(-face + 0.009, DECK_Y - 0.021);
  strap.closePath();
  extrudeX(b, strap, x - 0.02, x + 0.02, powder, M.Metal, Z.Front, 0.0015, [], 1);
  b.block(x, 0.026, NOSE + 0.044, 0.084, 0.105, 0.24, C.bar, M.Metal, Z.Trim, 0.006);
}

/** Round driving lights bolted to the winch tray, with pivot feet and dished reflectors. */
function drivingLight(b: VehicleBuilder, p: V) {
  const z = p.z + 0.06;
  b.block(p.x, DECK_Y + 0.009, z, 0.078, 0.018, 0.068, C.bar, M.Metal, Z.Front);
  b.block(p.x, 0.221, z, 0.046, 0.086, 0.037, powder, M.Metal, Z.Front, 0.006);
  b.rod(v(p.x - 0.031, 0.233, z), v(p.x + 0.031, 0.233, z), 0.009, C.steel, M.Metal, Z.Front);
  b.push()
    .translate(p.x, p.y, p.z)
    .rotate(Math.PI / 2, 0, 0);
  b.slot = M.Metal;
  b.geometry(
    new THREE.LatheGeometry(
      [
        [0.085, 0],
        [0.098, 0],
        [0.099, 0.026],
        [0.094, 0.044],
        [0.074, 0.099],
        [0.05, 0.116],
        [0, 0.116],
      ].map(([r, d]) => new THREE.Vector2(r, d)),
      32,
    ),
    C.bar,
  );
  // The bulb sits in a silver bowl that curves more steeply towards the rim.
  b.slot = M.DrivingLamp;
  const bowl = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0, 0.032),
      new THREE.Vector2(0.024, 0.031),
      new THREE.Vector2(0.053, 0.025),
      new THREE.Vector2(0.073, 0.014),
      new THREE.Vector2(0.085, 0),
    ],
    32,
  );
  b.geometry(bowl, new THREE.Color('#d3dbe1'));
  b.pop();
  // Match the 32 segments of the bowl so the bezel seals against the reflector.
  b.push().translate(p.x, p.y, p.z);
  b.slot = M.Rubber;
  b.geometry(new THREE.TorusGeometry(0.092, 0.007, 6, 32), C.rubber);
  b.slot = M.Metal;
  b.geometry(new THREE.TorusGeometry(0.084, 0.003, 4, 32), C.chrome);
  b.pop();
  b.rod(v(p.x, p.y, p.z + 0.034), v(p.x, p.y, p.z + 0.006), 0.014, C.lamp, M.DrivingLamp, Z.Front);
  b.ring(p.x, p.y, p.z + 0.009, 0.016, 0.0025, C.chrome, M.Metal, 'z', Z.Front);
  for (const dx of [-0.065, 0.065])
    for (const dy of [-0.065, 0.065])
      b.rod(v(p.x + dx, p.y + dy, p.z), v(p.x + dx, p.y + dy, p.z - 0.008), 0.003, C.steel, M.Metal, Z.Front);
}

function bullBar(b: VehicleBuilder, tuning: VehicleTuning): void {
  const m = tuning.winchMount,
    face = m.z + 0.052;
  // The centre pan and its projecting shelf sit above the roller fairlead.
  extrudeX(
    b,
    sideShape([
      [face, 0.158],
      [face, 0.03],
      [face + 0.065, -0.018],
      [NOSE, -0.018],
      [NOSE, 0.158],
    ]),
    -UPRIGHT,
    UPRIGHT,
    powder,
    M.Metal,
    Z.Front,
    0.005,
  );
  b.block(0, DECK_Y - 0.012, face + 0.071, UPRIGHT * 2 - 0.012, 0.024, 0.235, C.bar, M.Metal, Z.Front, 0.006);
  b.block(0, DECK_Y + 0.032, face + 0.114, 0.232, 0.064, 0.111, C.rubber, M.Rubber, Z.Front, 0.009);
  b.block(m.x, m.y, face - 0.009, 0.32, 0.097, 0.024, C.bar, M.Metal, Z.Front, 0.006);
  b.block(m.x, m.y, face - 0.022, 0.229, 0.055, 0.005, C.grille, M.Rubber, Z.Front);
  const rollers = m.z + 0.013;
  for (const side of [-1, 1]) {
    barWing(b, side, face);
    barUpright(b, side * UPRIGHT, face);
    // Welded gussets at the ends of the shelf and aerial tabs behind the top tube.
    const edge = side * (UPRIGHT - 0.022);
    extrudeX(
      b,
      sideShape([
        [face - 0.032, DECK_Y],
        [face + 0.133, DECK_Y + 0.055],
        [face + 0.133, DECK_Y],
      ]),
      edge - 0.004,
      edge + 0.004,
      powder,
      M.Metal,
      Z.Front,
      0.001,
    );
    b.block(side * 0.268, RAIL_Y, face + 0.079, 0.077, 0.006, 0.041, C.bar, M.Metal, Z.Front);
    const x = m.x + side * 0.125,
      y = m.y + side * 0.033;
    b.block(x, m.y, rollers + 0.01, 0.042, 0.095, 0.024, C.bar, M.Metal, Z.Front, 0.004);
    b.rod(v(x, m.y - 0.048, rollers), v(x, m.y + 0.048, rollers), 0.015, C.steel, M.Metal, Z.Front);
    b.rod(v(m.x - 0.11, y, rollers), v(m.x + 0.11, y, rollers), 0.014, C.steel, M.Metal, Z.Front);
    b.rod(v(side * 0.148, m.y, face), v(side * 0.148, m.y, rollers), 0.009, C.argent, M.Metal, Z.Front);
  }
  // Cable through the gap between the rollers to the pinned recovery hook.
  b.rod(v(m.x, m.y, face), m, 0.007, C.steel, M.Metal, Z.Front);
  b.block(m.x, m.y, m.z - 0.007, 0.024, 0.023, 0.026, C.red, M.Paint, Z.Front, 0.004);
  b.rod(v(m.x - 0.017, m.y, m.z), v(m.x + 0.017, m.y, m.z), 0.005, C.chrome, M.Metal, Z.Front);
  continuousTube(
    b,
    [
      [0, 0],
      [-0.021, -0.023],
      [-0.017, -0.047],
      [0.01, -0.05],
      [0.021, -0.024],
    ].map(([dx, dy]) => new THREE.Vector3(m.x + dx, m.y + dy, m.z - 0.012)),
    0.008,
    C.red,
    Z.Front,
    M.Paint,
  );
  b.rod(v(m.x + 0.021, m.y - 0.024, m.z - 0.012), v(m.x, m.y, m.z - 0.012), 0.003, C.steel, M.Metal, Z.Front);

  // One bent rail returns to the ends of the pan. The middle stays flat across both uprights.
  const end = face + 0.134,
    rail = face + 0.038;
  continuousTube(
    b,
    [
      [-0.8, DECK_Y, end],
      [-0.8, RAIL_Y, end],
      [-UPRIGHT, RAIL_Y, rail],
      [UPRIGHT, RAIL_Y, rail],
      [0.8, RAIL_Y, end],
      [0.8, DECK_Y, end],
    ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    0.0245,
    powder,
    Z.Front,
    M.Metal,
    ROUND_BEND,
  );
  for (const p of RANGIE_DRIVING_LAMPS) drivingLight(b, p);
}

/** The towbar under the rear bumper: a tongue to the ball, and recovery points. */
function towbar(b: VehicleBuilder, tuning: VehicleTuning): void {
  const t = tuning.towPoint;
  b.block(0, -0.02, TAIL - 0.1, 1.2, 0.08, 0.08, C.bar, M.Metal, Z.Rear, 0.008);
  for (const x of [-0.45, 0.45]) b.block(x, -0.02, TAIL - 0.3, 0.08, 0.08, 0.4, C.bar, M.Metal, Z.Trim);
  b.block(
    t.x,
    t.y + 0.01,
    (TAIL - 0.06 + t.z) / 2,
    0.08,
    0.06,
    t.z - TAIL + 0.12,
    C.bar,
    M.Metal,
    Z.Rear,
    0.008,
  );
  b.rod(v(t.x, t.y + 0.04, t.z), v(t.x, t.y + 0.07, t.z), 0.012, C.steel);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(t.x, t.y + 0.09, t.z);
  b.geometry(new THREE.SphereGeometry(0.025, 12, 8), C.steel);
  b.pop();
  for (const side of [-1, 1]) shackle(b, side * 0.5, -0.06, TAIL - 0.06, 1);
}

function underside(b: VehicleBuilder, wheel: THREE.BufferGeometry, tuning: VehicleTuning): void {
  const frame = C.bar.clone().multiplyScalar(1.15);
  // Box-section chassis, crossmembers, the gearbox and transfer case, sump, tank and exhaust.
  for (const side of [-1, 1])
    b.block(side * 0.45, -0.03, 0.12, 0.08, 0.15, 4.3, frame, M.Metal, Z.Trim, 0.01);
  for (const z of [-1.9, -0.55, 0.5, 1.85, 2.2]) b.block(0, -0.03, z, 0.9, 0.1, 0.08, frame, M.Metal, Z.Trim);
  b.block(0.02, -0.07, -0.3, 0.34, 0.2, 0.72, C.steel.clone().multiplyScalar(0.55), M.Metal, Z.Trim, 0.03);
  b.block(0, -0.06, -1.5, 0.32, 0.16, 0.5, C.steel.clone().multiplyScalar(0.5), M.Metal, Z.Trim, 0.03);
  b.block(0.15, -0.02, 1.95, 0.6, 0.2, 0.44, C.rubber, M.Rubber, Z.Trim, 0.03);
  // Exhaust down the left side inside the frame rail: under the crossmembers, the muffler under the
  // cab floor between two crossmembers, in towards the middle over the rear axle (clear of the coil
  // spring and the damper, under the load floor), back out under the two rear crossmembers and out
  // under the rear bar pointing back. Until v2.16 it ran at the axle's height, through the top of
  // its tube and through three crossmembers, and the muffler ran into the crossmember at 0.5.
  const pipe = [
    v(-0.28, -0.12, -0.9),
    v(-0.3, -0.125, -0.01),
    v(-0.3, -0.125, 0.41),
    v(-0.3, -0.125, 0.95),
    v(-0.18, 0.05, 1.12),
    v(-0.18, 0.05, 1.43),
    v(-0.33, -0.135, 1.62),
    v(-0.33, -0.135, 2.24),
    v(-0.42, -0.15, 2.36),
  ];
  for (let i = 0; i < pipe.length - 1; i++) {
    // The muffler stands between the second and third points.
    if (i === 1) continue;
    b.rod(pipe[i], pipe[i + 1], 0.028, C.steel);
  }
  b.slot = M.Metal;
  b.tag = Z.Trim;
  b.push()
    .translate(-0.3, -0.125, 0.2)
    .rotate(Math.PI / 2, 0, 0);
  b.geometry(new THREE.CylinderGeometry(0.07, 0.07, 0.42, 12), C.steel.clone().multiplyScalar(0.6));
  b.pop();
  // Rubber hangers from the muffler up to the cab floor and from the run over the axle up to the
  // load floor.
  for (const [a, c] of [
    [v(-0.3, -0.06, 0.2), v(-0.3, 0.085, 0.2)],
    [v(-0.18, 0.075, 1.28), v(-0.18, 0.135, 1.28)],
  ])
    b.rod(a, c, 0.009, C.rubber, M.Rubber, Z.Trim);
  // The first spare standing upright in the load bay on the left, strapped to the side.
  b.tag = Z.Rear;
  // Leave the sidewall clear of the left tub, with the tread behind the bench.
  const bay = { x: -0.244, y: 0.165 + tuning.wheelRadius, z: 1.79 };
  mountSpare(b, wheel, bay, 'right', C.rubber);
  bayStrap(b, bay);
}

/**
 * The webbing strap holding the bay spare (v2.49; until then a strip on its outer face that
 * ended at the tyre's edges): from an eye on the load floor beside the tyre, up the outer face
 * over the hub, over the top of the tread and down to an eye on the side wall above the
 * wheelhouse.
 */
function bayStrap(b: VehicleBuilder, bay: V): void {
  const strap = new THREE.Color('#2B2D2A'),
    floorTop = 0.165,
    face = bay.x + 0.141,
    top = bay.y + 0.392,
    wall = -0.79;
  const pts = [
    v(bay.x + 0.2, floorTop + 0.02, bay.z),
    v(face, bay.y - 0.2, bay.z),
    v(face, bay.y + 0.25, bay.z),
    v(bay.x + 0.11, top, bay.z),
    v(bay.x - 0.11, top, bay.z),
    v(wall + 0.012, 0.665, bay.z),
  ];
  for (let i = 0; i < pts.length - 1; i++) b.rod(pts[i], pts[i + 1], 0.009, strap, M.Fabric, Z.Rear);
  // The ratchet buckle on the outer face, below the hub.
  b.block(face + 0.012, bay.y - 0.12, bay.z, 0.03, 0.08, 0.05, C.steel, M.Metal, Z.Rear, 0.006);
  // The floor eye: a plate on the floor with a ring standing across the car.
  b.block(bay.x + 0.2, floorTop + 0.003, bay.z, 0.06, 0.006, 0.06, C.steel, M.Metal, Z.Rear);
  b.ring(bay.x + 0.2, floorTop + 0.02, bay.z, 0.016, 0.004, C.steel, M.Metal, 'z', Z.Rear);
  // The wall eye: a plate on the trim with a ring standing out from it.
  b.block(wall + 0.003, 0.665, bay.z, 0.006, 0.06, 0.06, C.steel, M.Metal, Z.Rear);
  b.ring(wall + 0.014, 0.665, bay.z, 0.014, 0.004, C.steel, M.Metal, 'z', Z.Rear);
}

/** The gutter-mounted rack: clamps on the rails, a slatted deck and a tube rail round it. */
function rack(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  const front = 0.0,
    back = 1.97,
    hx = 0.7,
    rail = DECK + 0.12;
  const gutter = GUTTER + 0.012;
  for (const side of [-1, 1]) {
    for (const z of [0.08, 0.75, 1.4, back - 0.06]) {
      b.block(side * gutter, 1.228, z, 0.03, 0.05, 0.07, C.bar, M.Metal, Z.Roof, 0.006);
      b.rod(v(side * gutter, 1.235, z), v(side * hx, DECK - 0.02, z), 0.014, C.bar, M.Metal, Z.Roof);
    }
    b.rod(v(side * hx, DECK - 0.02, front), v(side * hx, DECK - 0.02, back), 0.018, C.bar, M.Metal, Z.Roof);
    b.rod(v(side * hx, rail, front + 0.06), v(side * hx, rail, back - 0.06), 0.015, C.bar, M.Metal, Z.Roof);
    for (let i = 0; i <= 5; i++) {
      const z = front + 0.06 + ((back - front - 0.12) * i) / 5;
      b.rod(v(side * hx, DECK - 0.02, z), v(side * hx, rail, z), 0.011, C.bar, M.Metal, Z.Roof);
    }
  }
  for (const z of [front, back]) {
    b.rod(v(-hx, DECK - 0.02, z), v(hx, DECK - 0.02, z), 0.018, C.bar, M.Metal, Z.Roof);
    b.rod(
      v(-hx, rail, z + (z < 0.5 ? 0.06 : -0.06)),
      v(hx, rail, z + (z < 0.5 ? 0.06 : -0.06)),
      0.015,
      C.bar,
      M.Metal,
      Z.Roof,
    );
  }
  for (let z = front + 0.12; z < back - 0.05; z += 0.2)
    b.block(0, DECK, z, 2 * hx - 0.02, 0.02, 0.04, C.bar, M.Metal, Z.Roof);
  // The second spare lying flat at the back, a canvas bag and a jerry can ahead of it. Its tread
  // stays 2.5 cm inside the side rail and the back rail (v2.49: at x 0.3, z back - 0.45 both
  // rails crossed its tread at the rear right corner).
  const sx = hx - 0.015 - 0.025 - spareRadius(wheel),
    sz = back - 0.06 - 0.015 - 0.025 - spareRadius(wheel);
  b.tag = Z.Roof;
  // The tyre's sidewall rests on the slats (their top at DECK + 0.01), 4 mm clear.
  const sy = DECK + 0.01 + spareSidewall(wheel) + 0.004;
  mountSpare(b, wheel, { x: sx, y: sy, z: sz }, 'up', C.rubber);
  b.rod(
    v(sx, DECK + 0.01, sz),
    v(sx, sy + tuning.wheelWidth / 2 + 0.04, sz),
    0.012,
    C.steel,
    M.Metal,
    Z.Roof,
  );
  b.block(sx, sy + tuning.wheelWidth / 2 + 0.03, sz, 0.22, 0.02, 0.05, C.bar, M.Metal, Z.Roof, 0.006);
  // Waxed canvas roll with stitched lid, strap buckles and carry handle.
  const bag = new THREE.Color('#936e44'),
    welt = new THREE.Color('#64462c');
  b.block(0.31, DECK + 0.117, 0.424, 0.543, 0.211, 0.687, bag, M.Fabric, Z.Roof, 0.05);
  b.block(0.31, DECK + 0.197, 0.424, 0.55, 0.065, 0.687, welt, M.Fabric, Z.Roof, 0.026);
  b.block(0.31, DECK + 0.207, 0.424, 0.545, 0.063, 0.683, bag, M.Fabric, Z.Roof, 0.026);
  for (const z of [0.228, 0.619]) {
    b.block(0.31, DECK + 0.126, z, 0.56, 0.237, 0.043, C.rubber, M.Rubber, Z.Roof, 0.01);
    b.block(0.48, DECK + 0.249, z, 0.046, 0.012, 0.059, C.steel, M.Metal, Z.Roof, 0.004);
    b.block(0.48, DECK + 0.255, z, 0.032, 0.008, 0.036, C.rubber, M.Rubber, Z.Roof);
  }
  b.block(0.31, DECK + 0.242, 0.424, 0.025, 0.012, 0.39, welt, M.Fabric, Z.Roof, 0.005);
  b.block(0.31, DECK + 0.256, 0.424, 0.035, 0.024, 0.149, C.bar, M.Rubber, Z.Roof, 0.01);
  jerryCan(b);
  // Whip aerial on the right wing by the screen.
  b.block(0.745, 0.676, -0.72, 0.045, 0.03, 0.045, C.rubber, M.Rubber, Z.Front, 0.01);
  b.rod(v(0.745, 0.68, -0.72), v(0.765, 1.5, -0.68), 0.005, C.bar);
}

// A pressed can in a bolted cradle. The straps clear the handles and cap.
function jerryCan(b: VehicleBuilder) {
  const enamel = new THREE.Color('#536246'),
    rib = new THREE.Color('#647453');
  b.push().translate(0.316, DECK + 0.012, 0.952);
  b.block(0, 0.028, 0, 0.374, 0.056, 0.208, C.bar, M.Metal, Z.Roof, 0.01);
  b.block(0, 0.164, 0, 0.346, 0.281, 0.166, enamel, M.Paint, Z.Roof, 0.023);
  b.block(0, 0.268, 0, 0.352, 0.011, 0.172, rib, M.Paint, Z.Roof, 0.004);
  for (const sign of [-1, 1]) {
    for (const dx of [-1, 1])
      b.rod(
        v(dx * 0.122, 0.077, sign * 0.08),
        v(-dx * 0.122, 0.245, sign * 0.08),
        0.009,
        rib,
        M.Paint,
        Z.Roof,
      );
    b.block(0, 0.164, sign * 0.083, 0.084, 0.07, 0.018, rib, M.Paint, Z.Roof, 0.009);
    b.block(sign * 0.084, 0.157, 0, 0.025, 0.301, 0.184, C.rubber, M.Rubber, Z.Roof, 0.004);
  }
  for (const z of [-0.04, 0, 0.04])
    continuousTube(
      b,
      [v(-0.075, 0.296, z), v(-0.064, 0.347, z), v(0.077, 0.347, z), v(0.092, 0.296, z)].map((p) =>
        new THREE.Vector3().copy(p),
      ),
      0.01,
      rib,
      Z.Roof,
      M.Paint,
    );
  b.rod(v(-0.126, 0.305, 0), v(-0.126, 0.327, 0), 0.032, C.steel, M.Metal, Z.Roof);
  b.block(-0.126, 0.331, 0, 0.068, 0.012, 0.022, C.bar, M.Metal, Z.Roof, 0.005);
  b.pop();
}

export function addRangieGear(b: VehicleBuilder, tuning: VehicleTuning, wheel: THREE.BufferGeometry): void {
  bullBar(b, tuning);
  towbar(b, tuning);
  underside(b, wheel, tuning);
  rack(b, tuning, wheel);
}

/** Index 0 or 1 of the two stacked pairs of recovery boards on the rack (v2.41; planks before). */
export function buildRangiePlank(index: number): THREE.BufferGeometry {
  // Forward of the roof spare (its tyre's front edge is at z 1.31 where the inner pair is),
  // 5 cm behind the front rail, the rails ending short of the tyre, which rests on the same slats.
  return buildStowedPair('maxtrax', {
    x: index === 0 ? -0.52 : -0.16,
    y: DECK + 0.012,
    z: 0.7,
    zone: Z.Roof,
    supports: [0.32, 1.12],
  });
}

/**
 * The outer face of the pressed-steel Rostyle wheel (wheelBack draws the inner side). A deep barrel
 * steps down to a dished disc. The disc has five broad spokes and, between them, five rounded pockets,
 * each with a wheel nut in the bottom and a slot at the rim.
 */
function rostyle(b: VehicleBuilder): void {
  const spin = (points: Pt[], color: THREE.Color) => {
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new THREE.LatheGeometry(
        points.map(([r, x]) => new THREE.Vector2(r, x)),
        40,
      ),
      color,
    );
    b.pop();
  };
  b.tag = Z.Trim;
  b.slot = M.Paint;
  const EDGE_R = 0.172,
    HUB_R = 0.029;
  spin(
    [
      [0.2105, 0.1075],
      [0.201, 0.1035],
      [0.1925, 0.0985],
      [0.1895, 0.088],
      [0.188, 0.066],
      [0.179, 0.058],
      [0.1735, 0.048],
      [0.166, 0.042],
    ],
    C.wheel,
  );
  const face = through([
    [HUB_R, 0.0885],
    [0.055, 0.0865],
    [0.09, 0.0785],
    [0.13, 0.0665],
    [0.16, 0.055],
    [EDGE_R, 0.0445],
  ]);
  const floor = through([
    [0.05, 0.048],
    [0.115, 0.045],
    [0.165, 0.0465],
  ]);
  // One fifth of the disc, laid out from the middle of its pocket: `a` out from the hub, `t` across.
  const MID = 0.112,
    half = Math.PI / 5;
  const inWedge = (a: number, t: number) => {
    const r = Math.hypot(a, t);
    return r > HUB_R && r < EDGE_R && Math.abs(Math.atan2(t, a)) < half;
  };
  const inPocket = (grow: number) => (a: number, t: number) => {
    const r = Math.hypot(a, t),
      R = 0.018;
    const wide = 0.021 + (r - 0.062) * 0.33;
    const dr = Math.max(0.062 + R - r, r - (0.158 - R)),
      dt = Math.abs(t) - (wide - R);
    return Math.hypot(Math.max(dr, 0), Math.max(dt, 0)) < R + grow;
  };
  const reach = (inside: (a: number, t: number) => boolean, q: number): Pt => {
    let near = 0,
      far = 0.2;
    for (let i = 0; i < 26; i++) {
      const mid = (near + far) / 2;
      if (inside(MID + mid * Math.cos(q), mid * Math.sin(q))) near = mid;
      else far = mid;
    }
    return [MID + near * Math.cos(q), near * Math.sin(q)];
  };
  const corner = (r: number) => Math.atan2(r * Math.sin(half), r * Math.cos(half) - MID);
  const turns = [0, 0.3, 0.62, corner(EDGE_R), 1.25, 1.55, 1.85, 2.15, 2.45, 2.75, corner(HUB_R)];
  const round = [...turns, Math.PI, ...turns.slice(1).map((q) => 2 * Math.PI - q)].sort((m, n) => m - n);
  round.push(2 * Math.PI);
  const rings = [
    { inside: inWedge, x: face },
    { inside: inPocket(0.008), x: face },
    { inside: inPocket(0.003), x: (r: number) => face(r) - 0.0015 },
    { inside: inPocket(0), x: (r: number) => face(r) - (face(r) - floor(r)) * 0.3 },
    { inside: inPocket(-0.004), x: (r: number) => floor(r) + 0.001 },
    { inside: inPocket(-0.008), x: floor },
  ];
  for (let i = 0; i < 5; i++) {
    const turn = (i * 2 * Math.PI) / 5,
      c = Math.cos(turn),
      s = Math.sin(turn);
    const put = ([a, t]: Pt, x: number) => new THREE.Vector3(x, a * c - t * s, a * s + t * c);
    quilt(
      b,
      [
        ...rings.map(({ inside, x }) =>
          round.map((q) => {
            const p = reach(inside, q);
            return put(p, x(Math.hypot(...p)));
          }),
        ),
        round.map(() => put([MID, 0], floor(MID))),
      ],
      1,
      C.wheel,
    );
    const slot = [
      [0.1375, -0.0155],
      [0.1375, 0.0155],
      [0.1475, 0.0165],
      [0.1475, -0.0165],
    ].map(([a, t]) => put([a, t], floor(a) + 0.0008));
    b.slot = M.Rubber;
    b.quad(slot[3], slot[2], slot[1], slot[0], C.rubber);
    b.slot = M.Metal;
    const nut = put([0.0885, 0], 0.052);
    b.push()
      .translate(nut.x, nut.y, nut.z)
      .rotate(0, 0, -Math.PI / 2);
    b.geometry(new THREE.CylinderGeometry(0.0105, 0.0125, 0.02, 6), C.steel);
    b.pop();
  }
  // The black cap in the middle, and the tyre valve in the barrel. (The cap is not rubber: wheelBack
  // takes the smallest full ring of rubber for the tyre's bead.)
  b.slot = M.Metal;
  spin(
    [
      [0.031, 0.087],
      [0.0305, 0.0915],
      [0.027, 0.0935],
      [0, 0.0945],
    ],
    C.bar,
  );
  b.rod(v(0.054, 0.146, 0.106), v(0.083, 0.144, 0.1045), 0.0045, C.rubber, M.Rubber, Z.Trim);
}

/**
 * A 205 R16 road tyre on the pressed-steel 6 × 16 Rostyle wheel: a silver dished disc with
 * five slots round the hub, five nuts and a plain centre cap.
 */
export function buildRangieWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  const r = tuning.wheelRadius,
    w = tuning.wheelWidth;
  const tyre = new THREE.Color('#1C1E21');
  const rimR = 0.205;
  b.slot = M.Rubber;
  b.tag = Z.Trim;
  b.push().rotate(0, 0, -Math.PI / 2);
  // Rounded 205-section sidewalls, raised ribs and staggered all-terrain tread.
  const half = [
    [rimR - 0.012, w * 0.46],
    [0.217, w * 0.5],
    [0.25, w * 0.54],
    [0.284, w * 0.547],
    [0.315, w * 0.53],
    [0.334, w * 0.49],
    [0.35, w * 0.423],
    [r - 0.014, w * 0.32],
  ];
  const profile = [
    ...half.map(([x, y]) => new THREE.Vector2(x, -y)),
    ...half.reverse().map(([x, y]) => new THREE.Vector2(x, y)),
  ];
  b.geometry(new THREE.LatheGeometry(profile, 56), tyre);
  b.pop();
  const blocks = 32,
    tread = new THREE.Color('#25272a');
  for (let i = 0; i < blocks; i++)
    for (const side of [-1, 1]) {
      const a = ((i + (side > 0 ? 0.5 : 0)) * 2 * Math.PI) / blocks;
      b.push().rotate(a, 0, 0);
      b.push()
        .translate(0.026 * side, r - 0.01, 0)
        .rotate(0, side * 0.43, 0);
      b.box(0.056, 0.019, 0.044, tread);
      b.pop();
      b.push()
        .translate(side * 0.077, r - 0.018, 0.009)
        .rotate(0, -side * 0.17, -side * 0.21);
      b.box(0.058, 0.024, 0.045, tread);
      b.pop();
      b.push()
        .translate(side * 0.103, r - 0.043, 0.01)
        .rotate(0, 0, side * 0.28);
      b.box(0.017, i % 2 ? 0.047 : 0.057, 0.04, tread);
      b.pop();
      b.pop();
    }
  for (const side of [-1, 1]) {
    for (const [x, rr] of [
      [0.112, 0.246],
      [0.115, 0.284],
      [0.11, 0.317],
    ])
      b.ring(side * x, 0, 0, rr, 0.0025, tyre.clone().multiplyScalar(1.45), M.Rubber, 'x');
    b.ring(side * (w * 0.5 - 0.004), 0, 0, rimR + 0.006, 0.006, C.wheel, M.Paint, 'x');
  }
  rostyle(b);
  return cleanGeometry(b.build());
}
