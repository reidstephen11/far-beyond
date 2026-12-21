import { ridge, side } from '../ridge/route.js';
import { training, distance, ford } from '../training/route.js';
import { run } from '../playground/sections.js';
import { width } from '../playground/course.js';
import * as T from 'three';
import { stream } from './fracture.js';
import { ground, road, river } from './drive.js';

// A separate seed keeps planting changes out of the fracture and tree layouts.
export function banks(scene, trees, branch) {
  const rand = stream(18459);
  const { sin, cos, PI, abs } = Math;
  const verts = [],
    colors = [],
    idx = [],
    middles = [],
    halves = [];
  const v = (p, c, f) => {
    colors.push(c.r * f, c.g * f, c.b * f);
    return verts.push(p.x, p.y, p.z) / 3 - 1;
  };
  const strap = new T.Box3(),
    middle = new T.Vector3(),
    half = new T.Vector3();
  const point = (x, s, lift = 0) => new T.Vector3(x, ground(x, s) + lift, -s);
  const colour = (n) => new T.Color(n);
  const green = [0x607c36, 0x708922, 0xa4af37, 0x457039, 0x557429, 0x839938];
  // Each strap leaf bends down from the crown, with a folded centre vein.
  function crown(x, s, h, size, count) {
    const base = point(x, s, h);
    const hue = green[Math.floor(rand() * green.length)];
    const twist = rand() * 6;
    for (let i = 0; i < count; i++) {
      const angle = twist + 2.39996 * i + 0.41 * rand();
      const c = colour(i < 3 ? 0xa7bc44 : i > count * 0.8 && rand() < 0.42 ? 0x995f21 : hue);
      const length = size * (0.64 + 0.56 * rand()),
        age = i / count;
      const reach = length * (0.24 + age * 0.88);
      const arc = length * (0.9 + 0.32 * rand() - 0.48 * age);
      const drop = length * (0.23 + 0.78 * age);
      const width = length * (0.022 + 0.043 * rand());
      const light = (0.72 + 0.66 * rand()) * (1.1 - age * 0.34);
      const first = verts.length;
      let prev;
      for (let j = 0; j <= 6; j++) {
        const t = j / 6,
          r = reach * (t * 1.38 - 0.38 * t * t);
        const mid = base
          .clone()
          .add(new T.Vector3(r * cos(angle), t * (arc * 1.42 - t * (0.5 * arc + drop)), r * sin(angle)));
        const w = 0.003 + width * Math.pow(Math.max(0, sin(PI * t)), 0.68);
        const edge = new T.Vector3(-sin(angle) * w, w * 0.31, cos(angle) * w);
        const strength = light * (0.26 + 0.93 * Math.sqrt(t));
        const a = v(mid.clone().add(edge), c, strength * 0.7);
        v(mid, c, strength * 1.25);
        edge.y *= -1;
        v(mid.clone().sub(edge), c, strength * 0.96);
        if (j)
          for (let k = 0; k < 2; k++) idx.push(prev + k, a + k, prev + k + 1, a + k, a + k + 1, prev + k + 1);
        prev = a;
      }
      // Each strap clears on its own in front of the truck (crossing/tyreView.js).
      strap.setFromArray(verts.slice(first));
      strap.getCenter(middle);
      strap.getSize(half).multiplyScalar(0.5);
      for (let j = first; j < verts.length; j += 3) {
        middles.push(...middle);
        halves.push(...half);
      }
    }
  }
  // Exposed roots arc off the trunk, then divide and follow the bank down.
  for (const tree of trees) {
    if (
      !tree.tree ||
      tree.s < 7 ||
      tree.s > (ridge ? 271 : training ? 278 : 79) ||
      abs(tree.x - road(tree.s)) > 11
    )
      continue;
    const { x, s, r } = tree;
    const bark = colour(0x816047);
    for (let j = 0; j < 7; j++) {
      const a = j * 2.4 + x,
        len = r * (3 + rand() * 5);
      let from = point(x, s, 0.3 + r * rand() * 2);
      for (let i = 1; i <= 5; i++) {
        const b = a + 0.23 * sin(i * 1.9 + s);
        const u = x + (cos(b) * len * i) / 5,
          t = s + (sin(b) * len * i) / 5;
        const to = point(u, t, 0.29 * (1 - i / 5) - 0.075);
        branch(from, to, r * (0.71 - 0.12 * i), bark);
        if (i === 3) branch(from, point(u + cos(a + 1) * 0.74, t + sin(a + 1) * 0.74, -0.07), 0.055, bark);
        from = to;
      }
    }
  }
  for (let i = 0; i < (ridge ? 760 : 460); i++) {
    const s = ridge ? 6 + rand() * 278 : training ? 53 + rand() * 226 : 6 + rand() * 76,
      x = road(s) + (i % 2 ? 1 : -1) * ((run ? width() + 0.69 : 2.64) + rand() ** 1.45 * 10);
    if (ridge && side(x - road(s), s) < 2.68) continue;
    if (training && (distance(x, s) < 2.86 || abs(ford(x, s)) < 10)) continue;
    if (ground(x, s) < 0.14 || abs(river(x, s)) < 12.8 || (!run && s > 52 && s < 59 && x > -3 && x < 9))
      continue;
    crown(x, s, -0.07, 0.44 + rand() ** 2 * 1.47, 12);
  }
  if (!training && !run)
    for (const [x, s, k] of [
      [-5.42, 14, 2],
      [1.21, 16.5, 2.35],
      [-4.45, 18, 2.16],
      [3.06, 21.2, 2.2],
      [-3, 24.8, 1.9],
      [4.9, 28, 1.44],
      [7.4, 30, 1.69],
      [-4, 31, 1.8],
      [-3.4, 54, 1.65],
      [-0.32, 59.3, 2.05],
      [8.6, 59.7, 2.25],
      [10.4, 56, 1.92],
      [6.3, 62, 1.7],
      [-1, 62, 2.13],
    ]) {
      crown(x, s, -0.06, k, 28);
    }
  // A hanging fringe where the bank cuts across the roots.
  if (!training && !run)
    for (const [x, s] of [
      [-2.95, 55.4],
      [9.9, 57.5],
      [-3.1, 30],
      [7.28, 29.6],
    ]) {
      for (let i = 0; i < 13; i++) {
        const u = x + rand() * 2 - 1,
          t = s + rand() * 1.35;
        const dir = s < 43 ? 1 : -1;
        const tip = point(u + 0.3, t + dir * 2, -0.12),
          a = point(x, s, 0.21);
        const b = point(u, t, 0.28);
        const k = colour(0x674530);
        branch(a, b, 0.098, k);
        const c = b.clone().lerp(tip, 0.54);
        c.y += 0.25;
        branch(b, c, 0.055, k);
        branch(c, tip, 0.037, k);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('sprayMiddle', new T.Float32BufferAttribute(middles, 3));
  g.setAttribute('sprayHalf', new T.Float32BufferAttribute(halves, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  m.material.name = 'bank leaves';
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
