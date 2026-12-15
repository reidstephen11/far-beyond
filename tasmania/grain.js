import * as T from 'three';
import { stream } from '../crossing/fracture.js';

// One seamless tile for broad patches, broken edges and fine spray. Generate
// once, so none of these effects need fresh noise calculations per pixel.
function texture() {
  const n = 256,
    rand = stream(546),
    data = new Uint8Array(n * n * 4);
  const layers = [4, 8, 16, 32, 64, 128, 256].map((size) => {
    const a = Float32Array.from({ length: size * size }, () => rand());
    return (x, y) => {
      const px = (x * size) / n,
        py = (y * size) / n;
      const col = Math.floor(px),
        row = Math.floor(py),
        next = (col + 1) % size;
      const u = px - col,
        v = py - row,
        tx = u * u * (3 - 2 * u),
        ty = v * v * (3 - 2 * v);
      const i = row * size,
        j = ((row + 1) % size) * size;
      return (
        (a[i + col] * (1 - tx) + a[i + next] * tx) * (1 - ty) +
        (a[j + col] * (1 - tx) + a[j + next] * tx) * ty
      );
    };
  });
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const [a, b, c, d, e, f, g] = layers.map((layer) => layer(x, y));
      data[i] = 255 * (a * 0.47 + b * 0.27 + c * 0.15 + d * 0.08 + e * 0.03);
      data[i + 1] = 255 * (c * 0.42 + d * 0.28 + e * 0.18 + f * 0.12);
      data[i + 2] = 255 * (e * 0.29 + f * 0.26 + g * 0.45);
      data[i + 3] = 255;
    }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
let tile;
export function grain() {
  return (tile ??= texture());
}
