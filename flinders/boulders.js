// Quartzite blocks: flat broken faces with worn edges. The solid shape uses the same points.
import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';

const { cos, sin, exp, log, sqrt } = Math;
export const SHAPES = 10;
function planes(seed) {
  const rnd = stream(911 + 77 * seed),
    faces = [];
  const n = 9 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    // Spread the faces around the block, then lean each one its own way.
    const y = 1 - (2 * (i + 0.5)) / n,
      a = i * 2.39996 + rnd() * 0.9,
      r = sqrt(1 - y * y);
    const d = new T.Vector3(
      r * cos(a) + (rnd() - 0.5) * 0.5,
      y + (rnd() - 0.5) * 0.5,
      r * sin(a) + (rnd() - 0.5) * 0.5,
    );
    faces.push([d.normalize(), 0.7 + 0.3 * rnd()]);
  }
  return faces;
}
const all = Array.from({ length: SHAPES }, (_, i) => planes(i));
function radius(shape, d, hard) {
  let sum = 0;
  for (const [n, h] of all[shape]) {
    const k = d.dot(n);
    if (k > 0.05) sum += exp((hard * k) / h);
  }
  return hard / log(sum);
}
export function boulder(shape, detail) {
  const g = mergeVertices(
    new T.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'),
  );
  const p = g.attributes.position,
    d = new T.Vector3();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    d.multiplyScalar(
      radius(shape, d, 17) * (detail > 3 ? 1 + 0.012 * sin(9 * d.x + shape) * cos(8 * d.z + 5 * d.y) : 1),
    );
    p.setXYZ(i, d.x, d.y, d.z);
  }
  g.computeVertexNormals();
  return g;
}
const hulls = [];
/** Points of one block in the world, for the physics. */
export function solid(shape, matrix) {
  const unit = (hulls[shape] ??= boulder(shape, 2).attributes.position);
  const out = new Float32Array(unit.count * 3),
    v = new T.Vector3();
  for (let i = 0; i < unit.count; i++)
    v.fromBufferAttribute(unit, i)
      .applyMatrix4(matrix)
      .toArray(out, 3 * i);
  return out;
}
