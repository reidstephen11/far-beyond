import { SurfaceId as S } from '../src/data/surfaces.ts';
import { noise, ridged, ramp, mix, band, smax } from '../flinders/noise.js';
import { curve, network } from '../flinders/curve.js';
import { bars, channels, creek, finds, islands, places, pools, reach, river, roads, widths } from './plan.js';

const { abs, sin, cos, min, max, sqrt, hypot, floor } = Math;
const find = (id) => finds.find((f) => f.id === id);
/** Read a list of [position, value] at any position, easing between them. */
const along = (list, s) => {
  if (s <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i++)
    if (s < list[i][0]) return mix(list[i - 1][1], list[i][1], ramp(list[i - 1][0], list[i][0], s));
  return list.at(-1)[1];
};

const main = curve(river, 3);
const palm = curve(creek);
const FAR = 78;
export const nearRiver = network([main], FAR);
export const nearCreek = network([palm], 34);
export const nearRoad = network(
  roads.map((r) => curve(r)),
  7,
);
const nearBar = bars.map((b) => network([curve(b.at)], b.half * 3.2 + 5));
const sideLines = channels.map((c) => curve(c.at));
export const nearSide = channels.map((c, i) => network([sideLines[i]], c.half + 20));
export { main as riverLine, palm as creekLine, sideLines };

/** The river steps down over Cobble Bar, then over The Ledges. */
export const riverLevel = (s) => 0.95 - 0.6 * ramp(-30, 4, s) - 0.85 * ramp(107, 127, s) - 0.0006 * s;
// Side water meets the river at its own level.
const sideFoot = sideLines.map((line) => riverLevel(line.at(-1).s));
export const sideLevel = (i, l) =>
  sideFoot[i] + channels[i].falls.reduce((sum, [at, fall]) => sum + fall * (1 - ramp(at - 5, at + 5, l)), 0);
const creekLength = palm.at(-1).l;
// Palm Creek falls over four small bars between still pools.
const steps = [
  [30, 0.75],
  [56, 0.7],
  [88, 0.8],
  [118, 0.7],
];
const mouth = riverLevel(84);
export const creekLevel = (l) =>
  mouth + steps.reduce((sum, [at, fall]) => sum + fall * (1 - ramp(at - 3, at + 3, l)), 0);
/** The plunge pool at the head of the gorge. */
export const plunge = { x: 170, s: 190, r: 13, level: creekLevel(0) };

const lagoon = { x: -104, s: -122, a: 37, b: 23, turn: 0.35, level: 2.1 };
const lagoonAt = (x, s) => {
  const c = cos(lagoon.turn),
    n = sin(lagoon.turn),
    u = (x - lagoon.x) * c + (s - lagoon.s) * n,
    v = (s - lagoon.s) * c - (x - lagoon.x) * n;
  return (
    sqrt((u / lagoon.a) ** 2 + (v / lagoon.b) ** 2) +
    0.16 * noise(x / 13, s / 13) +
    0.05 * noise(x / 4, s / 4)
  );
};
// Firm ground under the lilies, and the islet it leads to.
const lilyPath = network(
  [
    curve([
      [-136, -100],
      [-128, -110],
      [-131, -120],
      [-122, -127],
      [-113, -122],
    ]),
    curve([
      [-113, -122],
      [-102, -130],
      [-92, -127],
      [-80, -138],
      [-70, -140],
    ]),
  ],
  9,
);
const islet = find('lily-lagoon').flag;
export { lagoon, lagoonAt, lilyPath };

// The Terraces. A gentle fall is cut into steps along its own contours, each step holding a pool.
const RISE = 0.44;
const terraceLine = curve([
  [-156, 136],
  [-138, 138],
  [-112, 128],
  [-90, 134],
  [-68, 128],
  [-46, 136],
  [-26, 134],
]);
export const nearTerrace = network([terraceLine], 26);
const terraceFoot = 1.05;
const terraces = {};
/** Which pool a point is in, how far up it lies between its rim and the next (0..1), and how sure we are. */
function terrace(x, s) {
  const near = nearTerrace(x, s);
  if (!near) return null;
  const half = 9.5 + 2.6 * noise(near.l / 15, 7);
  const inside =
    (1 - ramp(half - 1, half + 4.5, near.d)) * ramp(9, 15, near.l) * (1 - ramp(104, 112, near.l));
  if (inside <= 0) return null;
  const climb =
    (108 - near.l) / 11.5 -
    0.012 * near.d ** 1.5 +
    0.55 * noise(x / 7.5, s / 7.5) +
    0.16 * noise(x / 2.6, s / 2.6);
  const k = max(0, floor(climb));
  terraces.k = k;
  terraces.f = climb - k;
  terraces.inside = inside;
  terraces.level = terraceFoot + RISE * k;
  terraces.near = near;
  return terraces;
}

const ledges = { from: 104, to: 131, x: 13 };
const dome = { x: -66, s: -36, a: 31, b: 21, turn: 0.5, high: 10.5 };

const shoreNoise = (x, s) => 3.6 * noise(x / 19, s / 19) + 1.1 * noise(x / 5.5, s / 5.5);
/** Metres outside the river's edge: negative in the water. */
function shore(x, s, near) {
  return near.d - along(widths, s) + shoreNoise(x, s);
}

const gorge = network(
  [
    curve([
      [96, 112],
      [168, 188],
    ]),
  ],
  70,
);
/** Distance from the middle, less a pocket for Palm Gorge. The ranges begin at the same figure all round. */
export function out(x, s) {
  const r = hypot(x, s);
  if (r < 120) return r;
  const near = gorge(x, s);
  return near ? r - 66 * (1 - ramp(20, 64, near.d)) : r;
}
/** Metres to the nearest water. */
export function waterEdge(x, s) {
  const near = nearRiver(x, s);
  let d = near ? shore(x, s, near) : 60;
  channels.forEach((c, i) => {
    const hit = nearSide[i](x, s);
    if (hit) d = min(d, hit.d - c.half);
  });
  const small = nearCreek(x, s);
  if (small) d = min(d, small.d - 5);
  return max(0, d);
}

const made = {};
/** The ground without its tracks and level places, and what it is made of (0..1 each). */
function wild(x, s) {
  let rock = 0,
    sand = 0,
    pebble = 0,
    clay = 0,
    soft = 0,
    core = 0;
  const near = nearRiver(x, s);
  const edge = near ? min(44, shore(x, s, near)) : 44;
  const level = riverLevel(s);
  const r = out(x, s),
    R = hypot(x, s) || 1;

  // The plain: grass flats stepping up from the river, with old flood channels.
  const away = max(0, edge);
  const open = 1.1 * noise(x / 61, s / 61) + 0.55 * noise(x / 24 + 4, s / 24);
  let y =
    level +
    1.15 +
    1.5 * ramp(4, 30, away) +
    0.021 * away +
    0.012 * max(0, abs(x) - 60) +
    open * ramp(6, 34, away) +
    0.11 * noise(x / 8, s / 8) +
    0.03 * noise(x / 2.2, s / 2.2);
  const flood = ridged(x / 74 + 2, s / 74, 1);
  y -= 0.9 * ramp(0.78, 0.98, flood) * ramp(14, 30, away) * (1 - ramp(150, 180, r));

  // Red Dome: bare sandstone, a ramp to the west and a face to the river.
  {
    const c = cos(dome.turn),
      n = sin(dome.turn),
      u = (x - dome.x) * c + (s - dome.s) * n,
      v = (s - dome.s) * c - (x - dome.x) * n;
    const long = u < 0 ? dome.a : dome.a * 0.5;
    const q =
      sqrt((u / long) ** 2 + (v / dome.b) ** 2) + 0.07 * noise(x / 7, s / 7) + 0.02 * noise(x / 2, s / 2);
    if (q < 1.25) {
      const body = 1 - ramp(0.16, 1.04, q);
      let h = dome.high * body;
      // Weathered beds leave low steps round the dome.
      h += 0.16 * sin(h * 3.7 + 0.8 * noise(x / 6, s / 6)) * band(body, 0.08, 0.93, 0.05);
      h += 0.05 * noise(x / 1.3, s / 1.3) * body;
      y += h;
      rock = max(rock, 1 - ramp(0.98, 1.1, q));
      core = max(core, 1 - ramp(1.0, 1.12, q));
    }
  }

  // The gorge country in the north-east stands up in blocks, split by Palm Creek.
  const stream = nearCreek(x, s);
  {
    const block =
      ramp(150, 196, x * 0.62 + s * 0.79 + 9 * noise(x / 26, s / 26) + 3 * noise(x / 8, s / 8)) *
      ramp(66, 92, x);
    if (block > 0) {
      const ragged = 2.6 * noise(x / 14, s / 14) + 1.1 * noise(x / 5, s / 5);
      let h = 15.5 * ramp(0.04, 0.42, block) + 9 * ramp(0.46, 0.8, block) + ragged * ramp(0.1, 0.5, block);
      h += 0.35 * sin(h * 2.1 + noise(x / 9, s / 9)) * ramp(1, 4, h);
      y += h;
      rock = max(rock, ramp(0.03, 0.12, block) * (0.72 + 0.4 * noise(x / 6, s / 6)));
    }
  }
  if (stream) {
    const l = stream.l,
      water = creekLevel(l);
    const gorge = 1 - ramp(74, 98, l);
    const wide = mix(4.3 + 0.9 * noise(l / 12, 3), 6.6 + 1.7 * noise(l / 14, 8), gorge);
    const head = hypot(x - plunge.x, s - plunge.s) - plunge.r + 1.6 * noise(x / 5, s / 5);
    const lip = min(stream.d - wide, head) + 0.5 * noise(x / 3, s / 3);
    const bar = steps.reduce((k, [at]) => max(k, 1 - abs(l - at) / 6), 0);
    // Knee deep in the pools, ankle deep on the bars, deeper on the outside of each bend.
    const bend = noise(l / 13, 21) * stream.side;
    let deep = mix(0.5 + 0.055 * bend, 0.16, ramp(0.05, 0.75, bar)) + 0.07 * noise(x / 2.1, s / 2.1);
    deep *= 1 - 0.85 * ramp(-2.6, 0.2, stream.d - wide * 0.72);
    const pooled = 1 - ramp(-3, 1, head);
    deep = mix(deep, 1.35 * (1 - ramp(-9, -1, head)) + 0.12, pooled * ramp(5, 13, hypot(x - 160, s - 178)));
    const bed = water - deep;
    // Vertical walls with narrow shelves in the gorge, earth banks below it.
    const e = max(0, lip) + 0.35 * noise(x / 2.2, s / 2.2);
    const wall =
      bed +
      0.4 +
      5.4 * ramp(0.5, 1.4, e) +
      4.6 * ramp(2.4, 3.2, e) +
      6 * ramp(4.6, 5.6, e) +
      14 * ramp(7, 10, e) +
      0.3 * e;
    const cut = min(y, wall),
      bank = mix(bed, y, ramp(-0.4, 5.5 + 2.5 * noise(l / 9, 5), lip));
    const k = 1 - ramp(20, 31, stream.d);
    y = mix(y, mix(bank, cut, gorge), k);
    const inBed = 1 - ramp(-0.6, 1.2, lip);
    rock = max(rock * (1 - 0.94 * inBed), gorge * ramp(0.6, 1.4, e) * ramp(10, 7, lip));
    const gravel = ramp(-0.15, 0.4, noise(x / 9, s / 9) + 0.8 * bar);
    pebble = max(pebble, inBed * gravel);
    sand = max(sand, inBed * (1 - gravel));
    soft = max(soft, 0.2 * inBed * (1 - gravel));
    if (l < 120) core = max(core, 1 - ramp(wide + 1, wide + 4, stream.d));
  }

  // The creek has worn a notch in the rim where it comes over into the plunge pool.
  {
    const beyond = (x - plunge.x + (s - plunge.s)) * Math.SQRT1_2,
      aside = abs(x - plunge.x - (s - plunge.s)) * Math.SQRT1_2;
    if (beyond > 14 && beyond < 38 && aside < 3)
      y -= 2.2 * ramp(14, 20, beyond) * ramp(38, 33, beyond) * ramp(3, 1.1, aside);
  }

  // The side channel and the boab pools.
  channels.forEach((c, i) => {
    const hit = nearSide[i](x, s);
    if (!hit) return;
    const { l, d, side } = hit;
    const half = c.half * (1 + 0.34 * noise(l / 17, 4 + i) + 0.12 * noise(x / 4, s / 4));
    const ford = c.fords.reduce(
      (k, at) => max(k, 1 - ramp(3.5, 9, abs(l - at) + 1.5 * noise(x / 6, s / 6))),
      0,
    );
    const lip = d - half * (1 + 0.3 * ford);
    if (lip > 14) return;
    const across = 1 - ramp(-half * 0.75, 0, lip);
    const lean = 1 + (0.4 * noise(l / 15, 11 + i) * side) / half;
    const deep =
      mix(c.deep * lean, c.ford, ford) * (0.1 + 0.9 * across) + 0.09 * noise(x / 4, s / 4) * across;
    const bed = sideLevel(i, l) - deep;
    const slope = mix(4.6 + 2.2 * noise(l / 12 + (side > 0 ? 0 : 20), 6), 9.5, ford);
    y = mix(bed, y, ramp(-0.4, slope, lip));
    const inBed = 1 - ramp(-0.4, 1.6, lip),
      gravel = max(ford, ramp(0.1, 0.5, noise(x / 12, s / 12 + 8)));
    pebble = max(pebble * (1 - inBed), inBed * gravel);
    sand = max(sand * (1 - inBed), inBed * (1 - gravel));
    soft = max(soft * (1 - inBed), 0.2 * inBed * (1 - gravel));
    clay = max(clay, 0.5 * band(lip, 1.2, slope * 0.7, 1) * (1 - ford));
    core = max(core, 1 - ramp(0, 2, lip));
  });

  // Lily Lagoon.
  if (abs(x - lagoon.x) < 60 && abs(s - lagoon.s) < 52) {
    const q = lagoonAt(x, s);
    if (q < 1.55) {
      const rim = lagoon.level + 0.5 + 0.12 * noise(x / 6, s / 6);
      y = mix(rim, y, ramp(1.12, 1.55, q));
      let deep = 1.75 * (1 - ramp(0.3, 1.04, q)) + 0.1;
      const path = lilyPath(x, s);
      if (path) deep = mix(deep, min(deep, 0.42 + 0.07 * noise(x / 3, s / 3)), 1 - ramp(1.9, 4.4, path.d));
      deep = mix(-0.55, deep, ramp(3.6, 8.5, hypot(x - islet[0], s - islet[1]) + 0.8 * noise(x / 3, s / 3)));
      y = mix(lagoon.level - deep, y, ramp(0.98, 1.14, q));
      const wet = 1 - ramp(1.0, 1.22, q);
      clay = max(clay, 0.75 * wet);
      sand = max(
        sand,
        0.5 * wet * ramp(0, 0.5, noise(x / 7, s / 7)),
        1 - ramp(4, 6, hypot(x - islet[0], s - islet[1])),
      );
      soft = max(soft, 0.22 * wet);
      core = max(core, 1 - ramp(1.04, 1.2, q));
    }
  }

  // The Terraces.
  const step = terrace(x, s);
  if (step) {
    const { k, f, inside, level: hold } = step;
    // A raised rim at the front, a bowl behind it, then the foot of the next rim.
    const spill = 0.5 + 0.5 * noise(x / 3.3 + 9 * k, s / 3.3);
    const rim = 0.09 - 0.12 * ramp(0.45, 0.85, spill);
    const bowl = 0.36 * ramp(0.06, 0.3, f) * (1 - ramp(0.74, 0.9, f));
    const riser = (RISE + rim) * ramp(0.88, 1, f);
    const floorY = hold + rim * (1 - ramp(0.03, 0.12, f)) - bowl + riser;
    y = mix(y, floorY, inside);
    pebble = max(pebble * (1 - inside), 0);
    rock = max(rock, 0.62 * inside);
    sand = max(sand, 0.45 * inside * ramp(0.2, 0.34, bowl));
    core = max(core, inside);
    made.lime = inside;
  } else made.lime = 0;

  // The river cuts through all of it.
  let bedded = 0;
  if (near && edge < 26) {
    const W = along(widths, s),
      a = min(1, near.d / W);
    // The outside of each bend is cut steep. The inside is a beach.
    const cutBank = 0.5 + 0.5 * noise(near.l / 34 + (near.side > 0 ? 0 : 31), 2.5);
    const beach = mix(17, 3.4, ramp(0.35, 0.75, cutBank));
    let deep = along(pools, s) * (1 - ramp(-13, -0.5, edge)) ** 0.8 * (0.86 + 0.14 * (1 - a * a));
    deep += 0.52 * noise(x / 15, s / 15) + 0.12 * noise(x / 4.4, s / 4.4);
    deep = max(deep, 0.1 + 0.16 * ramp(0, -6, edge));
    let cobble = ramp(0.2, 0.55, noise(x / 21 + 3, s / 21)) * 0.8;
    // Bars. Ripples run across the sandy ones.
    bars.forEach((b, i) => {
      const hit = nearBar[i](x, s);
      if (!hit) return;
      const wide = b.half * (1 + 0.5 * noise(x / 13 + 5 * i, s / 13)),
        wobble = 1.1 * noise(x / 4.2, s / 4.2 + i);
      const on = 1 - ramp(wide * 0.6, wide * 1.9 + 1.4, hit.d + wobble);
      if (on <= 0) return;
      const top =
        b.deep +
        0.07 * noise(x / 3, s / 3 + 7) +
        (b.of === 'sand' ? 0.02 * sin(4.6 * hit.l + 2 * noise(x / 2, s / 2)) : 0);
      deep = mix(deep, min(deep, top), on);
      cobble = mix(cobble, b.of === 'cobble' ? 1 : 0, on);
    });
    let dry = 0;
    for (const o of islands) {
      const c = cos(o.turn),
        n = sin(o.turn),
        v = (x - o.x) * c - (s - o.s) * n,
        u = (s - o.s) * c + (x - o.x) * n;
      const q =
        sqrt((u / o.a) ** 2 + (v / o.b) ** 2) + 0.14 * noise(x / 6, s / 6) + 0.04 * noise(x / 2, s / 2);
      if (q > 1.8) continue;
      const top = o.high * (1 - ramp(0.35, 1.12, q)) - 0.5 * ramp(1.04, 1.75, q);
      if (-top < deep) {
        const k = 1 - ramp(1.35, 1.8, q);
        deep = mix(deep, min(deep, -top), k);
        dry = max(dry, 1 - ramp(0.7, 1.05, q));
      }
      cobble *= ramp(0.9, 1.5, q);
    }
    let bed = level - deep;
    // The Ledges: beds of rock right across the river, tilted a little and split by deep slots.
    const shelf =
      band(s + 4.5 * noise(x / 11, 9) + 1.4 * noise(x / 3, 2), ledges.from, ledges.to, 3) *
      (1 - ramp(27, 40, abs(x - ledges.x)));
    if (shelf > 0) {
      const lie = s + 0.22 * (x - ledges.x) + 2.1 * noise(x / 9, s / 13) + 0.5 * noise(x / 2.6, 4);
      const stair =
        0.95 -
        0.6 +
        0.06 -
        0.36 * ramp(110, 110.5, lie) -
        0.34 * ramp(117.5, 118, lie) -
        0.32 * ramp(124.5, 125, lie);
      const table = stair - 0.22 + 0.13 * noise(x / 5, s / 5) + 0.05 * noise(x / 1.4, s / 1.4);
      const slot = (centre, bend, wide) => {
        const d = abs(x - centre - bend * noise(s / 8, centre));
        return 1 - ramp(wide * 0.6, wide + 0.5, d);
      };
      const cut = max(
        slot(33, 3.4, 1.0) * band(lie, 108, 122, 2),
        slot(-3, 3, 1.3) * band(lie, 112, 132, 2),
        slot(20, 2.5, 0.8) * band(lie, 119, 134, 2),
      );
      // One big block stands clear of the water.
      const block = 1 - ramp(4.6, 6.4, hypot((x - 12) / 1.25, s - 118) + 0.9 * noise(x / 3, s / 3));
      const face = mix(table - 1.5 * cut, riverLevel(118) + 0.62 + 0.05 * noise(x / 2, s / 2), block);
      bed = mix(bed, face, shelf);
      rock = max(rock * (1 - shelf), shelf);
      cobble *= 1 - shelf;
      core = max(core, shelf);
    }
    const ease = ramp(-0.6, beach, edge);
    y = mix(bed, y, ease);
    bedded = 1 - ramp(0.5, min(beach, 9) * 0.8, edge);
    const solid = max(shelf, 0);
    pebble = mix(pebble, cobble, bedded * (1 - solid));
    sand = max(sand * (1 - bedded), bedded * (1 - cobble) * (1 - solid) * (1 - 0.55 * dry));
    clay = max(clay * (1 - bedded), 0.6 * band(edge, 1, beach * 0.7, 1) * ramp(9, 4, beach));
    soft = max(soft * (1 - bedded), 0.2 * bedded * (1 - cobble) * (1 - solid) * (1 - 0.6 * dry));
    if (edge < 0) core = max(core, 1);
  }

  // Ranges: the great red wall to the west, plateaus behind the gorge and low hills elsewhere.
  if (r > reach - 34) {
    const west = -x / R,
      north = s / R;
    const wall = ramp(0.28, 0.72, west + 0.16 * north),
      gorgeland = ramp(0.62, 0.86, 0.66 * (x / R) + 0.75 * north);
    const foot = mix(206, 186, wall) + 13 * noise(x / 70, s / 70) + 5 * noise(x / 21, s / 21);
    const t = r - foot;
    const valley = near ? ramp(24, 74, edge) : 1;
    if (t > 0 && valley > 0) {
      const gully = ridged(x / 88 + 3, s / 88, 3),
        butt = 30 * (gully - 0.45) + 9 * noise(x / 24, s / 24);
      // Scree up to the foot of the cliffs, then two sheer beds with a shelf between them, and a flat top.
      const high = 74 * wall * (0.9 + 0.16 * noise(x / 160, s / 160));
      const scree = 0.4 * ramp(0, 104, t + 0.5 * butt) + 0.05 * ramp(0, 16, t);
      const lower = 0.27 * ramp(74, 84, t + butt),
        upper = 0.3 * ramp(100, 110, t + 0.85 * butt);
      let h = high * (scree + lower + upper) + 3 * ramp(110, 200, t) * noise(x / 40, s / 40);
      h += (7 + 9 * gorgeland) * (1 - wall) * ramp(0, 150, t + 18 * (gully - 0.5));
      h += 20 * gorgeland * (1 - wall) * (0.6 * ramp(36, 46, t + butt) + 0.4 * ramp(70, 80, t + butt));
      // A second line of mesas far behind.
      h +=
        (60 * wall + 16 * (1 - wall)) * ramp(0.42, 0.56, ridged(x / 260, s / 260 + 4, 2)) * ramp(260, 330, t);
      h +=
        ramp(6, 24, h) * (1.5 * noise(x / 12, s / 12) + 0.8 * noise(x / 5, s / 5) * (1 - ramp(80, 160, t)));
      h *= valley;
      y += h;
      rock = max(rock, ramp(5, 20, h) * 0.7);
      made.high = h;
    } else made.high = 0;
  } else made.high = 0;

  made.y = y;
  made.rock = min(1, rock);
  made.sand = min(1, max(0, sand));
  made.pebble = min(1, max(0, pebble));
  made.clay = min(1, max(0, clay));
  made.soft = min(1, soft);
  made.core = min(1, core);
  made.edge = edge;
  return made;
}

const small = new Set(['palm-gorge', 'drovers-island']);
/** Pads that are cut into a slope, so that they meet the ground they are reached from. */
const cutTo = { 'the-terraces': 4.75 };
const pads = places.map((a) => {
  let sum = 0,
    n = 0;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      sum += wild(a.x + 1.6 * i, a.s + 1.6 * j).y;
      n++;
    }
  return { ...a, y: cutTo[a.id] ?? sum / n, r: small.has(a.id) ? 6 : 9 };
});
// Wheel tracks keep a steady grade.
const profiles = roads.map((points) => {
  const c = curve(points);
  let y = c.map((p) => wild(p.x, p.s).y);
  for (let pass = 0; pass < 6; pass++)
    y = y.map((h, i) => (y[max(0, i - 1)] + 2 * h + y[min(y.length - 1, i + 1)]) / 4);
  return { y, length: c.at(-1).l };
});

/** Height and make-up of the finished ground. The returned object is reused. */
export function shape(x, s) {
  const o = wild(x, s);
  let road = 0,
    rut = 0,
    middle = 0;
  const near = nearRoad(x, s);
  if (near) {
    const { y: p, length } = profiles[near.id],
      level = mix(p[near.i], p[min(p.length - 1, near.i + 1)], near.t);
    const edge = near.d + 0.5 * noise(x / 2.7, s / 2.7);
    // Old tracks come and go, and are lost at both ends.
    const worn =
      (0.62 + 0.5 * noise(near.l / 13, near.id * 7)) *
      ramp(0, 7, near.l) *
      ramp(length, length - 12, near.l) *
      (1 - o.core) *
      ramp(1, 7, o.edge);
    o.y = mix(o.y, level, (1 - ramp(1.9, 5.2, edge)) * (1 - o.core) * ramp(3, 9, o.edge) * 0.8);
    road = (1 - ramp(1.3, 2.3, edge)) * max(0, min(1, worn));
    rut = (1 - ramp(0.1, 0.42, abs(near.d - 0.78 - 0.1 * noise(near.l / 9, near.id)))) * road;
    middle = (1 - ramp(0.12, 0.42, near.d + 0.2 * noise(x, s))) * road;
    o.y -= 0.045 * rut;
    o.soft *= 1 - 0.7 * road;
    o.clay *= 1 - 0.7 * road;
  }
  let pad = 0;
  for (const a of pads) {
    const d = hypot(x - a.x, s - a.s);
    if (d > a.r + 10) continue;
    const k = 1 - ramp(a.r, a.r + 10, d);
    o.y = mix(o.y, a.y + 0.02 * noise(x / 2, s / 2), k);
    pad = max(pad, k);
    o.soft *= 1 - k;
  }
  o.road = road;
  o.rut = rut;
  o.middle = middle;
  o.pad = pad;
  return o;
}

/** Height of the water here, or null where there is none nearby. The bed may still stand above it. */
export function waterAt(x, s) {
  const near = nearRiver(x, s);
  if (near && near.d < along(widths, s) + 7) return riverLevel(s);
  const step = terrace(x, s);
  if (step && step.inside > 0.55) return step.level;
  for (let i = 0; i < channels.length; i++) {
    const hit = nearSide[i](x, s);
    if (hit && hit.d < channels[i].half * 1.9 + 1) return sideLevel(i, hit.l);
  }
  const stream = nearCreek(x, s);
  if (hypot(x - plunge.x, s - plunge.s) < plunge.r + 2.5) return plunge.level;
  if (stream && stream.d < 9.5 && stream.l < creekLength - 1) return creekLevel(stream.l);
  if (abs(x - lagoon.x) < 50 && abs(s - lagoon.s) < 44 && lagoonAt(x, s) < 1.14) return lagoon.level;
  return null;
}
/** Which way the water runs and how fast: north down the river, quicker where it is shallow. */
export function stream(x, s, to) {
  to.x = to.z = 0;
  const near = nearRiver(x, s);
  const line = near && near.d < along(widths, s) + 4 ? main : null;
  const small = line ? null : nearCreek(x, s);
  const hit = line ? near : small && small.d < 8 ? small : null;
  if (!hit) return to;
  const path = line ?? palm,
    a = path[hit.i],
    b = path[hit.i + 1],
    l = hypot(b.x - a.x, b.s - a.s);
  let speed = 0.35;
  if (line) {
    const quick = max(band(s, -26, 6, 16), band(s, 106, 130, 8));
    speed = (0.5 + 0.95 * quick) * (1 - ramp(0.6, 1.05, near.d / along(widths, s)));
  } else speed = 0.35 + 0.5 * steps.reduce((k, [at]) => max(k, 1 - abs(hit.l - at) / 7), 0);
  to.x = (speed * (b.x - a.x)) / l;
  to.z = (-speed * (b.s - a.s)) / l;
  return to;
}

/** The tyre's view of the ground: which material it stands on. */
export function material(x, s) {
  const o = shape(x, s);
  if (o.rock > 0.5) return S.Rock;
  if (o.pebble > 0.5) return S.Gravel;
  if (o.sand > 0.5) return S.Sand;
  if (o.clay > 0.5) return S.Clay;
  return o.road > 0.3 ? S.Dirt : S.Grass;
}
export const softnessAt = (x, s) => shape(x, s).soft;
