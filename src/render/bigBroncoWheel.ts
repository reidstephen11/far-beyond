import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { cleanGeometry } from './bodyRefinement';
import { bigBroncoColors as C } from './bigBroncoPaint';
import { sidewallLetters } from './tyreLettering';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

const v = (x: number, y: number, z: number) => ({ x, y, z });

/**
 * A 42 × 14 bias-ply mud tyre on a 17-inch beadlock: long and short angled lugs that wrap far
 * down the sidewall, like the tyres in https://broncograveyard.com/registry/vehicles/6942/tonka,
 * a bolted ring round the rim and eight lightening holes, after the round-hole wheels in the
 * photographs. Raised white letters go round the outer sidewall. wheelBack draws the inner side.
 */
export function buildBigBroncoWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  const r = tuning.wheelRadius,
    w = tuning.wheelWidth,
    bead = 0.218;
  const rubber = new THREE.Color('#1E2022'),
    lug = new THREE.Color('#292B2D'),
    disc = new THREE.Color('#4B4F52');
  const lathe = (points: number[][], color: THREE.Color, slot: typeof b.slot, steps = 48) => {
    b.slot = slot;
    b.tag = Z.Trim;
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new THREE.LatheGeometry(
        points.map(([radius, x]) => new THREE.Vector2(radius, x)),
        steps,
      ),
      color,
    );
    b.pop();
  };
  // The sidewall runs straight under the letters, between these two radii.
  const foot: [number, number] = [0.274, 0.16],
    top: [number, number] = [0.352, 0.173];
  const half = [
    [bead, 0.125],
    [0.246, 0.144],
    foot,
    top,
    [0.37, 0.174],
    [0.42, 0.17],
    [0.468, 0.156],
    [r - 0.036, 0.132],
    [r - 0.029, 0.08],
  ];
  lathe([...half.map(([y, x]) => [y, -x]), ...half.reverse()], rubber, M.Rubber, 56);

  // Eighteen pairs a side. Each lug is a bent bar from near the middle, over the shoulder and down.
  b.slot = M.Rubber;
  const count = 18;
  for (let i = 0; i < count; i++)
    for (const side of [-1, 1])
      for (const long of [true, false]) {
        const a = ((i + (side > 0 ? 0.25 : 0) + (long ? 0 : 0.5)) * 2 * Math.PI) / count;
        b.push().rotate(a, 0, 0);
        // Across the tread, angled.
        const width = long ? 0.128 : 0.086;
        b.push()
          .translate(side * (w * 0.5 - 0.03 - width / 2), r - 0.018, long ? -0.012 : 0.004)
          .rotate(0, side * 0.3, -side * 0.05);
        b.box(width, 0.036, 0.052, lug);
        b.pop();
        // Over the shoulder.
        b.push()
          .translate(side * (w * 0.5 - 0.018), r - 0.045, 0.012)
          .rotate(0, 0, side * 0.42);
        b.box(0.026, long ? 0.1 : 0.074, 0.05, lug);
        b.pop();
        b.pop();
      }
  for (const side of [-1, 1])
    for (const [radius, x] of [
      [0.262, 0.153],
      [0.364, 0.1745],
      [0.385, 0.1745],
    ])
      b.ring(side * x, 0, 0, radius, 0.003, lug, M.Rubber, 'x');
  const band = { foot, top, width: 0.058, pitch: 0.071 };
  sidewallLetters(b, 'FAR BEYOND', 0, band, C.letters);
  sidewallLetters(b, 'DRIVEN', Math.PI, band, C.letters);

  // Beadlock ring with its bolts, then a deep barrel down to the dished centre.
  lathe(
    [
      [0.186, 0.116],
      [0.19, 0.137],
      [0.232, 0.141],
      [0.238, 0.132],
      [0.236, 0.12],
    ],
    C.alloy,
    M.Metal,
  );
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      y = Math.cos(a) * 0.213,
      z = Math.sin(a) * 0.213;
    b.rod(v(0.137, y, z), v(0.149, y, z), 0.0075, C.steel, M.Metal, Z.Trim);
  }
  lathe(
    [
      [0.182, 0.052],
      [0.184, 0.09],
      [0.189, 0.118],
    ],
    disc,
    M.Metal,
  );
  // The centre: a ring of eight round holes between the hub and the barrel.
  const face = new THREE.Shape();
  face.absarc(0, 0, 0.184, 0, Math.PI * 2, false);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4;
    face.holes.push(
      new THREE.Path().absarc(Math.cos(a) * 0.141, Math.sin(a) * 0.141, 0.0265, 0, Math.PI * 2, true),
    );
  }
  b.slot = M.Metal;
  b.tag = Z.Trim;
  b.push()
    .translate(0.046, 0, 0)
    .rotate(0, Math.PI / 2, 0);
  b.geometry(
    new THREE.ExtrudeGeometry(face, {
      depth: 0.01,
      bevelEnabled: true,
      bevelSize: 0.003,
      bevelThickness: 0.003,
      bevelSegments: 1,
      curveSegments: 14,
    }),
    disc,
  );
  b.pop();
  // One-ton hub: eight nuts, the flange and a locking hub with its red dial.
  lathe(
    [
      [0.098, 0.058],
      [0.092, 0.07],
      [0.062, 0.076],
      [0.056, 0.112],
      [0.05, 0.12],
      [0, 0.121],
    ],
    C.bar,
    M.Metal,
    28,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      y = Math.cos(a) * 0.082,
      z = Math.sin(a) * 0.082;
    b.rod(v(0.066, y, z), v(0.09, y, z), 0.011, C.chrome, M.Metal, Z.Trim);
  }
  b.rod(v(0.12, 0, 0), v(0.128, 0, 0), 0.034, C.red, M.Paint, Z.Trim);
  b.block(0.13, 0, 0, 0.008, 0.052, 0.012, C.chrome, M.Metal, Z.Trim);
  return cleanGeometry(b.build());
}
