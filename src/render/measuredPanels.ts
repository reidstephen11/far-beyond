import * as T from 'three';
import { VehicleBuilder as Builder, VehicleMaterial as M, type VehicleMaterialId } from './vehicleGeometry';
import { outline, press, smooth } from './bodyPanels';

/**
 * Tools for body panels drawn from measurements: a panel is an outline in two coordinates (distance
 * and height, or length and height) laid on a curved surface.
 */
export type Line = [x: number, y: number][];
export type Surface = (x: number, y: number) => T.Vector3;

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp;

/** A smooth line through [z, value] stations. */
export function through(stations: [number, number][]) {
  const last = stations.length - 1;
  const slope = (i: number) => {
    const a = stations[Math.max(0, i - 1)],
      c = stations[Math.min(last, i + 1)];
    return (c[1] - a[1]) / (c[0] - a[0]);
  };
  return (z: number) => {
    if (z <= stations[0][0]) return stations[0][1];
    if (z >= stations[last][0]) return stations[last][1];
    const i = stations.findIndex(([at]) => at > z) - 1;
    const [z0, a] = stations[i],
      [z1, c] = stations[i + 1],
      d = z1 - z0,
      t = (z - z0) / d;
    return (
      a * (1 + 2 * t) * (1 - t) ** 2 +
      c * t * t * (3 - 2 * t) +
      d * (slope(i) * t * (1 - t) ** 2 - slope(i + 1) * t * t * (1 - t))
    );
  };
}

/** Points along a line no further apart than `step`. */
export function dense(line: Line, step = 0.03): Line {
  return line.flatMap(([x, y], i) => {
    if (!i) return [[x, y]] as Line;
    const [px, py] = line[i - 1],
      n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) / step));
    return Array.from({ length: n }, (_, k): [number, number] => [
      mix(px, x, (k + 1) / n),
      mix(py, y, (k + 1) / n),
    ]);
  });
}
/** A smooth curve through a line's points, and a line with its corners rounded off. */
export const curve = (line: Line): Line => smooth(line.map(([x, y]) => v(x, y, 0))).map((p) => [p.x, p.y]);
export const rounded = (corners: [number, number, number?][]): Line =>
  outline(corners, (x, y) => v(x, y, 0)).map((p) => [p.x, p.y]);
/** The same number of points, evenly spaced, on any line. */
export function even(line: Line, n: number): Line {
  const run = [0];
  for (let i = 1; i < line.length; i++)
    run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return Array.from({ length: n + 1 }, (_, k) => {
    const at = (run[run.length - 1] * k) / n,
      i = Math.max(
        1,
        run.findIndex((r) => r >= at - 1e-9),
      ),
      t = (at - run[i - 1]) / (run[i] - run[i - 1] || 1);
    return [mix(line[i - 1][0], line[i][0], t), mix(line[i - 1][1], line[i][1], t)];
  });
}
/** A line moved sideways; positive goes to the left of its direction of travel. */
export const shifted = (line: Line, by: number, closed = false): Line =>
  line.map(([x, y], i) => {
    const n = line.length;
    const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
      c = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = c[0] - a[0],
      dy = c[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    return [x - (dy / l) * by, y + (dx / l) * by];
  });

/** One pressed panel of any outline, lying on a curved surface, with holes cut through it. */
export function sheet(
  b: Builder,
  s: number,
  edge: Line,
  at: Surface,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
  holes: Line[] = [],
  size = 0.045,
) {
  const flat = (line: Line) => line.map(([x, y]) => new T.Vector2(x, y));
  const points = [edge, ...holes].flat(),
    positions: number[] = [],
    normals: number[] = [];
  const step = 0.0015;
  const put = ([x, y]: Line[number]) => {
    const across = at(x + step, y).sub(at(x - step, y)),
      rise = at(x, y + step).sub(at(x, y - step));
    positions.push(...at(x, y).toArray());
    normals.push(...rise.cross(across).multiplyScalar(s).normalize().toArray());
  };
  // Halve the longest edge until all are short. Neighbours split a shared edge at the same places.
  const add = (p: Line[number], q: Line[number], r: Line[number]): void => {
    const [a, c, d] = [p, q, r].map((e) => at(...e));
    const pq = a.distanceTo(c),
      qr = c.distanceTo(d),
      rp = d.distanceTo(a),
      worst = Math.max(pq, qr, rp);
    if (worst <= size) {
      for (const e of s > 0 ? [p, r, q] : [p, q, r]) put(e);
      return;
    }
    if (pq < worst) return qr === worst ? add(q, r, p) : add(r, p, q);
    const m: Line[number] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    add(p, m, r);
    add(m, q, r);
  };
  for (const [i, j, k] of T.ShapeUtils.triangulateShape(flat(edge), holes.map(flat))) {
    const [p, q, r] = [points[i], points[j], points[k]];
    const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (turn > 0) add(p, q, r);
    else add(p, r, q);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  b.slot = slot;
  b.geometry(g, color);
}

export const lay = (line: Line, at: Surface, back = 0) => line.map(([x, y]) => at(x, y).add(v(0, 0, back)));
export const closed = (line: Line): Line => [...line, line[0]];
/** Sides of a hole, from its edge back to `depth`, facing the middle of it. */
export function well(
  b: Builder,
  rim: T.Vector3[],
  floor: T.Vector3[],
  color: T.Color,
  slot: VehicleMaterialId,
) {
  const middle = rim.reduce((sum, p) => sum.add(p), v(0, 0, 0)).divideScalar(rim.length);
  for (let i = 1; i < rim.length; i++)
    press(b, [rim.slice(i - 1, i + 1), floor.slice(i - 1, i + 1)], middle.clone().sub(rim[i]), color, slot);
}

/** The surface `depth` behind another, measured square to it. */
export const behind =
  (at: Surface, s: number, depth: number, step = 0.0015): Surface =>
  (x, y) => {
    const across = at(x + step, y).sub(at(x - step, y)),
      rise = at(x, y + step).sub(at(x, y - step));
    return at(x, y).addScaledVector(rise.cross(across).normalize(), -s * depth);
  };

/** The inside of a panel made with `sheet`, `depth` behind it. */
export function lining(
  b: Builder,
  s: number,
  edge: Line,
  at: Surface,
  depth: number,
  color: T.Color,
  slot: VehicleMaterialId = M.Rubber,
  holes: Line[] = [],
  size = 0.12,
) {
  const back = behind(at, s, depth);
  const inner: Surface = (u, y) => back(-u, y);
  const turned = (line: Line): Line => line.map(([x, y]) => [-x, y]);
  sheet(b, s, turned(edge), inner, color, slot, holes.map(turned), size);
}

/**
 * A panel given as rows of points, smooth all over. It faces (along a row) × (from row to row), or
 * the other way if `side` is negative. `centre` keeps the first column smooth across the middle of the car.
 */
export function quilt(
  b: Builder,
  rows: T.Vector3[][],
  side: number,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
  centre = false,
) {
  const width = rows[0].length,
    index: number[] = [];
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < width; i++) {
      const d = j * width + i,
        a = d - width - 1;
      if (side > 0) index.push(a, a + 1, d, a, d, d - 1);
      else index.push(a, d, a + 1, a, d - 1, d);
    }
  const g = new T.BufferGeometry().setFromPoints(rows.flat());
  g.setIndex(index);
  g.computeVertexNormals();
  if (centre) {
    const n = g.getAttribute('normal');
    for (let j = 0; j < rows.length; j++) {
      const k = j * width,
        l = Math.hypot(n.getY(k), n.getZ(k)) || 1;
      n.setXYZ(k, 0, n.getY(k) / l, n.getZ(k) / l);
    }
  }
  b.slot = slot;
  b.geometry(g, color);
}
