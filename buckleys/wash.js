// Where water runs down Buckley’s Hill, and where wheels have worn their way up between the washouts.
import { mix, noise, ramp } from '../flinders/noise.js';
import { climbs, half, heads } from './plan.js';

const { abs, ceil, floor, hypot, max, min, sign, sqrt } = Math;

/** Washouts end here, where the hill is too flat to keep the water moving. */
const FOOT = 5;
/** Each washout has its place across the hill (`x`) and the water in it (`flow`) for every metre from `FOOT`. */
const washes = [];
const placeAt = (list, s) => {
  const t = min(list.length - 1.001, max(0, s - FOOT)),
    i = t | 0;
  return mix(list[i], list[i + 1], t - i);
};
for (const [x0, s0, slant = 0, water = 0] of heads) {
  const from = ceil(s0);
  let x = x0,
    into = null,
    start = null,
    end = FOOT;
  if (washes.some((w) => w.from > from && w.end < from && abs(placeAt(w.x, from) - x) < 3)) continue;
  const path = [];
  for (let s = from; s >= FOOT; s--) {
    path[s - FOOT] = x;
    if (into && s <= end) break;
    if (!into) {
      // Water finds the nearest washout, and meets it at a slant.
      let gap = 5.5;
      for (const w of washes) {
        const d = abs(placeAt(w.x, s) - x);
        if (w.from > s + 4 && w.end < s - 14 && d < gap) [gap, into] = [d, w];
      }
      if (into) {
        end = max(into.end, s - ceil(5 + 2.2 * gap));
        start = [s, x];
      }
    }
    if (into) {
      const [at, was] = start;
      x = mix(was, placeAt(into.x, s - 1), ramp(at, end, s - 1));
    } else {
      // The hill's own swells swing them all from side to side. Each has bends of its own as well.
      x +=
        0.8 * noise(x / 26 + 120.92, s / 41) +
        0.6 * noise(x / 11 + 5, s / 15) +
        0.4 * noise(x0 * 3.7 + 0.5, s / 8) +
        slant;
      // The sides of the face turn it back.
      const over = abs(x) - half(s) + 6;
      if (over > 0) x -= 0.12 * over * sign(x);
    }
  }
  // A little more at each end, to measure between.
  for (const k of [1, 2]) {
    path[from - FOOT + k] = x0;
    if (end - k >= FOOT) path[end - FOOT - k] = placeAt(into.x, end - k);
  }
  washes.push({ x: path, from, end: into ? end : FOOT, into, water });
}
// Water gathers on the way down, and more comes in at each join.
for (const w of washes) w.flow = new Float64Array(w.from - FOOT + 3);
for (const w of [...washes].reverse()) {
  const own = w.from - w.end + w.water;
  for (let s = w.end; s < w.from; s++) w.flow[s - FOOT] += w.from - s + w.water;
  // Everything below the join carries it too.
  for (let to = w.into, s = w.end; to; s = to.end, to = to.into)
    for (let k = to.end; k <= s; k++) to.flow[k - FOOT] += own * ramp(0, 8, s - k);
}

const wash = { deep: 0, side: 0, floor: 0, fine: false };
/** How far the ground is washed out at x, s: its depth, how much is cut side or loose floor. Reused. */
export function washAt(x, s) {
  let deep = 0,
    side = 0,
    loose = 0,
    fine = false,
    dip = 0;
  const waver = 0.22 * noise(x / 1.7, s / 1.9) + 0.09 * noise(x / 0.6, s / 0.7);
  for (const w of washes) {
    if (s > w.from + 1 || s < w.end - 1) continue;
    const mid = placeAt(w.x, s),
      off = abs(x - mid);
    if (off > 12) continue;
    const lean = placeAt(w.x, s + 1) - placeAt(w.x, s - 1),
      d = off / hypot(1, lean / 2),
      water = sqrt(max(0, placeAt(w.flow, s))),
      seed = w.from * 1.7;
    // Wide, shallow places come and go along each one. Those are where to cross.
    const wide = (0.4 + 0.085 * water) * (1 + 0.5 * noise(s / 13, seed) + 0.28 * noise(s / 4.5, seed + 9)),
      cut =
        min(0.5, 0.04 * water) *
        (0.82 + 0.5 * noise(s / 17, seed + 40)) *
        ramp(w.from + 1, w.from - 9, s) *
        ramp(FOOT, 34, s);
    dip = max(dip, 0.4 * cut * (1 - ramp(0, 3.2 * wide + 1, d)));
    const e = d / wide + waver / sqrt(wide);
    if (d < 1.4 * wide + 1.2) fine = true;
    if (e > 1.8) continue;
    const down = cut * (1 - ramp(0.25, 1.75, e));
    deep = max(deep, down);
    side = max(side, ramp(0.05, 0.3, cut) * ramp(0.6, 0.95, e) * (1 - ramp(1.25, 1.6, e)));
    loose = max(loose, ramp(0.45, 0.85, wide) * (1 - ramp(0.7, 1.1, e)));
  }
  wash.deep = deep + dip;
  wash.side = side * (1 - loose);
  wash.floor = loose;
  wash.fine = fine;
  return wash;
}

/** Drivers have kept to the high ground. Each climb is its place across the hill for every metre. */
export const ways = [];
for (const [x0, to] of climbs) {
  const path = [];
  let x = x0,
    lean = 0;
  for (let s = 0; s <= to; s++) {
    path.push(x);
    let best = 1e9,
      aim = 0;
    for (let turn = -0.5; turn <= 0.5; turn += 0.05) {
      let cost = 5 * abs(turn - lean) + 0.6 * abs(turn);
      for (let on = 4; on <= 24; on += 4) {
        const at = x + turn * on;
        cost += (6 * washAt(at, s + on).deep + 1.2 * max(0, abs(at) - half(s) + 11)) * (1 - on / 40);
        // Nobody follows the last one exactly.
        for (const w of ways)
          if (s + on > 25 && s + on < w.to) cost += 1.1 * max(0, 1 - abs(w.path[s + on] - at) / 7);
      }
      if (cost < best) [best, aim] = [cost, turn];
    }
    lean += 0.16 * (aim - lean);
    x += lean;
  }
  ways.push({ path, to });
}
/** Half the distance between a truck’s wheels. */
const TRACK = 0.76;
const tracks = { rut: 0, deep: 0, used: 0, near: false };
export function tracksAt(x, s) {
  tracks.rut = tracks.deep = tracks.used = 0;
  tracks.near = false;
  for (const { path, to } of ways) {
    if (s < 1 || s > to + 4) continue;
    const i = min(path.length - 2, floor(s)),
      mid = mix(path[i], path[i + 1], min(1, s - i)) + 0.25 * noise(s / 6, to),
      off = abs(x - mid);
    if (off > 3) continue;
    const on = ramp(1, 16, s) * (1 - ramp(to - 8, to + 3, s));
    tracks.used = max(tracks.used, on * (1 - ramp(1.6, 2.6, off)));
    const d = abs(off - TRACK) + 0.05 * noise(x / 0.7, s / 1.1),
      rut = on * (1 - ramp(0.12, 0.42, d));
    if (d < 0.7) tracks.near = true;
    if (rut <= tracks.rut) continue;
    tracks.rut = rut;
    // Worn deeper where the hill is steeper, and unevenly.
    tracks.deep = (0.05 + 0.05 * ramp(40, 170, s)) * (1 + 0.6 * noise(s / 9, to + 9));
  }
  return tracks;
}
