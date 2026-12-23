import * as THREE from 'three';
import { hitchPoint } from '../data/trailers';
import { FJ40_FRONT_BUMPER, type VehicleTuning } from '../data/vehicle';
import { FJ40_SNORKEL_HEAD } from '../data/vehicles';
import { boardKinds } from '../data/tools';
import { numberPlate } from './bodyKit';
import { ROUND_BEND, continuousTube } from './bodyRefinement';
import { fj40Colors as C } from './fj40Paint';
import * as S from './fj40Shape';
import { buildFj40Wheel } from './fj40Wheel';
import { curve, dense, quilt, type Line } from './measuredPanels';
import { mountSpare, spareSidewall } from './spares';
import { buildStowedPair } from './stowedBoards';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { wheelBack } from './wheelBack';

// Chassis, bumpers and running gear of the FJ40, and the touring gear it carries in the game.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sides = [-1, 1];
const ink = new THREE.Color('#1C2022'),
  hook = new THREE.Color('#B3301F'),
  canvas = new THREE.Color('#6E6B52');

const tube = (
  b: VehicleBuilder,
  points: V[],
  r: number,
  zone: number,
  color = C.frame,
  slot: number = M.Metal,
) => continuousTube(b, points, r, color, zone, slot as typeof b.slot, ROUND_BEND);

// --- Under the body -------------------------------------------------------------------------------

function chassis(b: VehicleBuilder): void {
  const bar = (x: number, rail: [number, number][], w = 0.07, h = 0.13) => {
    for (let i = 1; i < rail.length; i++) {
      const [z0, y0] = rail[i - 1],
        [z1, y1] = rail[i];
      b.push()
        .translate(x, (y0 + y1) / 2, (z0 + z1) / 2)
        .rotate(-Math.atan2(y1 - y0, z1 - z0), 0, 0);
      b.block(0, 0, 0, w, h, Math.hypot(z1 - z0, y1 - y0) + 0.02, C.frame, M.Metal, Z.Trim, 0.008);
      b.pop();
    }
  };
  for (const s of sides) {
    // Narrow in front so the wheels can turn, then out under the cab and up over the back axle.
    bar(s * 0.335, [
      [-1.8, 0.118],
      [-1.5, 0.09],
      [-0.8, 0.07],
      [-0.66, 0.03],
    ]);
    b.rod(v(s * 0.335, 0.03, -0.7), v(s * 0.43, 0.0, -0.52), 0.048, C.frame, M.Metal, Z.Trim);
    bar(s * 0.43, [
      [-0.55, 0],
      [0.55, 0],
      [0.78, 0.07],
      [1.55, 0.07],
      [1.9, 0.1],
    ]);
    // Outriggers and body mounts.
    for (const z of [-0.5, 0.5])
      b.block(s * 0.57, 0.03, z, 0.24, 0.05, 0.05, C.frame, M.Metal, Z.Trim, 0.006);
    // The spring hangers.
    for (const z of [-1.61, -0.69, 0.69, 1.61])
      b.block(s * 0.455, 0.1, z, 0.12, 0.05, 0.05, C.frame, M.Metal, Z.Trim, 0.006);
  }
  for (const [z, y, w] of [
    [-1.62, 0.09, 0.66],
    [-0.5, -0.02, 0.86],
    [0.42, -0.02, 0.86],
    [1.4, 0.07, 0.86],
  ])
    b.block(0, y, z, w, 0.07, 0.07, C.frame, M.Metal, Z.Trim, 0.008);
  // Sump, bell housing, gearbox and transfer case.
  const cast = C.steel.clone().multiplyScalar(0.5);
  b.block(0, 0.11, -1.02, 0.28, 0.22, 0.7, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0, 0.08, -0.7), v(0, 0.08, -0.54), 0.16, cast);
  b.block(0, 0.05, -0.36, 0.22, 0.2, 0.38, cast, M.Metal, Z.Trim, 0.04);
  b.block(0.07, 0, -0.08, 0.3, 0.17, 0.19, cast, M.Metal, Z.Trim, 0.04);
  b.rod(v(0.12, 0.0, -0.16), v(0.08, -0.09, -1.02), 0.022, C.steel);
  b.rod(v(0.1, 0.01, 0.01), v(0.08, -0.09, 1.02), 0.026, C.steel);
  // One pipe down the right side, a silencer ahead of the axle, and out behind the right wheel.
  tube(
    b,
    [
      v(0.22, 0.08, -0.7),
      v(0.26, -0.07, -0.48),
      v(0.26, -0.07, 0.5),
      v(0.3, 0.03, 0.82),
      v(0.31, 0.07, 1.08),
      v(0.31, 0.07, 1.4),
      v(0.46, 0.0, 1.62),
      v(0.72, 0.028, 1.76),
      v(0.735, 0.03, 1.99),
    ],
    0.022,
    Z.Trim,
    C.steel,
  );
  b.rod(v(0.735, 0.03, 1.985), v(0.735, 0.03, 1.991), 0.0225, C.steel);
  b.rod(v(0.735, 0.03, 1.985), v(0.735, 0.03, 1.9915), 0.0195, C.rubber, M.Rubber);
  b.rod(v(0.26, -0.07, -0.1), v(0.26, -0.07, 0.38), 0.062, C.steel.clone().multiplyScalar(0.75));
}

/** Dark sheet metal between the body and the wheels: behind the rear tyres and round the engine. */
function wheelhouses(b: VehicleBuilder): void {
  const dark = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    b.block(x, y, z, w, h, d, C.well, M.Rubber, Z.Trim);
  for (const s of sides) {
    dark(s * 0.536, 0.265, 1.15, 0.01, 0.37, 0.9);
    dark(s * 0.655, 0.45, 1.15, 0.246, 0.01, 0.9);
    dark(s * 0.655, 0.265, 0.7, 0.246, 0.37, 0.01);
    dark(s * 0.655, 0.29, 1.6, 0.246, 0.32, 0.01);
    // Behind the front guard, closing the footwell from the wheel.
    dark(s * 0.53, 0.33, -0.655, 0.23, 0.5, 0.01);
  }
  // Under the floor, and the engine bay's dark lid and front.
  dark(0, 0.138, 0.13, 1.36, 0.008, 1.14);
  dark(0, 0.215, 1.27, 1.06, 0.008, 1.2);
  dark(0, 0.215, 1.745, 1.34, 0.008, 0.28);
  dark(0, 0.586, -1.05, 0.9, 0.01, 0.86);
  dark(0, 0.38, -0.45, 1.27, 0.44, 0.01);
}

// --- Bumpers --------------------------------------------------------------------------------------

/**
 * A pressed steel channel, open behind, that follows `plan` out from the middle of the truck on
 * both sides (from `plan`'s first point if that isn't the middle). `out` is -1 for the front.
 */
function channel(
  b: VehicleBuilder,
  plan: Line,
  y: number,
  height: number,
  deep: number,
  out: number,
  color: THREE.Color,
  zone: number,
): void {
  const path = dense(curve(plan), 0.09),
    h = height / 2;
  const profile = [
    [h, -deep],
    [h, -0.012],
    [h - 0.002, -0.0045],
    [h - 0.0055, -0.0012],
    [h - 0.012, 0],
    [-h + 0.012, 0],
    [-h + 0.0055, -0.0012],
    [-h + 0.002, -0.0045],
    [-h, -0.012],
    [-h, -deep],
  ];
  b.tag = zone;
  for (const s of sides) {
    const row = (dy: number, by: number) =>
      path.map(([x, z], i) => {
        const [ax, az] = path[Math.max(0, i - 1)],
          [cx, cz] = path[Math.min(path.length - 1, i + 1)],
          l = Math.hypot(cx - ax, cz - az);
        const nx = i || x ? (-out * (cz - az)) / l : 0,
          nz = i || x ? (out * (cx - ax)) / l : out;
        return v(s * (x + nx * by), y + dy, z + nz * by);
      });
    quilt(
      b,
      profile.map(([dy, by]) => row(dy, by)),
      -s * out,
      color,
      M.Metal,
    );
    // The inside, in shadow.
    quilt(
      b,
      profile.map(([dy, by]) => row(dy * 0.94, Math.min(by, -0.006))),
      s * out,
      C.frame,
      M.Metal,
    );
  }
}

function front(b: VehicleBuilder, tuning: VehicleTuning): void {
  const face = FJ40_FRONT_BUMPER.cz - FJ40_FRONT_BUMPER.hz,
    top = 0.183,
    low = 0.073,
    y = (top + low) / 2,
    half = 0.772;
  // A plain pressed channel with its ends swept back a little, bolted across the ends of the chassis.
  channel(
    b,
    [
      [0, face],
      [0.3, face + 0.001],
      [0.55, face + 0.009],
      [0.69, face + 0.021],
      [half - 0.02, face + 0.036],
      [half, face + 0.058],
      [half, face + 0.085],
    ],
    y,
    top - low,
    0.066,
    -1,
    C.bumper,
    Z.Front,
  );
  for (const s of sides) {
    b.block(s * 0.335, 0.125, -1.79, 0.09, 0.09, 0.07, C.frame, M.Metal, Z.Trim, 0.006);
    for (const dy of [-0.026, 0.026])
      b.rod(
        v(s * 0.335, y + dy, face + 0.004),
        v(s * 0.335, y + dy, face - 0.006),
        0.011,
        C.steel,
        M.Metal,
        Z.Front,
      );
    // Tow hooks under the chassis ends.
    tube(
      b,
      [
        v(s * 0.335, 0.05, -1.72),
        v(s * 0.335, 0.03, -1.86),
        v(s * 0.335, 0.008, -1.885),
        v(s * 0.335, -0.012, -1.86),
        v(s * 0.335, -0.006, -1.82),
      ],
      0.0105,
      Z.Front,
    );
  }

  // A compact winch on a plate over the bumper, its fairlead where the game's cable leaves.
  const m = tuning.winchMount,
    drum = m.z + 0.157;
  b.block(0, top + 0.006, drum + 0.005, 0.6, 0.012, 0.2, C.frame, M.Metal, Z.Front);
  for (const s of sides) {
    b.block(
      s * 0.145,
      (top + m.y + 0.07) / 2,
      drum,
      0.024,
      m.y + 0.07 - top,
      0.14,
      C.frame,
      M.Metal,
      Z.Front,
      0.01,
    );
    b.block(s * 0.25, top + 0.024, drum, 0.03, 0.03, 0.12, C.frame, M.Metal, Z.Front, 0.006);
  }
  b.rod(v(-0.135, m.y, drum), v(0.135, m.y, drum), 0.047, C.frame, M.Metal, Z.Front);
  for (let i = -12; i <= 12; i++) b.ring(i * 0.01, m.y, drum, 0.047, 0.005, C.steel, M.Metal, 'x', Z.Front);
  b.rod(v(-0.288, m.y, drum), v(-0.156, m.y, drum), 0.057, C.frame, M.Metal, Z.Front);
  b.rod(v(0.156, m.y, drum), v(0.25, m.y, drum), 0.061, C.frame, M.Metal, Z.Front);
  b.block(0.19, m.y + 0.064, drum, 0.015, 0.02, 0.062, C.steel, M.Metal, Z.Front, 0.005);
  const z = m.z + 0.014;
  for (const s of sides) {
    const x = m.x + s * 0.112,
      h = m.y + s * 0.031;
    b.block(x, m.y - 0.022, z + 0.05, 0.04, 0.142, 0.1, C.frame, M.Metal, Z.Front, 0.006);
    b.rod(v(x, m.y - 0.046, z), v(x, m.y + 0.046, z), 0.014, C.steel, M.Metal, Z.Front);
    b.rod(v(m.x - 0.098, h, z), v(m.x + 0.098, h, z), 0.014, C.steel, M.Metal, Z.Front);
  }
  b.rod(v(m.x, m.y, drum), v(m.x, m.y, m.z), 0.006, C.steel, M.Metal, Z.Front);
  b.block(m.x, m.y - 0.007, m.z, 0.023, 0.026, 0.021, hook, M.Paint, Z.Front, 0.004);
  b.ring(m.x, m.y - 0.032, m.z - 0.007, 0.018, 0.006, hook, M.Paint, 'z', Z.Front);
  numberPlate(b, 0, y - 0.004, face - 0.009, -1, 'FJ-40', ink);
  for (const x of [-0.162, 0.162])
    b.rod(v(x, y, face - 0.014), v(x, y, face - 0.018), 0.005, C.steel, M.Metal, Z.Front);
}

function rear(b: VehicleBuilder, tuning: VehicleTuning): void {
  // Two short bumpers on the crossmember, leaving the tow bar between them.
  channel(
    b,
    [
      [0.125, 2.03],
      [0.3, 2.03],
      [0.44, 2.03],
      [0.505, 2.018],
      [0.542, 1.985],
      [0.55, 1.94],
    ],
    0.108,
    0.158,
    0.05,
    1,
    C.bumper,
    Z.Rear,
  );
  for (const s of sides) {
    for (const [x, z] of [
      [0.2, 2.032],
      [0.4, 2.032],
    ]) {
      b.block(s * x, 0.108, 1.97, 0.05, 0.09, 0.09, C.frame, M.Metal, Z.Rear, 0.006);
      b.rod(v(s * x, 0.108, z - 0.004), v(s * x, 0.108, z + 0.004), 0.0095, C.steel, M.Metal, Z.Rear);
    }
    // Rubber flaps hang behind all four tyres.
    b.block(s * 0.7, -0.035, 1.598, 0.18, 0.36, 0.008, C.rubber, M.Rubber, Z.Trim);
    b.block(s * 0.7, -0.05, -0.396, 0.18, 0.24, 0.008, C.rubber, M.Rubber, Z.Trim);
  }
  // The tow bar and its ball, where the trailer couples.
  const ball = hitchPoint(tuning);
  b.block(ball.x, ball.y - 0.073, 2.01, 0.075, 0.026, 0.21, C.frame, M.Metal, Z.Rear, 0.006);
  b.rod(v(ball.x, ball.y - 0.06, ball.z), v(ball.x, ball.y - 0.015, ball.z), 0.013, C.steel, M.Metal, Z.Rear);
  b.slot = M.Metal;
  b.tag = Z.Rear;
  b.push().translate(ball.x, ball.y, ball.z);
  b.geometry(new THREE.SphereGeometry(0.025, 16, 10), C.chrome);
  b.pop();
  // The number plate on the right-hand back door, with a lamp over each end.
  const z = S.skinAt(S.ROUND, 0.47).z;
  numberPlate(b, 0.33, 0.47, z + 0.017, 1, 'FJ-40', ink);
  for (const x of [0.205, 0.455]) {
    b.block(x, 0.558, z + 0.018, 0.062, 0.032, 0.04, C.chrome, M.Metal, Z.Rear, 0.011);
    b.block(x, 0.541, z + 0.022, 0.044, 0.006, 0.026, C.lamp, M.Lamp, Z.Rear);
  }
}

// --- Touring gear ---------------------------------------------------------------------------------

/** Hub of the spare on its swinging carrier behind the left back door. */
export const FJ40_SPARE = { x: -0.42, y: 0.645, z: 2.1 };
/** The rack's deck, and the hub of the spare lying on it. */
const DECK = 1.578;
export const FJ40_ROOF_SPARE = { x: -0.24, z: 1.2 };

/**
 * The spare's carrier: a tube frame hinged on the left corner of the body, so it swings away
 * before either door opens, with a plate and three studs behind the wheel.
 */
function doorSpare(b: VehicleBuilder, wheel: THREE.BufferGeometry): void {
  const P = FJ40_SPARE,
    z = 1.957,
    hinge = -0.664;
  const rod = (from: V, to: V, r = 0.0125) => b.rod(from, to, r, C.frame, M.Metal, Z.Rear);
  rod(v(hinge, 0.2, z), v(hinge, 0.7, z), 0.015);
  for (const y of [0.225, 0.66]) {
    const skin = S.skinAt(S.uTail(-hinge), y).z;
    b.block(hinge, y, (skin + z) / 2, 0.05, 0.05, z - skin + 0.012, C.frame, M.Metal, Z.Rear, 0.005);
  }
  rod(v(hinge, 0.225, z), v(0.09, 0.225, z));
  rod(v(hinge, 0.66, z), v(P.x, 0.66, z));
  rod(v(P.x - 0.09, 0.225, z), v(P.x - 0.06, P.y, z));
  rod(v(P.x + 0.13, 0.225, z), v(P.x + 0.06, P.y, z));
  b.block(0.09, 0.225, 1.945, 0.05, 0.045, 0.04, C.frame, M.Metal, Z.Rear, 0.004);
  b.block(P.x, P.y, z, 0.2, 0.2, 0.014, C.frame, M.Metal, Z.Rear, 0.005);
  b.rod(v(P.x, P.y, z), v(P.x, P.y, P.z + 0.04), 0.062, C.frame, M.Metal, Z.Rear);
  b.tag = Z.Rear;
  mountSpare(b, wheel, P, 'back', C.rubber);
}

/** A tube rack clamped to the gutters, with luggage on the right and room for boards and a spare. */
function roofRack(b: VehicleBuilder, wheel: THREE.BufferGeometry): void {
  const half = 0.655,
    [front, back] = [-0.43, 1.83],
    top = DECK + 0.115;
  const hoop = (y: number, r: number) => {
    const c = 0.07;
    const corner = (x: number, z: number, dx: number, dz: number) => [
      v(x - dx * c, y, z),
      v(x - dx * c * 0.3, y, z - dz * c * 0.3),
      v(x, y, z - dz * c),
    ];
    const line = [
      v(0, y, front),
      ...corner(half, front, 1, -1),
      ...corner(half, back, 1, 1).reverse(),
      v(0, y, back),
    ];
    for (const s of sides)
      tube(
        b,
        line.map((p) => v(s * p.x, p.y, p.z)),
        r,
        Z.Roof,
      );
  };
  hoop(DECK, 0.0135);
  hoop(top, 0.0135);
  const posts = [-0.36, 0.0, 0.36, 0.72, 1.08, 1.44, 1.76];
  for (const s of sides) {
    for (const z of posts) b.rod(v(s * half, DECK, z), v(s * half, top, z), 0.009, C.frame, M.Metal, Z.Roof);
    // Legs reach out over the edge of the roof and grip the gutter.
    for (const z of [-0.04, 0.74, 1.52]) {
      const x = S.roofHalf(z);
      tube(
        b,
        [
          v(s * half, DECK, z),
          v(s * (x - 0.02), DECK - 0.03, z),
          v(s * (x + 0.012), DECK - 0.075, z),
          v(s * (x + 0.013), S.GUTTER + 0.02, z),
        ],
        0.0105,
        Z.Roof,
      );
      b.block(s * (x + 0.006), S.GUTTER + 0.002, z, 0.034, 0.05, 0.07, C.frame, M.Metal, Z.Roof, 0.005);
      b.rod(
        v(s * (x + 0.02), S.GUTTER + 0.012, z),
        v(s * (x + 0.034), S.GUTTER + 0.012, z),
        0.009,
        C.steel,
        M.Metal,
        Z.Roof,
      );
    }
  }
  for (const x of [-0.25, 0.25])
    for (const z of [front, back]) b.rod(v(x, DECK, z), v(x, top, z), 0.009, C.frame, M.Metal, Z.Roof);
  for (let i = 0; i < 12; i++)
    b.block(0, DECK, SLAT + i * 0.19, 2 * half, 0.012, 0.03, C.frame, M.Metal, Z.Roof);

  // The second spare lies flat on the deck under a clamp.
  const { x, z } = FJ40_ROOF_SPARE,
    deck = DECK + 0.006,
    hub = deck + spareSidewall(wheel) + 0.002;
  b.tag = Z.Roof;
  mountSpare(b, wheel, { x, y: hub, z }, 'up', C.rubber);
  b.block(x, deck + 0.02, z, 0.16, 0.04, 0.16, C.frame, M.Metal, Z.Roof, 0.008);
  b.rod(v(x, deck, z), v(x, hub + 0.09, z), 0.008, C.steel, M.Metal, Z.Roof);
  b.block(x, hub + 0.052, z, 0.19, 0.014, 0.05, C.frame, M.Metal, Z.Roof, 0.005);
  b.rod(v(x - 0.05, hub + 0.076, z), v(x + 0.05, hub + 0.076, z), 0.009, C.steel, M.Metal, Z.Roof);

  // A strapped canvas roll and a steel box.
  const floor = DECK + 0.007;
  b.block(0.4, floor + 0.11, 1.03, 0.38, 0.22, 0.72, canvas, M.Fabric, Z.Roof, 0.07);
  for (const dz of [-0.21, 0.21]) {
    for (const s of sides)
      b.block(0.4 + s * 0.191, floor + 0.105, 1.03 + dz, 0.006, 0.14, 0.034, C.rubber, M.Rubber, Z.Roof);
    b.block(0.4, floor + 0.222, 1.03 + dz, 0.26, 0.006, 0.034, C.rubber, M.Rubber, Z.Roof);
    b.block(0.596, floor + 0.12, 1.03 + dz, 0.008, 0.045, 0.044, C.steel, M.Metal, Z.Roof, 0.003);
    for (const s of sides)
      b.rod(
        v(0.4 + s * 0.191, floor + 0.172, 1.03 + dz),
        v(0.4 + s * 0.128, floor + 0.222, 1.03 + dz),
        0.004,
        C.rubber,
        M.Rubber,
        Z.Roof,
      );
  }
  const box = new THREE.Color('#4B5347');
  b.block(0.4, floor + 0.075, 0.16, 0.38, 0.15, 0.56, box, M.Paint, Z.Roof, 0.012);
  b.block(0.4, floor + 0.157, 0.16, 0.392, 0.024, 0.572, box, M.Paint, Z.Roof, 0.008);
  for (const dz of [-0.17, 0.17])
    b.block(0.596, floor + 0.13, 0.16 + dz, 0.01, 0.06, 0.036, C.steel, M.Metal, Z.Roof, 0.003);
  tube(
    b,
    [
      v(0.33, floor + 0.166, 0.16),
      v(0.34, floor + 0.192, 0.16),
      v(0.46, floor + 0.192, 0.16),
      v(0.47, floor + 0.166, 0.16),
    ],
    0.006,
    Z.Roof,
    C.steel,
  );
}
/** The rack's first cross slat. */
const SLAT = -0.34;

/**
 * A snorkel up the left windscreen post. Its flat box sits on the cowl over the vents, and its ram
 * head is where the engine draws its air in the water crossings (fj40Tuning.intake).
 */
function snorkel(b: VehicleBuilder): void {
  const H = FJ40_SNORKEL_HEAD;
  const x = -S.sideAt(0.56, -0.53),
    post = (y: number) =>
      v(-0.773 - 0.02 * THREE.MathUtils.smoothstep(y, 0.9, 1.35), y, S.screenZ(y) - 0.004);
  b.block(x - 0.03, 0.545, -0.535, 0.076, 0.2, 0.17, C.rubber, M.Rubber, Z.Front, 0.024);
  const r = 0.037;
  tube(
    b,
    [
      v(x - 0.034, 0.6, -0.525),
      v(x - 0.042, 0.71, -0.49),
      v(-0.757, 0.83, -0.35),
      post(0.95),
      post(1.33),
      v(H.x, H.y, S.screenZ(1.4) - 0.01),
      v(H.x, H.y, H.z + 0.07),
    ],
    r,
    Z.Front,
    C.rubber,
    M.Rubber,
  );
  // The ram head: a flared box facing forwards, with a mesh in its mouth.
  b.block(H.x, H.y, H.z + 0.004, 0.094, 0.108, 0.17, C.rubber, M.Rubber, Z.Front, 0.02);
  b.block(H.x, H.y, H.z - 0.076, 0.104, 0.12, 0.02, C.rubber, M.Rubber, Z.Front, 0.008);
  b.block(H.x, H.y, H.z - 0.0865, 0.082, 0.096, 0.004, C.steel.clone().multiplyScalar(0.4), M.Metal, Z.Front);
  for (let i = -2; i <= 2; i++)
    b.block(H.x, H.y + i * 0.019, H.z - 0.0895, 0.082, 0.005, 0.004, C.rubber, M.Rubber, Z.Front);
  // Two brackets hold it to the windscreen post.
  for (const y of [1.04, 1.25]) {
    const p = post(y);
    b.ring(p.x, y, p.z, r + 0.002, 0.0045, C.steel, M.Metal, 'y', Z.Front);
    b.block(
      (p.x - S.FRAME_X) / 2,
      y,
      p.z + 0.012,
      -p.x - S.FRAME_X + 0.01,
      0.022,
      0.01,
      C.steel,
      M.Metal,
      Z.Front,
    );
  }
}

export function addFj40Gear(b: VehicleBuilder, tuning: VehicleTuning, bare: boolean): void {
  chassis(b);
  wheelhouses(b);
  front(b, tuning);
  rear(b, tuning);
  // The radio aerial on the right of the cowl.
  const base = v(0.6, S.bonnetY(0.6, -0.335), -0.335);
  b.rod(base, v(base.x, base.y + 0.026, base.z), 0.013, C.rubber, M.Rubber, Z.Front);
  b.rod(base, v(base.x + 0.012, 1.56, base.z + 0.03), 0.0026, C.chrome, M.Metal, Z.Front);
  if (bare) return;
  doorSpare(b, wheelBack(buildFj40Wheel(tuning, 'cone')));
  roofRack(b, wheelBack(buildFj40Wheel(tuning, 'bare')));
  snorkel(b);
}

/** Index 0 or 1 of the two stacked pairs of recovery boards at the front of the rack. */
export function buildFj40Boards(index: number): THREE.BufferGeometry {
  return buildStowedPair('maxtrax', {
    x: index === 0 ? -0.455 : -0.09,
    y: DECK + 0.006,
    z: -0.4 + boardKinds.maxtrax.length / 2,
    zone: Z.Roof,
    supports: [SLAT + 0.19, SLAT + 4 * 0.19],
  });
}
