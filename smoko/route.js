import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp, band, bell, bends, bay } from '../expeditions/profile.js';
import { perRow } from '../crossing/perRow.js';

export const id = 'smoko',
  name = 'Smoko Spur',
  title = 'High Country',
  destination = 'Smoko Tower';
// Stops with a shorter shelf on the right (clearing in expeditions/route.js).
export const tight = [318, 392];
export const offTrack = 'Off the spur',
  end = 526;
// The top of the cloud lying in the valleys, in metres above the river.
export const cloud = 24;
export const stages = [
  {
    stop: 10,
    id: 'long-ford',
    name: 'The Long Ford',
    hint: 'The river is the road. Stay on the pale gravel as it swings around the deep green holes.',
    back: 'Follow the pale gravel downstream and climb out on the right',
  },
  {
    stop: 122,
    id: 'fallen-giants',
    name: 'Fallen Giants',
    hint: 'Put one front wheel on each log at a time. Keep enough speed to bring the back axle over.',
    back: 'Lower each axle off the logs. The last one is the biggest drop',
  },
  {
    stop: 180,
    id: 'whoa-boys',
    name: 'Whoa Boys',
    hint: 'The mounds cross the track on an angle, first one way and then the other. Watch for a lifted wheel in the hollows.',
    back: 'Brake on top of each mound, before the hollow behind it',
  },
  {
    stop: 250,
    id: 'the-slip',
    name: 'The Slip',
    hint: 'The track leans towards the drop. Hug the hill, but keep out of the drain at its foot.',
    back: 'Stay up against the hill. The washouts are deepest on the outside',
  },
  {
    stop: 318,
    id: 'the-vertebrae',
    name: 'The Vertebrae',
    hint: 'Upturned slabs cross the crest on a slant. Each one tries to steer you towards the drop.',
    back: 'Keep to the crest. The slabs push the front wheels sideways on the way down',
  },
  {
    stop: 392,
    id: 'shale-chute',
    name: 'Shale Chute',
    hint: 'It is steep and loose. Use low range, stay off the brakes and keep the nose pointing downhill.',
    back: 'Keep the wheels turning up the loose shale. The broken step is halfway up',
  },
  {
    stop: 444,
    id: 'the-keyhole',
    name: 'The Keyhole',
    hint: 'Climb the ledges to the split in the granite. Line up early, because there is no room to turn inside.',
    back: 'Straighten up before the gap and lower the back wheels off each ledge',
  },
];

const { sin, cos, abs, min, max, sqrt, sign } = Math;
export const line = perRow(
  bends([
    [27, 44, -6],
    [47, 65, 7],
    [66, 86, -8],
    [88, 107, 6],
    [134, 147, 5],
    [148, 166, -9],
    [190, 208, 9],
    [210, 236, -14],
    [262, 279, 8],
    [281, 304, -7],
    [329, 345, -8],
    [346, 362, 9],
    [364, 380, -5],
    [403, 416, 8],
    [416, 431, -9],
    [455, 470, 9],
    [470, 482, -8],
    [494, 512, 6],
  ]),
);
const slope = perRow((s) => (line(s + 0.5) - line(s - 0.5)) / 1);
// Widths are measured square to the track, so a bend is no narrower than a straight.
const stretch = perRow((s) => sqrt(1 + slope(s) ** 2));

const base = perRow(
  bends([
    [98, 112, 1.9],
    [132, 170, 5.9],
    [188, 242, 14.6],
    [258, 310, 9.2],
    [326, 384, 7.2],
    [401, 432, -9.6],
    [453, 517, 19.4],
  ]),
);
export const rise = (s) => 1.5 + base(s);

// The river runs beside the start, along the track and then away to the right.
const river = perRow(
  (s) => -19 * (1 - ramp(18, 50, s)) + 21 * ramp(89, 117, s) + 0.022 * max(0, s - 112) ** 2,
);
const drift = perRow((s) => slope(s) + river(s + 0.5) - river(s - 0.5));
/** Metres from the middle of the river, square to the current. */
export const channel = (x, s) => (x - line(s) - river(s)) / sqrt(1 + drift(s) ** 2);
export const waterAt = (x, s) => (s < 178 && abs(channel(x, s)) < 9 ? 0 : null);
export const creeks = [{ s: 72, half: 30, level: 0, depth: 0.45, flow: 1 }];
export function flow(x, s, out) {
  const t = drift(s),
    speed = (1.05 * (1 - ramp(4, 7.5, abs(channel(x, s))))) / sqrt(1 + t * t);
  out.x = -t * speed;
  out.z = speed;
  return out;
}
export const fork = () => 0;

// Deep holes scoured on alternate sides of the river: station, metres right of
// the track, half length, half width and extra depth.
export const holes = [
  [56, 2.7, 5, 2, 0.8],
  [69, -2.5, 5.4, 2, 0.92],
  [83, 2.4, 5, 1.9, 0.86],
  [94, -2.8, 3.8, 1.8, 0.66],
];

// Diagonal clay mounds. The lean swaps from one to the next.
export const mounds = [
  [195.5, 0.42, 0.62],
  [204.5, -0.5, 0.7],
  [213, 0.55, 0.74],
  [222, -0.46, 0.8],
  [231, 0.5, 0.72],
];

// Gutters that the rain has cut across The Slip, deepest at the outer edge.
export const washouts = [
  [268.5, 0.3, 0.62],
  [280, -0.22, 0.78],
  [291.5, 0.34, 0.7],
  [299.5, -0.1, 0.5],
];

// Granite ledges on the last climb: station, skew, high side, height and length.
export const ledges = [
  [459, 0.34, -1, 0.44, 4.2],
  [465.5, -0.42, 1, 0.52, 4.4],
  [472, 0.3, -1, 0.56, 4.6],
  [476.2, 0.18, -1, 0.36, 3.2],
  [484.5, -0.2, 1, 0.5, 4.4],
  [491, 0.24, -1, 0.58, 4.8],
  [498, -0.46, 1, 0.55, 4.6],
  [502, -0.24, 1, 0.38, 3.4],
  [508.5, 0.4, -1, 0.54, 4.4],
];
const nearby = Array.from({ length: 70 }, (_, i) => ledges.filter(([s]) => s >= i + 440 && s <= i + 461));
export function ledge(u, s, paint = false) {
  if (s < 452 || s >= 516 || abs(u) > 5.5) return 0;
  let y = 0;
  for (const [at, skew, high, h, len] of nearby[Math.floor(s) - 450] ?? []) {
    const t = s - at - skew * u - 0.12 * sin(3 * u + at) - 0.05 * cos(6.2 * u - at);
    if (t < -1.3 || t > len + 0.5) continue;
    const hard = ramp(-0.5, 1.1, high * u + 0.1 * sin(5 * u));
    const fade = 1 - ramp(0.3 * len, len, t);
    if (paint) y = max(y, ramp(-0.25, 0.05, t) * fade);
    else
      y +=
        h * (0.52 + 0.48 * hard) * ramp(-0.12, 0.62 - 0.36 * hard, t) * fade - 0.09 * bell((t + 0.42) * 2.4);
  }
  return y * (1 - ramp(3.2, 5.4, abs(u)));
}

// How the ground beside the track rises (positive) or falls away (negative).
const left = perRow(
  (s) =>
    0.34 +
    0.3 * ramp(118, 150, s) +
    0.36 * ramp(180, 214, s) -
    2 * ramp(303, 330, s) +
    0.25 * band(s, 402, 428, 10) +
    1.75 * band(s, 464, 496, 14) +
    0.25 * ramp(505, 526, s),
);
const right = perRow(
  (s) =>
    0.4 -
    0.15 * ramp(128, 160, s) -
    0.75 * ramp(192, 222, s) -
    0.5 * ramp(250, 268, s) +
    0.2 * band(s, 402, 428, 10) +
    1.65 * band(s, 468, 494, 12),
);
export const width = perRow((s) => {
  const pad = bay(stages, end, s);
  return (
    2.25 +
    0.16 * sin(0.31 * s) +
    2.75 * pad +
    0.35 * band(s, 138, 166, 6) -
    0.28 * band(s, 334, 376, 6) +
    0.25 * band(s, 402, 432, 6) -
    0.42 * band(s, 480, 492, 5)
  );
});
export const lean = perRow(
  (s) => 0.215 * band(s, 268, 296, 9) - 0.07 * band(s, 338, 346, 5) + 0.08 * band(s, 356, 368, 6),
);

/** Which kind of country each part of the track runs through, from 0 to 1. */
export const zones = perRow((s) => ({
  clay: band(s, 192, 240, 8),
  slip: band(s, 262, 303, 6),
  spine: band(s, 329, 381, 5),
  shale: band(s, 404, 430, 5),
  granite: ramp(449, 458, s),
  alpine: ramp(236, 330, s),
}));

export function section(s) {
  const centre = line(s),
    k = stretch(s),
    pad = bay(stages, end, s),
    level = rise(s),
    w = width(s),
    l = left(s),
    r = right(s),
    tilt = lean(s),
    zone = zones(s),
    { clay, slip, spine, shale, granite } = zone;
  const rough = 1 - pad;
  const logs = band(s, 137, 166, 4);
  return (a) => {
    const x = a + centre,
      u = a / k,
      d = abs(u),
      edge = d - w;
    const wav = sin(2.2 * x + 0.71 * s) + 0.62 * cos(0.83 * x - 1.37 * s) + 0.34 * sin(5.4 * x + 3.2 * s);
    const ruts = bell((abs(u + 0.13 * sin(s * 0.71) + 0.06 * cos(1.4 * s)) - 0.8) * 3.4);
    let floor = 0.03 * wav + 0.045 * sin(s * 0.63 + 0.4 * x) - (0.05 + 0.07 * clay + 0.05 * logs) * ruts;
    // Tree roots and hollows between the logs.
    floor += logs * (0.085 * sin(1.5 * s + 0.8 * u) - 0.05 * ruts);
    if (clay) {
      for (const [at, skew, h] of mounds) {
        const t = s - at - skew * u;
        if (abs(t) > 5) continue;
        const heavy = 1 + 0.2 * u * sign(skew);
        floor += h * heavy * bell(t / 1.25) - 0.52 * h * (1 - 0.16 * u * sign(skew)) * bell((t - 2.5) / 1.1);
      }
      floor -= clay * 0.16 * ruts * (1 + 0.6 * sin(0.9 * s + sign(u)));
    }
    if (slip) {
      for (const [at, skew, h] of washouts) {
        const t = s - at - skew * u - 0.2 * sin(2.4 * u + at);
        floor -= h * (0.28 + 0.72 * ramp(-1.6, 2, u)) * bell(t / 0.72);
      }
      // The drain at the foot of the hill.
      floor -= slip * 0.42 * bell((u + 2 + 0.2 * sin(0.6 * s)) * 1.7);
      floor -= slip * 0.3 * ramp(1.35, 2.3, u) * (0.6 + 0.4 * sin(1.1 * s));
    }
    if (spine) {
      // Upturned beds cross the crest on a long diagonal.
      const strata = s - 0.85 * u + 0.25 * sin(1.3 * u + 0.4 * s);
      floor +=
        spine * (0.13 * sin(2.05 * strata) + 0.09 * sin(3.7 * strata + 1.2) + 0.05 * cos(6.3 * strata));
      floor +=
        spine * (0.34 * bell((s - 351) / 3.4) - 0.3 * bell((s - 357.5) / 2.4) + 0.4 * bell((s - 371) / 2.7));
    }
    if (shale) {
      const gully = u + 0.75 * sin(0.42 * s + 0.6);
      floor -= shale * 0.4 * bell(gully * 1.55);
      // One harder bed makes a step in the middle of the descent.
      const t = s - 415.5 - 0.42 * u;
      floor -= 0.5 * (ramp(-0.25, 0.35, t) - ramp(0.8, 6, t));
    }
    floor += ledge(u, s) + granite * rough * (0.045 * sin(3.1 * u + 1.6 * s) + 0.04 * cos(4.4 * u - 1.9 * s));
    floor = level + floor * (rough + 0.12 * pad) * (1 - ramp(1.5, 7, edge));
    floor += tilt * -min(3.2, max(-2.6, u));

    const v = u < 0 ? l : r,
      out = max(0, edge);
    const hills =
      1.25 * sin(0.17 * x + 0.12 * s) + 0.95 * cos(0.31 * x - 0.19 * s) + 0.5 * sin(0.62 * x + 0.47 * s);
    let side;
    if (v > 0) {
      side = v * (1.75 * ramp(-0.25, 2.3, edge) + 0.52 * min(34, out) + 0.18 * out);
      side += clay * (u < 0 ? 0.9 : 0.3) * ramp(-0.1, 0.9, edge) * (1 - ramp(4, 9, edge));
    } else {
      // A worn lip, a steep face and then a longer slope down into the cloud.
      side = v * (1.5 * ramp(0.1, 2.6, edge) + 0.74 * min(30, out) + 0.3 * out);
      side += 0.12 * bell((edge + 0.1) * 1.7) * (1 - pad);
    }
    let y = floor + side + ramp(1.5, 12, edge) * (hills + 0.16 * wav);
    y +=
      ramp(0.2, 3, edge) *
      (0.12 * wav + (0.2 + 0.25 * (spine + slip + granite)) * sin(1.05 * x + 1.4 * s) * 0.6);
    // The spur is narrow. Its far sides drop back into the cloud.
    const away = max(0, d - 21 - 4 * sin(0.09 * s) - 2.5 * sin(0.23 * s + sign(u)));
    y -= ramp(196, 256, s) * (1.5 * away * ramp(0, 16, away) + 0.12 * hills * min(8, away));
    // The ground drops away beyond the tower.
    y -= 0.9 * max(0, s - end - 15) * ramp(end + 15, end + 28, s);

    const bed = s < 180 ? abs(channel(x, s)) + 0.35 * sin(0.7 * x + 0.5 * s) + 0.2 * sin(1.9 * s - x) : 99;
    let wet = false,
      deep = 0;
    if (bed < 26) {
      let depth = 0.36 + 0.07 * wav + 0.09 * sin(0.5 * s);
      for (const [at, across, long, wide, more] of holes) {
        const f = bell((s - at) / long) * bell((u - across) / wide);
        deep += f;
        depth += more * f;
      }
      // Away from the track the river scours its own bed.
      depth += 0.35 * ramp(3.4, 6, d) * (1 - ramp(3, 6, bed));
      const shore = ramp(4.6, 8.6, bed);
      const bank = -depth * (1 - shore) + 0.55 * shore;
      const dry = max(y, 0.6 + 0.1 * wav);
      y = bank + (dry - bank) * ramp(6.4, 12.5, bed);
      wet = y < 0 && bed < 9;
    }
    const type = wet
      ? deep > 0.5
        ? S.SoftBed
        : S.Water
      : edge > 0.6
        ? S.Grass
        : bed < 9.5
          ? S.Gravel
          : granite > 0.5
            ? ledge(u, s, true) > 0.25
              ? S.Rock
              : S.Gravel
            : spine > 0.45
              ? S.Rock
              : shale > 0.4
                ? S.Gravel
                : clay > 0.4
                  ? S.Clay
                  : S.Dirt;
    return {
      y,
      type,
      soft: wet ? (deep > 0.5 ? 0.8 : 0.16) : min(1, 0.24 * shale + clay * (0.12 + 0.3 * ruts) + 0.12 * logs),
      distance: d,
      edge,
      ruts,
      wet,
      bed,
      u,
      wav,
      zone,
    };
  };
}
