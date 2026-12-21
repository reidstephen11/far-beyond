import * as T from 'three';
import {
  BodyZone as Z,
  VehicleBuilder as Builder,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';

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

// Set each corner back along its two edges before rounding it. This also
// handles the very different radii at the foot and top of a windscreen.
type Corner = [height: number, length: number, setback?: number];
export function outline(corners: Corner[], point: (y: number, z: number) => T.Vector3) {
  const p = corners.map(([y, z]) => point(y, z));
  return p.flatMap((c, i) => {
    const r = corners[i][2];
    if (!r) return [c];
    const end = (q: T.Vector3) => c.clone().lerp(q, Math.min(0.49, r / c.distanceTo(q)));
    return new T.QuadraticBezierCurve3(
      end(p[(i + p.length - 1) % p.length]),
      c,
      end(p[(i + 1) % p.length]),
    ).getPoints(5);
  });
}

// A single stamped side frame, with actual holes for the windows. Both
// faces and the returns share the very same edges, including at the posts.
export function cabFrame(
  b: Builder,
  out: T.Vector3,
  perimeter: T.Vector3[],
  panes: T.Vector3[][],
  paint: T.Color,
  rubber: T.Color,
  tint: T.Color,
) {
  const project = (line: T.Vector3[]) => line.map((p) => new T.Vector2(p.z, p.y));
  const triangles = T.ShapeUtils.triangulateShape(project(perimeter), panes.map(project));
  const points = [perimeter, ...panes].flat();
  const inner = (p: T.Vector3) => p.clone().addScaledVector(out, -0.036);
  const lining = points.map(inner);
  const inward = out.clone().negate();
  for (const tri of triangles) {
    face(
      b,
      tri.map((i) => points[i]),
      out,
      paint,
    );
    face(
      b,
      tri.map((i) => lining[i]),
      inward,
      rubber,
      M.Fabric,
    );
  }
  for (const [i, line] of [perimeter, ...panes].entries()) {
    for (let j = 0; j < line.length; j++) {
      const a = line[j],
        c = line[(j + 1) % line.length];
      const normal = c.clone().sub(a).cross(out).multiplyScalar(out.x);
      face(
        b,
        [a, c, inner(c), inner(a)],
        i ? normal.negate() : normal,
        i ? rubber : paint,
        i ? M.Rubber : M.Paint,
      );
    }
    if (!i) continue;
    b.tag = Z.Glass;
    const glass = line.map((p) => p.clone().addScaledVector(out, -0.009));
    face(b, glass, out, tint, M.Glass);
    b.chain([...line, line[0]], 0.011, rubber, M.Rubber);
  }
}

// Roll the outside of the A-post from the windscreen to the side frame.
// A separate lining runs back to the headliner so the cockpit is enclosed
// even when the game hides the glass for the driver.
export function windscreenPost(
  b: Builder,
  out: T.Vector3,
  base: T.Vector3,
  top: T.Vector3,
  foot: T.Vector3,
  edge: T.Vector3[],
  paint: T.Color,
  lining: T.Color,
) {
  b.tag = Z.Sides;
  const screen = [base, top],
    pillar = [foot, edge[0]];
  const fold = screen.map((p, i) =>
    p
      .clone()
      .lerp(pillar[i], 0.58)
      .add(new T.Vector3(0.007 * out.x, 0.005, -0.008)),
  );
  press(b, [screen, fold, pillar], new T.Vector3(out.x, 0.5, -1), paint);
  const inward = new T.Vector3(-out.x, -0.6, 1);
  const inside = (p: T.Vector3) => p.clone().addScaledVector(out, -0.036);
  const back = pillar.map(inside);
  const seam = screen.map((p) => p.clone().add(new T.Vector3(-0.007 * out.x, 0, 0.009)));
  press(b, [screen, seam, back], inward, lining, M.Fabric);
  const rail = edge.map(inside);
  const ceiling = rail.map((p) => p.clone().add(new T.Vector3(-0.091 * out.x, 0.016, 0)));
  ceiling[0] = seam[1];
  press(b, [rail, ceiling], inward, lining, M.Fabric);
  face(b, [fold[1], top, edge[0]], new T.Vector3(out.x, 0.5, -1), paint);

  b.rod(base, top, 0.011, lining, M.Rubber);
}

// A mirror pod in one piece, open at the back for the glass. Each ring is a
// rounded rectangle further back; the last rings turn in to form the lip.
// The panel below the seam is a different colour.
type Ring = [z: number, halfWidth: number, halfHeight: number, r: number];
export function mirrorPod(b: Builder, rings: Ring[], seam: number, upper: T.Color, lower: T.Color) {
  b.tag = Z.Trim;
  for (const up of [1, -1]) {
    const points = rings.flatMap(([z, x, y, r]) =>
      outline(
        [
          [seam, up * x],
          [up * y, up * x, r],
          [up * y, -up * x, r],
          [seam, -up * x],
        ],
        (h, w) => new T.Vector3(w, h, z),
      ),
    );
    const n = points.length / rings.length,
      index: number[] = [];
    for (let i = 1; i < n; i++) {
      // Close the front, then join each ring to the one behind it.
      if (i > 1) index.push(0, i, i - 1);
      for (let k = i; k + n < points.length; k += n) index.push(k - 1, k, k + n, k - 1, k + n, k + n - 1);
    }
    const g = new T.BufferGeometry().setFromPoints(points);
    g.setIndex(index);
    g.computeVertexNormals();
    b.slot = up > 0 ? M.Paint : M.Rubber;
    b.geometry(g, up > 0 ? upper : lower);
  }
}

// A dark lip, a recessed edge and a shallow convex face. Use the existing
// sky reflection so the glass catches light without another camera.
export function mirrorInsert(
  b: Builder,
  width: number,
  height: number,
  depth: number,
  r: number,
  frame: T.Color,
) {
  const x = width / 2,
    y = height / 2;
  const rim = outline(
    [
      [y, x, r],
      [y, -x, r],
      [-y, -x, r],
      [-y, x, r],
    ],
    (h, w) => new T.Vector3(w, h, depth),
  );
  const out = new T.Vector3(0, 0, 1);
  b.tag = Z.Trim;
  face(b, rim.slice(), out, frame, M.Rubber);
  b.chain([...rim, rim[0]], 0.009, frame, M.Rubber);
  const lens = rim.map((p) => new T.Vector3(0.94 * p.x, 0.9 * p.y, p.z + 0.003));
  const points = [new T.Vector3(0, 0, depth + 0.007), ...lens];
  const g = new T.BufferGeometry().setFromPoints(points);
  const normals = points.map((p) => new T.Vector3(p.x * 1.6, p.y * 1.6, 1).normalize());
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      normals.flatMap((n) => n.toArray()),
      3,
    ),
  );
  g.setIndex(lens.flatMap((_, i) => [0, i + 1, 1 + ((i + 1) % lens.length)]));
  b.slot = M.Mirror;
  b.geometry(g, new T.Color('#b8cede'));
}
