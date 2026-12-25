// Gold spear grass, spinifex, green reeds along the water, and lilies.
import * as T from 'three';
import { stream as seeded } from '../crossing/fracture.js';
import { shard } from '../crossing/rockForms.js';
import { noise } from '../flinders/noise.js';
import { cover, tussock } from '../flinders/plants.js';
import { clump, foliage } from '../flinders/trees.js';
import { sprig } from '../flinders/leaves.js';
import { lagoon, lagoonAt, out, shape, waterAt } from './terrain.js';
import { sandstone } from './ground.js';

const { floor, hypot, PI, sin, cos } = Math;
export function plants(scene, land, rocks, phone) {
  const rnd = seeded(8821),
    SIZE = 24,
    cells = new Map();
  const put = (kind, x, s, size, tone, y) => {
    const key = kind + ':' + floor(x / SIZE) + ',' + floor(s / SIZE);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({ x, y, s, size, tone, turn: rnd() * 6.283, squash: 0.8 + 0.4 * rnd() });
  };
  const near = new Map();
  for (const b of rocks) {
    const key = floor(b.x / 4) + ',' + floor(b.s / 4);
    if (!near.has(key)) near.set(key, []);
    near.get(key).push(b);
  }
  const buried = (x, s) =>
    (near.get(floor(x / 4) + ',' + floor(s / 4)) ?? []).some((b) => hypot(b.x - x, b.s - s) < b.r * 0.9);
  const tries = phone ? 92000 : 330000;
  for (let i = 0; i < tries; i++) {
    const x = (rnd() * 2 - 1) * 216,
      s = (rnd() * 2 - 1) * 216,
      pick = rnd(),
      size = rnd(),
      tone = rnd();
    if (out(x, s) > 216) continue;
    const o = shape(x, s),
      level = waterAt(x, s);
    const y = land.height(x, s),
      above = level === null ? 9 : y - level;
    if (o.lime > 0.3 || o.pad > 0.55 || o.road > 0.24 + 0.2 * size || o.rut > 0.05) continue;
    const patch = noise(x / 17, s / 17) + 0.5 * noise(x / 6, s / 6);
    // Reeds stand in the edge of still water, in beds.
    if (above < 0.42 && above > -0.24) {
      if (patch > 0.16 && o.rock < 0.4 && o.pebble < 0.6)
        put('reed', x, s, 0.65 + 0.6 * size, tone, y - 0.03);
      continue;
    }
    if (above < 0.4) continue;
    if (pick > 0.982) {
      if (o.sand > 0.5 && patch > -0.2) continue;
      put('stone', x, s, 0.035 + 0.13 * size ** 3, tone, y);
      continue;
    }
    if (o.rock > 0.5 || o.pebble > 0.55 || o.sand > 0.6 || land.upright(x, s) < 0.74 || buried(x, s))
      continue;
    if (pick < 0.02) {
      if (patch > -0.1) put('bush', x, s, 0.4 + 0.6 * size ** 1.5, tone, y - 0.05);
    } else if (pick < 0.16) {
      if (noise(x / 33 + 5, s / 33) > 0.02) put('spinifex', x, s, 0.45 + 0.5 * size, tone, y - 0.05);
    } else if (patch > -0.55 + 0.42 * size)
      put('grass', x, s, 0.5 + 0.85 * size * (0.6 + 0.6 * tone), tone, y - 0.03);
  }
  // Lilies only float over the shallow way through, and along the lagoon's edge.
  for (let i = 0; i < 9000; i++) {
    const x = lagoon.x + (rnd() - 0.5) * 92,
      s = lagoon.s + (rnd() - 0.5) * 76;
    if (lagoonAt(x, s) > 1.05) continue;
    const deep = lagoon.level - land.height(x, s);
    if (deep < 0.2 || deep > 0.62 || noise(x / 5, s / 5) < -0.12) continue;
    put(rnd() < 0.1 ? 'flower' : 'pad', x, s, 0.2 + 0.24 * rnd(), rnd(), lagoon.level + 0.012 + 0.01 * rnd());
  }

  const foliageOf = (near2, glow, sway = 0.05) => {
    const mat = foliage('grass', null, { sway, alpha: 0, near: near2, glow });
    mat.vertexColors = true;
    mat.defines = { WHOLE: 1 };
    return mat;
  };
  const cards = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      r = i < 3 ? 0.12 : 0.42;
    cards.push([r * cos(a), i < 3 ? 0.5 + 0.08 * i : 0.2 + 0.12 * (i % 3), r * sin(a), 0.72]);
  }
  const bush = foliage('grass', sprig(true), { sway: 0.012, alpha: 0.4, near: phone ? 90 : 160, glow: 0.2 });
  bush.defines = { WHOLE: 1 };
  const three = (seed, blades) => [
    [tussock(seed, blades), 16],
    [tussock(seed, blades, 2), 32],
    [tussock(seed, blades, 2, false), Infinity],
  ];
  const leaf = new T.CircleGeometry(1, 9, 0.25, 2 * PI - 0.5).rotateX(-PI / 2);
  const bloom = new T.ConeGeometry(0.42, 0.62, 7, 1, true).rotateX(PI).translate(0, 0.5, 0);
  const flat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  return cover(scene, cells, {
    grass: {
      shapes: phone ? [[tussock(5, 16), Infinity]] : three(5, 34),
      material: foliageOf(phone ? 46 : 72, 0.5),
      range: phone ? 46 : 72,
      tints: [0xe8c77c, 0xdcb664, 0xf2d898, 0xcfae66, 0xc6b070],
    },
    spinifex: {
      shapes: phone ? [[tussock(15, 18), Infinity]] : three(15, 44),
      material: foliageOf(phone ? 50 : 84, 0.35, 0.02),
      range: phone ? 50 : 84,
      tints: [0xb9b878, 0xa9ae70, 0xc9bf80, 0x9ea86c],
    },
    reed: {
      shapes: phone ? [[tussock(25, 14), Infinity]] : three(25, 26),
      material: foliageOf(phone ? 50 : 90, 0.55, 0.04),
      range: phone ? 50 : 90,
      tints: [0x8fae4c, 0xa2ba58, 0x7c9e44, 0xb5bd62],
    },
    bush: {
      shapes: [[clump(cards, new T.Vector3(0, 0.15, 0), 4), Infinity]],
      material: bush,
      range: phone ? 90 : 160,
      cast: true,
      tints: [0x9cac62, 0xb0b56c, 0x8a9e58],
    },
    stone: {
      shapes: [[shard(5), Infinity]],
      material: sandstone(),
      range: phone ? 32 : 50,
      tints: [0xe6ab84, 0xc98a68, 0xf0c8a4],
    },
    pad: {
      shapes: [[leaf, Infinity]],
      material: flat,
      range: 110,
      tints: [0x5f9040, 0x74a24a, 0x8a9a48, 0x4f8240],
    },
    flower: { shapes: [[bloom, Infinity]], material: flat, range: 90, tints: [0xf4a6cf, 0xf8d3e6, 0xb79be8] },
  });
}
