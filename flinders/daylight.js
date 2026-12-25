// How much open sky each point of the ground sees, and whether distant ground is in the sun.
import { sunward } from './sky.js';
import { out } from './circuit.js';

const { hypot, max, min, floor, sin, cos, PI, round } = Math;
/** `edge` is how far out the drawn shadow gives way to the shade worked out here. */
export function daylight(g, { distance = out, edge = 168, toSun = sunward, south = -318 } = {}) {
  const { position, normal, count, height } = g;
  const light = new Uint8Array(count * 2);
  const INNER = 214,
    SOUTH = south,
    STEP = 1.5,
    n = floor((2 * INNER) / STEP) + 1,
    rows = floor((INNER - SOUTH) / STEP) + 1;
  const rays = [];
  for (const [d, weight] of [
    [1.2, 0.8],
    [3.2, 1],
    [8, 1],
    [19, 0.8],
  ])
    for (let k = 0; k < 6; k++) {
      const a = (k * PI) / 3 + d;
      rays.push([d * sin(a), d * cos(a), d, weight / 6]);
    }
  const open = (x, y, s, scale = 1) => {
    let hidden = 0;
    for (const [dx, ds, d, w] of rays) {
      const up = (height(x + dx * scale, s + ds * scale) - y) / (d * scale);
      if (up > 0.02) hidden += (w * up) / hypot(1, up);
    }
    return max(0.16, 1 - 0.46 * hidden);
  };
  const grid = new Float32Array(n * rows);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const x = i * STEP - INNER,
        s = j * STEP + SOUTH;
      grid[j * n + i] = open(x, height(x, s), s);
    }
  const far = { x: toSun.x / toSun.y, s: -toSun.z / toSun.y };
  for (let i = 0; i < count; i++) {
    const x = position[3 * i],
      y = position[3 * i + 1],
      s = -position[3 * i + 2];
    let sky,
      sun = 1;
    if (Math.abs(x) < INNER - 2 && s < INNER - 2 && s > SOUTH + 2) {
      const u = (x + INNER) / STEP,
        v = (s - SOUTH) / STEP,
        a = floor(u),
        b = floor(v),
        fu = u - a,
        fv = v - b,
        k = b * n + a;
      sky =
        (grid[k] * (1 - fu) + grid[k + 1] * fu) * (1 - fv) +
        (grid[k + n] * (1 - fu) + grid[k + n + 1] * fu) * fv;
    } else sky = open(x, y, s, 2.4);
    // The drawn shadow covers the station. Work out the shade on the ranges here.
    const r = distance(x, s);
    if (r > edge) {
      let clear = 1;
      for (let k = 1; k < 13; k++) {
        const up = 2.2 * k ** 1.75;
        const over = y + up + 0.6 - height(x + far.x * up, s + far.s * up);
        clear = min(clear, 0.5 + over / (1.5 + 0.13 * up));
        if (clear <= 0) break;
      }
      const k = min(1, max(0, (r - edge) / 20));
      sun = 1 - k * (1 - min(1, max(0, clear)));
    }
    light[2 * i] = round(255 * min(1, sky * (0.86 + 0.14 * normal[3 * i + 1])));
    light[2 * i + 1] = round(255 * sun);
  }
  return light;
}
