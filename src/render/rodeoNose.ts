import * as T from 'three';
import { face, press, smooth } from './bodyPanels';
import { VehicleBuilder as Builder, VehicleMaterial as M, BodyZone as Z } from './vehicleGeometry';
import { artwork, type Mark } from './rodeoFinish';

// The front of the 2002 facelift (TF, MY02): one painted panel wraps from the U-shaped grille
// round to the front wheel arches, with clear lamps let into black surrounds. The bonnet, lamps and
// grille all follow the same bowed line, so everything here is placed on that surface.
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const { lerp } = T.MathUtils;
const sides = [-1, 1];

/** The nose from above, from the middle of the grille round to the wheel arch: x, z. */
const plan = new T.CatmullRomCurve3(
  [
    [0, -2.316],
    [0.24, -2.311],
    [0.44, -2.298],
    [0.58, -2.27],
    [0.69, -2.226],
    [0.76, -2.17],
    [0.808, -2.095],
    [0.842, -1.99],
  ].map(([x, z]) => v(x, 0, z)),
  false,
  'centripetal',
).getPoints(160);
function along(key: 'x' | 'z', value: number) {
  const other = key === 'x' ? 'z' : 'x';
  let i = 1;
  while (i < plan.length - 1 && plan[i][key] < value) i++;
  const a = plan[i - 1],
    c = plan[i];
  return lerp(a[other], c[other], T.MathUtils.clamp((value - a[key]) / (c[key] - a[key]), 0, 1));
}
/** The panel leans back slightly towards the bonnet. */
const lean = (y: number) => 0.13 * (y - 0.4);
const onNose = (x: number, y: number) => v(x, y, along('x', Math.abs(x)) + lean(y));
/** The bonnet's front edge, which is also the top of the grille and lamps. */
const bonnetEdge = (x: number) => 0.513 - 0.014 * x * x;

const FOOT = 0.276;
/** Where the bonnet's side gap meets the lamps, between the headlamp and the indicator. */
const CORNER = 0.735;
const GRILLE = { half: 0.412, top: 0.503, depth: 0.188 };
/**
 * The grille opening from its top corner to the middle of its bottom edge: half width, then depth,
 * as shares of the whole. Measured from photos: straight sides that lean in, a tight lower corner
 * and a nearly flat bottom.
 */
const opening = new T.CatmullRomCurve3(
  [
    [1, 0],
    [0.957, 0.23],
    [0.914, 0.46],
    [0.876, 0.65],
    [0.825, 0.79],
    [0.73, 0.888],
    [0.57, 0.944],
    [0.36, 0.98],
    [0.16, 0.996],
    [0, 1],
  ].map(([x, y]) => v(x, y, 0)),
  false,
  'centripetal',
).getPoints(120);
/** Height of the bar across the grille, and of the name on it. */
const BAR = 0.414;

interface Paints {
  white: T.Color;
  rubber: T.Color;
  rim: T.Color;
  slate: T.Color;
  alloy: T.Color;
  bright: T.Color;
}

/** Bonnet and guards back to the windscreen. */
export function rodeoNose(b: Builder, paints: Paints) {
  const { white, rubber, slate, rim } = paints;
  b.block(0, 0.308, -1.589, 1.082, 0.526, 1.2, rim, M.Rubber, Z.Front, 0.055);
  b.tag = Z.Front;
  // Each line gives the centre, the crease along the guard and the outer shoulder.
  const stations = [
    [-2.281, 0.553, 0.549, 0.781, 0.523, 0.047],
    [-2.217, 0.597, 0.594, 0.812, 0.553, 0.062],
    [-2.09, 0.629, 0.634, 0.838, 0.584, 0.076],
    [-1.915, 0.656, 0.663, 0.854, 0.608, 0.078],
    [-1.716, 0.68, 0.687, 0.856, 0.626, 0.078],
    [-1.43, 0.7, 0.706, 0.852, 0.652, 0.078],
    [-1.16, 0.709, 0.712, 0.848, 0.668, 0.078],
    [-0.979, 0.711, 0.718, 0.846, 0.682, 0.078],
  ];
  /** How far behind its centre each of the first lines falls, out to the shoulder. */
  const bow = [
    [0.01, 0.045, 0.1, 0.15],
    [0.01, 0.046, 0.09, 0.142],
    [0.01, 0.036, 0.066, 0.095],
  ];
  // The front edge has the same spacing as the lines behind it.
  const spread = [0, 0.38, 0.6, CORNER - 0.014, CORNER];
  const front = Array.from({ length: 33 }, (_, i) => {
    const k = Math.abs(i - 16) / 4,
      j = Math.min(3, Math.floor(k));
    const x = Math.sign(i - 16) * lerp(spread[j], spread[j + 1], k - j);
    return onNose(x, bonnetEdge(x));
  });
  const sections = [
    front,
    ...stations.map(([z, h, ridge, w, edge, gap], i) => {
      // The first lines bow round the nose like the bonnet's edge.
      const [near, mid, crease, outer] = bow[i] ?? [0.01, 0.03, 0.057, 0.084];
      const half = [
        v(0, h, z),
        v(0.38, h - 0.004, z + near),
        v(0.6, ridge, z + mid),
        v(w - gap, ridge - 0.008, z + crease),
        v(w, edge, z + outer),
      ];
      return smooth([
        ...half
          .slice(1)
          .reverse()
          .map((p) => v(-p.x, p.y, p.z)),
        ...half,
      ]);
    }),
  ];
  // The bonnet between its gaps, and the top of each guard outside them.
  const strip = (from: number, to: number) => sections.map((row) => row.slice(from, to + 1));
  press(b, strip(4, 28), v(0, 1, -0.55), white);
  press(b, strip(0, 4), v(-0.8, 0.8, -0.5), white);
  press(b, strip(28, 32), v(0.8, 0.8, -0.5), white);
  // The gap under the bonnet's front edge, then back along each guard.
  b.chain(front, 0.0045, rubber, M.Rubber, Z.Front);
  for (const s of sides) {
    const gap = sections.map((row) => row[s < 0 ? 4 : 28]);
    b.chain(gap, 0.0028, slate, M.Rubber);
    guard(
      b,
      s,
      sections.map((row) => row[s < 0 ? 0 : 32]),
      paints,
    );
  }
  grille(b, paints);
}

type Surface = (across: number, y: number) => { p: T.Vector3; out: T.Vector3 };

function guard(b: Builder, s: number, shoulder: T.Vector3[], paints: Paints) {
  const { white, rubber } = paints;
  // A shallow eyebrow over the black arch lip.
  const opening = smooth([
    v(0.842 * s, FOOT, -1.99),
    v(0.86 * s, 0.284, -1.894),
    v(0.867 * s, 0.38, -1.766),
    v(0.868 * s, 0.414, -1.518),
    v(0.866 * s, 0.38, -1.281),
    v(0.864 * s, 0.289, -1.128),
    v(0.852 * s, 0.152, -1.032),
    v(0.847 * s, 0.019, -0.99),
  ]);
  // The panel round the corner, in columns from beside the grille to the arch.
  const tops: T.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const x = s * lerp(0.5, CORNER, i / 8);
    tops.push(onNose(x, bonnetEdge(x)));
  }
  for (let i = 1; i < 4; i++)
    for (let k = 1; k <= 3; k++) tops.push(shoulder[i - 1].clone().lerp(shoulder[i], k / 3));
  const feet = tops.map((p, i) =>
    i <= 8 ? onNose(p.x, FOOT) : i === tops.length - 1 ? opening[0] : v(s * along('z', p.z), FOOT, p.z),
  );
  const rows = 6;
  press(
    b,
    tops.map((top, i) => Array.from({ length: rows + 1 }, (_, k) => feet[i].clone().lerp(top, k / rows))),
    v(s * 0.7, 0, -0.7),
    white,
  );

  // From the front of the arch back to the door. Join each bonnet station exactly once. More
  // triangles follow the rear shoulder where the arch drops sharply towards the door.
  const back = shoulder.slice(3),
    top = [back[0]];
  [5, 5, 5, 6, 7].forEach((n, i) => {
    for (let k = 1; k <= n; k++) top.push(back[i].clone().lerp(back[i + 1], k / n));
  });
  // Both folds fade out into the front panel.
  const fade = (i: number) => Math.min(1, i / 5);
  const ridge = opening.map((p, i) =>
    p
      .clone()
      .add(
        v(s * 0.013 * fade(i), 0.052 * Math.sin((Math.PI * i) / (opening.length - 1)) + 0.015 * fade(i), 0),
      ),
  );
  const lip = opening.map((p, i) => p.clone().add(v(s * 0.007 * fade(i), 0.012 * fade(i), 0)));
  press(b, [opening, lip, ridge, top], v(s, 0, 0), white);
  b.chain(ridge.slice(3), 0.003, white, M.Paint, Z.Sides);
  b.chain(opening.slice(2), 0.011, rubber, M.Rubber);
  press(b, [opening.map((p) => v(s * 0.55, p.y - 0.008, p.z)), opening], v(0, -1, 0), rubber, M.Rubber);
  b.block(0.746 * s, 0.023, -1.006, 0.257, 0.23, 0.025, rubber, M.Rubber);
  // Clear side repeater with its amber bulb showing through.
  b.block(s * 0.866, 0.555, -1.105, 0.022, 0.044, 0.082, paints.alloy, M.Lamp, Z.Sides, 0.01);
  b.block(s * 0.88, 0.554, -1.105, 0.008, 0.029, 0.062, new T.Color('#e8b394'), M.Lamp);

  // Distances round the panel, so that the lamps wrap the corner without stretching.
  const reach = [0];
  for (let i = 1; i < feet.length; i++)
    reach.push(reach[i - 1] + Math.hypot(tops[i].x - tops[i - 1].x, tops[i].z - tops[i - 1].z));
  const at = (across: number, y: number) => {
    let i = 1;
    while (i < reach.length - 1 && reach[i] < across) i++;
    const t = (across - reach[i - 1]) / (reach[i] - reach[i - 1]);
    const column = (k: number) => feet[k].clone().lerp(tops[k], (y - feet[k].y) / (tops[k].y - feet[k].y));
    return column(i - 1).lerp(column(i), t);
  };
  const surface: Surface = (across, y) => {
    const e = 0.02;
    const round = at(across + e, y).sub(at(across - e, y)),
      up = at(across, y + e).sub(at(across, y - e));
    const out = round.cross(up).normalize();
    if (out.x * s - out.z < 0) out.negate();
    return { p: at(across, y), out };
  };
  lamps(b, s, surface, reach[8], paints);
}

/** A patch of the surface. Its ends can slope, and its corners are rounded. */
interface Patch {
  bottom: number;
  top: number;
  /** Where it starts and ends, at the bottom and at the top. */
  inner: [number, number];
  outer: [number, number];
  /** Corner radii at the inner and outer ends. */
  round: [number, number];
}
const ROWS = 14,
  COLUMNS = 22;
function patch(area: Patch, surface: Surface, raise: number, bulge: number) {
  const height = area.top - area.bottom;
  const points: T.Vector3[] = [],
    uv: number[] = [],
    index: number[] = [];
  for (let j = 0; j <= ROWS; j++) {
    // Closer rows at the top and bottom, where the corners are.
    const t = (1 - Math.cos((Math.PI * j) / ROWS)) / 2;
    const fromEdge = Math.min(t, 1 - t) * height;
    const [a, c] = area.round.map((r) => {
      const d = Math.max(0, r - fromEdge);
      return r - Math.sqrt(r * r - d * d);
    });
    const start = lerp(...area.inner, t) + a,
      end = lerp(...area.outer, t) - c;
    const first = lerp(...area.inner, t),
      width = lerp(...area.outer, t) - first;
    for (let i = 0; i <= COLUMNS; i++) {
      const across = lerp(start, end, i / COLUMNS),
        u = (across - first) / width;
      const { p, out } = surface(across, area.bottom + height * t);
      const crown = Math.sin(Math.PI * u) * Math.sin(Math.PI * t);
      points.push(p.addScaledVector(out, raise + bulge * Math.sqrt(Math.max(0, crown))));
      uv.push(u, t);
      if (i && j) {
        const k = j * (COLUMNS + 1) + i,
          h = k - COLUMNS - 2;
        index.push(h, h + 1, k, h, k, k - 1);
      }
    }
  }
  const row = (j: number) => points.slice(j * (COLUMNS + 1), (j + 1) * (COLUMNS + 1));
  const end = (i: number) => Array.from({ length: ROWS + 1 }, (_, j) => points[j * (COLUMNS + 1) + i]);
  const border = [
    ...row(0),
    ...end(COLUMNS).slice(1),
    ...row(ROWS).reverse().slice(1),
    ...end(0).reverse().slice(1),
  ];
  return { points, uv, index, border };
}

function lay(
  b: Builder,
  s: number,
  { points, uv, index }: ReturnType<typeof patch>,
  colour: T.Color,
  slot: (typeof M)[keyof typeof M],
  art?: Mark,
) {
  // The patches run outwards from the grille, so one side's triangles face the other way.
  if (s > 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]];
  const g = new T.BufferGeometry().setFromPoints(points);
  g.setIndex(index);
  g.computeVertexNormals();
  b.slot = slot;
  b.tag = Z.Front;
  const start = b.uvs.length;
  b.geometry(g, colour);
  if (!art) return;
  const { l, r, t, d } = artwork(art);
  b.uvs.splice(
    start,
    index.length * 2,
    ...index.flatMap((i) => [lerp(l, r, uv[2 * i]), lerp(d, t, uv[2 * i + 1])]),
  );
}

/** `corner` is the distance round the panel to the join between headlamp and indicator. */
function lamps(b: Builder, s: number, surface: Surface, corner: number, { rubber, slate }: Paints) {
  const clear = new T.Color('white');
  const surround = patch(
    {
      bottom: 0.32,
      top: 0.507,
      inner: [0.018, 0.034],
      outer: [corner + 0.13, corner + 0.186],
      round: [0.036, 0.034],
    },
    surface,
    0.004,
    0,
  );
  lay(b, s, surround, rubber, M.Rubber);
  b.chain(surround.border, 0.005, rubber, M.Rubber, Z.Front);
  const headlamp = patch(
    {
      bottom: 0.335,
      top: 0.493,
      inner: [0.03, 0.046],
      outer: [corner - 0.006, corner - 0.006],
      round: [0.034, 0.005],
    },
    surface,
    0.007,
    0.011,
  );
  lay(b, s, headlamp, clear, M.Headlamp, 'headlamp');
  const indicator = patch(
    {
      bottom: 0.335,
      top: 0.493,
      inner: [corner + 0.005, corner + 0.005],
      outer: [corner + 0.114, corner + 0.168],
      round: [0.005, 0.024],
    },
    surface,
    0.007,
    0.009,
  );
  lay(b, s, indicator, clear, M.Paint, 'indicator');
  // The painted strip under the lamps is a separate piece, cut at the corner of the surround.
  const cut = [FOOT + 0.004, 0.3, 0.322].map((y) => {
    const { p, out } = surface(corner + 0.128, y);
    return p.addScaledVector(out, 0.0005);
  });
  b.chain(cut, 0.0022, slate, M.Rubber, Z.Front);
}

/** Black grille in a painted U, with a painted bar and the maker's name across the middle. */
function grille(b: Builder, { white, rubber, bright }: Paints) {
  const steps = 36;
  const half = Array.from({ length: steps / 2 + 1 }, (_, i) => {
    const { x, y } = opening[Math.round((i * (opening.length - 1)) / (steps / 2))];
    return new T.Vector2(-x * GRILLE.half, -y * GRILLE.depth);
  });
  const edge = [
    ...half,
    ...half
      .slice(0, -1)
      .reverse()
      .map(({ x, y }) => new T.Vector2(-x, y)),
  ];
  /** The U at a given size: 0 is the opening, and `grow` moves it outwards. */
  const arch = (grow: number, raise: number, sink = 0) =>
    edge.map(({ x, y }, i) => {
      const before = edge[Math.max(0, i - 1)],
        after = edge[Math.min(steps, i + 1)];
      const run = after.clone().sub(before).normalize();
      // The two ends stay level with the bonnet.
      const p = onNose(
        x + (i % steps ? run.y : -Math.sign(steps / 2 - i)) * grow,
        GRILLE.top + y - (i % steps ? run.x * grow : 0),
      );
      p.z += sink - raise;
      return p;
    });
  const mouth = arch(0, 0.002),
    crest = arch(0.011, 0.009),
    foot = arch(0.031, 0);
  // Fill between the U and the panels beside the lamps.
  const outer = foot.map((p, i) => {
    const a = Math.atan2(-edge[i].y / GRILLE.depth, -edge[i].x / GRILLE.half);
    const k = 0.5 / Math.max(Math.abs(Math.cos(a)), Math.sin(a) * 1.6);
    const x = T.MathUtils.clamp(-Math.cos(a) * k, -0.5, 0.5);
    const deep = Math.min(1, (Math.sin(a) * k) / 0.3);
    return onNose(x, i % steps ? lerp(p.y, FOOT, deep ** 0.7) : p.y);
  });
  const ahead = v(0, 0, -1);
  b.tag = Z.Front;
  press(b, [mouth, crest, foot], ahead, white);
  press(b, [foot, outer], ahead, white);
  // The close-out above the U on each side, up to the bonnet.
  for (const s of sides) {
    const i = s < 0 ? 0 : steps;
    face(
      b,
      [
        mouth[i],
        outer[i],
        onNose(0.5 * s, bonnetEdge(0.5)),
        onNose(GRILLE.half * s, bonnetEdge(GRILLE.half)),
      ],
      ahead,
      white,
    );
  }
  // The black recess: its walls, its back and the bar under the bonnet.
  const deepU = arch(-0.012, 0, 0.055);
  press(b, [mouth, deepU], v(0, 1, 0), rubber, M.Rubber);
  const middle = steps / 2;
  press(b, [deepU.slice(0, middle + 1), deepU.slice(middle).reverse()], ahead, rubber, M.Rubber);
  b.chain(arch(-0.004, 0.002), 0.005, rubber, M.Rubber, Z.Front);
  const header = [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((x) => x * GRILLE.half);
  press(
    b,
    [header.map((x) => onNose(x, bonnetEdge(x))), header.map((x) => onNose(x, GRILLE.top - 0.012))],
    ahead,
    rubber,
    M.Rubber,
  );

  const bar = new T.Color('#4a525a'),
    blade = new T.Color('#363d45');
  /** Half the opening's width at a height. */
  const reach = (y: number) => {
    const deep = (GRILLE.top - y) / GRILLE.depth;
    return GRILLE.half * opening.find((p) => p.y >= deep)!.x;
  };
  // A dark strip behind the name, with finer blades set back above and below it.
  for (const [y, size, set] of [
    [0.462, 0.007, 0.026],
    [BAR, 0.014, 0.014],
    [0.372, 0.007, 0.026],
    [0.34, 0.007, 0.026],
  ]) {
    const w = reach(y) - 0.004;
    const line = (dy: number, dz: number) =>
      Array.from({ length: 13 }, (_, i) => {
        const p = onNose(((i - 6) / 6) * w, y + dy);
        p.z += dz;
        return p;
      });
    press(b, [line(size / 2, set), line(-size / 2, set - 0.002)], ahead, size > 0.01 ? bar : blade, M.Rubber);
    press(b, [line(size / 2, set + 0.035), line(size / 2, set)], v(0, 1, 0), blade, M.Rubber);
    press(b, [line(-size / 2, set - 0.002), line(-size / 2, set + 0.035)], v(0, -1, 0), rubber, M.Rubber);
  }
  // Upright ribs lean in towards the bottom.
  for (const s of sides)
    for (const [high, low, y] of [
      [0.196, 0.155, 0.324],
      [0.345, 0.318, 0.36],
    ]) {
      const from = onNose(s * high, 0.496),
        to = onNose(s * low, y);
      from.z += 0.024;
      to.z += 0.024;
      b.rod(from, to, 0.0052, blade, M.Rubber, Z.Front);
    }
  // The painted bar stops either side of the name, which stands on a thinner dark strip.
  const gap = 0.176,
    end = reach(BAR) + 0.004;
  for (const s of sides) {
    const row = (dy: number, out: number) =>
      Array.from({ length: 7 }, (_, i) => {
        const p = onNose(s * lerp(gap, end, i / 6), BAR + dy);
        p.z -= out;
        return p;
      });
    const rows = [
      row(0.015, -0.03),
      row(0.015, 0.001),
      row(0.011, 0.005),
      row(-0.011, 0.005),
      row(-0.015, 0.001),
      row(-0.015, -0.03),
    ];
    press(b, rows.slice(0, 3), v(0, 1, -1), white);
    press(b, rows.slice(2, 4), ahead, white);
    press(b, rows.slice(3), v(0, -1, -1), white);
    face(
      b,
      rows.map((r) => r[0]),
      v(-s, 0, 0),
      white,
    );
  }
  holdenName(b, bright);
}

/** HOLDEN across the middle of the grille, in separate raised letters. */
function holdenName(b: Builder, colour: T.Color) {
  const h = 0.048,
    stroke = 0.0125,
    space = 0.0095;
  type Point = [number, number];
  const outline = (points: Point[]) => new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  const oval = (path: T.Path, w: number, inset: number) =>
    path.absellipse(w / 2, h / 2, w / 2 - inset, h / 2 - inset, 0, Math.PI * 2, inset > 0, 0);
  /** The D's outline, or the hole in it when `inset` is the width of a stroke. */
  const bowl = (path: T.Path, w: number, inset: number) => {
    const r = h / 2 - inset;
    path.moveTo(inset, inset).lineTo(w - h / 2, inset);
    path.absarc(w - h / 2, h / 2, r, -Math.PI / 2, Math.PI / 2, false);
    path.lineTo(inset, h - inset).closePath();
  };
  const holed = (draw: (path: T.Path, w: number, inset: number) => void, w: number) => {
    const shape = new T.Shape(),
      hole = new T.Path();
    draw(shape, w, 0);
    draw(hole, w, stroke);
    shape.holes.push(hole);
    return shape;
  };
  const t = stroke,
    low = (h - t) / 2,
    high = (h + t) / 2;
  const letters: Record<string, [width: number, make: (w: number) => T.Shape]> = {
    H: [
      0.047,
      (w) =>
        outline([
          [0, 0],
          [t, 0],
          [t, low],
          [w - t, low],
          [w - t, 0],
          [w, 0],
          [w, h],
          [w - t, h],
          [w - t, high],
          [t, high],
          [t, h],
          [0, h],
        ]),
    ],
    O: [0.053, (w) => holed(oval, w)],
    L: [
      0.037,
      (w) =>
        outline([
          [0, 0],
          [w, 0],
          [w, t],
          [t, t],
          [t, h],
          [0, h],
        ]),
    ],
    D: [0.048, (w) => holed(bowl, w)],
    E: [
      0.039,
      (w) =>
        outline([
          [0, 0],
          [w, 0],
          [w, t * 0.85],
          [t, t * 0.85],
          [t, low],
          [w * 0.92, low],
          [w * 0.92, high],
          [t, high],
          [t, h - t * 0.85],
          [w, h - t * 0.85],
          [w, h],
          [0, h],
        ]),
    ],
    N: [
      0.049,
      (w) =>
        outline([
          [0, 0],
          [t, 0],
          [t, h * 0.62],
          [w - t, 0],
          [w, 0],
          [w, h],
          [w - t, h],
          [w - t, h * 0.38],
          [t, h],
          [0, h],
        ]),
    ],
  };
  const name = [...'HOLDEN'].map((letter) => letters[letter]);
  // The truck faces away from +z, so the word starts on its +x side.
  let x = (name.reduce((sum, [w]) => sum + w, 0) + space * (name.length - 1)) / 2;
  b.slot = M.Paint;
  b.tag = Z.Front;
  for (const [w, make] of name) {
    const { z } = onNose(x - w / 2, BAR);
    b.push()
      .translate(x, BAR - h / 2, z + 0.008)
      .rotate(0, Math.PI, 0);
    b.geometry(
      new T.ExtrudeGeometry(make(w), { depth: 0.015, bevelEnabled: false, curveSegments: 8 }),
      colour,
    );
    b.pop();
    x -= w + space;
  }
}
