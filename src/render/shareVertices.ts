import type { BufferAttribute, BufferGeometry } from 'three';

/**
 * Point every corner that matches an earlier one exactly at that one, so the graphics chip works
 * it out once. The body builders give each triangle its own three corners, and dirt, dents and
 * paint rely on that, so the corners all stay in place and only the drawing order changes.
 * `full` is the order with every corner its own, for doing it again after a repaint.
 */
export function shareVertices(geometry: BufferGeometry, full: BufferAttribute = geometry.index!): void {
  const index = geometry.index!;
  const values = Object.values(geometry.attributes).map(({ array, itemSize }) => ({
    itemSize,
    // Compare the bits, which is exact and quicker to mix than decimals.
    array:
      array instanceof Float32Array ? new Uint32Array(array.buffer, array.byteOffset, array.length) : array,
  }));
  const same = (a: number, b: number) =>
    values.every(({ array, itemSize }) => {
      for (let k = 0; k < itemSize; k++)
        if (array[a * itemSize + k] !== array[b * itemSize + k]) return false;
      return true;
    });
  let size = 1024;
  while (size < index.count * 2) size *= 2;
  const table = new Int32Array(size).fill(-1);
  for (let i = 0; i < index.count; i++) {
    const vertex = full.getX(i);
    let hash = 0;
    for (const { array, itemSize } of values)
      for (let k = 0; k < itemSize; k++)
        hash = Math.imul(hash ^ array[vertex * itemSize + k], 0x9e3779b1) ^ (hash >>> 15);
    let at = (hash ^ (hash >>> 13)) & (size - 1);
    while (table[at] >= 0 && !same(table[at], vertex)) at = (at + 1) & (size - 1);
    if (table[at] < 0) table[at] = vertex;
    index.setX(i, table[at]);
  }
  index.needsUpdate = true;
}
