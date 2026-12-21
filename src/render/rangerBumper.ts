import * as T from 'three';
import {
  BodyZone as Z,
  VehicleBuilder as Builder,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { outline, press, smooth } from './bodyPanels';
import { projector } from './projector';
import { rangerCorner, rangerLampFoot, through } from './rangerShape';

/**
 * The lower half of the Ranger's front: the wide grey surround, the silver bar, the painted corners
 * with their fog lamp recesses, and the black lip. Its outlines were measured by lining up the three
 * photographs of the front credited in rangerShape.ts, so unlike the rest of the nose it is drawn where it
 * belongs and is not bent afterwards. Lines are drawn as [distance from the centreline, height].
 */
type Line = [x: number, y: number][];
type Surface = (x: number, y: number) => T.Vector3;

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp,
  ease = T.MathUtils.smoothstep;
const front = v(0, 0, -1),
  down = v(0, -1, 0);
const [grey, silver, shade, black, trim, moulding, steel] = [
  '#444b54',
  '#aeb6bc',
  '#6d757b',
  '#101419',
  '#222831',
  '#3b434b',
  '#808991',
].map((c) => new T.Color(c));

/** Points along a line no further apart than `step`. */
function dense(line: Line, step = 0.03): Line {
  return line.flatMap(([x, y], i) => {
    if (!i) return [[x, y]] as Line;
    const [px, py] = line[i - 1],
      n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / step));
    return Array.from({ length: n }, (_, k): [number, number] => [
      mix(px, x, (k + 1) / n),
      mix(py, y, (k + 1) / n),
    ]);
  });
}
/** A smooth curve through a line's points, and a line with its corners rounded off. */
const curve = (line: Line): Line => smooth(line.map(([x, y]) => v(x, y, 0))).map((p) => [p.x, p.y]);
const rounded = (corners: [number, number, number?][]): Line =>
  outline(corners, (x, y) => v(x, y, 0)).map((p) => [p.x, p.y]);
/** The same number of points, evenly spaced, on any line. */
function even(line: Line, n: number): Line {
  const run = [0];
  for (let i = 1; i < line.length; i++)
    run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return Array.from({ length: n + 1 }, (_, k) => {
    const at = (run[run.length - 1] * k) / n,
      i = Math.max(
        1,
        run.findIndex((r) => r >= at - 1e-9),
      ),
      t = (at - run[i - 1]) / (run[i] - run[i - 1] || 1);
    return [mix(line[i - 1][0], line[i][0], t), mix(line[i - 1][1], line[i][1], t)];
  });
}
/** A line moved sideways; positive goes to the left of its direction of travel. */
const shifted = (line: Line, by: number, closed = false): Line =>
  line.map(([x, y], i) => {
    const n = line.length;
    const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
      c = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = c[0] - a[0],
      dy = c[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    return [x - (dy / l) * by, y + (dx / l) * by];
  });

/** One pressed panel of any outline, lying on a curved surface, with holes cut through it. */
function sheet(
  b: Builder,
  s: number,
  edge: Line,
  at: Surface,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
  holes: Line[] = [],
  size = 0.045,
) {
  const flat = (line: Line) => line.map(([x, y]) => new T.Vector2(x, y));
  const points = [edge, ...holes].flat(),
    positions: number[] = [],
    normals: number[] = [];
  const step = 0.0015;
  const put = ([x, y]: Line[number]) => {
    const across = at(x + step, y).sub(at(x - step, y)),
      rise = at(x, y + step).sub(at(x, y - step));
    positions.push(...at(x, y).toArray());
    normals.push(...rise.cross(across).multiplyScalar(s).normalize().toArray());
  };
  // Halve the longest edge until all are short. Neighbours split a shared edge at the same places.
  const add = (p: Line[number], q: Line[number], r: Line[number]): void => {
    const [a, c, d] = [p, q, r].map((e) => at(...e));
    const pq = a.distanceTo(c),
      qr = c.distanceTo(d),
      rp = d.distanceTo(a),
      worst = Math.max(pq, qr, rp);
    if (worst <= size) {
      for (const e of s > 0 ? [p, r, q] : [p, q, r]) put(e);
      return;
    }
    if (pq < worst) return qr === worst ? add(q, r, p) : add(r, p, q);
    const m: Line[number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    add(p, m, r);
    add(m, q, r);
  };
  for (const [i, j, k] of T.ShapeUtils.triangulateShape(flat(edge), holes.map(flat))) {
    const [p, q, r] = [points[i], points[j], points[k]];
    const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (turn > 0) add(p, q, r);
    else add(p, r, q);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  b.slot = slot;
  b.geometry(g, color);
}

const lay = (line: Line, at: Surface, back = 0) => line.map(([x, y]) => at(x, y).add(v(0, 0, back)));
const closed = (line: Line): Line => [...line, line[0]];
/** Sides of a hole, from its edge back to `depth`, facing the middle of it. */
function well(b: Builder, rim: T.Vector3[], floor: T.Vector3[], color: T.Color, slot: VehicleMaterialId) {
  const middle = rim.reduce((sum, p) => sum.add(p), v(0, 0, 0)).divideScalar(rim.length);
  for (let i = 1; i < rim.length; i++)
    press(b, [rim.slice(i - 1, i + 1), floor.slice(i - 1, i + 1)], middle.clone().sub(rim[i]), color, slot);
}

// --- The grey surround -----------------------------------------------------------------------
/** The front seen from above, from the number plate to the bottom of a leg. */
const plan = through([
  [0, -2.566],
  [0.15, -2.565],
  [0.28, -2.558],
  [0.45, -2.532],
  [0.56, -2.492],
  [0.64, -2.452],
  [0.72, -2.4],
  [0.8, -2.34],
]);
const CREASE = 0.329;
/** How far each part leans back: below the crease it tucks under, above it runs up to the grille. */
const tuck = through([
  [-0.02, 0.084],
  [0.03, 0.05],
  [0.12, 0.022],
  [0.25, 0.008],
  [CREASE, 0],
]);
const ARC = curve([
  [0, 0.332],
  [0.2, 0.334],
  [0.31, 0.342],
  [0.4, 0.366],
  [0.45, 0.398],
  [0.478, 0.438],
  [0.494, 0.49],
]);
const FOLD: Line = [
  [0.572, 0.49],
  [0.566, 0.4],
  [0.552, CREASE],
  [0.586, 0.25],
  [0.65, 0.1],
  [0.67, 0.05],
  [0.674, 0.012],
];
const OUTER: Line = [
  [0.603, 0.49],
  [0.597, 0.4],
  [0.576, CREASE + 0.002],
  [0.613, 0.262],
  [0.682, 0.112],
  [0.7, 0.055],
  [0.704, 0.02],
];
/** The edge of the lower opening, then down beside the end of the silver bar. */
const OPENING: Line = [
  ...rounded([
    [0, 0.24],
    [0.3, 0.244],
    [0.436, 0.243, 0.05],
    [0.531, 0.12],
  ]),
  [0.549, 0.068],
  [0.572, 0.024],
  [0.602, -0.008],
];
const SLOT = rounded([
  [0.285, 0.299],
  [0.448, 0.303, 0.012],
  [0.453, 0.271, 0.006],
  [0.299, 0.269],
]);

function surround(b: Builder, s: number) {
  const lower: Surface = (x, y) => v(s * x, y, plan(x) + tuck(y)),
    upper: Surface = (x, y) => v(s * x, y, plan(x) + (y - CREASE) * 0.32);
  const crease: Line = dense([
    [0, CREASE - 0.001],
    [0.552, CREASE],
  ]);
  sheet(b, s, [...ARC, ...dense(FOLD.slice(0, 3)), ...crease.slice(0, -1).reverse()], upper, grey);
  const foot: Line = [
    [0.674, 0.012],
    [0.64, 0.002],
    [0.602, -0.008],
  ];
  const opening = dense(OPENING);
  sheet(
    b,
    s,
    [...crease, ...dense(FOLD.slice(2)).slice(1), ...foot.slice(1), ...opening.slice(0, -1).reverse()],
    lower,
    grey,
    M.Paint,
    [SLOT],
  );
  // The outer edge is folded back all the way down each leg.
  for (const [from, to, at] of [
    [0, 3, upper],
    [2, 7, lower],
  ] as [number, number, Surface][]) {
    const fold = even(FOLD.slice(from, to), 12),
      outer = even(OUTER.slice(from, to), 12);
    press(b, [lay(fold, at), lay(outer, at, 0.018)], v(s, 0, -1), grey);
    press(b, [lay(outer, at, 0.018), lay(outer, at, 0.06)], v(s, 0.2, 0), black, M.Rubber);
  }
  press(b, [lay(foot, lower), lay(foot, lower, 0.06)], down, black, M.Rubber);
  // Gloss black rim between the surround and the grille mesh.
  const rim = shifted(ARC, 0.013);
  press(b, [lay(ARC, upper), lay(ARC, upper, 0.014)], v(-s * 0.4, 1, 0), grey);
  press(b, [lay(ARC, upper, 0.014), lay(rim, upper, 0.02)], front, black);
  press(b, [lay(rim, upper, 0.02), rim.map(([x, y]) => v(s * x, y, -2.44))], v(-s * 0.4, 1, 0), black);
  press(b, [lay(opening, lower), lay(opening, lower, 0.07)], v(-s * 0.5, -1, 0), trim, M.Rubber);
  // Slim intake beside the number plate, and the step running in to it.
  const cut = closed(SLOT);
  well(b, lay(cut, lower), lay(cut, lower, 0.035), black, M.Rubber);
  sheet(b, s, SLOT, (x, y) => lower(x, y).add(v(0, 0, 0.034)), black, M.Rubber);
  b.chain(
    lay(
      [
        [0.19, 0.297],
        [0.284, 0.298],
        [0.299, 0.27],
        [0.449, 0.272],
      ],
      lower,
      0.001,
    ),
    0.0022,
    steel,
    M.Metal,
    Z.Front,
  );
}

// --- The silver bar --------------------------------------------------------------------------
const barPlan = through([
  [0, -2.576],
  [0.27, -2.57],
  [0.44, -2.546],
  [0.52, -2.514],
  [0.56, -2.475],
  [0.6, -2.425],
]);
const barLean = through([
  [-0.04, 0.052],
  [0, 0.03],
  [0.035, 0.012],
  [0.08, 0],
  [0.12, 0],
]);
function bar(b: Builder, s: number) {
  const face: Surface = (x, y) => v(s * x, y, barPlan(x) + barLean(y));
  type Point = [x: number, y: number, back?: number];
  const at = (points: Point[]) => points.map(([x, y, back = 0]) => face(x, y).add(v(0, 0, back)));
  // The bevels, the top and the face share these edges, so split them all at the same places.
  const fine = (points: Point[]): [number, number, number][] =>
    points.flatMap(([x, y, back = 0], i) => {
      if (!i) return [[x, y, back]] as [number, number, number][];
      const [px, py, before = 0] = points[i - 1];
      return [1, 2, 3].map((k): [number, number, number] => [
        mix(px, x, k / 3),
        mix(py, y, k / 3),
        mix(before, back, k / 3),
      ]);
    });
  // The raised middle and both ends have a bevel along the top; between them is a plain fold.
  const middle: [number, number, number][] = [
    [0, 0.105, 0.017],
    [0.09, 0.105, 0.017],
    [0.18, 0.105, 0.017],
    [0.272, 0.105, 0.016],
    [0.303, 0.104, 0],
  ];
  const middleFoot: Line = [
    [0, 0.081],
    [0.09, 0.081],
    [0.18, 0.081],
    [0.26, 0.082],
    [0.303, 0.1035],
  ];
  const end: [number, number, number][] = [
    [0.446, 0.102, 0],
    [0.476, 0.109, 0.01],
    [0.504, 0.114, 0.014],
    [0.531, 0.12, 0.016],
  ];
  const endFoot: Line = [
    [0.446, 0.1015],
    [0.477, 0.088],
    [0.5, 0.084],
    [0.524, 0.084],
  ];
  const plain: Point[] = [
    [0.303, 0.104],
    [0.35, 0.1034],
    [0.4, 0.1027],
    [0.446, 0.102],
  ];
  const side: Line = [
    [0.524, 0.084],
    [0.54, 0.052],
    [0.558, 0.014],
    [0.586, -0.024],
  ];
  // Cut away underneath for the tow hook.
  const under: Line = [
    [0.586, -0.024],
    [0.572, -0.031],
    [0.536, -0.027],
    [0.498, 0.002],
    [0.47, 0.022],
    [0.44, 0.029],
    [0.358, 0.034],
    [0.322, 0.004],
    [0, 0.004],
  ];
  sheet(
    b,
    s,
    [
      ...[...fine(middleFoot), ...fine(plain).slice(1), ...fine(endFoot).slice(1)].map(
        ([x, y]): [number, number] => [x, y],
      ),
      ...dense(side).slice(1),
      ...dense(under).slice(1),
    ],
    face,
    silver,
    M.Metal,
  );
  press(b, [at(fine(middle)), at(fine(middleFoot))], front, silver, M.Metal);
  press(b, [at(fine(end)), at(fine(endFoot))], front, silver, M.Metal);
  const top = [...fine(middle), ...fine(plain).slice(1), ...fine(end).slice(1)];
  press(
    b,
    [at(top.map(([x], i) => [x * (i ? 0.995 : 1), 0.123, 0.066])), at(top)],
    v(0, 1, -0.4),
    silver,
    M.Metal,
  );
  // Each end turns back to meet the leg of the surround.
  const leg: Surface = (x, y) => v(s * x, y, plan(x) + tuck(y) - 0.002);
  const tail = lay(
    even(
      [
        [0.531, 0.12],
        [0.549, 0.068],
        [0.572, 0.024],
        [0.605, -0.012],
      ],
      9,
    ),
    leg,
  );
  tail[0] = at(end)[end.length - 1];
  press(b, [lay(even(side, 9), face), tail], v(s, 0.6, -0.3), silver, M.Metal);
  const lip = dense(under);
  press(b, [lay(lip, face), lip.map(([x, y]) => face(x, y).add(v(0, 0.004, 0.05)))], down, shade, M.Metal);
  b.ring(s * 0.427, 0.002, -2.475, 0.036, 0.0085, black, M.Metal, 'y', Z.Front);
}

// --- Inside the lower opening ----------------------------------------------------------------
function opening(b: Builder, s: number) {
  const back = dense([
    [0, 0.1],
    [0.56, 0.1],
  ]).map(([x]) => x);
  press(
    b,
    [0.1, 0.262].map((y) => back.map((x) => v(s * x, y, plan(x) + 0.105))),
    front,
    black,
    M.Rubber,
  );
  for (let i = 0; i < 5; i++)
    b.block(s * 0.19, 0.142 + i * 0.022, -2.478, 0.2, 0.006, 0.02, trim, M.Rubber, Z.Front);
  b.block(s * 0.246, 0.18, -2.5, 0.007, 0.128, 0.05, trim, M.Rubber, Z.Front);
  // Sculpted insert at each end: a ledge along the top and bottom with a hollow between them.
  const edge = (y: number) =>
    y > 0.236 ? 0.42 : y > 0.2 ? mix(0.462, 0.42, (y - 0.2) / 0.036) : 0.528 - (y - 0.12) * 0.825;
  const row = (y: number, sink: number) =>
    Array.from({ length: 9 }, (_, i) => {
      const x = mix(0.283 + (y - 0.13) * 0.18, edge(y) - 0.002, i / 8);
      // The hollow fades out towards the leg.
      return v(s * x, y, plan(x) + 0.03 + sink * (1 - ease(i, 4, 8)));
    });
  const rows = [
    [0.238, 0],
    [0.217, -0.004],
    [0.206, 0.016],
    [0.164, 0.019],
    [0.152, -0.002],
    [0.122, 0.002],
  ].map(([y, sink]) => row(y, sink));
  for (let i = 1; i < rows.length; i++) press(b, [rows[i - 1], rows[i]], front, moulding, M.Rubber);
  press(
    b,
    [rows.map((r) => r[0]), rows.map((r) => r[0].clone().add(v(0, 0, 0.06)))],
    v(-s, 0, 0),
    trim,
    M.Rubber,
  );
  const sensor = v(s * 0.338, 0.186, plan(0.338) + 0.044);
  b.ring(sensor.x, sensor.y, sensor.z, 0.0125, 0.003, black, M.Rubber, 'z', Z.Front);
}

// --- Painted corners -------------------------------------------------------------------------
const paintPlan: [number, number][] = [
  [0.56, -2.489],
  [0.64, -2.464],
  [0.72, -2.427],
  [0.79, -2.387],
  [0.835, -2.352],
  [0.862, -2.312],
];
const paintLean = through([
  [0, 0.09],
  [0.028, 0.062],
  [0.06, 0.032],
  [0.1, 0.012],
  [0.17, 0.002],
  [0.28, 0],
  [0.4, 0],
]);
const FOG = rounded([
  [0.703, 0.112],
  [0.808, 0.121, 0.02],
  [0.851, 0.176, 0.02],
  [0.849, 0.268, 0.016],
  [0.826, 0.291, 0.016],
  [0.634, 0.285],
]);

function corner(b: Builder, s: number, paint: T.Color) {
  const EDGE = paintPlan.length;
  /** The painted panel, by its place along the row (0 at the surround, 6 at the guard) and height. */
  const panel: Surface = (u, y) => {
    const outer = rangerCorner(s, y),
      reach = (Math.abs(outer.x) - 0.56) / (0.875 - 0.56);
    const row = paintPlan.map(([x, z]) => {
      const swept = 0.105 * ease(y, 0.2, 0.48) * (x / 0.9) ** 3.1;
      // The bottom edge tucks under less towards the guard, which it has to run into.
      const lean = paintLean(y) * (1 - 0.8 * ease(x, 0.74, 0.862));
      return v(s * (0.56 + (x - 0.56) * reach), y, z + lean + swept);
    });
    return new T.CatmullRomCurve3([...row, outer], false, 'catmullrom', 0.39).getPoint(
      T.MathUtils.clamp(u / EDGE, 0, 1),
    );
  };
  const alongFor = (x: number, y: number) => {
    let low = 0,
      high = EDGE;
    for (let i = 0; i < 22; i++) {
      const u = (low + high) / 2;
      if (Math.abs(panel(u, y).x) < x) low = u;
      else high = u;
    }
    return (low + high) / 2;
  };
  const place = (line: Line): Line => line.map(([x, y]) => [alongFor(x, y), y]);
  const at: Surface = (x, y) => panel(alongFor(x, y), y);

  const top = CREASE + 0.004,
    foot = 0.024;
  const inner: Line = [
    [0.714, foot],
    [0.712, 0.036],
    [0.703, 0.068],
    [0.703, 0.112],
  ];
  const nib: Line = [
    [0.634, 0.285],
    [0.624, 0.279],
    [0.592, top],
  ];
  const crease = Array.from({ length: 14 }, (_, i): [number, number] => [
    mix(alongFor(0.592, top), EDGE, i / 13),
    top,
  ]);
  const guard = Array.from({ length: 13 }, (_, i): [number, number] => [EDGE, mix(top, foot, i / 12)]);
  const bottom = Array.from({ length: 9 }, (_, i): [number, number] => [
    mix(EDGE, alongFor(0.714, foot), i / 8),
    foot,
  ]);
  sheet(
    b,
    s,
    [
      ...crease,
      ...guard.slice(1),
      ...bottom.slice(1),
      ...place([...inner.slice(1), ...dense(FOG).slice(1), ...nib.slice(1, -1)]),
    ],
    panel,
    paint,
  );
  // The shelf under the lamp slopes back to meet it.
  const lamp = rangerLampFoot(s);
  const foot0 = 0.598,
    last = Math.abs(lamp[lamp.length - 1].x);
  const under = crease.map(([u, y]) => {
    const x = mix(foot0, last, (Math.abs(panel(u, y).x) - 0.592) / (Math.abs(panel(EDGE, y).x) - 0.592));
    const i = Math.max(
      1,
      lamp.findIndex((p) => Math.abs(p.x) >= x - 1e-6),
    );
    const a = lamp[i - 1],
      c = lamp[i];
    return a.clone().lerp(c, (x - Math.abs(a.x)) / (Math.abs(c.x) - Math.abs(a.x)));
  });
  const fold = lay(crease, panel);
  const swell = fold.map((p, i) =>
    p
      .clone()
      .lerp(under[i], 0.5)
      .add(v(0, 0.003, -0.004)),
  );
  press(
    b,
    [fold, swell, under, under.map((p) => p.clone().add(v(0, 0.012, 0.012)))],
    v(s * 0.2, 1, -1),
    paint,
  );
  // Returns round the panel's inner edge, so the gap beside the surround has depth and a floor.
  const gap = [...lay(inner, at), ...lay([...nib].slice(1), at), under[0]];
  press(b, [gap, gap.map((p) => p.clone().add(v(0, 0, 0.012)))], v(-s, 0, 0), paint);
  const floor = even(OUTER.slice(1), 12);
  const behind = (dx: number, back: number) =>
    floor.map(([x, y]) => v(s * (x + dx), y, plan(x) + tuck(y) + back + 0.75 * Math.max(0, y - CREASE)));
  press(b, [behind(-0.02, 0.05), behind(0.035, 0.06)], front, black, M.Rubber);
  press(b, [lay(bottom, panel), lay(bottom, panel, 0.05)], down, paint);

  // Fog lamp recess: a painted bevel, a black frame, then the moulded tray.
  const hole = dense(FOG, 0.035),
    loop = closed(hole);
  const bevel = shifted(hole, 0.009);
  press(b, [lay(hole, at), lay(bevel, at, 0.011)], front, paint);
  const ring = (by: number, back: number) => lay(closed(shifted(hole, by, true)), at, back);
  const [lipA, lipB, wall] = [ring(0.009, 0.0105), ring(0.017, 0.013), ring(0.022, 0.052)];
  press(b, [lipA, lipB], front, trim, M.Rubber);
  well(b, lipB, wall, black, M.Rubber);
  const deep = (x: number, y: number) => 0.022 + 0.028 * ease(x + y * 0.42, 0.75, 0.83);
  sheet(
    b,
    s,
    shifted(loop.slice(0, -1), 0.021, true),
    (x, y) => at(x, y).add(v(0, 0, deep(x, y))),
    trim,
    M.Rubber,
  );
  /** A raised rib following a line, standing `rise` out of the tray. */
  const rib = (line: Line, half: number, rise: number) => {
    const run = curve(line);
    const edge = (by: number, back: number) => lay(shifted(run, by), at, back);
    const crown = 0.05 - rise;
    press(b, [edge(half + 0.006, 0.05), edge(half, crown)], v(s * 0.2, 1, -1), moulding, M.Rubber);
    press(b, [edge(half, crown), edge(-half, crown)], front, moulding, M.Rubber);
    press(b, [edge(-half, crown), edge(-half - 0.006, 0.05)], v(0, -1, -1), moulding, M.Rubber);
  };
  rib(
    [
      [0.664, 0.24],
      [0.71, 0.242],
      [0.772, 0.243],
      [0.803, 0.228],
      [0.811, 0.2],
      [0.802, 0.171],
      [0.772, 0.158],
      [0.73, 0.153],
      [0.7, 0.15],
    ],
    0.008,
    0.034,
  );
  rib(
    [
      [0.66, 0.268],
      [0.728, 0.268],
      [0.748, 0.274],
      [0.8, 0.274],
    ],
    0.003,
    0.026,
  );
  rib(
    [
      [0.742, 0.132],
      [0.762, 0.134],
      [0.776, 0.13],
      [0.8, 0.133],
    ],
    0.003,
    0.026,
  );
  const seat = at(0.763, 0.199).add(v(0, 0, 0.026));
  b.push()
    .translate(seat.x, seat.y, seat.z + 0.003)
    .rotate(0, -s * 0.29, 0)
    .ring(0, 0, 0, 0.029, 0.0045, moulding, M.Rubber, 'z', Z.Front)
    .pop();
  projector(b, seat, v(s * 0.3, 0, -1), 0.0215, 0.0215, false, true);
  // Parking sensor, flush with the paint.
  const sensor = Array.from({ length: 13 }, (_, i): [number, number] => {
    const a = (i / 6) * Math.PI;
    return [0.768 + 0.0115 * Math.cos(a), 0.312 + 0.0115 * Math.sin(a)];
  });
  b.chain(lay(sensor, at), 0.0012, shade, M.Rubber, Z.Front);
}

// --- The black lip ---------------------------------------------------------------------------
function lip(b: Builder, s: number) {
  const run = smooth(
    (
      [
        [0, -2.51],
        [0.3, -2.499],
        [0.5, -2.458],
        [0.63, -2.405],
        [0.73, -2.338],
        [0.8, -2.262],
        [0.835, -2.202],
        [0.842, -2.158],
      ] as Line
    ).map(([x, z]) => v(s * x, 0, z)),
  );
  const row = (y: number, out: number) =>
    run.map((p, i) => {
      const a = run[Math.max(0, i - 1)],
        c = run[Math.min(run.length - 1, i + 1)];
      const n = v(-(c.z - a.z), 0, c.x - a.x)
        .normalize()
        .multiplyScalar(-s * out);
      return v(p.x + n.x, y, p.z + n.z);
    });
  const [head, waist, edge, sill, tail] = [
    row(0.055, -0.012),
    row(-0.03, 0),
    row(-0.05, 0.01),
    row(-0.058, 0.006),
    row(-0.035, -0.11),
  ];
  const out = v(s * 0.4, 0, -1);
  press(b, [head, waist], out, trim, M.Rubber);
  press(b, [waist, edge], out, trim, M.Rubber);
  press(b, [edge, sill], out, black, M.Rubber);
  press(b, [sill, tail], down, black, M.Rubber);
  const end = [head, waist, edge, sill].map((r) => r[r.length - 1]);
  press(b, [end, end.map((p) => v(p.x - s * 0.2, p.y, p.z - 0.02))], v(0, 0, 1), black, M.Rubber);
}

export function rangerBumper(paint: T.Color): T.BufferGeometry {
  const b = new Builder();
  b.tag = Z.Front;
  for (const s of [-1, 1]) {
    surround(b, s);
    b.tag = Z.Front;
    opening(b, s);
    b.tag = Z.Front;
    corner(b, s, paint);
    b.tag = Z.Front;
    lip(b, s);
    b.tag = Z.Front;
    bar(b, s);
    b.tag = Z.Front;
  }
  // Plain cover in the middle of the opening, with the fairlead for the winch line.
  b.block(0, 0.182, -2.505, 0.236, 0.13, 0.05, trim, M.Rubber, Z.Front, 0.012);
  b.block(0, 0.159, -2.531, 0.2, 0.034, 0.014, black, M.Rubber, Z.Front);
  b.block(0, 0.159, -2.539, 0.168, 0.012, 0.005, steel, M.Metal, Z.Front);
  return b.build();
}
