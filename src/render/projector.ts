import * as T from 'three';
import { VehicleBuilder, BodyZone as Z, VehicleMaterial as M } from './vehicleGeometry';

// Mount the bowl on the lens plane. It can be round or a rounded square.
// The bright part sits behind the rim, so its apparent position changes
// as the driver walks round the corner. Only the emitter follows the switch.
const rim = new T.Color('#a2b4c4'),
  shade = new T.Color('#192331'),
  chrome = new T.Color('#dae4ee'),
  glass = new T.Color('#4e7087'),
  gleam = new T.Color('#f6fcff');
export function projector(
  b: VehicleBuilder,
  at: T.Vector3,
  normal: T.Vector3,
  rx: number,
  ry = rx,
  square = false,
  fog = false,
) {
  const forward = normal.clone().normalize();
  const right = forward
    .clone()
    .cross(new T.Vector3(0, 1, 0))
    .normalize();
  const up = right.clone().cross(forward);
  const cross = (x: number) => (square ? Math.sign(x) * Math.pow(Math.abs(x), 0.52) : x);
  const segments = 16;
  const curve = Array.from({ length: segments }, (_, i) => {
    const a = ((i + 0.5) * 2 * Math.PI) / segments;
    return right
      .clone()
      .multiplyScalar(rx * cross(Math.cos(a)))
      .addScaledVector(up, ry * cross(Math.sin(a)));
  });
  const ring = (r: number, z: number) =>
    curve.map((p) =>
      at
        .clone()
        .addScaledVector(p, r)
        .addScaledVector(forward, ry * z),
    );
  let prev = ring(1.06, -0.17);
  b.tag = Z.Front;
  function band(r: number, z: number, col: T.Color, slot: typeof b.slot, bevel = false) {
    const next = ring(r, z);
    b.slot = slot;
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      const tint = bevel ? (i < 8 ? (i % 2 ? shade : glass) : i % 2 ? chrome : rim) : col;
      b.quad(prev[i], next[i], next[j], prev[j], tint);
    }
    prev = next;
  }
  band(0.96, 0.12, shade, M.Rubber);
  band(0.87, 0.19, chrome, M.Metal);
  band(0.79, 0.17, rim, M.Metal);
  band(0.6, -0.035, rim, M.Metal, true);
  band(0.52, 0.02, shade, M.Rubber);
  band(0.31, 0.13, glass, M.Paint);
  b.slot = fog ? M.Lamp : M.Headlamp;
  const centre = at.clone().addScaledVector(forward, 0.156 * ry);
  for (let i = 0; i < segments; i++) b.tri(centre, prev[(i + 1) % segments], prev[i], gleam);
  b.slot = M.Paint;
  const glint = (x: number, y: number) =>
    centre
      .clone()
      .addScaledVector(right, x * rx)
      .addScaledVector(up, y * ry);
  b.tri(glint(-0.37, 0.27), glint(-0.2, 0.23), glint(-0.08, 0.4), gleam);
}
