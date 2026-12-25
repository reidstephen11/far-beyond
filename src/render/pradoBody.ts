import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry } from './bodyRefinement';
import { extrudeX, sideShape, type Vtx } from './bodyShapes';
import { along, rect } from './dentsideCab';
import {
  behind,
  closed,
  curve,
  dense,
  even,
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
import { addPradoGear } from './pradoGear';
import { addPradoInterior } from './pradoInterior';
import { pradoColors as C, printOn } from './pradoPaint';
import * as S from './pradoShape';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { movingWipers } from './wipers';

// The white 120 Series Prado. x across, y up, z backwards, so the nose is at -z. The outlines measured
// from the photographs are in pradoShape.ts.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.0028) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);

// --- Bonnet and nose ------------------------------------------------------------------------------

const SHARES = [
  0, 0.1, 0.22, 0.34, 0.45, 0.51, 0.56, 0.61, 0.66, 0.73, 0.8, 0.85, 0.89, 0.92, 0.945, 0.965, 0.98, 0.99,
  0.997, 1,
];
/** A line of points spread evenly along another. */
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
    return points[i - 1].clone().lerp(points[i], (at - run[i - 1]) / (run[i] - run[i - 1]));
  });
}

/** A point on the bonnet: a share of the way out to its edge, and of the way back from its lip. */
function hood(f: number, t: number): V {
  const side = mix(-1.684, S.COWL, t),
    x = f * S.edge(side),
    u = S.around(Math.min(x, 0.86)),
    y0 = S.brow(x),
    first = f === 1 ? -1.684 : S.nose(1)(u, y0).z,
    z = f === 1 ? side : mix(first, S.bonnetBack(x), t),
    // The front edge rolls down over the first few centimetres.
    rise = Math.min(1, (z - first) / 0.045),
    top = f === 1 ? S.foot(z) : S.bonnet(x, z);
  return v(x, mix(y0, Math.max(top, y0), Math.sin((rise * Math.PI) / 2)), z);
}

function bonnet(b: VehicleBuilder): void {
  const rows = [0, 0.006, 0.014, 0.025, 0.042, 0.065, 0.1, 0.16, 0.24, 0.34, 0.46, 0.58, 0.7, 0.82, 0.92, 1];
  for (const s of sides) {
    const at = (f: number, t: number) => {
      const p = hood(f, t);
      return p.setX(s * p.x);
    };
    b.tag = Z.Front;
    quilt(
      b,
      rows.map((t) => SHARES.map((f) => at(f, t))),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    // The gap along the guard, and round the front over the grille and lamp.
    gap(
      b,
      [
        ...rows.slice(2, -1).map((t) => at(0.945, t)),
        ...[0.945, 0.92, 0.88, 0.845].map((f, i) => at(f, 0.985 + 0.005 * i)),
      ].map((p) => p.add(v(s * 0.0008, 0.0012, 0))),
      Z.Front,
    );
    gap(
      b,
      SHARES.map((f) => at(f, 0).add(v(0, -0.002, -0.001))),
      Z.Front,
      0.004,
    );
    // The black cowl between the bonnet and the glass, and its body-colour ends.
    const xs = [0, 0.15, 0.3, 0.45, 0.58, 0.68, 0.735];
    const front = xs.map((x) => v(s * x, S.bonnet(x, S.bonnetBack(x)) - 0.006, S.bonnetBack(x) - 0.004));
    const back = xs.map((x) => {
      const p = S.screen()(x, S.SCREEN.low + 0.004);
      return v(s * p.x, p.y, p.z);
    });
    press(
      b,
      [
        front,
        front.map((p, i) =>
          p
            .clone()
            .lerp(back[i], 0.6)
            .add(v(0, -0.012, 0)),
        ),
        back,
      ],
      v(0, 1, 0),
      C.black,
      M.Rubber,
    );
    // The painted corner: from the back edge of the bonnet to the foot of the pillar and the top of the guard.
    const from = steps(24).map((f) => hood(mix(0.735 / S.edge(S.COWL), 1, f), 1).add(v(0, -0.004, 0)));
    const foot = pillar(0),
      end = foot[foot.length - 1];
    const to = [
      ...foot,
      ...steps(5)
        .slice(1)
        .map((f) => S.skin(1, 0.0012)(mix(end.z, S.COWL + 0.006, f), mix(end.y, 0.792, f))),
      ...steps(5)
        .slice(1)
        .map((f) => S.skin(1, 0.0012)(S.COWL + 0.006, mix(0.792, S.foot(S.COWL) - 0.004, f))),
    ];
    const near = spaced(from, 36),
      far = spaced(to, 36);
    quilt(
      b,
      steps(5).map((t) =>
        near.map((p, i) =>
          p
            .clone()
            .lerp(far[i], t)
            .multiply(v(s, 1, 1)),
        ),
      ),
      -s,
      C.paint,
    );
    // Clips along the clear stone guard.
    for (const x of [0.2, 0.52]) {
      const p = hood(x / S.edge(-1.684), 0.045);
      b.block(s * p.x, p.y + 0.004, p.z, 0.022, 0.014, 0.026, C.rubber, M.Rubber, Z.Front, 0.004);
    }
  }
  printOn(
    b,
    'bonnet',
    Z.Front,
    (u, t) => {
      const x = 0.16 - 0.32 * u,
        z = -1.93 + 0.055 * t,
        p = hood(Math.abs(x) / S.edge(-1.684), (z + 1.98) / 0.93);
      return v(x, p.y + 0.012, p.z);
    },
    10,
  );
}

/** Headlamp lens centres. */
export const PRADO_HEADLAMPS = sides.map((s) => {
  const p = S.nose(s, 0.012)(S.BULB.u, S.BULB.y);
  return { x: p.x, y: p.y, z: p.z };
});

function nose(b: VehicleBuilder): void {
  b.tag = Z.Front;
  // The bright surround, the dark opening in it, and its upright bars.
  const both: Surface = (x, y) => S.nose(x < 0 ? -1 : 1)(Math.abs(x), y);
  const proud =
    (out: number): Surface =>
    (x, y) =>
      both(x, y).add(v(0, 0, -out));
  const outer = rect(-0.452, 0.372, 0.452, 0.612, 0.03),
    inner = rect(-0.418, 0.4, 0.418, 0.584, 0.02);
  sheet(b, 1, dense(outer, 0.08), proud(0.014), C.chrome, M.Metal, [dense(inner, 0.08)], 0.09);
  const rim = closed(dense(outer, 0.08)),
    lip = closed(dense(inner, 0.08));
  b.chain(lay(rim, proud(0.012)), 0.005, C.chrome, M.Metal, Z.Front);
  well(b, lay(lip, proud(0.014)), lay(lip, proud(-0.05)), C.black, M.Rubber);
  sheet(b, 1, inner, proud(-0.05), C.black, M.Rubber, [], 0.3);
  for (let i = -4; i <= 4; i++) {
    if (!i) continue;
    const x = i * 0.0905,
      p = proud(-0.002)(x, 0.492);
    b.push().translate(p.x, p.y, p.z).rotate(0.29, 0, 0);
    b.block(0, 0, 0, 0.022, 0.19, 0.03, C.chrome, M.Metal, Z.Front, 0.006);
    b.pop();
  }
  for (const y of [0.45, 0.535]) {
    const row = steps(12).map((t) => proud(-0.012)(mix(-0.41, 0.41, t), y));
    b.chain(row, 0.007, C.black, M.Rubber, Z.Front);
  }
  // Toyota's three ovals.
  const middle = proud(0.026)(0, 0.5);
  const oval = (rx: number, ry: number, dy: number, r: number) =>
    b.chain(
      steps(28).map((t) => {
        const a = t * 2 * Math.PI;
        return v(
          rx * Math.cos(a),
          middle.y + dy + ry * Math.sin(a),
          middle.z + 0.3 * (dy + ry * Math.sin(a)),
        );
      }),
      r,
      C.chrome,
      M.Metal,
      Z.Front,
    );
  oval(0.082, 0.056, 0, 0.0085);
  oval(0.026, 0.05, 0, 0.0065);
  oval(0.052, 0.019, 0.028, 0.0065);

  const lamp = rounded(S.HEADLAMP);
  for (const s of sides) {
    // A clear lens over a bright bowl, with the main lamp, high beam and indicator inside.
    const on = (out: number) => S.nose(s, out);
    b.tag = Z.Front;
    const edge = closed(dense(lamp, 0.05));
    sheet(b, s, dense(lamp, 0.05), on(0.009), C.bowl, M.Metal, [], 0.06);
    b.chain(lay(edge, on(0.004)), 0.006, C.black, M.Rubber, Z.Front);
    const disc = (u: number, y: number, r: number, out: number, color: THREE.Color, slot: typeof b.slot) =>
      sheet(
        b,
        s,
        steps(24)
          .slice(1)
          .map((t): [number, number] => [
            u + r * Math.cos(t * 2 * Math.PI),
            y + r * Math.sin(t * 2 * Math.PI),
          ]),
        on(out),
        color,
        slot,
        [],
        0.05,
      );
    for (const [u, y, r] of [
      [S.BULB.u, S.BULB.y, 0.072],
      [0.525, 0.545, 0.034],
    ]) {
      disc(u, y, r * 1.12, 0.0098, C.chrome, M.Metal);
      disc(u, y, r, 0.0105, C.frame, M.Metal);
      disc(u, y, r * 0.8, 0.012, C.steel, M.Headlamp);
      disc(u, y, r * 0.3, 0.0132, C.lamp, M.Headlamp);
    }
    const turn = rounded([
      [0.735, 0.44, 0.01],
      [0.81, 0.47, 0.02],
      [0.865, 0.6, 0.02],
      [0.76, 0.59, 0.02],
    ]);
    sheet(b, s, dense(turn, 0.04), on(0.0112), C.lens, M.Amber, [], 0.05);
    // Reflector ribs.
    for (const u of [0.7, 0.72])
      b.chain(
        steps(5).map((t) => on(0.0105)(u + t * 0.02, mix(0.42, 0.61, t))),
        0.0022,
        C.chrome,
        M.Metal,
        Z.Front,
      );
    // The painted strip between the bonnet's lip and the lamp and grille, and the panel under them.
    b.tag = Z.Front;
    const us = [0, 0.12, 0.24, 0.36, 0.46, 0.56, 0.66, 0.74, 0.8, 0.85, 0.9, 0.94];
    const strip = (y: (u: number) => number, out = 0) => us.map((u) => on(out)(u, y(u)));
    quilt(b, [strip((u) => S.brow(on(0)(u, 0.6).x * s) + 0.001), strip(() => 0.57, -0.004)], s, C.paint);
    quilt(b, [strip(() => 0.4, -0.006), strip(() => 0.24, -0.02)], s, C.black, M.Rubber);
  }
  // The closed-in engine bay.
  b.block(0, 0.42, -1.76, 1.36, 0.34, 0.1, C.well, M.Rubber, Z.Trim);
  b.block(0, 0.38, -1.36, 0.78, 0.44, 0.8, C.well, M.Rubber, Z.Trim);
}

// --- Sides ----------------------------------------------------------------------------------------

/** The moulded flare over a wheel: from its outer edge on the body to the lip round the tyre. */
function flare(
  b: VehicleBuilder,
  s: number,
  line: Line,
  arch: Line,
  zone: number,
): (k: number, i: number) => V {
  const n = 32,
    from = even(line, n),
    to = even(arch, n);
  const reach = (z: number) => S.FLARE - 0.045 * ease(-z, 1.6, 1.85);
  const at = (k: number, i: number) => {
    const z = mix(from[i][0], to[i][0], k),
      y = mix(from[i][1], to[i][1], k),
      root = S.sideAt(from[i][1], from[i][0]) + 0.009;
    return v(s * mix(root, reach(z), Math.sin((k * Math.PI) / 2) ** 0.85), y, z);
  };
  const columns = steps(n).map((_, i) => i);
  b.tag = zone;
  quilt(
    b,
    [
      columns.map((i) => S.skin(s, -0.002)(...from[i])),
      ...[0.02, 0.07, 0.15, 0.27, 0.42, 0.6, 0.8, 0.94, 1].map((k) => columns.map((i) => at(k, i))),
    ],
    s,
    C.paint,
  );
  const rim = columns.map((i) => at(1, i));
  const hub = v(0, -0.05, arch[0][0] < 0 ? -S.AXLE : S.AXLE);
  for (let i = 1; i < rim.length; i++) {
    const pair = rim.slice(i - 1, i + 1);
    press(
      b,
      [pair, pair.map((p) => v(s * 0.77, p.y + 0.002, p.z))],
      hub.clone().sub(pair[0]).setX(0),
      C.well,
      M.Rubber,
    );
  }
  return at;
}

/** A door handle: a rounded pull arched over a shallow dish. `at` is along, up and out from its middle. */
function handle(
  b: VehicleBuilder,
  s: number,
  at: (u: number, dy: number, out: number) => V,
  zone: number,
): void {
  b.tag = zone;
  const dish = steps(36)
    .slice(1)
    .map((t): [number, number] => [0.062 * Math.cos(t * 2 * Math.PI), 0.027 * Math.sin(t * 2 * Math.PI)]);
  sheet(b, s, dish, (u, dy) => at(u, dy, 0.001), C.trim, M.Paint, [], 0.05);
  const along = [-1, -0.985, -0.94, -0.86, -0.74, -0.58, -0.3, 0, 0.3, 0.58, 0.74, 0.86, 0.94, 0.985, 1];
  quilt(
    b,
    along.map((t) => {
      const round = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 10)),
        out = 0.003 + 0.021 * (1 - Math.abs(t) ** 5);
      return steps(12).map((k) => {
        const a = k * 2 * Math.PI;
        return at(0.112 * t, 0.0155 * round * Math.sin(a), out + 0.0075 * round * Math.cos(a));
      });
    }),
    s,
    C.paint,
  );
}

function side(b: VehicleBuilder, s: number): void {
  const at = S.skin(s);
  const ys = ruled(0.02, 1.38, 0.07, [
    S.FOLD - 0.005,
    S.FOLD - 0.0015,
    S.FOLD + 0.0015,
    S.FOLD + 0.005,
    0.72,
    0.8,
    0.86,
  ]);
  // The front guard, from the edge of the lamp back to the door.
  const lamp = rounded(S.HEADLAMP)
    .filter(([u, y]) => u > 0.79 && (y < 0.6 || u > 0.93))
    .map(([u, y]): [number, number] => [S.nose(1)(u, y).z + 0.002, y]);
  // Panels run on a little way under the flares, so their edges are out of sight.
  const under = (line: Line, arch: Line): Line => {
    const to = even(arch, 32);
    return even(line, 32).map(([z, y], i) => [mix(z, to[i][0], 0.05), mix(y, to[i][1], 0.05)]);
  };
  const flareFront = under(S.FRONT_FLARE, S.FRONT_ARCH);
  b.tag = Z.Front;
  tiled(
    b,
    s,
    [
      ...[...lamp].reverse(),
      ...flareFront,
      [S.DOOR, S.SILL],
      [S.DOOR, 0.857],
      [S.post(0.845), 0.845],
      [S.COWL, 0.8],
      ...along(S.COWL, lamp[lamp.length - 1][0], (z) => S.foot(z) + 0.001, 0.03),
    ],
    at,
    C.paint,
    ruled(-1.92, S.DOOR, 0.03),
    [...ruled(0.02, 0.55, 0.02), ...ruled(0.56, 0.87, 0.01)],
  );
  // Both doors, the quarter and the pillars in one, with the windows cut out.
  // A little overlap with the corner panel, so no light shows through the join.
  const back = (y: number) => S.tailAt(y) - 0.283;
  const last = S.REAR_FLARE[S.REAR_FLARE.length - 1];
  const levels = [0.5, 0.62, 0.75, 0.88, 1.0, 1.12, 1.22, 1.3];
  const end = 1.765;
  const pillar = [0.9, 0.98, 1.06, 1.14, 1.2].map((y): [number, number] => [S.post(y), y]);
  const glasshouse = rounded(S.GLASSHOUSE);
  const panel: Line = [
    [S.DOOR, S.SILL],
    ...under(S.REAR_FLARE, S.REAR_ARCH),
    // Down behind the top of the bumper.
    [last[0], 0.4],
    [back(0.4), 0.4],
    ...levels.map((y): [number, number] => [back(y), y]),
    ...along(end, -0.2, S.roofEdge, 0.05),
    ...pillar.reverse(),
    [S.DOOR, 0.857],
  ];
  const cuts = ruled(S.DOOR, 2.05, 0.075);
  b.tag = Z.Sides;
  // It tucks in behind the corner panel at the very back.
  const tucked: Surface = (z, y) => S.skin(s, -0.003 * ease(z, back(y) - 0.02, back(y) - 0.006))(z, y);
  tiled(b, s, panel, tucked, C.paint, cuts, ys, [glasshouse]);
  // The trim behind it, so the cabin is closed in below, between and above the windows.
  b.tag = Z.Trim;
  tiled(
    b,
    -s,
    panel,
    behind(S.skin(s, -0.003), s, 0.032),
    C.trim,
    ruled(S.DOOR, 2.05, 0.2),
    ys,
    [glasshouse],
    M.Fabric,
  );
  flare(b, s, S.FRONT_FLARE, S.FRONT_ARCH, Z.Front);
  const wheel = flare(b, s, S.REAR_FLARE, S.REAR_ARCH, Z.Sides);

  // Dark housings over the tyres.
  for (const [cut, axle] of [
    [S.FRONT_ARCH, -S.AXLE],
    [S.REAR_ARCH, S.AXLE],
  ] as const) {
    const front = axle < 0;
    const z0 = cut[0][0] - (front ? 0 : 0.03),
      z1 = cut[cut.length - 1][0] + 0.03,
      [inner, outer, high] = front ? [0.385, 0.79, 0.54] : [0.475, 0.885, 0.525];
    extrudeX(
      b,
      sideShape([
        ...((front
          ? [
              [z0, 0.36],
              [-1.72, high],
            ]
          : [[z0, high]]) as Vtx[]),
        [z1, high],
        [z1, cut[cut.length - 1][1]],
        ...[...cut].reverse().map(([z, y]): Vtx => [z, y + 0.006]),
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

  // Shut lines.
  const shut = (points: Line, zone: number = Z.Sides) =>
    gap(b, lay(dense(points, 0.05), S.skin(s, 0.0006)), zone);
  shut([
    [S.DOOR, S.SILL],
    [S.DOOR, 0.7],
    ...curve([
      [S.DOOR, 0.7],
      [-0.815, 0.79],
      [-0.7, 0.905],
      [-0.42, 1.128],
      [-0.15, 1.262],
      [0.1, 1.313],
      [0.4, 1.332],
      [0.75, 1.337],
      [1.112, 1.338],
    ]).slice(1),
  ]);
  shut([
    [S.PILLAR, S.SILL],
    [S.PILLAR + 0.004, 0.5],
    [S.PILLAR + 0.01, 0.813],
  ]);
  shut([
    [1.182, 0.858],
    [1.192, 0.75],
    [1.19, 0.592],
  ]);
  // The back door's edge carries on over the flare.
  const cross = (k: number) => {
    let i = 1;
    while (wheel(k, i).z < 1.19) i++;
    const [from, to] = [wheel(k, i - 1), wheel(k, i)];
    return from.lerp(to, (1.19 - from.z) / (to.z - from.z)).add(v(s * 0.001, 0.0005, 0));
  };
  gap(b, [0.02, 0.07, 0.15, 0.27, 0.42, 0.6, 0.8, 0.94, 1].map(cross));

  // Handles: a pull standing over a shallow dish.
  for (const [z, y] of [
    [0.105, 0.668],
    [1.0, 0.7],
  ]) {
    handle(b, s, (u, dy, out) => S.skin(s, out)(z + u, y + dy), Z.Sides);
  }
  // Badge and side lamp ahead of the door.
  printOn(
    b,
    'diesel',
    Z.Front,
    (u, t) => S.skin(s, 0.003)(-0.905 + s * (0.5 - u) * 0.092, 0.572 + t * 0.036),
    2,
  );
  const marker = rect(-0.938, 0.539, -0.872, 0.561, 0.009);
  b.tag = Z.Front;
  sheet(b, s, marker, S.skin(s, 0.007), C.lamp, M.Amber, [], 0.1);
  b.chain(lay(closed(marker), S.skin(s, 0.003)), 0.0035, C.lampBody, M.Metal, Z.Front);
  if (s < 0) gap(b, lay(closed(dense(rect(1.715, 0.6, 1.93, 0.768, 0.05), 0.04)), S.skin(s, 0.0008)), Z.Rear);

  windows(b, s, glasshouse);
}

/** The dark band: door frames, rubber, tinted glass, and the weathershield on the front door. */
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
  // The shut line between the back door and the quarter.
  gap(b, [S.skin(s, -0.001)(1.166, 0.862), S.skin(s, -0.001)(1.112, 1.338)]);
  gap(b, [S.skin(s, -0.001)(S.PILLAR + 0.01, 0.814), S.skin(s, -0.001)(0.302, 1.327)]);
  // The smoked weathershield along the top of the front window.
  const top: Line = [
    [-0.545, 0.94],
    [-0.47, 1.015],
    [-0.372, 1.102],
    [-0.25, 1.168],
    [-0.12, 1.222],
    [0, 1.254],
    [0.1, 1.274],
    [0.225, 1.288],
  ];
  const low = shifted(top, -0.075);
  b.tag = Z.Glass;
  quilt(
    b,
    [
      lay(top, S.skin(s, 0.001)),
      lay(shifted(top, -0.012), S.skin(s, 0.014)),
      lay(shifted(top, -0.045), S.skin(s, 0.021)),
      lay(low, S.skin(s, 0.024)),
    ],
    s,
    C.black,
    M.Glass,
  );
}

// --- Windscreen and roof --------------------------------------------------------------------------

/** Across the painted post at a share of its height: beside the glass, its middle, and the door's edge. */
function pillar(t: number): V[] {
  const { low, top, foot, head } = S.SCREEN,
    y = mix(low + 0.004, S.roofEdge(-0.2) + 0.004, t),
    z = S.post(y),
    a = S.screen()(mix(foot, head, t) - 0.004, mix(low + 0.004, top, t)),
    c = v(S.sideAt(y, z), y, z);
  // Rolled round the corner between the two.
  const mid = a
    .clone()
    .lerp(c, 0.5)
    .add(v(0.014, 0.004, -0.014));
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
    rounded([
      [-foot + by, low + by * 0.6, 0.04],
      [foot - by, low + by * 0.6, 0.04],
      [head - by, top - by * 0.7, 0.05],
      [-head + by, top - by * 0.7, 0.05],
    ]);
  // A black border under the edge of the glass.
  b.tag = Z.Front;
  sheet(b, 1, dense(outline(0), 0.1), S.screen(0.001), C.black, M.Paint, [dense(outline(0.035), 0.1)], 0.12);
  sheet(
    b,
    -1,
    dense(outline(-0.01), 0.1),
    S.screen(-0.004),
    C.black,
    M.Paint,
    [dense(outline(0.035), 0.1)],
    0.12,
  );
  b.tag = Z.Glass;
  sheet(b, 1, dense(outline(0.03), 0.1), S.screen(-0.002), C.screen, M.Glass, [], 0.14);
  b.chain(lay(closed(dense(outline(0), 0.08)), S.screen(0.001)), 0.006, C.rubber, M.Rubber, Z.Front);
  for (const x of [-0.5, 0.1]) {
    const p = S.screen(0.012)(x, low + 0.012);
    b.block(p.x, p.y, p.z, 0.034, 0.03, 0.034, C.rubber, M.Rubber, Z.Front, 0.008);
    if (movingWipers) continue;
    const on = (dx: number, y: number, out: number) => S.screen(out)(x + dx, low + y);
    b.rod(on(0, 0.012, 0.022), on(0.33, 0.045, 0.02), 0.006, C.black, M.Metal, Z.Front);
    b.rod(on(0.06, 0.03, 0.01), on(0.56, 0.058, 0.01), 0.008, C.rubber, M.Rubber, Z.Front);
  }
  // Slim painted posts, rolled round from the glass to the doors, and their lining.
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
      C.trim,
      M.Fabric,
    );
  }
}

/** Where the top of the tail runs, at a distance out from the middle of the car. */
const TAIL_TOP: [number, number][] = steps(24).map((t) => {
  const p = S.corner(1)(t, 1.34);
  return [p.x, p.z];
});
function tailTop(x: number): number {
  if (x <= TAIL_TOP[0][0]) return S.tail()(x, 1.34).z;
  const i = TAIL_TOP.findIndex(([wide]) => wide >= x);
  if (i < 0) return TAIL_TOP[TAIL_TOP.length - 1][1];
  const [a, c] = [TAIL_TOP[i - 1], TAIL_TOP[i]];
  return mix(a[1], c[1], (x - a[0]) / (c[0] - a[0]));
}

/** The roof runs from the top of the glass to the back door, and round both rear corners. */
function roofPoint(f: number, t: number): V {
  let x = 0,
    z = 0;
  for (let i = 0; i < 12; i++) {
    const front = -0.335 + 0.085 * (x / 0.618) ** 2 + 0.004,
      back = tailTop(x) + 0.003;
    z = mix(front, back, t);
    x = f * S.sideAt(S.roofEdge(z), Math.min(z, 1.95));
  }
  return v(x, S.roofAt(f, z), z);
}

function roof(b: VehicleBuilder): void {
  const across = [
    0, 0.15, 0.3, 0.45, 0.58, 0.68, 0.71, 0.75, 0.79, 0.83, 0.87, 0.91, 0.945, 0.97, 0.985, 0.995, 1,
  ];
  const length = [
    0, 0.008, 0.022, 0.045, 0.08, 0.13, 0.2, 0.3, 0.42, 0.55, 0.68, 0.78, 0.86, 0.92, 0.96, 0.985, 1,
  ];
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
    press(b, [lip, lip.map((p) => v(p.x * 0.985, p.y - 0.022, p.z - 0.014))], v(0, 0.4, -1), C.paint);
    // The turned-down back edge, over the top of the tail.
    const rear = rows[rows.length - 1];
    press(b, [rear, rear.map((p) => v(p.x * 0.985, p.y - 0.045, p.z - 0.012))], v(0, 0, 1), C.paint);
    b.tag = Z.Trim;
    quilt(
      b,
      [0, 0.03, 0.1, 0.2, 0.32, 0.45, 0.7, 0.9, 0.97].map((t) =>
        [0, 0.4, 0.7, 0.85, 0.94, 1].map((f) => at(f, t, 0.034, 0.985)),
      ),
      s,
      C.liner,
      M.Fabric,
      true,
    );
  }
}

// --- Tail -----------------------------------------------------------------------------------------

const GLASS_LOW = 0.866;

function tail(b: VehicleBuilder): void {
  const GATE = 0.3,
    TOP = 1.34;
  const border = (from: number, to: number, by: number): Line => {
    const ys = steps(5).map((t) => mix(from, to, t));
    return [
      ...ys.map((y): [number, number] => [-S.gate(y) + by, y]),
      ...[...ys].reverse().map((y): [number, number] => [S.gate(y) - by, y]),
    ];
  };
  b.tag = Z.Rear;
  tiled(
    b,
    1,
    dense(border(GATE, GLASS_LOW, 0.004), 0.12),
    S.tail(),
    C.paint,
    ruled(-0.72, 0.72, 0.12),
    ruled(0.28, 0.88, 0.09),
  );
  const pane = rounded([
    [-0.645, GLASS_LOW + 0.04, 0.06],
    [0.645, GLASS_LOW + 0.04, 0.06],
    [0.545, TOP - 0.055, 0.05],
    [-0.545, TOP - 0.055, 0.05],
  ]);
  sheet(
    b,
    1,
    dense(border(GLASS_LOW, TOP, 0.004), 0.12),
    S.tail(0.002),
    C.black,
    M.Paint,
    [dense(pane, 0.1)],
    0.13,
  );
  // The same frame from the cabin.
  b.tag = Z.Trim;
  sheet(
    b,
    -1,
    dense(border(GLASS_LOW, TOP, -0.015), 0.12),
    S.tail(-0.012),
    C.trim,
    M.Fabric,
    [dense(pane, 0.1)],
    0.13,
  );
  b.tag = Z.Glass;
  sheet(b, 1, dense(pane, 0.1), S.tail(0.001), C.glass, M.Glass, [], 0.18);
  gap(b, lay(closed(dense(border(GATE, TOP, 0), 0.08)), S.tail(0.001)), Z.Rear, 0.0035);
  gap(
    b,
    steps(10).map((t) => S.tail(0.003)(mix(-0.68, 0.68, t), GLASS_LOW)),
    Z.Rear,
    0.003,
  );
  // Inside of the back door.
  b.tag = Z.Trim;
  press(
    b,
    [0.4, 0.6, GLASS_LOW + 0.02].map((y) => steps(6).map((t) => S.tail(-0.05)(mix(-0.69, 0.69, t), y))),
    v(0, 0, -1),
    C.trim,
    M.Fabric,
  );

  const rows = [0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.18, 1.25, 1.3, TOP];
  for (const s of sides) {
    b.tag = Z.Rear;
    quilt(
      b,
      rows.map((y) => steps(16).map((t) => S.corner(s)(t, y))),
      s,
      C.paint,
    );
    // Its foot beside the door, down behind the bumper.
    quilt(
      b,
      [0.27, 0.34, 0.4].map((y) => [0, 0.1, 0.2, 0.3].map((t) => S.corner(s, -0.001)(t, y))),
      s,
      C.paint,
    );
    quilt(
      b,
      rows.map((y) => steps(5).map((t) => S.corner(s, -0.035)(t, y))),
      -s,
      C.trim,
      M.Fabric,
    );
    lamps(b, s);
  }
  // Door handle on the left, and the lock over the spare's edge.
  handle(b, 1, (u, dy, out) => S.tail(out)(0.545 + u, 0.735 + dy), Z.Rear);
  const lock = S.tail(0)(0.345, 0.755);
  b.rod(lock, lock.clone().add(v(0, 0, 0.006)), 0.014, C.rubber, M.Rubber, Z.Rear);
  spoiler(b);
}

function lamps(b: VehicleBuilder, s: number): void {
  // On the corner the outline runs the other way round, so its panels face `-s`.
  const on = (out: number) => S.corner(s, out);
  const shape = (corners: [number, number, number?][]) => dense(rounded(corners), 0.05);
  const outer = shape([
    [0.03, 0.655, 0.012],
    [0.77, 0.672, 0.05],
    [0.8, 0.76, 0.06],
    [0.66, 0.88, 0.1],
    [0.36, 0.985, 0.1],
    [0.07, 1.045, 0.02],
    [0.03, 1.035, 0.01],
  ]);
  b.tag = Z.Rear;
  sheet(b, -s, outer, on(0.007), C.darkRed, M.Paint, [], 0.05);
  b.chain(lay(closed(outer), on(0.003)), 0.0055, C.darkRed, M.Paint, Z.Rear);
  sheet(
    b,
    -s,
    shape([
      [0.08, 0.862, 0.03],
      [0.56, 0.866, 0.06],
      [0.5, 0.92, 0.05],
      [0.3, 0.985, 0.06],
      [0.09, 1.018, 0.02],
    ]),
    on(0.0095),
    C.red,
    M.Red,
    [],
    0.05,
  );
  for (const [y, wide] of [
    [0.807, 0.66],
    [0.715, 0.7],
  ]) {
    const lens = steps(24)
      .slice(1)
      .map((t): [number, number] => {
        const a = t * 2 * Math.PI,
          e = (n: number) => Math.sign(n) * Math.abs(n) ** 0.72;
        return [0.07 + wide / 2 + (wide / 2) * e(Math.cos(a)), y + 0.034 * e(Math.sin(a))];
      });
    // The upper lens is the indicator, the lower one the reversing lamp.
    sheet(b, -s, lens, on(0.011), C.lens, y > 0.75 ? M.Amber : M.Lamp, [], 0.05);
    b.chain(lay(closed(lens), on(0.009)), 0.003, C.lampBody, M.Metal, Z.Rear);
    // Moulded lines across it.
    for (const dy of [-0.014, 0, 0.014])
      b.chain(
        steps(6).map((t) => on(0.0112)(0.07 + wide * mix(0.09, 0.91, t), y + dy)),
        0.0012,
        C.steel,
        M.Metal,
        Z.Rear,
      );
  }
}

/** The lip over the back window: its clear coat has gone and left it brown. */
function spoiler(b: VehicleBuilder): void {
  const xs = [0, 0.15, 0.3, 0.42, 0.5, 0.54, 0.562, 0.574, 0.58];
  // Its section: height and distance back, from the roof over the top to the underside.
  const top = [
    [1.374, -0.06],
    [1.39, 0],
    [1.392, 0.05],
    [1.384, 0.086],
    [1.372, 0.098],
  ];
  const low = [
    [1.372, 0.098],
    [1.328, 0.09],
    [1.32, 0.04],
    [1.32, -0.03],
  ];
  for (const s of sides) {
    const row = ([height, behind]: number[], n: number) =>
      xs.map((x) => {
        const f = x / 0.58,
          turn = 0.06 * f ** 6,
          // The ends round off and close.
          shut = Math.sqrt(1 - ease(x, 0.54, 0.58) ** 2),
          y = mix(1.335, height - 0.016 * f ** 4, shut),
          z = 2.075 + mix(0.02, behind, shut) - turn,
          at = Math.min(z, tailTop(x)),
          roof = S.roofAt(x / S.sideAt(S.roofEdge(at), Math.min(at, 1.95)), at);
        // The front edge dips into the roof, and the top never drops below it.
        if (n === 0) return v(s * x, roof - 0.003, z - 0.008);
        return v(s * x, height > 1.37 && shut > 0.5 ? Math.max(y, roof + 0.004) : y, z);
      });
    b.tag = Z.Rear;
    quilt(
      b,
      [top[0], ...top].map((p, n) => row(p, n)),
      -s,
      C.copper,
      M.Paint,
      true,
    );
    quilt(
      b,
      low.map((p) => row(p, 1)),
      -s,
      C.bare,
      M.Paint,
      true,
    );
  }
  b.block(0, 1.355, 2.174, 0.27, 0.026, 0.01, C.red, M.Red, Z.Rear, 0.004);
}

/** The white Prado with its bar, rack, snorkel, spare, cabin and chassis. */
export function buildPradoBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  bonnet(b);
  nose(b);
  windscreen(b);
  for (const s of sides) side(b, s);
  roof(b);
  tail(b);
  addPradoInterior(b);
  addPradoGear(b, tuning, wheel);
  return cleanGeometry(b.build());
}
