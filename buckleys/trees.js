// Dry forest on both sides of the hill: stringybarks and gums, thickest away from the bare face.
import * as T from 'three';
import { clump, foliage, grove, gums } from '../flinders/trees.js';
import { bark, sprig } from '../flinders/leaves.js';
import { noise } from '../flinders/noise.js';
import { stream, summit, yard } from './plan.js';
import { beside, out } from './terrain.js';

const { abs, cos, floor, hypot, sin, sqrt } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);

export function trees(scene, obstacles, land, rocks, phone) {
  const rnd = stream(6120),
    updates = [],
    list = [];
  const big = rocks.filter((b) => b.r > 0.45);
  const clear = (x, s, gap) =>
    // The run-up stays open, and so does the view of the hill from the yard.
    !(s < 6 && abs(x) < 25 - 0.1 * s) &&
    hypot(x - yard.x, s - yard.s) > 21 &&
    list.every((t) => hypot(t.x - x, t.s - s) > gap) &&
    big.every((b) => hypot(b.x - x, b.s - s) > b.r + 0.6);
  // Along the face. The sun comes from the left, so trees stand further back on that side.
  const most = phone ? 74 : 128;
  for (let i = 0; i < 6000 && list.length < most * 0.72; i++) {
    const left = rnd() < 0.5,
      x = (left ? -1 : 1) * (28 + 52 * rnd()),
      s = -2 + (summit + 26) * rnd(),
      side = beside(x, s);
    if (side < (left ? 9 : 4.5) || !clear(x, s, 6.6) || land.upright(x, s) < 0.55) continue;
    list.push({ x, s, size: (0.42 + 0.34 * rnd()) * (side < 12 ? 0.8 : 1) });
  }
  // A few large old trees in the paddock, and more behind the yard.
  for (let i = 0; i < 4000 && list.length < most; i++) {
    const x = -95 + 190 * rnd(),
      s = -150 + 148 * rnd();
    if (!clear(x, s, 11) || noise(x / 40, s / 40) < -0.1) continue;
    list.push({ x, s, size: 0.62 + 0.45 * rnd() });
  }
  const wood = new T.MeshLambertMaterial({ name: 'bark', map: bark() });
  grove(scene, obstacles, land, list, {
    variants: gums(phone),
    rnd,
    wood,
    phone,
    updates,
    trunk: 0xd9c8b4,
    hues: [0x9fb07c, 0xaebb86, 0x8fa270, 0xb9bf88],
  });

  // Further off, simple rounded crowns fill the forest in.
  const cards = [];
  for (let i = 0; i < 22; i++) {
    const t = i / 22,
      a = i * 2.4,
      r = 1.5 * sin(3.1 * (0.18 + 0.75 * t)) * (0.6 + 0.4 * ((i * 7) % 3));
    cards.push([r * cos(a) * 0.8, 2.6 + 3.4 * t, r * sin(a) * 0.8, 2.1 - 0.5 * t]);
  }
  const crown = clump(cards, V(0, 4, 0), 8),
    leaf = foliage('canopy', sprig(false), { sway: 0.012, alpha: 0.36, glow: 0.2 });
  leaf.defines = { WHOLE: 1 };
  const trunk = new T.CylinderGeometry(0.07, 0.16, 4.4, 6, 1, true).translate(0, 1.7, 0);
  const stands = new Map();
  let made = 0;
  for (let i = 0; i < 30000 && made < (phone ? 2200 : 5600); i++) {
    const a = rnd() * 6.283,
      d = 40 + 330 * sqrt(rnd()),
      x = d * sin(a),
      s = 30 + d * cos(a),
      side = beside(x, s);
    const hill = s > 0 && s < summit + 14;
    if (
      hill
        ? side < (x < 0 ? 17 : 12)
        : s < 0 && s > -168 + 26 * noise(x / 36, 9) && abs(x) < 80 + 26 * noise(s / 30, 5)
    )
      continue;
    if (s >= summit + 14 && abs(x) < 34 && s < summit + 24) continue;
    if (land.upright(x, s) < 0.5 || noise(x / 34, s / 34) + 0.4 * noise(x / 11, s / 11) < -0.62) continue;
    if (out(x, s) < 120 && !clear(x, s, 3.4)) continue;
    const size = 0.95 + 0.75 * rnd(),
      key = floor((x + 1000) / 95) + ',' + floor((s + 1000) / 95);
    made++;
    if (side < 26 && s > 0) {
      const y = land.height(x, s);
      obstacles.push({
        tree: true,
        x,
        s,
        r: 0.15 * size,
        foot: V(x, y - 0.3, -s),
        knee: V(x, y + 1.6 * size, -s),
        fork: V(x, y + 3.2 * size, -s),
        tie: V(x, y + 0.9, -s),
      });
    }
    if (!stands.has(key)) stands.set(key, []);
    stands.get(key).push({ x, y: land.height(x, s) - 0.3, s, size, turn: rnd() * 6.283, tone: rnd() });
  }
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = V(0, 1, 0),
    colour = new T.Color();
  for (const group of stands.values()) {
    const tops = new T.InstancedMesh(crown, leaf, group.length),
      trunks = new T.InstancedMesh(trunk, wood, group.length);
    group.forEach((t, j) => {
      const wide = t.size * (0.85 + 0.35 * ((t.tone * 7) % 1));
      m.compose(V(t.x, t.y, -t.s), q.setFromAxisAngle(up, t.turn), V(wide, t.size, wide));
      tops.setMatrixAt(j, m);
      trunks.setMatrixAt(j, m);
      tops.setColorAt(
        j,
        colour
          .setHex([0x7f9160, 0x8d9b68, 0x74875a, 0x98a06c][floor(t.tone * 4)])
          .multiplyScalar(0.8 + 0.4 * ((t.tone * 13) % 1)),
      );
      trunks.setColorAt(j, colour.setHex(0x8d7a69));
    });
    for (const mesh of [tops, trunks]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
  }
  return { list, updates };
}
