import * as T from 'three';
import { SHAPES } from '../flinders/boulders.js';
import { boulders } from '../flinders/rocks.js';
import { rockMaterial } from '../flinders/ground.js';
import { strata } from './ground.js';
import { blocks, gullies, ledges, stream, summit, yard } from './plan.js';
import { beside, gullyAt, ledgeAt } from './terrain.js';

const { cos, floor, hypot, sin, sqrt } = Math;

/** Every loose block on the hill. */
export function layout() {
  const rnd = stream(5077),
    rocks = [];
  const add = (x, s, r, show = 0.55, options = {}) =>
    rocks.push({
      x,
      s,
      r,
      shape: floor(rnd() * SHAPES),
      sx: r * (0.9 + 0.45 * rnd()),
      sy: r * (0.66 + 0.3 * rnd()),
      sz: r * (0.86 + 0.34 * rnd()),
      yaw: rnd() * 6.283,
      tip: (rnd() - 0.5) * 0.5,
      lean: (rnd() - 0.5) * 0.5,
      show,
      tone: rnd(),
      ...options,
    });
  const free = (x, s, r, gap) => rocks.every((b) => hypot(b.x - x, b.s - s) > (b.r + r) * gap);

  for (const [x, s, r] of blocks) add(x, s, r, 0.66);
  // Some have come off the steep sides and lie across the easy ground along each edge.
  for (const [side, s, r] of [
    [-1, 31, 0.8],
    [-1, 47, 0.95],
    [-1, 66, 0.9],
    [1, 40, 0.85],
    [1, 73, 0.9],
  ]) {
    let x = side * 14;
    while (beside(x, s) < -1.6) x += 0.1 * side;
    add(x, s, r, 0.66);
    add(x - 1.9 * side, s + 0.9, r * 0.6, 0.6);
  }
  // Blocks that have rolled down and stopped just above a way up. Go round one side or the other.
  ledges.forEach((l, i) => {
    if (i > 7) return;
    for (const w of l.ways) {
      if (rnd() < 0.3) continue;
      const x = w.x + 1.7 * (rnd() - 0.5),
        s = ledgeAt(l, x) + 4 + 1.6 * rnd(),
        r = 0.5 + 0.38 * rnd();
      if (beside(x, s) > -2 || !free(x, s, r, 2)) continue;
      add(x, s, r, 0.62);
      if (rnd() < 0.6) add(x + (rnd() < 0.5 ? -1 : 1) * r * 1.6, s - 0.3 + 0.8 * rnd(), r * 0.5, 0.55);
    }
  });
  // Fist to knee-high stones, most of them washed into the gullies or lying under a ledge.
  for (let i = 0; i < 150; i++) {
    let x, s;
    if (i % 3) {
      const l = ledges[floor(rnd() * ledges.length)];
      x = -26 + 52 * rnd();
      s = ledgeAt(l, x) - 0.7 - 1.7 * rnd() ** 1.5;
      // Leave the ways up open.
      if (l.ways.some((w) => Math.abs(w.x - x) < w.half + 0.7)) continue;
    } else {
      const g = gullies[floor(rnd() * gullies.length)];
      s = g.path[0][1] + (g.path.at(-1)[1] - g.path[0][1]) * rnd();
      x = gullyAt(g, s).x + 0.9 * (rnd() - 0.5);
    }
    const r = 0.13 + 0.2 * rnd() ** 1.5;
    if (beside(x, s) < -0.5 && s > 9 && free(x, s, r, 1.3)) add(x, s, r, 0.6);
  }
  // Tumbled blocks crowd both edges of the face.
  for (let i = 0; i < 900; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (22 + 44 * rnd()),
      s = 2 + (summit + 6) * rnd(),
      side = beside(x, s),
      r = 0.35 + 1.9 * rnd() ** 2.6;
    if (side < 0.6 + r || rnd() < side / 46 || !free(x, s, r, 1.02)) continue;
    add(x, s, r, 0.5 + 0.2 * rnd(), { anchor: r > 0.7 });
  }
  // Standing stones along the skyline.
  for (const [x, s, r] of [
    [-17, 158, 2.5],
    [-13.4, 160, 1.9],
    [-20.6, 157, 1.7],
    [-16, 162.5, 2.1],
    [12.5, 160, 1.6],
    [18, 157.5, 2.8],
    [22.4, 159, 2.1],
    [15, 163, 1.9],
    [27, 156, 1.7],
  ])
    add(x, s, r, 0.72, { anchor: true });
  // A few in the paddock, well off the run-up.
  for (let i = 0; i < 130; i++) {
    const a = rnd() * 6.283,
      d = 26 + 110 * sqrt(rnd()),
      x = d * sin(a),
      s = -40 + d * cos(a),
      r = 0.2 + 0.8 * rnd() ** 2.5;
    if (s > 2 || Math.abs(x) < 24 || hypot(x - yard.x, s - yard.s) < 24 || !free(x, s, r, 1.1)) continue;
    add(x, s, r, 0.48);
  }
  return rocks;
}

const tones = [0xf4e3c4, 0xe6d2b0, 0xfff2da, 0xd6cab8, 0xf0d6ae, 0xdcc6a6].map((c) => new T.Color(c));
export const rocks = (scene, obstacles, land, phone) =>
  boulders(scene, obstacles, land, phone, layout(), {
    tones,
    material: rockMaterial({ strata }),
    solidAt: (x, s) => s < 5 || beside(x, s) < 13,
  });
