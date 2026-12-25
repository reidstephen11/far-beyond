// Saltbush, cane grass, a red fringe of samphire along the shore, and small loose stones.
import * as T from 'three';
import { stream as seeded } from '../crossing/fracture.js';
import { shard } from '../crossing/rockForms.js';
import { noise } from '../flinders/noise.js';
import { cover, tussock } from '../flinders/plants.js';
import { clump, foliage } from '../flinders/trees.js';
import { sprig } from '../flinders/leaves.js';
import { rockMaterial } from '../flinders/ground.js';
import { out, shape, waterAt } from './terrain.js';

const { floor, sin, cos } = Math;
export function plants(scene, land, phone) {
  const rnd = seeded(6410),
    SIZE = 30,
    cells = new Map();
  const put = (kind, x, s, size, tone, y) => {
    const key = kind + ':' + floor(x / SIZE) + ',' + floor(s / SIZE);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push({
      x,
      y,
      s,
      size,
      tone,
      turn: rnd() * 6.283,
      squash: (kind === 'samphire' ? 0.6 : 1) * (0.8 + 0.4 * rnd()),
    });
  };
  const grow = (x, s) => {
    const pick = rnd(),
      size = rnd(),
      tone = rnd();
    if (out(x, s) > 350) return;
    const o = shape(x, s),
      { shore, edge } = o;
    if (o.salt > 0.25 || o.pad > 0.55 || o.road > 0.2 + 0.2 * size || o.rut > 0.05 || edge < 0.4) return;
    const y = land.height(x, s),
      level = waterAt(x, s);
    if (level !== null && y < level + 0.12) return;
    const patch = noise(x / 17, s / 17) + 0.5 * noise(x / 6, s / 6);
    // Samphire grows where the salt gives way to earth, on the shore and round the islands.
    if (shore < 13) {
      if (patch > -0.25 && pick < (shore < 7 ? 0.85 : 0.3))
        put('samphire', x, s, 0.2 + 0.3 * size ** 2, tone, y - 0.05);
      return;
    }
    if (pick > 0.965) {
      if (o.sand < 0.4 && (o.pebble > 0.3 || patch < -0.2))
        put('stone', x, s, 0.035 + 0.12 * size ** 3, tone, y);
      return;
    }
    if (o.pebble > 0.62 || (o.clay > 0.6 && patch < 0.3)) return;
    if (pick < 0.05) {
      if (o.sand > 0.6 && size > 0.4) return;
      // Bigger, greener bushes near the water.
      if (noise(x / 41 + 7, s / 41) + 0.4 * patch > -0.12 - (edge < 14 ? 0.3 : 0))
        put('bush', x, s, (edge < 14 ? 0.7 : 0.42) + 0.6 * size ** 1.5, tone, y - 0.05);
    } else if (patch > (o.sand > 0.35 ? 0.2 : -0.1) + 0.3 * size)
      put('grass', x, s, 0.4 + 0.62 * size * (0.7 + 0.5 * tone), tone, y - 0.03);
  };
  const tries = phone ? 70000 : 230000;
  for (let i = 0; i < tries; i++) grow((rnd() * 2 - 1) * 350, -350 + 332 * rnd());
  // The islands.
  for (let i = 0; i < tries / 3; i++) {
    const x = (rnd() * 2 - 1) * 290,
      s = 10 + 290 * rnd();
    if (shape(x, s).core > 0.3) grow(x, s);
  }

  const cards = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      r = i < 3 ? 0.12 : 0.42;
    cards.push([r * cos(a), i < 3 ? 0.5 + 0.08 * i : 0.2 + 0.12 * (i % 3), r * sin(a), 0.72]);
  }
  const mound = clump(cards, new T.Vector3(0, 0.15, 0), 4);
  const leafy = (near, glow) => {
    const mat = foliage('grass', sprig(true), { sway: 0.012, alpha: 0.4, near, glow });
    mat.defines = { WHOLE: 1 };
    return mat;
  };
  const grass = foliage('grass', null, { sway: 0.05, alpha: 0, near: phone ? 46 : 72, glow: 0.46 });
  grass.vertexColors = true;
  grass.defines = { WHOLE: 1 };
  const far = phone ? 90 : 160;
  return cover(scene, cells, {
    grass: {
      shapes: phone
        ? [[tussock(5, 16), Infinity]]
        : [
            [tussock(5, 34), 16],
            [tussock(5, 34, 2), 32],
            [tussock(5, 34, 2, false), Infinity],
          ],
      material: grass,
      range: phone ? 46 : 72,
      tints: [0xe6cf98, 0xd6ba80, 0xeedcae, 0xc9b684],
    },
    bush: {
      shapes: [[mound, Infinity]],
      material: leafy(far, 0.16),
      range: far,
      cast: true,
      tints: [0xb4c2b2, 0xc3cdbd, 0xa3b39d, 0xbcc6b0],
    },
    samphire: {
      shapes: [[mound, Infinity]],
      material: leafy(far * 0.7, 0.55),
      range: far * 0.7,
      tints: [0xd98a70, 0xc67c68, 0xe0a077, 0xb8a676, 0xcbb682],
    },
    stone: {
      shapes: [[shard(5), Infinity]],
      material: rockMaterial(),
      range: phone ? 32 : 50,
      tints: [0xb98068, 0x9a6656, 0xd0a288],
    },
  });
}
