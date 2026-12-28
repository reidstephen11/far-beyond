import * as T from 'three';

/**
 * Hills and valleys beyond the track. Splits a grid of land into `across` by `down` parts, so those out of
 * view are skipped, and draws them after the ground, so nothing hidden behind it is painted. The TV uses
 * every second point, about four dots apart on its screen. On phones the mesh stays whole.
 */
export function farLand(mesh, across, down = 1) {
  const tv = globalThis.tvConvoy;
  if (!tv && globalThis.matchMedia?.('(pointer: coarse)').matches) return [mesh];
  const step = tv ? 2 : 1;
  const { geometry, material } = mesh,
    { widthSegments: n, heightSegments: m } = geometry.parameters,
    position = geometry.attributes.position,
    point = new T.Vector3();
  // Whole pairs of cells in each part, so neighbours share the same points.
  const size = (cells, parts) => 2 * Math.ceil(cells / parts / 2),
    wide = size(n, across),
    tall = size(m, down);
  const parts = [];
  for (let top = 0; top < m; top += tall)
    for (let left = 0; left < n; left += wide) {
      const index = [],
        box = new T.Box3();
      for (let j = top; j < Math.min(m, top + tall); j += step)
        for (let i = left; i < Math.min(n, left + wide); i += step) {
          const right = Math.min(n, i + step) - i,
            a = j * (n + 1) + i,
            b = Math.min(m, j + step) * (n + 1) + i;
          index.push(a, b, a + right, b, b + right, a + right);
        }
      for (const i of index) box.expandByPoint(point.fromBufferAttribute(position, i));
      const g = new T.BufferGeometry();
      for (const [name, attribute] of Object.entries(geometry.attributes)) g.setAttribute(name, attribute);
      g.setIndex(index);
      g.boundingSphere = box.getBoundingSphere(new T.Sphere());
      const part = new T.Mesh(g, material);
      part.renderOrder = 2.45;
      parts.push(part);
    }
  return parts;
}
