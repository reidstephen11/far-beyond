import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';

export const glass = new URLSearchParams(globalThis.location?.search).get('track') === 'glasshouse';
export const summit = 1480;
export const stages = [
  [10, 'Base Camp', 'Follow the numbered signs north. The eastern forestry road loops back to camp.'],
  [85, 'The Washout', 'Scout the three descents. The high bank on the right overlooks the ruts.'],
  [
    275,
    'Pig Swamp',
    'Move from island to island. Leave one truck on firm ground to pull the next one through.',
  ],
  [450, 'The Wall', 'Approach the lip on an angle. A mate can come in from the forestry road above you.'],
  [670, 'The Cauldron', 'Pick one of five lines up the far wall. Park on the rim to recover a mate.'],
  [870, 'Twin Gullies', 'Take a gully each. Cross the low saddles to line up a pull.'],
  [
    1070,
    'The Staircase',
    'Follow the low ends of the stone ledges. Stop on a shelf to spot the next driver.',
  ],
  [1260, 'Widowmaker', 'Climb in stages. Use the marked trees or have a mate hold on the shelves.'],
  [1480, 'The Lookout', 'Park clear of the approach. You can still drive back down to help.'],
];
export const stageAt = (s) =>
  stages.findLastIndex(([start]) => s >= start - 0.1) < 0
    ? 0
    : stages.findLastIndex(([start]) => s >= start - 0.1);
export const grid = (s, i) => [s - (i >= 3 ? 8 : 0), [0, -4.6, 4.6][i % 3]];
const { sin, cos, abs, exp, min, max } = Math;
const bell = (x) => exp(-x * x);
export const band = (s, l, r, f = 6) => ramp(l - f, l, s) * (1 - ramp(r, r + f, s));
export const line = (s) => ramp(24, 90, s) * (10 * sin(s * 0.032) + 6 * sin(s * 0.053) + 15 * sin(s * 0.014));
export const spur = (s) => 42 + 5 * sin(s * 0.041) + 6 * cos(s * 0.026);
export const joins = [10, 424, 590, 815, 1040, 1230, 1492];
export const crossing = (s) => joins.some((j) => abs(j - s) < 11);
const banks = [
  [115, 192, -15],
  [484, 538, 16],
  [702, 732, -8],
  [757, 795, 9],
  [895, 1008, 9],
  [1090, 1204, 24],
  [1286, 1338, 14],
  [1353, 1397, 13],
  [1412, 1464, 16],
];
const base = (s) =>
  22 +
  2.2 * sin(s * 0.028) * (1 - band(s, 116, 388, 35)) +
  banks.reduce((h, [l, r, k]) => h + k * ramp(l, r, s), 0);
export const swamp = (a, s) => band(s, 297, 378, 9) * (1 - ramp(10, 12, abs(a)));
const island = (a, s) =>
  bell((a - 3.5 * sin((s - 296) * 0.11)) * 0.48) * (0.24 + 0.76 * cos((s - 296) * 0.115) ** 4);
export const bog = (a, s) => swamp(a, s) * (1 - island(a, s));
export const waterAt = (x, s) => (swamp(x - line(s), s) > 0.01 && height(x, s) < 6.89 ? 6.89 : null);
export function width(s) {
  return (
    4.6 +
    max(
      12 * band(s, -6, 27),
      14 * band(s, 1470, 1510),
      7 * band(s, 107, 201),
      8 * band(s, 288, 387),
      14 * band(s, 699, 793, 18),
      5 * band(s, 881, 1018),
      ...stages.map(([j]) => 6 * band(s, j - 11, j + 6, 11)),
      ...joins.map((j) => 6 * band(s, j - 10, j + 10, 12)),
      ...[536, 1138, 1339, 1401].map((j) => 4 * band(s, j - 3, j + 3, 7)),
    )
  );
}
// The low end of each shelf swaps sides. Heights, tyre grip and exposed rock use the same cut.
const beds = [
  [502, 0.54],
  [512, 0.65],
  [525, 0.86],
  [531, 0.45],
  [1107, 0.43],
  [1113, 0.59],
  [1126, 0.68],
  [1132, 0.49],
  [1156, 0.63],
  [1161, 0.51],
  [1177, 0.67],
  [1184, 0.42],
  [1191, 0.55],
  [1308, 0.53],
  [1320, 0.59],
  [1369, 0.57],
  [1381, 0.68],
  [1428, 0.61],
  [1436, 0.76],
  [1449, 0.82],
  [1456, 0.54],
];
export function shelf(a, s) {
  let rock = 0;
  for (let i = 0; i < beds.length; i++) {
    const [j, h] = beds[i];
    if (abs(s - j) > 10) continue;
    const side = i % 2 ? 1 : -1,
      d = s - j + side * 0.26 * a + 0.09 * cos(2 * a + j);
    rock += h * (1 - 0.68 * bell((a - side * 1.82) * 0.85)) * ramp(-0.34, 0.18, d) * (1 - ramp(0.5, 4.5, d));
  }
  return rock;
}
export function height(x, s) {
  const a = x - line(s),
    d = abs(a),
    b = abs(a - spur(s)),
    w = width(s);
  const noise =
    0.043 * sin(1.7 * x + s * 0.87) + 0.029 * sin(2.93 * x - 1.34 * s) + 0.067 * cos(0.54 * s + 0.67 * x);
  const gate = joins.reduce((m, j) => max(m, band(s, j - 7, j + 7, 9)), 0);
  const verge = ramp(w - 1, w + 6, d) * ramp(3, 10, b) * (a > 0 && a < spur(s) ? 1 - gate : 1);
  const wild =
    verge *
      (3.9 +
        1.5 * sin(s * 0.21 + a * 0.56) +
        1.2 * cos(0.82 * a - 0.18 * s) +
        0.6 * sin(1.9 * x + s * 0.48)) +
    ramp(15, 53, max(-a, a - spur(s))) * (9 + 6 * sin(0.074 * s + x * 0.07) + 5 * cos(x * 0.19));
  const drop = ramp(1498, 1540, s);
  let h = base(s) + noise * (0.7 + verge * 3) + wild * (1 - drop) - 49 * drop;
  if (d > w + 3) return h;
  const wheel = abs(a + 0.22 * sin(s * 0.4)) - 0.79;
  let cut = -0.095 * bell(wheel * 3.3);
  if (s < 225) {
    const trench = a - 5.9 * Math.round(a / 5.9) + 0.86 * sin(0.28 * s + a * 0.13);
    cut +=
      band(s, 121, 188) *
      (0.65 * ramp(3, 8, a) +
        0.38 * sin(1.14 * trench) -
        0.65 * bell((trench - 0.6) * 1.65) -
        0.48 * bell(sin(0.43 * s + 0.34 * a) * 4));
  } else if (s < 410) {
    cut -=
      swamp(a, s) *
      (0.16 + 0.42 * (1 - island(a, s)) + 0.11 * cos(a * 2.43 + s * 0.27) - 0.49 * island(a, s));
  } else if (s > 674 && s < 820) {
    const lane = a - 7 * Math.round(a / 7);
    cut +=
      band(s, 751, 789, 8) *
      (0.92 * ramp(1.65, 3.4, abs(lane)) +
        0.38 * sin(0.65 * s + 0.43 * a) +
        (0.42 + 0.016 * a) * ramp(-0.26, 0.18, s - 772 + 0.24 * lane) * (1 - ramp(774, 779, s)));
    cut -= band(s, 728, 751) * 0.38 * bell(a * 0.22);
  } else if (s > 870 && s < 1030) {
    const t = (s - 900) * 0.16,
      low = abs(a) - 3.74 + 0.47 * sin(t);
    cut +=
      band(s, 893, 1006) *
      (1.34 * bell(a * 0.6) * sin(t) ** 2 -
        0.28 * bell(low * 0.7) -
        (0.45 + 0.4 * Math.tanh(a) * sin(t)) * bell((low - 0.78) * 1.75) +
        0.32 * sin(1.06 * s + a * 0.66) * sin(t) ** 2);
  } else {
    const erosion =
      band(s, 487, 534) +
      band(s, 1099, 1198) +
      band(s, 1294, 1330) +
      band(s, 1361, 1390) +
      band(s, 1421, 1459);
    cut +=
      shelf(a, s) +
      erosion *
        (0.15 * sin(a * 1.5 + s * 0.48) -
          0.33 * bell((wheel + 0.32 * cos(0.81 * s)) * 2.5) +
          0.35 * ramp(2.55, 4.55, d));
  }
  return h + cut * (1 - ramp(w - 1, w + 3, d));
}
export function surface(x, s) {
  const a = x - line(s),
    d = abs(a);
  if (abs(a - spur(s)) < 3.4 || (crossing(s) && a > width(s) && a < spur(s))) return S.Gravel;
  if (s > 1503 || d > width(s)) return S.Grass;
  if (bog(a, s) > 0.65) return S.BlackSoil;
  if (bog(a, s) > 0.18 || band(s, 725, 752) * bell(a * 0.19) > 0.35) return S.Mud;
  if (shelf(a, s) > 0.05 || (s > 1095 && s < 1200) || (s > 753 && s < 793)) return S.Rock;
  if ((s > 484 && s < 535) || (s > 1290 && s < 1462) || (s < 195 && s > 118) || (s > 893 && s < 1007))
    return S.Clay;
  return S.Dirt;
}
