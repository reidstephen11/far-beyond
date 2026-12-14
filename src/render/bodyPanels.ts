import * as T from 'three';
import { VehicleBuilder as Builder, VehicleMaterial as M, type VehicleMaterialId } from './vehicleGeometry';

export function face(
  b: Builder,
  points: T.Vector3[],
  out: T.Vector3,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
) {
  b.slot = slot;
  const [a, c, d] = points;
  if (c.clone().sub(a).cross(d.clone().sub(a)).dot(out) < 0) points.reverse();
  for (let i = 2; i < points.length; i++) b.tri(points[0], points[i - 1], points[i], color);
}

// Smooth the pressed sheet between successive sections. At each deliberate
// fold or panel gap begin a fresh run so the crease catches the light.
export function press(
  b: Builder,
  rows: T.Vector3[][],
  out: T.Vector3,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
) {
  const g = new T.BufferGeometry().setFromPoints(rows.flat()),
    indices: number[] = [];
  const width = rows[0].length;
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < width; i++) {
      const a = rows[j - 1][i - 1],
        dx = rows[j - 1][i].clone().sub(a),
        dy = rows[j][i - 1].clone().sub(a);
      const k = j * width + i,
        h = k - width - 1;
      if (dx.cross(dy).dot(out) > 0) indices.push(h, h + 1, k, h, k, k - 1);
      else indices.push(h, k, h + 1, h, k - 1, k);
    }
  g.setIndex(indices);
  g.computeVertexNormals();
  b.slot = slot;
  b.geometry(g, color);
}
export const smooth = (p: T.Vector3[]) =>
  new T.CatmullRomCurve3(p, false, 'catmullrom', 0.39).getPoints(4 * (p.length - 1));
