import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { extrudeX, extrudeZ, sideShape } from './bodyShapes';
import { ROUND_BEND, continuousTube } from './bodyRefinement';
import { press } from './bodyPanels';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { jerryCan } from './bodyKit';
import { bigBroncoColors as C, bigBroncoPlate, printOn } from './bigBroncoPaint';
import { mountSpare, spareRadius, spareSidewall } from './spares';
import { buildStowedPair } from './stowedBoards';
import { BELT, CAB_BACK, bonnet } from './bigBroncoShape';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];
/** Cage tube: 2-inch outside diameter. */
const TUBE = 0.0255;
/** Height of the cage's top rails, and of the bed floor. */
const TOP = 1.535;
const BED = 0.36;

const tube = (b: VehicleBuilder, points: [number, number, number][], zone: number = Z.Roof, r = TUBE) =>
  continuousTube(
    b,
    points.map((p) => v(...p)),
    r,
    C.bar,
    zone,
    M.Metal,
    ROUND_BEND,
  );

/** Bow shackle on a tab, its pin across the car. */
function shackle(b: VehicleBuilder, x: number, y: number, z: number, facing: number): void {
  b.block(x, y, z, 0.03, 0.1, 0.12, C.bar, M.Metal, Z.Trim, 0.006);
  b.rod(
    v(x - 0.042, y, z + facing * 0.04),
    v(x + 0.042, y, z + facing * 0.04),
    0.012,
    C.steel,
    M.Metal,
    Z.Trim,
  );
  continuousTube(
    b,
    [
      [-0.032, 0.012],
      [-0.044, -0.06],
      [0, -0.105],
      [0.044, -0.06],
      [0.032, 0.012],
    ].map(([dx, dy]) => v(x + dx, y + dy, z + facing * 0.045)),
    0.012,
    C.red,
    Z.Trim,
    M.Paint,
  );
}

/** Round driving lamps along the cab roof, under yellow-ringed stone guards. */
export const BIG_BRONCO_LAMPS = [-0.48, -0.16, 0.16, 0.48].map((x) => ({ x, y: 1.655, z: -0.455 }));

function roofLamps(b: VehicleBuilder): void {
  for (const p of BIG_BRONCO_LAMPS) {
    b.push()
      .translate(p.x, p.y, p.z)
      .rotate(Math.PI / 2, 0, 0);
    b.slot = M.Metal;
    b.tag = Z.Roof;
    const lathe = (points: [number, number][], color: THREE.Color) =>
      b.geometry(
        new THREE.LatheGeometry(
          points.map(([r, d]) => new THREE.Vector2(r, d)),
          28,
        ),
        color,
      );
    lathe(
      [
        [0.08, 0],
        [0.09, 0.002],
        [0.09, 0.03],
        [0.07, 0.07],
        [0.035, 0.085],
        [0, 0.086],
      ],
      C.bar,
    );
    // Dished reflector behind the glass.
    b.slot = M.DrivingLamp;
    lathe(
      [
        [0, 0.024],
        [0.03, 0.021],
        [0.06, 0.012],
        [0.08, 0],
      ],
      C.lamp,
    );
    b.pop();
    b.ring(p.x, p.y, p.z - 0.004, 0.084, 0.0075, C.cover, M.Paint, 'z', Z.Roof);
    for (const a of [-1, 1])
      b.rod(
        v(p.x - 0.058, p.y - a * 0.058, p.z - 0.012),
        v(p.x + 0.058, p.y + a * 0.058, p.z - 0.012),
        0.004,
        C.cover,
        M.Paint,
        Z.Roof,
      );
    b.block(p.x, p.y - 0.1, p.z + 0.03, 0.045, 0.045, 0.03, C.bar, M.Metal, Z.Roof, 0.006);
  }
}

/** The outside cage: along the screen posts and roof, over the bed, and down to its back corners. */
function cage(b: VehicleBuilder): void {
  for (const s of sides) {
    const cowl = bonnet(0.8, -0.78);
    tube(b, [
      [s * 0.86, cowl - 0.12, -0.8],
      [s * 0.845, 1.03, -0.735],
      [s * 0.735, 1.5, -0.462],
      [s * 0.715, TOP, 0.0],
      [s * 0.7, TOP, 0.78],
      [s * 0.69, TOP, 1.78],
      [s * 0.8, BELT, 2.16],
    ]);
    b.block(s * 0.862, cowl - 0.03, -0.8, 0.11, 0.012, 0.11, C.bar, M.Metal, Z.Front, 0.004);
    // Main hoop leg just behind the cab, and a brace down each side of the bed.
    tube(b, [
      [s * 0.795, 0.64, 0.75],
      [s * 0.795, BELT, 0.75],
      [s * 0.7, TOP, 0.75],
    ]);
    tube(
      b,
      [
        [s * 0.705, TOP - 0.02, 0.8],
        [s * 0.795, BELT + 0.02, 1.62],
      ],
      Z.Roof,
      0.021,
    );
    for (const z of [0.75, 1.62, 2.16])
      b.block(s * 0.805, BELT + 0.02, z, 0.1, 0.012, 0.11, C.bar, M.Metal, Z.Sides, 0.004);
    // Gusset where the hoop meets the rail.
    b.block(s * 0.703, TOP - 0.045, 0.82, 0.008, 0.07, 0.1, C.bar, M.Metal, Z.Roof);
  }
  for (const z of [-0.36, 0.75, 1.78])
    tube(b, [
      [-0.71, TOP, z],
      [0.71, TOP, z],
    ]);
  for (const z of [0.98, 1.55])
    tube(
      b,
      [
        [-0.695, TOP, z],
        [0.695, TOP, z],
      ],
      Z.Roof,
      0.02,
    );
  // X across the back of the bed.
  tube(
    b,
    [
      [-0.7, TOP - 0.03, 1.8],
      [0.79, BELT + 0.03, 2.15],
    ],
    Z.Roof,
    0.02,
  );
  tube(
    b,
    [
      [0.7, TOP - 0.03, 1.8],
      [-0.79, BELT + 0.03, 2.15],
    ],
    Z.Roof,
    0.02,
  );
}

/** Winch plate, hoop and swept wings, cut high at the ends for the tyres. */
function frontBar(b: VehicleBuilder, t: VehicleTuning): void {
  const m = t.winchMount,
    face = m.z + 0.055;
  // Centre box: a folded plate with the winch sitting on it.
  extrudeX(
    b,
    sideShape([
      [face, 0.075],
      [face, 0.245, 0.01],
      [face + 0.05, 0.285, 0.01],
      [-2.02, 0.285],
      [-1.96, 0.05],
      [face + 0.09, 0.03, 0.02],
    ]),
    -0.47,
    0.47,
    C.bar,
    M.Metal,
    Z.Front,
    0.006,
  );
  for (const s of sides) {
    // Wings: two folds, rising to the ends, with a return behind.
    const line = [
      [0.468, face, 0.075, 0.245],
      [0.7, face + 0.1, 0.12, 0.262],
      [0.93, face + 0.26, 0.19, 0.285],
      [0.965, face + 0.33, 0.21, 0.285],
    ];
    const row = (pick: (p: number[]) => THREE.Vector3) => line.map(pick);
    b.tag = Z.Front;
    press(
      b,
      [
        row(([x, z]) => v(s * x, 0.29, z + 0.14)),
        row(([x, z]) => v(s * x, 0.29, z + 0.035)),
        row(([x, z, , top]) => v(s * x, top, z)),
        row(([x, z, low]) => v(s * x, low, z)),
        row(([x, z, low]) => v(s * x, low - 0.02, z + 0.1)),
      ],
      v(s * 0.4, 0, -1),
      C.bar,
      M.Metal,
    );
    const end = line[line.length - 1];
    press(
      b,
      [
        [v(s * end[0], 0.29, end[1] + 0.14), v(s * end[0], end[3], end[1])],
        [v(s * end[0], end[2] - 0.02, end[1] + 0.1), v(s * end[0], end[2], end[1])],
      ],
      v(s, 0, 0),
      C.bar,
      M.Metal,
    );
    b.block(s * 0.38, 0.13, -1.96, 0.08, 0.13, 0.3, C.frame, M.Metal, Z.Trim, 0.008);
    shackle(b, s * 0.4, 0.13, face - 0.045, -1);
  }
  // Hoop over the winch, braced back to the box.
  tube(
    b,
    [
      [-0.42, 0.26, face + 0.06],
      [-0.33, 0.545, face + 0.03],
      [0.33, 0.545, face + 0.03],
      [0.42, 0.26, face + 0.06],
    ],
    Z.Front,
  );
  for (const s of sides)
    tube(
      b,
      [
        [s * 0.3, 0.54, face + 0.035],
        [s * 0.34, 0.29, -2.12],
      ],
      Z.Front,
      0.019,
    );
  // The winch: drum of synthetic rope between its motor and gearbox.
  const wy = 0.352,
    wz = face + 0.12;
  b.rod(v(-0.11, wy, wz), v(0.11, wy, wz), 0.05, C.harness, M.Fabric, Z.Front);
  for (let i = -6; i <= 6; i++) b.ring(i * 0.016, wy, wz, 0.05, 0.007, C.harness, M.Fabric, 'x', Z.Front);
  for (const s of sides) {
    b.rod(v(s * 0.115, wy, wz), v(s * 0.13, wy, wz), 0.075, C.steel, M.Metal, Z.Front);
    b.rod(
      v(s * 0.13, wy, wz),
      v(s * (s > 0 ? 0.27 : 0.23), wy, wz),
      s > 0 ? 0.06 : 0.068,
      C.bar,
      M.Metal,
      Z.Front,
    );
  }
  b.block(0, 0.436, wz, 0.3, 0.045, 0.1, C.bar, M.Metal, Z.Front, 0.012);
  // Alloy hawse fairlead, the rope and its hook.
  b.block(m.x, m.y, face - 0.009, 0.29, 0.085, 0.022, C.alloy, M.Metal, Z.Front, 0.01);
  b.block(m.x, m.y, face - 0.021, 0.19, 0.034, 0.004, C.grille, M.Rubber, Z.Front);
  b.rod(v(m.x, m.y, face), m, 0.0075, C.harness, M.Fabric, Z.Front);
  b.block(m.x, m.y, m.z - 0.007, 0.024, 0.024, 0.026, C.red, M.Paint, Z.Front, 0.004);
  continuousTube(
    b,
    [
      [0, 0],
      [-0.024, -0.026],
      [-0.019, -0.054],
      [0.012, -0.058],
      [0.024, -0.028],
    ].map(([dx, dy]) => v(m.x + dx, m.y + dy, m.z - 0.012)),
    0.009,
    C.red,
    Z.Front,
    M.Paint,
  );
  // The plate follows the sweep of the left wing.
  b.push()
    .translate(-0.695, 0.19, face + 0.082)
    .rotate(0, Math.atan2(0.16, 0.23) * 0.72, 0);
  bigBroncoPlate(b, 0, 0, 0, -1);
  b.pop();
}

/** Dimple-died plate across the tail, with recovery points and a drop hitch. */
function rearBar(b: VehicleBuilder, t: VehicleTuning): void {
  const plate = new THREE.Shape();
  plate.moveTo(-0.96, 0.23);
  plate.lineTo(-0.8, 0.185);
  plate.lineTo(0.8, 0.185);
  plate.lineTo(0.96, 0.23);
  plate.lineTo(0.96, 0.35);
  plate.lineTo(-0.96, 0.35);
  plate.closePath();
  const holes = [-0.86, -0.74, -0.62, 0.62, 0.74, 0.86];
  for (const x of holes) plate.holes.push(new THREE.Path().absarc(x, 0.275, 0.036, 0, Math.PI * 2, true));
  extrudeZ(b, plate, 2.47, 2.488, C.bar, M.Metal, Z.Rear, 0.003);
  for (const x of holes) b.ring(x, 0.275, 2.489, 0.038, 0.006, C.bar, M.Metal, 'z', Z.Rear);
  b.block(0, 0.342, 2.42, 1.92, 0.016, 0.12, C.bar, M.Metal, Z.Rear, 0.004);
  b.block(0, 0.27, 2.385, 1.86, 0.15, 0.02, C.grille, M.Rubber, Z.Rear);
  for (const s of sides) {
    b.block(s * 0.38, 0.16, 2.3, 0.08, 0.13, 0.34, C.frame, M.Metal, Z.Trim, 0.008);
    shackle(b, s * 0.38, 0.2, 2.5, 1);
    b.block(s * 0.955, 0.292, 2.37, 0.016, 0.115, 0.22, C.bar, M.Metal, Z.Rear, 0.004);
  }
  bigBroncoPlate(b, 0, 0.27, 2.498, 1);
  // Drop hitch: receiver, tongue and the 50 mm ball.
  const { x, y, z } = t.hitch!;
  b.block(x, 0.14, 2.4, 0.09, 0.09, 0.2, C.frame, M.Metal, Z.Rear, 0.008);
  b.block(x, 0.005, 2.515, 0.055, 0.28, 0.05, C.bar, M.Metal, Z.Rear, 0.008);
  b.block(x, y - 0.06, 2.575, 0.07, 0.024, 0.15, C.bar, M.Metal, Z.Rear, 0.006);
  b.rod(v(x, y - 0.05, z), v(x, y, z), 0.012, C.steel, M.Metal, Z.Rear);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(x, y, z);
  b.geometry(new THREE.SphereGeometry(0.025, 16, 12), C.chrome);
  b.pop();
}

/** Double-tube rock sliders, and both exhausts out under them ahead of the back tyres. */
function sills(b: VehicleBuilder): void {
  for (const s of sides) {
    tube(
      b,
      [
        [s * 0.4, 0.07, -0.6],
        [s * 0.99, 0.085, -0.62],
        [s * 1.02, 0.085, 0.58],
        [s * 0.4, 0.07, 0.56],
      ],
      Z.Sides,
      0.03,
    );
    tube(
      b,
      [
        [s * 0.9, 0.1, -0.66],
        [s * 0.9, 0.1, 0.62],
      ],
      Z.Sides,
      0.03,
    );
    for (const z of [-0.4, -0.05, 0.3])
      b.rod(v(s * 0.4, 0.07, z), v(s * 1.0, 0.085, z), 0.02, C.bar, M.Metal, Z.Sides);
    for (let i = 0; i < 5; i++)
      b.block(s * 0.957, 0.1, -0.46 + i * 0.22, 0.09, 0.008, 0.16, C.bar, M.Metal, Z.Sides);
    // Three-inch side pipe: muffler inside the slider, then a turned-out tip.
    const pipe: [number, number, number][] = [
      [s * 0.24, 0.16, -1.0],
      [s * 0.3, 0.12, -0.62],
      [s * 0.64, 0.13, -0.42],
      [s * 0.7, 0.13, 0.3],
      [s * 0.94, 0.05, 0.56],
      [s * 1.06, 0.03, 0.62],
    ];
    continuousTube(
      b,
      pipe.map((p) => v(...p)),
      0.038,
      C.steel,
      Z.Trim,
      M.Metal,
      ROUND_BEND,
    );
    b.rod(v(s * 0.67, 0.13, -0.3), v(s * 0.69, 0.13, 0.22), 0.078, C.alloy, M.Metal, Z.Trim);
    const [tip, end] = [v(s * 0.985, 0.043, 0.583), v(s * 1.078, 0.027, 0.63)];
    b.rod(tip, end, 0.046, C.chrome, M.Metal, Z.Sides);
    b.rod(end, end.clone().lerp(tip, -0.02), 0.038, C.grille, M.Rubber, Z.Sides);
  }
}

/** The big-block's three-hole scoop standing out of the bonnet. */
function engine(b: VehicleBuilder): void {
  const base = bonnet(0, -1.4);
  // Rubber edge round the cut-out, and the tops of the engine in the dark below.
  b.block(0, base - 0.01, -1.39, 0.42, 0.03, 0.56, C.rubber, M.Rubber, Z.Front, 0.012);
  b.block(0, base + 0.016, -1.39, 0.36, 0.03, 0.5, C.grille, M.Rubber, Z.Front, 0.01);
  // Twin carburettors on the tunnel ram.
  for (const z of [-1.5, -1.27]) {
    b.block(0, base + 0.055, z, 0.17, 0.07, 0.16, C.alloy, M.Metal, Z.Front, 0.008);
    for (const s of sides) {
      b.block(s * 0.098, base + 0.05, z, 0.035, 0.05, 0.075, C.alloy, M.Metal, Z.Front, 0.008);
      b.rod(
        v(s * 0.13, base + 0.03, z + 0.05),
        v(s * 0.13, base + 0.06, z - 0.05),
        0.007,
        C.red,
        M.Rubber,
        Z.Front,
      );
    }
  }
  // Polished shell, open at the front and falling away to the back.
  const back = -1.14,
    front = -1.62;
  const foot = base + 0.09,
    peak = foot + 0.155,
    half = 0.185;
  const rows = [0, 0.02, 0.2, 0.45, 0.7, 0.88, 0.97, 1].map((t) => {
    const z = THREE.MathUtils.lerp(front, back, t),
      top = THREE.MathUtils.lerp(peak, foot + 0.045, t ** 2.4) - 0.045 * Math.max(0, (t - 0.88) / 0.12) ** 2,
      w = half * (1 - 0.16 * t);
    const section: [number, number][] = [
      [-1, 0],
      [-1, 0.3],
      [-0.99, 0.62],
      [-0.93, 0.85],
      [-0.8, 0.97],
      [-0.5, 1],
      [0, 1],
      [0.5, 1],
      [0.8, 0.97],
      [0.93, 0.85],
      [0.99, 0.62],
      [1, 0.3],
      [1, 0],
    ];
    return section.map(([x, h]) => v(x * w, foot + h * (top - foot), z));
  });
  const mouth = rows[0];
  const shell = (list: THREE.Vector3[][], sign: number, color: THREE.Color, slot: typeof b.slot) => {
    for (let i = 1; i < mouth.length; i++) {
      const strip = list.map((r) => [r[i - 1], r[i]]);
      const out = v((mouth[i - 1].x + mouth[i].x) / 2, i > 3 && i < 10 ? 0.4 : 0.02, 0).multiplyScalar(sign);
      press(b, strip, out, color, slot);
    }
  };
  b.tag = Z.Front;
  shell(rows, 1, C.alloy, M.Metal);
  shell(
    rows.slice(0, 5).map((r) => r.map((p) => v(p.x * 0.95, foot + (p.y - foot) * 0.94, p.z))),
    -1,
    C.grille,
    M.Rubber,
  );
  b.block(0, foot, (front + back) / 2, half * 1.9, 0.012, back - front, C.alloy, M.Metal, Z.Front);
  b.chain([...mouth, mouth[0]], 0.007, C.alloy, M.Metal, Z.Front);
  for (const s of sides)
    printOn(
      b,
      'cubes',
      Z.Front,
      (u, t) => v(s * (half * 0.955 + 0.003), foot + 0.022 + 0.085 * t, -1.4 - s * (u - 0.5) * 0.2),
      1,
    );
  // Three red butterflies on a shaft across the mouth.
  const mid = (foot + peak) / 2;
  b.block(0, mid, front + 0.05, half * 1.86, peak - foot - 0.012, 0.006, C.grille, M.Rubber, Z.Front);
  for (const x of [-0.115, 0, 0.115]) {
    b.rod(v(x, mid, front + 0.045), v(x, mid, front + 0.036), 0.05, C.red, M.Paint, Z.Front);
    b.ring(x, mid, front + 0.034, 0.053, 0.005, C.alloy, M.Metal, 'z', Z.Front);
  }
  b.rod(v(-half, mid, front + 0.032), v(half, mid, front + 0.032), 0.006, C.steel, M.Metal, Z.Front);
}

function underside(b: VehicleBuilder): void {
  // The rails step in between the front wheels, as Ford's do, for full lock on wide tyres.
  for (const s of sides) {
    b.block(s * 0.38, 0.09, 0.735, 0.08, 0.15, 3.03, C.frame, M.Metal, Z.Trim, 0.01);
    b.block(s * 0.315, 0.09, -1.45, 0.08, 0.15, 1.36, C.frame, M.Metal, Z.Trim, 0.01);
    b.block(s * 0.35, 0.09, -0.8, 0.15, 0.15, 0.08, C.frame, M.Metal, Z.Trim, 0.01);
  }
  for (const z of [-1.92, -0.62, 0.45, 1.95, 2.3])
    b.block(0, 0.08, z, z < -1 ? 0.62 : 0.76, 0.1, 0.07, C.frame, M.Metal, Z.Trim, 0.008);
  // Skid plate under the gearbox and transfer case, sump guard, and the transfer case above it.
  b.block(0, 0.0, -0.15, 0.74, 0.016, 1.06, C.steel, M.Metal, Z.Trim);
  for (const z of [-0.5, -0.25, 0, 0.25]) b.block(0, -0.009, z, 0.5, 0.006, 0.05, C.frame, M.Metal, Z.Trim);
  b.block(0, 0.12, -0.35, 0.3, 0.2, 0.8, C.steel.clone().multiplyScalar(0.6), M.Metal, Z.Trim, 0.03);
  b.block(0, 0.17, -1.3, 0.34, 0.16, 0.6, C.steel.clone().multiplyScalar(0.5), M.Metal, Z.Trim, 0.03);
}

/** What rides in the bed: the spare, the fuel cell, two cans and the high-lift jack. */
function bed(b: VehicleBuilder, wheel: THREE.BufferGeometry): void {
  // The floor narrows between the wheel tubs and is full width again behind them.
  const middle = (CAB_BACK + 2.24) / 2;
  b.block(0, BED - 0.015, middle, 1.0, 0.03, 2.24 - CAB_BACK, C.liner, M.Rubber, Z.Trim);
  for (const s of sides) b.block(s * 0.665, BED - 0.015, 2.09, 0.34, 0.03, 0.3, C.liner, M.Rubber, Z.Trim);
  for (let i = -5; i <= 5; i++)
    b.block(i * 0.1, BED + 0.004, middle, 0.03, 0.008, 1.5, C.bar, M.Rubber, Z.Trim);
  // The spare stands against the main hoop, held by a centre bolt through a plate.
  const r = spareRadius(wheel),
    half = spareSidewall(wheel);
  const hub = v(0, BED + r + 0.012, 0.785 + half + 0.012);
  b.tag = Z.Rear;
  mountSpare(b, wheel, hub, 'back', C.rubber);
  b.block(0, hub.y, 0.77, 1.5, 0.09, 0.012, C.bar, M.Metal, Z.Trim, 0.004);
  b.rod(v(0, hub.y, 0.77), v(0, hub.y, hub.z + 0.19), 0.012, C.steel, M.Metal, Z.Rear);
  b.block(0, hub.y, hub.z + 0.16, 0.2, 0.05, 0.02, C.bar, M.Metal, Z.Rear, 0.006);
  // Fuel cell in its cradle, with filler and vent.
  b.block(0, BED + 0.16, 1.66, 0.76, 0.28, 0.46, C.grille, M.Rubber, Z.Trim, 0.02);
  for (const x of [-0.27, 0.27])
    b.block(x, BED + 0.165, 1.66, 0.04, 0.3, 0.475, C.alloy, M.Metal, Z.Trim, 0.004);
  b.rod(v(0.12, BED + 0.3, 1.66), v(0.12, BED + 0.33, 1.66), 0.05, C.red, M.Paint, Z.Trim);
  b.rod(v(-0.1, BED + 0.3, 1.62), v(-0.1, BED + 0.36, 1.62), 0.012, C.steel, M.Metal, Z.Trim);
  for (const x of [-0.7, 0.7]) {
    b.block(x, BED + 0.02, 2.05, 0.22, 0.04, 0.36, C.bar, M.Metal, Z.Trim, 0.006);
    jerryCan(b, x, BED + 0.265, 2.05, {
      colour: new THREE.Color('#B5281C'),
      zone: Z.Trim,
      width: 0.17,
      ribX: x < 0 ? 0.087 : -0.087,
    });
  }
  // The jack lies along the left top rail.
  const jx = -0.79,
    jy = 1.35;
  b.block(jx, jy, 1.27, 0.022, 0.05, 1.16, C.red, M.Paint, Z.Roof, 0.004);
  for (let i = 0; i < 16; i++)
    b.rod(
      v(jx - 0.012, jy, 0.74 + i * 0.07),
      v(jx + 0.012, jy, 0.74 + i * 0.07),
      0.009,
      C.grille,
      M.Rubber,
      Z.Roof,
    );
  b.block(jx, jy, 0.86, 0.06, 0.13, 0.15, C.bar, M.Metal, Z.Roof, 0.012);
  b.rod(v(jx, jy + 0.05, 0.82), v(jx, jy + 0.05, 1.62), 0.013, C.steel, M.Metal, Z.Roof);
  for (const z of [0.98, 1.55]) b.rod(v(-0.695, TOP, z), v(jx, jy, z), 0.012, C.bar, M.Metal, Z.Roof);
  // Whip aerial with a flag on the right back corner.
  b.rod(v(0.81, BELT, 2.12), v(0.83, 2.25, 2.2), 0.004, C.rubber, M.Rubber, Z.Trim);
  press(
    b,
    [
      [v(0.83, 2.24, 2.2), v(0.83, 2.13, 2.19)],
      [v(0.84, 2.2, 2.38), v(0.84, 2.17, 2.37)],
    ],
    v(1, 0, 0),
    C.harness,
    M.Fabric,
  );
  press(
    b,
    [
      [v(0.829, 2.24, 2.2), v(0.829, 2.13, 2.19)],
      [v(0.839, 2.2, 2.38), v(0.839, 2.17, 2.37)],
    ],
    v(-1, 0, 0),
    C.harness,
    M.Fabric,
  );
}

export function addBigBroncoGear(
  b: VehicleBuilder,
  tuning: VehicleTuning,
  wheel: THREE.BufferGeometry,
): void {
  frontBar(b, tuning);
  rearBar(b, tuning);
  sills(b);
  engine(b);
  underside(b);
  bed(b, wheel);
  cage(b);
  roofLamps(b);
}

/** Two stacked pairs of boards side by side on the cage's cross tubes. */
export function buildBigBroncoPlank(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: index === 0 ? -0.36 : 0.36,
    y: TOP + TUBE,
    z: 1.27,
    zone: Z.Roof,
    supports: [0.78, 1.75],
  });
}
