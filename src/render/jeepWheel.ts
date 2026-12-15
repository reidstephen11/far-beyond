import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { mudTyre } from './mudTyre';
import { cleanGeometry } from './bodyRefinement';

// Five recessed graphite spokes with a machined outer lip and five exposed studs.
export function jeepWheel(t: VehicleTuning) {
  const b = new VehicleBuilder();
  mudTyre(b, t);
  const graphite = new T.Color('#484746'),
    silver = new T.Color('#a5a8a7'),
    dark = new T.Color('#242326');
  const disc = (x: number, r: number, d: number, col: T.Color, n = 26) => {
    b.slot = M.Metal;
    b.tag = Z.Trim;
    b.push()
      .translate(x, 0, 0)
      .rotate(0, 0, -Math.PI / 2);
    b.geometry(new T.CylinderGeometry(r * 0.945, r, d, n), col);
    b.pop();
  };
  b.ring(0.132, 0, 0, 0.18, 0.006, silver, M.Metal, 'x');
  b.ring(0.123, 0, 0, 0.162, 0.008, graphite, M.Metal, 'x');
  disc(0.083, 0.076, 0.045, graphite);
  for (let j = 0; j < 5; j++) {
    b.push().rotate((j * 2 * Math.PI) / 5, 0, 0);
    const spoke = new T.Shape();
    spoke.moveTo(-0.032, 0.052);
    spoke.quadraticCurveTo(-0.019, 0.119, -0.045, 0.168);
    spoke.lineTo(0.045, 0.168);
    spoke.quadraticCurveTo(0.019, 0.119, 0.032, 0.052);
    spoke.closePath();
    const g = new T.ExtrudeGeometry(spoke, {
      depth: 0.024,
      bevelSegments: 2,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      curveSegments: 4,
    });
    g.rotateY(Math.PI / 2);
    g.rotateZ(-0.22);
    g.translate(0.067, 0, 0);
    b.geometry(g, graphite);
    b.push()
      .rotate(Math.PI / 5, 0, 0)
      .translate(0, 0.057, 0);
    disc(0.108, 0.015, 0.009, dark, 12);
    disc(0.115, 0.009, 0.015, silver, 6);
    b.pop();
    b.pop();
  }
  disc(0.104, 0.041, 0.036, graphite);
  disc(0.126, 0.034, 0.012, dark);
  b.ring(0.133, 0, 0, 0.024, 0.0025, silver, M.Metal, 'x');
  return cleanGeometry(b.build());
}
