import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { cleanGeometry } from './bodyRefinement';

const tyre = new THREE.Color('#252628'),
  tread = new THREE.Color('#323236'),
  rubber = new THREE.Color('#18191B'),
  alloy = new THREE.Color('#303139'),
  lip = new THREE.Color('#474852'),
  silver = new THREE.Color('#D7D6CC');

/** Sooty MkII, as delivered in the build reveal. Axle along X, outside face at +X. */
export function buildVehicleWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  const r = tuning.wheelRadius,
    w = tuning.wheelWidth / 2;
  b.tag = Z.Trim;
  const turn = (profile: number[][], colour: THREE.Color, material: typeof b.slot) => {
    b.slot = material;
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new THREE.LatheGeometry(
        profile.map(([radius, x]) => new THREE.Vector2(radius, x)),
        48,
      ),
      colour,
    );
    b.pop();
  };
  // Recessed tread floor under the staggered shoulders. The exposed flank
  // curves back in at the bead, leaving room for the raised moulding.
  const flank = [
    [0.207, 0.86 * w],
    [0.225, 0.93 * w],
    [0.26, w],
    [0.321, 1.025 * w],
    [0.365, 0.99 * w],
    [0.405, 0.88 * w],
    [r - 0.023, 0.71 * w],
  ];
  turn([...flank.map(([y, x]) => [y, -x]), ...flank.reverse()], tyre, M.Rubber);
  // Unroll each tread lug onto the casing, then wrap its outer end down the sidewall.
  // Each point gives distance along the axle, angle offset and radius.
  const lug = (a: number, s: number, path: number[][], colour: THREE.Color) => {
    const at = ([x, t, y]: number[], depth: number) =>
      new THREE.Vector3(
        s * (x * w - depth * Math.max(0, (x - 0.74) * 3)),
        (y - depth) * Math.cos(a + t),
        (y - depth) * Math.sin(a + t),
      );
    const top = path.map((p) => at(p, 0)),
      bottom = path.map((p) => at(p, 0.026));
    if (s > 0) {
      top.reverse();
      bottom.reverse();
    }
    for (let i = 1; i < top.length - 1; i++) b.tri(top[0], top[i], top[i + 1], colour);
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      b.tri(top[j], top[i], bottom[i], tyre);
      b.tri(top[j], bottom[i], bottom[j], tyre);
    }
  };
  for (let i = 0; i < 32; i++)
    for (const s of [-1, 1]) {
      const a = ((i + (s > 0 ? 0.5 : 0)) * Math.PI) / 16,
        shift = i % 2 ? 0.018 : -0.018;
      lug(
        a,
        s,
        [
          [0.36, -0.064, r],
          [0.67, -0.047, r],
          [0.84, -0.058, r - 0.012],
          [0.94, -0.033, r - 0.032],
          [0.94, 0.068, r - 0.032],
          [0.8, 0.083, r - 0.008],
          [0.59, 0.066, r],
          [0.39, 0.074, r],
        ],
        tread,
      );
      lug(
        a,
        s,
        [
          [0.89, -0.025, r - 0.028],
          [1.005, shift - 0.043, 0.378],
          [1.045, shift - 0.024, 0.354],
          [1.045, shift + 0.047, 0.354],
          [0.99, 0.08, 0.39],
          [0.89, 0.068, r - 0.028],
        ],
        tread,
      );
      lug(
        a + 0.052,
        s,
        [
          [-0.032, -0.065, r],
          [0.195, -0.088, r],
          [0.31, -0.044, r],
          [0.32, 0.053, r],
          [0.16, 0.039, r],
          [0.025, 0.082, r],
        ],
        tread,
      );
    }
  for (const [radius, x] of [
    [0.249, 0.157],
    [0.258, 0.159],
    [0.332, 0.162],
    [0.342, 0.161],
  ])
    b.ring(x, 0, 0, radius, 0.003, tread, M.Rubber, 'x');
  // Wheel barrel and dished face. wheelBack supplies the inner rim and brake backing.
  turn(
    [
      [0.194, 0.06],
      [0.192, 0.131],
      [0.182, 0.151],
      [0.182, 0.166],
      [0.224, 0.166],
      [0.229, 0.15],
      [0.218, 0.129],
    ],
    alloy,
    M.Paint,
  );
  b.ring(0.166, 0, 0, 0.224, 0.004, lip, M.Paint, 'x');
  b.ring(0.166, 0, 0, 0.184, 0.004, lip, M.Paint, 'x');
  const cap = (x: number, y: number, z: number, radius: number, h: number, c: THREE.Color, sides = 16) => {
    b.slot = M.Paint;
    b.push()
      .translate(x, y, z)
      .rotate(0, 0, -Math.PI / 2);
    b.geometry(new THREE.CylinderGeometry(radius, radius * 1.07, h, sides), c);
    b.pop();
  };
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    cap(0.17, 0.205 * Math.cos(a), 0.205 * Math.sin(a), 0.008, 0.009, silver, 6);
  }
  cap(0.087, 0, 0, 0.097, 0.038, alloy, 24);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    b.push().rotate(a, 0, 0).translate(0.106, 0.141, 0).rotate(0, 0, -0.32);
    b.block(0, 0, 0, 0.029, 0.119, 0.029, alloy, M.Paint, Z.Trim, 0.006);
    b.pop();
  }
  b.ring(0.108, 0, 0, 0.089, 0.006, lip, M.Paint, 'x');
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3,
      y = 0.07 * Math.cos(a),
      z = 0.07 * Math.sin(a);
    cap(0.108, y, z, 0.016, 0.01, rubber, 10);
    cap(0.119, y, z, 0.01, 0.022, silver, 6);
  }
  cap(0.129, 0, 0, 0.054, 0.065, alloy);
  cap(0.166, 0, 0, 0.041, 0.025, lip);
  cap(0.181, 0, 0, 0.032, 0.009, new THREE.Color('#DE8843'));
  b.ring(0.187, 0, 0, 0.026, 0.003, new THREE.Color('#FFCB82'), M.Paint, 'x');
  return cleanGeometry(b.build());
}
