import * as THREE from 'three';
import { press } from './bodyPanels';
import { fj40Colors as C, printOn } from './fj40Paint';
import * as S from './fj40Shape';
import {
  dense,
  lay,
  quilt,
  rounded,
  sheet,
  shifted,
  through,
  well,
  closed,
  type Line,
  type Surface,
} from './measuredPanels';
import { BodyZone as Z, VehicleMaterial as M, type VehicleBuilder } from './vehicleGeometry';

// The front of the FJ40: cowl, bonnet, engine bay sides, front panel with its oval lamp surround,
// and the separate bolted-on guards.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const down = v(0, -1, 0);
export const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** A dark gap between two panels, drawn just proud of them. */
export const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.0026) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);
/** Points [distance round the body, height] between two places along the car. */
export const along = (from: number, to: number, f: (z: number) => number, step = 0.05): Line =>
  steps(Math.max(1, Math.ceil(Math.abs(to - from) / step))).map((t) => {
    const z = mix(from, to, t);
    return [S.uAt(z), f(z)];
  });
const guardTop = through(S.GUARD.slice(1, 11));

/** A round-headed bolt standing off a surface. */
export function bolt(
  b: VehicleBuilder,
  at: V,
  out: V,
  r = 0.0062,
  colour = C.paint,
  slot: number = M.Paint,
): void {
  b.rod(
    at.clone().addScaledVector(out, -0.004),
    at.clone().addScaledVector(out, r * 0.7),
    r,
    colour,
    slot as typeof b.slot,
    Z.Sides,
  );
}

// --- Cowl and bonnet ------------------------------------------------------------------------------

function cowl(b: VehicleBuilder): void {
  const rows = [S.BONNET + 0.004, -0.395, -0.365, -0.335, -0.31, -0.29, -0.27, -0.25, -0.2235];
  b.tag = Z.Front;
  for (const s of sides) {
    quilt(
      b,
      rows.map((z) =>
        S.ACROSS.map((t) => {
          const p = S.bonnetAt(t, z);
          return v(s * p.x, p.y, z);
        }),
      ),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    // The side of the cowl, down to the sill behind the guard.
    const foot = shifted(S.GUARD.slice(10), 0.02).map(([z, y]): [number, number] => [
      S.uAt(z),
      Math.max(S.SILL, y),
    ]);
    sheet(
      b,
      s,
      [
        ...along(S.APRON + 0.003, S.DOOR - 0.004, () => S.BONNET_SEAM + 0.002),
        [S.uAt(S.DOOR - 0.004), S.SILL],
        ...foot.reverse(),
        [S.uAt(S.APRON + 0.003), 0.43],
      ],
      S.skin(s),
      C.paint,
      M.Paint,
      [],
      0.05,
    );
    // Eight pressed louvres let the heat out behind the guard.
    for (let i = 0; i < 8; i++) {
      const y = 0.436 + i * 0.0168,
        at = (z: number, dy: number, out: number) => S.skin(s, out)(S.uAt(z), y + dy);
      const run = steps(6).map((t) => mix(-0.62, -0.5, t));
      b.tag = Z.Sides;
      const end = (z: number) => Math.min(1, Math.min(z + 0.62, -0.5 - z) / 0.012);
      quilt(
        b,
        [
          [0.0075, 0],
          [0.003, 0.0045],
          [-0.003, 0.0085],
        ].map(([dy, out]) => run.map((z) => at(z, dy, 0.0004 + out * end(z)))),
        s,
        C.paint,
      );
      quilt(
        b,
        [
          [-0.003, 0.0085],
          [-0.0062, 0.0012],
        ].map(([dy, out]) => run.map((z) => at(z, dy, out * end(z) + 0.0004))),
        s,
        C.rubber,
        M.Rubber,
      );
    }
    // The fresh-air flap, a shallow tray with one corner cut away.
    const flap = rounded([
      [-0.302, 0.492, 0.02],
      [-0.442, 0.492, 0.02],
      [-0.442, 0.374, 0.02],
      [-0.33, 0.302, 0.02],
      [-0.302, 0.325, 0.012],
    ]);
    gap(
      b,
      lay(
        closed(flap).map(([z, y]) => [S.uAt(z), y]),
        S.skin(s, 0.0005),
      ),
      Z.Sides,
      0.0022,
    );
    gap(
      b,
      lay(
        dense(
          [
            [S.uAt(S.APRON), S.BONNET_SEAM],
            [S.uAt(S.APRON), 0.44],
          ],
          0.06,
        ),
        S.skin(s),
      ),
      Z.Front,
    );
  }
}

/** Closer together where the intake's ends slope up to its top edge. */
const NOSE_ACROSS = [...S.ACROSS, 0.24, 0.26, 0.3, 0.32, 0.36, 0.375, 0.41].sort((a, c) => a - c);

function bonnet(b: VehicleBuilder): void {
  const run = [0, 0.02, 0.05, 0.1, 0.18, 0.3, 0.42, 0.55, 0.68, 0.8, 0.9, 0.96, 1];
  /** The front edge is bowed: its middle leads the corners. */
  const lead = (t: number) => mix(-1.519, -1.503, ease(t, 0.55, 1));
  /** 1 over the air intake under the raised middle, falling to 0 along its sloping ends. */
  const open = (t: number) => 1 - ease(S.bonnetAt(t, -1.48).x, S.INTAKE.x - 0.055, S.INTAKE.x + 0.03);
  const soft = (t: number) => mix(mix(0.03, 0.04, ease(t, 0.75, 1)), 0.013, open(t));
  const point = (t: number, q: number) => S.bonnetAt(t, mix(lead(t) + soft(t), S.BONNET - 0.003, q));
  const lip = (t: number) => {
    const low = mix(0.6405, S.BONNET_SEAM, ease(t, 0.8, 1));
    return mix(low, point(t, 0).y - 0.024, open(t));
  };
  /** Rolls over the front edge by angle, then drops to the lip and turns under. */
  const front = (t: number, turn: number, down = 0, under = 0) => {
    const p = point(t, 0),
      r = soft(t),
      a = turn * (Math.PI / 2),
      fall = Math.min(r, Math.max(0, p.y - lip(t)));
    const y = p.y - fall * (1 - Math.cos(a));
    return v(
      p.x - 0.004 * Math.sin(a) * ease(t, 0.6, 1),
      mix(y, lip(t), down) + under * 0.2,
      p.z - r * Math.sin(a) + under,
    );
  };
  b.tag = Z.Front;
  for (const s of sides) {
    const m = (p: V) => v(s * p.x, p.y, p.z);
    const rows = [
      NOSE_ACROSS.map((t) => front(t, 1, 1)),
      NOSE_ACROSS.map((t) => front(t, 1, 0.5)),
      ...[1, 0.8, 0.6, 0.4, 0.2].map((turn) => NOSE_ACROSS.map((t) => front(t, turn))),
      ...run.map((q) => NOSE_ACROSS.map((t) => point(t, q))),
    ];
    quilt(
      b,
      rows.map((row) => row.map(m)),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    // Its turned-under edge, in shadow.
    quilt(
      b,
      [NOSE_ACROSS.map((t) => m(front(t, 1, 1))), NOSE_ACROSS.map((t) => m(front(t, 1, 1, 0.03)))],
      s,
      C.under,
    );
    // Shut lines: along the side, across the back and over the front panel.
    gap(
      b,
      run.map((q) => m(point(1, q))).map((p) => v(p.x + s * 0.0004, p.y - 0.002, p.z)),
      Z.Front,
      0.003,
    );
    gap(
      b,
      S.ACROSS.map((t) => m(S.bonnetAt(t, S.BONNET, 0.0006))),
      Z.Front,
      0.0028,
    );
    gap(
      b,
      NOSE_ACROSS.filter((t) => open(t) < 0.05).map((t) => m(front(t, 1, 1))),
      Z.Front,
      0.0028,
    );
    // Nine louvres across each shoulder.
    for (let i = 0; i < 9; i++) {
      const z = -0.6 - i * 0.0255,
        inner = mix(0.44, 0.415, i / 8);
      const path = steps(6).map((q) => {
        const x = mix(inner, inner + 0.115, q);
        return { x, y: S.bonnetY(x, z), rise: Math.min(1, Math.min(q, 1 - q) / 0.12) };
      });
      const row = (dz: number, up: number) =>
        path.map(({ x, y, rise }) => v(s * x, y + 0.0004 + up * rise, z + dz));
      b.tag = Z.Front;
      quilt(b, [row(-0.0085, 0), row(-0.003, 0.0045), row(0.003, 0.0075)], -s, C.paint);
      quilt(b, [row(0.003, 0.0075), row(0.0065, 0.0008)], -s, C.rubber, M.Rubber);
    }
    // The screen folds down on to two rests with rubber faces and clamps.
    const rest = v(s * 0.245, S.bonnetY(0.245, -0.84), -0.84);
    b.block(rest.x, rest.y + 0.006, rest.z, 0.05, 0.012, 0.1, C.paint, M.Paint, Z.Front, 0.004);
    b.block(rest.x, rest.y + 0.019, rest.z - 0.022, 0.044, 0.018, 0.034, C.rubber, M.Rubber, Z.Front, 0.005);
    b.rod(
      v(rest.x, rest.y + 0.016, rest.z + 0.034),
      v(rest.x, rest.y + 0.03, rest.z - 0.02),
      0.0055,
      C.steel,
      M.Metal,
      Z.Front,
    );
    b.rod(
      v(rest.x - 0.02, rest.y + 0.018, rest.z + 0.034),
      v(rest.x + 0.02, rest.y + 0.018, rest.z + 0.034),
      0.006,
      C.steel,
      M.Metal,
      Z.Front,
    );
    // Hinges at the back edge.
    const hinge = v(s * 0.43, S.bonnetY(0.43, S.BONNET) + 0.003, S.BONNET);
    b.block(hinge.x, hinge.y, hinge.z + 0.028, 0.05, 0.006, 0.05, C.paint, M.Paint, Z.Front);
    b.block(hinge.x, hinge.y - 0.002, hinge.z - 0.03, 0.05, 0.006, 0.05, C.paint, M.Paint, Z.Front);
    b.rod(
      v(hinge.x - 0.027, hinge.y + 0.004, hinge.z),
      v(hinge.x + 0.027, hinge.y + 0.004, hinge.z),
      0.006,
      C.paint,
      M.Paint,
      Z.Front,
    );
    // The rubber strap that holds the bonnet down: a bracket on the engine bay's side, a tapering
    // band over the shoulder, and the T-shaped grip hooked over a catch on the bonnet.
    const z = -1.345,
      out = S.halfWidth(z);
    b.block(s * (out + 0.003), 0.55, z, 0.01, 0.04, 0.034, C.steel, M.Metal, Z.Front, 0.003);
    b.rod(
      v(s * (out + 0.011), 0.545, z - 0.02),
      v(s * (out + 0.011), 0.545, z + 0.02),
      0.0055,
      C.steel,
      M.Metal,
      Z.Front,
    );
    const band = [
      [0.012, 0.54, 0.013],
      [0.0135, 0.585, 0.0095],
      [0.0125, 0.625, 0.0085],
      [0.006, 0.668, 0.0095],
      [0.002, 0.692, 0.013],
    ].map(([x, y, half]) => ({ x: s * (out + x), y, half }));
    for (const side of [-1, 1])
      quilt(
        b,
        band.map((p) => [
          v(p.x + s * side * 0.0045, p.y, z - p.half),
          v(p.x + s * side * 0.0045, p.y, z + p.half),
        ]),
        -s * side,
        C.rubber,
        M.Rubber,
      );
    for (const side of [-1, 1])
      press(
        b,
        [
          band.map((p) => v(p.x - s * 0.0045, p.y, z + side * p.half)),
          band.map((p) => v(p.x + s * 0.0045, p.y, z + side * p.half)),
        ],
        v(0, 0, side),
        C.rubber,
        M.Rubber,
      );
    b.block(s * (out + 0.001), 0.7, z, 0.022, 0.017, 0.058, C.rubber, M.Rubber, Z.Front, 0.006);
    b.block(s * (out - 0.016), 0.664, z, 0.026, 0.02, 0.024, C.steel, M.Metal, Z.Front, 0.004);
  }
  // The intake's mesh, set back under the edge.
  const back = -1.47;
  printOn(
    b,
    'intake',
    Z.Front,
    (a, t) => {
      const x = 0.24 - 0.48 * a;
      return v(x, mix(0.634, S.bonnetY(Math.abs(x), back) - 0.006, t), back);
    },
    12,
  );
}

// --- Engine bay sides and guards ------------------------------------------------------------------

function apron(b: VehicleBuilder, s: number): void {
  b.tag = Z.Front;
  sheet(
    b,
    s,
    [
      ...along(S.NOSE + 0.018, S.APRON - 0.003, () => S.BONNET_SEAM + 0.003, 0.08),
      ...along(S.APRON - 0.003, S.NOSE + 0.018, (z) => guardTop(z) - 0.03, 0.05),
    ],
    S.skin(s),
    C.paint,
    M.Paint,
    [],
    0.06,
  );
  // The Land Cruiser badge.
  const y = 0.574,
    [front, back] = [-1.1, -0.872];
  printOn(b, 'script', Z.Front, (a, t) => {
    const z = s > 0 ? mix(back, front, a) : mix(front, back, a);
    return S.skin(s, 0.0022)(S.uAt(z), y + (t - 0.5) * 0.043);
  });
}

function guard(b: VehicleBuilder, s: number): void {
  const path = dense(S.GUARD, 0.026);
  const last = path.length - 1;
  const frame = path.map(([z, y], i) => {
    const [z0, y0] = path[Math.max(0, i - 2)],
      [z1, y1] = path[Math.min(last, i + 2)],
      l = Math.hypot(z1 - z0, y1 - y0);
    return { z, y, nz: -(y1 - y0) / l, ny: (z1 - z0) / l, run: i / last };
  });
  const lipDepth = through([
    [0, 0.05],
    [0.1, 0.066],
    [0.3, 0.084],
    [0.6, 0.09],
    [0.8, 0.094],
    [1, 0.06],
  ]);
  const inner = ({ z }: (typeof frame)[number]) => Math.max(z < -1.44 ? 0.497 : 0, S.halfWidth(z) - 0.006);
  const section = (f: (typeof frame)[number]) => {
    const x0 = inner(f),
      x1 = S.guardOut(f.z),
      h = lipDepth(f.run),
      w = x1 - x0;
    const at = (x: number, d: number) => v(s * x, f.y + f.ny * d, f.z + f.nz * d);
    return {
      // A fillet where it bolts to the bay, a flat top and a generous roll down to the lip.
      over: [
        at(x0, 0.018),
        at(x0 + 0.006, 0.008),
        at(x0 + 0.016, 0.003),
        at(x0 + w * 0.3, 0.0035),
        at(x0 + w * 0.55, 0.003),
        at(x1 - 0.062, 0.001),
        at(x1 - 0.042, -0.0025),
        at(x1 - 0.025, -0.0095),
        at(x1 - 0.012, -0.0205),
        at(x1 - 0.004, -0.0355),
        at(x1 - 0.0005, -0.052),
        at(x1, -h + 0.008),
        at(x1 - 0.003, -h + 0.001),
        at(x1 - 0.01, -h),
      ],
      beneath: [
        at(x1 - 0.01, -h),
        at(x1 - 0.014, -h + 0.006),
        at(x1 - 0.016, -0.05),
        at(x1 - 0.045, -0.022),
        at(x0 + w * 0.4, -0.016),
        at(x0 - 0.01, -0.016),
      ],
    };
  };
  const cuts = frame.map(section);
  b.tag = Z.Front;
  quilt(
    b,
    cuts.map((c) => c.over),
    -s,
    C.paint,
  );
  quilt(
    b,
    cuts.map((c) => c.beneath),
    -s,
    C.under,
  );
  // Close the front edge between the two skins.
  const nose = cuts[0];
  const under = [
    nose.beneath[5],
    nose.beneath[4],
    nose.beneath[4],
    nose.beneath[4],
    nose.beneath[3],
    nose.beneath[3],
  ];
  press(
    b,
    [
      nose.over.slice(2, 14),
      [...under, ...Array.from({ length: 6 }, (_, i) => nose.beneath[Math.max(0, 2 - Math.floor(i / 2))])],
    ],
    v(0, -0.4, -1),
    C.paint,
  );
  // Inner guard: from under the guard in to the chassis rail, dark as it always is with road dirt.
  const wall = frame.filter((f) => f.z < -0.62 && f.z > -1.47);
  press(
    b,
    [
      wall.map((f) => v(s * (inner(f) + 0.004), f.y - 0.014, f.z)),
      wall.map((f) => v(s * mix(inner(f), 0.44, 0.75), Math.min(f.y - 0.03, 0.4), f.z)),
      wall.map((f) => v(s * 0.385, 0.13, f.z)),
    ],
    v(s, -0.4, 0),
    C.well,
    M.Rubber,
  );
  press(
    b,
    [
      wall.map((f) => v(s * (inner(f) - 0.004), f.y - 0.01, f.z)),
      wall.map((f) => v(s * mix(inner(f), 0.43, 0.75), Math.min(f.y - 0.03, 0.4), f.z)),
      wall.map((f) => v(s * 0.375, 0.13, f.z)),
    ],
    v(-s, 0.4, 0),
    C.well,
    M.Rubber,
  );
}

/** The indicator and side lamp on its rubber stalk on top of the guard. */
function indicator(b: VehicleBuilder, s: number): void {
  const x = 0.69,
    y = 0.526,
    z = -1.513,
    w = 0.114;
  b.block(s * x, y, z + 0.046, w, 0.124, 0.05, C.casing, M.Rubber, Z.Front, 0.016);
  // Amber below and clear above, both wrapping round to the side.
  b.block(s * x, y - 0.0215, z - 0.002, w + 0.002, 0.08, 0.066, C.amber, M.Amber, Z.Front, 0.01);
  b.block(s * x, y + 0.0415, z - 0.002, w + 0.002, 0.043, 0.066, C.lamp, M.Lamp, Z.Front, 0.01);
  b.block(s * x, y + 0.0192, z - 0.002, w + 0.003, 0.003, 0.067, C.casing, M.Rubber, Z.Front);
  for (let i = -4; i <= 4; i++)
    b.block(s * x + i * 0.0115, y + 0.0415, z - 0.036, 0.0022, 0.034, 0.002, C.lamp, M.Lamp, Z.Front);
  for (let i = -2; i <= 2; i++)
    b.block(s * x, y - 0.0215 + i * 0.0135, z - 0.036, w - 0.018, 0.002, 0.002, C.amber, M.Amber, Z.Front);
  // Its rubber foot on the guard.
  const foot = v(s * x, guardTop(z + 0.06) - 0.004, z + 0.06),
    top = y - 0.056;
  b.slot = M.Rubber;
  b.tag = Z.Front;
  b.push().translate(foot.x, (foot.y + top) / 2, foot.z - 0.004);
  b.geometry(new THREE.CylinderGeometry(0.026, 0.017, top - foot.y + 0.01, 18), C.rubber);
  b.pop();
}

// --- Front panel ----------------------------------------------------------------------------------

/** A closed shape with rounded corners, pressed forward with a soft edge. */
function pressed(shape: THREE.Shape, front: number, depth: number, bevel: number): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, {
    depth: depth - 2 * bevel,
    steps: 1,
    curveSegments: 18,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 3,
  }).translate(0, 0, front + bevel);
}
function box(shape: THREE.Shape | THREE.Path, x: number, y: number, hx: number, hy: number, r: number): void {
  shape.moveTo(x - hx + r, y - hy);
  shape.lineTo(x + hx - r, y - hy);
  shape.absarc(x + hx - r, y - hy + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x + hx, y + hy - r);
  shape.absarc(x + hx - r, y + hy - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x - hx + r, y + hy);
  shape.absarc(x - hx + r, y + hy - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x - hx, y - hy + r);
  shape.absarc(x - hx + r, y - hy + r, r, Math.PI, 1.5 * Math.PI, false);
}

function panel(b: VehicleBuilder): void {
  const P = S.PANEL,
    L = S.LAMP,
    B = S.BEZEL;
  const at =
    (s: number, out = 0): Surface =>
    (x, y) =>
      v(s * x, y, S.NOSE - out);
  const slot = rounded([
    [0.078, 0.271, 0.012],
    [0.272, 0.271, 0.012],
    [0.272, 0.32, 0.012],
    [0.078, 0.32, 0.012],
  ]);
  for (const s of sides) {
    b.tag = Z.Front;
    const side = P.x - 0.016;
    // The face runs from under the bonnet's lip to the two angled lower corners.
    sheet(
      b,
      s,
      [
        [0, P.top],
        [0.45, P.top],
        [0.478, P.top - 0.005],
        [side, P.top - 0.015],
        [side, P.shoulder + 0.004],
        [P.footX, P.foot],
        [0, P.foot],
        [0, L.y - B.meshHigh - 0.004],
        [B.mesh + 0.004, L.y - B.meshHigh - 0.004],
        [B.mesh + 0.004, L.y + B.meshHigh + 0.004],
        [0, L.y + B.meshHigh + 0.004],
      ],
      at(s),
      C.paint,
      M.Paint,
      [slot],
      0.09,
    );
    // Round the corner on to the engine bay's side, and the turned lower edge.
    const turn = (y: number) =>
      steps(5).map((t) => {
        const a = (t * Math.PI) / 2,
          x1 = S.halfWidth(S.NOSE + 0.018);
        return v(s * (side + (x1 - side) * Math.sin(a)), y, S.NOSE + 0.018 * (1 - Math.cos(a)));
      });
    quilt(b, [turn(P.top - 0.018), turn(0.5), turn(P.shoulder)], s, C.paint);
    const foot: Line = [
      [side + 0.012, P.shoulder + 0.006],
      [side, P.shoulder],
      [P.footX, P.foot],
      [0, P.foot],
    ];
    const edge = lay(foot, at(s));
    press(
      b,
      [
        edge,
        edge.map((p) => v(p.x, p.y - 0.004, p.z + 0.004)),
        edge.map((p) => v(p.x, p.y - 0.004, p.z + 0.045)),
      ],
      down,
      C.paint,
    );
    const rim = lay(closed(slot), at(s));
    well(
      b,
      rim,
      rim.map((p) => v(p.x, p.y, p.z + 0.014)),
      C.shade,
      M.Paint,
    );
    printOn(
      b,
      'slot',
      Z.Front,
      (a, t) => v(s * 0.175 + 0.105 - 0.21 * a, 0.266 + 0.06 * t, S.NOSE + 0.012),
      1,
    );
  }
  printOn(b, 'mesh', Z.Front, (a, t) => v(0.24 - 0.48 * a, L.y - 0.092 + 0.184 * t, S.NOSE - 0.004), 1);
  b.block(0, L.y, S.NOSE + 0.004, 0.5, 0.19, 0.008, C.well, M.Rubber, Z.Front);
  printOn(
    b,
    'toyota',
    Z.Front,
    (a, t) => v(0.112 - 0.224 * a, L.y - 0.006 + (t - 0.5) * 0.041, S.NOSE - 0.0135),
    1,
  );
  // Black behind the front panel, so no daylight shows through the engine bay.
  b.block(0, 0.42, S.NOSE + 0.05, 0.95, 0.4, 0.012, C.well, M.Rubber, Z.Front);

  // The oval surround.
  const face = new THREE.Shape();
  box(face, 0, L.y, B.x, B.high, B.high - 0.001);
  const mesh = new THREE.Path();
  box(mesh, 0, L.y, B.mesh, B.meshHigh, 0.016);
  face.holes.push(mesh);
  for (const s of sides) {
    const hole = new THREE.Path();
    hole.absarc(s * L.x, L.y, L.r + 0.0075, 0, Math.PI * 2, true);
    face.holes.push(hole);
  }
  b.slot = M.Paint;
  b.tag = Z.Front;
  b.geometry(pressed(face, S.NOSE - 0.024, 0.027, 0.0085), C.bezel);
  for (const s of sides) {
    for (const [x, y] of [
      [0.252, 0.1],
      [0.252, -0.1],
      [0.468, 0.079],
      [0.468, -0.079],
    ])
      b.rod(
        v(s * x, L.y + y, S.NOSE - 0.02),
        v(s * x, L.y + y, S.NOSE - 0.025),
        0.0062,
        C.chrome,
        M.Metal,
        Z.Front,
      );
    headlamp(b, s * L.x, L.y, L.z);
  }
  // The bonnet latch under the panel's middle.
  b.block(0, 0.2, S.NOSE - 0.012, 0.062, 0.05, 0.026, C.rubber, M.Metal, Z.Front, 0.005);
  b.rod(
    v(-0.036, 0.215, S.NOSE - 0.022),
    v(0.036, 0.215, S.NOSE - 0.022),
    0.0065,
    C.rubber,
    M.Metal,
    Z.Front,
  );
}

/** A seven-inch sealed beam: a shallow glass dome in its bright retaining ring. */
function headlamp(b: VehicleBuilder, x: number, y: number, z: number): void {
  const r = S.LAMP.r;
  b.tag = Z.Front;
  b.slot = M.Rubber;
  b.push().translate(x, y, z + 0.008);
  b.geometry(new THREE.CircleGeometry(r + 0.012, 32).rotateY(Math.PI), C.rubber);
  b.pop();
  b.slot = M.Metal;
  b.push().translate(x, y, z - 0.001);
  b.geometry(new THREE.TorusGeometry(r - 0.001, 0.0062, 8, 48), C.chrome);
  b.pop();
  b.slot = M.Headlamp;
  const dome = steps(6).map((t) => {
    const a = (1 - t) * (Math.PI / 2);
    return new THREE.Vector2((r - 0.003) * Math.sin(a), r * 0.26 * Math.cos(a));
  });
  b.push()
    .translate(x, y, z)
    .rotate(-Math.PI / 2, 0, 0);
  b.geometry(new THREE.LatheGeometry(dome, 40), C.lamp);
  b.pop();
}

export function addFj40Front(b: VehicleBuilder): void {
  cowl(b);
  bonnet(b);
  for (const s of sides) {
    apron(b, s);
    guard(b, s);
    indicator(b, s);
  }
  panel(b);
}
