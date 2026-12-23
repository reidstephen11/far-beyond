import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { cleanGeometry } from './bodyRefinement';
import { fj40Colors as C } from './fj40Paint';
import {
  BodyZone as Z,
  VehicleBuilder,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';

const TAU = 2 * Math.PI;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Rows of points joined into one smooth skin. */
function loft(rows: THREE.Vector3[][], reverse: boolean): THREE.BufferGeometry {
  const width = rows[0].length,
    index: number[] = [];
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < width; i++) {
      const d = j * width + i,
        a = d - width - 1;
      if (!reverse) index.push(a, d, a + 1, a, d - 1, d);
      else index.push(a, a + 1, d, a, d, d - 1);
    }
  const g = new THREE.BufferGeometry().setFromPoints(rows.flat());
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A 7.50-16 bar tread on the original one-piece steel wheel: a deep outer gutter, a plain dished
 * centre and the chromed cover the factory pressed over the six nuts, with a manual locking hub
 * standing through it. A spare has the cover's plain cone, or nothing over its nut holes.
 */
export function buildFj40Wheel(
  tuning: VehicleTuning,
  centre: 'hub' | 'cone' | 'bare' = 'hub',
): THREE.BufferGeometry {
  const b = new VehicleBuilder(),
    radius = tuning.wheelRadius;
  const rubber = new THREE.Color(0x292929),
    tread = new THREE.Color(0x343332),
    shadow = new THREE.Color('#33373A');
  b.tag = Z.Trim;
  b.slot = M.Rubber;
  const wall = [
    [0.074, 0.196],
    [0.088, 0.207],
    [0.099, 0.222],
    [0.109, 0.259],
    [0.113, 0.303],
    [0.111, 0.328],
    [0.109, 0.345],
    [0.105, 0.355],
    [0.096, 0.363],
    [0.078, 0.366],
    [0.04, 0.367],
  ];
  const ring = [
    ...wall,
    [0, 0.367],
    ...wall
      .slice()
      .reverse()
      .map(([x, r]) => [-x, r]),
  ];
  const point = (x: number, r: number, a: number) => v(x, r * Math.cos(a), r * Math.sin(a));
  b.geometry(
    loft(
      Array.from({ length: 81 }, (_, i) => ring.map(([x, r]) => point(x, r, (TAU * i) / 80))),
      true,
    ),
    rubber,
  );
  // Staggered centre blocks and shoulder bars that wrap down on to the side wall.
  const count = 40;
  for (let i = 0; i < count; i++)
    for (const sign of [-1, 1]) {
      const theta = (TAU * (i + (sign < 0 ? 0.44 : 0))) / count;
      for (const middle of [false, true]) {
        const dx = i % 2 ? 0.006 : -0.003;
        const section = middle
          ? [
              [0.003, 0.366, radius],
              [0.037 + dx, 0.366, radius],
            ]
          : [
              [0.048 + dx, 0.365, radius],
              [0.085, 0.36, radius - 0.001],
              [0.104, 0.351, radius - 0.01],
              [0.112, 0.337, 0.351],
            ];
        const rows = section.map(([x, base, r]) => {
          const mid = theta + (middle ? 0.072 : 0) + (x - 0.05) * (middle ? -0.95 : 0.83),
            l = middle ? 0.045 : 0.054;
          return [
            [-l - 0.009, base - 0.004],
            [-l, r - 0.002],
            [-l + 0.008, r],
            [l - 0.008, r],
            [l, r - 0.002],
            [l + 0.009, base - 0.004],
          ].map(([a, y]) => point(sign * x, y, mid + a));
        });
        b.geometry(loft(rows, sign > 0), tread);
        for (const j of [0, rows.length - 1]) {
          const r = rows[j];
          for (let k = 1; k < r.length - 1; k++) {
            if ((j === 0) === sign < 0) b.tri(r[0], r[k], r[k + 1], rubber);
            else b.tri(r[0], r[k + 1], r[k], rubber);
          }
        }
      }
    }

  const spin = (profile: [number, number][], color: THREE.Color, slot: VehicleMaterialId, steps = 56) => {
    b.slot = slot;
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new THREE.LatheGeometry(profile.map(([r, x]) => new THREE.Vector2(r, x)).reverse(), steps),
      color,
    );
    b.pop();
  };
  const outer: [number, number][] = [
    [0.2, 0.074],
    [0.2125, 0.0785],
    [0.2165, 0.083],
    [0.2155, 0.0868],
    [0.211, 0.0875],
    [0.206, 0.0845],
    [0.2005, 0.078],
    [0.196, 0.068],
    [0.1925, 0.052],
    [0.1905, 0.034],
    [0.187, 0.024],
    [0.18, 0.0195],
    [0.172, 0.0205],
    [0.165, 0.0265],
    [0.155, 0.035],
    [0.144, 0.0412],
    [0.132, 0.0445],
    [0.118, 0.0452],
    [0.1, 0.044],
    [0.056, 0.044],
  ];
  // Clockwise from outside: the lathe faces outwards along the axle.
  spin(outer.slice().reverse(), C.bezel, M.Paint, 64);
  // The inner flange, seen behind the tyre from under the truck.
  spin(
    [
      [0.196, -0.066],
      [0.206, -0.0815],
      [0.2155, -0.0835],
      [0.2125, -0.0765],
      [0.2, -0.074],
    ],
    C.bezel,
    M.Paint,
    48,
  );
  if (centre === 'bare') {
    // Six nut holes round the open centre.
    for (let i = 0; i < 6; i++) {
      const a = (TAU * i) / 6;
      b.rod(point(0.04, 0.07, a), point(0.0448, 0.07, a), 0.0095, shadow, M.Rubber, Z.Trim);
    }
    return cleanGeometry(b.build());
  }
  // The cover: a rolled edge, a cone with eight slots, and a raised collar round the hub.
  const edge: [number, number][] = [
    [0.1345, 0.0445],
    [0.1355, 0.0495],
    [0.132, 0.0545],
    [0.126, 0.0555],
    [0.1205, 0.0535],
    [0.1165, 0.0545],
    [0.1, 0.0655],
    [0.084, 0.0745],
    [0.0745, 0.0785],
  ];
  const collar: [number, number][] =
    centre === 'hub'
      ? [
          [0.069, 0.0835],
          [0.0635, 0.085],
          [0.057, 0.0835],
          [0.0535, 0.076],
          [0.052, 0.06],
        ]
      : [
          [0.069, 0.086],
          [0.062, 0.0895],
          [0.05, 0.092],
          [0.03, 0.1025],
          [0.012, 0.1115],
          [0, 0.1135],
        ];
  spin([...edge, ...collar].reverse(), C.chrome, M.Metal, 64);
  const slope = Math.atan2(0.011, 0.0165);
  for (let i = 0; i < 8; i++) {
    b.push()
      .rotate((TAU * i) / 8, 0, 0)
      .translate(0.061, 0.1075, 0)
      .rotate(0, 0, slope);
    b.block(0, 0, 0, 0.0024, 0.0165, 0.034, shadow, M.Rubber, Z.Trim, 0.0004);
    for (const s of [-1, 1])
      b.rod(v(0, 0, s * 0.017), v(0.0012, 0, s * 0.017), 0.0082, shadow, M.Rubber, Z.Trim);
    b.pop();
  }
  if (centre === 'cone') return cleanGeometry(b.build());
  // The locking hub: a ribbed black body, its bright rim and the dial that turns.
  spin(
    [
      [0.0365, 0.111],
      [0.044, 0.108],
      [0.0465, 0.1],
      [0.0465, 0.066],
    ],
    C.steel,
    M.Metal,
    40,
  );
  for (let i = 0; i < 6; i++) {
    const a = (TAU * (i + 0.5)) / 6;
    b.rod(point(0.098, 0.0405, a), point(0.1105, 0.0405, a), 0.0042, C.chrome, M.Metal, Z.Trim);
  }
  spin(
    [
      [0, 0.1125],
      [0.0355, 0.1125],
      [0.0375, 0.1095],
    ],
    shadow,
    M.Rubber,
    32,
  );
  b.block(0.1145, 0, 0, 0.006, 0.054, 0.0125, C.chrome, M.Metal, Z.Trim, 0.002);
  // Valve.
  b.rod(v(0.055, 0.1855, 0), v(0.079, 0.1865, 0), 0.0034, C.rubber, M.Rubber, Z.Trim);
  return cleanGeometry(b.build());
}
