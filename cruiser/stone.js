import { chunk, stream } from '../crossing/fracture.js';
import { boulder } from '../smoko/stone.js';
import { holes, lanes, line, section, stairs, steps, width } from './route.js';

const { abs, max, min, sign, floor, sqrt } = Math;
const across = (s) => sqrt(1 + (line(s + 0.5) - line(s - 0.5)) ** 2);
export const ground = (x, s) => section(s)(x - line(s)).y;
const at = (u, s) => [line(s) + u * across(s), s];

/** Broken blocks on each step in the canyon, on the ridge and up the left of Telecom Hill. */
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
  // Broken beds stand out of the canyon walls in two tiers.
  for (const side of [-1, 1])
    for (const [from, rise] of [
      [2.75, 0.5],
      [4.3, 0.45],
      [6.2, 0.6],
    ])
      for (let s = 140.5 + 2 * rnd(); s < 195; s += 2.5 + 2.4 * rnd()) {
        const wide = 1.3 + 0.8 * rnd(),
          a = side * (from + 0.25 * rnd()),
          b = a + side * wide;
        block(
          s,
          0.12 * side,
          min(a, b),
          max(a, b),
          2.1 + 1.5 * rnd(),
          rise * (0.6 + 0.8 * rnd()),
          side * 0.3,
          from < 3 && rnd() < 0.6,
        );
        // Set the foot well into the bank, so none of the block hangs clear of it.
        const { ring, vertices } = out.at(-1);
        for (let i = 2 * ring; i < 3 * ring; i++) vertices[3 * i + 1] -= 0.6;
      }
  // The bedrock step on the ridge.
  for (const [lo, hi, r] of [
    [-2.5, -1.3, 0.05],
    [-1.25, -0.1, 0.09],
    [0, 1.2, 0.05],
    [1.25, 2.4, 0.13],
  ])
    block(459.9, 0.42, lo, hi, 1.2, r, 0.02);
  // The harder bed halfway down the shale.
  for (const [lo, hi, r] of [
    [-2.4, -1.1, 0.12],
    [-1, 0.2, 0.05],
    [0.3, 1.4, 0.08],
    [1.5, 2.6, 0.15],
  ])
    block(516.2, -0.5, lo, hi, 1.2, r, 0.03, false, -0.4);
  // Wide, uneven beds up the left line, split in different places.
  for (const [s, skew, h] of stairs)
    for (let u = -5.7; u < -2.1;) {
      const wide = 0.9 + 1.5 * rnd();
      block(
        s + 0.3 + skew * 3.4 + 0.5 * rnd(),
        skew + 0.16 * (rnd() - 0.5),
        u,
        min(-1.75, u + wide),
        1.3 + 1.3 * rnd(),
        0.02 + 0.22 * h * rnd(),
        0.12 * (rnd() - 0.5),
        false,
        0.34,
      );
      u += wide * (0.86 + 0.3 * rnd());
    }
  // Loose blocks that have rolled down between the ruts.
  for (let i = 0; i < 15; i++) {
    const s = 568 + 70 * rnd(),
      u = -1.5 + 3.2 * rnd(),
      r = 0.28 + 0.22 * rnd();
    if (lanes(u, s).ruts < 0.8) continue;
    block(s, 0.2, u - r, u + r, r * 1.6, 0.14 + 0.1 * rnd(), 0.08, false, 0.34);
  }
  return out;
}

/** Rounded rock: the bouldered gorge, the walls of the canyon and tors on the open tops. */
export function tors() {
  const rnd = stream(5519),
    list = [];
  // Without `under` a rock keeps clear of the wheels. With it, a tyre can climb it.
  const add = (u, s, rx, ry, rz, sink = 0.24, anchor = false, clear = 2.35, under = false) => {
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
      b.geometry.translate(shift, 0, 0);
      b.x += shift;
    }
    list.push({ ...b, anchor });
  };
  // A big rounded boulder marks the mouth of the canyon.
  add(4.1, 139, 2.1, 1.6, 2.4, 0.42);
  // The way in drops between two big ones, then the track twists through the rest.
  add(-3.9, 31, 1.7, 1.7, 1.9, 0.24, true, 1.75);
  add(3.8, 33.4, 1.5, 1.4, 1.6, 0.24, false, 1.85);
  for (const [u, s, r, clear, anchor] of [
    [3.4, 43, 1.25, 1.6, true],
    [-3.5, 48.6, 1.4, 1.75, false],
    [-3.3, 56.4, 1.35, 1.55, true],
    [3.6, 61.4, 1.5, 1.8, false],
    [3.3, 69.2, 1.3, 1.55, true],
    [-3.7, 74, 1.3, 1.9, false],
    [3.9, 81, 1.2, 2.3, true],
    [3.8, 90, 1.3, 2.4, true],
  ])
    add(u, s, r, r * 0.95, r * 1.1, 0.24, anchor, clear);
  // Under the water, where only a darker patch gives them away.
  for (const [u, s, r, h] of [
    [-0.9, 37.6, 0.62, 0.27],
    [0.85, 41.2, 0.56, 0.24],
    [-0.75, 46.4, 0.66, 0.28],
    [0.3, 51.6, 0.6, 0.24],
    [1.05, 57.3, 0.64, 0.28],
    [-0.85, 62.6, 0.62, 0.27],
    [0.8, 66.4, 0.6, 0.26],
    [-0.6, 71.8, 0.66, 0.28],
    [0.95, 77.2, 0.56, 0.26],
  ])
    add(u, s, r, h, r * 1.15, 0.34, false, 0, true);
  for (let i = 0; i < 70; i++) {
    const s = -24 + 160 * rnd(),
      u = (rnd() - 0.5) * 66,
      { bed } = section(s)(u),
      r = 0.35 + 1.1 * rnd() ** 2;
    if (bed > 8.4 || abs(u) < 4.2 + r || (s < 30 && s > -8 && u < 7)) continue;
    add(u, s, r, r * 0.85, r * 1.1, 0.3);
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
  scatter(720, 499, 533, 0, 3.6, 0.13);
  scatter(560, 562, 645, 3.6, 2.6, 0.13);
  scatter(420, 562, 645, -1.6, 4.5, 0.12);
  scatter(260, 140, 196, 0, 3, 0.11);
  scatter(120, 452, 472, 0, 3, 0.1);
  return out;
}
