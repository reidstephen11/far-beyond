import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { cleanGeometry } from './bodyRefinement';
import { VehicleBuilder, VehicleMaterial as M, BodyZone as Z } from './vehicleGeometry';

/** The painted split rims, a little darker than the body. */
export const willysRim = {
  steel: new T.Color('#515538'),
  shadow: new T.Color('#393e28'),
  edge: new T.Color('#68694a'),
};

// 6.00-16 non-directional tread. The shoulders alternate either side of a
// continuous centre rib. The split rim's perimeter bolts are separate from
// the five wheel nuts. Section profiles estimated from photos 01, 03 and 20.
export function willysWheel(t: VehicleTuning) {
  const b = new VehicleBuilder();
  const rubber = new T.Color('#242526'),
    lug = new T.Color('#30302e');
  const { steel, shadow, edge } = willysRim;
  const r = t.wheelRadius,
    half = t.wheelWidth / 2,
    bead = 0.2032;
  b.tag = Z.Trim;
  function turn(profile: number[][], color: T.Color) {
    const shape = profile.map(([x, y]) => new T.Vector2(y, x));
    b.geometry(new T.LatheGeometry(shape, 48).rotateZ(-Math.PI / 2), color);
  }
  b.slot = M.Rubber;
  turn(
    [
      [-0.057, bead],
      [-0.068, 0.224],
      [-half, 0.27],
      [-0.074, 0.31],
      [-0.065, r - 0.026],
      [-0.053, r - 0.019],
      [-0.019, r - 0.018],
      [-0.016, r],
      [0.016, r],
      [0.019, r - 0.018],
      [0.053, r - 0.019],
      [0.065, r - 0.026],
      [0.074, 0.31],
      [half, 0.27],
      [0.068, 0.224],
      [0.057, bead],
    ],
    rubber,
  );
  for (let i = 0; i < 72; i++) {
    const side = i % 2 ? 1 : -1;
    b.push().rotate((i * Math.PI) / 36, 0, 0);
    b.block(side * 0.039, r - 0.012, 0, 0.061, 0.023, 0.033, lug, M.Rubber, Z.Trim, 0.005);
    b.push()
      .translate(0.065 * side, r - 0.029, 0)
      .rotate(0, 0, side * 0.22);
    b.block(0, 0, 0, 0.013, 0.042, 0.029, lug, M.Rubber, Z.Trim);
    b.pop().pop();
  }
  b.ring(0.073, 0, 0, 0.242, 0.0025, lug, M.Rubber, 'x');
  b.slot = M.Paint;
  turn(
    [
      [0.052, 0.213],
      [0.065, 0.212],
      [0.066, 0.199],
      [0.058, 0.191],
      [0.022, 0.181],
      [0.019, 0.169],
      [0.018, 0.137],
      [0.024, 0.128],
      [0.048, 0.119],
      [0.058, 0.107],
      [0.06, 0.094],
      [0.045, 0.079],
      [0.041, 0.07],
      [0.041, 0],
    ],
    steel,
  );
  b.ring(0.061, 0, 0, 0.204, 0.006, edge, M.Paint, 'x');
  b.ring(0.022, 0, 0, 0.145, 0.004, shadow, M.Paint, 'x');
  const bolt = (x: number, y: number, radius: number, h: number, col: T.Color, n = 6) => {
    b.slot = M.Paint;
    b.push()
      .translate(x, y, 0)
      .rotate(0, 0, -Math.PI / 2);
    b.geometry(new T.CylinderGeometry(radius * 0.93, radius, h, n), col);
    b.pop();
  };
  bolt(0.053, 0, 0.052, 0.026, shadow, 28);
  bolt(0.076, 0, 0.035, 0.03, steel, 20);
  bolt(0.094, 0, 0.027, 0.008, edge, 16);
  for (let i = 0; i < 10; i++) {
    b.push().rotate((i * Math.PI) / 5, 0, 0);
    bolt(0.026, 0.16, 0.01, 0.016, edge);
    if (!(i % 2)) {
      bolt(0.046, 0.07, 0.016, 0.013, shadow, 10);
      bolt(0.059, 0.07, 0.012, 0.019, edge);
    }
    b.pop();
  }
  return cleanGeometry(b.build());
}
