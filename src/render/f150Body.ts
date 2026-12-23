import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry } from './bodyRefinement';
import { extrudeX, sideShape, type Vtx } from './bodyShapes';
import { headlamp } from './broncoBody';
import { along, dentsideCab, rect } from './dentsideCab';
import { addF150Gear } from './f150Gear';
import { addF150Interior } from './f150Interior';
import { f150Colors as C, printOn } from './f150Paint';
import * as S from './f150Shape';
import {
  closed,
  dense,
  lay,
  quilt,
  rounded,
  sheet,
  shifted,
  well,
  type Line,
  type Surface,
} from './measuredPanels';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// The 1977 F-150. x across, y up, z backwards, so the nose is at -z. The outlines and the photographs
// they were measured from are in f150Shape.ts.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const down = v(0, -1, 0);
/** The skin stops here on the cab, and starts again at the tray. */
const CAB_END = 0.655;
/** Where the dark band ends, just short of the tail lamps. */
const BAND_END = 2.69;
/** The seam between the lower panels and the ones over them, just under the crease. */
const FOLD = S.CREASE - 0.004;

/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.003) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);

// --- Bonnet and nose ------------------------------------------------------------------------------

function bonnet(b: VehicleBuilder): void {
  const shares = [
    0, 0.016, 0.035, 0.1, 0.25, 0.4, 0.435, 0.46, 0.49, 0.53, 0.62, 0.72, 0.8, 0.86, 0.905, 0.94, 0.967,
    0.985, 0.995, 1,
  ];
  const row = (s: number, z: number) =>
    shares.map((f) => v(s * f * S.width(z), S.bonnet(f * S.width(z), z), z));
  const first = -2.0;
  for (const s of sides) {
    b.tag = Z.Front;
    // Its front edge rolls down behind the bright surround.
    const lip = (k: number) =>
      shares.map((f) => {
        const x = f * S.FACE.half,
          front = S.face(1)(x, S.brow(x)),
          back = v(f * S.width(first), S.bonnet(f * S.width(first), first), first);
        return v(
          s * mix(x, back.x, k),
          mix(front.y, back.y, Math.sin((k * Math.PI) / 2)),
          mix(front.z + 0.004, Math.max(back.z, front.z + 0.03), k),
        );
      });
    quilt(
      b,
      [
        ...[0, 0.25, 0.5, 0.75].map(lip),
        ...[-1.975, -1.94, -1.9, -1.85, -1.78, -1.7, -1.6, -1.47, -1.32, -1.16, -1.0, S.BONNET].map((z) =>
          row(s, z),
        ),
      ],
      -s,
      C.paint,
      M.Paint,
      true,
    );
    quilt(
      b,
      [S.BONNET, -0.8, -0.74, -0.68, -0.63, S.DOOR].map((z) => row(s, z)),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    // Shut lines across the back of the bonnet and along the top of the guard.
    gap(
      b,
      row(s, S.BONNET)
        .filter((p) => p.y > 0.73)
        .map((p) => p.add(v(s * 0.0005, 0.001, 0))),
      Z.Front,
    );
    gap(
      b,
      along(S.BONNET, -1.985, () => 0.735, 0.08).map(([z, y]) => S.skin(s, 0.0005)(z, y)),
      Z.Front,
    );
    // Air louvres in the panel ahead of the windscreen.
    for (let i = 0; i < 12; i++) {
      const x = 0.3 + i * 0.024;
      b.block(s * x, S.bonnet(x, -0.8) + 0.001, -0.8, 0.01, 0.005, 0.055, C.rubber, M.Rubber, Z.Front);
    }
  }
}

/** Headlamp lens centres in the game's axes. */
export const F150_HEADLAMPS = sides.map((s) => ({
  x: s * S.LAMP.x,
  y: S.LAMP.y + S.OFFSET.y,
  z: S.face(1)(S.LAMP.x, S.LAMP.y).z + 0.012 + S.OFFSET.z,
}));

/**
 * Ford's 1977 front: one bright surround with FORD spread along the top, and a wide opening each side
 * of a slim post, holding a grid and a round lamp.
 */
function nose(b: VehicleBuilder): void {
  const F = S.FACE,
    L = S.LAMP;
  const half = steps(16).map((t) => F.half * (1 - t) ** 0.6);
  const outline: Line = [
    ...rounded([
      [-F.half + 0.02, F.low, 0.012],
      [F.half - 0.02, F.low, 0.012],
      [F.half, 0.46],
    ]).slice(1),
    ...half.map((x): [number, number] => [x, S.brow(x)]),
    ...half
      .slice(0, -1)
      .reverse()
      .map((x): [number, number] => [-x, S.brow(x)]),
    [-F.half, 0.46],
    [-F.half + 0.02, F.low],
  ];
  const mouth = rect(0.026, 0.418, 0.914, 0.64, 0.03);
  const slot = rect(-0.715, 0.664, 0.715, 0.736, 0.012);
  const turn = rounded([
    [0.745, 0.664, 0.01],
    [0.915, 0.664, 0.01],
    [0.905, 0.712, 0.02],
    [0.87, 0.733, 0.012],
    [0.745, 0.736, 0.01],
  ]);
  const mirrored = (line: Line): Line => line.map(([x, y]): [number, number] => [-x, y]).reverse();
  const holes = [mouth, mirrored(mouth), slot, turn, mirrored(turn)];
  b.tag = Z.Front;
  sheet(b, 1, dense(outline, 0.1), S.face(1, 0.012), C.chrome, M.Metal, holes, 0.14);
  // Its rolled edges, and the return to the guards and bonnet.
  for (const line of [outline, mouth, mirrored(mouth), slot])
    b.chain(lay(closed(line), S.face(1, 0.013)), 0.0055, C.chrome, M.Metal, Z.Front);
  const rim = lay(closed(dense(outline, 0.1)), S.face(1, 0.012));
  for (let i = 1; i < rim.length; i++) {
    const pair = [rim[i - 1], rim[i]];
    press(
      b,
      [pair, pair.map((p) => p.clone().add(v(0, 0, 0.045)))],
      v(pair[0].x, pair[0].y - 0.55, 0),
      C.chrome,
      M.Metal,
    );
  }
  // The black slot and its letters.
  well(b, lay(closed(slot), S.face(1, 0.012)), lay(closed(slot), S.face(1), 0.012), C.grille, M.Rubber);
  sheet(b, 1, slot, (x, y) => S.face(1)(x, y).add(v(0, 0, 0.012)), C.grille, M.Rubber, [], 0.3);
  printOn(b, 'ford', Z.Front, (u, t) => S.face(1, -0.009)(0.7 - 1.4 * u, 0.67 + 0.06 * t), 10);
  for (const s of sides) {
    b.tag = Z.Front;
    // Amber lamps in the top corners.
    sheet(b, s, turn, S.face(s, 0.007), C.amber, M.Amber, [], 0.08);
    b.chain(lay(closed(turn), S.face(s, 0.0125)), 0.004, C.chrome, M.Metal, Z.Front);
    // The opening, dark behind.
    const edge = closed(mouth);
    well(b, lay(edge, S.face(s, 0.012)), lay(edge, S.face(s), 0.075), C.grille, M.Rubber);
    sheet(b, s, mouth, (x, y) => S.face(s)(x, y).add(v(0, 0, 0.075)), C.grille, M.Rubber, [], 0.3);
    // The grid: a silver frame, three bars across and four posts.
    const at = (x: number, y: number, out = 0) => S.face(s, out)(x, y).add(v(0, 0, 0.012));
    const frame = rect(0.045, 0.434, 0.625, 0.625, 0.015);
    b.chain(lay(closed(frame), at as Surface), 0.0085, C.argent, M.Metal, Z.Front);
    for (const y of [0.482, 0.5295, 0.577]) {
      const p = at(0.335, y, -0.008);
      b.block(p.x, p.y, p.z, 0.58, 0.012, 0.032, C.argent, M.Metal, Z.Front, 0.004);
    }
    for (const x of [0.161, 0.277, 0.393, 0.509]) {
      const a = at(x, 0.434, -0.004),
        c = at(x, 0.625, -0.004);
      b.push()
        .translate(a.x, (a.y + c.y) / 2, (a.z + c.z) / 2)
        .rotate(Math.atan2(c.z - a.z, c.y - a.y), 0, 0);
      b.block(0, 0, 0, 0.012, a.distanceTo(c), 0.03, C.argent, M.Metal, Z.Front, 0.004);
      b.pop();
    }
    // The lamp in its black bezel.
    const seat = S.face(1)(L.x, L.y).z + 0.012;
    b.slot = M.Rubber;
    b.push().translate(s * L.x, L.y, seat + 0.004);
    b.geometry(new THREE.TorusGeometry(0.1055, 0.012, 8, 36), C.rubber);
    b.pop();
    b.rod(v(s * L.x, L.y, seat + 0.05), v(s * L.x, L.y, seat + 0.006), 0.1, C.rubber, M.Rubber, Z.Front);
    headlamp(b, s * L.x, L.y, seat);
  }
  // The painted panel under the surround, and the closed-in engine bay behind it.
  const low = Array.from({ length: 13 }, (_, i) => mix(-F.half + 0.012, F.half - 0.012, i / 12));
  press(
    b,
    [
      low.map((x) => S.face(1)(x, F.low).add(v(0, 0, 0.004))),
      low.map((x) => v(x, 0.3, S.face(1)(x, F.low).z + 0.02)),
      low.map((x) => v(x * 0.99, 0.262, S.face(1)(x, F.low).z + 0.05)),
      low.map((x) => v(x * 0.98, 0.255, S.face(1)(x, F.low).z + 0.12)),
    ],
    v(0, -0.6, -1),
    C.paint,
  );
  b.block(0, 0.5, -1.79, 1.7, 0.36, 0.1, C.well, M.Rubber, Z.Trim);
  b.block(0, 0.42, -1.3, 0.8, 0.5, 0.98, C.well, M.Rubber, Z.Trim);
}
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

// --- Sides ----------------------------------------------------------------------------------------

/** The pressed lip round a wheel opening, and its return. */
function archLip(b: VehicleBuilder, s: number, arch: Line, zone: number): void {
  const line = dense(arch, 0.05);
  const row = (by: number, out: number) =>
    shifted(line, by).map(([z, y]) => S.skin(s, out)(z, Math.max(y, arch === S.REAR_ARCH ? S.SILL : S.LOW)));
  b.tag = zone;
  quilt(b, [row(0.03, 0.0005), row(0.022, 0.006), row(0.006, 0.0085), row(0, 0.0065)], s, C.paint);
  press(b, [row(0, 0.0065), row(0.002, -0.028)], down, C.paint);
}

/** A bright moulding on the skin, along points given as z and y. `core` puts a black strip down it. */
function moulding(b: VehicleBuilder, s: number, path: Line, half: number, zone: number, core = false): void {
  const row = (by: number, out: number) => lay(shifted(path, by), S.skin(s, out));
  // Paths run backwards along the truck, so a row further to the left is higher.
  const strip = (rows: V[][], color = C.chrome, slot: typeof b.slot = M.Metal) =>
    quilt(b, rows, -s, color, slot);
  b.tag = zone;
  if (!core) return strip([row(-half, 0), row(-half * 0.7, 0.0055), row(half * 0.7, 0.0055), row(half, 0)]);
  const lip = half - 0.0085,
    sunk = 0.0042;
  strip([row(-half, 0), row(-half + 0.002, 0.0055), row(-lip, 0.0065), row(-lip, sunk)]);
  strip([row(-lip, sunk), row(lip, sunk)], C.rubber, M.Rubber);
  strip([row(lip, sunk), row(lip, 0.0065), row(half - 0.002, 0.0055), row(half, 0)]);
}

function side(b: VehicleBuilder, s: number): void {
  const at = S.skin(s);
  const noseAt = (y: number) => S.face(1)(S.FACE.half, y).z + 0.006;
  const start = noseAt(S.bandFront(noseAt(0.4)));
  const arch = (line: Line) => line.slice();
  const tailEdge = (y: number) => S.tailAt(y) - 0.012;
  const panel = (edge: Line, color: THREE.Color, zone: number) => {
    b.tag = zone;
    sheet(b, s, edge, at, color, M.Paint, [], 0.09);
  };
  const fold = (from: number, to: number) => along(from, to, () => FOLD, 0.15);

  // The front guard: bright round the opening, dark between the mouldings.
  const frontBand = along(start, S.DOOR, S.bandFront, 0.045);
  panel(
    [
      [start, S.bandFront(start)],
      [noseAt(S.FACE.low), 0.33],
      [-1.86, 0.262],
      [-1.8, S.LOW + 0.03],
      ...arch(S.FRONT_ARCH),
      [S.DOOR, S.SILL],
      ...[...frontBand].reverse().slice(0, -1),
    ],
    C.paint,
    Z.Front,
  );
  panel([...frontBand, ...fold(S.DOOR, noseAt(FOLD))], C.dark, Z.Front);
  // The door, and the back corner of the cab.
  const doors = (from: number, to: number, f: (z: number) => number) => along(from, to, f, 0.15);
  panel([...doors(S.DOOR, CAB_END, () => S.SILL), ...doors(CAB_END, S.DOOR, () => S.BAND)], C.paint, Z.Sides);
  panel([...doors(S.DOOR, CAB_END, () => S.BAND), ...fold(CAB_END, S.DOOR)], C.dark, Z.Sides);
  // The tray's side.
  const rearBand = along(S.TRAY, BAND_END, S.bandRear, 0.045);
  panel(
    [
      [S.TRAY, S.SILL],
      ...arch(S.REAR_ARCH),
      [2.5, S.LOW],
      ...[S.LOW, 0.3, 0.45, 0.6, FOLD].map((y): [number, number] => [tailEdge(y), y]),
      [BAND_END, FOLD],
      ...[...rearBand].reverse(),
    ],
    C.paint,
    Z.Rear,
  );
  panel([...rearBand, ...fold(BAND_END, S.TRAY)], C.dark, Z.Rear);

  for (const [cut, axle] of [
    [S.FRONT_ARCH, S.AXLE.front],
    [S.REAR_ARCH, S.AXLE.rear],
  ] as const) {
    const front = axle < 0;
    archLip(b, s, cut, front ? Z.Front : Z.Sides);
    // Dark housing over each tyre: up under the bonnet in front, up to the wheel box behind.
    const last = cut.length - 1,
      [z0, z1] = [cut[0][0] - 0.03, cut[last][0] + 0.03],
      [inner, outer, high] = front ? [0.405, 0.925, 0.672] : [0.602, 0.945, 0.556];
    extrudeX(
      b,
      sideShape([
        [z0, high],
        [z1, high],
        [z1, cut[last][1]],
        ...[...cut].reverse().map(([z, y]): Vtx => [z, y + 0.004]),
        [z0, cut[0][1]],
      ]),
      s > 0 ? inner : -outer,
      s > 0 ? outer : -inner,
      C.well,
      M.Rubber,
      Z.Trim,
      0.006,
      [[axle, -0.1]],
    );
  }

  // Over the crease: the door and cab, then the tray up to its rail.
  const upper = (from: number, to: (y: number) => number, top: number, n: number, zone: number) => {
    b.tag = zone;
    quilt(
      b,
      steps(8).map((t) => {
        const y = mix(top, FOLD, t ** 0.8);
        return steps(n).map((q) => at(mix(from, to(y), q), y));
      }),
      s,
      C.paint,
    );
  };
  upper(S.DOOR, () => CAB_END, S.BELT, 14, Z.Sides);
  upper(S.TRAY, tailEdge, S.RAIL, 20, Z.Rear);
  // Returns into the gap between the cab and the tray.
  const levels = [S.SILL, 0.4, FOLD, 0.8, 0.9];
  press(
    b,
    [
      [...levels, S.BELT].map((y) => at(CAB_END, y)),
      [...levels, S.BELT].map((y) => v(s * 0.84, y, S.CAB_BACK - 0.004)),
    ],
    v(0, 0, 1),
    C.well,
    M.Rubber,
  );
  press(
    b,
    [
      [...levels, S.RAIL].map((y) => at(S.TRAY, y)),
      [...levels, S.RAIL].map((y) => v(s * 0.8, y, S.TRAY + 0.006)),
    ],
    v(0, 0, -1),
    C.well,
    M.Rubber,
  );

  // Shut lines round the door.
  const shut = (points: Line) => gap(b, lay(dense(points, 0.06), S.skin(s, 0.0006)));
  shut([
    [S.DOOR, 0.17],
    [S.DOOR, S.BELT],
  ]);
  shut([
    [S.DOOR_BACK, 0.17],
    [S.DOOR_BACK, S.BELT],
  ]);
  shut([
    [S.DOOR, 0.17],
    [S.DOOR_BACK, 0.17],
  ]);

  // Mouldings: twin bright lines along the crease, and one round the foot of the dark band.
  const lineAt = 0.695;
  for (const [from, to] of [
    [-1.738, S.DOOR - 0.006],
    [S.DOOR + 0.006, S.DOOR_BACK - 0.006],
    [S.DOOR_BACK + 0.006, CAB_END],
    [S.TRAY, 2.45],
  ])
    moulding(
      b,
      s,
      along(from, to, () => lineAt, 0.1),
      0.02,
      from < S.DOOR ? Z.Front : Z.Sides,
      true,
    );
  moulding(b, s, along(start, S.DOOR - 0.006, S.bandFront, 0.045), 0.0095, Z.Front);
  moulding(
    b,
    s,
    along(S.DOOR + 0.006, S.DOOR_BACK - 0.006, () => S.BAND, 0.15),
    0.0095,
    Z.Sides,
  );
  moulding(
    b,
    s,
    along(S.DOOR_BACK + 0.006, CAB_END, () => S.BAND, 0.1),
    0.0095,
    Z.Sides,
  );
  moulding(
    b,
    s,
    [
      ...along(S.TRAY, BAND_END - 0.02, S.bandRear, 0.045),
      [BAND_END - 0.004, 0.335],
      [BAND_END, 0.37],
      [BAND_END, 0.5],
      [BAND_END, 0.68],
      [BAND_END - 0.004, 0.706],
      [BAND_END - 0.05, 0.706],
    ],
    0.0095,
    Z.Rear,
  );

  // Amber and red side markers, the badge, and the fuel door behind the left back wheel.
  const plate = (z: number, y: number, w: number, h: number, color: THREE.Color, slot: typeof b.slot) => {
    const line = rect(z - w / 2, y - h / 2, z + w / 2, y + h / 2, 0.008);
    b.tag = z < 0 ? Z.Front : Z.Rear;
    b.chain(lay(closed(line), S.skin(s, 0.003)), 0.005, C.chrome, M.Metal, b.tag);
    sheet(b, s, line, S.skin(s, 0.006), color, slot, [], 0.1);
  };
  plate(-1.838, lineAt, 0.18, 0.036, C.amber, M.Amber);
  plate(2.545, lineAt, 0.17, 0.036, C.red, M.Red);
  printOn(
    b,
    'badge',
    Z.Front,
    (u, t) => S.skin(s, 0.004)(-0.735 + s * (0.5 - u) * 0.2, 0.755 + t * 0.088),
    4,
  );
  if (s < 0) shutDoor();
  function shutDoor() {
    gap(b, lay(closed(rect(2.17, 0.41, 2.35, 0.585, 0.02)), S.skin(s, 0.0008)), Z.Rear, 0.0024);
  }

  // Door handle and lock.
  const pull = at(0.345, 0.79);
  b.block(pull.x + s * 0.002, pull.y, pull.z, 0.012, 0.036, 0.165, C.chrome, M.Metal, Z.Sides, 0.005);
  b.block(pull.x + s * 0.02, pull.y + 0.002, pull.z, 0.014, 0.022, 0.145, C.chrome, M.Metal, Z.Sides, 0.006);
  for (const d of [-0.064, 0.064])
    b.block(pull.x + s * 0.01, pull.y, pull.z + d, 0.022, 0.022, 0.02, C.chrome, M.Metal, Z.Sides, 0.004);
  const lock = at(0.425, 0.745);
  b.rod(lock, lock.clone().add(v(s * 0.006, 0, 0)), 0.011, C.chrome, M.Metal, Z.Sides);

  // Inside of the doors.
  press(
    b,
    [0.2, 0.6, 0.8, S.BELT].map((y) =>
      [-0.7, -0.2, 0.3, 0.64].map((z) => v(s * (S.sideAt(y, z) - 0.05), y, z)),
    ),
    v(-s, 0, 0),
    C.vinyl,
    M.Fabric,
  );
}

// --- Tray and tail --------------------------------------------------------------------------------

/** The steel tray: ribbed floor, front wall, inner sides over the wheel boxes, and rolled rails. */
function tray(b: VehicleBuilder): void {
  const front = S.TRAY + 0.006,
    back = 2.665,
    inner = 0.8,
    middle = (front + back) / 2,
    long = back - front;
  const top = 0.56,
    half = 0.53;
  // The floor is cut out round the wheel boxes, so the tyres can come up into them.
  const plate = (x: number, z: number, w: number, d: number) => {
    b.block(x, S.FLOOR - 0.008, z, w, 0.016, d, C.paint, M.Paint, Z.Rear);
    b.block(x, S.FLOOR - 0.019, z, w, 0.006, d, C.well, M.Rubber, Z.Trim);
  };
  plate(0, middle, 1.19, long);
  for (const s of sides)
    for (const [from, to] of [
      [front, S.AXLE.rear - half],
      [S.AXLE.rear + half, back],
    ])
      plate(s * 0.6975, (from + to) / 2, 0.205, to - from);
  for (let i = -5; i <= 5; i++)
    b.block(i * 0.108, S.FLOOR + 0.002, middle, 0.05, 0.012, long - 0.04, C.paint, M.Paint, Z.Rear, 0.004);
  b.block(0, 0.64, front + 0.012, 2 * inner + 0.02, 0.57, 0.024, C.paint, M.Paint, Z.Rear);
  b.block(0, S.RAIL + 0.002, front + 0.02, 1.76, 0.022, 0.05, C.paint, M.Paint, Z.Rear, 0.006);
  for (const s of sides) {
    b.tag = Z.Rear;
    press(
      b,
      [S.RAIL, top].map((y) => [front, 1.2, 2.1, back].map((z) => v(s * inner, y, z))),
      v(-s, 0, 0),
      C.paint,
    );
    // Below the wheel box's top the inner side stops short of the tyre.
    for (const [from, to] of [
      [front, S.AXLE.rear - half],
      [S.AXLE.rear + half, back],
    ])
      press(
        b,
        [top, S.FLOOR - 0.01].map((y) => [from, to].map((z) => v(s * inner, y, z))),
        v(-s, 0, 0),
        C.paint,
      );
    b.block(s * 0.697, top + 0.004, S.AXLE.rear, 0.21, 0.008, 2 * half, C.paint, M.Paint, Z.Rear, 0.003);
    b.block(s * 0.596, 0.485, S.AXLE.rear, 0.008, 0.155, 2 * half, C.paint, M.Paint, Z.Rear);
    for (const e of [-1, 1])
      b.block(s * 0.697, 0.485, S.AXLE.rear + e * half, 0.21, 0.155, 0.008, C.paint, M.Paint, Z.Rear);
    // The same box from underneath, dark round the tyre.
    b.block(s * 0.604, 0.48, S.AXLE.rear, 0.006, 0.15, 2 * half - 0.01, C.well, M.Rubber, Z.Trim);
    for (const e of [-1, 1])
      b.block(s * 0.7, 0.48, S.AXLE.rear + e * (half - 0.007), 0.2, 0.15, 0.006, C.well, M.Rubber, Z.Trim);
    // The rail along the top.
    const ends = [S.TRAY, 1.2, 1.9, 2.4, S.tailAt(S.RAIL) - 0.012];
    const rail = [
      ends.map((z) => S.skin(s)(z, S.RAIL)),
      ends.map((z) => S.skin(s, -0.012)(z, S.RAIL).add(v(0, 0.008, 0))),
      ends.map((z) => v(s * (inner + 0.012), S.RAIL + 0.008, z)),
      ends.map((z) => v(s * inner, S.RAIL - 0.004, z)),
      ends.map((z) => v(s * inner, S.RAIL - 0.03, z)),
    ];
    press(b, rail, v(0, 1, 0), C.paint);
    // Three stake pockets in it.
    for (const z of [0.8, 1.66, 2.52])
      b.block(s * 0.846, S.RAIL + 0.0085, z, 0.036, 0.003, 0.075, C.rubber, M.Rubber, Z.Rear);
  }
}

function tail(b: VehicleBuilder): void {
  b.tag = Z.Rear;
  const levels = [S.LOW + 0.03, 0.3, 0.42, 0.55, S.CREASE, 0.76, 0.84, 0.89, S.RAIL];
  const outline: Line = [
    ...levels.map((y): [number, number] => [S.tailHalf(y), y]),
    ...[...levels].reverse().map((y): [number, number] => [-S.tailHalf(y), y]),
  ];
  sheet(b, 1, dense(outline, 0.12), S.tail(), C.paint, M.Paint, [], 0.12);
  // The gate's edge, its bright-edged band, and FORD spaced across it.
  gap(b, lay(closed(dense(rect(-0.838, 0.36, 0.838, S.RAIL - 0.004, 0.015), 0.12)), S.tail(0.0015)), Z.Rear);
  const band = rect(-0.8, 0.462, 0.8, 0.676, 0.012);
  sheet(b, 1, band, S.tail(0.004), C.argent, M.Metal, [], 0.2);
  b.chain(lay(closed(dense(band, 0.12)), S.tail(0.004)), 0.006, C.chrome, M.Metal, Z.Rear);
  printOn(b, 'tail', Z.Rear, (u, t) => S.tail(0.007)(-(u - 0.5) * 1.42, 0.498 + 0.142 * t), 10);
  // Its handle, inside face and cap.
  const grip = S.tail(0.004)(0, 0.8);
  b.block(0, 0.8, grip.z, 0.17, 0.05, 0.012, C.chrome, M.Metal, Z.Rear, 0.004);
  b.block(0, 0.795, grip.z + 0.009, 0.14, 0.026, 0.01, C.rubber, M.Rubber, Z.Rear, 0.003);
  press(
    b,
    [S.RAIL, S.FLOOR - 0.01].map((y) => [-0.83, 0.83].map((x) => v(x, y, 2.662))),
    v(0, 0, -1),
    C.paint,
  );
  const cap = (2.655 + S.tailAt(S.RAIL)) / 2;
  b.block(0, S.RAIL + 0.002, cap, 1.75, 0.018, S.tailAt(S.RAIL) - 2.655, C.paint, M.Paint, Z.Rear, 0.006);
  for (const s of sides) {
    // Tall red lamps in bright frames, with a white reversing lens low in each.
    const on =
      (out: number): Surface =>
      (x, y) => {
        const p = S.tail(out)(x, y);
        return v(s * x, p.y, p.z);
      };
    const lamp = rect(0.864, 0.43, 0.926, 0.782, 0.012);
    b.tag = Z.Rear;
    // Facing back, the outline runs the other way round.
    sheet(b, -s, lamp, on(0.014), C.red, M.Red, [], 0.12);
    const reverse = rect(0.87, 0.5, 0.92, 0.566, 0.004);
    sheet(b, -s, reverse, on(0.017), C.lamp, M.Lamp, [], 0.12);
    b.chain(lay(closed(dense(lamp, 0.1)), on(0.012)), 0.0095, C.chrome, M.Metal, Z.Rear);
    // Closes the corner between the tail and the side.
    b.tag = Z.Rear;
    press(
      b,
      [levels.map((y) => S.skin(s)(S.tailAt(y) - 0.012, y)), levels.map((y) => on(0)(S.tailHalf(y), y))],
      v(s, 0, 1),
      C.paint,
    );
  }
}

/** The 1977 F-150 4x4: Ranger two-tone, short tray, chrome front, cab, chassis and what it carries. */
export function buildF150Body(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  b.push().translate(0, S.OFFSET.y, S.OFFSET.z);
  bonnet(b);
  nose(b);
  for (const s of sides) side(b, s);
  dentsideCab(b, C, { front: -0.655, back: 0.6 });
  tray(b);
  tail(b);
  b.pop();
  addF150Interior(b);
  addF150Gear(b, tuning, wheel);
  return cleanGeometry(b.build());
}
