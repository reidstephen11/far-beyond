import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { extrudeX, extrudeZ, inset, rounded as round, sideShape, type Vtx } from './bodyShapes';
import { cleanGeometry } from './bodyRefinement';
import { press } from './bodyPanels';
import {
  closed,
  lay,
  behind,
  curve,
  dense,
  even,
  lining,
  quilt,
  rounded,
  sheet,
  shifted,
  well,
  type Line,
} from './measuredPanels';
import { movingWipers } from './wipers';
import { mirrorHead, stalk } from './mirrors';
import { print, printOn, rangiePlate, rangieColors as C } from './rangiePaint';
import { addRangieGear } from './rangieGear';
import { addRangieInterior } from './rangieInterior';
import * as S from './rangieShape';
export { buildRangiePlank, buildRangieWheel } from './rangieGear';

// The early-1980s two-door Range Rover. Axes as in the game: x across, y up from the body
// origin 0.13 m above the parked hubs, z backwards, so the nose is at -z. The outlines and curves
// are in rangieShape.ts, with the photographs they were measured from.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const up = v(0, 1, 0),
  down = v(0, -1, 0);

/** Points [z, f(z)] along the car. */
const along = (from: number, to: number, f: (z: number) => number, step = 0.06): Line => {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const z = mix(from, to, i / n);
    return [z, f(z)];
  });
};
/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.003) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);
/**
 * An upright strip that follows a line seen from above, moved `out` metres outwards. The lines run
 * from the middle of the car to its side, so they turn one way at the nose and the other at the tail.
 */
const upright = (plan: Line, s: number, y: number | ((z: number) => number), out = 0) => {
  const turn = plan[plan.length - 1][1] < plan[0][1] ? 1 : -1;
  return shifted(plan, turn * out).map(([x, z], i) => v(s * x, typeof y === 'number' ? y : y(plan[i][1]), z));
};

// --- Front ----------------------------------------------------------------------------------

/** How far the bonnet's front face runs forward for a drop of `d`, after a rounded edge. */
const FOLD = 0.013;
const nose = (d: number) => (d < FOLD ? Math.sqrt(2 * FOLD * d - d * d) : FOLD) + 0.36 * d;

/** The clamshell bonnet: one pressing with its top, both sides and the face with the letters. */
function bonnet(b: VehicleBuilder): void {
  const drops = [0.03, 0.09, 0.18, 0.32, 0.5, 0.74, 1];
  const across = [0, 0.1, 0.2, 0.3, 0.38, 0.44, 0.465, 0.49, 0.54, 0.6, 0.64, 0.655, 0.667, 0.679, 0.692];
  const back = [0, 0.04, 0.1, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63, 0.72, 0.8, 0.87, 0.93, 0.97, 1];
  const edge = (z: number) => S.bandAt(1, z);
  const fold = (x: number) => {
    let z = S.lip(x) + 0.04;
    for (let i = 0; i < 6; i++) z = S.lip(x) + nose(S.bonnet(x, z) - S.LIP_Y);
    return z;
  };
  const corner = { x: 0, z: 0, drop: 0 };
  corner.x = 0.764;
  for (let i = 0; i < 4; i++) {
    corner.z = fold(corner.x);
    corner.x = edge(corner.z);
  }
  corner.drop = S.belt(corner.z) - S.LIP_Y;
  const face = (x: number, q: number, d: number) => S.lip(x) + nose(d) - nose(q * d);
  /** The upright corner itself, by how far down it is. */
  const post = (p: number) => {
    let x = corner.x,
      z = corner.z;
    for (let i = 0; i < 4; i++) {
      z = face(x, p, corner.drop);
      x = S.bandAt(1 - p, z);
    }
    return { x, z };
  };
  b.tag = Z.Front;
  for (const s of sides) {
    const rows: V[][] = [];
    for (const [j, t] of [...back.map((k) => [0, k]), ...drops.map((q) => [q, 1])]) {
      const row: V[] = [];
      const top = [...across, ...[0.4, 0.75, 1].map((k) => -k)];
      for (const a of top) {
        let x = a >= 0 ? a : corner.x,
          z = 0;
        for (let i = 0; i < 4; i++) {
          z = mix(S.BONNET, a === -1 ? corner.z : fold(x), t);
          if (a < 0) x = mix(0.692, t === 1 ? corner.x : edge(z), -a);
        }
        const y = S.bonnet(x, z);
        row.push(j ? v(s * x, mix(y, S.LIP_Y, j), face(x, j, y - S.LIP_Y)) : v(s * x, y, z));
      }
      for (const p of drops) {
        if (j > p) {
          // On the front face, between its last column and the corner.
          const x = mix(corner.x, post(j).x, p / j);
          row.push(v(s * x, S.belt(corner.z) - j * corner.drop, face(x, j, corner.drop)));
        } else {
          const z = j ? mix(corner.z, post(p).z, j / p) : mix(S.BONNET, corner.z, t);
          row.push(v(s * S.bandAt(1 - p, z), mix(S.belt(z), S.waist(z), p), z));
        }
      }
      rows.push(row);
    }
    quilt(b, rows, s, C.paint, M.Paint, true);
    const lip = rows[rows.length - 1];
    press(b, [lip, lip.map((p) => v(p.x * 0.97, p.y + 0.004, p.z + 0.05))], down, C.rubber, M.Rubber);
    // The gap round the back of the bonnet and along the top of the wing.
    const seam: V[] = [];
    for (let x = 0.47; x < edge(S.BONNET); x += 0.05) seam.push(v(s * x, S.bonnet(x, S.BONNET), S.BONNET));
    for (const p of [0, 0.1, 0.3, 0.6, 1]) {
      const z = mix(S.BONNET, -0.89, p);
      seam.push(v(s * S.bandAt(1 - p, z), mix(S.belt(z), S.waist(z), p), z));
    }
    gap(b, seam, Z.Front);
    gap(
      b,
      along(S.DOOR, S.lip(0.79) + 0.01, S.waist).map(([z, y]) => v(s * S.width(z), y, z)),
      Z.Front,
    );
    // Washer jet and the two bonnet hinges by the vents.
    b.block(
      s * 0.56,
      S.bonnet(0.56, S.BONNET) + 0.006,
      S.BONNET,
      0.05,
      0.012,
      0.03,
      C.paint,
      M.Paint,
      Z.Front,
      0.004,
    );
  }
  printOn(b, 'name', Z.Front, (u, t) => {
    const x = 0.416 - 0.832 * u,
      y = 0.488 + 0.036 * t;
    return v(x, y, face(Math.abs(x), (0.545 - y) / 0.069, 0.069) - 0.002);
  });
}

/** The raised vent across the back of the bonnet, and the panel round it up to the screen. */
function scuttle(b: VehicleBuilder): void {
  b.tag = Z.Front;
  const crest = (x: number) => 1 - ease(x, 0.405, 0.45);
  const columns = [0, 0.1, 0.2, 0.3, 0.38, 0.405, 0.416, 0.428, 0.44, 0.45];
  const section: [number, number][] = [
    [-0.934, -0.002],
    [-0.93, 0.01],
    [-0.925, 0.036],
    [-0.917, 0.044],
    [-0.9, 0.047],
    [-0.86, 0.046],
    [-0.76, 0.03],
    [-0.655, 0.003],
  ];
  const ground = (x: number, z: number) => (z < S.BONNET ? S.bonnet(x, z) : S.scuttle(x, z));
  for (const s of sides) {
    const rows = section.map(([z, h]) => columns.map((x) => v(s * x, ground(x, z) + h * crest(x), z)));
    quilt(b, rows, -s, C.paint, M.Paint, true);
    const edge = along(S.BONNET, S.DOOR, () => 0).map(([z]): [number, number] => [S.bandAt(1, z), z]);
    sheet(
      b,
      s,
      [[0, S.BONNET], ...edge, [0.77, -0.55], [0.75, -0.638], [0, -0.65]],
      (x, z) => v(s * x, S.scuttle(x, z), z),
      C.paint,
      M.Paint,
      [],
      0.09,
    );
  }
  // Three black grilles in the front of the vent.
  for (const x of [-0.265, 0, 0.265]) {
    const z = -0.931,
      y = ground(x, z) + 0.022;
    b.block(x, y, z, 0.246, 0.029, 0.006, C.grille, M.Rubber, Z.Front);
    for (const dy of [-0.009, 0, 0.009])
      b.block(x, y + dy, z - 0.003, 0.246, 0.0025, 0.004, C.bar, M.Rubber, Z.Front);
  }
}

/** The front seen from above, from beside the headlamp round the corner to the wing. */
const CORNER_PLAN = even(
  curve([
    [0.638, -1.897],
    [0.7, -1.887],
    [0.745, -1.875],
    [0.773, -1.86],
    [0.789, -1.838],
    [0.797, -1.815],
    [0.8, S.LAMPS],
  ]),
  18,
);

/** A sealed-beam lamp: a fluted glass dome in a thin bright ring. */
function headlamp(b: VehicleBuilder, x: number, y: number, z: number): void {
  const r = 0.081,
    bulge = 0.24;
  b.ring(x, y, z - 0.004, r + 0.003, 0.0038, C.chrome, M.Metal, 'z', Z.Front);
  b.tag = Z.Front;
  b.slot = M.Headlamp;
  const dome = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 5) * (Math.PI / 2);
    return new THREE.Vector2(r * Math.sin(a), r * bulge * Math.cos(a));
  });
  b.push()
    .translate(x, y, z - 0.004)
    .rotate(-Math.PI / 2, 0, 0);
  b.geometry(new THREE.LatheGeometry(dome.reverse(), 28), C.lamp);
  b.pop();
  const flute = C.lamp.clone().multiplyScalar(0.86);
  const over = (dx: number, dy: number) =>
    v(x + dx, y + dy, z - 0.0045 - bulge * Math.sqrt(Math.max(0, r * r - dx * dx - dy * dy)));
  const line = (points: THREE.Vector3[]) => b.chain(points, 0.0011, flute, M.Headlamp, Z.Front);
  for (let i = -5; i <= 5; i++) {
    const dx = i * 0.0135,
      h = Math.sqrt(0.075 ** 2 - dx * dx);
    line([-1, -0.5, 0, 0.5, 1].map((t) => over(dx, h * t)));
  }
  for (const dy of [-0.034, 0.03]) {
    const w = Math.sqrt(0.075 ** 2 - dy * dy);
    line([-1, -0.5, 0, 0.5, 1].map((t) => over(w * t, dy)));
  }
}

function front(b: VehicleBuilder): void {
  const at = (s: number) => (x: number, y: number) => v(s * x, y, S.lip(x) + 0.012);
  b.tag = Z.Front;
  // The black panel: sixteen upright slots, then a round recess for each headlamp.
  const slots: Line[] = Array.from({ length: 16 }, (_, i) => {
    const x = (i - 7.5) * 0.0488,
      w = 0.0152;
    return rounded([
      [x - w, 0.256, 0.011],
      [x + w, 0.256, 0.011],
      [x + w, 0.446, 0.011],
      [x - w, 0.446, 0.011],
    ]);
  });
  const TOP = 0.462,
    LOW = 0.1;
  sheet(
    b,
    1,
    dense(
      [
        [-0.404, LOW],
        [0.404, LOW],
        [0.404, TOP],
        [-0.404, TOP],
      ],
      0.1,
    ),
    at(1),
    C.pillar,
    M.Rubber,
    slots,
    0.2,
  );
  for (const slot of slots) {
    const ring = [...slot, slot[0]].map(([x, y]) => at(1)(x, y));
    well(
      b,
      ring,
      ring.map((p) => p.clone().add(v(0, 0, 0.022))),
      C.pillar,
      M.Rubber,
    );
  }
  b.block(0, 0.33, S.NOSE + 0.062, 0.8, 0.26, 0.03, C.grille, M.Rubber, Z.Front);
  for (const y of [0.2, 0.222])
    b.chain(
      Array.from({ length: 17 }, (_, i) => (i - 8) * 0.078).map((x) => v(x, y, S.lip(Math.abs(x)) + 0.011)),
      0.005,
      C.pillar,
      M.Rubber,
      Z.Front,
    );
  for (const s of sides) {
    const lamp = { x: 0.527, y: 0.348 };
    const disc = (r: number): Line =>
      Array.from({ length: 32 }, (_, i) => {
        const a = (i / 32) * 2 * Math.PI;
        return [lamp.x + r * Math.cos(a), lamp.y + r * Math.sin(a)];
      });
    sheet(
      b,
      s,
      [
        [0.404, LOW],
        [0.645, LOW],
        [0.645, TOP],
        [0.404, TOP],
      ],
      at(s),
      C.pillar,
      M.Rubber,
      [disc(0.106)],
      0.2,
    );
    const seat = S.lip(lamp.x) + 0.03;
    const rim = disc(0.106),
      foot = disc(0.086);
    const outer = [...rim, rim[0]].map(([x, y]) => at(s)(x, y));
    well(
      b,
      outer,
      [...foot, foot[0]].map(([x, y]) => v(s * x, y, seat)),
      C.pillar,
      M.Rubber,
    );
    b.chain(outer, 0.0035, C.pillar, M.Rubber, Z.Front);
    headlamp(b, s * lamp.x, lamp.y, seat);
    for (const x of [0.408, 0.64])
      gap(b, [v(s * x, LOW, at(s)(x, 0).z), v(s * x, TOP, at(s)(x, 0).z)], Z.Front, 0.002);

    // The corner lamp wraps round to the wing: amber over clear, in a black frame.
    b.tag = Z.Front;
    const plan = CORNER_PLAN;
    quilt(
      b,
      [S.LIP_Y + 0.002, 0.232].map((y) => upright(plan, s, y)),
      s,
      C.rubber,
      M.Rubber,
    );
    for (const [top, low, color, slot] of [
      [0.447, 0.341, C.amber, M.Amber],
      [0.338, 0.252, C.lamp, M.Headlamp],
    ] as const) {
      const lens = plan.slice(1, 17);
      quilt(
        b,
        [
          upright(lens, s, top, 0.001),
          upright(lens, s, top - 0.004, 0.007),
          upright(lens, s, low + 0.004, 0.007),
          upright(lens, s, low, 0.001),
        ],
        s,
        color,
        slot,
      );
      // Moulded flutes.
      const shade = color.clone().multiplyScalar(0.72);
      for (const [x, z] of shifted(plan, -0.0075).slice(2, 16))
        b.rod(v(s * x, top - 0.006, z), v(s * x, low + 0.006, z), 0.0016, shade, slot, Z.Front);
    }
    // Under it the wing carries on round the corner, folded out along the crease.
    b.tag = Z.Front;
    const low = plan.map(([, z], i) => (i < 9 ? mix(0.1, S.FRONT_LOW(z), i / 9) : S.FRONT_LOW(z)));
    const fold = upright(plan, s, S.crease, -0.002);
    quilt(b, [upright(plan, s, 0.234, -0.002), fold], s, C.paint);
    const rows = [0, 0.2, 0.45, 0.7, 1].map((t) =>
      plan.map(([, z], i) => {
        const y = mix(S.crease(z) - 0.005, low[i], t);
        return upright(plan, s, y, 0.0045 - S.curl(S.crease(z) - y))[i];
      }),
    );
    quilt(b, [fold, rows[0]], s, C.paint);
    quilt(b, rows, s, C.paint);
  }
  // Closes the engine bay behind the grille and between the front wheels.
  b.block(0, 0.28, -1.78, 1.5, 0.38, 0.12, C.well, M.Rubber, Z.Trim);
  b.block(0, 0.2, -1.27, 0.58, 0.5, 1.2, C.well, M.Rubber, Z.Trim);
}

// --- Glass ----------------------------------------------------------------------------------

function windscreen(b: VehicleBuilder): void {
  const { y, z, top, back } = S.SCREEN;
  const base = v(0, y, z),
    rise = v(0, top - y, back - z),
    height = rise.length();
  const across = v(1, 0, 0),
    slope = rise.clone().normalize();
  const pane: Vtx[] = [
    [-0.758, 0, 0.03],
    [0.758, 0, 0.03],
    [0.658, height, 0.03],
    [-0.658, height, 0.03],
  ];
  b.push(new THREE.Matrix4().makeBasis(across, slope, across.clone().cross(slope)).setPosition(base));
  b.slot = M.Glass;
  b.tag = Z.Glass;
  b.geometry(new THREE.ShapeGeometry(new THREE.Shape(round(inset(pane, 0.03)))), C.glass);
  // The black rubber surround.
  const surround = new THREE.Shape(round(pane));
  surround.holes.push(new THREE.Path(round(inset(pane, 0.04))));
  extrudeZ(b, surround, -0.012, 0.006, C.rubber, M.Rubber, Z.Front, 0.004);
  for (const x of [-0.5, 0.1]) {
    b.block(x, 0.03, -0.02, 0.034, 0.034, 0.036, C.rubber, M.Rubber, Z.Front, 0.008);
    if (movingWipers) continue;
    b.rod(v(x, 0.03, -0.032), v(x + 0.33, 0.092, -0.03), 0.007, C.bar, M.Metal, Z.Front);
    b.rod(v(x + 0.095, 0.074, -0.017), v(x + 0.545, 0.106, -0.017), 0.009, C.rubber, M.Rubber, Z.Front);
  }
  b.pop();

  // Slim painted posts, rolled from the edge of the screen round to the door.
  const levels = [0, 0.12, 0.3, 0.5, 0.7, 0.88, 1];
  for (const s of sides) {
    const section = (t: number, depth = 0) => {
      const y = mix(0.664, 1.212, t),
        screen = S.screenAt(y),
        door = -0.53 + 0.7613 * (y - 0.668),
        side = (z: number) => S.glassAt(y, z),
        inner = mix(0.754, 0.654, t);
      const turn = side(screen + 0.03);
      return [
        v(inner, y, screen + 0.002),
        v(mix(inner, turn, 0.55), y, screen + 0.004),
        v(turn - 0.007, y, screen + 0.012),
        v(turn, y, screen + 0.026),
        v(side(screen + 0.05), y, screen + 0.05),
        v(side(door), y, door),
      ].map((p, i) => v(s * (p.x - (depth * Math.min(i, 3)) / 3), y, p.z + depth * Math.max(0, 1 - i / 3)));
    };
    b.tag = Z.Sides;
    quilt(
      b,
      levels.map((t) => section(t)),
      -s,
      C.paint,
    );
    quilt(
      b,
      levels.map((t) => {
        // The lining runs from the screen's rubber back to the door frame, with no gap at either end.
        const row = section(t, 0.034);
        const first = row[0].clone().add(v(-s * 0.012, 0, -0.03)),
          last = row[row.length - 1].clone().add(v(s * 0.03, 0, 0.012));
        return [first, ...row, last];
      }),
      s,
      C.pillar,
      M.Fabric,
    );
  }
}

/** Corners of the side windows' black frames and of the glass in them, as [z, y]. */
const DOOR_FRAME: Vtx[] = [
  [-0.53, 0.668, 0.02],
  [-0.118, 1.21, 0.01],
  [0.649, 1.21, 0.012],
  [0.57, 0.685, 0.02],
];
const QUARTERLIGHT: Vtx[] = [
  [-0.472, 0.702, 0.012],
  [-0.128, 1.148, 0.006],
  [-0.121, 1.148, 0.004],
  [-0.189, 0.702, 0.012],
];
const DOOR_GLASS: Vtx[] = [
  [-0.159, 0.704, 0.012],
  [-0.088, 1.183, 0.012],
  [0.609, 1.183, 0.022],
  [0.542, 0.71, 0.022],
];
const QUARTER_FRAME: Vtx[] = [
  [0.65, 0.69, 0.012],
  [0.702, 1.21, 0.012],
  [1.69, 1.21, 0.012],
  [1.947, 0.713, 0.012],
];
const QUARTER_GLASS: Vtx[] = [
  [0.676, 0.722, 0.014],
  [0.721, 1.183, 0.014],
  [1.652, 1.178, 0.024],
  [1.888, 0.733, 0.018],
];

function sideGlass(b: VehicleBuilder, s: number): void {
  const frames: [Vtx[], Vtx[][]][] = [
    [DOOR_FRAME, [QUARTERLIGHT, DOOR_GLASS]],
    [QUARTER_FRAME, [QUARTER_GLASS]],
  ];
  for (const [frame, panes] of frames) {
    const edge = rounded(frame),
      holes = panes.map((p) => rounded(p));
    b.tag = Z.Sides;
    sheet(b, s, edge, S.glazing(s, 0.003), C.rubber, M.Rubber, holes, 0.25);
    lining(b, s, edge, S.glazing(s, 0.003), 0.028, C.pillar, M.Rubber, holes, 0.4);
    for (const pane of holes) {
      b.tag = Z.Sides;
      const ring = [...pane, pane[0]];
      const face = S.glazing(s, 0.003);
      well(b, lay(ring, face), lay(ring, behind(face, s, 0.0285)), C.rubber, M.Rubber);
      b.tag = Z.Glass;
      sheet(b, s, pane, S.glazing(s, 0.014), C.glass, M.Glass, [], 0.4);
    }
  }
  b.tag = Z.Sides;
  // The slim painted post between the door and the rear window.
  const post = rounded([
    [0.57, 0.683],
    [0.649, 1.215],
    [0.702, 1.215],
    [0.65, 0.688],
  ]);
  sheet(b, s, post, S.glazing(s), C.paint, M.Paint, [], 0.2);
  const cover: Line = [
    [0.555, 0.68],
    [0.634, 1.215],
    [0.717, 1.215],
    [0.665, 0.68],
  ];
  lining(b, s, cover, S.glazing(s), 0.034, C.pillar, M.Fabric);
  gap(b, [S.glazing(s)(0.574, 0.7), S.glazing(s)(0.648, 1.2)], Z.Sides, 0.0025);
  // Bright divider between the rear window's sliding panes, their lower rail and their catch.
  const pane = S.glazing(s, 0.009);
  b.rod(pane(1.302, 0.725), pane(1.207, 1.182), 0.006, C.chrome, M.Metal, Z.Sides);
  b.rod(pane(1.302, 0.7245), pane(1.89, 0.7325), 0.005, C.chrome, M.Metal, Z.Sides);
  b.rod(pane(0.73, 0.775), pane(0.745, 0.76), 0.008, C.chrome, M.Metal, Z.Sides);
}

/** The broad rear pillar, black, rolled round to the tailgate, with the air vent at its foot. */
function rearPillar(b: VehicleBuilder, s: number): void {
  const levels = [0.7, 0.75, 0.85, 0.95, 1.05, 1.15, 1.215];
  const row = (y: number, depth = 0) => {
    const z = S.gateAt(y),
      edge = mix(0.7, 0.638, (y - 0.711) / 0.483),
      corner = S.glassAt(y, z),
      window = 1.945 - 0.517 * (y - 0.713);
    return [
      v(edge - 0.004, y, z),
      v(mix(edge, corner, 0.75), y, z),
      ...[0.012, 0.03, 0.06, 0.1, 0.16, 0.24].map((f) => v(S.glassAt(y, z - f), y, z - f)),
      v(S.glassAt(y, window), y, window),
    ].map((p, i) => v(s * (p.x - (i > 1 ? depth : 0)), y, p.z - (i < 2 ? depth : 0)));
  };
  b.tag = Z.Rear;
  quilt(
    b,
    levels.map((y) => row(y)),
    s,
    C.pillar,
    M.Rubber,
  );
  quilt(
    b,
    levels.map((y) => row(y, 0.03)),
    -s,
    C.pillar,
    M.Fabric,
  );
  const at = S.glazing(s, -0.0015);
  const vent = rounded([
    [2.246, 0.739, 0.006],
    [1.98, 0.737, 0.006],
    [1.944, 0.819, 0.006],
    [2.194, 0.821, 0.006],
  ]);
  sheet(b, s, vent, at, C.grille, M.Rubber, [], 0.09);
  b.chain(
    [...vent, vent[0]].map(([z, y]) => at(z, y)),
    0.003,
    C.bar,
    M.Rubber,
    Z.Rear,
  );
  for (let i = 1; i < 7; i++) {
    const y = 0.738 + i * 0.0118,
      t = i / 7;
    b.chain(
      [0, 0.5, 1].map((k) => at(mix(mix(2.238, 2.19, t), mix(1.984, 1.95, t), k), y)),
      0.0024,
      C.bar,
      M.Rubber,
      Z.Rear,
    );
  }
}

// --- Sides ----------------------------------------------------------------------------------

/** The fuel filler's recess, on the right-hand side only. */
const FILLER: Line = [
  [2.1, 0.268],
  [1.905, 0.268],
  [1.9, 0.503],
  [2.095, 0.506],
];

function side(b: VehicleBuilder, s: number): void {
  const band = S.band(s),
    flank = S.flank(s),
    skirt = S.skirt(s);
  // The front wing, then the door and rear quarter in one: above the crease, and below it.
  for (const wing of [true, false]) {
    const [from, to] = wing ? [S.LAMPS, S.DOOR] : [S.DOOR, S.CORNER];
    const arch = wing ? S.FRONT_ARCH : S.REAR_ARCH,
      opening = wing ? S.FRONT_OPENING : S.REAR_OPENING;
    const last = arch.length - 1;
    const crease: Line = [
      ...along(from, arch[0][0], S.crease).slice(0, -1),
      ...arch,
      ...along(arch[last][0], to, S.crease).slice(1),
    ];
    b.tag = wing ? Z.Front : Z.Sides;
    const pocket = !wing && s > 0;
    sheet(
      b,
      s,
      [...crease, ...along(to, from, (z) => S.waist(z) - 0.002)],
      flank,
      C.paint,
      M.Paint,
      pocket ? [FILLER] : [],
      0.075,
    );
    const lower = shifted(crease, -0.005);
    press(b, [crease.map((p) => flank(...p)), lower.map((p) => skirt(...p))], v(s, 0, 0), C.paint);
    const hem = opening.length - 1;
    const foot: Line = wing
      ? [...along(from, opening[0][0], S.FRONT_LOW).slice(0, -1), ...opening, [S.DOOR, S.DOOR_LOW]]
      : [
          [S.DOOR, S.DOOR_LOW],
          ...along(S.DOOR, opening[0][0], () => S.DOOR_LOW, 0.12).slice(1, -1),
          ...opening,
          ...along(opening[hem][0], to, S.REAR_LOW).slice(1),
        ];
    lower[0][0] = from;
    lower[lower.length - 1][0] = to;
    sheet(b, s, [...foot, ...lower.reverse()], skirt, C.paint, M.Paint, [], 0.075);
    // The opening's edge is folded in towards the wheel.
    const rim = opening.map((p) => skirt(...p)),
      middle = v(s * 0.8, 0.05, wing ? -S.AXLE : S.AXLE);
    for (let i = 1; i < rim.length; i++) {
      const pair = rim.slice(i - 1, i + 1);
      press(
        b,
        [pair, pair.map((p) => v(p.x - s * 0.026, p.y, p.z))],
        middle.clone().sub(pair[0]).setX(0),
        C.paint,
      );
    }
    // Black wheel housings inside the wings.
    const [z0, z1] = wing ? [-1.78, -0.7] : [0.7, 1.84];
    extrudeX(
      b,
      sideShape([
        [z0, 0.462],
        [z1, 0.462],
        ...(wing ? ([[z1, S.DOOR_LOW]] as Vtx[]) : ([[z1, 0.06]] as Vtx[])),
        ...opening
          .filter((_, i) => i % 4 === 0 || i === hem)
          .map(([z, y]): Vtx => [z, y + 0.004])
          .reverse(),
        ...(wing ? ([[z0, 0.09]] as Vtx[]) : ([[z0, S.DOOR_LOW]] as Vtx[])),
      ]),
      s > 0 ? (wing ? 0.3 : 0.374) : wing ? -0.79 : -0.83,
      s > 0 ? (wing ? 0.79 : 0.83) : wing ? -0.3 : -0.374,
      C.well,
      M.Rubber,
      Z.Trim,
      0.01,
      [[wing ? -S.AXLE : S.AXLE, -0.12]],
    );
  }
  b.block(s * 0.296, 0.145, -S.AXLE, 0.02, 0.47, 1.0, C.well, M.Rubber, Z.Trim);
  b.block(s * 0.384, 0.28, S.AXLE, 0.02, 0.37, 1.15, C.well, M.Rubber, Z.Trim);

  // The band over the waist line leans in to a rounded shoulder, with a narrow ledge under the glass.
  b.tag = Z.Sides;
  const levels = [1, 0.96, 0.91, 0.84, 0.74, 0.6, 0.42, 0.2, 0];
  const stations = [
    ...along(-0.888, S.DOOR, () => 0, 0.05).slice(0, -1),
    ...along(S.DOOR, S.CORNER, () => 0, 0.075),
  ].map((p) => p[0]);
  const bent = levels.map((t) =>
    stations.map((z, i) => {
      const at = i ? z : mix(-0.888, S.BONNET, t);
      return band(at, mix(S.waist(at) + 0.002, S.belt(at), t));
    }),
  );
  quilt(b, bent, s, C.paint);
  const ledge = stations.filter((z) => z >= S.DOOR);
  press(
    b,
    [
      ledge.map((z) => band(z, S.belt(z))),
      ledge.map((z) => v(s * (S.glassAt(0.69, z) - 0.006), S.belt(z) + 0.003, z)),
    ],
    up,
    C.paint,
  );
  // The waist line: a dark gap over the door, a pressed line along the quarter.
  gap(
    b,
    along(S.DOOR, S.CORNER, S.waist).map(([z, y]) => v(s * S.width(z), y, z)),
    Z.Sides,
    0.0028,
  );

  // Shut lines. The door's back edge curves in to the window post.
  const shut = (points: Line) =>
    gap(
      b,
      dense(points, 0.05).map(([z, y]) => v(s * (S.sideAt(y, z) + 0.0006), y, z)),
    );
  shut([
    [S.DOOR, S.DOOR_LOW],
    [S.DOOR, 0.6],
    [-0.538, S.belt(-0.538)],
  ]);
  shut([
    [0.622, S.DOOR_LOW],
    [S.DOOR_BACK, 0.24],
    [S.DOOR_BACK, 0.56],
    [0.604, 0.62],
    [0.589, 0.66],
    [0.575, S.belt(0.575)],
  ]);
  // The upright door handle set in the back edge of the door, and the lock over it.
  b.tag = Z.Sides;
  sheet(
    b,
    s,
    [
      [0.572, 0.243],
      [0.609, 0.244],
      [0.609, 0.49],
      [0.572, 0.489],
    ],
    (z, y) => flank(z, y).add(v(s * 0.004, 0, 0)),
    C.pillar,
    M.Rubber,
  );
  b.block(s * (S.width(0.59) + 0.003), 0.366, 0.574, 0.01, 0.244, 0.006, C.bar, M.Metal, Z.Sides);
  const lock = band(0.516, 0.549);
  b.rod(lock, lock.clone().add(v(s * 0.005, 0, 0)), 0.013, C.chrome, M.Metal, Z.Sides);
  b.rod(lock, lock.clone().add(v(s * 0.0065, 0, 0)), 0.007, C.bar, M.Metal, Z.Sides);
  // Door hinges, outside the body as on the car.
  for (const y of [0.532, 0.152])
    b.block(
      s * (S.sideAt(y, -0.56) + 0.005),
      y,
      -0.558,
      0.014,
      0.052,
      0.02,
      C.paint,
      M.Paint,
      Z.Sides,
      0.004,
    );
  // The badge ahead of the door.
  b.push()
    .translate(s * (S.sideAt(0.53, -0.726) + 0.004), 0.53, -0.726)
    .rotate(0, s * (Math.PI / 2 - 0.02), 0);
  b.block(0, 0, 0, 0.236, 0.034, 0.008, C.chrome, M.Metal, Z.Front, 0.004);
  print(b, 'wing', 0, 0, 0.0055, 0.228, 0.029, Z.Front);
  b.pop();
  // A narrow coach line under the waist, broken at the door.
  for (const [from, to] of [
    [S.LAMPS + 0.004, S.DOOR - 0.008],
    [S.DOOR + 0.008, 0.568],
    [S.DOOR_BACK + 0.006, S.CORNER - 0.004],
  ])
    for (const [top, low, color] of [
      [0.014, 0.024, C.roof],
      [0.029, 0.032, C.argent],
    ] as const) {
      b.tag = from < S.DOOR ? Z.Front : Z.Sides;
      const line = along(from, to, S.waist, 0.12);
      const stripe = [top, low].map((d) => line.map(([z, y]) => flank(z, y - d).add(v(s * 0.0012, 0, 0))));
      quilt(b, stripe, s, color);
    }

  // The inside of the doors, and of the rear quarters over the wheel housings.
  b.tag = Z.Trim;
  for (const [from, to, floor] of [
    [-0.62, 0.76, 0.12],
    [0.74, S.CORNER, 0.45],
  ]) {
    const line = along(from, to, S.belt, 0.2);
    const inner = [floor, 0.5, 0.6, 1].map((y) =>
      line.map(([z, top]) => v(s * (S.sideAt(Math.min(y, top), z) - 0.03), Math.min(y, top), z)),
    );
    quilt(b, inner, s, C.trim, M.Rubber);
  }

  if (s > 0) filler(b);
  // Black sills, and mud flaps behind the wheels.
  b.block(s * 0.775, -0.03, 0, 0.05, 0.05, 1.66, C.pillar, M.Rubber, Z.Sides, 0.012);
  for (const [z, top, height] of [
    [-0.785, -0.012, 0.23],
    [1.79, 0.0, 0.26],
  ]) {
    b.block(s * 0.735, top - height / 2, z, 0.206, height, 0.012, C.rubber, M.Rubber, Z.Trim, 0.003);
    b.block(s * 0.735, top - 0.01, z + 0.012, 0.19, 0.03, 0.014, C.bar, M.Metal, Z.Trim, 0.003);
  }
  // Door-mounted mirror on a short arm.
  const foot = band(-0.44, 0.645);
  b.block(foot.x + s * 0.006, foot.y, foot.z, 0.02, 0.05, 0.075, C.rubber, M.Rubber, Z.Sides, 0.008);
  const reach = (x: number, y: number, z: number) => ({ x: foot.x + s * x, y, z });
  stalk(
    b,
    [reach(0.012, 0.655, -0.44), reach(0.075, 0.72, -0.43), reach(0.105, 0.76, -0.41)],
    0.009,
    C.rubber,
  );
  mirrorHead(b, s, reach(0.13, 0.805, -0.4), 0.175, 0.14, 0.05, C.rubber);
}

/** The recess slopes in from the tail lamp to a step at its front, with the cap at the bottom. */
function filler(b: VehicleBuilder): void {
  const flank = S.flank(1);
  const deep = ([z, y]: Line[number]) => flank(z, y).add(v(-0.036 * ease(-z, -2.09, -1.96), 0, 0));
  b.tag = Z.Sides;
  const levels = [0, 0.3, 0.55, 0.8, 1];
  const row = (k: number) =>
    levels.map((t): [number, number] => [
      mix(mix(2.1, 2.095, k), mix(1.905, 1.9, k), t),
      mix(mix(0.268, 0.268, t), mix(0.506, 0.503, t), k),
    ]);
  const rows = [1, 0.5, 0].map(row);
  quilt(
    b,
    rows.map((r) => r.map(deep)),
    -1,
    C.paint,
  );
  for (const [r, out] of [
    [rows[0], down],
    [rows[2], up],
  ] as const)
    press(b, [r.map((p) => flank(...p)), r.map(deep)], out, C.paint);
  const step = rows.map((r) => r[4]);
  press(b, [step.map((p) => flank(...p)), step.map(deep)], v(0, 0, 1), C.paint);
  b.block(0.846, 0.315, 1.945, 0.034, 0.07, 0.062, C.rubber, M.Rubber, Z.Sides, 0.012);
}

// --- Rear -----------------------------------------------------------------------------------

/** Half-width of the tailgate; the corners with the lamps stay on the body. */
const GATE = 0.7;
const GATE_LOW = 0.245;

function rear(b: VehicleBuilder): void {
  const plan = curve(S.TAIL_PLAN);
  const gate = [...even(plan.filter(([x]) => x < GATE - 0.004).concat([[GATE, 2.373]]), 7)];
  const corner = even([[GATE, 2.373], ...plan.filter(([x]) => x > GATE + 0.004)], 20);
  const round = (i: number) => ease(i / 20, 0.15, 0.85);
  for (const s of sides) {
    // One pressing at a time: the painted band over the lamps, then the face below it.
    for (const [part, lean, sunk] of [
      [gate, () => 0.063, () => 0.021],
      [corner, (i: number) => mix(0.063, 0.046, round(i)), (i: number) => mix(0.021, 0.005, round(i))],
    ] as [Line, (i: number) => number, (i: number) => number][]) {
      const tail = part === gate;
      const at = (y: (z: number) => number, back: (i: number, y: number) => number) =>
        part.map(([, z], i) => upright(part, s, y(z), -back(i, y(z)))[i]);
      b.tag = Z.Rear;
      const band = [1, 0.96, 0.91, 0.84, 0.74, 0.6, 0.42, 0.2, 0].map((t) =>
        at(
          (z) => mix(S.waist(z) + 0.002, S.belt(z), t),
          (i) => lean(i) * S.roll(t),
        ),
      );
      quilt(b, band, -s, C.paint, M.Paint, tail);
      const top = at((z) => S.waist(z) - 0.002, sunk);
      press(b, [band[8], top], down, C.paint);
      if (tail) {
        const low = at(
          () => GATE_LOW,
          (i) => sunk(i) + 0.006,
        );
        quilt(b, [top, low], -s, C.paint, M.Paint, true);
        press(b, [low, low.map((p) => p.clone().add(v(0, 0, -0.05)))], down, C.paint);
      } else {
        const fold = at(S.crease, sunk);
        quilt(b, [top, fold], -s, C.paint);
        const skirt = [0, 0.25, 0.5, 0.75, 1].map((t) =>
          at(
            (z) => mix(S.crease(z) - 0.005, S.REAR_LOW(z), t),
            (i, y) => sunk(i) - 0.0095 + S.curl(S.crease(part[i][1]) - y),
          ),
        );
        quilt(b, [fold, skirt[0]], -s, C.paint);
        quilt(b, skirt, -s, C.paint);
        // The ledge round the foot of the pillar.
        const foot = even(
          [
            [GATE, 2.309],
            [0.755, 2.307],
            [0.773, 2.29],
            [0.784, 2.24],
            [0.795, S.CORNER],
          ],
          20,
        );
        press(b, [band[0], foot.map(([x, z]) => v(s * x, 0.716, z))], up, C.paint);
      }
    }
    // The gaps beside the tailgate.
    for (const points of [
      [1, 0.97, 0.93, 0.87, 0.8, 0.7, 0.55, 0.35, 0.15, 0].map((t) =>
        v(s * GATE, mix(S.waist(2.373) + 0.002, S.belt(2.373), t), 2.373 - 0.063 * S.roll(t)),
      ),
      [v(s * GATE, 0.518, 2.353), v(s * GATE, GATE_LOW, 2.347)],
    ])
      gap(b, points, Z.Rear);

    // Tail lamps: amber, clear and red on the back, and red round the corner.
    const lamp = corner.map(([x, z], i) => {
      const [nx, nz] = shifted(corner, -1)[i];
      const d = mix(0.021, 0.005, round(i));
      return { x, z, nx: nx - x, nz: nz - z, d };
    });
    const wrap = (from: number, to: number, y: number, out: number) =>
      lamp.slice(from, to + 1).map((p) => v(s * (p.x + p.nx * (p.d - out)), y, p.z + p.nz * (p.d - out)));
    const split = lamp.findIndex((p) => p.x > 0.822),
      end = lamp.findIndex((p) => p.z < 2.225);
    b.tag = Z.Rear;
    quilt(
      b,
      [
        wrap(0, end, 0.508, 0),
        wrap(0, end, 0.505, 0.008),
        wrap(0, end, 0.271, 0.008),
        wrap(0, end, 0.268, 0),
      ],
      -s,
      C.rubber,
      M.Rubber,
    );
    for (const [from, to, top, low, color, slot] of [
      [1, split, 0.498, 0.403, C.amber, M.Amber],
      [1, split, 0.4, 0.36, C.lamp, M.Lamp],
      [1, split, 0.357, 0.279, C.red, M.Red],
      [split, end - 1, 0.498, 0.279, C.red, M.Red],
    ] as const)
      quilt(
        b,
        [
          wrap(from, to, top, 0.008),
          wrap(from, to, top - 0.004, 0.015),
          wrap(from, to, low + 0.004, 0.015),
          wrap(from, to, low, 0.008),
        ],
        -s,
        color,
        slot,
      );
    for (const i of [3, 5, 7, 9]) {
      if (i >= split) continue;
      const [a] = wrap(i, i, 0.492, 0.0155),
        [c] = wrap(i, i, 0.41, 0.0155);
      b.rod(a, c, 0.0016, C.amber.clone().multiplyScalar(0.72), M.Amber, Z.Rear);
    }
  }
  for (const s of sides) {
    b.tag = Z.Trim;
    const inner = [
      [0.15, 0.05],
      [0.5, 0.05],
      [0.62, 0.07],
      [0.712, 0.1],
    ].map(([y, back]) => upright(plan, s, y, -back));
    quilt(b, inner, s, C.trim, M.Rubber);
  }
  tailgate(b);
  bumper(b);
}

/** The glass upper tailgate, leaning forward in its black frame, and what is fixed to the lower one. */
function tailgate(b: VehicleBuilder): void {
  const slope = v(0, 0.483, -0.3).normalize(),
    out = v(0, 0.3, 0.483).normalize(),
    height = Math.hypot(0.483, 0.3);
  b.push(new THREE.Matrix4().makeBasis(v(1, 0, 0), slope, out).setPosition(0, 0.711, 2.308));
  const frame: Vtx[] = [
    [-0.7, 0.002, 0.02],
    [0.7, 0.002, 0.02],
    [0.636, height + 0.012, 0.02],
    [-0.636, height + 0.012, 0.02],
  ];
  const pane: Vtx[] = [
    [-0.643, 0.042, 0.03],
    [0.643, 0.042, 0.03],
    [0.6, height - 0.028, 0.03],
    [-0.6, height - 0.028, 0.03],
  ];
  const surround = new THREE.Shape(round(frame));
  surround.holes.push(new THREE.Path(round(pane)));
  extrudeZ(b, surround, -0.03, 0.006, C.pillar, M.Rubber, Z.Rear, 0.005);
  b.slot = M.Glass;
  b.tag = Z.Glass;
  b.push().translate(0, 0, -0.012);
  b.geometry(new THREE.ShapeGeometry(new THREE.Shape(round(inset(pane, -0.01)))), C.glass);
  b.pop();
  // Its wiper hangs from the top rail; hinges under the roof and the handle at its foot.
  b.rod(v(-0.07, height - 0.02, -0.01), v(-0.07, height - 0.02, 0.02), 0.02, C.rubber, M.Rubber, Z.Rear);
  b.rod(v(-0.07, height - 0.02, 0.014), v(0.25, 0.25, 0.008), 0.009, C.bar, M.Metal, Z.Rear);
  b.rod(v(0.055, 0.33, -0.003), v(0.44, 0.17, -0.003), 0.008, C.rubber, M.Rubber, Z.Rear);
  for (const x of [-0.48, 0.48])
    b.block(x, height - 0.006, 0.012, 0.1, 0.034, 0.02, C.bar, M.Metal, Z.Rear, 0.006);
  b.block(0, 0.022, 0.014, 0.24, 0.034, 0.03, C.pillar, M.Rubber, Z.Rear, 0.008);
  b.rod(v(0, 0.022, 0.026), v(0, 0.022, 0.033), 0.01, C.chrome, M.Metal, Z.Rear);
  b.pop();

  // Letters across the band.
  printOn(b, 'name', Z.Rear, (u, t) => {
    const y = 0.57 + 0.05 * t;
    return v(0.89 * (u - 0.5), y, 2.3845 - 0.063 * S.roll((y - 0.524) / 0.189));
  });
  // The hinged plate carrier with its two lamps, the model badge and the lift strap's latch.
  const face = 2.362;
  const carrier = rounded([
    [-0.25, 0.312, 0.008],
    [0.29, 0.312, 0.008],
    [0.29, 0.448, 0.008],
    [0.258, 0.448, 0.005],
    [0.258, 0.514, 0.004],
    [0.132, 0.514, 0.004],
    [0.132, 0.452, 0.004],
    [-0.092, 0.452, 0.004],
    [-0.092, 0.514, 0.004],
    [-0.218, 0.514, 0.004],
    [-0.218, 0.448, 0.005],
    [-0.25, 0.448, 0.008],
  ]);
  b.tag = Z.Rear;
  const flat = carrier.map(([x, y]): [number, number] => [-x, y]);
  sheet(b, 1, flat, (x, y) => v(-x, y, face + 0.003), C.paint, M.Paint, [], 0.3);
  const rim = closed(carrier);
  b.chain(
    rim.map(([x, y]) => v(x, y, face - 0.0005)),
    0.0035,
    C.paint,
    M.Paint,
    Z.Rear,
  );
  b.chain(
    rim.map(([x, y]) => v(x, y, face - 0.0095)),
    0.0055,
    C.rubber,
    M.Rubber,
    Z.Rear,
  );
  rangiePlate(b, 0.02, 0.375, face + 0.014, 1);
  for (const x of [-0.17, 0.21])
    b.block(x, 0.482, face + 0.02, 0.05, 0.036, 0.05, C.bar, M.Metal, Z.Rear, 0.01);
  b.block(0.02, 0.497, face + 0.012, 0.11, 0.022, 0.03, C.pillar, M.Rubber, Z.Rear, 0.006);
  b.block(0.545, 0.31, face - 0.008, 0.155, 0.059, 0.008, C.chrome, M.Metal, Z.Rear, 0.004);
  print(b, 'engine', 0.545, 0.31, face - 0.002, 0.148, 0.053, Z.Rear);
}

/** A flat-topped steel beam standing off the tailgate, with a separate sleeve round each corner. */
function bumper(b: VehicleBuilder): void {
  b.block(0, 0.18, 2.326, 1.46, 0.14, 0.03, C.rubber, M.Rubber, Z.Rear);
  const beam: Line = [
    [0, 2.421],
    [0.25, 2.421],
    [0.5, 2.4205],
    [0.645, 2.42],
  ];
  // The sleeve: a straight face, a slanted corner, and a short return along the side.
  const sleeve: Line = [
    [0.632, 2.425],
    [0.758, 2.424],
    [0.772, 2.419],
    [0.838, 2.366],
    [0.848, 2.352],
    [0.853, 2.27],
  ];
  const section = (top: number, foot: number, grow: number): Line => [
    [top, -0.078],
    [top + 0.003, -0.034],
    [top, -0.014],
    [top - 0.008, -0.004],
    [top - 0.02, 0],
    [foot + 0.026, 0],
    [foot + 0.012, -0.005],
    [foot, -0.02],
    [foot, -0.05 - grow],
  ];
  b.tag = Z.Rear;
  for (const s of sides) {
    const wrap = (plan: Line, shape: Line) => shape.map(([y, out]) => upright(plan, s, y, out));
    quilt(b, wrap(beam, section(0.216, 0.127, 0)), -s, C.pillar, M.Metal, true);
    const cover = wrap(sleeve, section(0.226, 0.115, 0.02));
    quilt(b, cover, -s, C.pillar, M.Metal);
    // Close both ends of the sleeve.
    for (const [i, face] of [
      [0, v(-s, 0, 0)],
      [sleeve.length - 1, v(0, 0, -1)],
    ] as const) {
      const cap = cover.map((r) => r[i]);
      const middle = cap[0].clone().lerp(cap[cap.length - 1], 0.5);
      press(b, [cap, cap.map(() => middle)], face, C.pillar, M.Metal);
    }
  }
}

// --- Roof -----------------------------------------------------------------------------------

/** A separate domed panel that overhangs the windows all round, with a rolled edge. */
function roof(b: VehicleBuilder): void {
  const shares = [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.72, 0.81, 0.88, 0.935, 0.975, 1];
  const near = [0, 0.006, 0.018, 0.04, 0.075, 0.13, 0.22, 0.36, 0.55, 0.78, 1];
  const r = 0.045;
  const place = (f: number, t: number, late: boolean) => {
    // `t` metres in from the front or the back edge; the corners are rounded in plan.
    const cut = t < r ? r - Math.sqrt(r * r - (r - t) ** 2) : 0;
    let x = 0,
      z = 0;
    for (let i = 0; i < 4; i++) {
      z = late ? S.ROOF_BACK - t : S.roofFront(x) + t;
      x = f * (S.roofSide(z) - cut);
    }
    return { x, z };
  };
  for (const s of sides) {
    b.tag = Z.Roof;
    const rows = [
      ...near.map((t) => shares.map((f) => place(f, t, false))),
      ...[...near].reverse().map((t) => shares.map((f) => place(f, t, true))),
    ];
    quilt(
      b,
      rows.map((row) => row.map(({ x, z }) => v(s * x, S.roofLip(z) + S.roofTop(x, z), z))),
      -s,
      C.roof,
      M.Paint,
      true,
    );
    const last = shares.length - 1;
    const edge = [
      ...rows[0],
      ...rows.slice(1, -1).map((row) => row[last]),
      ...[...rows[rows.length - 1]].reverse(),
    ];
    const ring: Line = edge.map(({ x, z }) => [x, z]);
    const at = (y: number, out: number) => {
      const moved = shifted(ring, -out);
      return ring.map(([, z], i) => v(s * Math.max(0, moved[i][0]), S.roofLip(z) + y, moved[i][1]));
    };
    const top = ring.map(([x, z]) => v(s * x, S.roofLip(z) + S.roofTop(x, z), z));
    quilt(b, [top, at(0.014, 0.004), at(0.003, 0.004), at(0, 0.001)], s, C.roof);
    press(b, [at(0, 0.001), at(0.006, -0.06)], down, C.pillar, M.Rubber);
  }
}

/** The two-door Range Rover with its bull bar, gutter rack, second spare and cabin. */
export function buildRangieBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  bonnet(b);
  scuttle(b);
  front(b);
  windscreen(b);
  for (const s of sides) {
    side(b, s);
    sideGlass(b, s);
    rearPillar(b, s);
  }
  rear(b);
  roof(b);
  addRangieInterior(b);
  addRangieGear(b, tuning, wheel);
  return cleanGeometry(b.build());
}
