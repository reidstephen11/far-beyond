import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { barkByLength, barkPicture, softLeaves } from '../crossing/leafPicture.js';
import { branchShape, leafSpray } from '../crossing/treeShapes.js';
import { treeRoots } from '../crossing/roots.js';
import { frond, sedge } from '../tasmania/forest.js';
import { light } from '../forest/floor.js';
import { ramp } from '../expeditions/profile.js';
import { planting } from '../smoko/plants.js';
import { cut, end, line, section, stages, width } from './route.js';

const { sin, cos, abs, min, max, sqrt, PI } = Math;
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);

/** The round skirt of a grass tree: hundreds of thin leaves, stiff at the top and hanging below. */
export function skirt(few = light()) {
  const rnd = stream(7411),
    p = [],
    n = [],
    c = [],
    index = [],
    count = few ? 70 : 170;
  for (let i = 0; i < count; i++) {
    const up = 1 - (1.75 * (i + 0.5)) / count,
      flat = sqrt(1 - up * up),
      a = i * 2.39996 + 0.5 * rnd();
    const out = V(cos(a) * flat, up, sin(a) * flat),
      side = V(-sin(a), 0, cos(a)).multiplyScalar((few ? 0.018 : 0.009) + 0.004 * rnd());
    const long = 0.82 + 0.25 * rnd(),
      mid = out
        .clone()
        .multiplyScalar(0.55 * long)
        .add(V(0, 0.05, 0)),
      tip = out
        .clone()
        .multiplyScalar(long)
        .add(V(0, -0.24 * flat, 0));
    const k = p.length / 3;
    p.push(...V(0, 0, 0).sub(side), ...side, ...mid.clone().add(side), ...mid.clone().sub(side), ...tip);
    const normal = out
      .clone()
      .add(V(0, 0.6, 0))
      .normalize();
    for (let j = 0; j < 5; j++) n.push(...normal);
    const shade = 0.55 + 0.45 * ramp(-0.6, 0.6, up),
      dead = up < -0.3 ? 1 : 0;
    for (const t of [0.35, 0.35, 0.8, 0.8, 1.15])
      c.push(t * shade * (1 + 0.6 * dead), t * shade * (1 + 0.12 * dead), t * shade * (1 - 0.1 * dead));
    index.push(k, k + 1, k + 2, k, k + 2, k + 3, k + 3, k + 2, k + 4);
  }
  // A tufted heart keeps the crown visible from further off, where the leaves are finer than a pixel.
  // Its points come straight from the centre, like the leaves.
  for (let i = 0; i < 90; i++) {
    const up = 1 - (1.65 * (i + 0.5)) / 90,
      flat = sqrt(1 - up * up),
      a = i * 2.39996;
    const out = V(cos(a) * flat, up, sin(a) * flat),
      side = V(-sin(a), 0, cos(a)),
      over = V().crossVectors(side, out),
      k = p.length / 3,
      shade = 0.3 + 0.34 * ramp(-0.4, 0.6, up);
    for (let j = 0; j < 3; j++) {
      const b = 2.1 * j;
      p.push(
        ...out
          .clone()
          .multiplyScalar(0.28)
          .addScaledVector(side, 0.09 * cos(b))
          .addScaledVector(over, 0.09 * sin(b)),
      );
    }
    p.push(...out.clone().multiplyScalar(0.62 + 0.16 * rnd()));
    for (let j = 0; j < 4; j++) n.push(...out);
    for (const t of [0.7, 0.7, 0.7, 1.3]) c.push(t * shade, t * shade, t * shade);
    index.push(k, k + 1, k + 3, k + 1, k + 2, k + 3, k + 2, k, k + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.setIndex(index);
  if (!few) g.userData.simple = skirt(true);
  return g;
}

/** Ironbark, spotted gum and hoop pine, rainforest in the gully and grass trees on the dry tops. */
export function bush(scene, obstacles, canopy, height, smooth) {
  const rnd = stream(3329),
    plot = planting(scene);
  const pale = barkByLength(new T.MeshLambertMaterial({ name: 'bark', map: smooth })),
    roughMap = barkPicture(),
    rough = barkByLength(new T.MeshLambertMaterial({ name: 'bark', map: roughMap }));
  const branch = branchShape(0.66),
    pole = branchShape(0.82, true);
  const wood = plot.kind(branch, rough, true, 175),
    trunk = plot.kind(pole, rough, true, 175),
    smoothWood = plot.kind(branch, pale, true, 175),
    smoothTrunk = plot.kind(pole, pale, true, 175);
  const leaf = plot.kind(
    leafSpray(),
    softLeaves(
      new T.MeshLambertMaterial({ name: 'canopy', map: canopy(), alphaTest: 0.42, side: T.DoubleSide }),
    ),
    true,
    175,
  );
  const [frondShape, frondLeaf] = frond(),
    [grassShape, grassLeaf] = sedge();
  const fern = plot.kind(frondShape, frondLeaf, true, 90),
    grass = plot.kind(grassShape, grassLeaf, false, 78),
    spikes = plot.kind(
      skirt(),
      new T.MeshLambertMaterial({ name: 'grass tree', vertexColors: true, side: T.DoubleSide }),
      true,
      130,
    );
  const up = V(0, 1, 0),
    dir = V(0, 0, 0),
    q = new T.Quaternion(),
    e = new T.Euler(),
    tone = new T.Color();
  const rot = (a, b, c) => q.setFromEuler(e.set(a, b, c, 'YXZ'));
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  function limb(a, b, r, colour, kind = wood) {
    dir.subVectors(b, a);
    const length = dir.length();
    kind.add(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      (a.z + b.z) / 2,
      r,
      length + r * 0.9,
      r,
      colour,
      q.setFromUnitVectors(up, dir.normalize()),
    );
  }
  function spray(at, w, colour, turn, pitch = 0, flat = 0.76) {
    leaf.add(at.x, at.y, at.z, w, w * flat, w, colour, rot(pitch + 0.8 * (rnd() - 0.5), turn, rnd() - 0.5));
  }
  const rooted = [];
  // The line of sight from the driver to the winch tie follows the lower trunk.
  function anchor(x, s, r, foot, knee, fork) {
    if (abs(x - line(s)) > 26) return;
    const tie = foot.clone().lerp(knee, min(1, 1.15 / max(1.15, knee.y - foot.y)));
    obstacles.push({ x, s, tree: true, r, tie, foot, knee, fork });
  }

  // Nothing holds on to the steepest parts of the canyon's sides. Move those trees up to gentler ground.
  const settle = (x, s) => {
    const side = x < line(s) ? -0.5 : 0.5;
    if (s > 138 && s < 200)
      for (let i = 0; i < 24 && abs(height(x + 0.4, s) - height(x - 0.4, s)) > 0.62; i++) x += side;
    return x;
  };
  // On a steep side, set the foot below the downhill edge of the trunk.
  const footing = (x, s) => min(height(x - 0.35, s), height(x, s), height(x + 0.35, s)) - 0.35;
  // Ironbarks are straight, black and furrowed. Spotted gums are smooth, cream and grey.
  function gum(x, s, h, spotted, high = 0.5) {
    const y = footing(x, s),
      r = h * 0.0105 + 0.05,
      foot = V(x, y, -s),
      lean = V((rnd() - 0.5) * 0.12 * h, 0, (rnd() - 0.5) * 0.12 * h);
    const knee = foot.clone().add(V(lean.x * 0.3, h * high * 0.5, lean.z * 0.3)),
      fork = foot.clone().add(V(lean.x, h * high, lean.z)),
      top = foot.clone().add(V(lean.x * 1.5, h * 0.8, lean.z * 1.5));
    const bark = tone
      .setHex(spotted ? pick([0xefe6d4, 0xddd4c0, 0xe8d6bd]) : pick([0x675a51, 0x75645a, 0x584d47]))
      .multiplyScalar(0.8 + 0.3 * rnd())
      .clone();
    const stem = spotted ? smoothTrunk : trunk,
      arm = spotted ? smoothWood : wood;
    limb(foot, knee, r * 1.12, bark, stem);
    limb(knee, fork, r * 0.92, bark, stem);
    limb(fork, top, r * 0.7, bark, arm);
    const green = new T.Color(
      spotted ? pick([0x6f8a50, 0x7f9557, 0x66814f]) : pick([0x748a63, 0x83926a, 0x68805f]),
    );
    const n = 6;
    for (let i = 0; i < n; i++) {
      const t = i * 2.4 + x,
        f = i / (n - 1),
        from = fork.clone().lerp(top, f * 0.95),
        reach = h * (0.21 - 0.08 * f) * (0.75 + 0.5 * rnd());
      const tip = from.clone().add(V(cos(t) * reach, reach * (0.45 + 0.45 * rnd()), sin(t) * reach));
      limb(from, tip, r * 0.32, bark, arm);
      const w = h * (0.2 + 0.06 * rnd());
      spray(tip, w, tone.copy(green).multiplyScalar(0.85 + 0.35 * rnd()), t);
      spray(
        tip.clone().add(V(-0.3 * reach * cos(t), 0.22 * w, -0.3 * reach * sin(t))),
        w * 0.9,
        tone.copy(green).multiplyScalar(0.85 + 0.35 * rnd()),
        t + 1.5,
      );
    }
    anchor(x, s, r * 1.05, foot, knee, fork);
    if (abs(x - line(s)) < 20 && (s < 138 || s > 200))
      rooted.push({ x, s, foot, knee, girth: r * 1.12, bark });
  }

  // Hoop pine: a dead straight trunk with whorls of branches, tufted at their ends.
  function hoopPine(x, s, h) {
    const y = footing(x, s),
      r = h * 0.0125 + 0.07,
      foot = V(x, y, -s),
      top = foot.clone().add(V(0.02 * h * sin(x), h, 0.02 * h * cos(s)));
    const bark = tone
        .setHex(0x6e5747)
        .multiplyScalar(0.85 + 0.3 * rnd())
        .clone(),
      knee = foot.clone().lerp(top, 0.3),
      fork = foot.clone().lerp(top, 0.62);
    limb(foot, knee, r * 1.1, bark, trunk);
    limb(knee, fork, r * 0.88, bark, trunk);
    limb(fork, top, r * 0.6, bark);
    const green = new T.Color(pick([0x36543a, 0x3d5c38, 0x2f4c37]));
    for (let k = 0, f = 0.3; f < 0.99; k++, f += 0.105) {
      const at = foot.clone().lerp(top, f),
        reach = h * 0.2 * (1.12 - f) ** 0.75;
      for (let i = 0; i < 4; i++) {
        const a = k * 0.8 + (i * PI) / 2 + 0.3 * rnd(),
          tip = at.clone().add(V(cos(a) * reach, reach * (0.1 + 0.2 * rnd()), sin(a) * reach));
        limb(at, tip, r * 0.2, bark);
        spray(tip, reach * 0.95, tone.copy(green).multiplyScalar(0.85 + 0.45 * rnd()), a, 0.25, 0.6);
      }
    }
    spray(top, h * 0.09, green, 0);
    anchor(x, s, r * 1.05, foot, knee, fork);
    if (abs(x - line(s)) < 20 && (s < 138 || s > 200))
      rooted.push({ x, s, foot, knee, girth: r * 1.1, bark });
  }

  function shrub(x, s, h) {
    const y = height(x, s) - 0.1,
      foot = V(x, y, -s),
      green = new T.Color(pick([0x6f8f4a, 0x7f9a55, 0x5f8045, 0x8a9c5e])),
      bark = tone.setHex(0x6a5545).clone();
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + x,
        out = (i ? 0.42 : 0) * h * (0.8 + 0.4 * rnd()),
        tip = foot.clone().add(V(cos(a) * out, h * (0.45 + 0.4 * rnd()), sin(a) * out));
      if (i < 4) limb(foot, tip, 0.03 + 0.008 * h, bark);
      spray(tip, h * 0.72, tone.copy(green).multiplyScalar(0.8 + 0.45 * rnd()), a, 0.2, 0.85);
    }
  }

  // Piccabeen palms and tree ferns share one frond, long and arching or short and flat.
  function palm(x, s, h, tall) {
    const y = height(x, s) - 0.15,
      foot = V(x, y, -s),
      head = V(x + 0.05 * h * sin(3 * s), y + h, -s + 0.05 * h * cos(2 * x)),
      r = tall ? 0.1 + 0.006 * h : 0.15 + 0.02 * h;
    limb(foot, head, r, tone.setHex(tall ? 0x9a9484 : 0x4a3527).clone(), tall ? smoothTrunk : wood);
    if (tall)
      limb(
        head.clone().add(V(0, -0.15, 0)),
        head.clone().add(V(0, 0.95, 0)),
        r * 0.95,
        tone.setHex(0x7d9a4c).clone(),
        smoothWood,
      );
    const n = tall ? 10 : 13,
      spin = rnd() * 6,
      hub = tall ? head.y + 0.8 : head.y;
    for (let i = 0; i < n; i++) {
      const w = (tall ? 2.3 : 1.5) + 0.7 * rnd(),
        a = spin + (i / n) * 2 * PI;
      tone.setHex([0x4f7f3b, 0x5f9143, 0x457536, 0x769e48][i % 4]).multiplyScalar(0.8 + 0.4 * rnd());
      fern.add(
        head.x,
        hub,
        head.z,
        w * 1.35,
        w * 0.85,
        w,
        tone,
        rot(0.35 * (tall ? 1 : 0.3) - 0.5 * rnd(), a, 0.2 * (rnd() - 0.5)),
      );
    }
    if (abs(x - line(s)) < 9)
      obstacles.push({
        tree: true,
        x,
        s,
        r: r * 1.05,
        foot,
        knee: foot.clone().lerp(head, 0.6),
        fork: head,
        tie: foot.clone().lerp(head, min(0.5, 1.1 / h)),
      });
  }

  // Grass trees: a black, fire-scarred trunk, a round skirt and often a tall flower spike.
  function grassTree(x, s, h) {
    const y = height(x, s) - 0.12,
      heads = h > 1.5 && rnd() < 0.35 ? 2 : 1,
      foot = V(x, y, -s),
      black = tone
        .setHex(0x3a302b)
        .multiplyScalar(0.8 + 0.5 * rnd())
        .clone();
    const crown = (at, size) => {
      tone.setHex(pick([0x9aa65c, 0x8b9b57, 0xa8ad66])).multiplyScalar(0.95 + 0.3 * rnd());
      spikes.add(at.x, at.y, at.z, size, size, size, tone, rot(0, rnd() * 6, 0));
      if (rnd() < 0.5) {
        const tip = at.clone().add(V(0.12 * (rnd() - 0.5), 1.1 + 1.1 * rnd(), 0.12 * (rnd() - 0.5)));
        limb(at, tip, 0.022, tone.setHex(0x8d7a55).clone());
        limb(at.clone().lerp(tip, 0.42), tip, 0.036, tone.setHex(0x5b4632).clone());
      }
    };
    if (heads === 1) {
      const top = V(x + 0.12 * h * sin(s), y + h, -s + 0.12 * h * cos(3 * x));
      limb(foot, top, 0.13 + 0.02 * h, black, trunk);
      crown(top, 0.85 + 0.3 * rnd());
    } else {
      const split = foot.clone().add(V(0, h * 0.5, 0)),
        a = rnd() * 6;
      limb(foot, split, 0.17, black, trunk);
      for (const k of [0, PI]) {
        const top = split.clone().add(V(0.4 * cos(a + k), h * (0.4 + 0.15 * rnd()), 0.4 * sin(a + k)));
        limb(split, top, 0.12, black, trunk);
        crown(top, 0.75 + 0.2 * rnd());
      }
    }
    if (abs(x - line(s)) < 9 && h > 0.6)
      obstacles.push({
        tree: true,
        x,
        s,
        r: 0.15 + 0.02 * h,
        foot,
        knee: foot.clone().add(V(0, h * 0.5, 0)),
        fork: foot.clone().add(V(0.05, h, 0)),
        tie: foot.clone().add(V(0, min(0.8, h * 0.6), 0)),
      });
  }

  const clear = (s, u) => {
    const { edge, wet, bed } = section(s)(u);
    return !wet && bed > 6.8 && edge > 0 ? edge : -1;
  };
  const jungle = (s) => ramp(188, 222, s) * (1 - ramp(286, 312, s));
  // Keep the views from the ridge, the slide and the top of Telecom Hill open.
  const view = (s, u) =>
    (s > 420 && s < 480 && abs(u) < 11) ||
    (s > 484 && s < 530 && abs(u) < 6) ||
    (s > 536 && s < 596 && abs(u) < 10.5) ||
    (s >= 596 && s < 648 && abs(u) < 5.5) ||
    (s > 640 && abs(u) < 17);
  for (let i = 0; i < 1950; i++) {
    const s = -50 + (end + 105) * rnd(),
      u = (rnd() - 0.5) * 156,
      wild = jungle(s),
      a = rnd(),
      b = rnd(),
      h = rnd();
    if (clear(s, u) < 2.8 || view(s, u)) continue;
    // The dry tops are more open than the gullies.
    if (rnd() < 0.3 * ramp(400, 440, s)) continue;
    const x = settle(line(s) + u, s);
    if (a < 0.02 + 0.32 * wild) hoopPine(x, s, 15 + 11 * h);
    else gum(x, s, 13 + 9 * h, b < 0.35, 0.52 + 0.1 * h);
  }
  // Trees within reach of the winch on every pitch.
  for (const side of [-1, 1])
    for (let s = 3 + 3 * rnd(); s < 652; s += 7 + 5 * rnd()) {
      const spread = s > 556 && s < 650 ? 1.6 : 1.4,
        u = side * (width(s) + spread + 1.2 * rnd()),
        b = rnd(),
        h = rnd();
      // Camp Road's trees stand on top of its banks.
      const top = s > 312 && s < 394 ? side * 1.1 : s > 556 && s < 612 ? side * 1.6 : 0;
      if (clear(s, u + top) < 1.1 || (s > 138 && s < 198 && rnd() < 0.4)) continue;
      if (stages.some(({ stop }) => abs(s - stop - 12) < 2.8 || abs(s - stop + 12) < 2.8)) continue;
      if (s > end - 12) continue;
      gum(settle(line(s) + u + top, s), s, 11 + 7 * h, b < 0.35, 0.55);
    }
  scene.add(...treeRoots(rooted, roughMap, (x, s) => clear(s, x - line(s)) > 0.3, [], height));

  for (let i = 0; i < 420; i++) {
    const s = 186 + 122 * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (3.8 + 24 * rnd() ** 1.4),
      tall = rnd() < 0.5,
      h = rnd();
    if (clear(s, u) < 1.5 || rnd() > jungle(s)) continue;
    palm(line(s) + u, s, tall ? 4.5 + 6 * h : 0.7 + 2.2 * h, tall);
  }
  // Bottlebrush crowds the creek, and lower bushes the canyon's sides.
  for (let i = 0; i < 260; i++) {
    const s = -20 + 222 * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (4.4 + 17 * rnd()),
      h = 1.1 + 1.9 * rnd(),
      { bed } = section(s)(u);
    if (clear(s, u) < 1.9 || (bed > 15 && rnd() < 0.6)) continue;
    shrub(line(s) + u, s, bed < 15 ? h : 0.7 * h);
  }
  // Vines hang between the trunks over The Scrub, above the height of a truck.
  for (let i = 0; i < 46; i++) {
    const s = 214 + 78 * rnd(),
      u = -9 + 18 * rnd(),
      x = line(s) + u,
      y = height(x, s) + 6.5 + 3 * rnd(),
      a = rnd() * 6,
      long = 3 + 4 * rnd(),
      sag = abs(u) < 4 ? 1.1 : 2 + 1.6 * rnd();
    const brown = tone
      .setHex(0x5a4734)
      .multiplyScalar(0.8 + 0.5 * rnd())
      .clone();
    let last;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6 - 0.5,
        p = V(x + long * t * cos(a), y - sag * (1 - 4 * t * t), -s + long * t * sin(a));
      if (last) limb(last, p, 0.028, brown);
      last = p;
    }
  }
  for (let i = 0; i < 1000; i++) {
    const s = i % 4 ? 186 + 124 * rnd() : -20 + 220 * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (2.6 + 12 * rnd() ** 1.5),
      size = 0.4 + 0.6 * rnd();
    if (clear(s, u) < 0.6 || (i % 4 && rnd() > jungle(s))) continue;
    const x = line(s) + u,
      y = height(x, s) - 0.04,
      spin = rnd() * 6;
    for (let k = 0; k < 6; k++) {
      tone.setHex([0x4f7d38, 0x6b943f, 0x426d34, 0x7f9a46][k % 4]).multiplyScalar(0.75 + 0.45 * rnd());
      fern.add(x, y, -s, size * 1.4, size, size, tone, rot(-0.45 * rnd(), spin + k * 1.05, 0));
    }
  }
  // Grass trees thicken from the top of Camp Road onwards.
  for (let i = 0; i < 620; i++) {
    const s = 330 + (end + 35 - 330) * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (width(s) + 0.9 + 22 * rnd() ** 1.7),
      h = 0.25 + 2.5 * rnd() ** 1.9;
    if (clear(s, u) < 0.95 || rnd() > ramp(330, 420, s)) continue;
    if ((s > 392 && s < 424 && abs(u) < 6.5) || (s > 496 && rnd() < 0.8)) continue;
    if (stages.some(({ stop }) => abs(s - stop) < 14 && abs(u) < 6.2) || (s > end - 14 && abs(u) < 12))
      continue;
    grassTree(line(s) + u, s, h);
  }
  for (let i = 0; i < 21000; i++) {
    const s = -26 + (end + 60) * rnd(),
      // The creek banks and the tops of the Camp Road cutting stay green.
      dry = ramp(290, 400, s) * (1 - 0.8 * ramp(300, 318, s) * (1 - ramp(384, 402, s)));
    const u = (rnd() < 0.5 ? -1 : 1) * (width(s) + 0.15 + (9 + 6 * dry) * rnd() ** 1.9);
    const { edge, wet, bed } = section(s)(u);
    if (
      wet ||
      bed < 6.4 ||
      edge < 0.12 + 0.3 * rnd() ||
      (edge < 1.5 && cut(u < 0 ? -1 : 1, edge + 0.25, s) > 0.25) ||
      rnd() < 0.75 * jungle(s)
    )
      continue;
    const size = 0.7 + 1.15 * rnd() ** 1.5,
      x = line(s) + u;
    tone
      .setHex(
        0.25 + 0.75 * dry > rnd()
          ? [0xe6c878, 0xd8b768, 0xc9b878, 0xf0d58e, 0xb9ad62][i % 5]
          : [0x93a34f, 0xa6ab58, 0x7f9345, 0xbcb060, 0x74894a][i % 5],
      )
      .multiplyScalar(0.72 + 0.42 * rnd());
    grass.add(
      x,
      height(x, s) - 0.03,
      -s,
      size,
      size * (0.9 + 0.35 * rnd()),
      size,
      tone,
      rot(0, rnd() * 6.3, 0),
    );
  }
  for (const kind of [wood, trunk, smoothWood, smoothTrunk, leaf, fern, grass, spikes]) kind.finish();
  return (c, hazy) => {
    for (const { mesh, s, reach } of plot.groups)
      mesh.visible = abs(s - c.s) < min(reach, hazy ? 160 : reach);
  };
}
