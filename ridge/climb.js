// Metres along the ridge, dip across the trail, high side, exposed height,
// distance to the buried end. Bands overlap in the upper staircase.
import { ramp } from '../playground/course.js';
const { sin, cos, abs, max, min, exp } = Math;
const bell = (x) => exp(-x * x);
export const beds = [
  [216, 0.31, -1.2, 0.37, 3.5],
  [222.6, 0.27, -0.66, 0.58, 4.7],
  [225.3, 0.44, -1.5, 0.29, 2.2],
  [234, -0.39, 1.21, 0.53, 4.2],
  [240.7, -0.23, 0.65, 0.42, 3.1],
  [258, -0.56, 1.08, 0.57, 6.2],
  [261.5, -0.34, 0.23, 0.31, 3.2],
  [271, 0.26, -1.14, 0.64, 4.7],
  [278.6, 0.39, -1.54, 0.51, 4.4],
  [287.5, 0.27, 0.84, 0.48, 3.5],
  [290, -0.25, 1.42, 0.36, 2.8],
  [308, 0.46, -1.23, 0.52, 5.1],
  [315.6, -0.58, 0.74, 0.44, 3.8],
  [318.2, -0.32, 1.31, 0.56, 3.4],
  [328.5, 0.48, -1.15, 0.68, 5.5],
  [335.2, 0.34, -0.05, 0.38, 3.9],
  [353, -0.47, 1.04, 0.54, 4.2],
  [357.4, -0.34, 0.58, 0.4, 4.5],
  [365, 0.35, -1.26, 0.63, 4.7],
  [371, 0.49, -0.86, 0.43, 2.9],
  [374, 0.22, -0.19, 0.34, 3.4],
  [381.8, -0.24, 1.27, 0.66, 5.2],
  [385, -0.37, 0.35, 0.36, 2.9],
];
// Limit work per sample. The same bands determine elevation, exposed stone
// colour and tyre grip. The steep nose tails off gradually under the clay.
const near = Array.from({ length: 200 }, (_, i) => beds.filter(([s]) => s >= i + 189 && s <= i + 206));
export function seam(a, s, rock = false) {
  if (s < 210 || s >= 400 || abs(a) > 6) return 0;
  let value = 0;
  for (const [station, slant, high, h, len] of near[Math.floor(s) - 200]) {
    const u = s - station - slant * a - 0.105 * sin(a * 3.2 + station) - 0.057 * cos(6.5 * a - station);
    if (u < -1.4 || u > len + 0.6) continue;
    const hard = ramp(0.12, 1.06, Math.sign(high) * a + 0.31 + 0.095 * sin(5 * a));
    const worn = 0.06 * cos(3.24 * a + station) + 0.035 * sin(7 * a + 1.2 * s);
    const width = 0.83 - 0.57 * hard + 0.11 * cos(a * 3 + station);
    const fade = 1 - ramp(0.26 * len, len + worn * 6, u);
    if (rock) value = max(value, ramp(-0.22, 0.08, u) * fade * (0.71 + 0.27 * hard + worn));
    else
      value +=
        (h * (0.29 + 0.71 * hard) + worn) * ramp(-0.09, width, u) * fade -
        (0.044 + 0.093 * hard) * bell((u + 0.34) * 2.6);
  }
  return value * (1 - ramp(3.3, 5.9, abs(a)));
}
export function erosion(a, s) {
  if (abs(a) > 6 || s <= 210 || s >= 392) return 0;
  const w = ramp(210, 216, s) * (1 - ramp(386, 392, s)) * (1 - ramp(2.3, 5.4, abs(a)));
  const channels = a + 0.34 * sin(0.4 * s) + 0.12 * sin(1.22 * s);
  const left = bell((channels + 0.84) * 2.28),
    right = bell((channels - 0.78) * 2.61);
  const gulch = ramp(298, 309, s) * (1 - ramp(336, 344, s));
  const lean = 0.058 * sin(s * 0.32) + 0.102 * ramp(254, 260, s) * (1 - ramp(275, 283, s)) - 0.108 * gulch;
  return (
    w *
      (min(2, max(-2, a)) * lean +
        0.047 * sin(2 * a + s) * cos(4.9 * a - 0.59 * s) +
        0.028 * cos(8 * a + 2 * s) +
        0.063 * bell(channels * 2.4) -
        left * (0.092 + (0.092 + 0.09 * gulch) * sin(s * 0.97) ** 2) -
        right * (0.085 + 0.145 * cos(0.56 * s) ** 4 + 0.12 * gulch)) +
    seam(a, s)
  );
}
// Eased shoulders on each pitch leave room to stop and turn between them.
export function rise(s) {
  let y = 0;
  for (const [lo, hi, grade] of pitches) {
    const t = min(hi - lo, max(0, s - lo));
    const l = hi - lo;
    y += grade * (t < 4 ? (t * t) / 8 : t > l - 4 ? l - 4 - (l - t) ** 2 / 8 : t - 2);
  }
  return y;
}
const pitches = [
  [210, 248, 0.232],
  [252, 296, 0.269],
  [301, 342, 0.243],
  [346, 391, 0.286],
];
