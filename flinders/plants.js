// Low growth between the tracks: dry tussocks, blue-grey saltbush and small loose stones.
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { shard } from '../crossing/rockForms.js';
import { foliage, clump, plantReach } from './trees.js';
import { sprig } from './leaves.js';
import { shape } from './terrain.js';
import { noise } from './noise.js';
import { reach } from './plan.js';
import { out as distance } from './circuit.js';
import { rockMaterial } from './ground.js';

const { sin, cos, floor, hypot, PI } = Math;
/** `every` draws one blade in so many, that much wider. `bent` blades have a joint half way up. */
export function tussock(seed, blades, every = 1, bent = true) {
  const rnd = stream(seed),
    p = [],
    c = [],
    b = [],
    uv = [],
    index = [];
  for (let i = 0; i < blades; i++) {
    const a = rnd() * 2 * PI,
      r = 0.17 * rnd(),
      x = r * cos(a),
      z = r * sin(a),
      lean = 0.2 + 0.75 * rnd(),
      h = (0.45 + 0.55 * rnd()) * (1.1 - 0.35 * lean),
      w = every * (0.007 + 0.008 * rnd());
    const q = a + rnd() - 0.5,
      sx = -sin(q) * w,
      sz = cos(q) * w;
    const at = (t, side) => [
      x + cos(q) * lean * t * t + sx * side,
      h * (t - 0.24 * t * t * lean),
      z + sin(q) * lean * t * t + sz * side,
    ];
    if (i % every) continue;
    const k = p.length / 3;
    if (bent) index.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 3, k + 2, k + 4);
    else index.push(k, k + 1, k + 2);
    const base = [0.42, 0.34, 0.25],
      mid = [0.86, 0.76, 0.56],
      tip = [1.12, 1.02, 0.8];
    for (const [t, side, col] of [
      [0, -1, base],
      [0, 1, base],
      ...(bent
        ? [
            [0.55, 0.8, mid],
            [0.55, -0.8, mid],
          ]
        : []),
      [1, 0, tip],
    ]) {
      p.push(...at(t, side));
      c.push(...col);
      b.push(cos(q) * 0.45, 0.85, sin(q) * 0.45, 0.35 + 0.65 * t);
      uv.push(0, 0);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute(
    'normal',
    new T.Float32BufferAttribute(
      p.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setAttribute('bulge', new T.Float32BufferAttribute(b, 4));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
export function plants(scene, land, rocks, phone) {
  const rnd = stream(8812),
    SIZE = 24;
  const cells = new Map();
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
  const tries = phone ? 98000 : 368000,
    south = reach + 122;
  for (let i = 0; i < tries; i++) {
    const x = (rnd() * 2 - 1) * (reach + 24),
      s = reach + 24 - rnd() * (reach + 24 + south),
      pick = rnd(),
      size = rnd(),
      tone = rnd();
    if (distance(x, s) > reach + 24) continue;
    const o = shape(x, s);
    const patch = noise(x / 17, s / 17) + 0.5 * noise(x / 6, s / 6);
    if (pick > 0.975) {
      // Small stones, thickest where the ground is stony.
      if (o.road > 0.4 || o.mud > 0.1 || o.sand > 0.4 || (o.pebble < 0.4 && patch > -0.2)) continue;
      put('stone', x, s, 0.035 + 0.13 * size ** 3, tone, land.height(x, s));
      continue;
    }
    if (
      o.road > 0.22 + 0.2 * size ||
      o.rut > 0.05 ||
      o.pad > 0.6 ||
      o.mud > 0.12 ||
      o.rock > 0.5 ||
      o.pebble > 0.62 ||
      o.clay > 0.75
    )
      continue;
    const lean = land.upright(x, s);
    if (lean < 0.74 || buried(x, s)) continue;
    if (o.sand > 0.35) {
      // Cane grass on the dunes, away from the driving lines.
      if (o.core > 0.3 || patch < 0.25) continue;
      put('grass', x, s, 0.7 + 0.6 * size, 0.2 + 0.3 * tone, land.height(x, s) - 0.03);
      continue;
    }
    if (o.core > 0.4 && size > 0.12) continue;
    if (pick < 0.032) {
      if (noise(x / 41 + 7, s / 41) + 0.35 * patch < -0.12) continue;
      put('bush', x, s, 0.42 + 0.62 * size ** 1.5, tone, land.height(x, s) - 0.05);
    } else if (patch > -0.6 + 0.42 * size)
      put('grass', x, s, 0.4 + 0.66 * size * (0.7 + 0.5 * tone), tone, land.height(x, s) - 0.03);
  }

  const cards = [];
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4,
      r = i < 3 ? 0.12 : 0.42;
    cards.push([r * cos(a), i < 3 ? 0.5 + 0.08 * i : 0.2 + 0.12 * (i % 3), r * sin(a), 0.72]);
  }
  const bush = foliage('grass', sprig(true), { sway: 0.012, alpha: 0.4, near: phone ? 90 : 170, glow: 0.14 });
  bush.defines = { WHOLE: 1 };
  const grass = foliage('grass', null, { sway: 0.05, alpha: 0, near: phone ? 46 : 74, glow: 0.42 });
  grass.vertexColors = true;
  grass.defines = { WHOLE: 1 };
  const kinds = {
    grass: {
      // Beyond each distance a blade is narrower than a pixel, so fewer, wider ones look the same.
      shapes: phone
        ? [[tussock(5, 16), Infinity]]
        : [
            [tussock(5, 34), 16],
            [tussock(5, 34, 2), 32],
            [tussock(5, 34, 2, false), Infinity],
          ],
      material: grass,
      range: phone ? 46 : 74,
      tints: [0xe6d3a2, 0xd8bf88, 0xf0e2bd, 0xcdbb8a, 0xc2b98c],
    },
    bush: {
      shapes: [[clump(cards, new T.Vector3(0, 0.15, 0), 4), Infinity]],
      material: bush,
      range: phone ? 90 : 170,
      cast: true,
      tints: [0xb9c8b4, 0xc6d2c0, 0xa8b99f, 0xccd0b4, 0xb5b98f],
    },
    stone: {
      shapes: [[shard(5), Infinity]],
      material: rockMaterial(),
      range: phone ? 32 : 55,
      tints: [0xc9a894, 0xa98b7e, 0xddd0c2, 0xb58e76, 0x978784],
    },
  };
  return cover(scene, cells, kinds);
}

/** Draw plants already sorted into cells, `kind:column,row` to a list of places. */
export function cover(scene, cells, kinds) {
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    colour = new T.Color();
  const tiles = [];
  for (const [key, group] of cells) {
    const kind = kinds[key.split(':')[0]];
    const mesh = new T.InstancedMesh(kind.shapes[0][0], kind.material, group.length);
    group.forEach((t, j) => {
      m.compose(
        new T.Vector3(t.x, t.y, -t.s),
        q.setFromAxisAngle(up, t.turn),
        new T.Vector3(t.size, t.size * t.squash, t.size),
      );
      mesh.setMatrixAt(j, m);
      mesh.setColorAt(
        j,
        colour
          .setHex(kind.tints[floor(t.tone * kind.tints.length)])
          .multiplyScalar(0.8 + 0.35 * ((t.tone * 29) % 1)),
      );
    });
    mesh.castShadow = !!kind.cast;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
    tiles.push({ mesh, kind });
  }
  /** Skip plants too far away to see. `scale` shortens the distance on slower devices. */
  return (eye, scale = 1) => {
    plantReach.value = scale;
    for (const { mesh, kind } of tiles) {
      const { center, radius } = mesh.boundingSphere,
        away = center.distanceTo(eye) - radius;
      mesh.visible = away < kind.range * scale;
      if (mesh.visible) mesh.geometry = kind.shapes.find(([, limit]) => away <= limit)[0];
    }
  };
}
