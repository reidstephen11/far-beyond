// The skin of the salt: white and grainy, lumpy underfoot, with a few broken scabs that show the mud.
// Drawn after photos of Lake Gairdner, Lake Hart and Lake Eyre. Dry salt there has no honeycomb of ridges.
import * as T from 'three';
import { stream } from '../crossing/fracture.js';

/** Metres across which the picture repeats. */
export const SPAN = 11;
let tile;
/** Red and green tilt the light, blue is the broken scabs and alpha is how pale the grains are. */
export function crustPicture() {
  if (tile) return tile;
  const n = 512,
    rnd = stream(733),
    { floor, hypot, max, min, abs } = Math;
  const high = new Float32Array(n * n),
    scab = new Float32Array(n * n),
    pale = new Float32Array(n * n);
  /** Adds soft noise that repeats with the picture: `cells` lumps across it, `tall` metres high. */
  const lumps = (cells, tall, folded = false) => {
    const at = Float32Array.from({ length: cells * cells }, rnd);
    const ease = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < n; y++) {
      const v = (y * cells) / n,
        j = floor(v),
        fy = ease(v - j),
        up = (j % cells) * cells,
        down = ((j + 1) % cells) * cells;
      for (let x = 0; x < n; x++) {
        const u = (x * cells) / n,
          i = floor(u),
          fx = ease(u - i),
          right = (i + 1) % cells;
        const top = at[up + i] + (at[up + right] - at[up + i]) * fx,
          low = at[down + i] + (at[down + right] - at[down + i]) * fx;
        let h = top + (low - top) * fy;
        if (folded) h = 1 - abs(2 * h - 1);
        high[y * n + x] += tall * h;
        pale[y * n + x] += h / 4;
      }
    }
  };
  lumps(17, 0.03);
  lumps(47, 0.02, true);
  lumps(109, 0.011, true);
  lumps(239, 0.006);
  // Scabs where the crust has lifted: a ragged, raised rim round a low, dirty middle.
  for (let k = 0; k < 46; k++) {
    const cx = rnd() * n,
      cy = rnd() * n,
      size = 3 + 8 * rnd() ** 2,
      wide = 1 + 1.2 * rnd();
    for (let y = floor(-2 * size); y <= 2 * size; y++)
      for (let x = floor(-2 * size * wide); x <= 2 * size * wide; x++) {
        const p = ((floor(cy) + y + n) % n) * n + ((floor(cx) + x + 2 * n) % n);
        const d = hypot(x / wide, y) / size + 1.1 * (pale[p] - 0.5);
        const rim = max(0, 1 - abs(d - 1) / 0.35);
        high[p] += 0.022 * rim - 0.012 * max(0, 1 - d);
        scab[p] = max(scab[p], min(1, max(0, 1.5 * (1.05 - d))));
      }
  }
  const data = new Uint8Array(n * n * 4),
    step = SPAN / n;
  const tilt = (d) => 255 * min(1, max(0, 0.5 + (0.5 * d) / (2 * step)));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = y * n + x;
      const dx = high[y * n + ((x + 1) % n)] - high[y * n + ((x + n - 1) % n)],
        dy = high[((y + 1) % n) * n + x] - high[((y + n - 1) % n) * n + x];
      const light = 0.5 + 1.3 * (pale[k] - 0.5) + 0.25 * (rnd() - 0.5);
      data.set([tilt(dx), tilt(dy), 255 * scab[k], 255 * min(1, max(0, light))], 4 * k);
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
