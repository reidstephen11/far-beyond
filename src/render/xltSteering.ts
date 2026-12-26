import * as THREE from 'three';
import { closed, rounded, type Line } from './measuredPanels';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { oval, xltColors as C } from './xltPaint';

const dark = new THREE.Color('#1D1F21'),
  spoke = new THREE.Color('#2A2D30'),
  mark = new THREE.Color('#8E9598');

/** A flat moulding of any outline with soft edges. Its front face is at `z` and it is `deep` thick. */
export function moulding(
  b: VehicleBuilder,
  outline: Line,
  z: number,
  deep: number,
  color: THREE.Color,
  soft = 0.004,
  slot: typeof b.slot = M.Rubber,
): void {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: deep - soft,
    bevelThickness: soft,
    bevelSize: soft,
    bevelOffset: -soft,
    bevelSegments: 2,
    curveSegments: 1,
  });
  b.tag = Z.Trim;
  b.slot = slot;
  b.push().translate(0, 0, z - deep);
  b.geometry(g, color);
  b.pop();
}

/** The Ranger's wheel: a thick rim, a wide pad with Ford's oval, buttons at the sides and two legs below. */
export function xltSteeringWheel(b: VehicleBuilder, r: number): void {
  const mirrored = (line: Line): Line => line.map(([x, y]): [number, number] => [-x, y]).reverse();
  b.slot = M.Rubber;
  b.tag = Z.Trim;
  b.geometry(new THREE.TorusGeometry(r, 0.0165, 14, 112), dark);
  const pad = rounded([
    [-0.086, 0.058, 0.02],
    [0.086, 0.058, 0.02],
    [0.074, -0.02, 0.03],
    [0.046, -0.08, 0.024],
    [-0.046, -0.08, 0.024],
    [-0.074, -0.02, 0.03],
  ]);
  const arm = rounded([
    [0.07, 0.054, 0.008],
    [0.125, 0.052, 0.02],
    [r - 0.004, 0.066, 0.004],
    [r - 0.002, -0.03, 0.004],
    [0.125, -0.024, 0.03],
    [0.066, -0.036, 0.008],
  ]);
  const leg = rounded([
    [0.03, -0.07, 0.006],
    [0.072, -0.03, 0.01],
    [0.07, -0.1, 0.03],
    [0.088, -0.166, 0.004],
    [0.032, -0.184, 0.004],
    [0.034, -0.13, 0.03],
  ]);
  const keys = rounded([
    [0.093, 0.045, 0.006],
    [0.139, 0.04, 0.012],
    [0.142, 0.02, 0.008],
    [0.09, 0.014, 0.006],
  ]);
  const lower = rounded([
    [-0.14, 0.008, 0.008],
    [-0.088, 0.002, 0.006],
    [-0.084, -0.022, 0.006],
    [-0.134, -0.017, 0.008],
  ]);
  for (const side of [arm, mirrored(arm)]) moulding(b, side, 0.004, 0.018, spoke);
  for (const side of [leg, mirrored(leg)]) moulding(b, side, 0.003, 0.018, spoke);
  moulding(b, pad, 0.022, 0.05, dark, 0.009);
  // The seam round the pad.
  b.chain(
    closed(pad).map(([x, y]) => ({ x: x * 1.02, y: y * 1.02, z: 0.005 })),
    0.0016,
    C.rubber,
    M.Rubber,
  );
  for (const panel of [keys, mirrored(keys), lower]) moulding(b, panel, 0.009, 0.01, C.rubber, 0.002);
  for (const [x, y] of [
    [0.102, 0.03],
    [0.117, 0.03],
    [0.131, 0.03],
    [-0.102, 0.03],
    [-0.117, 0.03],
    [-0.131, 0.03],
    [-0.097, -0.008],
    [-0.112, -0.007],
    [-0.126, -0.005],
  ])
    b.block(x, y, 0.0092, 0.007, 0.0025, 0.0014, mark, M.DialMarks, Z.Trim);
  oval(b, 0, 0.022, 0.024, 0.03, 1);
  // The hub behind it.
  b.rod({ x: 0, y: 0, z: -0.07 }, { x: 0, y: 0, z: -0.02 }, 0.042, dark, M.Rubber);
}
