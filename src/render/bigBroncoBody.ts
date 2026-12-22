import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { extrudeX, extrudeZ, inset, rounded as round, sideShape, type Vtx } from './bodyShapes';
import { cleanGeometry } from './bodyRefinement';
import { press } from './bodyPanels';
import { behind, closed, dense, lay, lining, quilt, rounded, sheet, well, type Line } from './measuredPanels';
import { movingWipers } from './wipers';
import { mirrorHead, stalk } from './mirrors';
import { bigBroncoColors as C, printOn } from './bigBroncoPaint';
import { addBigBroncoGear } from './bigBroncoGear';
import { addBigBroncoInterior } from './bigBroncoInterior';
import * as S from './bigBroncoShape';
export { buildBigBroncoPlank } from './bigBroncoGear';
export { buildBigBroncoWheel } from './bigBroncoWheel';

// The 1979 Bronco trail truck. Axes as in the game: x across, y up, z backwards, so the nose is at
// -z. The outlines are in bigBroncoShape.ts, with the photographs they were measured from.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const up = v(0, 1, 0),
  down = v(0, -1, 0);

/** Points [z, f(z)] along the car. */
const along = (from: number, to: number, f: (z: number) => number, step = 0.07): Line => {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const z = mix(from, to, i / n);
    return [z, f(z)];
  });
};
/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.0032) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);

// --- Bonnet and nose ------------------------------------------------------------------------

/** Where the scoop comes through. */
export const HOLE = { x: 0.2, front: -1.66, back: -1.12 };

/** The clamshell bonnet and the panel behind it, down to the crease on both sides. */
function bonnet(b: VehicleBuilder): void {
  const shares = [
    0, 0.1, 0.204, 0.3, 0.41, 0.46, 0.51, 0.6, 0.7, 0.78, 0.85, 0.9, 0.94, 0.97, 0.988, 0.996, 1,
  ];
  const stations = [
    -1.995,
    -1.96,
    -1.92,
    -1.87,
    -1.81,
    -1.74,
    HOLE.front,
    -1.56,
    -1.45,
    -1.34,
    -1.23,
    HOLE.back,
    -1.05,
    -0.95,
    S.BONNET,
  ];
  const back = [S.BONNET, -0.8, -0.74, -0.68, -0.63, S.DOOR];
  const row = (s: number, z: number) =>
    shares.map((f) => v(s * f * S.width(z), S.bonnet(f * S.width(z), z), z));
  for (const s of sides) {
    b.tag = Z.Front;
    // The front edge folds down to the bright surround, following its sweep in plan.
    const lip = (k: number) =>
      shares.map((f) => {
        const x = f * S.width(S.NOSE),
          z = mix(S.lip(x) + 0.004, -1.995, k),
          top = S.bonnet(f * S.width(-1.995), -1.995);
        return v(s * mix(x, f * S.width(-1.995), k), mix(S.CREASE, top, Math.sqrt(1 - (1 - k) ** 2)), z);
      });
    quilt(
      b,
      [...[0, 0.12, 0.3, 0.55, 0.8].map(lip), ...stations.map((z) => row(s, z))],
      -s,
      C.paint,
      M.Paint,
      true,
    );
    quilt(
      b,
      back.map((z) => row(s, z)),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    // Shut line across the back of the bonnet, round its shoulder and along the crease.
    gap(
      b,
      shares.map((f) => row(s, S.BONNET)[shares.indexOf(f)].add(v(0, 0.001, 0))),
      Z.Front,
    );
    gap(
      b,
      along(S.BONNET, -2.0, () => S.CREASE, 0.15).map(([z, y]) => v(s * (S.width(z) + 0.001), y, z)),
      Z.Front,
    );
    // Quick-release pins at the front corners.
    for (const [x, z] of [
      [0.6, -1.86],
      [0.6, -0.95],
    ]) {
      const y = S.bonnet(x, z);
      b.rod(v(s * x, y - 0.01, z), v(s * x, y + 0.007, z), 0.028, C.alloy, M.Metal, Z.Front);
      b.rod(v(s * x, y, z), v(s * x, y + 0.03, z), 0.006, C.steel, M.Metal, Z.Front);
      b.rod(v(s * x - 0.02, y + 0.018, z), v(s * x + 0.02, y + 0.018, z), 0.003, C.steel, M.Metal, Z.Front);
    }
  }
  // FORD spread across the front edge.
  printOn(
    b,
    'ford',
    Z.Front,
    (u, t) => {
      const x = 0.52 - 1.04 * u,
        z = -1.965 + 0.04 * t;
      return v(x, S.bonnet(x, z) + 0.004, z);
    },
    12,
  );
}

const rect = (x0: number, y0: number, x1: number, y1: number, r: number): Line =>
  rounded([
    [x0, y0, r],
    [x1, y0, r],
    [x1, y1, r],
    [x0, y1, r],
  ]);

const LAMP = { x: 0.81, y: 0.518, w: 0.2, h: 0.142 };
/** Headlamp lens centres. */
export const BIG_BRONCO_HEADLAMPS = sides.map((s) => ({ x: s * LAMP.x, y: LAMP.y, z: S.NOSE + 0.008 }));

function nose(b: VehicleBuilder): void {
  // One bright pressing: the grille opening in the middle and a deep black bucket for each lamp.
  const face =
    (s: number, out = 0) =>
    (x: number, y: number) =>
      v(s * x, y, S.lip(x) - out + 0.075 * (0.69 - y));
  const grille = rounded([
    [-0.548, 0.332, 0.03],
    [0.548, 0.332, 0.03],
    [0.628, 0.4, 0.05],
    [0.628, 0.632, 0.035],
    [-0.628, 0.632, 0.035],
    [-0.628, 0.4, 0.05],
  ]);
  const bucket = rounded([
    [0.672, 0.4, 0.03],
    [0.9, 0.4, 0.05],
    [0.925, 0.634, 0.045],
    [0.672, 0.634, 0.03],
  ]);
  const marker = rounded([
    [0.6, 0.322, 0.008],
    [0.875, 0.322, 0.008],
    [0.888, 0.376, 0.008],
    [0.652, 0.376, 0.012],
  ]);
  const mirrored = (line: Line): Line => line.map(([x, y]): [number, number] => [-x, y]).reverse();
  const outline = rounded([
    [-0.905, 0.302, 0.02],
    [0.905, 0.302, 0.02],
    [0.945, 0.46, 0.05],
    [0.945, S.CREASE, 0.012],
    [-0.945, S.CREASE, 0.012],
    [-0.945, 0.46, 0.05],
  ]);
  const holes = [grille, bucket, mirrored(bucket), marker, mirrored(marker)];
  b.tag = Z.Front;
  sheet(b, 1, dense(outline, 0.1), face(1, 0.012), C.chrome, M.Metal, holes, 0.12);
  // Rolled bright edges round the pressing and its openings, and the return to the wing.
  for (const line of [outline, grille, bucket, mirrored(bucket)])
    b.chain(lay(closed(line), face(1, 0.013)), 0.0065, C.chrome, M.Metal, Z.Front);
  const rim = lay(closed(dense(outline, 0.1)), face(1, 0.012));
  for (let i = 1; i < rim.length; i++) {
    const pair = [rim[i - 1], rim[i]];
    press(
      b,
      [pair, pair.map((p) => p.clone().add(v(0, 0, 0.05)))],
      pair[0].clone().sub(v(0, 0.5, pair[0].z)),
      C.chrome,
      M.Metal,
    );
  }
  // The black grille: three bars across a grid, set well back.
  well(b, lay(closed(grille), face(1, 0.012)), lay(closed(grille), face(1), 0.075), C.grille, M.Rubber);
  b.block(0, 0.48, S.NOSE + 0.1, 1.27, 0.32, 0.02, C.grille, M.Rubber, Z.Front);
  for (const y of [0.407, 0.482, 0.557])
    b.block(
      0,
      y,
      S.NOSE + 0.03 + 0.075 * (0.69 - y),
      y < 0.42 ? 1.2 : 1.25,
      0.018,
      0.045,
      C.liner,
      M.Metal,
      Z.Front,
      0.004,
    );
  for (let i = -8; i <= 8; i++)
    b.block(i * 0.0735, 0.482, S.NOSE + 0.052, 0.009, 0.29, 0.03, C.liner, M.Metal, Z.Front);
  for (const s of sides) {
    const at = face(s);
    const edge = closed(bucket);
    well(
      b,
      lay(edge, face(s, 0.012)),
      edge.map(([x, y]) => v(s * mix(x, LAMP.x, 0.1), mix(y, LAMP.y, 0.1), S.NOSE + 0.05)),
      C.grille,
      M.Rubber,
    );
    b.block(s * LAMP.x, 0.517, S.NOSE + 0.066, 0.25, 0.23, 0.03, C.grille, M.Rubber, Z.Front);
    // Rectangular sealed beam: bright rim, bowed lens and moulded flutes.
    const lens = rect(
      LAMP.x - LAMP.w / 2,
      LAMP.y - LAMP.h / 2,
      LAMP.x + LAMP.w / 2,
      LAMP.y + LAMP.h / 2,
      0.02,
    );
    const bow = (x: number, y: number) =>
      v(s * x, y, S.NOSE + 0.008 + 0.022 * Math.max(((x - LAMP.x) / 0.1) ** 2, ((y - LAMP.y) / 0.071) ** 2));
    b.tag = Z.Front;
    sheet(b, s, lens, bow, C.lamp, M.Headlamp, [], 0.05);
    b.chain(lay(closed(lens), bow), 0.006, C.chrome, M.Metal, Z.Front);
    b.block(s * LAMP.x, LAMP.y, S.NOSE + 0.045, LAMP.w, LAMP.h, 0.03, C.grille, M.Rubber, Z.Front);
    const flute = C.lamp.clone().multiplyScalar(0.84);
    for (let i = -4; i <= 4; i++) {
      const x = LAMP.x + i * 0.021;
      b.chain(
        [-0.06, 0, 0.06].map((d) => bow(x, LAMP.y + d).add(v(0, 0, -0.001))),
        0.0011,
        flute,
        M.Headlamp,
        Z.Front,
      );
    }
    // Amber lamp under each bucket.
    b.tag = Z.Front;
    sheet(b, s, marker, (x, y) => at(x, y).add(v(0, 0, -0.007)), C.amber, M.Amber, [], 0.12);
    for (let i = 1; i < 9; i++) {
      const x = 0.648 + i * 0.026;
      b.rod(
        at(x, 0.329).add(v(0, 0, -0.008)),
        at(x, 0.37).add(v(0, 0, -0.008)),
        0.0013,
        C.amber.clone().multiplyScalar(0.7),
        M.Amber,
        Z.Front,
      );
    }
  }
  // Closes the engine bay between the front wheels.
  b.block(0, 0.5, -1.86, 1.7, 0.36, 0.1, C.well, M.Rubber, Z.Trim);
  b.block(0, 0.4, -1.32, 0.7, 0.6, 0.98, C.well, M.Rubber, Z.Trim);
}

// --- Sides ----------------------------------------------------------------------------------

/** The three stripes over the crease, from the headlamps to the tail. */
const STRIPES = [
  [0.712, 0.742],
  [0.749, 0.785],
  [0.792, 0.822],
] as const;

/** Top of the lower panels: just under the crease, where the surface folds. */
const FOLD = S.CREASE - 0.004;

function side(b: VehicleBuilder, s: number): void {
  const at = S.skin(s);
  const wing: Line = [
    [-1.985, S.FRONT_LOW],
    ...S.FRONT_CUT,
    [S.DOOR, S.SILL],
    ...along(S.DOOR, -1.985, () => FOLD, 0.15),
  ];
  const rear: Line = [
    [S.DOOR, S.SILL],
    ...along(S.DOOR, S.REAR_CUT[0][0], () => S.SILL, 0.15).slice(1, -1),
    ...S.REAR_CUT,
    [2.3, S.REAR_LOW],
    ...along(S.tailAt(S.CREASE) - 0.012, S.DOOR, () => FOLD, 0.15),
  ];
  for (const [panel, cut, axle] of [
    [wing, S.FRONT_CUT, -S.AXLE],
    [rear, S.REAR_CUT, S.AXLE],
  ] as const) {
    const front = axle < 0;
    b.tag = front ? Z.Front : Z.Sides;
    sheet(b, s, panel, at, C.paint, M.Paint, [], 0.1);
    flare(b, s, cut);
    // Black housing over each tyre, up to the crease and in to the engine bay or bed.
    const inner = front ? 0.42 : 0.5,
      outer = front ? 0.925 : 0.95;
    const [z0, z1] = [cut[0][0] - 0.02, cut[cut.length - 1][0] + 0.02];
    extrudeX(
      b,
      sideShape([
        [z0, 0.672],
        [z1, 0.672],
        [z1, cut[cut.length - 1][1]],
        ...[...cut].reverse().map(([z, y]): Vtx => [z, y + 0.006]),
        [z0, cut[0][1]],
      ]),
      s > 0 ? inner : -outer,
      s > 0 ? outer : -inner,
      C.well,
      M.Rubber,
      Z.Trim,
      0.008,
      [[axle, -0.1]],
    );
  }
  // Closes the inside of the rear openings below the bed.
  b.block(s * 0.489, 0.4, S.AXLE, 0.02, 0.44, 1.24, C.well, M.Rubber, Z.Trim);

  // Over the crease: doors and quarters, rolling in to the belt.
  b.tag = Z.Sides;
  const levels = [1, 0.94, 0.86, 0.75, 0.62, 0.46, 0.3, 0.14, 0];
  quilt(
    b,
    levels.map((t) => {
      const y = mix(S.CREASE, S.BELT, t),
        end = S.tailAt(y) - 0.012;
      return Array.from({ length: 41 }, (_, i) => at(mix(S.DOOR, end, i / 40), y));
    }),
    s,
    C.paint,
  );
  // Shut lines.
  const shut = (points: Line) =>
    gap(
      b,
      dense(points, 0.05).map((p) => S.skin(s, 0.0008)(...p)),
    );
  gap(
    b,
    along(S.DOOR, S.TAIL - 0.02, () => S.CREASE, 0.2).map(([z, y]) => v(s * (S.width(z) - 0.004), y, z)),
    Z.Sides,
    0.0045,
  );
  shut([
    [S.DOOR + 0.035, S.SILL],
    [S.DOOR, 0.6],
    [S.DOOR, S.BELT],
  ]);
  shut([
    [S.DOOR_BACK, S.SILL],
    [S.DOOR_BACK, S.BELT],
  ]);

  // Stripes run from the headlamps to the tail lamps, broken at the doors.
  STRIPES.forEach(([low, high], i) => {
    for (const [from, to] of [
      [-1.83 + i * 0.045, S.DOOR - 0.006],
      [S.DOOR + 0.006, S.DOOR_BACK - 0.006],
      [S.DOOR_BACK + 0.006, 2.285],
    ]) {
      b.tag = from < S.DOOR ? Z.Front : Z.Sides;
      const rows = [high, mix(low, high, 0.5), low].map((y) =>
        along(from, to, () => y, 0.05).map((p) => S.skin(s, 0.0042)(...p)),
      );
      quilt(b, rows, s, C.stripes[i]);
    }
  });
  // Name on the wing over the stripes.
  const text = (id: 'badge', z: number, y: number, w: number, h: number) =>
    printOn(b, id, Z.Front, (u, t) => S.skin(s, 0.006)(z + s * -1 * (u - 0.5) * w, y + (t - 0.5) * h), 4);
  text('badge', -0.735, 0.875, 0.2, 0.05);

  // Door handle and lock.
  const pull = at(0.335, 0.865);
  b.block(pull.x + s * 0.006, pull.y, pull.z, 0.02, 0.034, 0.17, C.chrome, M.Metal, Z.Sides, 0.008);
  b.block(pull.x + s * 0.017, pull.y - 0.004, pull.z, 0.008, 0.018, 0.14, C.rubber, M.Rubber, Z.Sides);
  const lock = at(0.445 - 0.02, 0.862);
  b.rod(lock, lock.clone().add(v(s * 0.006, 0, 0)), 0.011, C.chrome, M.Metal, Z.Sides);

  // Rear quarters: the inner bed wall, over the tub and down to the floor behind it, and its cap.
  b.tag = Z.Trim;
  for (const [from, to, foot] of [
    [S.CAB_BACK, 1.94, 0.66],
    [1.94, 2.24, 0.34],
  ])
    press(
      b,
      [S.BELT, foot].map((y) => [from, to].map((z) => v(s * 0.835, y, z))),
      v(-s, 0, 0),
      C.liner,
      M.Rubber,
    );
  b.block(
    s * 0.848,
    S.BELT + 0.006,
    (S.CAB_BACK + 2.24) / 2,
    0.075,
    0.022,
    2.24 - S.CAB_BACK,
    C.bar,
    M.Metal,
    Z.Sides,
    0.008,
  );
  // Inside of the doors.
  press(
    b,
    [0.2, 0.6, 0.8, S.BELT].map((y) =>
      [-0.7, -0.2, 0.3, 0.66].map((z) => v(s * (S.sideAt(y, z) - 0.05), y, z)),
    ),
    v(-s, 0, 0),
    C.liner,
    M.Fabric,
  );

  // Flush fuel door on the left, as on the real truck.
  if (s < 0) {
    const door = rect(1.965, 0.5, 2.12, 0.65, 0.025);
    gap(
      b,
      closed(door).map((p) => S.skin(s, 0.001)(...p)),
      Z.Sides,
      0.0025,
    );
  }
  // Small trail mirror on a folding arm.
  const foot = v(s * (S.glassAt(1.0) + 0.012), 1.0, -0.44);
  b.block(foot.x, foot.y, foot.z, 0.03, 0.06, 0.07, C.bar, M.Metal, Z.Sides, 0.008);
  const reach = (x: number, y: number, z: number) => ({ x: foot.x + s * x, y, z });
  stalk(b, [reach(0.01, 1.02, -0.44), reach(0.09, 1.08, -0.43)], 0.01, C.bar);
  mirrorHead(b, s, reach(0.125, 1.14, -0.42), 0.15, 0.17, 0.05, C.bar);
}

/** A bolt-on flare: up from the panel, out over the tyre, and back under to the cut edge. */
function flare(b: VehicleBuilder, s: number, cut: Line): void {
  const n = cut.length - 1;
  const front = cut[0][0] < 0;
  const grown = (width: number) =>
    cut.map(([z, y], i): [number, number] => {
      // The flange narrows towards the grille, where there is little wing left.
      const d = front && width > 0 ? width * Math.min(1, 0.4 + 0.2 * i) : width;
      const a = cut[Math.max(0, i - 1)],
        c = cut[Math.min(n, i + 1)],
        dz = c[0] - a[0],
        dy = c[1] - a[1],
        l = Math.hypot(dz, dy);
      return [z - (dy / l) * d, y + (dz / l) * d];
    });
  b.tag = cut[0][0] < 0 ? Z.Front : Z.Sides;
  const row = (d: number, x: (z: number, y: number) => number) =>
    grown(d).map(([z, y]) => v(s * x(z, y), Math.min(y, S.CREASE - 0.006), z));
  const skin = (z: number, y: number) => S.sideAt(Math.min(y, S.CREASE), z);
  // The body narrows at the nose, so the outer edge keeps to one line.
  const rows = [
    row(0.066, (z, y) => skin(z, y) + 0.001),
    row(0.064, (z, y) => skin(z, y) + 0.012),
    row(0.05, (z, y) => skin(z, y) + 0.03),
    row(0.034, () => 1.052),
    row(0.014, () => 1.08),
    row(-0.004, () => 1.087),
    row(-0.02, () => 1.082),
    row(-0.02, () => 1.07),
    row(-0.006, () => 1.05),
    row(-0.008, (z, y) => skin(z, y) - 0.03),
  ];
  quilt(b, rows, s, C.flare, M.Rubber);
  // Close the feet.
  for (const i of [0, n]) {
    const foot = rows.map((r) => r[i]);
    const middle = foot.reduce((sum, p) => sum.add(p), v(0, 0, 0)).divideScalar(foot.length);
    press(b, [foot, foot.map(() => middle)], down, C.flare, M.Rubber);
  }
  // Button-head bolts along the flange.
  for (let i = 1; i < n; i++) {
    const p = rows[2][i].clone().lerp(rows[1][i], 0.5);
    b.rod(p, p.clone().add(v(s * 0.007, 0, 0)), 0.0075, C.steel, M.Metal, Z.Sides);
  }
}

// --- Cab ------------------------------------------------------------------------------------

const WINDOW: Vtx[] = [
  [-0.545, 0.985, 0.03],
  [-0.318, 1.392, 0.035],
  [0.302, 1.392, 0.05],
  [0.37, 0.985, 0.04],
];

function cab(b: VehicleBuilder): void {
  const { y, z, top, back, foot, head } = S.SCREEN;
  // The windscreen in its black rubber, on a flat plane.
  const slope = v(0, top - y, back - z),
    height = slope.length();
  slope.normalize();
  b.push(new THREE.Matrix4().makeBasis(v(1, 0, 0), slope, v(1, 0, 0).cross(slope)).setPosition(0, y, z));
  const pane: Vtx[] = [
    [-foot, -0.012, 0.05],
    [foot, -0.012, 0.05],
    [head, height, 0.05],
    [-head, height, 0.05],
  ];
  b.slot = M.Glass;
  b.tag = Z.Glass;
  b.geometry(new THREE.ShapeGeometry(new THREE.Shape(round(inset(pane, 0.03)))), C.glass);
  const surround = new THREE.Shape(round(pane));
  surround.holes.push(new THREE.Path(round(inset(pane, 0.036))));
  extrudeZ(b, surround, -0.014, 0.008, C.rubber, M.Rubber, Z.Front, 0.004);
  for (const x of [-0.5, 0.1]) {
    b.block(x, 0.012, -0.022, 0.034, 0.034, 0.036, C.rubber, M.Rubber, Z.Front, 0.008);
    if (movingWipers) continue;
    b.rod(v(x, 0.012, -0.034), v(x + 0.34, 0.07, -0.03), 0.007, C.chrome, M.Metal, Z.Front);
    b.rod(v(x + 0.1, 0.052, -0.02), v(x + 0.56, 0.082, -0.02), 0.009, C.rubber, M.Rubber, Z.Front);
  }
  b.pop();

  const head2 = S.ROOF.edge + 0.004;
  for (const s of sides) {
    const at = S.glazing(s);
    // The side of the cab in one piece, with a real hole for the window.
    const frame: Line = dense(
      [
        [-0.668, S.BELT - 0.012],
        [-0.438, head2],
        [S.backAt(head2), head2],
        [S.backAt(S.BELT), S.BELT - 0.012],
      ],
      0.12,
    );
    const hole = rounded(WINDOW);
    b.tag = Z.Sides;
    sheet(b, s, frame, at, C.paint, M.Paint, [hole], 0.2);
    lining(b, s, frame, at, 0.04, C.liner, M.Fabric, [hole], 0.3);
    const ring = closed(hole);
    b.tag = Z.Sides;
    well(b, lay(ring, at), lay(ring, behind(at, s, 0.04)), C.rubber, M.Rubber);
    b.chain(lay(ring, S.glazing(s, -0.001)), 0.0085, C.rubber, M.Rubber, Z.Sides);
    b.tag = Z.Glass;
    sheet(b, s, hole, S.glazing(s, 0.016), C.glass, M.Glass, [], 0.4);
    // Vent window post.
    b.rod(
      S.glazing(s, 0.012)(-0.285, 0.99),
      S.glazing(s, 0.012)(-0.235, 1.39),
      0.009,
      C.rubber,
      M.Rubber,
      Z.Sides,
    );
    // The ledge between the belt and the windows.
    b.tag = Z.Sides;
    const ledge = along(-0.7, S.CAB_BACK, () => 0, 0.2).map(([q]) => q);
    press(
      b,
      [
        ledge.map((q) => v(s * S.sideAt(S.BELT, Math.max(q, S.DOOR)), S.BELT, q)),
        ledge.map((q) => v(s * 0.862, S.BELT + 0.003, q)),
      ],
      up,
      C.paint,
    );
    // Front post, rolled round from the screen, with its lining.
    const levels = [0, 0.25, 0.5, 0.75, 1];
    const post = (t: number, depth: number) => {
      const h = mix(S.BELT - 0.01, S.ROOF.edge + 0.004, t),
        edge = mix(-0.668, -0.438, t),
        inner = mix(foot, head, (h - y) / (top - y)) - 0.006;
      const screen = v(s * (inner - depth * 0.4), h, S.screenAt(h) + 0.004 + depth),
        door = v(s * (S.glassAt(h) - depth), h, edge + depth * 0.4);
      return [
        screen,
        screen
          .clone()
          .lerp(door, 0.55)
          .add(v(s * 0.011, 0, -0.012)),
        door,
      ];
    };
    press(
      b,
      levels.map((t) => post(t, 0)),
      v(s, 0.3, -1),
      C.paint,
    );
    press(
      b,
      levels.map((t) => post(t, 0.036)),
      v(-s, 0, 1),
      C.liner,
      M.Fabric,
    );
  }

  // Back wall with its sliding window, from the bed floor to the roof.
  const wall =
    (off: number) =>
    (x: number, h: number): V =>
      v(-x, h, S.backAt(h) + off);
  const edge: Line = rounded([
    [-0.86, 0.34],
    [0.86, 0.34],
    [0.862, S.BELT],
    [0.7, head2, 0.03],
    [-0.7, head2, 0.03],
    [-0.862, S.BELT],
  ]);
  const slider = rect(-0.56, 1.03, 0.56, 1.35, 0.05);
  b.tag = Z.Rear;
  sheet(b, 1, edge, wall(0), C.paint, M.Paint, [slider], 0.25);
  lining(b, 1, edge, wall(0), 0.035, C.liner, M.Fabric, [slider], 0.4);
  well(b, lay(closed(slider), wall(0)), lay(closed(slider), wall(-0.035)), C.rubber, M.Rubber);
  b.chain(lay(closed(slider), wall(0.002)), 0.012, C.rubber, M.Rubber, Z.Rear);
  for (const x of [-0.19, 0.19])
    b.rod(wall(-0.012)(x, 1.03), wall(-0.012)(x, 1.35), 0.008, C.rubber, M.Rubber, Z.Rear);
  b.tag = Z.Glass;
  sheet(b, 1, slider, wall(-0.016), C.glass, M.Glass, [], 0.5);

  roof(b);
}

function roof(b: VehicleBuilder): void {
  const R = S.ROOF;
  const across = [0, 0.2, 0.4, 0.58, 0.72, 0.83, 0.91, 0.96, 0.99, 1];
  const length = [0, 0.02, 0.055, 0.11, 0.2, 0.4, 0.6, 0.8, 0.89, 0.945, 0.98, 1];
  for (const s of sides) {
    b.tag = Z.Roof;
    const rows = length.map((t) =>
      across.map((f) => {
        const z = mix(R.front, R.back, t);
        return v(s * f * R.half, S.roofAt(f * R.half, z), z);
      }),
    );
    quilt(b, rows, -s, C.paint, M.Paint, true);
    // Turned-down edge and the drip rail along each side.
    const rim = [...rows[0], ...rows.slice(1).map((r) => r[across.length - 1])];
    b.chain(
      rim.map((p) => p.clone().add(v(0, -0.004, 0))),
      0.009,
      C.paint,
      M.Paint,
      Z.Roof,
    );
  }
  // Trim over the screen, along the window sills and over the whole roof.
  b.rod(v(-0.7, R.edge - 0.006, -0.432), v(0.7, R.edge - 0.006, -0.432), 0.022, C.liner, M.Fabric, Z.Trim);
  for (const s of sides)
    b.block(s * 0.832, S.BELT - 0.006, -0.045, 0.07, 0.05, 1.37, C.liner, M.Fabric, Z.Trim, 0.008);
  b.block(
    0,
    R.edge - 0.012,
    (R.front + R.back) / 2,
    1.385,
    0.012,
    R.back - R.front - 0.05,
    C.liner,
    M.Fabric,
    Z.Trim,
  );
}

// --- Tail -----------------------------------------------------------------------------------

function tail(b: VehicleBuilder): void {
  const face =
    (out = 0) =>
    (x: number, y: number): V =>
      v(-x, y, S.tailAt(y) + out - 0.02 * (Math.abs(x) / 0.96) ** 8);
  b.tag = Z.Rear;
  // Tailgate and corners in one, with the pressed panel set in and the lamps cut out.
  const outline: Line = dense(
    [
      [-0.955, S.REAR_LOW],
      [0.955, S.REAR_LOW],
      [0.965, S.CREASE],
      [0.93, 0.83],
      [0.872, S.BELT],
      [-0.872, S.BELT],
      [-0.93, 0.83],
      [-0.965, S.CREASE],
    ],
    0.12,
  );
  const panel = rect(-0.77, 0.405, 0.77, 0.67, 0.035);
  sheet(b, 1, outline, face(), C.paint, M.Paint, [panel], 0.055);
  well(b, lay(closed(panel), face()), lay(closed(panel), face(-0.014)), C.paint, M.Paint);
  sheet(b, 1, panel, face(-0.014), C.paint, M.Paint, [], 0.055);
  printOn(b, 'tail', Z.Rear, (u, t) => face(-0.011)(-(u - 0.5) * 1.2, 0.448 + 0.18 * t), 10);
  gap(
    b,
    closed(rect(-0.865, 0.355, 0.865, 0.955, 0.02)).map((p) => face(0.0025)(...p)),
    Z.Rear,
  );
  // The same stripes across the top of the gate.
  STRIPES.forEach(([low, high], i) => {
    const rows = [high, mix(low, high, 0.5), low].map((y) =>
      Array.from({ length: 25 }, (_, k) => face(0.0045)(0.858 - k * 0.0715, y)),
    );
    quilt(b, rows, -1, C.stripes[i]);
  });
  // Bed side of the gate and its cap.
  press(
    b,
    [[-0.85, 0.85].map((x) => v(x, S.BELT, 2.2)), [-0.85, 0.85].map((x) => v(x, 0.34, 2.26))],
    v(0, 0, -1),
    C.liner,
    M.Rubber,
  );
  b.block(0, S.BELT + 0.005, 2.225, 1.75, 0.022, 0.07, C.bar, M.Metal, Z.Rear, 0.008);
  for (const s of sides) {
    // Tall lamps in a bright frame, wrapping on to the quarter.
    const lamp = rect(0.882, 0.402, 0.948, 0.775, 0.012);
    const on = (x: number, y: number) => {
      const p = face(0.012)(x, y);
      return v(-s * p.x, p.y, p.z);
    };
    b.tag = Z.Rear;
    const turned = (line: Line): Line => line.map(([x, y]): [number, number] => [-x, y]);
    const mirrored = (x: number, y: number) => on(-x, y).setX(s * -x);
    sheet(b, s, turned(lamp), mirrored, C.red, M.Red, [], 0.1);
    b.chain(lay(closed(turned(lamp)), mirrored), 0.011, C.chrome, M.Metal, Z.Rear);
    const reverse = turned(rect(0.888, 0.455, 0.942, 0.52, 0.004));
    sheet(b, s, reverse, (x, y) => mirrored(x, y).add(v(0, 0, 0.003)), C.lamp, M.Lamp, [], 0.1);
    b.tag = Z.Rear;
    // Closes the join between the gate and the quarter.
    const edge = [0.27, 0.4, 0.55, S.CREASE, 0.78, 0.88, S.BELT];
    press(
      b,
      [
        edge.map((y) => S.skin(s)(S.tailAt(y) - (y < 0.3 ? 0.06 : 0.012), y)),
        edge.map((y) => {
          const x =
            y <= S.CREASE
              ? mix(0.955, 0.965, (y - 0.27) / 0.42)
              : y < 0.83
                ? mix(0.965, 0.93, (y - S.CREASE) / 0.14)
                : mix(0.93, 0.872, (y - 0.83) / 0.135);
          const p = face()(x, y);
          return v(s * x, y, p.z);
        }),
      ],
      v(s, 0, 1),
      C.paint,
    );
  }
}

/** The 1979 Bronco trail rig: measured body, cut arches, half cab, cage, bars, engine and cabin. */
export function buildBigBroncoBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  bonnet(b);
  nose(b);
  for (const s of sides) side(b, s);
  cab(b);
  tail(b);
  addBigBroncoInterior(b);
  addBigBroncoGear(b, tuning, wheel);
  return cleanGeometry(b.build());
}
