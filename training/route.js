import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';
const { abs, sin, cos, exp, max, min } = Math;
export const training = false;
export const end = 270;
const bell = (x) => exp(-x * x);
const span = (s, a, b, fade = 4) => ramp(a - fade, a, s) * (1 - ramp(b, b + fade, s));
export const stations = [
  [10, 'High tide', 'Follow the beach. Stop and press L for low range and T twice for 18 psi.'],
  [34, 'Dune face', 'Keep moving through the soft sand. Aim for the gap in the palms.'],
  [68, 'Sandstone steps', 'Ease onto the lip one wheel first. P sets crawl. Z and X lock the axles.'],
  [113, 'Clay slip', 'Keep a tyre on the crown. Too much throttle digs the ruts deeper.'],
  [154, 'Granite ford', 'Read the shallows between the stones. Keep a steady pace to the far bank.'],
  [
    202,
    'Blackwater hollow',
    'Look for firm ground beside the dark pool. Face a tree, press E, then hold R to winch.',
  ],
  [242, 'Rainforest camp', 'Follow the spur up to the orange flags.'],
].map(([s, name, tip], index) => ({ s, name, tip, index }));
export function centre(s) {
  return (
    1.65 * sin((s - 10) * 0.101) * (1 - ramp(28, 44, s)) +
    9 * ramp(31, 60, s) -
    10 * ramp(62, 89, s) +
    6 * ramp(92, 117, s) -
    11 * ramp(118, 152, s) +
    8 * ramp(155, 182, s) -
    5 * ramp(188, 214, s) +
    12 * ramp(222, 254, s) -
    3 * ramp(254, 270, s)
  );
}
export const shore = (s) => -5.9 + 1.06 * sin(s * 0.17) + 0.027 * (s - 10) - 0.024 * max(0, s - 34) ** 2;
export const ford = (x, s) => s - 179 - 0.96 * sin(0.32 * x) - x * 0.126;
export const creekLevel = 4.15;
export const waterline = (x, s) => (s < 55 ? 0 : abs(ford(x, s)) < 12 ? creekLevel : null);
export const sand = (s) => 1 - ramp(57, 70, s);
export const clay = (s) => span(s, 122, 141);
export const peat = (s) => span(s, 213, 232);
export const gravel = (x, s) => 1 - ramp(8, 14, abs(ford(x, s)));
export const tyre = (x, s) =>
  abs(x - centre(s) - 0.12 * sin(0.62 * s) - 0.057 * cos(1.7 * s)) - 0.76 - 0.035 * cos(x + 0.9 * s);
export const mire = (x, s) =>
  peat(s) *
  (1 -
    ramp(
      0.68,
      1.74,
      abs(x - centre(s) - 0.19 + 0.37 * sin(0.41 * s) + 0.19 * cos(0.78 * s)) +
        0.34 * cos(s * 0.64 + x * 0.4),
    ));
export const soft = (x, s) => max(clay(s), peat(s), sand(s));
// The outside line never becomes a second road. The shelf narrows to a
// wheel or two, falls away and rejoins before the next corner.
export function shelf(s) {
  return (
    3.46 * span(s, 48, 54, 9) +
    3.64 * span(s, 78, 98, 10) -
    3.34 * span(s, 125, 137, 9) +
    3.58 * span(s, 171, 188, 10) -
    3.37 * span(s, 215, 229, 10)
  );
}
export function distance(x, s) {
  const d = x - centre(s),
    edge = shelf(s);
  return abs(d - min(max(d, min(0, edge)), max(0, edge)));
}
export function height(x, s) {
  const a = x - centre(s),
    d = abs(a),
    channel = abs(ford(x, s));
  const t = tyre(x, s),
    rut = bell(t * 4.15),
    ripple = 0.034 * sin(1.5 * x + 0.77 * s) + 0.019 * cos(2.93 * x - 1.2 * s) + 0.013 * sin(x * 3 + s * 4.9);
  const beach = 0.114 * (x - shore(s)) + 0.044 * sin(x + 1.3 * s) + 0.13 * sin(x * 0.67 + s * 0.32);
  const ridge =
    3.92 * ramp(39, 60, s + 0.67 * sin(0.9 * x)) -
    1.06 * ramp(60, 71, s) +
    1.43 * ramp(73, 87, s) +
    1.46 * ramp(89, 104, s) -
    1.22 * ramp(107, 121, s) +
    0.44 * ramp(137, 148, s) -
    0.68 * ramp(151, 164, s) +
    0.26 * ramp(193, 203, s) +
    0.44 * ramp(232, 239, s) +
    3.26 * ramp(243, 267, s);
  const track =
    0.71 +
    ridge +
    ripple -
    0.052 * rut +
    0.082 * sin(0.48 * s) * span(s, 62, 117) +
    0.08 * sin(s * 0.81 + x * 2.6) * span(s, 74, 100) +
    0.049 * sin(s * 2 + x * 0.62) * span(s, 34, 60);
  const dunes =
    (0.95 + 0.41 * cos(0.56 * x) + 0.33 * cos(s * 0.75 - x * 0.3)) * ramp(3, 7, d) * ramp(27, 50, s);
  const shoreRise = ramp(26, 41, s);
  const flat = beach * (1 - shoreRise) + shoreRise * track;
  const verge = distance(x, s);
  const side =
    ramp(2.18, 5.82, verge) * (1.93 + 0.72 * sin(s * 0.51 + 0.38 * x) + 0.47 * cos(s * 0.83 - x * 1.23));
  const hill =
    ramp(6, 44, d) * (9 + 3.8 * cos(x * 0.19 + s * 0.17)) + ramp(271, 314, s) * (12 + 4 * cos(x * 0.26));
  const shelfSide =
    ramp(1.7, 3.6, d) *
    ramp(1, 3, abs(shelf(s))) *
    (0.17 + 0.14 * cos(1.71 * s + x * 0.83) + 0.076 * sin(4 * x - 3 * s));
  const bank =
    (side + hill) * ramp(36, 65, s) +
    (1 - ramp(40, 59, s)) * ramp(4, 13, a) * (2.18 + 1.2 * sin(x * 0.32 + s * 0.29));
  const slip =
    clay(s) *
    (0.059 * bell((abs(t) - 0.41) * 6) -
      rut * (0.148 + 0.051 * sin(x + s * 0.9)) -
      0.124 * bell((s - 132) * 0.3));
  const sink =
    peat(s) * (0.057 * bell((abs(t) - 0.41) * 6) - rut * 0.14) -
    mire(x, s) * (0.225 + 0.092 * sin(0.62 * s + x * 0.43));
  const chop =
    (peat(s) + clay(s)) * (0.028 * sin(10 * x + s * 3.2) * cos(s * 6) + 0.02 * sin(11 * s + 17 * x));
  const land = flat + bank + dunes * (1 - ramp(49, 67, s)) + shelfSide + slip + sink + chop;
  // A level canvas pitch a few metres beyond the finish.
  if (s > 270) {
    const pad = ramp(270, 272, s) * (1 - ramp(277, 281, s)) * (1 - ramp(3.45, 5, d));
    return land * (1 - pad) + 9.18 * pad;
  }
  // A shallow gravel tongue curls around the deeper pool on the upstream side.
  const shoal = abs(a - 0.72 * cos(s * 0.34));
  const bed =
    creekLevel -
    0.315 +
    0.103 * cos(x * 1.36 + s * 0.83) +
    ripple -
    0.57 * ramp(1.43, 3.15, shoal) +
    0.41 * ramp(4.8, 10, channel);
  const mix = ramp(6, 15, channel);
  // The creek disappears into wooded hills outside the drivable area.
  return bed * (1 - mix) + land * mix + (1 - mix) * ramp(20, 39, d) * (9 + 3 * cos(s * 0.29 + x * 0.36));
}
export function surface(x, s) {
  const d = abs(x - centre(s));
  if (s < 35 && height(x, s) < 0) return S.Water;
  if (s < 62) return S.Sand;
  if (abs(ford(x, s)) < 12) {
    if (height(x, s) < creekLevel) return abs(x - centre(s)) > 2.4 ? S.SoftBed : S.Water;
    return S.Gravel;
  }
  if (d > 3.25) return S.Grass;
  if (peat(s) > 0.26) return mire(x, s) > 0.54 ? S.BlackSoil : d > 1.9 ? S.Clay : S.Mud;
  if (clay(s) > 0.32) return abs(tyre(x, s)) < 0.34 ? S.Mud : S.Clay;
  return s < 68 || (s > 73 && s < 106) ? S.Gravel : S.Dirt;
}
export function stageAt(s) {
  return stations.findLast((k) => s >= k.s) ?? stations[0];
}
