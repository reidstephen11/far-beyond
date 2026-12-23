import * as THREE from 'three';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { extrudeZ, inset, rounded as round, type Vtx } from './bodyShapes';
import { press } from './bodyPanels';
import { behind, closed, dense, lay, lining, quilt, rounded, sheet, well, type Line } from './measuredPanels';
import { movingWipers } from './wipers';
import * as S from './bigBroncoShape';

// Ford used one cab for the 1973 to 1979 F-Series and the 1978 and 1979 Bronco. Both trucks here
// draw it from this file, in the axes and measurements of bigBroncoShape.ts.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const up = v(0, 1, 0);

/** Points [z, f(z)] along the car. */
export const along = (from: number, to: number, f: (z: number) => number, step = 0.07): Line => {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => {
    const z = mix(from, to, i / n);
    return [z, f(z)];
  });
};
export const rect = (x0: number, y0: number, x1: number, y1: number, r: number): Line =>
  rounded([
    [x0, y0, r],
    [x1, y0, r],
    [x1, y1, r],
    [x0, y1, r],
  ]);

const WINDOW: Vtx[] = [
  [-0.545, 0.985, 0.03],
  [-0.318, 1.392, 0.035],
  [0.302, 1.392, 0.05],
  [0.37, 0.985, 0.04],
];

/** Sheet metal, glass and trim colours: each vehicle passes its own. */
export interface CabColors {
  paint: THREE.Color;
  liner: THREE.Color;
  rubber: THREE.Color;
  glass: THREE.Color;
  chrome: THREE.Color;
}

/**
 * The cab from the belt up: windscreen, posts, side windows, back wall and roof. `sill` is where the
 * trim under the side windows starts and ends.
 */
export function dentsideCab(b: VehicleBuilder, C: CabColors, sill = { front: -0.73, back: 0.64 }): void {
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

  roof(b, C, sill);
}

function roof(b: VehicleBuilder, C: CabColors, sill: { front: number; back: number }): void {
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
    b.block(
      s * 0.832,
      S.BELT - 0.006,
      (sill.front + sill.back) / 2,
      0.07,
      0.05,
      sill.back - sill.front,
      C.liner,
      M.Fabric,
      Z.Trim,
      0.008,
    );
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
