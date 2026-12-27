import { SurfaceId as S } from '../src/data/surfaces.ts';
import { noise, fbm, ridged, ramp, mix, band, smax, smin } from './noise.js';
import { curve, network } from './curve.js';
import { areas, camp, creek, places, roads } from './plan.js';
import { out as distance, settle, build, splashAt } from './circuit.js';

const { abs, sin, cos, min, max, sqrt, hypot, exp, PI } = Math;
const by = Object.fromEntries(places.map((a) => [a.id, a]));

/** Distance along (u) and to the right of (v) an area's heading, from its pad. */
export function frame(id) {
  const a = by[id],
    h = (a.heading * PI) / 180,
    c = cos(h),
    n = sin(h);
  return {
    u: (x, s) => (x - a.x) * n + (s - a.s) * c,
    v: (x, s) => (x - a.x) * c - (s - a.s) * n,
    at: (u, v) => [a.x + u * n + v * c, a.s + u * c - v * n],
    heading: h,
  };
}
/** A slope that eases in between two distances, then climbs steadily. */
const rise = (u, from, to, grade) => {
  const t = max(0, u - from);
  return grade * (u >= to ? t - (to - from) / 2 : (t * t) / (2 * (to - from)));
};

const water = curve(creek);
const nearCreek = network([water], 36);
const nearRoad = network(
  roads.map((r) => curve(r)),
  7,
);
const crestLine = curve([
  [10, 107],
  [10.5, 118],
  [13, 132],
  [4, 152],
  [-14, 166],
  [-34, 174],
  [-58, 182],
]);
const nearCrest = network([crestLine], 40);
const wall = curve([
  [40, 190],
  [62, 168],
  [84, 150],
  [105, 137],
  [128, 127],
  [147, 121],
]);
const nearWall = network([wall], 30);

// Everything drains towards the plain in the south-west. The ground steps up behind the gorge.
const upstream = (x, s) => (x - 85) * 0.546 + (s - 106) * 0.838;
const fall = (x, s) => 0.01 * (x + s) + 2.3 * ramp(36, 61, upstream(x, s)) * ramp(38, 74, x);

export const pool = {
  from: 9,
  to: 33,
  level: 0.01 * (89 + 112) - 1.62,
};
const soakFrame = frame('the-soak');
const soakAt = soakFrame.at(28, 0);
export const soak = { frame: soakFrame, level: 0.01 * (soakAt[0] + soakAt[1]) + 0.1 };
// Along, across, half length, half width, depth. Left to right: longest, most even, deepest.
export const bogs = [
  [15, -9, 4.4, 1.9, 0.44],
  [25, -10, 5.2, 2, 0.5],
  [37, -8.5, 5, 1.9, 0.47],
  [14, 0.3, 2.9, 2, 0.56],
  [21, -0.6, 2.7, 2.1, 0.66],
  [28.5, 0.5, 3.2, 2, 0.6],
  [37, -0.2, 3.5, 2.2, 0.72],
  [17, 9.5, 3.9, 2.3, 0.78],
  [28, 9, 4.4, 2.5, 0.94],
  [38.5, 9.6, 3, 2.3, 0.84],
];
const ghanFrame = frame('old-ghan');
export const ghan = { frame: ghanFrame, from: 31.4, to: 51.2, top: 0.01 * (-46 - 74) + 2.35 };
export const steps = [
  [15, 0.36, 0.05],
  [21.5, 0.46, -0.08],
  [27.6, 0.56, 0.1],
  [34, 0.42, -0.12],
  [41, 0.7, 0.06],
  [48, 0.5, -0.04],
];
export const stairFrame = frame('the-staircase');
/** Where step i crosses the hill, v metres right of the middle, and how tall it is there. */
export const stepAt = (i, v) =>
  steps[i][0] + steps[i][2] * v + 1.5 * noise(v / 5.6 + 9 * i, 3.7) + 0.3 * noise(v / 1.2, i * 5.1);
export const stepRise = (i, v) =>
  steps[i][1] * (0.6 + 0.78 * ramp(-12, 12, v)) * (1 + 0.24 * noise(v / 2.1, 11 * i));

// Water left in the creek after the last flood: middle, half length, half width, depth.
export const holes = [
  { x: 63.4, s: 24, a: 8.5, b: 5.4, deep: 0.62, turn: 1.62 },
  { x: -45, s: -73, a: 10, b: 6.2, deep: 0.85, turn: 0.72 },
];
for (const h of holes) h.level = 0.01 * (h.x + h.s) - 2.12;
const holeAt = (x, s, h) => {
  const c = cos(h.turn),
    n = sin(h.turn),
    u = (x - h.x) * c + (s - h.s) * n,
    v = (s - h.s) * c - (x - h.x) * n;
  return (u / h.a) ** 2 + (v / h.b) ** 2 + 0.22 * noise(x / 3.4, s / 3.4);
};

/** Height of standing water here, or null. */
export function waterAt(x, s) {
  for (const h of holes) if (hypot(x - h.x, s - h.s) < h.a + 5 && holeAt(x, s, h) < 1.75) return h.level;
  const q = upstream(x, s);
  if (q > pool.from - 5 && q < pool.to + 2.2) {
    const w = nearCreek(x, s);
    if (w && w.d < 8) return pool.level;
  }
  const u = soak.frame.u(x, s),
    v = soak.frame.v(x, s);
  const splash = splashAt(x, s);
  if (splash !== null) return splash;
  if (u > 5 && u < 50 && abs(v) < 17) for (const b of bogs) if (bowl(u, v, b) < 1.7) return soak.level - 0.17;
  return null;
}
/** A trickle through the gorge. The other water stands still. */
export function stream(x, s, out) {
  const q = upstream(x, s),
    k = q > 0 && q < 60 && (nearCreek(x, s)?.d ?? 99) < 9 ? 0.35 : 0;
  out.x = -0.546 * k;
  out.z = 0.838 * k;
  return out;
}

const slabFrame = frame('the-slab');
const washFrame = frame('the-washouts');
const duneFrame = frame('red-dunes');
const digFrame = frame('the-diggings');
const benches = [
  [16, 2.1, -10, 8],
  [31, 2.5, 9, -9],
  [46, 2.9, -8, 7],
];
export const heaps = [
  [9, 22, 3.6, 0],
  [25, -24, 4.4, 1],
  [38, 25, 4, 2],
  [62, -15, 3.4, 3],
  [67, 13, 3.8, 4],
  [2, -23, 2.8, 5],
];
// Alternating holes twist the axles: along, across, half length, half width, depth.
const twists = Array.from({ length: 8 }, (_, k) => [
  16 + 4.7 * k,
  k % 2 ? 1.5 : -1.5,
  1.75,
  1.35,
  0.6 + 0.06 * k,
]);
const drops = [
  [18, 9.6, 3.1, 2.7, 0.95],
  [27, 7.8, 2.8, 2.5, 1.12],
  [36, 10.4, 3.3, 2.7, 1.2],
  [46, 8.4, 3, 2.8, 1.36],
];
const bowl = (u, v, [cu, cv, ru, rv]) => ((u - cu) / ru) ** 2 + ((v - cv) / rv) ** 2;

// One dune: a long windward face and a slip face at the angle of repose.
const dune = (t, h) => {
  const face = t < 0 ? 1 + t / (h / 0.3) : 1 - t / (h / 0.6);
  return h * max(0, smin(face, 0.93, 0.16));
};

const out = {};
/**
 * The ground without its tracks and pads. Writes height and what the surface is made of:
 * rock, sand, pebble, clay (0..1), mud, and how soft it is.
 */
function wild(x, s) {
  const grade = fall(x, s);
  let rock = 0,
    sand = 0,
    pebble = 0,
    clay = 0,
    soft = 0,
    core = 0,
    mud = 0;
  const wash = nearCreek(x, s);
  const open = 1.5 * noise(x / 83, s / 83) + 0.75 * noise(x / 31 + 4, s / 31) + 0.6;
  const away = wash ? ramp(9, 34, wash.d) : 1;
  let y = grade + 0.35 + open * away + 0.13 * noise(x / 9, s / 9) + 0.03 * noise(x / 2.3, s / 2.3);

  // Uneven edges, so no hill starts along a ruled line.
  const ragged = 4.2 * noise(x / 12, s / 12 + 30) + 1.6 * noise(x / 4.1 + 9, s / 4.1);

  // Areas with their own hills.
  {
    const u = stairFrame.u(x, s),
      v = stairFrame.v(x, s);
    if (u > 10 && u < 110 && abs(v) < 30) {
      const flank = band(v + ragged * ramp(12, 18, abs(v)), -15, 15, 10) * (1 - ramp(76, 106, u));
      let up = 0.085 * max(0, min(u, 58) - 14);
      for (let i = 0; i < steps.length; i++) {
        const at = stepAt(i, v);
        if (u > at - 0.3) up += stepRise(i, v) * ramp(at - 0.2, at + 0.2, u);
      }
      const inside = band(v + 0.7 * ragged, -16, 16, 3) * band(u + 0.5 * ragged, 13.4, 58, 3);
      y += up * flank + inside * 0.05 * noise(x / 1.1, s / 1.1);
      rock = max(
        rock,
        inside * (0.72 + 0.4 * noise(x / 4, s / 4)),
        0.7 * flank * ramp(12, 18, abs(v)) * ramp(13, 18, u) * ramp(-0.5, 0.2, noise(x / 5, s / 5)),
      );
      core = max(core, band(v, -14, 14, 3) * band(u, 12, 57, 3));
    }
  }
  const crest = nearCrest(x, s);
  if (crest) {
    const l = crest.l;
    let top = rise(l, 2, 8, 0.56) - rise(l, 27, 33, 0.66) + rise(l, 45, 51, 0.46) - rise(l, 64, 72, 0.42);
    // Low rock steps across the climb.
    for (const [at, h] of [
      [12, 0.24],
      [18, 0.3],
      [23.5, 0.34],
      [54, 0.3],
    ])
      top += h * (ramp(at - 0.2, at + 0.2, l + 0.12 * crest.side) - ramp(at, at + 5, l));
    const half = 1.75 + 0.35 * noise(l / 8, 5.5) + 1.8 * band(l, 72, 90, 5) + 1.4 * (1 - ramp(0, 9, l));
    const over = crest.d - half,
      drop = 0.5 * (over + sqrt(over * over + 0.35));
    const rugged = 0.5 * noise(x / 6, s / 6) + 0.3 * noise(x / 2.4, s / 2.4);
    const peak =
      grade + 0.6 + top - 0.72 * drop + rugged * ramp(0.5, 5, drop) + 0.05 * noise(x / 0.9, s / 0.9);
    const lifted = ramp(0.4, 2, peak - y);
    y = smax(y, peak, 1.6);
    rock = max(rock, lifted * (0.78 + 0.4 * noise(x / 5, s / 5)));
    core = max(core, lifted * (1 - ramp(4, 7, crest.d)) * band(l, 5, 74, 3));
  }
  const spur = nearWall(x, s);
  if (spur) {
    const h =
      16.5 *
        (1 - ramp(98, 122, spur.l)) *
        (1 + 0.16 * noise(x / 11, s / 11)) *
        exp(-((spur.d / 17) ** 2) * 1.25) -
      1.2;
    const rugged = 0.9 * noise(x / 5, s / 5) + 0.35 * noise(x / 1.9, s / 1.9);
    const lifted = ramp(0.5, 3, h);
    // Beds of harder rock stand out as shelves along the spur.
    const bed = h + 0.12 * x + 1.4 * noise(x / 17, s / 17);
    y += max(0, h + lifted * (rugged + 0.42 * sin(bed * 1.7) * ramp(-0.4, 0.3, noise(x / 13, s / 13 + 4))));
    rock = max(rock, lifted);
  }
  {
    const u = slabFrame.u(x, s),
      v = slabFrame.v(x, s);
    if (u > 9 && u < 86 && abs(v) < 34) {
      const lean = ramp(-14, 14, v);
      const pitch = mix(0.42, 0.7, lean);
      let up = rise(u, 13, 18, pitch) - rise(u, 39, 45, pitch);
      const sheet = u + 0.16 * v + 0.9 * noise(v / 4.3, 8.8) + 0.2 * noise(v / 0.9, 2);
      up += 0.42 * (ramp(26, 26.28, sheet) - ramp(26.6, 33, sheet));
      up += 0.3 * (ramp(35.4, 35.65, sheet - 0.3 * v) - ramp(36, 41, sheet - 0.3 * v));
      const crack = abs(v + 3.4 + 0.32 * (u - 28) + 0.5 * noise(u / 3, 6));
      up -= 0.36 * (1 - ramp(0.1, 0.42, crack)) * band(u, 17, 38, 2);
      up += 0.42 * noise(x / 9, s / 9) * ramp(14, 22, u) + 0.12 * noise(x / 3.1, s / 3.1);
      const flank = band(v + ragged * ramp(13, 19, abs(v)), -17, 17, 12) * (1 - ramp(55, 82, u));
      const broken = ramp(15, 20, abs(v)) * ramp(14, 20, u);
      y += (up + broken * (0.8 * noise(x / 3, s / 3) + 0.5 * noise(x / 1.4, s / 1.4))) * flank;
      const face = band(v + ragged, -21, 21, 5) * band(u + 0.4 * ragged, 13.2, 56 + ragged, 6);
      rock = max(rock, face);
      core = max(core, band(v, -16, 16, 3) * band(u, 12, 50, 3));
    }
  }
  {
    const u = duneFrame.u(x, s),
      v = duneFrame.v(x, s);
    if (u > 4 && u < 100 && abs(v) < 52) {
      const near = 27 + 3 * noise(v / 15, 1.3) + 0.004 * v * v,
        far = 61 + 4 * noise(v / 19, 7.7) + 0.005 * (v - 4) ** 2;
      const a = dune(u - near, 5.4 * exp(-(((v + 3) / 27) ** 4))),
        b = dune(u - far, 9.4 * exp(-(((v - 2) / 33) ** 4)));
      const c = 1.7 * ramp(0.1, 0.9, noise(x / 16 + 2, s / 16)) * band(u, 12, 84, 9) * band(v, -42, 42, 9);
      const cover = band(u + ragged, 11, 82, 9) * band(v + 1.6 * ragged, -36, 36, 12);
      y += max(smax(a, b, 1.2) - 0.05, c * cover);
      const bare = ramp(0.32, 0.6, cover + 0.22 * noise(x / 6, s / 6));
      sand = max(sand, bare);
      soft = max(soft, 0.42 * bare);
      core = max(core, 0.9 * band(u, 13, 74, 3) * band(v, -16, 16, 5));
    }
  }
  {
    const u = digFrame.u(x, s),
      v = digFrame.v(x, s);
    if (u > -14 && u < 100 && abs(v) < 40) {
      const flank = band(v + ragged * ramp(15, 21, abs(v)), -21, 21, 9) * (1 - ramp(78, 98, u));
      let up = 0;
      for (const [at, h, easy, hard] of benches) {
        const edge = at + 1.1 * noise(v / 6, at) + 0.25 * noise(v / 1.5, at);
        const gentle = 1 - ramp(2.1, 3.6, abs(v - easy)),
          steep = 1 - ramp(2, 3.2, abs(v - hard));
        const run = 1 + 7.6 * gentle + 3 * steep;
        up += h * min(1, max(0, (u - edge + run) / run));
      }
      y += up * flank;
      let spoil = 0;
      for (const [hu, hv, h, seed] of heaps) {
        const r = hypot(u - hu, v - hv) + 0.7 * noise(x / 4 + seed, s / 4);
        const cone = h - 0.68 * sqrt(r * r + 1.6) + 0.86;
        if (cone > 0) spoil = max(spoil, cone * ramp(0, 0.7, cone));
      }
      y += spoil;
      const dug = band(v + ragged, -20, 20, 7) * band(u + ragged, 6, 72, 7);
      pebble = max(pebble, 0.85 * dug, ramp(0.1, 0.6, spoil));
      rock = max(rock, 0.55 * dug * ramp(0.1, 0.5, noise(x / 3.4, s / 3.4)));
      core = max(core, band(v, -18, 18, 3) * band(u, 9, 52, 3));
    }
  }
  {
    const u = washFrame.u(x, s),
      v = washFrame.v(x, s);
    if (u > 8 && u < 92 && abs(v) < 30) {
      const flank = band(v + ragged * ramp(12, 17, abs(v)), -16, 16, 10);
      const field = band(u + 0.6 * ragged, 14, 56, 5) * flank;
      let cut = 0;
      for (const t of twists)
        cut = max(cut, t[4] * (1 - ramp(0.25, 1.15, bowl(u, v, t) + 0.34 * noise(x / 1.3, s / 1.3 + t[0]))));
      for (const t of drops) {
        const b = bowl(u, v, t);
        cut = max(cut, t[4] * (1 - ramp(0.45, 1.1, b + 0.36 * noise(x / 1.6, s / 1.6))));
      }
      // A gully that widens as it runs back down to the start.
      const down = ramp(56, 15, u),
        side = abs(v + 8.4 + 1.1 * sin(u / 6.3));
      const wide = 0.32 + 1.15 * down;
      cut = max(cut, (0.35 + 0.95 * down) * (1 - ramp(0.25 * wide, wide + 0.35, side)) * band(u, 15, 55, 3));
      const rills = ridged(x / 7, s / 7, 2);
      y += 0.075 * max(0, min(u, 58) - 13) * flank * (1 - ramp(64, 90, u)) - cut;
      y -= 0.5 * ramp(0.72, 0.98, rills) * field * ramp(12, 16, abs(v));
      clay = max(clay, ramp(0.15, 0.6, field + 0.3 * noise(x / 5, s / 5) * flank));
      soft = max(soft, 0.14 * ramp(0.3, 0.8, cut));
      core = max(core, band(v, -13, 13, 3) * band(u, 12, 54, 3));
    }
  }

  // Gum Creek cuts through all of it.
  if (wash) {
    const q = upstream(x, s);
    const gorge = band(q, 6, 62, 8);
    const l = wash.l;
    const half = mix(6.6 + 1.5 * noise(l / 27, 2.2), 3 - 0.85 * ramp(26, 56, q), gorge);
    // The outside of each bend is cut steep.
    const bend = noise(l / 38 + 8, wash.side > 0 ? 3 : 40);
    const slope = mix(3.4 + 2.4 * bend, 0.7, gorge);
    let bed =
      grade -
      1.95 +
      0.24 * noise(x / 6.5, s / 6.5) +
      0.07 * noise(x / 1.7, s / 1.7) +
      0.24 * ramp(2, half, wash.d);
    if (q > 2 && q < 70) {
      const inPool = band(q, pool.from, pool.to, 3.2);
      const deep = 0.42 + 0.36 * ramp(1.8, -1.6, wash.side) + 0.1 * noise(q / 3, 4);
      bed = mix(bed, pool.level - deep, inPool);
      bed +=
        0.34 * (ramp(34.4, 34.7, q + 0.2 * wash.side) - ramp(35, 40, q)) +
        0.1 * gorge * noise(x / 0.9, s / 0.9);
    }
    for (const h of holes) {
      if (hypot(x - h.x, s - h.s) > h.a + 6) continue;
      const k = holeAt(x, s, h);
      // Scoured below the bed, with a low sill all round to hold the water.
      bed = mix(bed, h.level - h.deep * (1 - k) - 0.02, 1 - ramp(1.05, 1.9, k));
      bed = mix(bed, max(bed, h.level + 0.1), band(k, 1.3, 1.75, 0.35));
    }
    const lip = wash.d - half;
    if (gorge > 0.02 && lip > 0) {
      // Vertical faces with narrow shelves between them.
      const e = lip + 0.32 * noise(x / 2.2, s / 2.2) + 0.12 * noise(x / 0.7, s / 0.7);
      const face =
        4.2 * ramp(0, 0.7, e) + 3.4 * ramp(1.5, 2.1, e) + 4.2 * ramp(3.4, 4.1, e) + 9 * ramp(5.6, 8.2, e);
      const cliff = bed + face + 0.4 * e;
      const cut = min(y, cliff);
      y = mix(mix(bed, y, ramp(0, slope, lip)), cut, gorge);
      rock = max(rock, gorge * ramp(8, 1, lip));
    } else y = mix(bed, y, ramp(0, max(0.8, slope), lip));
    const inBed = 1 - ramp(-0.4, 1.1, lip + 0.5 * noise(x / 3, s / 3));
    const bar = ramp(-0.1, 0.35, noise(x / 11 + 5, s / 11));
    pebble = max(pebble, inBed * (1 - 0.75 * bar));
    sand = max(sand * (1 - inBed), inBed * 0.75 * bar);
    soft = max(soft * (1 - inBed), inBed * 0.16 * bar);
    clay = max(clay, 0.6 * band(lip, 0.4, slope * 0.8, 0.6) * (1 - gorge));
    rock = rock * (1 - 0.9 * inBed * (1 - gorge)) * (1 - 0.45 * inBed * gorge);
    if (q > 4 && q < 62) core = max(core, 1 - ramp(6, 9, wash.d));
  }
  {
    // The old railway bank, with a gap where the bridge stands.
    const u = ghanFrame.u(x, s),
      v = ghanFrame.v(x, s);
    if (u > 6 && u < 80 && abs(v) < 12) {
      const run = min(ramp(9, 22, u), 1 - ramp(61, 74, u));
      const gap = ramp(ghan.from + 0.1, ghan.from - 0.5, u) + ramp(ghan.to - 0.1, ghan.to + 0.5, u);
      // Earth tipped from carts: a flat crown, worn low between the wheels, and sides cut by rain.
      const out = max(0, abs(v) - 1.95 + 0.22 * noise(x / 2.5, s / 2.5));
      const gully = ramp(0.1, 0.7, noise(u / 0.9, v > 0 ? 3 : 11)) * band(out, 0.7, 2.6, 0.7);
      const level = band(u, ghan.from - 2.4, ghan.from, 1.6) + band(u, ghan.to, ghan.to + 2.4, 1.6);
      const bank =
        ghan.top -
        0.04 +
        // Packed up level with the timber at each end.
        0.08 * min(1, level) -
        0.66 * out -
        0.24 * gully -
        0.07 * noise(x / 1.4, s / 1.4) ** 2 * (1 - min(1, level));
      const lift = max(0, bank - y) * run * min(1, gap);
      y += lift;
      const made = ramp(0.1, 0.6, lift);
      // What is left of the ballast lies along the crown and has rolled to the foot of the bank.
      const loose = 0.5 + 0.6 * noise(x / 1.7, s / 1.7);
      const ballast = ramp(1.1, 0.1, out) * (0.42 + 0.3 * loose - 0.3 * band(abs(v), 0.62, 0.95, 0.2));
      pebble = mix(pebble, max(ballast, 0.5 * loose * ramp(0.9, 0.2, lift)), made);
      clay *= 1 - made;
      rock *= 1 - made;
      sand = mix(sand, 0.12, made);
      core = max(core, band(v, -4, 4, 2) * band(u, 10, 72, 2));
    }
  }
  {
    const u = soakFrame.u(x, s),
      v = soakFrame.v(x, s);
    const pan = bowl(u, v, [27, 0, 22, 19]) + 0.12 * noise(x / 5, s / 5);
    if (pan < 2.4) {
      const flat = 1 - ramp(0.9, 2.2, pan);
      y = mix(y, soak.level + 0.05 * noise(x / 2.2, s / 2.2), flat);
      let cut = 0;
      for (const b of bogs)
        cut = max(cut, b[4] * (1 - ramp(0.2, 1.35, bowl(u, v, b) + 0.2 * noise(x / 1.3, s / 1.3))));
      // Ruts join the holes along each line.
      for (const lane of [-9, 0, 9.4]) {
        const a = abs(abs(v - lane - 0.3 * noise(u / 4, lane)) - 0.76);
        cut = max(cut, 0.24 * (1 - ramp(0.06, 0.42, a)) * band(u, 9, 44, 3));
      }
      y -= cut;
      const wet = 1 - ramp(0.55, 1.15, pan);
      clay = max(clay * (1 - flat), 1 - ramp(0.8, 1.5, pan));
      mud = max(wet * 0.62, ramp(0.03, 0.25, cut) * wet);
      soft = max(soft, mud);
      pebble *= 1 - flat;
      core = max(core, 1 - ramp(0.9, 1.2, pan));
    }
  }

  // The ranges close in around the station.
  const r = distance(x, s) + 9 * noise(x / 46, s / 46);
  if (r > 184) {
    const t = r - 186,
      R = hypot(x, s);
    const north = s / R,
      west = x / R;
    const outlet = exp(-(((Math.atan2(x, s) + 2.17) / 0.3) ** 2)),
      inlet = exp(-(((Math.atan2(x, s) - 0.62) / 0.13) ** 2));
    const mass =
      (46 + 17 * noise(x / 150 + 3, s / 150) + 24 * ramp(-0.3, 0.9, north) + 8 * west) *
      (1 - 0.93 * outlet) *
      (1 - 0.5 * inlet);
    const gully = ridged(x / 118, s / 118, 3);
    const apron = 0.36 * ramp(0, 66, t) + 0.05 * ramp(0, 14, t),
      scarp = 0.6 * ramp(52, 96, t + 40 * (gully - 0.5) + 9 * noise(x / 27, s / 27));
    let h = mass * (apron + scarp) * (0.8 + 0.3 * gully);
    h *= 1 - 0.5 * ramp(110, 240, t);
    // A second, higher range stands behind the first.
    h += (58 + 62 * ridged(x / 330 + 1, s / 330 + 5, 3)) * ramp(215, 420, t) * (1 - 0.72 * outlet);
    // Spurs and clefts break up the long faces.
    h += ramp(9, 30, h) * (1 - ramp(130, 200, t)) * (11 * ridged(x / 36, s / 36 + 9, 3) - 5.5);
    // Hard beds dip away to the north-west and break into cliffs.
    const dip = h + 0.17 * x - 0.11 * s + 5 * noise(x / 60, s / 60);
    const k = 6.2832 / 17;
    h += ramp(8, 26, h) * (1 - ramp(110, 200, t)) * (0.8 / k) * sin(dip * k + 0.5 * sin(dip * k));
    h += ramp(2, 12, h) * (1.5 * noise(x / 16, s / 16) + 0.7 * noise(x / 6, s / 6) * (1 - ramp(70, 130, t)));
    const rises = ramp(0, 9, t);
    y = mix(y, max(y * (1 - ramp(20, 160, t)), 0) + min(y, 0) * (1 - rises) + h, rises);
    rock = max(rock, ramp(10, 34, h) * 0.55 + 0.45 * ramp(0.2, 0.9, sin(dip * k + 1.2)) * ramp(6, 20, h));
    pebble *= 1 - rises;
    sand *= 1 - rises;
  }
  out.y = y;
  out.rock = min(1, rock);
  out.sand = min(1, sand);
  out.pebble = min(1, pebble);
  out.clay = min(1, clay);
  out.mud = min(1, mud);
  out.soft = min(1, soft);
  out.core = min(1, core);
  return out;
}

const pads = places.map((a) => {
  let sum = 0,
    n = 0;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      sum += wild(a.x + 2 * i, a.s + 2 * j).y;
      n++;
    }
  return {
    ...a,
    y: sum / n,
    r: a.id === 'camp' ? 13 : a.id === 'gum-creek' || a.id === 'the-narrows' ? 5.5 : 8.5,
  };
});
// Tracks keep a steady grade and cut ramps through the creek banks.
const profiles = roads.map((points) => {
  const c = curve(points);
  let y = c.map((p) => wild(p.x, p.s).y);
  for (let pass = 0; pass < 9; pass++)
    y = y.map((h, i) => (y[Math.max(0, i - 1)] + 2 * h + y[Math.min(y.length - 1, i + 1)]) / 4);
  return y;
});

/** Height and make-up of the finished ground. The returned object is reused. */
export function shape(x, s) {
  const o = wild(x, s);
  let road = 0,
    rut = 0,
    middle = 0;
  const near = nearRoad(x, s);
  if (near) {
    const p = profiles[near.id],
      level = mix(p[near.i], p[Math.min(p.length - 1, near.i + 1)], near.t);
    const edge = near.d + 0.35 * noise(x / 2.7, s / 2.7);
    const bed = (1 - ramp(2.1, 5.6, edge)) * (1 - o.core);
    o.y = mix(o.y, level, bed);
    road = (1 - ramp(1.35, 2.35, edge)) * (1 - o.core);
    rut = (1 - ramp(0.1, 0.42, abs(near.d - 0.78 - 0.1 * noise(near.l / 9, near.id)))) * road;
    middle = (1 - ramp(0.12, 0.42, near.d + 0.2 * noise(x, s))) * road;
    o.y -= (0.055 + 0.03 * noise(near.l / 6, 3)) * rut * (1 - 0.7 * o.pebble);
    const firm = 1 - 0.85 * road;
    o.soft *= firm;
    o.sand *= mix(1, 0.4, road);
    o.pebble *= mix(1, 0.55, road);
    o.clay *= firm;
    o.rock *= mix(1, 0.25, road);
  }
  let pad = 0;
  for (const a of pads) {
    const d = hypot(x - a.x, s - a.s);
    if (d > a.r + 8) continue;
    const k = 1 - ramp(a.r, a.r + 6, d);
    o.y = mix(o.y, a.y + 0.02 * noise(x / 2, s / 2), k);
    pad = max(pad, k);
    if (k > 0) {
      o.soft *= 1 - k;
      if (a.id !== 'gum-creek' && a.id !== 'the-narrows') {
        o.rock *= 1 - k;
        o.sand *= 1 - 0.6 * k;
        rut *= 1 - 0.8 * k;
        road = max(road, 0.75 * k * ramp(-0.5, 0.3, 0.4 + noise(x / 3, s / 3)));
      }
    }
  }
  o.road = road;
  o.rut = rut;
  o.middle = middle;
  o.pad = pad;
  build(o, x, s);
  return o;
}
settle((x, s) => wild(x, s).y);

/** The tyre's view of the ground: which material it stands on. */
export function material(x, s) {
  const o = shape(x, s);
  if (o.mud > 0.5) return S.Mud;
  if (o.rock > 0.5) return S.Rock;
  if (o.sand > 0.55) return S.Sand;
  if (o.pebble > 0.5) return S.Gravel;
  if (o.clay > 0.5) return S.Clay;
  return o.road > 0.3 ? S.Dirt : S.Grass;
}
export const softnessAt = (x, s) => shape(x, s).soft;
export const creekAt = nearCreek;
export const roadAt = nearRoad;
export { upstream, fall, crestLine, water as creekLine };
