// The Claypan Circuit: a dirt race track on the flat below the southern ranges.
import { curve, network } from './curve.js';
import { noise, ramp, mix, band } from './noise.js';

const { abs, min, max, hypot, atan2, sin, PI, floor } = Math;

/** The flat runs back into the ranges here. Metres the hills are pushed away. */
export function bay(x, s) {
  const along = -0.323 * x - 0.946 * s;
  if (along < 90) return 0;
  const across = abs(0.946 * x - 0.323 * s) + 9 * noise(x / 34, s / 34) + 3 * noise(x / 11, s / 11);
  return 128 * (1 - ramp(112, 152, across)) * ramp(96, 176, along);
}
/** Distance from camp, less the depth of the flat. The ranges begin at the same figure all round. */
export const out = (x, s) => hypot(x, s) - bay(x, s);

// Driven anticlockwise from the start line, heading west.
const START = [-24, -169];
const corners = [
  START,
  [-62, -168],
  [-104, -167],
  [-137, -173],
  [-157, -193],
  [-158, -219],
  [-142, -241],
  [-114, -251],
  [-84, -252],
  [-60, -260],
  [-33, -277],
  [-8, -287],
  [10, -282],
  [11, -266],
  [-8, -256],
  [-32, -248],
  [-58, -237],
  [-82, -228],
  [-101, -219],
  [-107, -205],
  [-94, -195],
  [-70, -198],
  [-42, -207],
  [-16, -214],
  [4, -210],
  [15, -195],
  [9, -177],
  [-8, -170],
];
const loop = (() => {
  const n = corners.length;
  const c = curve([corners[n - 2], corners[n - 1], ...corners, START, corners[1]], 1.5);
  const at = c.flatMap((p, i) => (hypot(p.x - START[0], p.s - START[1]) < 1e-6 ? [i] : []));
  const lap = c.slice(at[0], at[1] + 1);
  const from = lap[0].l;
  return lap.map((p) => ({ ...p, l: p.l - from }));
})();
export { loop };
export const length = loop.at(-1).l;
export const HALF = 6.4;
const near = network([loop], 26);
/** Nearest place on the lap: { d, side (right positive), l } or null beyond 26 m. */
export const lapAt = near;
const wrap = (l) => ((l % length) + length) % length;
/** A place on the lap: [x, s] and which way it runs, in degrees. */
export function place(l, side = 0) {
  l = wrap(l);
  let i = min(loop.length - 2, floor((l / length) * (loop.length - 1)));
  while (i > 0 && loop[i].l > l) i--;
  while (i < loop.length - 2 && loop[i + 1].l < l) i++;
  const a = loop[i],
    b = loop[i + 1],
    t = (l - a.l) / (b.l - a.l),
    h = atan2(b.x - a.x, b.s - a.s);
  return {
    x: mix(a.x, b.x, t) + side * Math.cos(h),
    s: mix(a.s, b.s, t) - side * sin(h),
    heading: (h * 180) / PI,
  };
}
const spot = (x, s) => near(x, s).l;
// Around the lap: a small jump, a blind crest, the hairpin, bumps, then the water.
export const jump = spot(-92, -252);
export const crest = spot(-40, -273);
export const hairpin = spot(12, -274);
export const bumps = [spot(-22, -252), spot(-68, -233)];
export const splash = spot(-48, -205);
const gap = (l, at) => {
  const d = wrap(l - at);
  return d > length / 2 ? d - length : d;
};

// How tightly each part turns: left positive, averaged over a truck's length or two.
const turning = (() => {
  const n = loop.length - 1;
  const raw = Array.from({ length: n }, (_, i) => {
    const a = place(loop[i].l - 5).heading,
      b = place(loop[i].l + 5).heading;
    return ((((a - b + 540) % 360) - 180) * PI) / 180 / 10;
  });
  let k = raw;
  for (let pass = 0; pass < 6; pass++) k = k.map((v, i) => (k[(i + n - 1) % n] + 2 * v + k[(i + 1) % n]) / 4);
  return k;
})();
const bend = (hit) => mix(turning[hit.i], turning[(hit.i + 1) % turning.length], hit.t);

let base = null;
/** Settle the track on the lie of the land. Called once with the height of the untouched ground. */
export function settle(height) {
  const n = loop.length - 1;
  let y = loop.slice(0, n).map((p) => height(p.x, p.s));
  for (let pass = 0; pass < 3; pass++) {
    const w = 16;
    y = y.map((_, i) => {
      let sum = 0;
      for (let k = -w; k <= w; k++) sum += y[(i + k + n) % n];
      return sum / (2 * w + 1);
    });
  }
  base = y;
}
const level = (hit) => mix(base[hit.i], base[(hit.i + 1) % base.length], hit.t);
let still;
/** The water lies level across the dip, or null away from it. */
export function splashAt(x, s) {
  const hit = near(x, s);
  if (!hit || hit.d > 8.4 || abs(gap(hit.l, splash)) > 12) return null;
  still ??= level(near(...Object.values(place(splash)).slice(0, 2))) - 0.2;
  return still;
}

/** Shape the track into the ground `o`, over whatever was there. */
export function build(o, x, s) {
  const hit = near(x, s);
  if (!hit) return;
  const { d, side, l } = hit;
  const k = bend(hit);
  const lean = max(-0.17, min(0.17, 3.4 * k));
  const across = max(-HALF - 2, min(HALF + 2, side));
  let y = level(hit) + lean * across;
  // The outside of a bend builds up into a bank that will hold a sliding truck.
  const outer = side * Math.sign(k);
  y += 1.05 * ramp(0.035, 0.085, abs(k)) * ramp(3.4, 8.4, outer);

  // Jump: a ramp with a sharp lip, a flat top and a long way down.
  const j = gap(l, jump);
  if (j > -9 && j < 17) {
    const h = 0.85;
    y += j < 0 ? h * ((j + 9) / 9) ** 1.7 : h * (1 - ramp(5, 17, j));
  }
  const c = gap(l, crest);
  if (abs(c) < 15) y += 1.35 * 0.5 * (1 + Math.cos((c / 15) * PI));
  const b = gap(l, bumps[0]),
    run = gap(bumps[1], bumps[0]);
  if (b > 0 && b < run) {
    const count = Math.round(run / 5.2);
    const wave = 0.5 * (1 - Math.cos((2 * PI * count * b) / run));
    // The two sides are out of step, so a truck rocks as well as pitches.
    const other = 0.5 * (1 - Math.cos((2 * PI * count * (b + 1.5)) / run));
    y += 0.3 * mix(wave, other * ramp(0, 5, b), ramp(-1.5, 1.5, side)) * (1 - ramp(run - 3, run, b));
  }
  const w = gap(l, splash);
  let wet = 0;
  if (abs(w) < 24) {
    y = mix(y, level(hit), 1 - ramp(12, 24, abs(w)));
    splashAt(x, s);
    const pool = still ?? y;
    const dip = 1 - ramp(4.5, 12, abs(w));
    y = mix(y, pool - 0.4 - 0.07 * noise(x / 2.6, s / 2.6), dip * (1 - ramp(HALF - 1.8, HALF + 1.4, d)));
    // Low banks along both sides keep the water in.
    const bank = band(d, HALF + 0.9, 9.5, 1.2) * (1 - ramp(12, 15, abs(w)));
    y = max(y, mix(y, pool + 0.2, bank));
    wet = 1 - ramp(9, 14, abs(w));
  }
  y += 0.025 * noise(x / 1.7, s / 1.7) + 0.05 * noise(x / 5, s / 5);

  const edge = d + 0.5 * noise(x / 3.1, s / 3.1);
  const bed = 1 - ramp(HALF + 2, HALF + 6.3, d);
  o.y = mix(o.y, y, bed);
  const track = 1 - ramp(HALF - 0.6, HALF + 0.9, edge);
  // Loose dirt swept off the racing line lies along both edges.
  const loose = track * ramp(3.6, 5.4, abs(side + 2.6 * max(-1, min(1, k / 0.05))));
  // Tyres pack a darker line that cuts inside each bend.
  const line = abs(side + 2.6 * max(-1, min(1, k / 0.05)) + 0.5 * noise(l / 14, 6));
  o.road = max(o.road * (1 - track), track * (0.94 - 0.35 * loose));
  o.rut = track * (1 - ramp(0.7, 2.3, line)) * (0.62 + 0.3 * noise(x / 2, s / 2));
  o.middle *= 1 - track;
  const plain = 1 - bed;
  o.rock *= plain;
  o.sand *= plain;
  o.pebble = o.pebble * plain + 0.34 * wet * track + 0.17 * loose;
  o.clay = max(o.clay * plain, 0.3 * track, 0.42 * band(d, HALF + 0.5, HALF + 5, 2));
  // The way out of the water stays muddy on the inside.
  const mud = band(w, 13, 34, 4) * ramp(0.4, 1.8, side) * track * ramp(-0.5, 0.1, noise(x / 4, s / 4));
  o.mud = max(o.mud * plain, 0.72 * mud);
  // The line is watered and rolled dark. It isn't wet enough to be slippery.
  const rolled =
    track * (1 - ramp(1.6, 3.4, line)) * (0.31 + 0.07 * noise(x / 3, s / 3) + 0.05 * noise(l / 3, side * 2));
  o.mud = max(o.mud, rolled);
  o.soft = max(o.soft * plain, 0.16 * mud, 0.05 * loose);
  o.core = max(o.core * plain, 1 - ramp(HALF + 1.5, HALF + 4, d));
}

// Laps. The lap is split into parts that must be driven in order.
export const PARTS = 8;
export const STOP = 1000;
export const start = { ...place(-9), id: 'circuit', name: 'Claypan Circuit', stop: STOP, flag: null };
start.hint = 'Six trucks fit on the grid. Laps are timed from the start line.';
export const markers = Array.from({ length: PARTS - 1 }, (_, i) => ({
  ...place(((i + 1) * length) / PARTS),
  id: 'lap-' + (i + 1),
  name: 'Claypan Circuit',
  stop: STOP + i + 1,
  hint: start.hint,
}));
/** Two columns of three behind the line. */
export const grid = (stop) =>
  Array.from({ length: 6 }, (_, i) => {
    const p = place(((stop - STOP) * length) / PARTS - 4.5 - 7.4 * floor(i / 2), i % 2 ? 2.4 : -2.4);
    return [p.s, p.x];
  });
export const clock = (c) => (c.race?.base ?? 0) + c.time;
export function race(c) {
  const hit = near(c.x, c.s);
  if (!hit || hit.d > HALF + 3.5) {
    if (c.race) c.race.off = true;
    return;
  }
  const part = min(PARTS - 1, floor((hit.l / length) * PARTS));
  const r = (c.race ??= { part, passed: null, base: 0, from: null, laps: 0 });
  r.off = false;
  if (part === r.part) return;
  const forward = part === (r.part + 1) % PARTS;
  r.part = part;
  if (!forward) return;
  if (part === 0) {
    if (r.from != null && r.passed === PARTS - 1) {
      r.laps++;
      r.last = clock(c) - r.from;
      r.news = r.last;
    } else if (r.from != null && r.passed > 0) r.cut = true;
    r.from = clock(c);
    r.passed = 0;
    c.retryAt = STOP;
  } else if (part === r.passed + 1 && r.from != null) {
    r.passed = part;
    c.retryAt = STOP + part;
  }
}
