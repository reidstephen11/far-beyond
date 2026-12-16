import { ramp } from '../playground/course.js';

// Start and end of exposed bedrock, mean width of a broken plate, maximum
// distance between joints along the climb, variation in block height.
export const fields = [
  [17, 51, 1.34, 1.7, 0.17],
  [67.5, 105.5, 2.12, 2.6, 0.21],
  [173, 214.6, 1.03, 1.48, 0.25],
  [284.5, 334, 1.46, 1.87, 0.31],
];

// The lower part of a ledge is still a step. Each row sets its centre across
// the road, half-width, rise in metres, and how much of its nose has broken off.
// The short second step of a pair often needs a different approach to the first.
export const breaks = {
  21: [0.25, 1.08, 0.32, 0.52],
  24.4: [0.93, 1.12, 0.25, 0.41],
  33: [-0.84, 1.16, 0.36, 0.55],
  45: [0.96, 1.09, 0.32, 0.45],
  48: [0.18, 1.06, 0.26, 0.35],

  71: [0.84, 1.06, 0.34, 0.46],
  80: [0.12, 1.02, 0.31, 0.43],
  93: [-0.96, 1.08, 0.35, 0.42],
  96.3: [-0.34, 1.09, 0.29, 0.37],
  103: [0.48, 1.09, 0.34, 0.54],

  123: [-0.34, 1.08, 0.35, 0.48],
  139: [0.87, 1.06, 0.31, 0.41],
  154: [-0.09, 1.07, 0.36, 0.49],

  176: [-0.28, 1.01, 0.38, 0.44],
  179.3: [-0.97, 1.02, 0.27, 0.42],
  188: [0.74, 1.04, 0.38, 0.43],
  199: [-0.85, 1.03, 0.34, 0.39],
  209: [0.09, 1.09, 0.36, 0.41],
  212.2: [0.81, 1.03, 0.27, 0.35],

  231: [0.38, 1.1, 0.35, 0.42],
  255: [-0.92, 1.08, 0.38, 0.47],
  258.5: [-0.22, 1.05, 0.28, 0.38],
  268: [0.96, 1.08, 0.36, 0.43],

  289: [0.17, 1.02, 0.38, 0.41],
  292: [0.93, 1.04, 0.3, 0.34],
  302: [-0.93, 1.03, 0.39, 0.43],
  305: [-0.18, 0.99, 0.32, 0.37],
  315: [0.31, 1.03, 0.36, 0.4],
  318.4: [1.02, 1.01, 0.29, 0.33],
  328: [-0.86, 1.04, 0.41, 0.42],
  331: [-0.24, 1, 0.32, 0.36],
};

const { abs, sin, cos, max } = Math;
export function bedrock(s) {
  for (const [lo, hi] of fields) {
    if (s >= lo - 1 && s <= hi + 1) return ramp(lo - 1, lo, s) * (1 - ramp(hi, hi + 1, s));
  }
  return 0;
}

export function face(at, skew, a) {
  return at + skew * a + 0.13 * sin(at + 3 * a) + 0.065 * cos(6 * a - at);
}

// Water has worn a radius into some of the underlying shelves as well.
// Leave the next face of a pair square and retain the full height of both.
const wornLips = new Set([
  21, 33, 48, 71, 93, 103, 139, 154, 179.3, 199, 209, 231, 258.5, 289, 305, 315, 331,
]);

export function lip(at, side, h, len, a, t) {
  const [centre, half, rise, run] = breaks[at];
  const worn = 1 - ramp(half - 0.28, half + 0.37, abs(a - centre + 0.11 * sin(5 * a + at)));
  const edge = max(rise + 0.19, h * 1.08) + 0.18 * ramp(0, 1.55, side * a);
  const crown = edge + (rise - edge) * worn + 0.05 * sin(5 * a + at) + 0.026 * cos(9 * a - t);
  const radius = wornLips.has(at) ? 0.12 + 0.045 * cos(3 * a + at) : 0;
  const up = ramp(-0.06 - radius, 0.11 + radius + worn * run, t);
  const down = 1 - ramp(len * 0.26, len + 0.35 * cos(3 * a + at), t);
  const hollow = (0.075 + 0.084 * (1 - worn)) * Math.exp(-(((t + 0.36) * 3.1) ** 2));
  return crown * up * down - hollow;
}
