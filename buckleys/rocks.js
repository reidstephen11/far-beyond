import * as T from 'three';
import { SHAPES } from '../flinders/boulders.js';
import { boulders } from '../flinders/rocks.js';
import { rockMaterial } from '../flinders/ground.js';
import { strata } from './ground.js';
import { stream, summit, yard } from './plan.js';
import { beside } from './terrain.js';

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

  // Tumbled blocks lie along both edges of the face, well clear of it. None are on the hill itself.
  for (let i = 0; i < 1000; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (22 + 48 * rnd()),
      s = 2 + (summit + 6) * rnd(),
      side = beside(x, s),
      r = 0.35 + 1.9 * rnd() ** 2.6;
    if (side < 2.6 + r || rnd() < side / 46 || !free(x, s, r, 1.02)) continue;
    add(x, s, r, 0.5 + 0.2 * rnd(), { anchor: r > 0.7 });
  }
  // Standing stones along the skyline.
  for (const [x, s, r] of [
    [-17, 268, 2.5],
    [-13.4, 270, 1.9],
    [-20.6, 267, 1.7],
    [-16, 272.5, 2.1],
    [12.5, 270, 1.6],
    [18, 267.5, 2.8],
    [22.4, 269, 2.1],
    [15, 273, 1.9],
    [27, 266, 1.7],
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
