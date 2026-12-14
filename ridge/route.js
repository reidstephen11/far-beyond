// Metres north of the ford map origin. Only the stretch above the creek is new.
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';
export const ridge = true;
export const end = 300;
const { sin, cos, abs, exp, max, min } = Math;
const bell = (x) => exp(-x * x);
export const span = (s, a, b, f = 5) => ramp(a - f, a, s) * (1 - ramp(b, b + f, s));
export const stops = [
  [10, 'Paperbark Crossing'],
  [76, 'The Elbow'],
  [127, 'Pig Hollow'],
  [181, 'The Window'],
  [209, 'Big Red'],
  [244, 'The Saddle'],
  [274, 'Wire Ridge'],
];
export const at = (s) => stops.findLast(([start]) => s >= start) ?? stops[0];
export function bend(s) {
  return (
    11.7 * ramp(80, 102, s) -
    16.6 * ramp(105, 131, s) +
    6 * ramp(133, 152, s) -
    8 * ramp(160, 182, s) +
    17 * ramp(182, 205, s) -
    10.8 * ramp(205, 233, s) +
    5 * ramp(233, 242, s) -
    11.3 * ramp(248, 272, s) +
    9 * ramp(271, 297, s)
  );
}
export const wet = (s) => span(s, 140, 165, 9);
export const red = (s) => span(s, 215, 270, 12);
export const notch = (s) => span(s, 139, 164, 11);
export const rut = (a, s) => abs(a + 0.13 * sin(0.45 * s) + 0.07 * cos(s * 1.12)) - 0.758;
export const pit = (a, s) =>
  wet(s) * (1 - ramp(0.52, 1.79, abs(a - 0.33 * sin(s * 0.32)) + 0.22 * sin(a * 2 + s * 0.55)));
export const side = (a, s) => abs(a + min(max(-a, 0), 3.39 * notch(s)));
export function profile(s) {
  return (
    5.4 +
    4.74 * ramp(79, 103, s) +
    4.3 * ramp(104, 126, s) -
    1.16 * ramp(128, 141, s) +
    2.8 * ramp(164, 180, s) +
    3.7 * ramp(184, 205, s) +
    5.98 * ramp(210, 239, s) +
    6.25 * ramp(245, 274, s) +
    2.7 * ramp(275, 294, s)
  );
}
export function highland(x, s, a) {
  const d = abs(a),
    verge = side(a, s),
    t = rut(a, s),
    w = wet(s),
    r = red(s);
  const waves =
    0.034 * sin(1.64 * x + 0.84 * s) + 0.019 * cos(2.8 * x - 1.45 * s) + 0.013 * sin(x * 3 + s * 3.94);
  const ground = profile(s) + waves + 0.089 * sin(s * 0.53 + x * 0.16) + 0.033 * cos(x * 2.9 + s * 0.7);
  const bite = bell(t * 3.7);
  const cuts = (0.056 + w * (0.087 + 0.067 * cos(s * 1.13 + x)) + 0.019 * r) * bite;
  const mud = pit(a, s) * (0.164 + 0.063 * sin(0.57 * s + 0.4 * x)) + w * 0.079 * bell((s - 152) * 0.17);
  const shelf =
    notch(s) * ramp(1.55, 3.9, -a) * (0.29 + 0.112 * cos(s * 0.86) + 0.049 * sin(2.8 * s + 3 * a));
  const crown =
    r *
    (1 - 0.5 * ramp(243, 250, s)) *
    (0.051 * sin(0.76 * s + 1.58 * a) + 0.034 * cos(1.38 * s - 0.72 * a) + 0.048 * cos(0.4 * s - 1.7 * a));
  const wash =
    r *
    (0.132 * bell((a - 0.49 * sin(s * 0.53)) * 1.27) * span(s, 218, 229, 2) +
      0.094 * bell((a + 0.74 * cos(s * 0.34)) * 1.62) * span(s, 250, 264, 3));
  const nook = ramp(270, 295, s);
  const shoulder =
    ramp(1.94 + nook * 1.9, 5.86 + nook * 2.3, verge) *
    (2.53 + 0.66 * sin(s * 0.57 + x * 0.25) + 0.46 * cos(x * 0.86 - s * 0.34));
  const open = max(span(s, 102, 119, 12), span(s, 178, 206, 13), span(s, 232, 246, 12), ramp(269, 285, s));
  const flank =
    shoulder * (1 - open * ramp(0.2, 2.1, a)) + ramp(6, 38, d) * (11 + 4 * sin(0.17 * s + x * 0.09));
  const land =
    ground +
    flank +
    (0.026 * w * sin(8 * x + 6 * s) + shelf - cuts - mud + crown - wash) * (1 - ramp(3.9, 6, d));
  // The road is cut into a spur. The exposed shoulder falls into the river gorge.
  const drop = max(
    open * ramp(2.38 + nook, 11 + nook * 5, a),
    ramp(7, 27, a),
    ramp(305, 331, s),
    ramp(298, 317, s) * ramp(3, 13, -a),
  );
  const ravine = 2.8 + 2.5 * sin(s * 0.17 + 0.12 * x) + 1.8 * cos(x * 0.39 - s * 0.13) + 0.17 * profile(s);
  const pitch = ramp(291, 296, s) * (1 - ramp(305, 309, s)) * (1 - ramp(6.5, 9, d));
  return (land * (1 - pitch) + profile(300) * pitch) * (1 - drop) + ravine * drop - 23 * ramp(311, 328, s);
}
export function surface(x, s, a) {
  if (abs(a) > 3.43 && side(a, s) > 1.72) return S.Grass;
  if (wet(s) > 0.22)
    return pit(a, s) > 0.76
      ? S.BlackSoil
      : abs(rut(a, s)) < 0.39 || pit(a, s) > 0.2
        ? S.Mud
        : abs(a) > 2.04
          ? S.Gravel
          : S.Clay;
  if (red(s) > 0.4) return abs(rut(a, s)) < 0.19 ? S.Clay : S.Dirt;
  return s < 126 || s > 270 ? S.Gravel : S.Dirt;
}
