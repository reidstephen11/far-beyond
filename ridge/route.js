// Metres north of the ford map origin. Only the stretch above the creek is new.
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';
import { rise, seam, erosion } from './climb.js';
export const ridge = true;
export const end = 420;
export const hutSite = { s: 422.2, offset: -4.42 };
const { sin, cos, abs, exp, max, min } = Math;
const bell = (x) => exp(-x * x);
export const span = (s, a, b, f = 5) => ramp(a - f, a, s) * (1 - ramp(b, b + f, s));
export const stops = [
  [10, 'Paperbark Crossing'],
  [76, 'The Elbow'],
  [127, 'Pig Hollow'],
  [181, 'The Window'],
  [209, 'Big Red'],
  [251, 'The Tilt'],
  [300, 'Split Gully'],
  [345, 'The Staircase'],
  [394, 'Wire Ridge'],
];
// Six places for trucks at each stop: [metres up the track from the stop, metres right of centre].
// The ridge is steep and broken between the shelves, so each was chosen where every truck sits level.
// They suit both directions, and trucks are at least 6.5 m apart.
const queue = [0, -7, 7, -14, 14, -21].map((d) => [d, 0]);
const shelves = {
  76: [0, -10, 7, 14, 28, 35].map((d) => [d, 0]),
  209: [0, -7, 19, -14, -22, -29].map((d) => [d, 0]),
  251: [
    [0, 0],
    [-7, 0],
    [13, 1.2],
    [-14, -1.2],
    [23, -1.2],
    [-23, 1.2],
  ],
  300: [
    [0, 0],
    [-8, -1.2],
    [11, 1.2],
    [-19, -1.2],
    [19, -1.2],
    [-26, -1.2],
  ],
  345: [
    [0, 0],
    [-11, 1.2],
    [17, 1.2],
    [-26, -1.2],
    [-34, 1.2],
    [-42, 0],
  ],
  394: [
    [0, 0],
    [-7, -1.2],
    [7, 0],
    [14, 0],
    [21, 0],
    [-32, 1.2],
  ],
};
export const clearing = (stop) => (shelves[stop] ?? queue).map(([d, side]) => [stop + d, side]);
export const at = (s) => stops.findLast(([start]) => s >= start) ?? stops[0];
export function bend(s) {
  return (
    11.7 * ramp(80, 102, s) -
    16.6 * ramp(105, 131, s) +
    6 * ramp(133, 152, s) -
    8 * ramp(160, 182, s) +
    17 * ramp(182, 205, s) -
    10.8 * ramp(208, 236, s) +
    6.5 * ramp(236, 251, s) +
    8.2 * ramp(255, 273, s) -
    12.7 * ramp(275, 296, s) -
    8.4 * ramp(301, 319, s) +
    16 * ramp(321, 343, s) -
    11.4 * ramp(345, 368, s) -
    4.5 * ramp(374, 392, s) +
    9 * ramp(392, 417, s)
  );
}
export const wet = (s) => span(s, 140, 165, 9);
export const red = (s) => span(s, 218, 384, 9);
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
    rise(s) +
    2.7 * ramp(395, 414, s)
  );
}
export function highland(x, s, a) {
  const d = abs(a),
    // The right bank stands 0.35 m further back beside Split Gully's tightest ledge, so the '79
    // trail rig also fits on the way down (see `trimmed` in stone.js for the way up).
    verge = side(a, s) - (a > 0 ? 0.35 * span(s, 326, 331, 4) : 0),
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
  const nook = ramp(390, 415, s);
  const embankment =
    red(s) *
    ramp(1.88 + 0.22 * sin(s * 0.63), 3.32, verge) *
    (1.03 + 0.26 * sin(0.81 * s) + 0.16 * cos(a * 4 + s));
  const shoulder =
    ramp(1.94 + nook * 1.9, 5.86 + nook * 2.3, verge) *
    (2.53 + 0.66 * sin(s * 0.57 + x * 0.25) + 0.46 * cos(x * 0.86 - s * 0.34));
  const open = max(
    span(s, 102, 119, 12),
    span(s, 178, 206, 13),
    span(s, 244, 265, 10),
    span(s, 337, 361, 9),
    ramp(389, 405, s),
  );
  const flank =
    shoulder * (1 - open * ramp(0.2, 2.1, a)) + ramp(6, 38, d) * (11 + 4 * sin(0.17 * s + x * 0.09));
  const land =
    ground +
    flank +
    embankment +
    erosion(a, s) +
    (0.026 * w * sin(8 * x + 6 * s) + shelf - cuts * (1 - r) - mud) * (1 - ramp(3.9, 6, d));
  // The road is cut into a spur. The exposed shoulder falls into the river gorge.
  // Keep the gorge outside the level clearing under the hut.
  const clearingRadius = 6.5;
  const drop = max(
    open * ramp(2.38 + nook, 11 + nook * 5, a),
    ramp(7, 27, a),
    ramp(425, 451, s),
    ramp(418, 437, s) * ramp(clearingRadius, 13, -a),
  );
  const ravine = 2.8 + 2.5 * sin(s * 0.17 + 0.12 * x) + 1.8 * cos(x * 0.39 - s * 0.13) + 0.17 * profile(s);
  const pitch = ramp(411, 416, s) * (1 - ramp(425, 429, s)) * (1 - ramp(clearingRadius, 9, d));
  return (land * (1 - pitch) + profile(420) * pitch) * (1 - drop) + ravine * drop - 23 * ramp(431, 448, s);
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
  if (seam(a, s, true) > 0.32) return S.Rock;
  if (red(s) > 0.4) return abs(rut(a, s)) < 0.19 ? S.Clay : S.Dirt;
  return s < 126 || s > 390 ? S.Gravel : S.Dirt;
}
