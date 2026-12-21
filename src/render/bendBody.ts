import * as THREE from 'three';

/**
 * Halves every triangle with an edge longer than `limit` allows at that edge's middle, until none
 * is. Neighbours share their edges and so split them at the same points, which keeps the panels
 * free of cracks.
 */
function splitLong(
  source: THREE.BufferGeometry,
  limit: (zone: number, y: number, z: number) => number,
): THREE.BufferGeometry {
  const names = Object.keys(source.attributes),
    attrs = names.map((n) => source.getAttribute(n)),
    sizes = attrs.map((a) => a.itemSize),
    offsets = sizes.map((_, i) => sizes.slice(0, i).reduce((sum, n) => sum + n, 0));
  const at = offsets[names.indexOf('position')],
    tag = offsets[names.indexOf('tag')];
  const out: number[][] = [];
  const read = (i: number) =>
    attrs.flatMap((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  // An edge's length as a share of what is allowed there.
  const stretch = (a: number[], b: number[]) =>
    Math.hypot(a[at] - b[at], a[at + 1] - b[at + 1], a[at + 2] - b[at + 2]) /
    limit(a[tag], (a[at + 1] + b[at + 1]) / 2, (a[at + 2] + b[at + 2]) / 2);
  const add = (a: number[], b: number[], c: number[]): void => {
    const ab = stretch(a, b),
      bc = stretch(b, c),
      ca = stretch(c, a),
      worst = Math.max(ab, bc, ca);
    if (worst <= 1) {
      out.push(a, b, c);
      return;
    }
    if (ab < worst && bc === worst) return add(b, c, a);
    if (ab < worst) return add(c, a, b);
    const m = a.map((value, k) => (value + b[k]) / 2);
    add(a, m, c);
    add(m, b, c);
  };
  for (let i = 0; i < attrs[0].count; i += 3) add(read(i), read(i + 1), read(i + 2));
  const g = new THREE.BufferGeometry();
  names.forEach((name, n) => {
    const data = new Float32Array(out.length * sizes[n]);
    out.forEach((v, i) => {
      for (let k = 0; k < sizes[n]; k++) data[i * sizes[n] + k] = v[offsets[n] + k];
    });
    g.setAttribute(name, new THREE.BufferAttribute(data, sizes[n]));
  });
  source.dispose();
  return g;
}

/**
 * Move every point of a finished body through `bend`, turning the normals to match. Panels are
 * first split as finely as `limit` asks, so that they can follow the curve.
 */
export function bendBody(
  source: THREE.BufferGeometry,
  limit: (zone: number, y: number, z: number) => number,
  bend: (point: THREE.Vector3, zone: number) => unknown,
): THREE.BufferGeometry {
  const g = splitLong(source, limit);
  const pos = g.getAttribute('position'),
    normal = g.getAttribute('normal'),
    tags = g.getAttribute('tag');
  const at = new THREE.Vector3(),
    n = new THREE.Vector3(),
    axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    back = new THREE.Vector3(),
    turn = new THREE.Matrix3();
  const step = 0.0005;
  for (let i = 0; i < pos.count; i++) {
    const zone = tags.getX(i) as number;
    axes.forEach((axis, k) => {
      axis.fromBufferAttribute(pos, i);
      back.copy(axis);
      axis.setComponent(k, axis.getComponent(k) + step);
      back.setComponent(k, back.getComponent(k) - step);
      bend(axis, zone);
      bend(back, zone);
      axis.sub(back).multiplyScalar(0.5 / step);
    });
    turn
      .set(axes[0].x, axes[1].x, axes[2].x, axes[0].y, axes[1].y, axes[2].y, axes[0].z, axes[1].z, axes[2].z)
      .invert()
      .transpose();
    n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
    // On the edge of the spare's clearance there is no slope to follow: keep the old normal.
    if (Number.isFinite(n.x + n.y + n.z) && n.lengthSq() > 0.5) normal.setXYZ(i, n.x, n.y, n.z);
    at.fromBufferAttribute(pos, i);
    bend(at, zone);
    pos.setXYZ(i, at.x, at.y, at.z);
  }
  return g;
}
