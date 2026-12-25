// The skin of the salt: many-sided plates with a thin, low ridge around each one.
import * as T from 'three';
import { stream } from '../crossing/fracture.js';

/** Metres across which the picture repeats. */
export const SPAN = 11;
let tile;
/** Red and green tilt the light, blue is the ridges and alpha is a fine grain. */
export function crustPicture() {
  if (tile) return tile;
  const n = 512,
    cells = 8,
    rnd = stream(733),
    { floor, hypot, max, min, exp } = Math;
  const at = Array.from({ length: cells * cells }, () => [rnd(), rnd(), rnd()]);
  const high = new Float32Array(n * n),
    ridge = new Float32Array(n * n);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = (x * cells) / n,
        v = (y * cells) / n,
        i = floor(u),
        j = floor(v);
      let first = 9,
        second = 9,
        px = 0,
        py = 0,
        qx = 0,
        qy = 0,
        tone = 0;
      for (let b = -2; b <= 2; b++)
        for (let a = -2; a <= 2; a++) {
          const [cx, cy, t] = at[((j + b + cells) % cells) * cells + ((i + a + cells) % cells)];
          const dx = i + a + 0.12 + 0.76 * cx - u,
            dy = j + b + 0.12 + 0.76 * cy - v,
            d = hypot(dx, dy);
          if (d < first) {
            second = first;
            qx = px;
            qy = py;
            first = d;
            px = dx;
            py = dy;
            tone = t;
          } else if (d < second) {
            second = d;
            qx = dx;
            qy = dy;
          }
        }
      // Distance to the line half way between the two nearest plates.
      const gap = hypot(qx - px, qy - py) || 1,
        edge = ((qx + px) * (qx - px) + (qy + py) * (qy - py)) / (2 * gap);
      const lip = exp(-((edge / 0.03) ** 2));
      ridge[y * n + x] = lip;
      high[y * n + x] = 0.045 * lip * (0.35 + 0.65 * tone) + 0.012 * exp(-edge / 0.12);
    }
  const data = new Uint8Array(n * n * 4),
    step = SPAN / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = y * n + x,
        g = rnd();
      const dx = high[y * n + ((x + 1) % n)] - high[y * n + ((x + n - 1) % n)],
        dy = high[((y + 1) % n) * n + x] - high[((y + n - 1) % n) * n + x];
      const tilt = (d) => 255 * min(1, max(0, 0.5 + (0.5 * d) / (2 * step)));
      data.set(
        [tilt(dx) + 14 * (rnd() - 0.5), tilt(dy) + 14 * (rnd() - 0.5), 255 * ridge[k], 255 * g],
        4 * k,
      );
    }
  tile = new T.DataTexture(data, n, n);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.magFilter = T.LinearFilter;
  tile.minFilter = T.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.anisotropy = globalThis.tvConvoy ? 4 : 8;
  tile.needsUpdate = true;
  return tile;
}
