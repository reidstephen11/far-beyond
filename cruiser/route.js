import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp, band, bell, bends, bay } from '../expeditions/profile.js';
import { perRow } from '../crossing/perRow.js';

export const id = 'cruiser',
  name = 'Cruiser Park',
  title = 'Jimna',
  destination = 'the top of Telecom Hill';
export const offTrack = 'Off the track',
  end = 660;
export const stages = [
  {
    stop: 10,
    id: 'claw-gorge',
    name: 'Claw Gorge',
    hint: 'Drop in between the rocks, then feel for the ones under the water. The long pool at the end is the deepest.',
    back: 'Keep moving through the long pool, then pick your way between the boulders',
  },
  {
    stop: 122,
    id: 'cruiser-canyon',
    name: 'Cruiser Canyon',
    hint: 'Each rock step is higher on one side. Put a tyre on the broken corner, not the clean face.',
    back: 'Lower the front down each step slowly and watch the tail behind you',
  },
  {
    stop: 212,
    id: 'the-scrub',
    name: 'The Scrub',
    hint: 'One deep rut runs right up the middle. Keep a wheel on each side of it, even where it wanders.',
    back: 'Straddle the rut all the way down. Roots cross it where it is steepest',
  },
  {
    stop: 296,
    id: 'camp-road',
    name: 'Camp Road',
    hint: 'The banks are as high as your roof. Ride the ribs between the ruts and set up early for the dog-leg.',
    back: 'Go slowly into the dog-leg. The ruts swap sides just below it',
  },
  {
    stop: 408,
    id: 'grass-tree-ridge',
    name: 'Grass Tree Ridge',
    hint: 'It looks easy. Stay left of the big hole, then square up for the rock step.',
    back: 'Ease off the rock step, then stay right of the big hole',
  },
  {
    stop: 484,
    id: 'the-shale-slide',
    name: 'The Shale Slide',
    hint: 'Loose shale all the way down. Use low range and keep off the brakes, or the tail will come round.',
    back: 'Momentum helps, but wheelspin only digs through the shale',
  },
  {
    stop: 546,
    id: 'telecom-hill',
    name: 'Telecom Hill',
    hint: 'Pick your line. Rock steps on the left, deep ruts up the middle, or loose shale on the right.',
    back: 'Point it straight down. Turning across the hill is how trucks roll here',
  },
];

const { sin, cos, abs, min, max, sqrt, sign } = Math;
export const line = perRow(
  bends([
    [27, 44, 7],
    [46, 64, -9],
    [66, 84, 6],
    [86, 105, -5],
    [140, 156, 6],
    [160, 178, -9],
    [180, 194, 5],
    [232, 254, 5],
    [256, 278, -7],
    [316, 336, -5],
    // The dog-leg.
    [344, 359, 8],
    [364, 384, -4],
    [426, 444, 6],
    [448, 466, -8],
    [501, 514, -7],
    [514, 529, 8],
    [566, 600, 7],
    [606, 642, -6],
  ]),
);
const slope = perRow((s) => line(s + 0.5) - line(s - 0.5));
// Widths are measured square to the track, so a bend is no narrower than a straight.
const stretch = perRow((s) => sqrt(1 + slope(s) ** 2));
const base = perRow(
  bends([
    [101, 118, 1.7],
    [139, 196, 7.9],
    [228, 282, 13.4],
    [313, 392, 11],
    [426, 440, 1.6],
    [450, 467, 1.9],
    [500, 531, -10.8],
    [563, 603, 13.2],
    [600, 643, 14.6],
  ]),
);
export const rise = (s) => 1.5 + base(s);

// Cowah Creek comes in from the right, runs down the gorge with the track and leaves to the left.
const creek = perRow(
  (s) => 20 * (1 - ramp(15, 43, s)) - 23 * ramp(82, 107, s) - 0.022 * max(0, s - 104) ** 2,
);
const drift = perRow((s) => slope(s) + creek(s + 0.5) - creek(s - 0.5));
/** Metres from the middle of the creek, square to the current. */
export const channel = (x, s) => (x - line(s) - creek(s)) / sqrt(1 + drift(s) ** 2);
export const waterAt = (x, s) => (s < 172 && abs(channel(x, s)) < 7.6 ? 0 : null);
export const creeks = [{ s: 68, half: 28, level: 0, depth: 0.5, flow: 1 }];
export function flow(x, s, out) {
  const t = drift(s),
    speed = (0.8 * (1 - ramp(3.2, 6.4, abs(channel(x, s))))) / sqrt(1 + t * t);
  out.x = -t * speed;
  out.z = speed;
  return out;
}
export const fork = () => 0;

// Holes scoured beside the boulders: station, metres right of the track, half length, half width, extra depth.
export const holes = [
  [40, -2.3, 3.2, 1.5, 0.6],
  [53, 2.2, 3.6, 1.5, 0.7],
  [65, -2.4, 3.6, 1.6, 0.75],
];

// Rock steps: station, skew, high side, height and length.
export const steps = [
  [142, 0.3, 1, 0.46, 4.4],
  [149, -0.36, -1, 0.56, 4.8],
  [156.5, 0.42, 1, 0.52, 4.6],
  [163, -0.2, 1, 0.6, 5],
  [170.5, 0.34, -1, 0.58, 4.6],
  [175.4, 0.2, -1, 0.36, 3.2],
  [182.5, -0.38, 1, 0.58, 5],
  [189.5, 0.24, -1, 0.5, 4.4],
];
// The left line up Telecom Hill.
export const stairs = [
  [566, 0.22, 0.24],
  [572, -0.26, 0.32],
  [578.5, 0.3, 0.36],
  [584.5, -0.18, 0.3],
  [590.5, 0.24, 0.4],
  [596.5, -0.3, 0.3],
  [609, 0.26, 0.34],
  [615, -0.24, 0.4],
  [621.5, 0.2, 0.36],
  [627.5, -0.3, 0.42],
  [634, 0.24, 0.3],
];
export function ledge(u, s, paint = false) {
  if (s < 134 || s > 200 || abs(u) > 5.5) return 0;
  let y = 0;
  for (const [at, skew, high, h, len] of steps) {
    const t = s - at - skew * u - 0.12 * sin(3 * u + at) - 0.05 * cos(6.2 * u - at);
    if (t < -1.3 || t > len + 0.5) continue;
    const hard = ramp(-0.5, 1.1, high * u + 0.1 * sin(5 * u));
    const fade = 1 - ramp(0.3 * len, len, t);
    if (paint) y = max(y, ramp(-0.25, 0.05, t) * fade);
    else
      y += h * (0.5 + 0.5 * hard) * ramp(-0.12, 0.62 - 0.36 * hard, t) * fade - 0.09 * bell((t + 0.42) * 2.4);
  }
  return y * (1 - ramp(3.2, 5.4, abs(u)));
}
/** Where the three lines up Telecom Hill lie across the slope, each from 0 to 1. */
export const lanes = (u, s) => {
  const w = 0.35 * sin(0.21 * s);
  const steps = 1 - ramp(-2.3, -1.6, u + w),
    shale = ramp(1.7, 2.5, u + w);
  return { steps, shale, ruts: 1 - max(steps, shale) };
};
export function stair(u, s, paint = false) {
  let y = 0;
  for (const [at, skew, h] of stairs) {
    const t = s - at - skew * (u + 3.4) - 0.1 * sin(3 * u + at);
    if (t < -1.2 || t > 5) continue;
    const fade = 1 - ramp(1.2, 4.4, t);
    if (paint) y = max(y, ramp(-0.25, 0.05, t) * fade);
    else y += h * ramp(-0.12, 0.42, t) * fade - 0.08 * bell((t + 0.4) * 2.4);
  }
  return y;
}

// How the ground beside the track rises (positive) or falls away (negative).
const left = perRow(
  (s) =>
    0.55 +
    0.75 * band(s, 30, 92, 12) +
    1.75 * band(s, 144, 190, 12) -
    0.1 * ramp(214, 236, s) -
    1.25 * ramp(398, 428, s) +
    0.95 * band(s, 498, 552, 14) +
    0.35 * ramp(560, 590, s) -
    0.3 * ramp(612, 650, s),
);
const right = perRow(
  (s) =>
    0.5 +
    0.7 * band(s, 34, 92, 12) +
    1.8 * band(s, 144, 190, 12) -
    0.1 * ramp(214, 236, s) -
    1.15 * ramp(394, 424, s) +
    0.2 * band(s, 536, 556, 12) +
    0.3 * ramp(560, 590, s) -
    0.3 * ramp(612, 650, s),
);
export const width = perRow((s) => {
  const pad = bay(stages, end, s);
  return (
    2.25 +
    0.14 * sin(0.31 * s) +
    2.75 * pad +
    0.3 * band(s, 144, 190, 6) -
    0.45 * band(s, 316, 390, 5) +
    3 * band(s, 566, 646, 7)
  );
});
export const lean = perRow(
  (s) =>
    0.13 * band(s, 317, 325, 4) -
    0.12 * band(s, 333, 343, 4) +
    0.13 * band(s, 362, 372, 4) -
    0.1 * band(s, 379, 387, 3) +
    0.13 * band(s, 505, 522, 6),
);
// How far the rut up The Scrub wanders from the middle.
export const wander = (s) => 0.34 * sin(0.19 * s) + 0.12 * sin(0.47 * s + 1);

/** Which kind of country each part of the track runs through, from 0 to 1. */
export const zones = perRow((s) => ({
  gorge: 1 - ramp(98, 120, s),
  canyon: band(s, 141, 194, 5),
  scrub: band(s, 230, 279, 5),
  jungle: band(s, 196, 290, 22),
  camp: band(s, 315, 390, 4),
  ridge: band(s, 416, 484, 20),
  shale: band(s, 502, 528, 5),
  hill: ramp(560, 567, s) * (1 - ramp(639, 645, s)),
  dry: ramp(290, 410, s),
}));

/** The country around the track, out to the horizon. The track's own ground runs into it. */
export function country(x, s) {
  return (
    11 +
    0.012 * max(0, min(700, s)) +
    8 * sin(0.021 * x + 0.013 * s + 1) +
    7 * cos(0.017 * s - 0.024 * x) +
    4 * sin(0.047 * x - 0.031 * s) +
    2 * cos(0.083 * s + 0.061 * x) +
    0.8 * sin(0.19 * x + 0.13 * s)
  );
}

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
    { canyon, scrub, camp, ridge, shale, hill } = zone;
  const rough = 1 - pad,
    rut = wander(s),
    // Camp Road's ruts take turns to be the deep one.
    swap = sin(0.155 * (s - 317));
  return (a) => {
    const x = a + centre,
      u = a / k,
      d = abs(u),
      edge = d - w;
    const wav = sin(2.2 * x + 0.71 * s) + 0.62 * cos(0.83 * x - 1.37 * s) + 0.34 * sin(5.4 * x + 3.2 * s);
    const ruts = bell((abs(u + 0.13 * sin(s * 0.71) + 0.06 * cos(1.4 * s)) - 0.8) * 3.4);
    let floor = 0.03 * wav + 0.045 * sin(s * 0.63 + 0.4 * x) - 0.06 * ruts * (1 - camp) * (1 - scrub);
    if (canyon)
      floor +=
        ledge(u, s) + canyon * rough * (0.05 * sin(3.1 * u + 1.6 * s) + 0.045 * cos(4.4 * u - 1.9 * s));
    if (scrub) {
      // One washed-out rut, undercut on alternate sides, with roots across the ground beside it.
      const v = u - rut,
        deep = 0.62 + 0.16 * sin(0.33 * s) + 0.08 * sin(1.1 * s);
      floor -= scrub * deep * bell((v * (1.9 + 0.35 * sign(v) * sin(0.4 * s))) ** 2 * 1.1);
      floor += scrub * (0.07 * bell(((s + 0.5 * u) % 5.7) - 2.8) + 0.05 * sin(1.3 * s + 2 * u));
    }
    if (camp) {
      const c = 0.12 * sin(0.4 * s),
        leftRut = bell((u - c + 0.86) * 2.35),
        rightRut = bell((u - c - 0.86) * 2.35);
      floor -= camp * ((0.47 + 0.22 * swap) * leftRut + (0.47 - 0.22 * swap) * rightRut);
      floor += camp * 0.09 * sin(1.15 * s + 1.4 * u);
      // The rut that crosses the entry, and the dip after the dog-leg.
      floor -= 0.46 * bell((s - 319.5 - 0.55 * u) / 0.8) + 0.4 * ramp(0.8, -1.2, u) * bell((s - 368) / 1.9);
    }
    if (ridge) {
      // A hole on the right that swallows a small truck, and a step in the bedrock.
      floor -= 0.95 * bell((s - 446.5) / 2.1) * ramp(-0.5, 0.9, u) * (1 - ramp(2, 3.2, u));
      const t = s - 459.5 - 0.42 * u - 0.12 * sin(3 * u);
      floor += 0.52 * (ramp(-0.15, 0.3, t) - ramp(1.2, 6, t));
      floor += 0.3 * bell((s - 434 + 0.3 * u) / 2.2) - 0.26 * bell((s - 438.5 + 0.3 * u) / 1.8);
    }
    if (shale) {
      floor -= shale * 0.42 * bell((u + 0.8 * sin(0.36 * s + 0.4)) * 1.6);
      const t = s - 517 + 0.5 * u;
      floor -= 0.45 * (ramp(-0.25, 0.35, t) - ramp(0.8, 6, t));
    }
    if (hill) {
      const lane = lanes(u, s);
      const c = 0.22 * sin(0.17 * s),
        pair = bell((abs(u - c) - 0.8) * 2.7);
      floor +=
        hill *
        (lane.steps * (stair(u, s) + 0.05 * sin(3.1 * u + 1.7 * s)) -
          lane.ruts *
            ((0.5 + 0.14 * sin(0.37 * s + 2 * sign(u - c))) * pair +
              0.3 * bell((((s + 0.5 * u) % 8.6) - 4.3) / 0.75)) +
          lane.shale * (0.2 * sin(0.72 * s + 0.35 * u) - 0.17 * (u - 3.6) + 0.12 * sin(1.63 * s - 0.8 * u)));
      floor += hill * 0.05 * wav;
    }
    floor = level + floor * (rough + 0.12 * pad) * (1 - ramp(1.5, 7, edge));
    floor += tilt * -min(3.2, max(-2.6, u));

    const v = u < 0 ? l : r,
      out = max(0, edge);
    const hills =
      0.9 * sin(0.13 * x + 0.1 * s) + 0.45 * cos(0.27 * x - 0.17 * s) + 0.12 * sin(0.62 * x + 0.47 * s);
    let side;
    if (v > 0) side = v * (1.6 * ramp(-0.25, 2.3, edge) + 6 * (1 - Math.exp(-out / 13)) + 0.05 * out);
    else {
      side = v * (1.2 * ramp(0.1, 2.8, edge) + 0.56 * min(34, out) + 0.2 * out);
      side += 0.12 * bell((edge + 0.1) * 1.7) * (1 - pad);
    }
    // Camp Road has worn down between its own banks, to about roof height.
    const cut = 2.05 + 0.25 * sin(0.4 * s + sign(u));
    side += camp * cut * ramp(-0.15, 0.85, edge) * (1 - 0.75 * ramp(2.5, 11, edge));
    // The canyon's beds weather into ledges.
    side += canyon * 0.17 * sin(5.6 * side);
    let y = floor + side + ramp(1.5, 12, edge) * (hills + 0.16 * wav);
    y += ramp(0.2, 3, edge) * (0.12 * wav + 0.1 * sin(1.05 * x + 1.4 * s));
    // The top of the hill drops away beyond the tower.
    y -= 0.5 * max(0, s - end - 17) * ramp(end + 17, end + 32, s);
    y += (country(x, s) - y) * ramp(34, 88, d);

    const bed = s < 174 ? abs(channel(x, s)) + 0.35 * sin(0.7 * x + 0.5 * s) + 0.2 * sin(1.9 * s - x) : 99;
    let wet = false,
      deep = 0;
    if (bed < 26) {
      // Shallow over the rocks, then one long pool before the way out.
      let depth = 0.36 + 0.07 * wav + 0.08 * sin(0.5 * s) + 0.3 * band(s, 76, 86, 5);
      for (const [at, across, long, wide, more] of holes) {
        const f = bell((s - at) / long) * bell((u - across) / wide);
        deep += f;
        depth += more * f;
      }
      depth += 0.35 * ramp(3.4, 6, d) * (1 - ramp(2.5, 5, bed));
      const shore = ramp(3.7, 7, bed);
      const bank = -depth * (1 - shore) + 0.5 * shore;
      const dry = max(y, 0.6 + 0.1 * wav);
      y = bank + (dry - bank) * ramp(5.2, 10, bed);
      wet = y < 0 && bed < 7.6;
    }
    const lane = hill > 0.5 ? lanes(u, s) : null;
    const type = wet
      ? deep > 0.5
        ? S.SoftBed
        : S.Water
      : edge > 0.6
        ? camp > 0.5 && edge < 1.4
          ? S.Clay
          : S.Grass
        : bed < 8
          ? S.Gravel
          : canyon > 0.5
            ? ledge(u, s, true) > 0.25
              ? S.Rock
              : S.Gravel
            : lane
              ? lane.steps > 0.5
                ? stair(u, s, true) > 0.2
                  ? S.Rock
                  : S.Gravel
                : lane.shale > 0.5
                  ? S.Gravel
                  : S.Dirt
              : shale > 0.4
                ? S.Gravel
                : camp > 0.4 || scrub > 0.4
                  ? S.Clay
                  : S.Dirt;
    return {
      y,
      type,
      soft: wet
        ? deep > 0.5
          ? 0.7
          : 0.12
        : min(1, 0.22 * shale + 0.1 * scrub + (lane ? 0.24 * lane.shale : 0)),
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
