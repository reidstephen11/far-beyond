import { bedrock, face, lip } from './ledges.js';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';
import { perRow } from '../crossing/perRow.js';

export const coffs =
  !['fraser', 'tasmania'].includes(import.meta.env.MODE) &&
  new URLSearchParams(globalThis.location?.search).get('track') === 'coffs';

const { abs, sin, cos, max, min, exp } = Math;
const bell = (u) => exp(-u * u);
const span = (s, a, b, fade = 4) => ramp(a - fade, a, s) * (1 - ramp(b, b + fade, s));
export const stages = [
  {
    stop: 10,
    name: 'The Dogleg',
    id: 'dogleg',
    hint: 'Watch the back wheel on the square rock. The shelf above it breaks in a different place.',
  },
  {
    stop: 60,
    name: 'High Side',
    id: 'high-side',
    hint: 'The slabs lean into the left crack. Watch where your downhill rear tyre will land.',
  },
  {
    stop: 113,
    name: 'Stitch Up',
    id: 'stitch-up',
    hint: 'Keep one tyre on the ridge between the ruts. Cross the ruts where the clay turns pale.',
  },
  {
    stop: 166,
    name: 'The Vice',
    id: 'the-vice',
    hint: 'The ribs close in on the bends. Leave room to swing the back axle past the next shoulder.',
  },
  {
    stop: 221,
    name: 'Cross Grain',
    id: 'cross-grain',
    hint: 'Pick a side of the rock island early. Straighten up before the staggered holes at the exit.',
  },
  {
    stop: 278,
    name: 'Last Orders',
    id: 'last-orders',
    hint: 'Each pair of steps twists the truck twice. Look for a foothold for the rear tyre before committing the front.',
  },
];
export const end = 344;
export const stageAt = (s) => stages.findLast((h) => s >= h.stop) ?? stages[0];

// Station s runs uphill. The shoulders widen and level out at each retry.
export const line = perRow((s) => {
  return (
    5 * ramp(15, 34, s) -
    8 * ramp(35, 55, s) -
    9 * ramp(61, 87, s) +
    8 * ramp(89, 110, s) +
    12 * ramp(115, 142, s) -
    6 * ramp(144, 163, s) -
    11 * ramp(168, 189, s) +
    12 * ramp(190, 214, s) +
    7 * ramp(223, 244, s) -
    13 * ramp(246, 274, s) -
    8 * ramp(282, 303, s) +
    12 * ramp(304, 330, s)
  );
});

const pitches = [
  [14, 56, 0.275],
  [64, 109, 0.315],
  [117, 162, 0.252],
  [170, 217, 0.346],
  [225, 274, 0.279],
  [282, 336, 0.386],
];
// Steepen the shelf beside the crack, the inside of the Vice and the
// middle pair of the final steps. Each extra rise ends before the next pad.
export const extraRise = (s) => 1.35 * ramp(74, 86, s) + 1.55 * ramp(182, 194, s) + 1.85 * ramp(310, 323, s);

export const base = perRow((s) => {
  let y = 6;
  for (const [a, b, slope] of pitches) {
    if (s <= a) break;
    const n = b - a,
      t = min(s - a, n);
    y += slope * (t < 4 ? (t * t) / 8 : t > n - 4 ? n - 4 - (n - t) ** 2 / 8 : t - 2);
  }
  return y + extraRise(s);
});
export const rise = Math.round(base(end) - base(10));
export const width = perRow((s) => {
  const pad = stageAt(s + 11).stop;
  return (
    2.48 +
    0.13 * sin(0.37 * s) +
    2.1 * span(s, pad - 5.6, pad + 3.3, 4.7) +
    1.16 * span(s, 236, 248, 6) +
    2.9 * ramp(331, 341, s) +
    2 * (1 - ramp(10, 18, s))
  );
});

// Station, skew, high side, height and length. Each ledge continues into
// both banks. The breaks in its face are cut independently of the high side.
export const beds = [
  [21, 0.38, -1, 0.54, 4.8],
  [24.4, 0.25, -1, 0.32, 3.1],
  [33, -0.52, 1, 0.59, 5.3],
  [45, 0.47, -1, 0.52, 4.4],
  [48, 0.22, -1, 0.34, 3.2],
  [71, 0.48, -1, 0.57, 6],
  [80, 0.62, -1, 0.47, 5.6],
  [93, -0.36, 1, 0.57, 4.1],
  [96.3, -0.55, 1, 0.36, 3.4],
  [103, -0.28, 1, 0.42, 3.3],
  [123, -0.44, 1, 0.56, 4.9],
  [139, 0.3, -1, 0.44, 3.8],
  [154, 0.55, -1, 0.58, 4.5],
  [176, -0.53, 1, 0.6, 5.4],
  [179.3, -0.41, 1, 0.39, 2.9],
  [188, 0.41, -1, 0.62, 5.9],
  [199, -0.4, 1, 0.58, 4.6],
  [209, 0.35, -1, 0.59, 5.3],
  [212.2, 0.58, -1, 0.41, 3.4],
  [231, 0.48, -1, 0.51, 3.4],
  [255, -0.66, 1, 0.58, 5.3],
  [258.5, -0.42, 1, 0.41, 3.8],
  [268, 0.51, -1, 0.53, 4.4],
  [289, 0.48, -1, 0.62, 5.4],
  [292, 0.32, -1, 0.43, 3.2],
  [302, -0.53, 1, 0.61, 4.8],
  [305, -0.33, 1, 0.42, 3.9],
  [315, 0.5, -1, 0.6, 4.7],
  [318.4, 0.33, -1, 0.45, 3.9],
  [328, -0.56, 1, 0.62, 5.4],
  [331, -0.47, 1, 0.38, 3.5],
];
const nearby = Array.from({ length: end + 1 }, (_, i) => beds.filter(([s]) => s >= i - 11 && s <= i + 6));

export function stone(a, s, paint = false) {
  if (s < 14 || s >= end || abs(a) > 5) return 0;
  let total = 0;
  for (const [at, skew, sign, h, len] of nearby[Math.floor(s)]) {
    const t = s - face(at, skew, a);
    if (t < -1 || t > len + 0.45) continue;
    total += paint ? ramp(-0.27, 0.1, t) * (1 - ramp(0.31 * len, len, t)) : lip(at, sign, h, len, a, t);
  }
  return total * (1 - ramp(3, 5, abs(a)));
}

// Long leaning benches, with the crossfall reversing between rock pairs.
export const camber = perRow((s) => {
  return (
    -0.12 * span(s, 20, 26) +
    0.14 * span(s, 33, 38) -
    0.14 * span(s, 44, 50) +
    0.22 * span(s, 69, 84, 5) -
    0.18 * span(s, 93, 104) +
    0.155 * span(s, 122, 131) -
    0.18 * span(s, 141, 155) +
    0.17 * span(s, 175, 180) -
    0.21 * span(s, 187, 192) +
    0.17 * span(s, 198, 202) -
    0.17 * span(s, 208, 212) -
    0.17 * span(s, 230, 235) +
    0.128 * span(s, 251, 259) -
    0.16 * span(s, 267, 270) -
    0.205 * span(s, 288, 294) +
    0.18 * span(s, 301, 306) -
    0.18 * span(s, 314, 318) +
    0.16 * span(s, 327, 332)
  );
});
export function rut(a, s) {
  if (abs(a) > 4.5 || s < 13 || s > 338) return 0;
  const deep = span(s, 121, 130) + span(s, 139, 157);
  const ch = a + 0.17 * sin(0.45 * s) + 0.055 * sin(s * 1.1) + deep * 0.38 * sin(s * 0.27);
  const l = bell((ch + 0.83) * 2.43),
    r = bell((ch - 0.8) * 2.52);
  const alternating = sin(s * 0.82);
  const cut = span(s, 17, 333, 4) * (0.075 + 0.028 * sin(0.27 * s) + deep * 0.26);
  const left = l * cut * (1.22 + 0.62 * alternating);
  const right = r * cut * (1.2 - 0.63 * alternating);
  const gully = span(s, 69, 84) * 0.49 * bell((a + 1.12 + 0.19 * cos(s * 0.47)) * 1.8);
  const wash =
    span(s, 246, 254, 3) * 0.57 * bell((a + 0.22 * sin(1.3 * s) + 0.9 * cos((s - 246) * 0.94)) * 2);
  return (left + right + gully + wash) * ramp(13, 18, s) * (1 - ramp(332, 338, s));
}
export function height(x, s) {
  const a = x - line(s),
    d = abs(a),
    edge = d - width(s);
  const noise = 0.022 * sin(x * 3.1 + s * 1.73) + 0.016 * cos(5.2 * x - s * 2.16) + 0.012 * sin(8 * x + s);
  const slope = camber(s) * min(2.6, max(-2.6, a));
  const rock = bedrock(s) * (1 - ramp(3.1, 4.9, d));
  // A split down the sloping bench and an undercut across the last pitch.
  const crack = 0.26 * span(s, 71, 88) * bell((a + 0.4 + 0.39 * sin(s * 0.38)) * 3.1);
  const cleft = 0.29 * span(s, 306, 326) * bell((a - 0.94 * sin(0.48 * s)) * 2.9);
  const floor =
    base(s) +
    noise +
    slope +
    0.044 * sin(0.73 * s + 0.34 * x) +
    stone(a, s) -
    rut(a, s) -
    crack -
    cleft +
    rock * (0.083 * sin(3.9 * a + 1.7 * s) + 0.067 * cos(5.1 * a - 2.15 * s)) +
    0.06 * bell(2 * a) * sin(s * 0.41) ** 2;
  const ridge = span(s, 67, 86, 6) + span(s, 235, 249, 6) + ramp(311, 335, s);
  const drop = a < 0 ? ridge : ramp(320, 340, s);
  const wall =
    (1.58 + 0.43 * sin(0.55 * s + x * 0.4) + 0.21 * cos(s * 1.6)) * ramp(-0.34, 1.8, edge) +
    ramp(0.7, 9, edge) * (3.8 + 1.55 * sin(0.27 * s + 0.3 * x));
  return (
    floor +
    (1 - drop) * wall -
    drop * (1.7 * ramp(-0.14, 2, edge) + 0.65 * min(27, max(0, edge))) -
    31 * ramp(end + 4, end + 31, s) +
    ramp(2, 14, edge) * (2.9 * sin(x * 0.41 + s * 0.19) + 1.7 * cos(x * 0.21 - s * 0.36))
  );
}
export function softness(x, s) {
  return (1 - bedrock(s)) * min(1, rut(x - line(s), s) * 1.9);
}
export function surface(x, s) {
  const a = x - line(s);
  if (bedrock(s) > 0.5 && abs(a) <= width(s) + 1.4) return S.Rock;
  if (abs(a) > width(s) + 0.45) return S.Grass;
  if (stone(a, s, true) > 0.22) return S.Rock;
  return rut(a, s) > 0.16 ? S.Clay : S.Dirt;
}
// A single-file queue would put the last trucks back on a rock step.
export function clearing(stop) {
  // Rock drops away behind the left side of this shelf. Two trucks fit there, and one ahead.
  if (stop === 221)
    return [
      [1.5, 0],
      [1.5, -2.78],
      [1.5, 2.78],
      [-5, -1.4],
      [-5, 1.5],
      [8, 1.5],
    ].map(([ds, side]) => [stop + ds, side]);
  return [2.2, -4.45].flatMap((ds) => [0, -2.78, 2.78].map((side) => [stop + ds, side]));
}
export function progress(c) {
  const d = abs(c.x - line(c.s));
  if (c.s < -33 || c.s > end + 7 || d > 12) c.reason = 'Off the spur';
  if (c.trip) return c.trip.progress(c);
  if (d > 3.5 || c.vehicle.up().y < 0.82) return;
  c.retryAt = max(c.retryAt, stageAt(c.s).stop);
  if (c.s >= end) c.phase = 'finished';
}
