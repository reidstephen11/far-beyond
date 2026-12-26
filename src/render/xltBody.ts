import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry } from './bodyRefinement';
import { extrudeX, sideShape, type Vtx } from './bodyShapes';
import { along } from './dentsideCab';
import {
  behind,
  closed,
  dense,
  even,
  lay,
  lining,
  quilt,
  rounded,
  ruled,
  sheet,
  tiled,
  well,
  type Line,
  type Surface,
} from './measuredPanels';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { movingWipers } from './wipers';
import { addXltGear } from './xltGear';
import { addXltInterior } from './xltInterior';
import { addXltNose } from './xltNose';
import { oval, printOn, xltColors as C } from './xltPaint';
import * as S from './xltShape';

// The grey PX MkII Ranger XLT. x across, y up, z backwards, so the nose is at -z. The outlines measured from
// the photographs are in xltShape.ts.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.0028) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);

/** Points spread evenly along a line. */
function spaced(points: V[], n: number): V[] {
  const run = points.reduce<number[]>(
    (all, p, i) => (i ? [...all, all[i - 1] + p.distanceTo(points[i - 1])] : [0]),
    [],
  );
  return steps(n).map((f) => {
    const at = f * run[run.length - 1],
      i = Math.max(
        1,
        run.findIndex((r) => r >= at - 1e-9),
      );
    return points[i - 1].clone().lerp(points[i], (at - run[i - 1]) / (run[i] - run[i - 1] || 1));
  });
}

// --- Bonnet ---------------------------------------------------------------------------------------

const SHARES = [
  0, 0.09, 0.17, 0.2, 0.23, 0.26, 0.29, 0.38, 0.48, 0.57, 0.6, 0.63, 0.66, 0.69, 0.73, 0.79, 0.85, 0.89, 0.92,
  0.945, 0.965, 0.98, 0.99, 0.997, 1,
];
/** A point on the bonnet: a share of the way out to its edge, and of the way back from its lip. */
function hood(f: number, t: number): V {
  const side = mix(S.TIP, S.COWL, t),
    x = f * S.edge(side),
    y0 = S.brow(Math.min(x, 0.84)),
    first = f === 1 ? S.TIP : S.nose(1)(S.around(Math.min(x, 0.87)), y0).z,
    z = f === 1 ? side : mix(first, S.bonnetBack(x), t),
    // The front edge rolls down over the first few centimetres.
    rise = Math.min(1, (z - first) / 0.06),
    top = f === 1 ? S.foot(z) : S.bonnet(x, z);
  return v(x, f === 1 ? top : mix(y0, Math.max(top, y0), Math.sin((rise * Math.PI) / 2)), z);
}

function bonnet(b: VehicleBuilder): void {
  const rows = [
    0, 0.006, 0.014, 0.025, 0.042, 0.065, 0.09, 0.12, 0.16, 0.21, 0.27, 0.34, 0.42, 0.5, 0.6, 0.7, 0.8, 0.9,
    1,
  ];
  for (const s of sides) {
    const at = (f: number, t: number) => {
      const p = hood(f, t);
      return p.setX(s * p.x);
    };
    b.tag = Z.Front;
    const grid = rows.map((t) => SHARES.map((f) => at(f, t)));
    quilt(b, grid, -s, C.paint, M.Paint, true);
    // The underside of its front edge, seen from low down in front.
    const lip = grid[0];
    press(b, [lip, lip.map((p) => v(p.x * 0.99, p.y - 0.012, p.z + 0.05))], v(0, -1, 0), C.paint);
    // The gap along the guard.
    gap(
      b,
      [
        ...rows.slice(1, -1).map((t) => at(0.945, t)),
        ...[0.945, 0.92, 0.88, 0.845].map((f, i) => at(f, 0.985 + 0.005 * i)),
      ].map((p) => p.add(v(s * 0.0008, 0.0012, 0))),
      Z.Front,
    );
    // The black cowl between the bonnet and the glass.
    const xs = [0, 0.15, 0.3, 0.45, 0.58, 0.68, S.SCREEN.foot];
    const front = xs.map((x) => v(s * x, S.bonnet(x, S.bonnetBack(x)) - 0.006, S.bonnetBack(x) - 0.004));
    const back = xs.map((x) => {
      const p = S.screen()(x, S.SCREEN.low + 0.004);
      return v(s * p.x, p.y, p.z);
    });
    const cowl = [
      front,
      front.map((p, i) =>
        p
          .clone()
          .lerp(back[i], 0.55)
          .add(v(0, -0.01, 0)),
      ),
      back,
    ];
    press(b, cowl, v(0, 1, 0), C.black, M.Rubber);
    // Its underside, seen over the dash.
    const under = cowl.map((row) => row.map((p) => v(p.x, p.y - 0.003, p.z)));
    press(b, under, v(0, -1, 0), C.black, M.Rubber);
    // And a wall below its front edge, so the engine bay doesn't show from the seats.
    const wall = [front, front.map((p) => v(p.x, p.y - 0.2, p.z))].map((row) =>
      row.map((p) => v(p.x, p.y, p.z + 0.002)),
    );
    press(b, wall, v(0, 0, 1), C.black, M.Rubber);
    // The painted corner: from the back edge of the bonnet to the foot of the pillar and the top of the guard.
    const from = [...steps(20).map((f) => f * 0.95), 0.965, 0.98, 0.99, 0.997, 1].map((f) =>
      hood(mix(S.SCREEN.foot / S.edge(S.COWL), 1, f), 1).add(v(0, -0.004, 0)),
    );
    const foot = pillar(0),
      end = foot[foot.length - 1],
      high = S.shoulder(S.DOOR);
    const to = [
      ...foot,
      ...steps(5)
        .slice(1)
        .map((f) => S.skin(1)(mix(end.z, S.DOOR, f), mix(end.y, high, f))),
      ...steps(8)
        .slice(1)
        .map((f) => S.skin(1)(S.DOOR, mix(high, S.foot(S.DOOR) - 0.004, f))),
    ];
    const near = spaced(from, 36),
      far = spaced(to, 36);
    const corner = steps(5).map((t) => {
      const row = near.map((p, i) =>
        p
          .clone()
          .lerp(far[i], t)
          .multiply(v(s, 1, 1)),
      );
      // Its lower edge tucks in behind the top of the guard.
      const { x, y, z } = row[row.length - 1];
      return [
        ...row,
        v(x - s * 0.003, y - 0.03, t === 0 ? z - 0.02 : z),
        v(x - s * 0.003, y - 0.09, t === 0 ? z - 0.03 : z),
      ];
    });
    quilt(b, corner, -s, C.paint);
    // A strip behind the point where the bonnet, the guard and this corner meet.
    quilt(
      b,
      [-1.29, -1.25, -1.21, -1.17].map((z) =>
        [0.012, 0, -0.03].map((dy) => S.skin(s, -0.0015)(z, S.foot(z) + dy)),
      ),
      -s,
      C.paint,
    );
    // Its inside, seen past the end of the dash.
    const inner = corner.map((row) => row.map((p) => v(p.x - s * 0.004, p.y - 0.006, p.z)));
    quilt(b, inner, s, C.black, M.Rubber);
  }
}

// --- Sides ----------------------------------------------------------------------------------------

/** The pressed lip over a wheel: from its outer edge on the body to the opening. */
function arch(b: VehicleBuilder, s: number, line: Line, cut: Line, zone: number, on: typeof S.sideAt): void {
  const n = 40,
    from = even(line, n),
    to = even(cut, n);
  const at = (k: number, i: number) => {
    const z = mix(from[i][0], to[i][0], k),
      y = mix(from[i][1], to[i][1], k),
      root = on(from[i][1], from[i][0]);
    // It stands out furthest over the wheel, and runs flush into the bumper at its front foot.
    const proud = Math.max(0, S.FLARE - root) * ease(y, -0.02, 0.2);
    return v(s * (root + proud * ease(k, 0, 1)), y, z);
  };
  const columns = steps(n).map((_, i) => i);
  b.tag = zone;
  quilt(
    b,
    [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1].map((k) => columns.map((i) => at(k, i))),
    s,
    C.paint,
  );
  const rim = columns.map((i) => at(1, i)),
    fold = rim.map((p) => v(p.x - s * 0.016, p.y + 0.001, p.z));
  const hub = v(0, -0.05, cut[0][0] < 0 ? -S.AXLE : S.AXLE);
  for (let i = 1; i < rim.length; i++) {
    const pair = (row: V[]) => row.slice(i - 1, i + 1),
      way = hub.clone().sub(rim[i]).setX(0);
    press(b, [pair(rim), pair(fold)], way, C.paint);
    press(b, [pair(fold), pair(fold).map((p) => v(s * 0.72, p.y + 0.002, p.z))], way, C.well, M.Rubber);
  }
}

/** Panels run on a little way under the arches, so their edges are out of sight. */
const under = (line: Line, cut: Line): Line => {
  const to = even(cut, 40);
  return even(line, 40).map(([z, y], i) => [mix(z, to[i][0], 0.06), mix(y, to[i][1], 0.06)]);
};

/** A chrome door handle arched over a shallow dish. `at` is along, up and out from its middle. */
function handle(b: VehicleBuilder, s: number, at: (u: number, dy: number, out: number) => V): void {
  b.tag = Z.Sides;
  const dish = steps(36)
    .slice(1)
    .map((t): [number, number] => [0.064 * Math.cos(t * 2 * Math.PI), 0.029 * Math.sin(t * 2 * Math.PI)]);
  sheet(b, s, dish, (u, dy) => at(u, dy, 0.001), C.trim, M.Paint, [], 0.05);
  quilt(
    b,
    [-1, -0.985, -0.94, -0.86, -0.74, -0.58, -0.3, 0, 0.3, 0.58, 0.74, 0.86, 0.94, 0.985, 1].map((t) => {
      const round = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 10)),
        out = 0.003 + 0.023 * (1 - Math.abs(t) ** 5);
      return steps(12).map((k) => {
        const a = k * 2 * Math.PI;
        return at(0.112 * t, 0.017 * round * Math.sin(a), out + 0.0075 * round * Math.cos(a));
      });
    }),
    s,
    C.chrome,
    M.Metal,
  );
}

const LEVELS = ruled(-0.05, 1.27, 0.07, [0.69, 0.71, 0.74, 0.76, 0.78, 0.81]);

/** The seam between the guard and the bumper, back from the lamp. */
const SEAM: Line = [
  [0.8, 0.41],
  [0.834, 0.363],
  [0.858, 0.343],
];

function side(b: VehicleBuilder, s: number): void {
  // The front guard, from the seam with the bumper and the tip of the lamp back to the door.
  const arched = under(S.FRONT_FLARE, S.FRONT_ARCH);
  const seam = arched.findIndex(([, y]) => y > 0.32);
  const lamp = [
    [0.812, 0.43],
    [0.833, 0.49],
    [0.838, 0.54],
    [0.836, 0.578],
    [0.822, 0.592],
  ].map(([x, y]): [number, number] => [S.nose(1)(S.around(x), y).z, y]);
  b.tag = Z.Front;
  tiled(
    b,
    s,
    [
      ...[...lamp].reverse(),
      ...SEAM.map(([x, y]): [number, number] => [S.nose(1)(S.around(x), y).z, y]),
      ...arched.slice(seam),
      [S.DOOR, S.SILL],
      ...along(S.DOOR, S.TIP, (z) => S.foot(z) + 0.001, 0.03),
    ],
    S.skin(s),
    C.paint,
    ruled(-2.25, S.DOOR, 0.03),
    [...ruled(-0.04, 0.55, 0.025), ...ruled(0.56, 0.82, 0.012)],
  );
  // Both doors and the pillars in one, with the windows cut out.
  const glasshouse = rounded(S.GLASSHOUSE);
  const posts = [0.85, 0.92, 0.99, 1.06, 1.13].map((y): [number, number] => [S.post(y), y]);
  const panel: Line = [
    [S.DOOR, S.SILL],
    [S.CAB, S.SILL],
    ...S.REAR_POST,
    ...along(0.88, -0.28, S.roofEdge, 0.05),
    ...posts.reverse(),
    [S.post(0.8), 0.8],
    [S.DOOR, S.shoulder(S.DOOR)],
  ];
  b.tag = Z.Sides;
  tiled(b, s, panel, S.skin(s), C.paint, ruled(S.DOOR, 1.1, 0.075), LEVELS, [glasshouse]);
  // The trim behind it closes the cabin in below, between and above the windows.
  b.tag = Z.Trim;
  tiled(
    b,
    -s,
    panel,
    behind(S.skin(s, -0.003), s, 0.032),
    C.trim,
    ruled(S.DOOR, 1.1, 0.2),
    LEVELS,
    [glasshouse],
    M.Fabric,
  );
  // The tray's side, from the gap behind the cab to the corner by the lamp.
  const last = (y: number) => S.tailAt(y) - S.REACH + 0.01;
  const flank: Line = [
    [S.CAB + 0.012, S.SILL],
    ...under(S.REAR_FLARE, S.REAR_ARCH).slice(1),
    [2.13, -0.02],
    [2.44, 0],
    ...[0.05, 0.15, 0.25, 0.37, 0.52, 0.67, 0.77].map((y): [number, number] => [last(y), y]),
    ...along(last(0.825), S.CAB + 0.012, S.rail, 0.08),
  ];
  b.tag = Z.Rear;
  tiled(b, s, flank, S.tray(s), C.paint, ruled(1.1, 2.5, 0.08), [
    ...LEVELS.filter((y) => y < 0.72),
    0.725,
    0.74,
    0.755,
    0.77,
    0.782,
    0.793,
    0.803,
    0.813,
    0.822,
  ]);
  arch(b, s, S.FRONT_FLARE, S.FRONT_ARCH, Z.Front, S.sideAt);
  arch(b, s, S.REAR_FLARE, S.REAR_ARCH, Z.Rear, S.trayAt);

  // Dark housings over the tyres.
  for (const [cut, axle] of [
    [S.FRONT_ARCH, -S.AXLE],
    [S.REAR_ARCH, S.AXLE],
  ] as const) {
    const [inner, outer, high] = axle < 0 ? [0.38, 0.8, 0.53] : [0.5, 0.8, 0.53];
    const [a, c] = [cut[0], cut[cut.length - 1]];
    extrudeX(
      b,
      sideShape([
        [a[0] - 0.03, high - 0.1],
        [a[0] + 0.1, high],
        [c[0] - 0.1, high],
        [c[0] + 0.03, high - 0.1],
        [c[0] + 0.03, c[1]],
        ...[...cut].reverse().map(([z, y]): Vtx => [z, y + 0.006]),
        [a[0] - 0.03, a[1]],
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

  // Shut lines.
  const shut = (points: Line, zone: number = Z.Sides, at = S.skin(s, 0.0012)) =>
    gap(b, lay(dense(points, 0.025), at), zone);
  shut(closed(S.SHUT));
  shut([
    [S.PILLAR + 0.01, 0],
    [S.PILLAR, 0.4],
    [S.PILLAR, 0.774],
  ]);
  shut(
    [
      [S.CAB + 0.012, S.SILL],
      [S.CAB + 0.012, 0.79],
    ],
    Z.Rear,
    S.tray(s, -0.001),
  );
  // The seam between the guard and the bumper.
  gap(
    b,
    SEAM.map(([x, y]) => S.nose(s, 0.0008)(S.around(x), y)).concat([S.skin(s, 0.001)(-2.022, 0.33)]),
    Z.Front,
  );
  // The fuel door is on the left.
  if (s < 0)
    gap(
      b,
      lay(
        closed(
          dense(
            rounded([
              [1.22, 0.475, 0.035],
              [1.42, 0.475, 0.035],
              [1.42, 0.625, 0.035],
              [1.22, 0.625, 0.035],
            ]),
            0.04,
          ),
        ),
        S.tray(s, 0.0008),
      ),
      Z.Rear,
    );
  for (const [z, y] of [
    [-0.13, 0.624],
    [0.745, 0.666],
  ])
    handle(b, s, (u, dy, out) => S.skin(s, out)(z + u, y + dy));
  vent(b, s);
  // The sticker on the side of the tray reads the right way round on both sides.
  printOn(
    b,
    'fourByFour',
    Z.Rear,
    (u, t) => S.tray(s, 0.001)(2.245 + s * (0.5 - u) * 0.31, 0.64 + t * 0.085),
    6,
  );
  windows(b, s, glasshouse);
}

/** The chrome-framed vent on the guard, with the engine's size on the bar across its middle. */
function vent(b: VehicleBuilder, s: number): void {
  const outline = rounded([
    [-1.218, 0.575, 0.012],
    [-1.166, 0.63, 0.015],
    [-0.998, 0.636, 0.008],
    [-1.008, 0.481, 0.008],
    [-1.137, 0.481, 0.02],
  ]);
  const slots = [
    rounded([
      [-1.182, 0.592, 0.008],
      [-1.157, 0.617, 0.008],
      [-1.012, 0.622, 0.006],
      [-1.015, 0.592, 0.006],
    ]),
    rounded([
      [-1.166, 0.541, 0.008],
      [-1.129, 0.496, 0.008],
      [-1.02, 0.496, 0.006],
      [-1.017, 0.541, 0.006],
    ]),
  ];
  b.tag = Z.Front;
  const [face, root] = [S.skin(s, 0.009), S.skin(s, 0)];
  sheet(b, s, dense(outline, 0.03), face, C.chrome, M.Metal, slots, 0.04);
  const edge = closed(dense(outline, 0.03));
  quilt(b, [lay(edge, root), lay(edge, face)], s, C.chrome, M.Metal, true);
  for (const slot of slots) {
    b.tag = Z.Front;
    const ring = closed(dense(slot, 0.03));
    well(b, lay(ring, face), lay(ring, root), C.rubber, M.Rubber);
    sheet(b, s, dense(slot, 0.03), S.skin(s, 0.002), C.rubber, M.Rubber, [], 0.05);
  }
  // Reads forwards on both sides.
  printOn(
    b,
    'litres',
    Z.Front,
    (u, t) => S.skin(s, 0.0105)(-1.075 + s * (0.5 - u) * 0.1, 0.553 + t * 0.027),
    2,
  );
}

/** The dark band: door frames, rubber and glass. */
function windows(b: VehicleBuilder, s: number, band: Line): void {
  const face = S.skin(s, -0.003),
    panes = S.PANES.map((p) => rounded(p));
  b.tag = Z.Sides;
  const edge = closed(dense(band, 0.06));
  well(b, lay(edge, S.skin(s)), lay(edge, S.skin(s, -0.012)), C.rubber, M.Rubber);
  sheet(b, s, dense(band, 0.08), face, C.frame, M.Rubber, panes, 0.16);
  lining(b, s, dense(band, 0.1), face, 0.032, C.trim, M.Fabric, panes, 0.3);
  for (const pane of panes) {
    const ring = closed(dense(pane, 0.08));
    b.tag = Z.Sides;
    well(b, lay(ring, face), lay(ring, behind(face, s, 0.033)), C.rubber, M.Rubber);
    b.tag = Z.Glass;
    sheet(b, s, dense(pane, 0.1), S.skin(s, -0.013), C.glass, M.Glass, [], 0.22);
  }
  gap(b, [S.skin(s, -0.001)(S.PILLAR, 0.774), S.skin(s, -0.001)(S.PILLAR + 0.016, 1.206)]);
}

// --- Windscreen, roof and the back of the cab -------------------------------------------------------

/** Across the painted post at a share of its height: beside the glass, its middle, and the door's edge. */
function pillar(t: number): V[] {
  const { low, top, foot, head } = S.SCREEN,
    y = mix(low + 0.004, S.roofEdge(-0.28) + 0.004, t),
    z = S.post(y),
    a = S.screen()(mix(foot, head, t) - 0.004, mix(low + 0.004, top, t)),
    c = v(S.sideAt(y, z), y, z);
  // Rolled round the corner between the two.
  const mid = a
    .clone()
    .lerp(c, 0.5)
    .add(v(0.012, 0.004, -0.014));
  return steps(6).map((f) =>
    a
      .clone()
      .multiplyScalar((1 - f) ** 2)
      .addScaledVector(mid, 2 * f * (1 - f))
      .addScaledVector(c, f * f),
  );
}

function windscreen(b: VehicleBuilder): void {
  const { low, top, foot, head } = S.SCREEN;
  const outline = (by: number): Line =>
    dense(
      rounded([
        [-foot + by, low + by * 0.6, 0.04],
        [foot - by, low + by * 0.6, 0.04],
        [head - by, top - by * 0.7, 0.05],
        [-head + by, top - by * 0.7, 0.05],
      ]),
      0.1,
    );
  // A black border under the edge of the glass.
  b.tag = Z.Front;
  sheet(b, 1, outline(0), S.screen(0.001), C.black, M.Rubber, [outline(0.035)], 0.12);
  sheet(b, -1, outline(-0.01), S.screen(-0.004), C.black, M.Rubber, [outline(0.035)], 0.12);
  b.tag = Z.Glass;
  sheet(b, 1, outline(0.03), S.screen(-0.002), C.screen, M.Glass, [], 0.14);
  b.chain(lay(closed(outline(0)), S.screen(0.001)), 0.006, C.rubber, M.Rubber, Z.Front);
  for (const x of [-0.5, 0.1]) {
    const p = S.screen(0.012)(x, low + 0.012);
    b.block(p.x, p.y, p.z, 0.034, 0.03, 0.034, C.rubber, M.Rubber, Z.Front, 0.008);
    if (movingWipers) continue;
    const on = (dx: number, y: number, out: number) => S.screen(out)(x + dx, low + y);
    b.rod(on(0, 0.012, 0.022), on(0.3, 0.04, 0.02), 0.006, C.black, M.Metal, Z.Front);
    b.rod(on(0.02, 0.022, 0.01), on(0.54, 0.05, 0.01), 0.008, C.rubber, M.Rubber, Z.Front);
  }
  // The P plate inside the glass, low on the passenger's side, seen from the front and from the cab.
  const plate =
    (out: number): Surface =>
    (u, t) =>
      S.screen(out)(-0.5 - u * 0.17, low + 0.022 + t * 0.105);
  printOn(b, 'probation', Z.Front, plate(0.0035), 2);
  b.tag = Z.Trim;
  const inside = plate(-0.006);
  press(
    b,
    [0, 1].map((t) => [0, 0.5, 1].map((u) => inside(u, t))),
    v(0, 0, 1),
    C.liner,
    M.Fabric,
  );
  const levels = steps(16);
  for (const s of sides) {
    const section = (t: number, depth: number) =>
      pillar(t).map((p, i) => v(s * (p.x - depth * (0.4 + 0.1 * i)), p.y, p.z + depth * (1 - 0.133 * i)));
    b.tag = Z.Sides;
    quilt(
      b,
      levels.map((t) => {
        // The outer edge tucks in under the door frame.
        const row = section(t, 0),
          { y, z } = row[row.length - 1];
        return [...row, S.skin(s, -0.003)(z + 0.02, y)];
      }),
      -s,
      C.paint,
    );
    quilt(
      b,
      levels.map((t) => {
        // From the edge of the glass, so no light shows down the join.
        const [near, ...rest] = section(t, 0.034),
          edge = pillar(t)[0];
        const last = rest[rest.length - 1];
        return [
          v(s * (edge.x - 0.006), edge.y, edge.z + 0.004),
          near,
          ...rest,
          S.skin(s, -0.02)(last.z + 0.05, last.y),
        ];
      }),
      s,
      C.liner,
      M.Fabric,
    );
  }
}

const ROOF_END = 1.03;
/** The roof runs from the top of the glass to the back of the cab. */
function roofPoint(f: number, t: number): V {
  let x = 0,
    z = 0;
  for (let i = 0; i < 10; i++) {
    const front = S.screen()(x, S.SCREEN.top).z + 0.004,
      back = ROOF_END - 0.045 * (x / 0.67) ** 6;
    z = mix(front, back, t);
    x = f * S.sideAt(S.roofEdge(z), z);
  }
  return v(x, S.roofAt(f, z), z);
}

function roof(b: VehicleBuilder): void {
  const across = [
    0, 0.15, 0.3, 0.45, 0.58, 0.65, 0.68, 0.71, 0.75, 0.78, 0.81, 0.86, 0.91, 0.945, 0.97, 0.985, 0.995, 1,
  ];
  const length = [0, 0.012, 0.03, 0.06, 0.1, 0.16, 0.24, 0.35, 0.48, 0.6, 0.72, 0.82, 0.9, 0.95, 0.98, 1];
  for (const s of sides) {
    const at = (f: number, t: number, drop = 0, squeeze = 1) => {
      const p = roofPoint(f, t);
      return v(s * p.x * squeeze, p.y - drop, p.z);
    };
    b.tag = Z.Roof;
    const rows = length.map((t) => across.map((f) => at(f, t)));
    quilt(b, rows, -s, C.paint, M.Paint, true);
    // Its sides lap over the tops of the doors, so no light shows through the join.
    const side = rows.map((row) => row[row.length - 1]);
    quilt(b, [side, side.map((p) => S.skin(s, 0.0015)(p.z, p.y - 0.008))], s, C.paint);
    // The front edge folds down to the glass.
    const lip = rows[0];
    press(b, [lip, lip.map((p) => v(p.x * 0.985, p.y - 0.024, p.z - 0.014))], v(0, 0.4, -1), C.paint);
    // The back edge rolls over into the panel round the window.
    const rear = rows[rows.length - 1];
    press(
      b,
      [
        rear,
        rear.map((p) => v(p.x * 0.995, p.y - 0.008, p.z + 0.012)),
        rear.map((p) => {
          const y = p.y - 0.032;
          return v(p.x * 0.985, y, Math.max(p.z + 0.012, S.cabBack(0.002)(p.x, y).z));
        }),
      ],
      v(0, 0.6, 1),
      C.paint,
    );
    b.tag = Z.Trim;
    quilt(
      b,
      [0, 0.03, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9, 1].map((t) =>
        [0, 0.4, 0.7, 0.85, 0.94, 1].map((f) => at(f, t, 0.034, 0.985)),
      ),
      s,
      C.liner,
      M.Fabric,
      true,
    );
  }
}

/** The back of the cab: its window in a painted panel, turned round the corners to the doors. */
function cab(b: VehicleBuilder): void {
  const LOW = 0.35,
    TOP = 1.216;
  const levels = [LOW, 0.6, 0.8, 0.86, 0.88, 0.9, 0.95, 1.0, 1.06, 1.12, 1.16, 1.19, TOP];
  const border = (by: number): Line => [
    ...levels.map((y): [number, number] => [-S.turn(y) + by, y]),
    ...[...levels].reverse().map((y): [number, number] => [S.turn(y) - by, y]),
  ];
  const pane = rounded([
    [-0.69, 0.815, 0.05],
    [0.69, 0.815, 0.05],
    [0.588, 1.19, 0.07],
    [-0.588, 1.19, 0.07],
  ]);
  const hole = dense(pane, 0.1);
  b.tag = Z.Rear;
  sheet(b, 1, dense(border(0), 0.1), S.cabBack(), C.paint, M.Paint, [hole], 0.12);
  well(b, lay(closed(hole), S.cabBack()), lay(closed(hole), S.cabBack(-0.035)), C.rubber, M.Rubber);
  b.chain(lay(closed(hole), S.cabBack(0.002)), 0.009, C.rubber, M.Rubber, Z.Rear);
  b.tag = Z.Glass;
  sheet(b, 1, hole, S.cabBack(-0.008), C.glass, M.Glass, [], 0.18);
  b.tag = Z.Trim;
  sheet(b, -1, dense(border(-0.03), 0.1), S.cabBack(-0.034), C.trim, M.Fabric, [hole], 0.14);
  // The other P plate, and the dealer's sticker.
  const on =
    (x: number, y: number, w: number, h: number, out: number): Surface =>
    (u, t) =>
      S.cabBack(out)(-(x + (u - 0.5) * w), y + (t - 0.5) * h);
  printOn(b, 'probation', Z.Rear, on(-0.56, 0.925, 0.17, 0.135, -0.005), 2);
  printOn(b, 'dealer', Z.Rear, on(0.545, 0.87, 0.095, 0.036, -0.0055), 1);
  const back = on(-0.56, 0.925, 0.17, 0.135, -0.011);
  press(
    b,
    [0, 1].map((t) => [0, 1].map((u) => back(u, t))),
    v(0, 0, -1),
    C.liner,
    M.Fabric,
  );
  for (const s of sides) {
    b.tag = Z.Rear;
    // Round the corner from the back panel to the edge of the doors.
    const rows = levels.map((y) => {
      const a = S.cabBack(-0.001)(-s * S.turn(y), y),
        c = S.skin(s, -0.0005)(S.postBack(y) - 0.004, y),
        m = v(c.x - s * 0.004, y, a.z - 0.002);
      return steps(8).map((f) =>
        a
          .clone()
          .multiplyScalar((1 - f) ** 2)
          .addScaledVector(m, 2 * f * (1 - f))
          .addScaledVector(c, f * f),
      );
    });
    quilt(b, rows, s, C.paint);
    quilt(
      b,
      rows.map((row) => row.map((p) => v(p.x - s * 0.02, p.y, p.z - 0.03))),
      -s,
      C.trim,
      M.Fabric,
    );
  }
}

// --- Tail -----------------------------------------------------------------------------------------

function tail(b: VehicleBuilder): void {
  const { half, low, top, fold } = S.GATE;
  const outline = dense(
    [
      [-half + 0.004, low],
      [half - 0.004, low],
      [half - 0.004, top],
      [-half + 0.004, top],
    ],
    0.12,
  );
  b.tag = Z.Rear;
  tiled(b, 1, outline, S.tail(), C.paint, ruled(-0.72, 0.72, 0.12), [
    ...ruled(low, 0.46, 0.05),
    fold - 0.008,
    fold - 0.003,
    fold + 0.003,
    fold + 0.008,
    ...ruled(0.5, 0.79, 0.05),
    0.805,
    0.815,
    0.825,
  ]);
  gap(
    b,
    lay(
      dense(
        [
          [-half, top],
          [-half, low],
          [half, low],
          [half, top],
        ],
        0.08,
      ),
      S.tail(0.0005),
    ),
    Z.Rear,
    0.0035,
  );
  // Its bottom edge, and the inside of it under the cover.
  const foot = steps(8).map((t) => S.tail()(mix(-half, half, t), low));
  press(b, [foot, foot.map((p) => v(p.x, p.y, p.z - 0.05))], v(0, -1, 0), C.paint);
  // Handle in its dish, badges and lettering.
  const h = S.tail()(-0.012, 0.694);
  b.tag = Z.Rear;
  const dish = rounded([
    [-0.142, 0.652, 0.04],
    [0.118, 0.652, 0.04],
    [0.124, 0.72, 0.015],
    [-0.148, 0.72, 0.015],
  ]);
  sheet(b, 1, dense(dish, 0.05), S.tail(0.0015), C.frame, M.Paint, [], 0.08);
  b.push()
    .translate(h.x, h.y + 0.004, h.z + 0.012)
    .rotate(-0.13, 0, 0);
  b.block(0, 0, 0, 0.252, 0.046, 0.026, C.chrome, M.Metal, Z.Rear, 0.009);
  b.block(-0.02, 0, 0.0133, 0.15, 0.03, 0.003, C.chrome.clone().multiplyScalar(0.8), M.Metal, Z.Rear);
  b.rod(v(0.1, 0, 0.012), v(0.1, 0, 0.0165), 0.012, C.steel, M.Metal, Z.Rear);
  b.rod(v(0.1, 0, 0.0165), v(0.1, 0, 0.0172), 0.006, C.rubber, M.Rubber, Z.Rear);
  b.pop();
  const badge = S.tail()(0, 0.523);
  b.push()
    .translate(0.01, badge.y, badge.z + 0.008)
    .rotate(-0.17, 0, 0);
  oval(b, 0, 0, 0, 0.122, 1);
  b.pop();
  const on =
    (x: number, y: number, w: number, high: number, out: number): Surface =>
    (u, t) =>
      S.tail(out)(-(x + (u - 0.5) * w), y + (t - 0.5) * high);
  printOn(b, 'tail', Z.Rear, on(0.004, 0.363, 1.4, 0.0625, 0.0022), 8);
  printOn(b, 'xlt', Z.Rear, on(0.596, 0.703, 0.2, 0.042, 0.005), 2);

  const rows = [
    0, 0.05, 0.09, 0.17, 0.26, 0.37, 0.465, 0.485, 0.57, 0.67, 0.73, 0.76, 0.777, 0.792, 0.805, 0.815, 0.823,
  ];
  for (const s of sides) {
    b.tag = Z.Rear;
    // The corner beside the gate rolls over at the top, like the rail.
    const roll = (y: number) =>
      0.045 * (1 - Math.sqrt(1 - Math.min(1, Math.max(0, (y - 0.765) / 0.06)) ** 2));
    quilt(
      b,
      rows.map((y) => steps(16).map((t) => S.corner(s, -roll(y))(t, y))),
      s,
      C.paint,
    );
    // The body's edge facing the gate, and its dark inside.
    const edge = rows.map((y) => S.corner(s, -roll(y))(0, y));
    press(b, [edge, edge.map((p) => v(p.x, p.y, p.z - 0.06))], v(-s, 0, 0), C.paint);
    lamps(b, s);
  }
  // Behind the gate, above the bumper.
  b.block(0, 0.17, 2.665, 1.5, 0.17, 0.02, C.black, M.Rubber, Z.Rear);
}

function lamps(b: VehicleBuilder, s: number): void {
  // On the corner the outline runs the other way round, so its panels face `-s`.
  const on = (out: number) => S.corner(s, out);
  const shape = (corners: [number, number, number?][]) => dense(rounded(corners), 0.05);
  const outer = shape([
    [0.02, 0.284, 0.01],
    [0.44, 0.292, 0.04],
    [0.66, 0.38, 0.08],
    [0.8, 0.58, 0.1],
    [0.84, 0.758, 0.03],
    [0.5, 0.752, 0.05],
    [0.02, 0.737, 0.01],
  ]);
  // Every layer is cut along the same lines, so they never cross on the curve.
  const [across, up] = [ruled(0, 1, 1 / 24), ruled(0.28, 0.77, 0.03, [0.465, 0.475, 0.485])];
  const layer = (edge: Line, out: number, color: THREE.Color, slot: typeof b.slot, holes: Line[] = []) =>
    tiled(b, -s, edge, on(out), color, across, up, holes, slot);
  b.tag = Z.Rear;
  layer(outer, 0.008, C.darkRed, M.Paint);
  b.chain(lay(closed(outer), on(0.002)), 0.0065, C.darkRed, M.Paint, Z.Rear);
  // Red over the top half and round both clear lenses.
  const box = (t0: number, y0: number, t1: number, y1: number, r: number) =>
    shape([
      [t0, y0, r],
      [t1, y0 + 0.004, r],
      [t1, y1 + 0.004, r],
      [t0, y1, r],
    ]);
  const clear = [box(0.07, 0.468, 0.6, 0.574, 0.02), box(0.07, 0.328, 0.52, 0.44, 0.02)];
  layer(
    shape([
      [0.035, 0.29, 0.01],
      [0.43, 0.299, 0.04],
      [0.64, 0.385, 0.08],
      [0.78, 0.582, 0.1],
      [0.815, 0.75, 0.03],
      [0.5, 0.745, 0.05],
      [0.035, 0.73, 0.01],
    ]),
    0.0105,
    C.red,
    M.Red,
    clear,
  );
  layer(box(0.1, 0.612, 0.55, 0.71, 0.02), 0.0118, C.darkRed, M.Red);
  clear.forEach((lens, i) => {
    // The upper lens is the indicator, the lower one the reversing lamp.
    layer(lens, 0.0092, C.lens, i ? M.Lamp : M.Amber);
    b.chain(lay(closed(lens), on(0.0105)), 0.0035, C.lampBody, M.Metal, Z.Rear);
    const y0 = i ? 0.328 : 0.468,
      wide = i ? 0.4 : 0.48;
    for (let k = 1; k < 7; k++)
      b.chain(
        steps(10).map((t) => on(0.0098)(0.09 + wide * t, y0 + 0.015 * k + 0.002)),
        0.0011,
        C.steel,
        M.Metal,
        Z.Rear,
      );
    const bulb = steps(20)
      .slice(1)
      .map((t): [number, number] => [
        (i ? 0.257 : 0.307) + 0.1 * Math.cos(t * 2 * Math.PI),
        y0 + 0.062 + 0.014 * Math.sin(t * 2 * Math.PI),
      ]);
    layer(bulb, 0.0112, i ? C.steel : C.amber, M.Metal);
  });
}

/** The grey XLT with its tray cover, sports bar, roof bars, cabin and chassis. */
export function buildXltBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  bonnet(b);
  addXltNose(b);
  windscreen(b);
  for (const s of sides) side(b, s);
  roof(b);
  cab(b);
  tail(b);
  addXltInterior(b);
  addXltGear(b, tuning, wheel);
  return cleanGeometry(b.build());
}
