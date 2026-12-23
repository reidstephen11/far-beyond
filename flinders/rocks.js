import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { SHAPES, boulder, solid } from './boulders.js';
import { rockMaterial } from './ground.js';
import {
  creekLine,
  frame,
  upstream,
  stairFrame,
  stepAt,
  steps,
  heaps,
  creekAt,
  roadAt,
  crestLine,
} from './terrain.js';
import { places, reach } from './plan.js';
import { out as distance } from './circuit.js';

const { hypot, sin, cos, max, min } = Math;
const clear = (x, s, r) => places.every((p) => hypot(p.x - x, p.s - s) > r);

/** Every block on the station: [x, s, radius, how much shows above the ground, stretch, tint]. */
export function layout(land) {
  const rnd = stream(3021),
    rocks = [];
  const add = (x, s, r, show = 0.5, options = {}) => {
    rocks.push({
      x,
      s,
      r,
      shape: Math.floor(rnd() * SHAPES),
      sx: r * (0.88 + 0.42 * rnd()),
      sy: r * (0.68 + 0.3 * rnd()) * (options.flat ?? 1),
      sz: r * (0.86 + 0.34 * rnd()),
      yaw: rnd() * 6.283,
      tip: (rnd() - 0.5) * 0.5,
      lean: (rnd() - 0.5) * 0.5,
      show,
      tone: rnd(),
      ...options,
    });
  };
  const free = (x, s, r, gap) => rocks.every((b) => hypot(b.x - x, b.s - s) > (b.r + r) * gap);

  // Gum Creek. Boulders lie closest together on the inside of each bend.
  const bed = creekLine.filter((p) => p.s > -34 && p.s < 60 && p.x > 26);
  for (let i = 0; i < 520; i++) {
    const at = bed[Math.floor(rnd() * bed.length)],
      a = rnd() * 6.283,
      out = 7.2 * Math.sqrt(rnd());
    const x = at.x + out * cos(a),
      s = at.s + out * sin(a),
      r = 0.34 + 0.72 * rnd() ** 1.7;
    const near = creekAt(x, s);
    if (!near || near.d > 7.6 || hypot(x - 37, s + 26) < 9.5 || hypot(x - 61, s - 47) < 6) continue;
    const road = roadAt(x, s);
    if (road && road.d < 3.4) continue;
    if (!free(x, s, r, near.d > 4.4 ? 0.95 : 1.28)) continue;
    add(x, s, r, 0.42 + 0.22 * rnd());
  }
  // The Narrows. Rocks have wedged in pairs, with one low enough to climb.
  const wall = creekLine.filter((p) => {
    const q = upstream(p.x, p.s);
    return q > -9 && q < 74;
  });
  const across = (q, v) => {
    const i = wall.findIndex((p) => upstream(p.x, p.s) < q),
      p = wall[max(0, i)],
      n = wall[min(wall.length - 1, max(0, i) + 1)];
    const l = hypot(n.x - p.x, n.s - p.s);
    return [p.x + (v * (n.s - p.s)) / l, p.s - (v * (n.x - p.x)) / l];
  };
  for (const [q, v, r, show] of [
    [17, -1.7, 0.72, 0.62],
    [23, 1.5, 0.78, 0.55],
    [29, -1.2, 0.7, 0.5],
    [35, 1.45, 0.86, 0.6],
    [35.6, -0.8, 0.7, 0.42],
    [40.5, -1.6, 0.84, 0.66],
    [41.3, 0.7, 0.62, 0.42],
    [46, 1.3, 0.92, 0.6],
    [46.4, -0.7, 0.72, 0.5],
    [50.5, -1.25, 0.8, 0.62],
    [51.2, 0.8, 0.74, 0.5],
    [55.5, 1.05, 0.84, 0.6],
    [56.1, -0.75, 0.76, 0.56],
    [60.5, 0.15, 0.6, 0.45],
  ])
    add(...across(q, v), r, show, { anchor: r > 0.8 });
  // Fallen blocks at the mouth and along both rims.
  for (const [q, v, r] of [
    [2, 6.2, 1.9],
    [4.5, -5.8, 1.5],
    [-1, -7.2, 1.2],
    [-3, 7.4, 1.1],
    [65, 6.4, 1.6],
    [66, -6.2, 1.9],
  ])
    add(...across(q, v), r, 0.72, { anchor: true });

  // Loose blocks have come to rest on the treads of the Staircase.
  for (let i = 0; i < 34; i++) {
    const k = Math.floor(rnd() * steps.length),
      v = -14 + 28 * rnd(),
      r = 0.16 + 0.34 * rnd() ** 1.6;
    const [x, s] = stairFrame.at(stepAt(k, v) + 0.8 + 3.6 * rnd(), v);
    if (free(x, s, r, 1.5)) add(x, s, r, 0.52, { flat: 0.8 });
  }
  const slab = frame('the-slab');
  for (let i = 0; i < 46; i++) {
    const side = rnd() < 0.5 ? -1 : 1,
      r = 0.3 + 1.5 * rnd() ** 2;
    const [x, s] = slab.at(12 + 40 * rnd(), side * (16.5 + 9 * rnd()));
    if (free(x, s, r, 0.9) && (roadAt(x, s)?.d ?? 9) > 3 + r) add(x, s, r, 0.5);
  }
  const dig = frame('the-diggings');
  for (const [u, v, h] of heaps)
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.283,
        d = h * (0.8 + 0.8 * rnd()),
        r = 0.18 + 0.42 * rnd() ** 2;
      const [x, s] = dig.at(u + d * cos(a), v + d * sin(a));
      if ((roadAt(x, s)?.d ?? 9) > 3) add(x, s, r, 0.55);
    }
  // Rubble below the Razorback, clear of the crest.
  for (let i = 0; i < 150; i++) {
    const p = crestLine[Math.floor(rnd() * crestLine.length)],
      a = rnd() * 6.283,
      d = 6.5 + 17 * rnd(),
      r = 0.3 + 1.3 * rnd() ** 2.4;
    const x = p.x + d * cos(a),
      s = p.s + d * sin(a);
    if (crestLine.some((q) => hypot(q.x - x, q.s - s) < 5.4 + r) || !clear(x, s, 13)) continue;
    if ((roadAt(x, s)?.d ?? 9) < 3 + r || !free(x, s, r, 1)) continue;
    add(x, s, r, 0.5);
  }
  // Outcrops scattered over the plain, and boulders shed from the ranges.
  for (let i = 0; i < 1500; i++) {
    const a = rnd() * 6.283,
      d = 20 + 235 * Math.sqrt(rnd());
    const x = d * sin(a),
      s = d * cos(a);
    const scree = distance(x, s) > 176;
    if (!scree && rnd() < 0.86) continue;
    const r = scree ? 0.5 + 2.6 * rnd() ** 3 : 0.3 + 0.95 * rnd() ** 2.4;
    if (!clear(x, s, 16) || (roadAt(x, s)?.d ?? 9) < 3.6 + r || (creekAt(x, s)?.d ?? 99) < 10) continue;
    if (land.core(x, s) || !free(x, s, r, 1.05)) continue;
    add(x, s, r, 0.46 + 0.2 * rnd());
    // A few broken pieces lie around each large one.
    if (r > 0.8 && distance(x, s) < reach)
      for (let k = 0; k < 3; k++) {
        const b = rnd() * 6.283;
        add(x + (r + 0.5) * cos(b) * 1.15, s + (r + 0.5) * sin(b) * 1.15, r * (0.16 + 0.2 * rnd()), 0.55);
      }
  }
  return rocks;
}

const tones = [0xd0b4a6, 0xc09a8a, 0xdccabb, 0xb3a09c, 0xe6dace, 0xcf9d84].map((c) => new T.Color(c));
export function rocks(scene, obstacles, land, phone) {
  const list = layout(land),
    material = rockMaterial(),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler(),
    colour = new T.Color();
  const cells = new Map();
  const small = [];
  for (const b of list) {
    const y = land.height(b.x, b.s) + b.sy * (2 * b.show - 1);
    q.setFromEuler(e.set(b.tip, b.yaw, b.lean));
    m.compose(new T.Vector3(b.x, y, -b.s), q, new T.Vector3(b.sx, b.sy, b.sz));
    b.matrix = m.clone();
    if (distance(b.x, b.s) < reach + 4) {
      const vertices = solid(b.shape, m);
      let topY = -1e9;
      for (let i = 1; i < vertices.length; i += 3) topY = max(topY, vertices[i]);
      obstacles.push({ rock: true, vertices, x: b.x, s: b.s, r: b.r, topY, anchor: b.anchor || b.r > 0.75 });
    }
    // Group by place as well as shape, so rocks out of view are skipped.
    const far = distance(b.x, b.s) > reach;
    const key =
      b.shape +
      ':' +
      (far
        ? 'far' + Math.floor(Math.atan2(b.x, b.s) / 1.05)
        : Math.floor(b.x / 90) + ',' + Math.floor(b.s / 90));
    (b.r < 0.34 ? small : (cells.get(key) ?? cells.set(key, []).get(key))).push(b);
  }
  const shapes = Array.from({ length: SHAPES }, (_, i) => boulder(i, phone ? 4 : 6));
  const place = (group, geometry) => {
    const mesh = new T.InstancedMesh(geometry, material, group.length);
    group.forEach((b, i) => {
      mesh.setMatrixAt(i, b.matrix);
      mesh.setColorAt(
        i,
        colour.copy(tones[Math.floor(b.tone * 6)]).multiplyScalar(0.86 + 0.3 * ((b.tone * 17) % 1)),
      );
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'station rocks';
    mesh.computeBoundingSphere();
    scene.add(mesh);
  };
  for (const [key, group] of cells) place(group, shapes[Number(key.split(':')[0])]);
  const coarse = Array.from({ length: SHAPES }, (_, i) => boulder(i, 3));
  for (let i = 0; i < SHAPES; i++) {
    const group = small.filter((b) => b.shape === i);
    if (group.length) place(group, coarse[i]);
  }
  return { material, list };
}
