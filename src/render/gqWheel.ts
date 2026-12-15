import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { mudTyre } from './mudTyre';
import { VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { cleanGeometry } from './bodyRefinement';

// Deep-dish black steel wheel, with open slots and a six-stud centre.
// Both the running wheels and the uncovered spare use the same carcass.
export function gqWheel(t: VehicleTuning) {
  const b = new VehicleBuilder();
  mudTyre(b, t);
  const black = new T.Color('#303238'),
    steel = new T.Color('#505158'),
    nut = new T.Color('#b5b5ac');
  const face = new T.Shape();
  face.absarc(0, 0, 0.171, 0, 2 * Math.PI, false);
  for (let i = 0; i < 8; i++) {
    const hole = new T.Path(),
      a = (i * Math.PI) / 4;
    const pts = [
      [-0.187, 0.105],
      [-0.247, 0.116],
      [-0.22, 0.148],
      [-0.158, 0.155],
      [0.158, 0.155],
      [0.22, 0.148],
      [0.247, 0.116],
      [0.187, 0.105],
    ];
    pts.forEach(([da, d], k) => {
      const u = Math.sin(a + da) * d,
        v = Math.cos(a + da) * d;
      if (k === 0) hole.moveTo(u, v);
      else hole.lineTo(u, v);
    });
    hole.closePath();
    face.holes.push(hole);
  }
  b.slot = M.Metal;
  b.push()
    .translate(0.051, 0, 0)
    .rotate(0, Math.PI / 2, 0);
  b.geometry(
    new T.ExtrudeGeometry(face, {
      depth: 0.011,
      curveSegments: 16,
      bevelEnabled: true,
      bevelSegments: 1,
      bevelSize: 0.003,
      bevelThickness: 0.003,
    }),
    black,
  );
  b.pop();
  const disc = (x: number, y: number, z: number, radius: number, depth: number, col: T.Color, n = 18) => {
    b.push()
      .translate(x, y, z)
      .rotate(0, 0, -Math.PI / 2);
    b.geometry(new T.CylinderGeometry(radius * 0.93, radius, depth, n), col);
    b.pop();
  };
  disc(0.069, 0, 0, 0.098, 0.022, black);
  disc(0.097, 0, 0, 0.053, 0.063, steel);
  disc(0.134, 0, 0, 0.046, 0.015, black);
  disc(0.143, 0, 0, 0.032, 0.005, steel);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    disc(0.092, 0.07 * Math.cos(a), 0.07 * Math.sin(a), 0.012, 0.023, nut, 6);
  }
  return cleanGeometry(b.build());
}
