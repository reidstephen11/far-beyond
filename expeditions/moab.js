import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp, band, bell, bends } from './profile.js';

// Distances are in-game metres. Each obstacle has its own approach and summit.
export const climbs = [
  {
    id: 'hells-gate',
    name: 'Hell’s Gate',
    end: 79,
    destination: 'Gate rim',
    detail: 'A narrowing chute with a blind crest',
    hint: 'Follow the tyre marks through the notch. Watch the right wall at the lip.',
    back: 'Line up over the dark streaks before the bonnet drops into the chute',
  },
  {
    id: 'escalator',
    name: 'The Escalator',
    end: 56,
    destination: 'Escalator rim',
    detail: 'Three deep holes in a twisting crack',
    hint: 'Straddle all three holes. Shift across the crack between shelves and watch the rear tyre on the lip.',
    back: 'Watch the rear wheels as you step down over each hollow',
  },
];
const params = new URLSearchParams(globalThis.location?.search);
const selected = params.get('obstacle') ?? params.get('start');
export const obstacle = climbs.find((c) => c.id === selected) || climbs[0];
export const id = 'moab',
  name = 'Moab',
  title = obstacle.name;
export const key = id + '-' + obstacle.id;
export const { end, destination } = obstacle;
export const stages = [{ ...obstacle, stop: 10 }];
export const offTrack = 'Outside the climb';
export const fork = () => 0;
export const waterAt = () => null;
export function flow(_x, _s, out) {
  out.x = out.z = 0;
  return out;
}
const gate = obstacle === climbs[0];
const { abs, sin, cos, max, min, sqrt, tanh } = Math;
export const line = bends(
  gate
    ? [
        [16, 30, -2.9],
        [30, 43, 2.25],
        [43, 54, -0.82],
        [54, 62, 0.87],
        [63, 71, 2.46],
      ]
    : [
        [16, 23, 1.23],
        [23, 27, -0.69],
        [27, 32, 0.97],
        [32, 37, -0.91],
        [37, 44, 1.48],
      ],
);
// Integrate the change in slope so the grade is continuous at the toe and crest.
function rise(s, from, to, grade) {
  const t = max(0, s - from);
  return grade * (s >= to ? t - (to - from) / 2 : (t * t) / (2 * (to - from)));
}
function elevation(s) {
  if (gate)
    return (
      rise(s, 17, 25, 0.34) +
      rise(s, 32, 41, 0.23) +
      rise(s, 46, 56, 0.3) -
      rise(s, 59, 64, 0.63) -
      rise(s, 64, 69, 0.24)
    );
  return rise(s, 17, 22, 0.36) + rise(s, 25, 31, 0.11) - rise(s, 37, 44, 0.47);
}
// The deepest part of each weathered pocket is just short of its upper edge.
// The broken lip is skewed across the crack so the axles meet it one tyre at a time.
export const pockets = [
  [24.8, 0.24, 0.82, 1.1, 0.46, 0.38],
  [30.1, -0.32, 1.07, 1.34, 0.64, -0.53],
  [35.4, 0.25, 0.94, 1.16, 0.57, 0.48],
];
// Scored runs must take the notch or the crack, in either direction.
// A driver who misses a feature can come back to it before finishing.
export const features = gate ? [57] : pockets.map(([s]) => s);
export const featureName = (i) => (gate ? 'the notch' : 'hole ' + (i + 1));
export function atFeature(i, x, s) {
  return abs(s - features[i]) < 0.65 && abs(x - line(s)) <= 2.45;
}
function hollow(a, s) {
  let y = 0;
  for (const [at, x, r, length, step, angle] of pockets) {
    const u = a - x,
      v = s - at + angle * u;
    const bowl = (u / r) ** 2 + (v / length) ** 2;
    y -= (0.62 + step * 0.44) * (1 - ramp(0.18, 1.32, bowl));
    y += step * (ramp(0.57, 1.13, v) - ramp(-1.9, 3.2, v)) * bell(u * 0.43);
  }
  return y;
}
export function section(s) {
  const centre = line(s),
    level = elevation(s);
  const height = gate ? band(s, 34, 57, 12) : band(s, 24, 36, 7);
  const upper = gate ? ramp(33, 58, s) : ramp(19, 28, s);
  const apron = ramp(15, 21, s) * (1 - ramp(end - 15, end - 8, s));
  const narrow = gate ? band(s, 46, 58, 10) : height;
  const mouth = gate ? 1.38 - 1.25 * upper : 0.2 + 0.1 * cos(s * 0.75);
  const strength = gate ? 0.58 + 0.52 * upper : 0.79 + 0.18 * cos(0.65 * s);
  const bend = gate ? 0.11 * sin(s * 0.64) + 0.24 * bell((s - 58) * 0.46) : 0.11 * sin(s * 1.6);
  const finishY = elevation(end);
  return (a) => {
    const x = a + centre,
      d = abs(a);
    const u = a + bend,
      v = abs(u);
    const right = a > 0;
    // Two eroded sandstone domes meet along the slot. At Hell's Gate the
    // driver's right wall rises almost vertically above a narrow wheel shelf.
    const side = gate ? (right ? 1.32 : 0.72) : right ? 1.03 : 0.91;
    const start = mouth + (gate && right ? 0.43 : 0);
    const z = v - start + 0.07 * sin(0.74 * s + 0.75 * x);
    const foot = 0.5 * (z + sqrt(z * z + 0.18));
    const steep = strength * side * (1 + 0.13 * sin(s * 0.43 + side * 4));
    const vertical = gate && right ? ramp(0.32, 1.43, foot) * height * 1.64 : 0;
    const extent = (gate ? 7.8 : 4.7) + 1.2 * sin(0.21 * s + side * 13);
    const dome = extent * tanh((steep * foot) / extent);
    const shelf = gate ? 0.29 * ramp(0.24, 0.87, v) * narrow : 0.13 * ramp(0.15, 0.66, v);
    const vee = (gate ? -0.21 : -0.29) * bell(u * 3.2) * narrow;
    const tilt =
      min(1.6, max(-1.6, a)) *
      (gate ? 0.16 * sin(s * 0.41) - 0.22 * bell((s - 57) * 0.61) : 0.23 * sin(s * 1.17));
    let y = level + apron * (dome + vertical + shelf + vee + tilt + (gate ? 0 : hollow(a, s)));
    // A sandstone bench wraps around the foot, leaving a sandy wash between the fins.
    const flank = ramp(4.3, 10.5, d);
    const knee = gate && right ? 3.1 : 1.26;
    const bank = knee * ramp(4.6, 7.6, d + 0.4 * sin(s * 0.24)) * band(s, 11, 21, 10);
    y += bank + flank * (1.24 * sin(0.18 * x + 0.13 * s) + 0.97 * cos(0.39 * x - 0.17 * s) + 0.45);
    // One high, fractured right bank at the Gate. At the Escalator
    // the left dome carries on past the channel and the other rolls away.
    const seamSide = ramp(2.35, 5.1, d);
    const bench = gate && right ? band(s, 19, 39, 9) : !gate && !right ? band(s, 22, 38, 10) * 0.53 : 0;
    const ledge = d + 0.18 * sin(0.93 * s) + 0.09 * sin(2.57 * s + 0.41 * x);
    y +=
      seamSide *
      bench *
      (0.83 * ramp(4.1, 4.43, ledge) +
        0.41 * ramp(4.7, 4.92, ledge) +
        0.24 * tanh(4 * sin(s * 0.65 + 0.4 * d)));
    if (!gate && right) {
      // The crack cuts through three shelves. Their exposed ends run out
      // across the right shoulder, where a smooth ramp used to skip all three.
      const cross = s + 0.36 * x + 0.25 * sin(1.83 * x) + 0.11 * sin(4.36 * x);
      const step = (at, rise) => rise * (ramp(at, at + 0.65, cross) - ramp(at - 1, at + 5.3, cross));
      const shelves = step(25, 1.24) + step(30.8, 1.92) + step(36.3, 1.45);
      y += ramp(1.86, 3.2, d) * (shelves - height * (0.53 + 0.47 * cos(s * 0.44)));
    }
    if (gate && !right) {
      y += seamSide * 2.23 * band(s, 11, 29, 7) * ramp(6, 10, d);
      // Above the left wheel shelf the fin rolls away. Preserve both faces
      // of the V, the pitch of the lip and the taller wall on the right.
      y -= band(s, 49, 61, 13) * ramp(2.42, 8.5, ledge) * (1.67 + 0.76 * dome);
    }
    const seam = 0.46 * y + 0.064 * s - 0.14 * x + 0.11 * sin(s * 0.32 + x * 0.27);
    const rough =
      0.017 * sin(2.6 * x + 1.66 * s) + 0.011 * cos(3.6 * s - 1.87 * x) + 0.009 * sin(5.61 * x + 5.12 * s);
    const wear = 0.09 * sin(s * 1.1 + x * 0.3) + 0.16 * cos(0.54 * s + 1.1 * x);
    const swell = 0.08 * sin(x * 0.61 + s * 0.53) + 0.056 * cos(x * 1.11 - s * 0.33);
    const parking = min(abs(s - 3), abs(s - 10), abs(s - end), abs(s - end - 7));
    y += (1 - apron) * max(ramp(1.6, 3.5, parking), ramp(3.8, 6, d)) * (swell + rough);
    y += (apron + flank) * ((0.022 + flank * 0.042) * tanh(7 * sin(6.28 * seam)) + rough) + wear * flank;
    // Thin, harder beds protrude where the surface breaks into scarps.
    const lip = 0.028 + 0.049 * ramp(1.3, 3.6, d);
    const stratum = 0.61 * y + 0.15 * x + 0.048 * s + 0.093 * sin(0.91 * x + 0.52 * s);
    const fault = (w) => 1 - ramp(0.015, 0.1, abs(w));
    const joints =
      fault(stratum - 2.39) + fault(stratum - 4.16) + fault(stratum - 8.07) + fault(stratum - 11.33);
    y += (apron + flank) * lip * (tanh(6 * sin(3.45 * stratum + 0.32 * sin(4 * x + s))) * 0.46 - joints);
    const outer = max(ramp(9, 26, d), ramp(7, 26, max(-s, s - end)));
    // Rounded layers continue into the basin on either side of the climb.
    const valley =
      finishY * ramp(10, end + 24, s) -
      3 +
      2.2 * sin(x * 0.061 + s * 0.047) +
      2.41 * cos(0.101 * x - 0.041 * s) +
      1.48 * sin(0.172 * s + x * 0.036) +
      0.61 * sin(0.37 * x + 0.195 * s);
    y += (valley - y) * outer;
    const sand =
      (1 - ramp(13, 24, s + 1.8 * sin(x * 1.6) + sin(s * 0.74 + x) + 2.9 * cos(0.58 * x - 0.2 * s))) *
      (1 - ramp(3.7, 6.5, d)) *
      ramp(-12, 3, s);
    return {
      y,
      type: sand > 0.62 ? S.Sand : S.Rock,
      soft: sand * 0.11,
      sand,
      distance: d,
      edge: d - 2.32,
      wear,
      narrow,
    };
  };
}
