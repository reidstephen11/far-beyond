// Straw-coloured tussocks, low heath, grass trees, and loose stones where the surface is loose.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { shard } from '../crossing/rockForms.js';
import { skirt } from '../cruiser/plants.js';
import { noise } from '../flinders/noise.js';
import { cover, tussock } from '../flinders/plants.js';
import { clump, foliage } from '../flinders/trees.js';
import { sprig } from '../flinders/leaves.js';
import { rockMaterial } from '../flinders/ground.js';
import { stream, summit } from './plan.js';
import { shape } from './terrain.js';

const { abs, cos, floor, hypot, sin } = Math;

/** A grass tree: a round skirt of thin leaves on a short black trunk. */
function grassTree(few) {
  const top = skirt(few),
    stem = new T.CylinderGeometry(0.13, 0.17, 0.9, 7, 1, true).translate(0, -0.42, 0);
  stem.deleteAttribute('uv');
  const n = stem.attributes.position.count;
  stem.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(n * 3).fill(0.22), 3));
  return mergeGeometries([top, stem]).translate(0, 0.8, 0);
}
export function plants(scene, land, rocks, phone) {
  const rnd = stream(8812),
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
  const tries = phone ? 50000 : 150000;
  for (let i = 0; i < tries; i++) {
    const x = (rnd() * 2 - 1) * 96,
      s = -148 + (summit + 176) * rnd(),
      pick = rnd(),
      size = rnd(),
      tone = rnd();
    const o = shape(x, s);
    if (o.pad > 0.5) continue;
    const { side, pebble, grass, rock, rut } = o,
      onFace = o.face > 0.3;
    if (pick > 0.9) {
      if (onFace ? pebble < 0.5 : pick < 0.985 || grass < 0.4) continue;
      put('stone', x, s, 0.03 + (onFace ? 0.075 : 0.11) * size ** 2.4, tone, land.height(x, s));
      continue;
    }
    if (grass < 0.45 + 0.3 * size || rut > 0.4 || (rock > 0.5 && size > 0.3) || buried(x, s)) continue;
    const lean = land.upright(x, s);
    if (lean < 0.5) continue;
    const patch = noise(x / 17, s / 17) + 0.5 * noise(x / 6, s / 6),
      y = land.height(x, s);
    const wooded = s > 2 && side > 1;
    if (pick < 0.035) {
      if (!wooded && (abs(x) < 24 || patch < 0.1)) continue;
      put('bush', x, s, 0.45 + 0.75 * size ** 1.4, tone, y - 0.06);
    } else if (pick < (wooded ? 0.05 : 0.0365)) {
      if (onFace || (s < 2 && abs(x) < 24)) continue;
      put('spikes', x, s, 0.7 + 0.5 * size, tone, y - 0.05);
    } else if (patch > (wooded ? -0.25 : -0.5) + 0.42 * size)
      put('grass', x, s, (onFace ? 0.3 : 0.4) + 0.62 * size * (0.7 + 0.5 * tone), tone, y - 0.03);
  }

  const cards = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      r = i < 3 ? 0.12 : 0.42;
    cards.push([r * cos(a), i < 3 ? 0.5 + 0.08 * i : 0.2 + 0.12 * (i % 3), r * sin(a), 0.72]);
  }
  const far = phone ? 90 : 170;
  const bush = foliage('grass', sprig(true), { sway: 0.012, alpha: 0.4, near: far, glow: 0.16 });
  bush.defines = { WHOLE: 1 };
  const grass = foliage('grass', null, { sway: 0.05, alpha: 0, near: phone ? 46 : 74, glow: 0.42 });
  grass.vertexColors = true;
  grass.defines = { WHOLE: 1 };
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
      range: phone ? 46 : 74,
      tints: [0xeed79a, 0xdcc583, 0xf2e2b4, 0xc9bd80, 0xb3b377],
    },
    bush: {
      shapes: [[clump(cards, new T.Vector3(0, 0.15, 0), 4), Infinity]],
      material: bush,
      range: far,
      cast: true,
      tints: [0x9fb07f, 0xadba8a, 0x8ea070, 0xbcb882, 0x99a070],
    },
    spikes: {
      shapes: phone
        ? [[grassTree(true), Infinity]]
        : [
            [grassTree(false), 9],
            [grassTree(true), Infinity],
          ],
      material: new T.MeshLambertMaterial({ name: 'grass tree', vertexColors: true, side: T.DoubleSide }),
      range: phone ? 70 : 130,
      cast: true,
      tints: [0x9aa65c, 0x8b9b57, 0xa8ad66],
    },
    stone: {
      shapes: [[shard(5), Infinity]],
      material: rockMaterial(),
      range: phone ? 32 : 60,
      tints: [0xa9a5a2, 0x8f8b8a, 0xc0b8ae, 0x9d968f],
    },
  });
}
