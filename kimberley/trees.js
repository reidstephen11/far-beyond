// Boabs, river gums, fan palms and pandanus.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream as seeded } from '../crossing/fracture.js';
import { clump, foliage, grove, gums, solidify, tube } from '../flinders/trees.js';
import { bark, sprig } from '../flinders/leaves.js';
import { crowd } from '../flinders/crowd.js';
import { noise } from '../flinders/noise.js';
import { finds, places } from './plan.js';
import {
  creekLine,
  lagoon,
  lagoonAt,
  nearCreek,
  nearRiver,
  nearRoad,
  out,
  riverLine,
  sideLines,
  waterEdge,
} from './terrain.js';

const { sin, cos, hypot, max, min, PI, floor, sqrt } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
const grandfather = finds.find((f) => f.id === 'grandfather-boab').flag;

/** One boab: a swollen bottle of a trunk and a crown of short crooked branches. Radius 1 at the waist. */
function boab(seed, squat, detail) {
  const rnd = seeded(seed),
    wood = { p: [], n: [], uv: [], i: [] },
    tips = [];
  const h = squat ? 3.7 : 4.6 + 1.2 * rnd();
  const rings = [
    [-0.12, 1.3],
    [0.02, 1.16],
    [0.14, 1.04],
    [0.3, 1.03],
    [0.48, 1.0],
    [0.66, 0.88],
    [0.8, 0.68],
    [0.92, 0.47],
    [1, 0.3],
  ];
  const lean = V((rnd() - 0.5) * 0.5, 0, (rnd() - 0.5) * 0.5);
  const at = (t) => V(lean.x * t * t, h * t, lean.z * t * t);
  tube(
    rings.map(([t]) => at(t)),
    rings.map(([, r]) => r * (1 + 0.05 * (rnd() - 0.5))),
    detail ? 18 : 8,
    wood,
  );
  function limb(from, dir, length, r, depth) {
    const n = depth ? 3 : 5,
      d = dir.clone(),
      p = from.clone(),
      path = [from.clone()],
      radii = [r];
    for (let i = 1; i <= n; i++) {
      d.x += (rnd() - 0.5) * 0.75;
      d.y += (rnd() - 0.4) * 0.5;
      d.z += (rnd() - 0.5) * 0.75;
      d.normalize();
      p.addScaledVector(d, length / n);
      path.push(p.clone());
      radii.push(r * (1 - (0.8 * i) / n));
    }
    tube(path, radii, detail ? max(4, 7 - depth) : 3, wood);
    if (depth < 2)
      for (let k = 0; k < (depth ? 2 : 4); k++) {
        const j = min(n, 1 + floor(rnd() * n)),
          a = rnd() * 2 * PI;
        limb(
          path[j],
          d
            .clone()
            .add(V(cos(a), 0.35 * rnd(), sin(a)))
            .normalize(),
          length * (0.45 + 0.2 * rnd()),
          radii[j] * 0.62,
          depth + 1,
        );
      }
    if (depth) tips.push(path.at(-1));
  }
  const n = 6 + floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const a = (k * 2 * PI) / n + rnd() * 0.6,
      t = 0.78 + 0.2 * rnd();
    const r = t < 0.86 ? 0.5 : 0.28;
    limb(
      at(t).add(V(cos(a) * r, 0, sin(a) * r)),
      V(cos(a), 0.5 + 0.75 * rnd(), sin(a)).normalize(),
      2 + 1.3 * rnd(),
      0.2 + 0.07 * rnd(),
      0,
    );
  }
  return { wood: solidify(wood), tips, h };
}

/** A pleated fan with a split edge, for palms. A spray of long blades for pandanus. */
function frond(long) {
  const a = document.createElement('canvas');
  a.width = a.height = 256;
  const g = a.getContext('2d'),
    rnd = seeded(long ? 61 : 67);
  g.lineCap = 'round';
  const n = long ? 24 : 40;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      angle = long ? -PI / 2 + (t - 0.5) * 2.5 : -PI / 2 + (t - 0.5) * 4.3;
    const l = (long ? 0.42 + 0.12 * rnd() : 0.4 + 0.07 * sin(t * PI)) * 256,
      v = 120 + 90 * rnd();
    g.strokeStyle = `rgb(${v * 0.9},${v},${v * 0.66})`;
    const x = 128,
      y = long ? 236 : 150;
    for (let k = 0; k < 7; k++) {
      const u = k / 7,
        w = (long ? 8 : 10) * (1 - u) + 1.2;
      g.lineWidth = w;
      const droop = long ? 46 * u * u : 16 * u * u;
      g.beginPath();
      g.moveTo(x + l * u * cos(angle), y + l * (long ? 1.6 : 1) * u * sin(angle) + droop);
      const q = (k + 1) / 7;
      g.lineTo(x + l * q * cos(angle), y + l * (long ? 1.6 : 1) * q * sin(angle) + (long ? 46 : 16) * q * q);
      g.stroke();
    }
  }
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Leaf cards set round a crown at (0, 0, 0), each leaning out by its own pitch. */
function crownOf(count, size, seed, pitch, drop) {
  const rnd = seeded(seed),
    parts = [];
  for (let i = 0; i < count; i++) {
    const a = i * 2.39996,
      k = i / count,
      lift = pitch[0] + (pitch[1] - pitch[0]) * k;
    const s = size * (0.85 + 0.3 * rnd()),
      g = new T.PlaneGeometry(s, s, 1, 2);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const y = p.getY(j) + s * 0.5;
      p.setXYZ(j, p.getX(j), y, -0.28 * s * (y / s) ** 2);
    }
    g.rotateZ((rnd() - 0.5) * 0.5)
      .rotateX(PI / 2 - lift)
      .rotateY(a);
    g.translate(0, -drop * k, 0);
    const b = new Float32Array(p.count * 4),
      n = V(0, 0, 0);
    for (let j = 0; j < p.count; j++) {
      n.set(p.getX(j), p.getY(j) + 0.7, p.getZ(j))
        .normalize()
        .toArray(b, 4 * j);
      b[4 * j + 3] = min(1, 0.35 + hypot(p.getX(j), p.getZ(j)) * 0.7);
    }
    g.setAttribute('bulge', new T.BufferAttribute(b, 4));
    parts.push(g);
  }
  return mergeGeometries(parts);
}

export function trees(scene, obstacles, land, rocks, phone) {
  const rnd = seeded(7331),
    updates = [],
    list = [];
  const spaced = (x, s, gap) => list.every((t) => hypot(t.x - x, t.s - s) > gap * (t.wide ?? 1));
  const clear = (x, s, gap) =>
    places.every(
      (p) => hypot(p.x - x, p.s - s) > 13 && (!p.flag || hypot(p.flag[0] - x, p.flag[1] - s) > 6),
    ) &&
    // Keep the view open from the camp to the water and the cliffs.
    !(x > 40 && x < 116 && Math.abs(s + 44 - (x - 116) * -0.1) < 15) &&
    (nearRoad(x, s)?.d ?? 9) > gap &&
    !land.core(x, s) &&
    rocks.every((b) => hypot(b.x - x, b.s - s) > b.r + 0.9);

  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = V(0, 1, 0),
    colour = new T.Color(),
    barkMap = bark();
  const solid = (x, y, s, r, h) =>
    obstacles.push({
      tree: true,
      x,
      s,
      r,
      foot: V(x, y - 0.4, -s),
      knee: V(x, y + h * 0.5, -s),
      fork: V(x, y + h, -s),
      tie: V(x, y + 0.95, -s),
    });

  // Boabs, spread out over the red ground. The biggest stands alone on the southern rise.
  const boabs = [{ x: grandfather[0] - 5.4, s: grandfather[1] - 4.6, girth: 3.1, kind: 0 }];
  for (const [x, s, girth] of [
    [126, -24, 1.55],
    [92, -72, 1.25],
    [66, 26, 1.4],
    [-78, 24, 1.5],
    [-164, 40, 1.8],
    [-140, 2, 1.2],
    [-62, -108, 1.35],
    [50, 150, 1.1],
  ])
    boabs.push({ x, s, girth, kind: 1 + (boabs.length % 3) });
  for (let i = 0; i < 900 && boabs.length < 34; i++) {
    const a = rnd() * 2 * PI,
      d = 40 + 170 * sqrt(rnd()),
      x = d * sin(a),
      s = d * cos(a);
    if (out(x, s) > 204 || waterEdge(x, s) < 9 || land.upright(x, s) < 0.93 || !clear(x, s, 5)) continue;
    if (boabs.some((b) => hypot(b.x - x, b.s - s) < 21)) continue;
    boabs.push({ x, s, girth: 0.65 + 0.9 * rnd() ** 1.5, kind: 1 + floor(rnd() * 3) });
  }
  const boabWood = new T.MeshLambertMaterial({ name: 'bark', map: barkMap }),
    green = foliage('canopy', sprig(true), { sway: 0.02, alpha: 0.42, glow: 0.3 });
  const kinds = [0, 1, 2, 3].map((k) => [
    boab(900 + 37 * k, k === 0, true),
    boab(900 + 37 * k, k === 0, false),
  ]);
  const sprigs = [];
  kinds.forEach(([full, plain], k) => {
    const group = boabs.filter((b) => b.kind === k);
    if (!group.length) return;
    const mesh = new T.InstancedMesh(full.wood, boabWood, group.length);
    group.forEach((b, j) => {
      const y = land.height(b.x, b.s),
        tall = k === 0 ? 0.86 : 0.8 + 0.25 * rnd();
      q.setFromAxisAngle(up, rnd() * 2 * PI);
      m.compose(V(b.x, y - 0.1, -b.s), q, V(b.girth, b.girth * tall, b.girth));
      mesh.setMatrixAt(j, m);
      mesh.setColorAt(
        j,
        colour.setHex([0xb49c8c, 0xa8968a, 0xc0a590][floor(rnd() * 3)]).multiplyScalar(0.9 + 0.2 * rnd()),
      );
      solid(b.x, y, b.s, b.girth * 1.02, full.h * b.girth * tall * 0.8);
      list.push({ x: b.x, s: b.s, wide: max(1, b.girth) });
      // Only a few leaves are left this far into the dry.
      for (const t of full.tips)
        if (rnd() < 0.62)
          sprigs.push({ p: t.clone().applyMatrix4(m), size: (0.75 + 0.7 * rnd()) * min(1.5, b.girth) });
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    updates.push(
      crowd(mesh, [
        [full.wood, 7],
        [plain.wood, Infinity],
      ]),
    );
  });
  const tuft = clump(
    [
      [0, 0, 0, 1],
      [0.1, 0.1, 0.1, 0.9],
      [-0.1, 0.12, 0, 0.9],
    ],
    V(0, -0.2, 0),
    12,
  );
  const spread = (geometry, material, group, set, name) => {
    const cells = new Map();
    for (const t of group) {
      const key = floor(t.x / 60) + ',' + floor(t.s / 60);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(t);
    }
    for (const cell of cells.values()) {
      const mesh = new T.InstancedMesh(geometry, material, cell.length);
      cell.forEach((t, j) => {
        set(t);
        mesh.setMatrixAt(j, m);
        mesh.setColorAt(j, colour);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      mesh.name = name;
      scene.add(mesh);
    }
  };
  green.defines = { WHOLE: 1 };
  spread(
    tuft,
    green,
    sprigs.map((t) => ({ ...t, x: t.p.x, s: -t.p.z, turn: rnd() * 6.28, tone: rnd() })),
    (t) => {
      m.compose(t.p, q.setFromAxisAngle(up, t.turn), V(t.size, t.size * 0.8, t.size));
      colour
        .setHex([0x9fb45c, 0xb7bd62, 0x86a052][floor(t.tone * 3)])
        .multiplyScalar(0.85 + 0.3 * ((t.tone * 13) % 1));
    },
    'boab leaves',
  );

  // River gums and paperbarks lean over every bank, with gaps to drive and see through.
  const banks = [
    ...riverLine.filter((p) => Math.abs(p.s) < 205),
    ...sideLines.flat(),
    ...creekLine.filter((p) => p.l > 92),
  ];
  const gum = [];
  for (let i = 0; i < 6000 && gum.length < (phone ? 60 : 88); i++) {
    const p = banks[floor(rnd() * banks.length)],
      a = rnd() * 2 * PI,
      d = 6 + 46 * rnd(),
      x = p.x + d * cos(a),
      s = p.s + d * sin(a);
    const edge = waterEdge(x, s);
    if (edge < 2.4 || edge > 13 || out(x, s) > 208 || !spaced(x, s, 9) || !clear(x, s, 4.5)) continue;
    // They stand in groups.
    if (noise(x / 26 + 9, s / 26) < -0.08) continue;
    gum.push({ x, s, size: 0.6 + 0.5 * rnd() });
    list.push(gum.at(-1));
  }
  for (let i = 0; i < 900 && gum.length < (phone ? 74 : 106); i++) {
    const a = rnd() * 2 * PI,
      k = lagoonAt(lagoon.x + 44 * cos(a), lagoon.s + 30 * sin(a)),
      d = 1.02 + 0.3 * rnd(),
      x = lagoon.x + (44 * cos(a) * d) / max(0.7, k / 1.2),
      s = lagoon.s + (30 * sin(a) * d) / max(0.7, k / 1.2);
    if (lagoonAt(x, s) < 1.13 || !spaced(x, s, 7) || !clear(x, s, 4.5)) continue;
    gum.push({ x, s, size: 0.5 + 0.35 * rnd() });
    list.push(gum.at(-1));
  }
  grove(scene, obstacles, land, gum, {
    variants: gums(phone),
    rnd,
    wood: boabWood,
    phone,
    updates,
    trunk: 0xfffaf0,
    hues: [0x9dba6a, 0xb2c678, 0x8bab60, 0xc3cb82],
  });

  // Palms fill the gorge. Pandanus grows with its feet in the water.
  const palms = [],
    pandanus = [];
  for (let i = 0; i < 5000 && palms.length < (phone ? 50 : 84); i++) {
    const p = creekLine[floor(rnd() * creekLine.length)],
      a = rnd() * 2 * PI,
      d = 3 + 12 * rnd(),
      x = p.x + d * cos(a),
      s = p.s + d * sin(a);
    const hit = nearCreek(x, s);
    if (p.l > 112 || !hit || hit.d < (hit.l < 22 ? 9.5 : 5.2) || hit.d > 11 || land.upright(x, s) < 0.8)
      continue;
    if (
      !palms.every((t) => hypot(t.x - x, t.s - s) > 2.1) ||
      !places.every((o) => hypot(o.x - x, o.s - s) > 7)
    )
      continue;
    if (rocks.some((b) => hypot(b.x - x, b.s - s) < b.r + 0.4)) continue;
    palms.push({ x, s, h: 4.5 + 6.5 * rnd(), lean: (rnd() - 0.5) * 0.16, turn: rnd() * 6.28, tone: rnd() });
  }
  for (let i = 0; i < 9000 && pandanus.length < (phone ? 70 : 150); i++) {
    const p = banks[floor(rnd() * banks.length)],
      a = rnd() * 2 * PI,
      d = 4 + 42 * rnd(),
      x = p.x + d * cos(a),
      s = p.s + d * sin(a);
    const edge = waterEdge(x, s);
    if (edge < 0.4 || edge > 4.2 || out(x, s) > 205 || land.core(x, s) || !clear(x, s, 4)) continue;
    if (
      noise(x / 14 + 3, s / 14) < 0.05 ||
      !pandanus.every((t) => hypot(t.x - x, t.s - s) > 2.4) ||
      !spaced(x, s, 2.6)
    )
      continue;
    pandanus.push({ x, s, h: 1.5 + 2.4 * rnd(), lean: (rnd() - 0.5) * 0.5, turn: rnd() * 6.28, tone: rnd() });
  }
  const trunk = new T.CylinderGeometry(0.72, 1, 1, 7, 3, true).translate(0, 0.5, 0);
  const tops = [
    [
      palms,
      crownOf(phone ? 14 : 22, 1.75, 5, [1.25, -0.75], 0.5),
      frond(false),
      0.17,
      [0x86a84e, 0x9ab658, 0x749848],
      1,
    ],
    [
      pandanus,
      crownOf(phone ? 12 : 18, 1.7, 9, [1.3, -0.25], 0.25),
      frond(true),
      0.1,
      [0x7f9c4a, 0x93a854, 0x6e8c46],
      0.95,
    ],
  ];
  for (const [group, crown, map, girth, tints, size] of tops) {
    const leaves = foliage('canopy', map, { sway: 0.02, alpha: 0.4, glow: 0.4 });
    leaves.defines = { WHOLE: 1 };
    const tilt = new T.Quaternion(),
      side = V(1, 0, 0);
    const stand = (t) => {
      t.y ??= land.height(t.x, t.s) - 0.2;
      q.setFromAxisAngle(up, t.turn).multiply(tilt.setFromAxisAngle(side, t.lean));
    };
    spread(
      crown,
      leaves,
      group,
      (t) => {
        stand(t);
        const k = size * (0.85 + 0.35 * ((t.tone * 7) % 1));
        m.compose(
          V(0, t.h, 0)
            .applyQuaternion(q)
            .add(V(t.x, t.y, -t.s)),
          q,
          V(k, k, k),
        );
        colour.setHex(tints[floor(t.tone * 3)]).multiplyScalar(0.9 + 0.3 * ((t.tone * 13) % 1));
      },
      'fronds',
    );
    spread(
      trunk,
      boabWood,
      group,
      (t) => {
        stand(t);
        m.compose(V(t.x, t.y, -t.s), q, V(girth, t.h, girth));
        colour.setHex(0x8f7d6c).multiplyScalar(0.8 + 0.3 * t.tone);
      },
      'stems',
    );
    for (const t of group) if (t.h > 2.2) solid(t.x, t.y, t.s, girth * 0.95, min(3.4, t.h));
    list.push(...group);
  }

  // Low woodland out to the foot of the ranges, and thin scrub on the scree.
  const cards = [];
  for (let i = 0; i < 20; i++) {
    const t = i / 20,
      a = i * 2.4,
      r = 1.5 * sqrt(sin(PI * min(1, 0.15 + 0.8 * t)));
    cards.push([r * cos(a), 2.5 + 2.1 * t, r * sin(a), 1.7 - 0.4 * t]);
  }
  const scrub = foliage('canopy', sprig(true), { sway: 0.012, alpha: 0.36, glow: 0.2 });
  scrub.defines = { WHOLE: 1 };
  const far = [];
  for (let i = 0; i < 16000 && far.length < (phone ? 700 : 1500); i++) {
    const a = rnd() * 2 * PI,
      d = 90 + 400 * rnd() ** 1.25,
      x = d * sin(a),
      s = d * cos(a);
    const r = out(x, s),
      inside = r < 206;
    if (inside && (rnd() < 0.72 || r < 120 || !clear(x, s, 4.4) || !spaced(x, s, 7))) continue;
    if (
      (nearRiver(x, s)?.d ?? 99) < (inside ? 50 : 34) ||
      waterEdge(x, s) < 9 ||
      (nearCreek(x, s)?.d ?? 99) < 26
    )
      continue;
    if (
      land.upright(x, s) < 0.72 ||
      noise(x / 41, s / 41) + 0.4 * noise(x / 12, s / 12) < (inside ? 0 : -0.25)
    )
      continue;
    const size = (inside ? 0.7 : 0.85) + 0.6 * rnd(),
      y = land.height(x, s) - 0.15;
    if (inside) {
      list.push({ x, s });
      solid(x, y, s, 0.12 * size, 2.6 * size);
    }
    far.push({ x, y, s, size, turn: rnd() * 6.28, tone: rnd(), wide: 0.9 + 0.35 * rnd() });
  }
  const place = (t) =>
    m.compose(V(t.x, t.y, -t.s), q.setFromAxisAngle(up, t.turn), V(t.size * t.wide, t.size, t.size * t.wide));
  const stem = new T.CylinderGeometry(0.06, 0.13, 3.4, 5, 1, true).translate(0, 1.4, 0);
  const crown = clump(cards, V(0, 3, 0), 8);
  const wide = far.map((t) => t);
  spread(
    crown,
    scrub,
    wide,
    (t) => {
      place(t);
      colour
        .setHex([0x92a05a, 0xa5a964, 0x7f9250][floor(t.tone * 3)])
        .multiplyScalar(0.85 + 0.35 * ((t.tone * 13) % 1));
    },
    'woodland',
  );
  spread(
    stem,
    boabWood,
    far.filter((t) => hypot(t.x, t.s) < 260),
    (t) => {
      place(t);
      colour.setHex(0x9a8878);
    },
    'stems',
  );
  return { list, updates, boabs };
}
