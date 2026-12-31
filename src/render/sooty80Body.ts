import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry } from './bodyRefinement';
import { extrudeX, sideShape, type Vtx } from './bodyShapes';
import { along, rect } from './dentsideCab';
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
  shifted,
  tiled,
  well,
  type Line,
  type Surface,
} from './measuredPanels';
import { addSooty80Gear } from './sooty80Gear';
import { addSooty80Interior } from './sooty80Interior';
import { sooty80Colors as C, printOn } from './sooty80Paint';
import * as S from './sooty80Shape';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { movingWipers } from './wipers';

// Sooty MkII's body: a silver-blue 80 Series. x across, y up, z backwards, so the nose is at -z. The
// outlines measured from the photographs are in sooty80Shape.ts.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const circle = (x: number, y: number, r: number, n = 28): Line =>
  steps(n)
    .slice(1)
    .map((t) => [x + r * Math.cos(t * 2 * Math.PI), y + r * Math.sin(t * 2 * Math.PI)]);

/** An outline grown outwards all round, whichever way it runs. */
function grown(line: Line, by: number): Line {
  const area = line.reduce((sum, [x, y], i) => {
    const [nx, ny] = line[(i + 1) % line.length];
    return sum + x * ny - nx * y;
  }, 0);
  return shifted(line, -Math.sign(area) * by, true);
}

/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.0026) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);

// --- Bonnet and cowl ------------------------------------------------------------------------------

const SHARES = [
  0, 0.14, 0.28, 0.4, 0.5, 0.57, 0.61, 0.64, 0.67, 0.71, 0.76, 0.82, 0.88, 0.93, 0.965, 0.985, 1,
];
const BACK = S.bonnetBack(0.768);

/** A point on the bonnet: a share of the way out to its edge, and of the way back from its lip. */
function hood(f: number, t: number): V {
  const wide = 0.742,
    start = S.nose(1)(S.around(wide), S.LIP).z,
    side = mix(start, BACK, t),
    x = f * S.joinX(side),
    first = S.nose(1)(S.around(Math.min(f * wide, wide)), S.LIP).z,
    z = mix(first, S.bonnetBack(x), t);
  return v(x, S.bonnet(f, z, first, side), z);
}

function bonnet(b: VehicleBuilder): void {
  const rows = [
    0, 0.004, 0.01, 0.019, 0.032, 0.05, 0.075, 0.11, 0.16, 0.22, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1,
  ];
  for (const s of sides) {
    const at = (f: number, t: number, up = 0) => {
      const p = hood(f, t);
      return v(s * p.x, p.y + up, p.z);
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
    // The gap along the guard, across the back, and round the front over the grille and lamps.
    gap(
      b,
      rows.map((t) => at(1, t, 0.0005)),
      Z.Front,
      0.0032,
    );
    gap(
      b,
      SHARES.map((f) => at(f, 1, -0.001)),
      Z.Front,
      0.0032,
    );
    gap(
      b,
      SHARES.map((f) => at(f, 0).add(v(0, -0.002, -0.001))),
      Z.Front,
      0.0035,
    );
    // The scuttle: painted, dipping between the bonnet and the glass, with louvres under the wipers.
    const xs = [0, 0.12, 0.24, 0.36, 0.48, 0.58, 0.66, 0.72, 0.757];
    const front = xs.map((x) => at(x / 0.7685, 1, -0.004));
    const back = xs.map((x) => {
      const p = S.screen(0.001)(x, S.SCREEN.low + 0.002);
      return v(s * p.x, p.y, p.z);
    });
    const across = (t: number) =>
      front.map((p, i) =>
        p
          .clone()
          .lerp(back[i], t)
          .add(v(0, -0.016 * Math.sin(t * Math.PI) * (1 - (xs[i] / 0.757) ** 4), 0)),
      );
    quilt(b, [0, 0.12, 0.35, 0.6, 0.85, 1].map(across), -s, C.paint, M.Paint, true);
    for (const [from, to] of [
      [0.06, 0.32],
      [0.36, 0.6],
    ])
      for (let i = 0; i < 3; i++) {
        const row = across(0.34 + i * 0.12);
        const on = (x: number) => {
          const k = xs.findIndex((e) => e >= x),
            a = row[k - 1],
            c = row[k];
          return a
            .clone()
            .lerp(c, (x - xs[k - 1]) / (xs[k] - xs[k - 1]))
            .add(v(0, 0.0015, 0));
        };
        b.chain([on(from), on((from + to) / 2), on(to)], 0.004, C.rubber, M.Rubber, Z.Front);
      }
    // Its end, between the back corner of the bonnet and the foot of the pillar.
    const zs = [BACK, -0.7, -0.68, S.FOOT];
    quilt(
      b,
      [zs.map((z) => S.skin(s)(z, S.joinY(z))), zs.map((z) => at(0.985, 1, -0.003).setZ(z).setY(S.joinY(z)))],
      -s,
      C.paint,
    );
    // Rubber stops, and the washer jets.
    const jet = at(0.42, 0.93);
    b.block(jet.x, jet.y + 0.004, jet.z, 0.022, 0.008, 0.016, C.rubber, M.Rubber, Z.Front, 0.004);
  }
}

// --- Nose -----------------------------------------------------------------------------------------

/** Headlamp lens centres: two square lamps each side, and the corner lamp beside them. */
const LENSES = [0.497, 0.654];
export const SOOTY80_HEADLAMPS = sides.flatMap((s) =>
  LENSES.map((x) => {
    const p = S.nose(s, 0.012)(S.around(x), 0.48);
    return { x: p.x, y: p.y, z: p.z };
  }),
);

/** The black honeycomb: a flat sheet of six-sided holes with depth, in a frame. */
function honeycomb(b: VehicleBuilder): void {
  const face = (x: number, y: number, out = 0) => S.nose(x < 0 ? -1 : 1, 0.008 + out)(Math.abs(x), y);
  const [wide, low, high] = [0.378, 0.302, 0.538],
    size = 0.0232;
  b.tag = Z.Front;
  const frame = dense(rect(-0.4, 0.285, 0.4, 0.556, 0.02), 0.09),
    hole = dense(rect(-wide, low, wide, high, 0.016), 0.09);
  sheet(b, 1, frame, (x, y) => face(x, y, 0.004), C.black, M.Paint, [hole], 0.12);
  well(
    b,
    lay(closed(hole), (x, y) => face(x, y, 0.004)),
    lay(closed(hole), (x, y) => face(x, y, -0.05)),
    C.black,
    M.Rubber,
  );
  sheet(b, 1, hole, (x, y) => face(x, y, -0.05), C.rubber, M.Rubber, [], 0.3);
  // Flat-topped cells, in columns.
  const dx = size * 1.5,
    dy = size * Math.sqrt(3);
  const clampX = (x: number) => THREE.MathUtils.clamp(x, -wide, wide),
    clampY = (y: number) => THREE.MathUtils.clamp(y, low, high);
  const columns = Math.ceil(wide / dx);
  for (let i = -columns; i <= columns; i++)
    for (let j = 0; j < 9; j++) {
      const x = i * dx,
        y = low + (j + (i % 2 ? 0.5 : 0)) * dy;
      if (y > high + dy / 2 || y < low - dy / 2) continue;
      const ring = (r: number, out: number) =>
        steps(6).map((t) => {
          const a = t * 2 * Math.PI;
          return face(clampX(x + r * Math.cos(a)), clampY(y + r * Math.sin(a)), out);
        });
      const [outer, inner, deep] = [ring(size, 0), ring(size * 0.8, 0), ring(size * 0.8, -0.022)];
      b.slot = M.Paint;
      for (let k = 0; k < 6; k++) {
        b.quad(outer[k + 1], outer[k], inner[k], inner[k + 1], C.black);
        b.quad(inner[k + 1], inner[k], deep[k], deep[k + 1], C.black);
      }
    }
  // Raised block letters across the middle.
  const letters: Record<string, [number, number, number, number][]> = {
    S: [
      [0, 0, 1, 0.2],
      [0.76, 0.2, 1, 0.4],
      [0, 0.4, 1, 0.6],
      [0, 0.6, 0.24, 0.8],
      [0, 0.8, 1, 1],
    ],
    O: [
      [0, 0, 1, 0.2],
      [0, 0.8, 1, 1],
      [0, 0.2, 0.26, 0.8],
      [0.74, 0.2, 1, 0.8],
    ],
    T: [
      [0, 0.8, 1, 1],
      [0.37, 0, 0.63, 0.8],
    ],
    Y: [
      [0.37, 0, 0.63, 0.45],
      [0, 0.45, 1, 0.65],
      [0, 0.65, 0.26, 1],
      [0.74, 0.65, 1, 1],
    ],
  };
  [...'SOOTY'].forEach((ch, i) => {
    for (const [x0, y0, x1, y1] of letters[ch]) {
      // Seen from the front, the reader's right is the truck's left.
      const cx = 0.16 - i * 0.069 - ((x0 + x1) / 2) * 0.056,
        cy = 0.438 + ((y0 + y1) / 2 - 0.5) * 0.07,
        p = face(cx, cy, 0.004);
      b.block(p.x, p.y, p.z, (x1 - x0) * 0.056, (y1 - y0) * 0.07, 0.014, C.surround, M.Paint, Z.Front);
    }
  });
}

function nose(b: VehicleBuilder): void {
  honeycomb(b);
  const { inner, split, low, top } = S.LAMPS;
  for (const s of sides) {
    const on = (out: number) => S.nose(s, out);
    const u = S.around;
    b.tag = Z.Front;
    // One dark surround round both square lamps.
    const housing = dense(rect(u(inner - 0.002), low, u(split - 0.005), top, 0.008), 0.06);
    const openings = LENSES.map((x) => rect(u(x) - 0.07, 0.42, u(x) + 0.07, 0.538, 0.014));
    sheet(b, s, housing, on(0.004), C.surround, M.Metal, openings, 0.06);
    for (const hole of openings) {
      const rim = closed(hole);
      b.chain(lay(rim, on(0.005)), 0.0032, C.surround, M.Metal, Z.Front);
      well(b, lay(rim, on(0.004)), lay(rim, on(-0.02)), C.surround, M.Metal);
      // A square glass, slightly domed, in a bright frame, with upright flutes.
      b.tag = Z.Front;
      const pane = closed(shifted(hole, 0.003, true)).slice(0, -1);
      sheet(b, s, pane, on(-0.014), C.chrome, M.Metal, [], 0.06);
      const [mx, my] = [(hole[0][0] + hole[Math.floor(hole.length / 2)][0]) / 2, 0.479];
      const dome =
        (out: number): Surface =>
        (x, y) =>
          on(
            out + 0.005 * (1 - Math.min(1, Math.max(Math.abs(x - mx) / 0.06, Math.abs(y - my) / 0.05) ** 2)),
          )(x, y);
      const glass = rect(mx - 0.06, my - 0.049, mx + 0.06, my + 0.049, 0.012);
      sheet(b, s, dense(glass, 0.03), dome(-0.0085), C.lens, M.Headlamp, [], 0.025);
      const rimmed = closed(dense(glass, 0.03));
      quilt(b, [lay(rimmed, dome(-0.0085)), lay(rimmed, on(-0.0142))], -s, C.steel, M.Metal);
      sheet(b, s, circle(mx, my, 0.021, 16), dome(-0.0078), C.lamp, M.Headlamp, [], 0.05);
      for (let i = -5; i <= 5; i++)
        b.chain(
          [my - 0.043, my + 0.043].map((y) => dome(-0.0083)(mx + i * 0.0104, y)),
          0.0009,
          C.bowl,
          M.Headlamp,
          Z.Front,
        );
    }
    // The clear corner lamp wraps round to the guard.
    const lamp = dense(rounded(S.CORNER_LAMP), 0.03);
    sheet(b, s, lamp, on(0.004), C.bowl, M.Metal, [], 0.04);
    const lens = shifted(lamp, 0.012, true);
    sheet(b, s, lens, on(0.007), C.lens, M.Headlamp, [], 0.04);
    b.chain(lay(closed(lamp), on(0.004)), 0.0055, C.black, M.Rubber, Z.Front);
    for (let i = 1; i < 11; i++) {
      const x = mix(u(split) + 0.012, S.aroundTo(-1.9), i / 11);
      b.chain(
        [0.418, 0.542].map((y) => on(0.0074)(x, i > 8 ? mix(0.48, y, 0.75) : y)),
        0.0011,
        C.chrome,
        M.Metal,
        Z.Front,
      );
    }
    // A black strip above and below, joining the lamps to the grille.
    const us = [u(inner - 0.03), u(0.5), u(0.6), u(0.7), u(split)];
    b.chain(
      us.map((x) => on(0.002)(x, top + 0.003)),
      0.004,
      C.black,
      M.Rubber,
      Z.Front,
    );
    b.chain(
      [...us, S.aroundTo(-1.99), S.aroundTo(-1.96)].map((x) => on(0.002)(x, low - 0.004)),
      0.0055,
      C.black,
      M.Rubber,
      Z.Front,
    );
    // The painted panel under the lamps, with its indicator, down behind the bar.
    b.tag = Z.Front;
    const under = [0.39, 0.5, 0.62, 0.7, 0.735, 0.758, 0.772, 0.8].map(u);
    quilt(
      b,
      [low - 0.002, 0.37, 0.32, 0.27, 0.2].map((y, i) =>
        under.map((x, k) => on([-0.004, 0, 0.001, -0.004, -0.04][i] - (k > 5 ? 0.012 : 0))(x, y)),
      ),
      s,
      C.paint,
    );
    const turn = rect(u(0.452), 0.298, u(0.742), 0.352, 0.01);
    sheet(b, s, dense(turn, 0.07), on(0.009), C.amber, M.Amber, [], 0.08);
    b.chain(lay(closed(dense(turn, 0.07)), on(0.004)), 0.005, C.rubber, M.Rubber, Z.Front);
  }
  b.block(0, 0.27, -2.12, 0.8, 0.04, 0.03, C.black, M.Rubber, Z.Front, 0.006);
  // The closed-in engine bay.
  b.block(0, 0.44, -1.82, 1.36, 0.3, 0.1, C.well, M.Rubber, Z.Trim);
  b.block(0, 0.42, -1.4, 0.7, 0.46, 0.84, C.well, M.Rubber, Z.Trim);
}

// --- Sides ----------------------------------------------------------------------------------------

/** A broad black flare over a wheel: from its outer edge on the body to the lip round the tyre. */
function flare(b: VehicleBuilder, s: number, line: Line, arch: Line, zone: number): void {
  const n = 34,
    from = even(line, n),
    to = even(arch, n);
  const reach = (z: number) => S.FLARE - 0.05 * ease(-z, 1.6, 1.9) - 0.02 * ease(z, 1.65, 1.95);
  const at = (k: number, i: number) => {
    const z = mix(from[i][0], to[i][0], k),
      y = mix(from[i][1], to[i][1], k),
      root = S.sideAt(from[i][1], from[i][0]) + 0.012;
    return v(s * mix(root, reach(z), Math.sin((Math.min(1, k * 1.12) * Math.PI) / 2) ** 0.8), y, z);
  };
  const columns = steps(n).map((_, i) => i);
  b.tag = zone;
  quilt(
    b,
    [
      columns.map((i) => S.skin(s, -0.003)(...from[i])),
      ...[0, 0.015, 0.05, 0.12, 0.22, 0.35, 0.5, 0.68, 0.86, 0.96].map((k) => columns.map((i) => at(k, i))),
      columns.map((i) => at(1, i).add(v(-s * 0.006, 0, 0))),
    ],
    s,
    C.flare,
    M.Rubber,
  );
  // The lip turns under and runs in over the tyre.
  const rim = columns.map((i) => at(1, i).add(v(-s * 0.006, 0, 0)));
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
  // Bolts along it.
  for (let i = 3; i < n - 1; i += 4) {
    const p = at(0.3, i),
      q = at(0.36, i);
    b.rod(p, p.clone().add(v(s * 0.006, (p.y - q.y) * 0.12, 0)), 0.0055, C.rubber, M.Metal, zone);
  }
}

/** A chrome pull handle in a flat plate. `at` is along, up and out from its middle. */
function handle(
  b: VehicleBuilder,
  s: number,
  at: (u: number, dy: number, out: number) => V,
  zone: number,
  lock = 1,
): void {
  b.tag = zone;
  const plate = dense(rect(-0.087, -0.035, 0.087, 0.035, 0.012), 0.04),
    dish = dense(rect(-0.06, -0.026, 0.044, 0.004, 0.006), 0.04).map(([x, y]): [number, number] => [
      x * lock,
      y,
    ]);
  const hole = lock > 0 ? dish : [...dish].reverse();
  sheet(b, s, plate, (x, y) => at(x, y, 0.009), C.chrome, M.Metal, [hole], 0.05);
  const rim = closed(plate);
  quilt(
    b,
    [rim.map(([x, y]) => at(x, y, 0.009)), rim.map(([x, y]) => at(x * 1.02, y * 1.05, 0))],
    -s,
    C.chrome,
    M.Metal,
  );
  const edge = closed(hole);
  well(
    b,
    edge.map(([x, y]) => at(x, y, 0.009)),
    edge.map(([x, y]) => at(x, y, -0.012)),
    C.steel,
    M.Metal,
  );
  sheet(b, s, hole, (x, y) => at(x, y, -0.012), C.rubber, M.Rubber, [], 0.08);
  // The pull stands over the top of the dish.
  const run = [-1, -0.96, -0.8, 0, 0.8, 0.96, 1];
  quilt(
    b,
    run.map((t) => {
      const r = Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 12));
      return steps(10).map((k) => {
        const a = k * 2 * Math.PI;
        return at(
          lock * -0.008 + 0.054 * t,
          0.009 + 0.014 * r * Math.sin(a),
          0.011 + 0.006 * r * Math.cos(a),
        );
      });
    }),
    s,
    C.chrome,
    M.Metal,
  );
  const key = at(0.066 * lock, -0.012, 0.009);
  b.rod(key, at(0.066 * lock, -0.012, 0.0125), 0.0085, C.steel, M.Metal, zone);
}

/** The point on a rising line at a height. */
const atHeight = (line: Line, y: number): number => {
  const i = Math.max(
    1,
    line.findIndex((p) => p[1] >= y),
  );
  return mix(line[i - 1][0], line[i][0], (y - line[i - 1][1]) / (line[i][1] - line[i - 1][1]));
};

const bends = [
  0.36,
  0.48,
  0.55,
  0.59,
  0.61,
  0.63,
  0.645,
  0.66,
  0.675,
  0.69,
  0.705,
  0.72,
  0.735,
  S.BELT,
  0.765,
];

function side(b: VehicleBuilder, s: number): void {
  const at = S.skin(s);
  // Panels run on a little way under the flares, so their edges are out of sight.
  const under = (line: Line, arch: Line): Line => {
    const to = even(arch, 34);
    return even(line, 34).map(([z, y], i) => [mix(z, to[i][0], 0.08), mix(y, to[i][1], 0.08)]);
  };
  // The front guard, from the edge of the corner lamp back to the door.
  const { low, top } = S.LAMPS;
  const lamp = rounded(S.CORNER_LAMP)
    .filter(([u]) => u > S.around(S.LAMPS.split) + 0.001)
    .map(([u, y]): [number, number] => [S.nose(1)(u, 0.48).z + 0.003, y]);
  // Its cuts follow the pressed shoulder as it sweeps down behind the lamp, so the light runs along it.
  const LINE = 0.64,
    TOP = 0.75;
  const height = (z: number, w: number) => {
    const c = S.crease(z);
    return w < LINE ? (w * c) / LINE : c + ((w - LINE) * (S.joinY(z) - c)) / (TOP - LINE);
  };
  const share = (z: number, y: number) => {
    const c = S.crease(z);
    return y < c ? (y * LINE) / c : LINE + ((y - c) * (TOP - LINE)) / (S.joinY(z) - c);
  };
  const guard: Line = [
    [-2.055, top + 0.004],
    ...[...lamp].reverse(),
    [-2.026, low],
    [-2.026, 0.262],
    ...under(S.FRONT_FLARE, S.FRONT_ARCH),
    ...S.DOOR,
    ...along(S.FOOT, -2.05, S.joinY, 0.02),
  ];
  b.tag = Z.Front;
  tiled(
    b,
    s,
    dense(guard, 0.045).map(([z, y]): [number, number] => [z, share(z, y)]),
    (z, w) => at(z, height(z, w)),
    C.paint,
    [...ruled(-2.06, -1.85, 0.016), ...ruled(-1.835, -0.62, 0.045)],
    [...ruled(0.02, 0.42, 0.08), ...ruled(0.45, 0.75, 0.0145)],
  );
  // Both doors, the quarter and the pillars in one, with the windows cut out.
  const back = (y: number) => S.tailAt(y) - 0.268;
  const levels = [0.3, 0.45, 0.6, 0.68, 0.75, 0.88, 1.0, 1.1, 1.2, 1.25];
  const panes = S.PANES.map((p) => rounded(p)),
    holes = panes.map((p) => grown(p, 0.004));
  const outline: Line = [
    ...[...S.DOOR].reverse(),
    [0.3, S.SILL],
    ...under(S.REAR_FLARE, S.REAR_ARCH).filter(([z, y]) => z < 1.5 || y > 0.225),
    [back(0.21), 0.21],
    ...levels.map((y): [number, number] => [back(y), y]),
    ...along(1.93, 0.04, S.roofEdge, 0.05),
    ...[...S.DRIP].reverse().filter(([z, y]) => z < 0 && y > 0.755),
  ];
  const cuts = ruled(-0.72, 2.16, 0.18);
  b.tag = Z.Sides;
  tiled(
    b,
    s,
    outline,
    at,
    C.paint,
    cuts,
    [...ruled(0.02, 0.34, 0.03), ...bends, 0.8, 0.9, 1, 1.1, 1.2],
    holes,
  );
  // The trim behind it, so the cabin is closed in below, between and above the windows.
  b.tag = Z.Trim;
  tiled(
    b,
    -s,
    outline,
    behind(S.skin(s, -0.003), s, 0.034),
    C.trim,
    ruled(-0.72, 2.16, 0.4),
    [0.1, 0.2, 0.4, 0.62, 0.68, S.BELT],
    holes,
    M.Fabric,
  );
  // The sill under the doors, turned in to the chassis.
  b.tag = Z.Sides;
  const run = ruled(-0.79, 0.83, 0.2);
  quilt(
    b,
    [
      run.map((z) => at(z, S.SILL + 0.012)),
      run.map((z) => S.skin(s, -0.006)(z, S.SILL)),
      run.map((z) => v(s * (S.plan(z) - 0.087), 0.004, z)),
      run.map((z) => v(s * (S.plan(z) - 0.12), -0.028, z)),
      run.map((z) => v(s * (S.plan(z) - 0.2), -0.034, z)),
    ],
    s,
    C.paint,
  );
  flare(b, s, S.FRONT_FLARE, S.FRONT_ARCH, Z.Front);
  flare(b, s, S.REAR_FLARE, S.REAR_ARCH, Z.Sides);

  // Dark housings over the tyres.
  for (const [cut, axle] of [
    [S.FRONT_ARCH, -S.AXLE],
    [S.REAR_ARCH, S.AXLE],
  ] as const) {
    const front = axle < 0;
    const z0 = cut[0][0] - (front ? 0.05 : 0.03),
      z1 = cut[cut.length - 1][0] + 0.03,
      [inside, outside, high] = front ? [0.36, 0.8, 0.56] : [0.475, 0.87, 0.5];
    extrudeX(
      b,
      sideShape([
        ...((front
          ? [
              [z0, 0.34],
              [-1.76, high],
            ]
          : [[z0, high]]) as Vtx[]),
        [z1, high],
        [z1, cut[cut.length - 1][1]],
        ...[...cut].reverse().map(([z, y]): Vtx => [z, y + 0.006]),
        [z0, cut[0][1]],
      ]),
      s > 0 ? inside : -outside,
      s > 0 ? outside : -inside,
      C.well,
      M.Rubber,
      Z.Trim,
      0.006,
      [[axle, -0.1]],
    );
  }

  // Shut lines round the doors, just inside the drip strip.
  const shut = (points: Line, zone: number = Z.Sides, r = 0.0026) =>
    gap(b, lay(dense(points, 0.08), S.skin(s, 0.0004)), zone, r);
  shut([...S.DOOR, ...shifted(S.DRIP, -0.013).filter(([z, y]) => y > 0.76 && z < 1.17)]);
  shut([...S.MIDDLE, [0.386, 0.76], [0.4, 0.93], [0.427, 1.262]]);
  shut([
    [0.319, 0.757],
    [0.345, 0.93],
    [0.396, 1.262],
  ]);
  shut([...S.REAR, [1.209, 0.8], [1.201, 0.97], [1.186, 1.117], [1.171, 1.262]]);
  shut([
    [-0.64, S.SILL],
    [0.32, S.SILL],
    [0.805, S.SILL],
  ]);
  if (s < 0)
    shut(
      closed(
        rounded([
          [1.752, 0.494, 0.03],
          [1.826, 0.448, 0.04],
          [1.95, 0.45, 0.035],
          [1.955, 0.603, 0.04],
          [1.754, 0.606, 0.035],
        ]),
      ),
      Z.Rear,
    );

  handle(b, s, (u, dy, out) => S.skin(s, out)(0.177 + u, 0.576 + dy), Z.Sides);
  handle(b, s, (u, dy, out) => S.skin(s, out)(1.105 + u, 0.576 + dy), Z.Sides);
  moulding(b, s);
  // The clear badge behind the front wheel.
  const marker = rect(-0.916, 0.517, -0.844, 0.559, 0.008);
  b.tag = Z.Front;
  sheet(b, s, marker, S.skin(s, 0.011), C.lens, M.Metal, [], 0.1);
  const rim = closed(marker);
  quilt(
    b,
    [lay(rim, S.skin(s, 0.011)), lay(closed(shifted(marker, -0.004, true)), S.skin(s, 0))],
    -s,
    C.chrome,
    M.Metal,
  );

  windows(b, s, panes);
}

/** The black-edged moulding along the doors, with FOUR WHEEL DRIVE at its front end. */
function moulding(b: VehicleBuilder, s: number): void {
  const flareFront = (y: number) => atHeight([...S.FRONT_FLARE].reverse().slice(0, 28), y) + 0.004;
  const rearLine = S.REAR_FLARE.slice(0, 16);
  const ends: [(y: number) => number, (y: number) => number, number][] = [
    [flareFront, (y) => atHeight(S.DOOR, y) - 0.005, Z.Front],
    [(y) => atHeight(S.DOOR, y) + 0.005, () => 0.318, Z.Sides],
    [() => 0.329, (y) => atHeight(rearLine, y) - 0.004, Z.Sides],
    [(y) => 1.878 + (0.366 - y) * 0.45, (y) => 2.268 - (0.355 - y) * 0.4, Z.Rear],
  ];
  // Its section: height, and how far it stands out.
  const rows: [number, number, boolean][] = [
    [0.367, 0.001, false],
    [0.364, 0.009, false],
    [0.3555, 0.012, false],
    [0.3525, 0.0115, true],
    [0.3485, 0.0125, true],
    [0.303, 0.0125, true],
    [0.299, 0.0115, true],
    [0.296, 0.012, false],
    [0.2865, 0.009, false],
    [0.2835, 0.001, false],
  ];
  for (const [from, to, zone] of ends) {
    const strip = (part: [number, number, boolean][], color: THREE.Color, slot: typeof b.slot) => {
      b.tag = zone;
      quilt(
        b,
        part.map(([y, out]) => steps(8).map((t) => S.skin(s, out)(mix(from(y), to(y), t), y))),
        s,
        color,
        slot,
      );
    };
    strip(rows.slice(0, 4), C.black, M.Rubber);
    strip(rows.slice(3, 7), C.strip, M.Paint);
    strip(rows.slice(6), C.black, M.Rubber);
    // Closed ends.
    for (const [end, way] of [
      [from, -1],
      [to, 1],
    ] as const)
      press(
        b,
        [rows.map(([y, out]) => S.skin(s, out)(end(y), y)), rows.map(([y]) => S.skin(s, 0)(end(y), y))],
        v(0, 0, way),
        C.black,
        M.Rubber,
      );
  }
  printOn(
    b,
    'drive',
    Z.Sides,
    (u, t) => S.skin(s, 0.0138)(s > 0 ? mix(-0.29, -0.685, u) : mix(-0.685, -0.29, u), 0.3035 + t * 0.045),
    6,
  );
}

/** Black rubber round tinted glass, the mirror's sail, and the louvred panel behind the quarter window. */
function windows(b: VehicleBuilder, s: number, panes: Line[]): void {
  const quarter = panes[3];
  const front = grown(panes[0], 0.017),
    rear = dense(
      rounded([
        [0.401, 0.7495, 0.012],
        [0.45, 1.244, 0.02],
        [1.144, 1.232, 0.02],
        [1.179, 0.7495, 0.012],
      ]),
      0.09,
    ),
    louvre = rounded(S.LOUVRE);
  const frame = (edge: Line, holes: Line[], out: number, depth: number) => {
    b.tag = Z.Sides;
    const face = S.skin(s, out);
    sheet(b, s, edge, face, C.black, M.Rubber, holes, 0.12);
    const rim = closed(edge);
    b.chain(lay(rim, S.skin(s, out * 0.4)), out * 0.9 + 0.001, C.black, M.Rubber, Z.Sides);
    for (const pane of holes) {
      const ring = closed(dense(pane, 0.08));
      b.tag = Z.Sides;
      well(b, lay(ring, face), lay(ring, behind(S.skin(s, 0), s, depth)), C.rubber, M.Rubber);
    }
  };
  frame(dense(front, 0.09), [panes[0]], 0.003, 0.036);
  frame(rear, [panes[1], panes[2]], 0.003, 0.036);
  // The lift-up quarter window sits proud, its frame running back round the louvres.
  frame(dense(grown(quarter, 0.022), 0.09), [quarter], 0.006, 0.036);
  b.tag = Z.Sides;
  sheet(b, s, dense(louvre, 0.06), S.skin(s, 0.0035), C.black, M.Rubber, [], 0.08);
  b.chain(lay(closed(dense(louvre, 0.06)), S.skin(s, 0.0015)), 0.0035, C.black, M.Rubber, Z.Sides);
  for (let i = 0; i < 14; i++) {
    const t = i / 13,
      z = mix(2.115, 2.13, t),
      y = mix(1.03, 0.81, t);
    b.chain(
      [S.skin(s, 0.0045)(z - 0.006, y), S.skin(s, 0.0045)(z + mix(0.022, 0.04, t), y)],
      0.0042,
      C.rubber,
      M.Rubber,
      Z.Sides,
    );
  }
  // Two hinges over the quarter window, and its catches.
  for (const z of [1.42, 1.86]) {
    const p = S.skin(s, 0.01)(z, 1.21);
    b.block(p.x, p.y, p.z, 0.012, 0.03, 0.06, C.powder, M.Metal, Z.Sides, 0.004);
  }
  const catchAt = S.skin(s, 0.012)(1.67, 0.792);
  b.block(catchAt.x, catchAt.y, catchAt.z, 0.014, 0.022, 0.05, C.powder, M.Metal, Z.Sides, 0.004);

  b.tag = Z.Glass;
  for (const pane of panes) sheet(b, s, dense(pane, 0.1), S.skin(s, -0.008), C.glass, M.Glass, [], 0.24);
  lining(b, s, dense(front, 0.1), S.skin(s, 0), 0.036, C.trim, M.Fabric, [panes[0]], 0.3);
  // The mirror's sail in the front corner of the window.
  b.tag = Z.Sides;
  sheet(
    b,
    s,
    rounded([
      [-0.606, 0.752, 0.006],
      [-0.49, 0.752, 0.004],
      [-0.418, 0.93, 0.006],
      [-0.452, 0.925, 0.006],
    ]),
    S.skin(s, 0.0045),
    C.black,
    M.Rubber,
    [],
    0.08,
  );
  // The bright belt line under the windows, and the gutter over them.
  const belt = along(-0.62, 2.0, () => S.BELT - 0.001, 0.12);
  b.chain(lay(belt, S.skin(s, 0.002)), 0.0042, C.black, M.Rubber, Z.Sides);
  b.chain(lay(S.DRIP, S.skin(s, 0.004)), 0.0068, C.black, M.Rubber, Z.Sides);
}

// --- Windscreen and roof --------------------------------------------------------------------------

const DRIP_FRONT = even(
  S.DRIP.filter(([z]) => z <= 0.066),
  24,
);
/** Height of the top of the glass, arched across the car. */
const arch = (x: number) => 1.279 - 0.03 * (x / 0.63) ** 2;
/** The roof's front edge, along the top of the glass. */
const brow = (x: number): V => S.screen(0.002)(x, arch(x));

/** Across the painted post at a share of its height: from beside the glass round to the drip strip. */
function pillar(t: number): V[] {
  const { low, foot, head } = S.SCREEN,
    k = 0.86;
  const a = v(0, 0, 0);
  if (t <= k) {
    const f = t / k;
    a.copy(S.screen(0.001)(mix(foot, head, f), mix(low, arch(0.63), f)));
  } else {
    const z = mix(brow(0.63).z, 0.064, (t - k) / (1 - k));
    a.set(S.roofWide(z), S.roofEdge(z), z);
  }
  const at = t * 24,
    i = Math.min(23, Math.floor(at)),
    [z, y] = [
      mix(DRIP_FRONT[i][0], DRIP_FRONT[i + 1][0], at - i),
      mix(DRIP_FRONT[i][1], DRIP_FRONT[i + 1][1], at - i),
    ];
  const c = S.skin(1)(z, y);
  // Rolled round the corner between the two.
  const far = a.distanceTo(c);
  const mid = a
    .clone()
    .lerp(c, 0.55)
    .add(v(0.22, 0.1, -0.16).multiplyScalar(far));
  return steps(6).map((f) =>
    a
      .clone()
      .multiplyScalar((1 - f) ** 2)
      .addScaledVector(mid, 2 * f * (1 - f))
      .addScaledVector(c, f * f),
  );
}

function windscreen(b: VehicleBuilder): void {
  const { low, foot, head } = S.SCREEN;
  const outline = (by: number): Line =>
    rounded([
      [-foot + by, low + by * 0.6, 0.05],
      [foot - by, low + by * 0.6, 0.05],
      [head - by, arch(head) - by * 0.7, 0.07],
      [0.32, arch(0.32) - by * 0.7],
      [0, arch(0) - by * 0.7],
      [-0.32, arch(0.32) - by * 0.7],
      [-head + by, arch(head) - by * 0.7, 0.07],
    ]);
  // A black border under the edge of the glass.
  b.tag = Z.Front;
  const [edge, hole] = [dense(outline(0), 0.1), dense(outline(0.03), 0.1)];
  sheet(b, 1, edge, S.screen(0.001), C.black, M.Paint, [hole], 0.12);
  sheet(b, -1, dense(outline(-0.012), 0.1), S.screen(-0.004), C.black, M.Paint, [hole], 0.12);
  b.tag = Z.Glass;
  sheet(b, 1, dense(outline(0.026), 0.1), S.screen(-0.002), C.screen, M.Glass, [], 0.14);
  b.chain(lay(closed(edge), S.screen(0.002)), 0.007, C.rubber, M.Rubber, Z.Front);
  // The sun strip. It is drawn from outside only, so it never takes any of the driver's view.
  printOn(
    b,
    'strip',
    Z.Front,
    (u, t) => S.screen(0.0025)(mix(0.36, -0.36, u), arch(mix(0.36, -0.36, u)) - 0.085 + t * 0.062),
    10,
  );
  for (const x of [-0.5, 0.1]) {
    const p = S.screen(0.012)(x, low + 0.004);
    b.block(p.x, p.y - 0.006, p.z - 0.01, 0.036, 0.024, 0.036, C.rubber, M.Rubber, Z.Front, 0.008);
    if (movingWipers) continue;
    const on = (dx: number, y: number, out: number) => S.screen(out)(x + dx, low + y);
    b.rod(on(0, 0.01, 0.022), on(0.32, 0.04, 0.02), 0.006, C.black, M.Metal, Z.Front);
    b.rod(on(0.05, 0.026, 0.01), on(0.55, 0.05, 0.01), 0.008, C.rubber, M.Rubber, Z.Front);
  }
  // The painted posts, rolled round from the glass to the doors, and their lining.
  const levels = steps(26);
  for (const s of sides) {
    const row = (t: number) => pillar(t).map((p) => v(s * p.x, p.y, p.z));
    b.tag = Z.Sides;
    quilt(
      b,
      levels.map((t) => {
        const line = row(t),
          end = line[line.length - 1];
        // The outer edge tucks in under the drip strip.
        return [...line, S.skin(s, -0.004)(end.z + 0.006, end.y - 0.006)];
      }),
      -s,
      C.paint,
    );
    quilt(
      b,
      levels.map((t) => {
        const line = row(t),
          last = line[line.length - 1];
        return [
          line[0].clone().add(v(-s * 0.006, 0, 0.004)),
          ...line
            .slice(1)
            .map((p, i) => p.clone().add(v(-s * (0.018 + 0.004 * i), -0.006, 0.026 - 0.002 * i))),
          S.skin(s, -0.03)(last.z + 0.05, last.y - 0.012),
        ];
      }),
      s,
      C.trim,
      M.Fabric,
    );
  }
}

/** The back edge of the roof: along the top of the tailgate, then dipping round both corners. */
const cornerTop = (t: number) => mix(S.TOP, 1.257, ease(t, 0, 0.9));
const TAIL_TOP: V[] = steps(28).map((t) => S.corner(1)(t, cornerTop(t)));
function tailTop(x: number): V {
  if (x <= TAIL_TOP[0].x) return S.tail()(-x, S.TOP);
  const i = TAIL_TOP.findIndex((p) => p.x >= x);
  if (i < 0) return TAIL_TOP[TAIL_TOP.length - 1].clone().setX(x);
  const [a, c] = [TAIL_TOP[i - 1], TAIL_TOP[i]];
  return a.clone().lerp(c, (x - a.x) / (c.x - a.x || 1));
}

/** A point on the roof, from the top of the glass to the tailgate. */
function roofPoint(f: number, t: number): V {
  let x = 0,
    z = 0;
  for (let i = 0; i < 12; i++) {
    z = mix(brow(Math.min(x, 0.63)).z, tailTop(x).z, t);
    x = f * S.roofWide(Math.min(z, 2.02));
  }
  const y = S.roofAt(f, z),
    ends = t < 0.5 ? brow(Math.min(x, 0.63)).y : tailTop(x).y;
  return v(x, t === 0 || t === 1 ? ends + 0.002 : y, z);
}

function roof(b: VehicleBuilder): void {
  const across = [
    0, 0.077, 0.154, 0.23, 0.308, 0.385, 0.46, 0.54, 0.615, 0.69, 0.77, 0.83, 0.88, 0.92, 0.95, 0.972, 0.988,
    1,
  ];
  const length = [
    0, 0.01, 0.025, 0.05, 0.085, 0.13, 0.2, 0.28, 0.38, 0.5, 0.62, 0.74, 0.84, 0.91, 0.945, 0.965, 0.98,
    0.991, 1,
  ];
  for (const s of sides) {
    const at = (f: number, t: number, drop = 0, squeeze = 1) => {
      const p = roofPoint(f, t);
      return v(s * p.x * squeeze, p.y - drop, p.z);
    };
    b.tag = Z.Roof;
    const rows = length.map((t) => across.map((f) => at(f, t)));
    quilt(b, rows, -s, C.paint, M.Paint, true);
    // Its sides lap down behind the drip strip, so no light shows through the join.
    const edge = rows.map((row) => row[row.length - 1]).filter((p) => p.z > -0.02);
    quilt(b, [edge, edge.map((p) => S.skin(s, 0.0015)(Math.min(p.z, 2.16), p.y - 0.022))], s, C.paint);
    // The front edge folds down to the glass, and the back edge over the top of the tailgate.
    press(b, [rows[0], rows[0].map((p) => v(p.x * 0.985, p.y - 0.02, p.z - 0.012))], v(0, 0.4, -1), C.paint);
    const rear = rows[rows.length - 1];
    press(b, [rear, rear.map((p) => v(p.x * 0.985, p.y - 0.03, p.z - 0.004))], v(0, 0, 1), C.paint);
    gap(
      b,
      rear.slice(0, -3).map((p) => p.clone().add(v(0, -0.004, 0.0015))),
      Z.Rear,
      0.0032,
    );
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

function tail(b: VehicleBuilder): void {
  const FOOT = 0.2;
  const border = (from: number, to: number, by: number): Line => {
    const ys = ruled(from, to, 0.09);
    return [
      ...ys.map((y): [number, number] => [-S.gate(y) + by, y]),
      ...[...ys].reverse().map((y): [number, number] => [S.gate(y) - by, y]),
    ];
  };
  const pane = dense(rounded(S.BACK), 0.1),
    xs = ruled(-0.74, 0.74, 0.12);
  b.tag = Z.Rear;
  // The drop-down half, the lift-up half, and the window in it.
  tiled(b, 1, dense(border(FOOT, S.SPLIT - 0.002, 0.003), 0.12), S.tail(), C.paint, xs, [0.3, 0.4, 0.47]);
  tiled(
    b,
    1,
    dense(border(S.SPLIT + 0.002, S.TOP, 0.003), 0.12),
    S.tail(),
    C.paint,
    xs,
    [0.56, 0.6, 0.63, 0.66, 0.7, 0.75, 0.85, 1, 1.15],
    [pane],
  );
  // The same frame from the cabin.
  b.tag = Z.Trim;
  sheet(b, -1, dense(border(S.SPLIT, S.TOP, -0.012), 0.12), S.tail(-0.014), C.trim, M.Fabric, [pane], 0.13);
  press(
    b,
    [0.25, 0.4, S.SPLIT + 0.02].map((y) => steps(6).map((t) => S.tail(-0.05)(mix(-0.72, 0.72, t), y))),
    v(0, 0, -1),
    C.trim,
    M.Fabric,
  );
  const rim = closed(pane);
  b.tag = Z.Rear;
  sheet(b, 1, dense(grown(pane, 0.014), 0.1), S.tail(0.003), C.rubber, M.Rubber, [pane], 0.13);
  b.chain(lay(rim, S.tail(0.004)), 0.0055, C.rubber, M.Rubber, Z.Rear);
  well(b, lay(rim, S.tail(0.003)), lay(rim, S.tail(-0.016)), C.rubber, M.Rubber);
  b.tag = Z.Glass;
  sheet(b, 1, dense(pane, 0.1), S.tail(-0.003), C.glass, M.Glass, [], 0.18);
  gap(b, lay(closed(dense(border(FOOT, S.TOP, 0), 0.08)), S.tail(0.0008)), Z.Rear, 0.0034);
  gap(
    b,
    steps(12).map((t) => S.tail(0.001)(mix(-0.73, 0.73, t), S.SPLIT)),
    Z.Rear,
    0.0036,
  );
  // The black garnish with its letters, the latch under it, and the wiper.
  b.tag = Z.Rear;
  const garnish = rect(-0.36, 0.418, 0.36, 0.488, 0.012);
  sheet(b, 1, dense(garnish, 0.09), S.tail(0.018), C.black, M.Rubber, [], 0.12);
  const edge = closed(dense(garnish, 0.09));
  quilt(
    b,
    [lay(edge, S.tail(0.018)), lay(closed(dense(grown(garnish, 0.004), 0.09)), S.tail(0))],
    -1,
    C.black,
    M.Rubber,
  );
  printOn(b, 'tail', Z.Rear, (u, t) => S.tail(0.0195)(mix(0.29, -0.29, u), 0.43 + t * 0.052), 8);
  const pivot = S.tail(0.02)(0.06, 0.742);
  b.block(pivot.x, pivot.y, pivot.z, 0.06, 0.036, 0.04, C.black, M.Rubber, Z.Rear, 0.012);
  b.rod(pivot.clone().add(v(0, 0.01, 0.016)), S.tail(0.024)(-0.24, 0.83), 0.006, C.black, M.Metal, Z.Rear);
  b.chain(
    steps(4).map((t) => S.tail(0.014)(mix(-0.46, -0.08, t), mix(0.862, 0.812, t))),
    0.007,
    C.rubber,
    M.Rubber,
    Z.Rear,
  );

  const rows = [0.2, 0.3, 0.4, 0.5, 0.56, 0.6, 0.63, 0.66, 0.69, 0.72, 0.75, 0.82, 0.92, 1.02, 1.12, 1.2];
  const round = [0, 0.05, 0.11, 0.18, 0.26, 0.35, 0.44, 0.53, 0.6, 0.67, 0.73, 0.79, 0.85, 0.92, 1];
  for (const s of sides) {
    b.tag = Z.Rear;
    const row = (y: number, out = 0) => round.map((t) => S.corner(s, out)(t, y));
    const last = (out = 0) => round.map((t) => S.corner(s, out)(t, cornerTop(t) + 0.001));
    quilt(b, [...rows.map((y) => row(y)), last()], s, C.paint);
    quilt(b, [...rows.map((y) => row(y, -0.036)), last(-0.036)], -s, C.trim, M.Fabric);
    lamps(b, s);
  }
}

/** The tall upright lamps on the corners: indicator, reversing lamp, then the red ones. */
function lamps(b: VehicleBuilder, s: number): void {
  // On the corner the outline runs the other way round, so its panels face `-s`.
  const on = (out: number) => S.corner(s, out);
  const [near, far] = [0.105, 0.69];
  const box = (t0: number, y0: number, t1: number, y1: number, r: number) =>
    dense(
      rounded([
        [t0, y0, r],
        [t1, y0, r],
        [t1, y1, r],
        [t0, y1, r],
      ]),
      0.05,
    );
  b.tag = Z.Rear;
  const base = box(near, 0.264, far, 0.616, 0.012);
  sheet(b, -s, base, on(0.008), C.black, M.Rubber, [], 0.05);
  const rim = closed(base);
  quilt(b, [lay(rim, on(0.008)), lay(rim, on(-0.002))], s, C.black, M.Rubber);
  const lens = (y0: number, y1: number, color: THREE.Color, slot: typeof b.slot) => {
    const shape = box(near + 0.035, y0, far - 0.03, y1, 0.008);
    sheet(b, -s, shape, on(0.0145), color, slot, [], 0.05);
    const edge = closed(shape);
    quilt(b, [lay(edge, on(0.0145)), lay(edge, on(0.007))], s, color, slot);
    // Moulded prisms across the lens.
    for (let y = y0 + 0.014; y < y1 - 0.008; y += 0.028)
      b.chain(
        steps(4).map((t) => on(0.0147)(mix(near + 0.06, far - 0.055, t), y)),
        0.0011,
        color,
        slot,
        Z.Rear,
      );
  };
  lens(0.272, 0.446, C.red, M.Red);
  lens(0.451, 0.503, C.lens, M.Lamp);
  lens(0.508, 0.608, C.amber, M.Amber);
}

/** Sooty MkII, with its bars, rack, snorkel, spare, cabin and chassis. */
export function buildVehicleBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  bonnet(b);
  nose(b);
  windscreen(b);
  for (const s of sides) side(b, s);
  roof(b);
  tail(b);
  addSooty80Interior(b);
  addSooty80Gear(b, tuning, wheel);
  return cleanGeometry(b.build());
}
