import * as T from 'three';
import {
  BodyZone as Z,
  VehicleBuilder,
  VehicleMaterial as M,
  groupVehicleMaterials,
} from './vehicleGeometry';

// TM 9-803, pp. 206–207. Eye spacing, width and leaf counts as issued.
// Arch, step in length, thickness and axle clamp dimensions are estimates.
// The main leaf runs UNDER the beam. Its tips stay on the frame hangers.
export function willysSprings(front: boolean) {
  const n = front ? 8 : 9,
    span = (front ? 36.25 : 42) * 0.0254,
    width = 1.75 * 0.0254;
  const b = new VehicleBuilder(),
    colour = new T.Color('#353a29');
  for (const x of [-0.37, 0.37]) {
    for (let i = 0; i < n; i++) {
      const length = span * (1 - i * 0.09);
      const height = (z: number) => -0.055 - 0.006 * i + 0.078 * ((2 * z) / span) ** 2;
      for (let k = 0; k < 8; k++) {
        const z0 = length * (k / 8 - 0.5),
          z1 = z0 + length / 8;
        const y0 = height(z0),
          y1 = height(z1);
        b.push()
          .translate(x, (y0 + y1) / 2, (z0 + z1) / 2)
          .rotate(-Math.atan2(y1 - y0, z1 - z0), 0, 0);
        b.block(0, 0, 0, width, 0.0058, Math.hypot(y1 - y0, z1 - z0) + 0.001, colour, M.Paint, Z.Trim);
        b.pop();
      }
    }
    for (const z of [-span / 2, span / 2]) b.ring(x, 0.023, z, 0.016, 0.006, colour, M.Paint, 'x');
    for (const dx of [-0.03, 0.03])
      for (const z of [-0.061, 0.061]) {
        b.rod({ x: x + dx, y: -0.116, z }, { x: x + dx, y: 0.041, z }, 0.006, colour, M.Paint);
      }
    b.block(x, -0.111, 0, 0.082, 0.013, 0.15, colour, M.Paint, Z.Trim);
  }
  const geometry = b.build();
  groupVehicleMaterials(geometry);
  return { geometry, halfSpan: span / 2 };
}
