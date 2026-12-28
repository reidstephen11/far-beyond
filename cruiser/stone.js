import { Color } from 'three';
import { chunk, stream } from '../crossing/fracture.js';
import { boulder } from '../smoko/stone.js';
import { backs, lanes, line, section, stairs, steps, width } from './route.js';

const { abs, max, min, sign, floor, sqrt } = Math;
const across = (s) => sqrt(1 + (line(s + 0.5) - line(s - 0.5)) ** 2);
export const ground = (x, s) => section(s)(x - line(s)).y;
const at = (u, s) => [line(s) + u * across(s), s];

/** Broken blocks on the ledges in the canyon, on the ridge and up the face of Telecom Hill. */
export function slabs() {
  const rnd = stream(8821),
    out = [];
  // `pitch` tips the top to follow the hill, so a step is no taller than the ground says it is.
  const block = (s, skew, lo, hi, depth, rise, dip, anchor = false, pitch = 0.1) => {
    const mid = (lo + hi) / 2,
      centre = s + skew * mid,
      [cx] = at(mid, centre);
    const top = ground(cx, centre) + rise,
      b = (hi - lo) * 0.2;
    const poly = [
      [lo, -0.22],
      [lo + b * rnd(), -0.46],
      [hi - b * rnd(), -0.45],
      [hi, -0.2],
      [hi - b * rnd(), 0.4],
      [hi - b * 1.5, 0.6],
      [lo + b * rnd(), 0.42],
    ].map(([u, t]) => at(u, s + skew * u + t * depth));
    out.push(
      chunk('step-' + out.length, poly, (x, t) => top + pitch * (t - centre) + dip * (x - cx), rnd, {
        tone: floor(rnd() * 8),
        anchor,
      }),
    );
  };
  for (const [s, skew, high, h, len] of steps) {
    const part = (a, b, ...rest) =>
      block(rest[0], skew, high > 0 ? a : -b, high > 0 ? b : -a, ...rest.slice(1));
    part(0.15 + 0.2 * rnd(), 1.45, s + 0.5, 1.35, 0.1 + 0.08 * rnd(), 0.05 * high);
    part(1.35, 2.7, s + 0.62, 1.7, 0.24 + 0.16 * rnd(), 0.14 * high);
    // This one lies further back, so the ground still ramps up at the low corner.
    part(-1.35, -0.05, s + 1.4, 1.2, 0.03, 0.04 * high);
    part(-2.7, -1.45, s + 0.7, 1.6, 0.13 + 0.1 * rnd(), -0.1 * high);
    if (h > 0.45) part(-0.75, 0.55, s + len * 0.62, 1.1, 0.06, 0);
    part(2.5, 4, s + 0.3 + rnd(), 2, 0.55 + 0.4 * rnd(), 0.25 * high, true);
  }
  // The bedrock step on the ridge.
  for (const [lo, hi, r] of [
    [-2.5, -1.3, 0.05],
    [-1.25, -0.1, 0.09],
    [0, 1.2, 0.05],
    [1.25, 2.4, 0.13],
  ])
    block(459.9, 0.42, lo, hi, 1.2, r, 0.02);
  // Thin beds across the face, split in different places.
  for (const [s, skew, h] of stairs)
    for (let u = -6.8; u < 1.2;) {
      const wide = 0.9 + 1.5 * rnd();
      block(
        s + 0.3 + skew * 1.4 + 0.5 * rnd(),
        skew + 0.16 * (rnd() - 0.5),
        u,
        min(1.5, u + wide),
        1.3 + 1.3 * rnd(),
        0.01 + 0.1 * h * rnd(),
        0.1 * (rnd() - 0.5),
        false,
        0.48,
      );
      u += wide * (0.9 + 0.5 * rnd());
    }
  // Loose blocks that have broken away from them.
  for (let i = 0; i < 16; i++) {
    const s = 558 + 34 * rnd(),
      u = -4 + 8.5 * rnd(),
      r = 0.2 + 0.2 * rnd();
    block(s, 0.2, u - r, u + r, r * 1.6, 0.08 + 0.08 * rnd(), 0.08, false, 0.45);
  }
  return out;
}

const grey = [0x9d9c97, 0x8b8c8a, 0xaaa79f].map((n) => new Color(n));
/** Rounded rock: the bouldered gorge, the walls of the canyon and tors on the open tops. */
export function tors() {
  const rnd = stream(5519),
    list = [];
  // Without `under` a rock keeps clear of the wheels. With it, a tyre can climb it.
  const add = (u, s, rx, ry, rz, sink = 0.24, anchor = false, clear = 2.35, under = false, tone) => {
    const b = boulder(at(u, s)[0], s, rx, ry, rz, sink, rnd() * 6, rnd() * 9, ground);
    if (!under) {
      const p = b.geometry.attributes.position,
        side = sign(u);
      let inner = Infinity;
      for (let i = 0; i < p.count; i++) {
        const t = -p.getZ(i),
          up = p.getY(i) - ground(line(t), t);
        if (up > 0.25 && up < 2.3) inner = min(inner, side * (p.getX(i) - line(t)));
      }
      const shift = inner < clear ? side * (clear - inner) : 0;
      // Ground nearer the track is lower. Bed the rock into it again.
      const drop = min(0, ground(b.x + shift, s) - ground(b.x, s));
      b.geometry.translate(shift, drop, 0);
      b.x += shift;
      b.topY += drop;
    }
    list.push({ ...b, anchor, tone });
  };
  // The canyon runs between big rounded outcrops, some leaning in over the track.
  for (const [u, s, rx, ry, rz, clear, anchor] of [
    [4.4, 139, 2, 1.5, 2.3, 2.3, true],
    [-4, 144.5, 1.5, 1.2, 1.9, 1.95, false],
    [4.7, 150, 2.1, 1.7, 2.6, 2.5, true],
    [-4.2, 153, 1.7, 1.5, 1.9, 1.9, true],
    [-4.6, 161, 1.9, 1.3, 2.4, 2.4, false],
    [4.3, 163.5, 1.6, 1.4, 2, 1.9, true],
    [-4.4, 169.5, 1.8, 1.9, 2.5, 2.05, true],
    [4.6, 172, 2, 1.6, 2.4, 2.1, false],
    [-4.1, 178.5, 1.6, 1.2, 1.8, 1.9, false],
    [4.5, 180.5, 1.7, 1.8, 2.2, 2.2, true],
    [-4.7, 186.5, 2, 1.5, 2.5, 2.4, true],
    [4.4, 191, 1.6, 1.2, 2, 2.2, true],
    [-4.4, 196.5, 1.5, 1.1, 1.8, 2.3, false],
  ])
    add(u, s, rx, ry, rz, 0.34, anchor, clear, false, grey[floor(rnd() * 3)]);
  // Broken rock lies between them, small enough to drive over.
  for (let i = 0; i < 46; i++) {
    const s = 139 + 57 * rnd(),
      u = (rnd() + rnd() - 1) * 2.9,
      r = 0.2 + 0.24 * rnd() ** 1.5;
    if (backs.some(([a, m, w, l]) => ((u - a) / (w + r)) ** 2 + ((s - m) / (l + r)) ** 2 < 1)) continue;
    add(u, s, r, r * 0.75, r * 1.2, 0.3, false, 0, true, grey[floor(rnd() * 3)]);
  }
  // Rounded rock on the banks of the creek.
  for (const [u, s, r, clear, anchor] of [
    [3.6, 28, 1.1, 2, true],
    [-3.6, 37, 1, 2, true],
    [3.7, 43, 1.2, 1.9, false],
    [3.4, 51, 1.1, 1.75, true],
    [-3.5, 56, 0.9, 1.8, false],
    [3.7, 62, 1.25, 1.9, true],
    [-3.6, 70.5, 1.1, 1.9, true],
    [4, 75, 1, 2.3, false],
    [-4.2, 98.5, 1.2, 2.4, true],
    [4.1, 101, 1.2, 2.4, true],
  ])
    add(u, s, r * 1.1, r * 0.8, r * 1.2, 0.3, anchor, clear);
  // The gravel bar is a jumble of loose rock with no clear way through it.
  for (let i = 0; i < 74; i++) {
    const s = 43 + 30 * rnd(),
      u = (rnd() + rnd() - 1) * 3.4,
      r = 0.17 + 0.27 * rnd() ** 2;
    add(u, s, r * 1.1, r * 0.8, r * 1.2, 0.27, false, 0, true);
  }
  // Under the brown water, where nothing gives them away.
  for (const [u, s, r, h] of [
    [-0.9, 31.5, 0.5, 0.2],
    [0.85, 35.2, 0.5, 0.2],
    [0.4, 79.6, 0.6, 0.26],
    [-1, 84.3, 0.66, 0.28],
    [0.9, 88.7, 0.62, 0.28],
    [-0.4, 93.4, 0.6, 0.26],
  ])
    add(u, s, r, h, r * 1.15, 0.34, false, 0, true);
  for (let i = 0; i < 110; i++) {
    const s = -24 + 162 * rnd(),
      u = (rnd() - 0.5) * 60,
      { bed } = section(s)(u),
      r = 0.25 + 0.85 * rnd() ** 2;
    if (bed > 9.5 || abs(u) < 3.6 + r || (s < 22 && s > -8 && u < 7)) continue;
    add(u, s, r, r * 0.75, r * 1.1, 0.3);
  }
  // Scattered over the dry country.
  for (let i = 0; i < 90; i++) {
    const s = 405 + 275 * rnd(),
      side = rnd() < 0.5 ? -1 : 1,
      r = 0.35 + 1 * rnd() ** 2,
      u = side * (width(s) + 0.9 + r + 13 * rnd() ** 1.4);
    if (s > 648 && abs(u) < 15) continue;
    add(
      u,
      s,
      r,
      r * (0.6 + 0.5 * rnd()),
      r * (0.8 + 0.5 * rnd()),
      0.34,
      r > 0.8 && abs(u) < 9,
      width(s) + 0.4,
    );
  }
  // Something to hook to beside the hole and the step on the ridge.
  add(-4.6, 452, 1.1, 1, 1.2, 0.3, true);
  add(4.4, 468, 1.1, 1, 1.2, 0.3, true);
  return list;
}

/** Loose stone: shale on the slide and the hill, chips under every step. */
export function chips() {
  const rnd = stream(1733),
    out = [];
  const scatter = (count, from, to, middle, reach, size) => {
    for (let i = 0; i < count; i++) {
      const s = from + (to - from) * rnd(),
        u = middle + (rnd() + rnd() - 1) * reach;
      out.push({
        x: at(u, s)[0],
        z: -s,
        r: 0.02 + size * rnd() ** 2.6,
        angle: 0.6 + 1.4 * (rnd() - 0.5),
        tone: floor(rnd() * 8),
      });
    }
  };
  scatter(900, 552, 594, 1.2, 6.4, 0.13);
  scatter(420, 562, 592, 3.6, 2.4, 0.14);
  scatter(260, 592, 642, 0, 4.5, 0.09);
  scatter(200, 500, 531, 0, 4, 0.08);
  scatter(520, 38, 78, 0, 5, 0.13);
  scatter(260, 140, 196, 0, 3, 0.11);
  scatter(120, 452, 472, 0, 3, 0.1);
  return out;
}
