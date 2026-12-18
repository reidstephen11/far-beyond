import * as T from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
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

// Erode the display surface only. Keep the original hull for tyres, recovery
// and submerged cobbles. NPS, Erosion and Cliff Formation, Chaco Culture.
// https://www.nps.gov/chcu/learn/nature/erosion-and-cliff-formation.htm
export function outcrop(rock) {
  const points = [];
  for (let i = 0; i < rock.vertices.length; i += 3) points.push(new T.Vector3().fromArray(rock.vertices, i));
  const hull = new ConvexGeometry(points);
  if (rock.bed || rock.r < 0.32) return hull;

  const { x, s, topY, r } = rock;
  const phase = 13.72 * x + 8.34 * s;
  const { sin, cos, min, max, abs } = Math;
  const p = hull.attributes.position;
  let faces = [];
  for (let i = 0; i < p.count; i += 3)
    faces.push([0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(p, i + k)));
  hull.dispose();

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
  return toCreasedNormals(geometry, rock.id.startsWith('fallen-') ? 1.05 : 0.64);
}

// A thin split face, a steep broken end and an offset lower face. Use the
// same small batches as before even when there are thousands of fragments.
export function shard(seed) {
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
    points.push(new T.Vector3(x * (0.62 + 0.18 * q) - 0.1, 0.74 + 0.19 * x + 0.06 * q, z * 0.72));
    points.push(new T.Vector3(0.84 * x + 0.09, -0.72 + 0.17 * q, 0.83 * z));
  }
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
