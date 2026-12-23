import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry } from './bodyRefinement';
import { addFj40Front, along, bolt, gap, steps } from './fj40Front';
import { addFj40Gear } from './fj40Gear';
import { addFj40Interior } from './fj40Interior';
import { fj40Colors as C, printOn } from './fj40Paint';
import * as S from './fj40Shape';
import {
  behind,
  closed,
  dense,
  lay,
  lining,
  quilt,
  rounded,
  ruled,
  sheet,
  shifted,
  tiled,
  well,
  type Line,
  type Surface,
} from './measuredPanels';
import { mirrorHead, stalk } from './mirrors';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { movingWipers } from './wipers';

// The FJ40 hardtop. Axes as in the game: x across, y up from the body origin 0.12 m above the
// parked hubs, z backwards, so the nose is at -z. The outlines are in fj40Shape.ts, with the
// photographs they were measured from.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const down = v(0, -1, 0);

const area = (line: Line) =>
  line.reduce((sum, [x, y], i) => {
    const [p, q] = line[(i + 1) % line.length];
    return sum + x * q - p * y;
  }, 0);
/** Moves an outline given along the car to distances round the body. */
const round = (line: [number, number, number?][]): Line => rounded(line).map(([z, y]) => [S.uAt(z), y]);

/** Glass in its thick black rubber, set into an opening. */
function glaze(b: VehicleBuilder, s: number, pane: Line, at: Surface, zone: number, r = 0.0085): void {
  const inward = area(pane) > 0 ? 1 : -1;
  const ring = lay(closed(pane), at);
  b.tag = zone;
  well(b, ring, lay(closed(pane), behind(at, s, 0.02)), C.rubber, M.Rubber);
  // A flat lip on the metal, then a rounded bead round the glass.
  b.chain(
    lay(closed(shifted(pane, -0.002 * inward, true)), behind(at, s, 0.002)),
    r,
    C.rubber,
    M.Rubber,
    zone,
  );
  b.chain(
    lay(closed(shifted(pane, 0.009 * inward, true)), behind(at, s, 0.006)),
    r * 0.72,
    C.rubber,
    M.Rubber,
    zone,
  );
  b.tag = Z.Glass;
  sheet(b, s, pane, behind(at, s, 0.0095), C.glass, M.Glass, [], 0.3);
}

// --- Tub and hardtop ------------------------------------------------------------------------------

const TAIL_LOW = 0.172;
/** The pressed panel in each back door: centre, half sizes and corner radius. */
const BACK_PANEL = [0.272, 0.457, 0.2, 0.146, 0.05] as const;
/** Lines up the body, close together round the back corner. */
const ROUND_LINES = [
  ...ruled(S.uAt(S.DOOR), S.uCorner(0), 0.09),
  ...steps(12).slice(1).map(S.uCorner),
  ...ruled(S.uCorner(1), S.ROUND, 0.12).slice(1),
];
/** Heights where the hardtop starts to lean in. */
const KINK = [0.639, 0.645, 0.652];
const REAR_DOOR = { low: 0.252, high: 1.297, out: 0.531 };

function tub(b: VehicleBuilder, s: number): void {
  b.tag = Z.Sides;
  const F = S.DOOR_BACK + 0.0035;
  const bottom: Line = [
    [S.ROUND, TAIL_LOW],
    ...steps(8).map((t): [number, number] => [S.uCorner(1 - t), TAIL_LOW]),
    ...S.REAR_ARCH.map(([z, y]): [number, number] => [S.uAt(z), y]).reverse(),
  ];
  // One pressing: the rear quarter, the strip under the back doors and the sill under the front door.
  tiled(
    b,
    s,
    [
      ...along(F, 1.7, () => S.BELT - 0.0015, 0.2),
      ...steps(8).map((t): [number, number] => [S.uCorner(t), S.BELT - 0.0015]),
      [S.uTail(REAR_DOOR.out + 0.003), S.BELT - 0.0015],
      [S.uTail(REAR_DOOR.out + 0.003), REAR_DOOR.low - 0.004],
      [S.ROUND, REAR_DOOR.low - 0.004],
      ...bottom,
      [S.uAt(S.DOOR - 0.004), S.SILL],
      [S.uAt(S.DOOR - 0.004), S.DOOR_LOW - 0.004],
      [S.uAt(F), S.DOOR_LOW - 0.004],
    ],
    S.skin(s),
    C.paint,
    ROUND_LINES,
    ruled(S.SILL, S.BELT, 0.06),
  );
  // The rear opening's rolled edge, and the turned-under edge round the back.
  const arch = S.REAR_ARCH.map(([z, y]): [number, number] => [S.uAt(z), y]);
  const inset = (by: number, out: number) =>
    shifted(S.REAR_ARCH, by).map(([z, y]) => S.skin(s, out)(S.uAt(z), Math.max(S.SILL, y)));
  quilt(b, [inset(0.011, 0.0006), inset(0.006, 0.0032), inset(0.0008, 0.0032), inset(0, 0.0005)], s, C.paint);
  press(b, [lay(arch, S.skin(s)), lay(arch, S.skin(s, -0.022))], down, C.under, M.Paint);
  const hem = bottom.slice(0, 10);
  press(b, [lay(hem, S.skin(s)), lay(hem, S.skin(s, -0.03))], down, C.under, M.Paint);

  // The hardtop's side: bolted to the tub at the belt, wrapping the corner to the back doors.
  const at = S.skin(s, 0.0015),
    high = S.GUTTER + 0.004;
  b.tag = Z.Roof;
  const small = round([
    [1.419, 0.858, 0.014],
    [1.609, 0.858, 0.06],
    [1.606, 1.281, 0.06],
    [1.419, 1.281, 0.014],
  ]);
  const large = round([
    [0.707, 0.858, 0.06],
    [1.397, 0.858, 0.014],
    [1.397, 1.284, 0.014],
    [0.707, 1.287, 0.06],
  ]);
  const wrap = dense(
    closed(
      rounded([
        [S.uAt(1.706), 0.86, 0.055],
        [S.uTail(0.562), 0.86, 0.055],
        [S.uTail(0.572), 1.277, 0.055],
        [S.uAt(1.704), 1.281, 0.055],
      ]),
    ),
  ).slice(0, -1);
  const edge: Line = [
    ...steps(4).map((t): [number, number] => [mix(S.uAt(0.633), S.uAt(1.7), t), high]),
    ...steps(8).map((t): [number, number] => [S.uCorner(t), high]),
    [S.ROUND, high],
    [S.ROUND, REAR_DOOR.high + 0.004],
    [S.uTail(REAR_DOOR.out + 0.004), REAR_DOOR.high + 0.004],
    [S.uTail(REAR_DOOR.out + 0.004), S.BELT + 0.002],
    ...steps(8).map((t): [number, number] => [S.uCorner(1 - t), S.BELT + 0.002]),
    [S.uAt(0.675), S.BELT + 0.002],
    [S.uAt(0.664), 0.656],
    [S.uAt(0.647), 0.656],
    [S.uAt(0.647), 0.845],
    [S.uAt(0.633), 0.86],
  ];
  tiled(b, s, edge, at, C.paint, ROUND_LINES, ruled(S.BELT, high, 0.07, KINK), [small, large, wrap]);
  lining(b, s, edge, at, 0.024, C.roof, M.Fabric, [small, large, wrap], 0.12);
  // The filler under the hardtop's step by the door.
  sheet(
    b,
    s,
    [
      [S.uAt(F), S.BELT - 0.002],
      [S.uAt(0.674), S.BELT - 0.002],
      [S.uAt(0.663), 0.654],
      [S.uAt(F), 0.654],
    ],
    S.skin(s),
    C.paint,
  );
  for (const pane of [small, large]) glaze(b, s, pane, at, Z.Sides);
  glaze(b, s, wrap, at, Z.Rear);
  // The sliding pane's catch.
  b.block(
    s * (S.sideAt(1.06, 1.42) - 0.012),
    1.06,
    1.436,
    0.02,
    0.034,
    0.014,
    C.rubber,
    M.Rubber,
    Z.Trim,
    0.004,
  );
  // The seam at the belt runs round to the back doors.
  gap(
    b,
    lay(
      [
        [S.uAt(0.648), 0.655],
        [S.uAt(0.664), 0.655],
        [S.uAt(0.675), S.BELT],
        ...along(0.7, 1.7, () => S.BELT, 0.25),
        ...steps(10).map((t): [number, number] => [S.uCorner(t), S.BELT]),
        [S.uTail(REAR_DOOR.out + 0.004), S.BELT],
      ],
      S.skin(s, 0.0004),
    ),
    Z.Sides,
    0.003,
  );
}

/** The step under the door: chequer plate with a rolled front edge. */
function step(b: VehicleBuilder, s: number): void {
  const [front, back] = [-0.392, 0.468],
    out = 0.829;
  const run = (y: number, x: number) => [front, back].map((z) => v(s * x, y, z));
  b.tag = Z.Sides;
  quilt(
    b,
    [run(0.057, 0.735), run(0.0555, out - 0.012), run(0.052, out - 0.003), run(0.045, out)],
    -s,
    C.paint,
  );
  press(b, [run(0.045, out), run(0.022, out)], v(s, 0, 0), C.paint);
  press(b, [run(0.022, out), run(0.022, 0.735)], down, C.under, M.Paint);
  for (const z of [front, back]) {
    const face = [v(s * 0.735, 0.057, z), v(s * (out - 0.004), 0.053, z)];
    press(b, [face, face.map((p) => v(p.x, 0.022, z))], v(0, 0, z < 0 ? -1 : 1), C.paint);
  }
  // Raised diamonds, alternately turned.
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 26; i++) {
      const z = front + 0.026 + i * 0.0322 + (row % 2) * 0.006,
        x = 0.754 + row * 0.026,
        a = (i + row) % 2 ? 0.7 : -0.7,
        y = 0.0578 - row * 0.0005;
      const tip = [
        v(Math.sin(a) * 0.0125, 0, Math.cos(a) * 0.0125),
        v(Math.cos(a) * 0.0042, 0, -Math.sin(a) * 0.0042),
      ];
      const at = (p: V, k: number, up: number) => v(s * (x + p.x * k), y + up, z + p.z * k);
      const top = at(tip[0], 0, 0.0028),
        ring = [at(tip[0], 1, 0), at(tip[1], 1, 0), at(tip[0], -1, 0), at(tip[1], -1, 0)];
      b.slot = M.Paint;
      for (let k = 0; k < 4; k++) {
        const [p, q] = [ring[k], ring[(k + 1) % 4]];
        const n = q.clone().sub(p).cross(top.clone().sub(p));
        if (n.y > 0) b.tri(p, q, top, C.paint);
        else b.tri(q, p, top, C.paint);
      }
    }
}

// --- Front doors ----------------------------------------------------------------------------------

function door(b: VehicleBuilder, s: number): void {
  const F = S.DOOR + 0.003,
    R = S.DOOR_BACK - 0.0035,
    top = S.DOOR_TOP;
  const at = S.skin(s, (u, y) => S.doorPress(S.zAt(u), y));
  const outline = rounded([
    [F, S.DOOR_LOW, 0.085],
    [R, S.DOOR_LOW, 0.085],
    [R, 0.843, 0.006],
    [R - 0.014, 0.861, 0.006],
    [R - 0.014, top],
    [S.doorFront(top) + 0.004, top],
    [S.doorFront(0.86) + 0.004, 0.86, 0.02],
  ]);
  const edge = dense(closed(outline), 0.05)
    .slice(0, -1)
    .map(([z, y]): [number, number] => [S.uAt(z), y]);
  const slope = (y: number) => S.doorFront(y) + 0.066;
  const pane = round([
    [slope(0.865), 0.865, 0.045],
    [0.566, 0.865, 0.045],
    [0.566, 1.288, 0.045],
    [slope(1.288), 1.288, 0.05],
  ]);
  b.tag = Z.Sides;
  const P = S.DOOR_PANEL;
  const bend = (from: number, to: number, n = 5) => steps(n).map((t) => mix(from, to, t));
  tiled(
    b,
    s,
    edge,
    at,
    C.paint,
    ruled(S.DOOR, S.DOOR_BACK, 0.05, [
      ...bend(P.front, P.front + P.soft),
      ...bend(P.back - P.soft, P.back),
    ]).map(S.uAt),
    ruled(S.DOOR_LOW, top, 0.06, [
      ...bend(P.low, P.low + P.soft),
      ...bend(S.FOLD.low, S.FOLD.top - 0.006, 6),
      ...bend(P.high - P.soft, P.high),
    ]),
    [pane],
  );
  // Its folded edge, and the painted inside.
  const rim = lay(closed(edge), S.skin(s, 0.002)),
    fold = lay(closed(edge), S.skin(s, -0.031)),
    middle = at(S.uAt(0.21), 0.7);
  for (let i = 1; i < rim.length; i++)
    press(b, [rim.slice(i - 1, i + 1), fold.slice(i - 1, i + 1)], rim[i].clone().sub(middle), C.paint);
  b.tag = Z.Trim;
  lining(b, s, edge, S.skin(s), 0.03, C.paint, M.Paint, [pane], 0.14);
  b.tag = Z.Sides;
  // The pressed lip round the glass.
  const inward = area(pane) > 0 ? 1 : -1;
  b.chain(lay(closed(shifted(pane, -0.02 * inward, true)), at), 0.0032, C.paint, M.Paint, Z.Sides);
  glaze(b, s, pane, at, Z.Sides, 0.0065);
  // The bar between the drop glass and the quarter glass.
  const bar = [0.868, 1.0, 1.15, 1.286].map((y): [number, number] => [S.uAt(0.045), y]);
  b.chain(lay(bar, S.skin(s, -0.004)), 0.0085, C.rubber, M.Rubber, Z.Sides);
  // The shut line: round the foot of the door and up both edges.
  gap(
    b,
    lay(
      dense(
        [
          ...rounded([
            [S.doorFront(top), top],
            [S.DOOR, 0.86, 0.02],
            [S.DOOR, S.DOOR_LOW - 0.003, 0.088],
            [S.DOOR_BACK, S.DOOR_LOW - 0.003, 0.088],
            [S.DOOR_BACK, 0.845, 0.006],
            [0.629, 0.863, 0.006],
            [0.629, top],
          ]),
        ],
        0.07,
      ).map(([z, y]): [number, number] => [S.uAt(z), y]),
      S.skin(s, 0.0012),
    ),
    Z.Sides,
    0.0034,
  );

  // Pull handle in its chrome tray, and the lock above it.
  const h = 0.586,
    mid = 0.494,
    face = S.sideAt(h, mid) + S.doorPress(mid, h);
  b.push()
    .translate(s * face, h, mid)
    .rotate(0, s * Math.atan2(S.sideAt(h, 0.56) - S.sideAt(h, 0.43), 0.13), 0);
  b.block(0, 0, 0, 0.007, 0.052, 0.142, C.chrome, M.Metal, Z.Sides, 0.003);
  b.block(s * 0.003, 0, 0, 0.004, 0.038, 0.126, C.steel, M.Metal, Z.Sides);
  b.block(s * 0.0125, 0.004, 0, 0.012, 0.024, 0.122, C.chrome, M.Metal, Z.Sides, 0.005);
  b.pop();
  const lock = S.sideAt(0.704, 0.585) + 0.009;
  b.rod(
    v(s * (lock - 0.008), 0.704, 0.585),
    v(s * (lock + 0.002), 0.704, 0.585),
    0.0095,
    C.chrome,
    M.Metal,
    Z.Sides,
  );
  b.rod(v(s * lock, 0.704, 0.585), v(s * (lock + 0.0032), 0.704, 0.585), 0.004, C.steel, M.Metal, Z.Sides);

  // Two external hinges: a rounded leaf bolted to the door and a square one to the cowl.
  for (const y of [0.77, 0.396]) {
    const out = (z: number) => S.sideAt(y, z) + 0.0095;
    const leaf = rounded([
      [S.DOOR + 0.008, y - 0.03, 0.006],
      [-0.108, y - 0.03, 0.028],
      [-0.108, y + 0.03, 0.028],
      [S.DOOR + 0.008, y + 0.03, 0.006],
    ]).map(([z, h]): [number, number] => [S.uAt(z), h]);
    const top = S.skin(s, 0.0155);
    b.tag = Z.Sides;
    sheet(b, s, leaf, top, C.paint, M.Paint, [], 0.1);
    const ring = lay(closed(leaf), top);
    press(b, [ring, lay(closed(leaf), S.skin(s, 0.006))], v(s, 0, 0), C.paint);
    for (const dy of [-0.018, 0.018]) bolt(b, v(s * (out(-0.18) + 0.006), y + dy, -0.18), v(s, 0, 0));
    bolt(b, v(s * (out(-0.128) + 0.006), y, -0.128), v(s, 0, 0));
    const pin = S.sideAt(y, S.DOOR) + 0.0135;
    b.rod(v(s * pin, y - 0.036, S.DOOR), v(s * pin, y + 0.036, S.DOOR), 0.0082, C.paint, M.Paint, Z.Sides);
    b.block(
      s * (S.sideAt(y, -0.24) + 0.004),
      y,
      -0.2425,
      0.012,
      0.058,
      0.032,
      C.paint,
      M.Paint,
      Z.Sides,
      0.004,
    );
  }

  // The mirror on its arm from the front of the door.
  const foot = v(s * (S.sideAt(0.81, -0.03) + 0.012), 0.81, -0.03);
  b.block(foot.x, 0.81, foot.z, 0.022, 0.05, 0.036, C.steel, M.Metal, Z.Sides, 0.006);
  stalk(
    b,
    [
      v(foot.x + s * 0.012, 0.82, foot.z),
      v(foot.x + s * 0.05, 0.86, foot.z + 0.002),
      v(s * 0.895, 0.875, foot.z + 0.004),
      v(s * 0.9, 0.93, foot.z + 0.004),
    ],
    0.0065,
    C.chrome,
  );
  mirrorHead(b, s, { x: s * 0.905, y: 0.965, z: foot.z - 0.012 }, 0.118, 0.178, 0.034, C.steel, 0.12);
}

// --- Windscreen -----------------------------------------------------------------------------------

function screen(b: VehicleBuilder): void {
  const at: Surface = (x, y) => v(x, y, S.screenZ(y));
  const LOW = S.SCREEN.y,
    TOP = S.GUTTER + 0.002,
    half = S.FRAME_X;
  const pane = rounded([
    [-0.676, 0.944, 0.062],
    [0.676, 0.944, 0.062],
    [0.668, 1.322, 0.05],
    [-0.668, 1.322, 0.05],
  ]);
  const edge = dense(
    [
      [-half, LOW],
      [half, LOW],
      [half, TOP],
      [-half, TOP],
    ],
    0.12,
  );
  b.tag = Z.Front;
  sheet(b, 1, edge, at, C.paint, M.Paint, [pane], 0.09);
  lining(b, 1, edge, at, 0.03, C.paint, M.Paint, [pane], 0.2);
  glaze(b, 1, pane, at, Z.Front, 0.0105);
  const z = (y: number) => S.screenZ(y);
  for (const s of sides) {
    // The post: a flat return along the side with a raised channel for the door's seal.
    const rows = [
      [0, 0],
      [0.0035, 0.003],
      [0.0045, 0.01],
      [0.003, 0.02],
      [0.001, 0.028],
      [0.003, 0.036],
      [0.002, 0.046],
      [0, 0.06],
    ].map(([out, back]) =>
      steps(4).map((t) => {
        const y = mix(LOW - 0.012, TOP, t),
          reach = Math.min(back, S.doorFront(y) - z(y) - 0.004);
        return v(s * (half + out), y, z(y) + reach);
      }),
    );
    b.tag = Z.Sides;
    quilt(b, rows, s, C.paint);
    // Its inner side, seen from the seats.
    b.tag = Z.Trim;
    quilt(
      b,
      [rows[0], rows[7]].map((row) => row.map((p) => v(s * (half - 0.03), p.y, p.z))),
      -s,
      C.paint,
    );
    b.tag = Z.Sides;
    press(b, [rows[7], rows[7].map((p) => v(p.x - s * 0.045, p.y, p.z + 0.004))], v(0, 0, 1), C.paint);
    // The hinge plates the screen folds on: one on the frame, one on the cowl below it.
    const plate = (points: Line, face: Surface, out: number, holes: Line) => {
      const front = (x: number, y: number) => face(x, y).add(v(0, 0, -out));
      b.tag = Z.Front;
      sheet(b, 1, points, front, C.paint, M.Paint, [], 0.2);
      press(b, [lay(closed(points), front), lay(closed(points), face)], v(s, 0.2, -1), C.paint);
      for (const [x, y] of holes) bolt(b, front(x, y), v(0, 0.2, -1), 0.0068);
    };
    const on = (list: [number, number, number][]): Line => {
      const line = rounded(list).map(([x, y]): [number, number] => [s * x, y]);
      return s > 0 ? line : line.reverse();
    };
    plate(
      on([
        [0.585, 0.882, 0.012],
        [0.71, 0.882, 0.004],
        [0.71, 0.972, 0.012],
        [0.682, 0.972, 0.012],
        [0.6, 0.905, 0.012],
      ]),
      at,
      0.005,
      [
        [s * 0.696, 0.955],
        [s * 0.696, 0.9],
        [s * 0.612, 0.895],
        [s * 0.668, 0.94],
      ],
    );
    const x = half - 0.006;
    b.rod(
      v(s * (x - 0.03), 0.874, z(0.874) - 0.006),
      v(s * (x + 0.014), 0.874, z(0.874) - 0.006),
      0.0085,
      C.paint,
      M.Paint,
      Z.Front,
    );
    b.block(
      s * (S.sideAt(0.8, -0.278) + 0.001),
      0.818,
      -0.278,
      0.012,
      0.09,
      0.05,
      C.paint,
      M.Paint,
      Z.Front,
      0.004,
    );
    for (const [y, dz] of [
      [0.848, -0.29],
      [0.848, -0.264],
      [0.79, -0.29],
    ])
      bolt(b, v(s * (S.sideAt(0.8, dz) + 0.009), y, dz), v(s, 0, 0), 0.006);
  }
  // The dark joint where the frame stands on the cowl.
  gap(
    b,
    [-0.7, -0.35, 0, 0.35, 0.7].map((x) => v(x, LOW + 0.001, z(LOW) - 0.001)),
    Z.Front,
    0.0042,
  );
  // The wiper motor's cover, on the passenger's side.
  b.block(-0.445, 0.922, z(0.922) - 0.032, 0.27, 0.094, 0.07, C.paint, M.Paint, Z.Front, 0.024);
  // Two wipers, parked along the foot of the glass towards the passenger's side.
  for (const pivot of FJ40_WIPERS) {
    const near = (x: number, y: number, off: number) => v(x, y, z(y) - off);
    b.rod(near(pivot, 0.916, -0.002), near(pivot, 0.916, 0.026), 0.0115, C.rubber, M.Rubber, Z.Front);
    if (movingWipers) continue;
    b.rod(near(pivot, 0.916, 0.024), near(pivot - 0.135, 0.974, 0.02), 0.0062, C.rubber, M.Rubber, Z.Front);
    b.rod(
      near(pivot - 0.135, 0.974, 0.02),
      near(pivot - 0.2, 0.981, 0.018),
      0.0045,
      C.rubber,
      M.Rubber,
      Z.Front,
    );
    b.rod(
      near(pivot - 0.035, 0.972, 0.0125),
      near(pivot - 0.375, 0.984, 0.0125),
      0.0052,
      C.rubber,
      M.Rubber,
      Z.Front,
    );
  }
}
/** Where the wipers pivot, across the frame. */
export const FJ40_WIPERS = [0.385, -0.115];

// --- Roof -----------------------------------------------------------------------------------------

/** The roof cap's outline, drawn in by `d`: the same number of points for every `d`. */
function roofRing(d: number, y: number): V[] {
  const { front, back } = S.ROOF;
  const points: V[] = [];
  const f = front + d,
    r = back - d,
    rf = Math.max(0.1 - d * 0.55, 0.02),
    rb = Math.max(0.215 - d * 0.55, 0.03);
  const half = (z: number) => Math.max(0.02, S.roofHalf(z) - d);
  const arc = 8,
    long = 14,
    across = 8;
  // Up the right side from the front, round the back and down the left.
  for (let i = 0; i < arc; i++) {
    const a = (i / arc) * (Math.PI / 2),
      z = f + rf - rf * Math.cos(a);
    points.push(v(half(f + rf) - rf + rf * Math.sin(a), y, z));
  }
  for (let i = 0; i < long; i++) {
    const z = mix(f + rf, r - rb, i / long);
    points.push(v(half(z), y, z));
  }
  for (let i = 0; i < arc; i++) {
    const a = (i / arc) * (Math.PI / 2);
    points.push(v(half(r) - rb + rb * Math.cos(a), y, r - rb + rb * Math.sin(a)));
  }
  for (let i = 0; i <= across; i++) points.push(v(mix(half(r) - rb, 0, i / across), y, r));
  const right = points;
  const nose = steps(across)
    .slice(0, -1)
    .map((t) => v(mix(0, half(f + rf) - rf, t), y, f));
  const lap = [...nose, ...right];
  return [
    ...lap,
    ...lap
      .slice(1, -1)
      .reverse()
      .map((p) => v(-p.x, p.y, p.z)),
    lap[0].clone(),
  ];
}

function roof(b: VehicleBuilder): void {
  const lip = S.GUTTER + 0.01;
  const inside = [0, 0.004, 0.012, 0.024, 0.042, 0.07, 0.11, 0.17, 0.25, 0.36, 0.5, 0.62];
  const over = inside.map((d) => roofRing(d, lip + S.roofRise(d)));
  b.tag = Z.Roof;
  // The rolled lip: out over the gutter and back under.
  const rim = [
    roofRing(0.012, lip - 0.008),
    roofRing(0.002, lip - 0.009),
    roofRing(-0.002, lip - 0.005),
    ...over,
  ];
  quilt(b, rim, -1, C.roof);
  const crown = over[over.length - 1],
    top = v(0, lip + S.roofRise(0.9), 0.85);
  b.slot = M.Paint;
  for (let i = 1; i < crown.length; i++) b.tri(crown[i], crown[i - 1], top, C.roof);
  // The gutter: a painted channel along the top of the doors, sides and screen.
  quilt(
    b,
    [
      roofRing(0.03, S.GUTTER - 0.012),
      roofRing(0.012, S.GUTTER - 0.012),
      roofRing(0.006, S.GUTTER - 0.007),
      roofRing(0.006, S.GUTTER + 0.001),
    ],
    -1,
    C.paint,
  );
  quilt(b, [roofRing(0.006, S.GUTTER + 0.001), roofRing(0.02, S.GUTTER + 0.003)], -1, C.rubber, M.Rubber);
  // Headlining.
  const soffit = roofRing(0.05, S.GUTTER - 0.002),
    raised = roofRing(0.12, S.GUTTER + 0.055),
    middle = v(0, S.GUTTER + 0.06, 0.85);
  b.tag = Z.Trim;
  quilt(b, [roofRing(0.028, S.GUTTER - 0.012), soffit, raised], 1, C.roof, M.Fabric);
  b.slot = M.Fabric;
  for (let i = 1; i < raised.length; i++) b.tri(raised[i - 1], raised[i], middle, C.roof);
}

// --- Back -----------------------------------------------------------------------------------------

function back(b: VehicleBuilder): void {
  const D = REAR_DOOR;
  /** The doors' lower panels are pressed in, and the upper half laps over the lower at the belt. */
  const pressing = (u: number, y: number) => {
    const x = Math.abs(S.ROUND - u);
    return (
      0.003 +
      0.0045 * THREE.MathUtils.smoothstep(y, S.BELT - 0.004, S.BELT + 0.004) -
      0.0125 * S.inBox(x, y, BACK_PANEL, 0.022)
    );
  };
  for (const s of sides) {
    const at = S.skin(s, pressing);
    const pane = rounded([
      [S.uTail(0.462), 0.863, 0.055],
      [S.uTail(0.057), 0.863, 0.055],
      [S.uTail(0.06), 1.245, 0.055],
      [S.uTail(0.462), 1.245, 0.055],
    ]);
    const edge: Line = [
      [S.uTail(D.out), D.low],
      [S.uTail(0.0028), D.low],
      [S.uTail(0.0028), D.high],
      [S.uTail(D.out), D.high],
    ];
    b.tag = Z.Rear;
    const bend = (from: number, to: number) => steps(5).map((t) => mix(from, to, t));
    const B = BACK_PANEL;
    tiled(
      b,
      s,
      edge,
      at,
      C.paint,
      ruled(S.uTail(D.out), S.uTail(0), 0.06, [
        ...bend(S.uTail(B[0] + B[2]), S.uTail(B[0] + B[2] - 0.022)),
        ...bend(S.uTail(B[0] - B[2] + 0.022), S.uTail(B[0] - B[2])),
      ]),
      ruled(D.low, D.high, 0.08, [
        ...bend(B[1] - B[3], B[1] - B[3] + 0.022),
        ...bend(B[1] + B[3] - 0.022, B[1] + B[3]),
        ...bend(S.BELT - 0.004, S.BELT + 0.004).filter((_, i) => i % 2 === 1),
        ...KINK,
      ]),
      [pane],
    );
    lining(b, s, edge, S.skin(s), 0.03, C.paint, M.Paint, [pane], 0.16);
    glaze(b, s, pane, at, Z.Rear);
    gap(
      b,
      lay(
        dense(
          [
            [S.uTail(D.out + 0.001), D.high + 0.002],
            [S.uTail(D.out + 0.001), D.low - 0.002],
            [S.uTail(0), D.low - 0.002],
          ],
          0.12,
        ),
        S.skin(s, 0.0025),
      ),
      Z.Rear,
      0.0036,
    );
    gap(
      b,
      lay(
        dense(
          [
            [S.uTail(D.out), D.high + 0.002],
            [S.uTail(0), D.high + 0.002],
          ],
          0.2,
        ),
        S.skin(s, 0.0025),
      ),
      Z.Rear,
      0.0036,
    );
    // Hinges on the outer edges.
    for (const y of [1.041, 0.536]) {
      const p = S.skinAt(S.uTail(D.out), y);
      b.block(s * (D.out - 0.03), y, p.z + 0.01, 0.05, 0.05, 0.012, C.paint, M.Paint, Z.Rear, 0.004);
      b.block(s * (D.out + 0.03), y, p.z + 0.007, 0.046, 0.05, 0.012, C.paint, M.Paint, Z.Rear, 0.004);
      b.rod(
        v(s * D.out, y - 0.032, p.z + 0.018),
        v(s * D.out, y + 0.032, p.z + 0.018),
        0.0082,
        C.paint,
        M.Paint,
        Z.Rear,
      );
      for (const dy of [-0.014, 0.014])
        for (const dx of [-0.036, 0.036])
          bolt(b, v(s * (D.out + dx), y + dy, p.z + 0.0155), v(0, 0, 1), 0.0056);
    }
  }
  const z = (y: number) => S.skinAt(S.ROUND, y).z;
  gap(
    b,
    [D.low, 0.5, 0.8, 1.05, D.high].map((y) => v(0, y, z(y) + 0.002)),
    Z.Rear,
    0.0036,
  );
  // The overlapping strip down the edge of the right door, and the latch handle across the join.
  b.block(0.036, 0.73, z(0.73) + 0.011, 0.05, 0.036, 0.012, C.chrome, M.Metal, Z.Rear, 0.005);
  b.rod(v(0.036, 0.73, z(0.73) + 0.012), v(0.036, 0.73, z(0.73) + 0.036), 0.0085, C.chrome, M.Metal, Z.Rear);
  b.block(-0.022, 0.733, z(0.73) + 0.038, 0.136, 0.022, 0.012, C.chrome, M.Metal, Z.Rear, 0.005);
  // Name plate and four-wheel-drive emblem on the right corner.
  const across =
    (x0: number, x1: number, y0: number, y1: number): Surface =>
    (a, t) =>
      S.skinAt(mix(S.uTail(x0), S.uTail(x1), a), mix(y0, y1, t), 0.0032);
  printOn(b, 'plate', Z.Rear, across(0.552, 0.772, 0.316, 0.366), 10);
  printOn(b, 'emblem', Z.Rear, across(0.578, 0.688, 0.404, 0.48), 6);

  // The chassis's rear crossmember, black, with the lamps bolted to its ends.
  b.block(0, 0.108, 1.9, 1.06, 0.12, 0.05, C.frame, M.Metal, Z.Rear, 0.006);
  for (const s of sides) {
    const x = s * 0.655;
    b.block(x, 0.128, 1.905, 0.272, 0.088, 0.05, C.frame, M.Rubber, Z.Rear, 0.006);
    const lens = (dx: number, w: number, colour: THREE.Color, slot: typeof b.slot) =>
      b.block(x + s * dx, 0.128, 1.938, w, 0.074, 0.032, colour, slot, Z.Rear, 0.007);
    lens(0.082, 0.086, C.amber, M.Amber);
    lens(-0.006, 0.088, C.red, M.Red);
    lens(-0.09, 0.076, C.lamp, M.Lamp);
    for (const dx of [-0.05, 0.039])
      b.block(x + s * dx, 0.128, 1.9385, 0.003, 0.075, 0.0325, C.rubber, M.Rubber, Z.Rear);
    for (const dx of [-0.11, 0.11])
      b.rod(v(x + dx, 0.128, 1.952), v(x + dx, 0.128, 1.957), 0.0045, C.steel, M.Metal, Z.Rear);
    // The round marker lamp in its black cone, low on the corner.
    const p = S.skinAt(S.uCorner(0.42), 0.212);
    const c = v(s * (p.x + 0.03), 0.212, p.z + 0.03);
    b.slot = M.Rubber;
    b.tag = Z.Rear;
    b.push()
      .translate(c.x, c.y, c.z)
      .rotate(-Math.PI / 2, 0, 0);
    b.geometry(
      new THREE.LatheGeometry(
        [
          [0.032, 0],
          [0.037, 0],
          [0.037, 0.01],
          [0.033, 0.045],
          [0.025, 0.078],
          [0.014, 0.096],
          [0.002, 0.1],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        24,
      ),
      C.rubber,
    );
    b.pop();
    b.slot = M.Red;
    b.push()
      .translate(c.x, c.y, c.z - 0.001)
      .rotate(Math.PI / 2, 0, 0);
    b.geometry(
      new THREE.LatheGeometry(
        steps(4).map(
          (t) => new THREE.Vector2(0.033 * Math.cos((t * Math.PI) / 2), 0.012 * Math.sin((t * Math.PI) / 2)),
        ),
        24,
      ),
      C.red,
    );
    b.pop();
    b.rod(v(s * p.x, 0.2, p.z), v(c.x, 0.205, c.z - 0.04), 0.012, C.rubber, M.Rubber, Z.Rear);
  }
}

/** The fuel filler's door, on the right behind the driver's door. */
function filler(b: VehicleBuilder): void {
  const frame = round([
    [0.706, 0.41, 0.016],
    [0.824, 0.41, 0.016],
    [0.824, 0.564, 0.016],
    [0.706, 0.564, 0.016],
  ]);
  b.tag = Z.Sides;
  const face = S.skin(1, 0.0022);
  sheet(b, 1, shifted(frame, area(frame) > 0 ? 0.003 : -0.003, true), face, C.paint, M.Paint, [], 0.2);
  gap(b, lay(closed(frame), S.skin(1, 0.0004)), Z.Sides, 0.0024);
  const x = S.sideAt(0.545, 0.765);
  b.rod(v(x, 0.537, 0.765), v(x + 0.007, 0.537, 0.765), 0.0085, C.chrome, M.Metal, Z.Sides);
}

/** `bare` leaves off the touring gear, for comparing the body with photographs. */
export function buildFj40Body(tuning: VehicleTuning, bare = false): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  addFj40Front(b);
  for (const s of sides) {
    tub(b, s);
    step(b, s);
    door(b, s);
  }
  screen(b);
  roof(b);
  back(b);
  filler(b);
  addFj40Interior(b);
  addFj40Gear(b, tuning, bare);
  return cleanGeometry(b.build());
}
