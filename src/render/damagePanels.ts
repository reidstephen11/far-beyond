import * as T from 'three';

/**
 * A broad door may have only four corners. Split long edges so it can
 * buckle in the middle too. Each triangle owns its three vertices, just
 * as the body builders produce them. Bisect both sides of a shared edge
 * at the same points, including the seals and the trim.
 */
export function splitPanels(g: T.BufferGeometry) {
  const pos = g.getAttribute('position').array;
  const order: number[] = [],
    midpoints: number[] = [];
  const vertices = pos.length / 3;
  let maxEdgeSquared = 0;
  const coord = (i: number, k: number) => (i < vertices ? pos[3 * i + k] : midpoints[(i - vertices) * 5 + k]);
  const d2 = (a: number, b: number) =>
    (coord(a, 0) - coord(b, 0)) ** 2 + (coord(a, 1) - coord(b, 1)) ** 2 + (coord(a, 2) - coord(b, 2)) ** 2;
  function cut(a: number, b: number, c: number, level: number) {
    const ab = d2(a, b),
      bc = d2(b, c),
      ca = d2(c, a);
    const longest = Math.max(ab, bc, ca);
    if (longest < 0.46 ** 2 || level === 0) {
      maxEdgeSquared = Math.max(maxEdgeSquared, longest);
      order.push(a, b, c);
      return;
    }
    if (longest === bc) [a, b, c] = [b, c, a];
    else if (longest === ca) [a, b, c] = [c, a, b];
    const m = vertices + midpoints.length / 5;
    for (let k = 0; k < 3; k++) midpoints.push((coord(a, k) + coord(b, k)) / 2);
    midpoints.push(a, b);
    cut(a, m, c, level - 1);
    cut(m, b, c, level - 1);
  }
  for (let i = 0; i < vertices; i += 3) cut(i, i + 1, i + 2, 4);
  // A vertex is at most two thirds of the longest edge from the face centre.
  const faceRadius = (2 * Math.sqrt(maxEdgeSquared)) / 3;
  if (!midpoints.length) return faceRadius;
  for (const [name, attr] of Object.entries(g.attributes)) {
    const n = attr.itemSize;
    const tmp = new Float32Array((vertices + midpoints.length / 5) * n);
    tmp.set(attr.array);
    for (let i = 0; i < midpoints.length; i += 5) {
      const a = midpoints[i + 3] * n,
        b = midpoints[i + 4] * n;
      for (let k = 0; k < n; k++) tmp[(vertices + i / 5) * n + k] = (tmp[a + k] + tmp[b + k]) / 2;
    }
    const data = new Float32Array(order.length * n);
    for (let i = 0; i < order.length; i++)
      for (let k = 0; k < n; k++) data[i * n + k] = tmp[order[i] * n + k];
    g.setAttribute(name, new T.BufferAttribute(data, n));
  }
  return faceRadius;
}
