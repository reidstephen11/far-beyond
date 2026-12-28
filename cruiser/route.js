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
    hint: 'Drop off the clay shelf, cross the creek and pick a line over the loose rocks. The brown pool at the end is the deep one.',
    back: 'Keep moving through the brown pool, then pick a line over the loose rocks',
  },
  {
    stop: 122,
    id: 'cruiser-canyon',
    name: 'Cruiser Canyon',
    hint: 'Put your tyres up on the rocks instead of dropping between them. Straddle the gap where two big ones close in.',
    back: 'Lower the front off each rock slowly and watch the tail behind you',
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
    hint: 'A deep slot runs up the middle. Keep a tyre on each side of it and follow it wherever it wanders.',
    back: 'Straddle the slot all the way down. It swings across just below the dog-leg',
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
    id: 'cruiser-climb',
    name: 'Cruiser Climb',
    hint: 'You take this one downhill. Stay on the humps between the washouts and use low range, not the brakes.',
    back: 'Climb the humps between the washouts. Cross the one that cuts over the track square on',
  },
  {
    stop: 546,
    id: 'telecom-hill',
    name: 'Telecom Hill',
    hint: 'Rock ledges on the left of the face, loose shale beside the red bank. Then dodge the holes on the clay above.',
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
    // Off the clay shelf to the gravel beside the creek, and out again.
    [22, 25.6, -0.85],
    [101, 117, 2.55],
    [139, 196, 7.9],
    [228, 282, 13.4],
    [313, 392, 11],
    [426, 440, 1.6],
    [450, 467, 1.9],
    [497, 536, -10.8],
    [563, 603, 13.2],
    [600, 643, 14.6],
  ]),
);
export const rise = (s) => 1.5 + base(s);

// Cowah Creek crosses from right to left, bends back over the track in one long pool, then leaves to the left.
const pool = perRow((s) => band(s, 76, 95, 7));
const creek = perRow(
  (s) =>
    20 - 34 * ramp(20, 46, s) + 14 * ramp(58, 79, s) - 23 * ramp(94, 114, s) - 0.022 * max(0, s - 112) ** 2,
);
const drift = perRow((s) => slope(s) + creek(s + 0.5) - creek(s - 0.5));
/** Metres from the middle of the creek, square to the current. */
export const channel = (x, s) => (x - line(s) - creek(s)) / sqrt(1 + drift(s) ** 2) / (1 + 0.45 * pool(s));
export const waterAt = (x, s) => (s < 172 && abs(channel(x, s)) < 7.6 ? 0 : null);
export const creeks = [
  { s: 33, half: 9, level: 0, depth: 0.3, flow: 1 },
  { s: 85, half: 14, level: 0, depth: 0.7, flow: 0.4 },
];
export function flow(x, s, out) {
  const t = drift(s),
    speed = (0.8 * (1 - 0.65 * pool(s)) * (1 - ramp(3.2, 6.4, abs(channel(x, s))))) / sqrt(1 + t * t);
  out.x = -t * speed;
  out.z = speed;
  return out;
}
export const fork = () => 0;

// Holes in the floor of the pool: station, metres right of the track, half length, half width, extra depth.
export const holes = [
  [82, 2.4, 3.2, 1.5, 0.45],
  [90, -2.3, 3.4, 1.5, 0.5],
];

// Rock ledges across the canyon: station, skew, high side, height and length.
export const steps = [
  [146.5, 0.3, 1, 0.42, 4.2],
  [162.5, -0.32, -1, 0.5, 4.4],
  [176.5, 0.34, 1, 0.44, 4],
  [188, -0.3, 1, 0.56, 4.8],
];
// Smooth backs of bedrock in the canyon's floor: metres right, station, half width, half length and height.
export const backs = [
  [-2.1, 143.5, 1.2, 1.9, 0.5],
  [2, 153.5, 1.75, 3.6, 0.85],
  [-2.4, 157, 1.2, 2, 0.6],
  // The pair that close in on a narrow gap.
  [-1.6, 169, 1.2, 3.2, 0.72],
  [1.55, 170.6, 1.2, 3.4, 0.84],
  [0.3, 182.6, 1.25, 1.5, 0.34],
  [2.6, 184, 1.4, 2.6, 0.75],
  [-2.5, 193.5, 1.4, 2.2, 0.6],
];
export function back(u, s) {
  let y = 0;
  if (s < 138 || s > 200) return y;
  for (const [at, mid, a, b, h] of backs) {
    const q = ((u - at) / a) ** 2 + ((s - mid) / b) ** 2;
    if (q < 1) y = max(y, h * (1 - q) ** 0.6 * (1 + 0.08 * sin(3.1 * u + 2.3 * s)));
  }
  return y;
}
// Beds of shale that stand out of the first face of Telecom Hill, the biggest near the bottom.
export const stairs = [
  [564, 0.16, 0.36],
  [568.4, -0.2, 0.24],
  [572.6, 0.22, 0.3],
  [577, -0.14, 0.24],
  [581.4, 0.2, 0.32],
  [586, -0.18, 0.26],
];
// Holes dug by spinning tyres in the clay above it: station, metres right, half length, half width, depth.
export const scoops = [
  [609.5, 0.9, 1.3, 0.85, 0.46],
  [613.6, -0.8, 1.4, 0.85, 0.5],
  [618.4, 0.8, 1.3, 0.9, 0.52],
  [622.6, -0.9, 1.3, 0.85, 0.46],
  [627.4, 0.75, 1.5, 0.9, 0.54],
  [631.8, -0.8, 1.3, 0.85, 0.5],
  [636.4, 0.8, 1.3, 0.85, 0.42],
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
/** The parts of Telecom Hill, each from 0 to 1: ledges and shale on the face, then clay above. */
export const lanes = (u, s) => {
  const w = 0.35 * sin(0.21 * s),
    face = 1 - ramp(589, 595, s),
    shale = face * ramp(1.3, 2.3, u + w);
  return { steps: face - shale, shale, ruts: 1 - face };
};
export function stair(u, s, paint = false) {
  let y = 0;
  for (const [at, skew, h] of stairs) {
    const t = s - at - skew * (u + 1.4) - 0.1 * sin(3 * u + at);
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
    0.5 +
    0.25 * band(s, 30, 92, 12) +
    0.7 * band(s, 144, 190, 12) -
    0.1 * ramp(214, 236, s) -
    1.2 * ramp(398, 428, s) +
    0.95 * band(s, 498, 536, 14) +
    0.95 * ramp(536, 562, s) -
    0.85 * ramp(598, 640, s),
);
const right = perRow(
  (s) =>
    0.5 +
    0.85 * band(s, 34, 92, 12) +
    1.35 * band(s, 144, 190, 12) -
    0.1 * ramp(214, 236, s) -
    1.15 * ramp(394, 424, s) +
    0.2 * band(s, 536, 556, 12) +
    0.95 * ramp(544, 565, s) -
    0.95 * ramp(598, 640, s),
);
// Banks cut beside the track: side, from, to, height, how far they lean back, and how quickly they start.
const banks = [
  [-1, 23, 30, 0.7, 0.8, 3],
  [1, 22, 28, 0.9, 0.7, 3],
  [-1, 226, 282, 1.5, 0.7, 5],
  [1, 230, 280, 0.6, 0.9, 5],
  [-1, 317, 390, 1.3, 1.5, 4],
  [1, 317, 390, 1.95, 1.1, 4],
  [-1, 502, 526, 0.5, 0.7, 5],
  [1, 500, 531, 1.15, 0.6, 5],
  // Telecom Hill: the high red bank beside the face, then the cutting above it.
  [1, 562, 592, 2.9, 1.2, 7],
  [-1, 560, 584, 1, 1, 6],
  [-1, 592, 607, 2.3, 0.8, 5],
  [1, 598, 610, 1.1, 0.8, 4],
  [-1, 616, 641, 0.55, 0.7, 5],
];
const cuts = perRow((s) =>
  banks
    .map(([side, from, to, h, run, f]) => ({
      side,
      run,
      h: h * (1 + 0.13 * sin(0.4 * s + side) + 0.06 * sin(1.3 * s)) * band(s, from, to, f),
    }))
    .filter(({ h }) => h > 0.01),
);
/** How high the cut bank stands above the track's edge. */
export function cut(side, edge, s) {
  let y = 0;
  for (const b of cuts(s)) if (b.side === side) y += b.h * ramp(-0.15, b.run, edge);
  return y * (1 - 0.7 * ramp(3, 13, edge));
}
export const width = perRow((s) => {
  const pad = bay(stages, end, s);
  return (
    2.25 +
    0.14 * sin(0.31 * s) +
    2.75 * pad +
    0.5 * band(s, 144, 194, 6) +
    0.45 * band(s, 317, 390, 5) +
    1.6 * band(s, 503, 529, 6) +
    5.1 * band(s, 542, 588, 10) +
    0.9 * band(s, 604, 646, 7)
  );
});
export const lean = perRow(
  (s) =>
    0.1 * band(s, 151, 157, 3) +
    0.13 * band(s, 317, 325, 4) -
    0.12 * band(s, 333, 343, 4) +
    0.13 * band(s, 362, 372, 4) -
    0.1 * band(s, 379, 387, 3) +
    0.1 * band(s, 505, 516, 6),
);
// How far the rut up The Scrub and the slot up Camp Road wander from the middle.
export const wander = (s) => 0.34 * sin(0.19 * s) + 0.12 * sin(0.47 * s + 1);
export const slot = (s) => 0.55 * sin(0.115 * s + 0.6) + 0.22 * sin(0.31 * s + 1);
// Two washouts run down Cruiser Climb. The left one cuts across to the middle.
const washouts = [
  (s) => -2.2 + 0.4 * sin(0.27 * s) + 2.7 * ramp(511, 522, s),
  (s) => 2.3 + 0.4 * sin(0.31 * s + 2),
];

/** Which kind of country each part of the track runs through, from 0 to 1. */
export const zones = perRow((s) => ({
  gorge: 1 - ramp(98, 120, s),
  bar: band(s, 40, 74, 5),
  canyon: band(s, 141, 194, 5),
  scrub: band(s, 230, 279, 5),
  jungle: band(s, 196, 290, 22),
  camp: band(s, 315, 390, 4),
  ridge: band(s, 416, 484, 20),
  wash: band(s, 502, 531, 5),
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
    { canyon, scrub, camp, ridge, wash, hill } = zone;
  const rough = 1 - pad,
    rut = wander(s),
    middle = slot(s),
    // Camp Road's shoulders take turns to be the high one.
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
        max(ledge(u, s), back(u, s)) +
        canyon * rough * (0.05 * sin(3.1 * u + 1.6 * s) + 0.045 * cos(4.4 * u - 1.9 * s));
    if (scrub) {
      // One washed-out rut, undercut on alternate sides, with roots across the ground beside it.
      const v = u - rut,
        deep = 0.62 + 0.16 * sin(0.33 * s) + 0.08 * sin(1.1 * s);
      floor -= scrub * deep * bell((v * (1.9 + 0.35 * sign(v) * sin(0.4 * s))) ** 2 * 1.1);
      floor += scrub * (0.07 * bell(((s + 0.5 * u) % 5.7) - 2.8) + 0.05 * sin(1.3 * s + 2 * u));
    }
    if (camp) {
      // One deep slot with rounded clay on both sides, worn into humps that don't line up.
      const v = u - middle,
        off = abs(v),
        side = sign(v);
      const deep = 0.92 + 0.2 * sin(0.37 * s) + 0.1 * sin(1.15 * s),
        half = 0.86 + 0.16 * sin(0.29 * s + 1.7 * side) + 0.08 * sin(1.3 * s + side);
      floor -= camp * deep * (1 - ramp(0.06, half, off));
      floor +=
        camp *
        ramp(0.45, 1.2, off) *
        (0.23 * sin(0.95 * s + 1.6 * side) + 0.07 * sin(2.1 * s + 2.4 * u) + 0.15 * side * swap);
      floor += camp * 0.36 * max(0, off - 0.95);
      // The rut that crosses the entry, and the dip after the dog-leg.
      floor -= 0.4 * bell((s - 319.5 - 0.55 * u) / 0.8) + 0.4 * ramp(0.8, -1.2, u) * bell((s - 368) / 1.9);
    }
    if (ridge) {
      // A hole on the right that swallows a small truck, and a step in the bedrock.
      floor -= 0.95 * bell((s - 446.5) / 2.1) * ramp(-0.5, 0.9, u) * (1 - ramp(2, 3.2, u));
      const t = s - 459.5 - 0.42 * u - 0.12 * sin(3 * u);
      floor += 0.52 * (ramp(-0.15, 0.3, t) - ramp(1.2, 6, t));
      floor += 0.3 * bell((s - 434 + 0.3 * u) / 2.2) - 0.26 * bell((s - 438.5 + 0.3 * u) / 1.8);
    }
    if (wash) {
      // Bare clay, washed into humps, with two gullies and a drop where roots hold the ground together.
      for (const [n, at] of washouts.entries()) {
        const v = u - at(s);
        floor -= wash * (0.62 + 0.14 * sin(0.43 * s + 2 * n)) * bell(v * (1.75 + 0.4 * sin(0.6 * s + n)));
      }
      floor +=
        wash * (0.15 * sin(0.85 * s + 1.1 * u) * cos(0.9 * u - 0.35 * s) + 0.06 * sin(2.3 * s - 1.7 * u));
      const t = s - 517 + 0.4 * u + 0.15 * sin(2.6 * u);
      floor -= 0.42 * (ramp(-0.2, 0.3, t) - ramp(0.8, 6, t));
    }
    if (hill) {
      const lane = lanes(u, s);
      let clay = 0.09 * sin(0.8 * s + 1.3 * u) + 0.05 * sin(1.9 * s - 1.6 * u);
      for (const [at, across, long, wide, deep] of scoops) {
        const t = (s - at) / long;
        // Tyres throw the clay out below each hole.
        if (abs(t) < 3) clay += deep * bell((u - across) / wide) * (0.35 * bell(t + 1.7) - bell(t));
      }
      clay -= 0.42 * bell((u + 2.6 + 0.3 * sin(0.3 * s)) * 1.7);
      floor +=
        hill *
        (lane.steps * (stair(u, s) + 0.06 * sin(3.1 * u + 1.7 * s) + 0.05 * sin(1.3 * s - 2.2 * u)) +
          lane.ruts * clay +
          lane.shale *
            (0.12 * sin(0.72 * s + 0.35 * u) + 0.1 * max(0, u - 2.2) + 0.09 * sin(1.63 * s - 0.8 * u)));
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
    const bank = cut(sign(u), edge, s);
    side += bank;
    // Rain cuts the banks into buttresses.
    side +=
      0.3 *
      min(1, bank) *
      ramp(0.1, 0.7, edge) *
      (sin(1.7 * s + 0.6 * sin(0.8 * s)) + 0.4 * sin(4.1 * s)) *
      (1 - ramp(1.6, 3, edge));
    // Sloping slabs lie along the foot of the canyon's sides.
    side -= canyon * 0.75 * side * (1 - ramp(1.4, 5.5, edge));
    side += canyon * 0.22 * max(0, sin(1.3 * u + 0.42 * s)) * ramp(0.2, 1.2, edge) * (1 - ramp(4, 7, edge));
    let y = floor + side + ramp(1.5, 12, edge) * (hills + 0.16 * wav);
    y += ramp(0.2, 3, edge) * (0.12 * wav + 0.1 * sin(1.05 * x + 1.4 * s));
    // The top of the hill drops away beyond the tower.
    y -= 0.5 * max(0, s - end - 17) * ramp(end + 17, end + 32, s);
    y += (country(x, s) - y) * ramp(34, 88, d);

    const bed = s < 174 ? abs(channel(x, s)) + 0.35 * sin(0.7 * x + 0.5 * s) + 0.2 * sin(1.9 * s - x) : 99;
    let wet = false,
      deep = 0;
    if (bed < 26) {
      // Shallow over the bedrock at the first crossing, deep in the pool.
      let depth = 0.3 + 0.07 * wav + 0.06 * sin(0.5 * s) + 0.42 * pool(s);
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
        ? cut(sign(u), edge, s) > 0.3 && edge < 1.8
          ? S.Clay
          : S.Grass
        : bed < 8 || zone.bar > 0.5
          ? S.Gravel
          : canyon > 0.5
            ? ledge(u, s, true) > 0.25 || back(u, s) > 0.06
              ? S.Rock
              : S.Gravel
            : lane
              ? lane.steps > 0.5
                ? stair(u, s, true) > 0.2
                  ? S.Rock
                  : S.Gravel
                : lane.shale > 0.5
                  ? S.Gravel
                  : S.Clay
              : camp > 0.4 || scrub > 0.4 || wash > 0.4
                ? S.Clay
                : S.Dirt;
    return {
      y,
      type,
      soft: wet
        ? deep > 0.5
          ? 0.7
          : 0.12
        : min(1, 0.1 * scrub + 0.08 * wash + (lane ? 0.24 * lane.shale : 0)),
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
