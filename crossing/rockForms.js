import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexHull } from 'three/addons/math/ConvexHull.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Split the whole surface at a plane, including both faces of every shared
// edge. This lets a recessed layer turn a corner without opening a hole.
function slice(faces, distance) {
  const result = [];
  for (const face of faces) {
    const values = face.map(distance);
    if (Math.min(...values) >= 0 || Math.max(...values) <= 0) {
      result.push(face);
      continue;
    }
    const low = [],
      high = [];
    for (let i = 0; i < face.length; i++) {
      const j = (i + 1) % face.length,
        a = values[i],
        b = values[j];
      if (a <= 0) low.push(face[i]);
      if (a >= 0) high.push(face[i]);
      if (a * b < 0) {
        const edge = face[i].clone().lerp(face[j], a / (a - b));
        low.push(edge);
        high.push(edge);
      }
    }
    result.push(low, high);
  }
  return result;
}

// Subdivide the exposed edges before carving the bedding. Each edge uses
// the two opposite vertices for its curve, so both faces meet exactly.
// Limit how far a corner can recede from the original solid.
function wornFaces(points, rock) {
  const hull = new ConvexHull().setFromPoints(points);
  // Coffs already adds arcs to some rocks. Skip the extra subdivision
  // on those densely sampled rims.
  if (points.length > 4 * rock.ring + 1)
    return hull.faces.map(({ edge }) => [edge.head().point, edge.next.head().point, edge.prev.head().point]);
  const bank = rock.anchor || rock.id.startsWith('cut-');
  const radius = Math.min(rock.r * 0.2, bank ? 0.18 : 0.065);
  const faces = roundHull(hull, radius);
  // The tall cut banks have long, straight breaks. Round their remaining
  // ridges once more without adding detail to the entire road.
  if (!rock.id.startsWith('cut-')) return faces;
  const rounded = new ConvexHull().setFromPoints([...new Set(faces.flat())]);
  return roundHull(rounded, 0.085);
}

function roundHull(hull, radius) {
  const { sin, cos } = Math;
  function wear(p, target) {
    const local = sin(p.x * 3.7 + p.z * 2.8) * cos(p.y * 6.3 - p.z * 3.1);
    const move = target.sub(p);
    // A worn lip undulates along its length, even between corners.
    const q = move.clampLength(0, radius).add(p);
    const ridge = sin(5.2 * q.x - q.z * 4 + sin(q.y * 4.8));
    const bedding = cos(9.1 * q.y - 1.8 * q.x + q.z * 0.93);
    const shift = (0.58 * local + 0.42 * bedding) * radius * 0.26;
    q.x += shift;
    q.z += 0.21 * radius * ridge;
    q.y += 0.19 * radius * local;

    return q.sub(p).clampLength(0, radius).add(p);
  }
  // Loop subdivision. Walk the neighbouring triangles once per corner
  // and give each shared edge a single new point.
  const corners = new Map(),
    edges = new Map();
  function corner(edge) {
    const p = edge.head().point;
    if (!corners.has(p)) {
      const mean = new T.Vector3();
      let e = edge,
        n = 0;
      do {
        mean.add(e.tail().point);
        n++;
        e = e.next.twin;
      } while (e !== edge);
      const target = p.clone().lerp(mean.multiplyScalar(1 / n), n === 3 ? 0.5625 : 0.375);
      corners.set(p, wear(p, target));
    }
    return corners.get(p);
  }
  function midpoint(e) {
    if (edges.has(e.twin)) return edges.get(e.twin);
    const p = e.head().point.clone().lerp(e.tail().point, 0.5);
    const across = e.next.head().point.clone().lerp(e.twin.next.head().point, 0.5);
    const q = wear(p, p.clone().lerp(across, 0.25));
    edges.set(e, q);
    return q;
  }
  const faces = [];
  for (const { edge } of hull.faces) {
    const a = midpoint(edge),
      b = midpoint(edge.next),
      c = midpoint(edge.prev);
    faces.push([a, corner(edge), b], [b, corner(edge.next), c], [c, corner(edge.prev), a], [a, b, c]);
  }
  return faces;
}

// Erode the display surface only. Keep the original hull for tyres, recovery
// and submerged cobbles. NPS, Erosion and Cliff Formation, Chaco Culture.
// https://www.nps.gov/chcu/learn/nature/erosion-and-cliff-formation.htm
export function outcrop(rock) {
  const points = [];
  for (let i = 0; i < rock.vertices.length; i += 3) points.push(new T.Vector3().fromArray(rock.vertices, i));
  if (rock.bed || rock.r < 0.32) return new ConvexGeometry(points);

  const { x, s, topY, r } = rock;
  const phase = 13.72 * x + 8.34 * s;
  const { sin, cos, min, max, abs } = Math;
  let faces = wornFaces(points, rock);

  // Some blocks split across their tops, others lose a softer bed under
  // the lip. Nearby pieces share the direction of the bedding and joints.
  const joint = sin(phase) > 0.27;
  const angle = 0.38 + 0.21 * sin(s * 0.17);
  const cuts = [];
  function groove(plane, width, vertical) {
    for (const level of [-1.45, 0, 0.65]) faces = slice(faces, (v) => plane(v) - level * width);
    cuts.push({ plane, width, vertical });
  }
  if (joint || (rock.anchor && cos(phase) > 0))
    groove(
      (v) => (v.x - x) * cos(angle) + (v.z + s) * sin(angle) + 0.16 * (v.y - topY) - 0.43 * r * cos(phase),
      min(1, r) * 0.047,
      true,
    );
  if (!joint || rock.anchor) {
    const bed = (v) => v.y - topY + (v.z + s) * 0.14 + (v.x - x) * 0.06;
    const depth = min(0.33, r * (0.2 + 0.09 * cos(phase)));
    groove((v) => bed(v) + depth, min(1, r) * 0.077, false);
    if (rock.anchor && r > 1.1) groove((v) => bed(v) + depth + 0.38 + 0.15 * sin(phase), 0.113, false);
  }

  const vertices = [],
    shade = [];
  for (const face of faces) {
    const ring = face.map((v) => {
      const u = v.x - x,
        w = v.z + s;
      let split = 0,
        recess = 0;
      for (const { plane, width, vertical } of cuts) {
        const d = plane(v) / width;
        const cut = max(0, 1 - abs(d) / (d > 0 ? 0.65 : 1.45));
        if (vertical) split = cut;
        else recess = max(recess, cut);
      }
      const wear = 0.66 + 0.24 * sin(phase + 4 * u - 3 * w) + 0.1 * cos(14 * w + 9 * u);
      // Taper the recess into the intact ends. Cap the setback at 45 mm
      // and the depth of a crack under a tyre at 22 mm.
      const inset = min(0.09, 0.045 / max(0.25, Math.hypot(u, w))) * max(split, recess) * wear;
      return {
        position: [v.x - u * inset, v.y - 0.022 * split * wear, v.z - w * inset],
        light: 1 - max(split * 0.72, recess * 0.59) * wear,
      };
    });
    for (let i = 2; i < ring.length; i++) {
      for (const point of [ring[0], ring[i - 1], ring[i]]) {
        vertices.push(...point.position);
        shade.push(point.light);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('recess', new T.Float32BufferAttribute(shade, 1));
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  return toCreasedNormals(geometry, 1.15);
}

// A thin split face, a steep broken end and an offset lower face. Use the
// same small batches as before even when there are thousands of fragments.
export function shard(seed, plain = false) {
  const points = [];
  const outline = [
    [-1, -0.24],
    [-0.67, -0.84],
    [0.51, -0.73],
    [1, -0.17],
    [0.58, 0.83],
    [-0.43, 0.71],
  ];
  for (const [x, z] of outline) {
    const q = Math.sin(7 * x + 2 * z + seed);
    points.push(new T.Vector3(x, 0.22 + 0.24 * q, z));
    // Only the outline, a top and a bottom, for chips seen from far away.
    if (plain) continue;
    points.push(new T.Vector3(x * (0.62 + 0.18 * q) - 0.1, 0.74 + 0.19 * x + 0.06 * q, z * 0.72));
    points.push(new T.Vector3(0.84 * x + 0.09, -0.72 + 0.17 * q, 0.83 * z));
  }
  if (plain) points.push(new T.Vector3(-0.1, 0.8, 0), new T.Vector3(0.09, -0.75, 0));
  const g = new ConvexGeometry(points);
  const p = g.attributes.position,
    uv = [];
  for (let i = 0; i < p.count; i++) uv.push(0.5 + p.getX(i) * 0.47, 0.5 + p.getZ(i) * 0.46);
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}

// Water attacks joints from several sides, rounding corners fastest while
// leaving broad faces. https://www.nps.gov/jotr/learn/nature/geologicformations.htm
export function granite(seed) {
  const g = new RoundedBoxGeometry(1.83, 1.92, 1.82, 2, 0.56 + 0.23 * Math.sin(seed));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const flank = 0.35 * Math.max(0, x + 0.71 * z + 0.33 * y - 0.78);
    const k = 1 + 0.063 * Math.sin(4 * x + seed + 2 * y) * Math.cos(3 * z - seed) - flank;
    p.setXYZ(i, x * k + 0.12 * y * Math.sin(seed), y * k - 0.13 * x + 0.06 * z, z * k + 0.09 * x);
  }
  return toCreasedNormals(g, 0.95);
}
