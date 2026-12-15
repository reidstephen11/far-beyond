import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Mud tyre with a deep-dish 15-inch barrel. The face and hub depend on the vehicle.
export function mudTyre(b: VehicleBuilder, t: VehicleTuning) {
  const rubber = new T.Color('#25262a'),
    block = new T.Color('#242527'),
    black = new T.Color('#303238'),
    steel = new T.Color('#505158');
  const r = t.wheelRadius,
    w = t.wheelWidth,
    bead = 0.19;
  const lathe = (profile: number[][], color: T.Color, slot: typeof b.slot, steps = 44) => {
    b.slot = slot;
    b.tag = Z.Trim;
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new T.LatheGeometry(
        profile.map(([radius, x]) => new T.Vector2(radius, x)),
        steps,
      ),
      color,
    );
    b.pop();
  };
  lathe(
    [
      [bead, -0.126],
      [0.211, -0.136],
      [0.277, -0.157],
      [0.325, -0.154],
      [0.362, -0.147],
      [r - 0.026, -0.127],
      [r - 0.021, -0.09],
      [r - 0.02, 0.09],
      [r - 0.026, 0.127],
      [0.362, 0.147],
      [0.325, 0.154],
      [0.277, 0.157],
      [0.211, 0.136],
      [bead, 0.126],
    ],
    rubber,
    M.Rubber,
  );
  b.slot = M.Rubber;
  // Staggered chevrons and castellated shoulders run over the sidewalls.
  for (let i = 0; i < 30; i++)
    for (const side of [-1, 1]) {
      const a = ((i + (side > 0 ? 0.5 : 0)) * Math.PI) / 15;
      b.push().rotate(a, 0, 0);
      b.push()
        .translate(side * w * 0.124, r - 0.014, 0)
        .rotate(0, side * (i % 2 ? 0.52 : 0.39), 0);
      b.box(0.087, 0.029, 0.048, block);
      b.pop();
      b.push()
        .translate(side * w * 0.34, r - 0.023, 0.016)
        .rotate(0, -side * 0.235, -side * 0.138);
      b.box(i % 2 ? 0.083 : 0.074, 0.033, 0.05, block);
      b.pop();
      b.push()
        .translate(side * w * 0.466, r - 0.059, 0.025)
        .rotate(0, 0, side * 0.239);
      b.box(0.023, i % 2 ? 0.066 : 0.084, 0.046, block);
      b.pop();
      b.pop();
    }
  b.ring(0.155, 0, 0, 0.295, 0.003, black, M.Rubber, 'x');
  b.ring(0.144, 0, 0, 0.228, 0.004, block, M.Rubber, 'x');
  b.ring(-0.125, 0, 0, bead, 0.009, black, M.Metal, 'x');
  b.ring(0.125, 0, 0, bead, 0.009, steel, M.Metal, 'x');
  lathe(
    [
      [0.163, 0.056],
      [0.171, 0.087],
      [0.179, 0.126],
      [0.189, 0.13],
      [0.192, 0.123],
    ],
    black,
    M.Metal,
  );
}
