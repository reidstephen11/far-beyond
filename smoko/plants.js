import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { barkByLength, softLeaves } from '../crossing/leafPicture.js';
import { branchShape, leafSpray } from '../crossing/treeShapes.js';
import { treeRoots } from '../crossing/roots.js';
import { frond, sedge } from '../tasmania/forest.js';
import { light } from '../forest/floor.js';
import { ramp } from '../expeditions/profile.js';
import { end, line, section, stages, width } from './route.js';

const { sin, cos, abs, min, max, PI } = Math;

// Collect the plants first, then give each short length of the track its own
// batches. Whatever is behind the driver or lost in the mist is never drawn.
export function planting(scene) {
  const groups = [];
  const m = new T.Matrix4(),
    p = new T.Vector3(),
    q = new T.Quaternion(),
    size = new T.Vector3();
  return {
    kind(geo, mat, cast, reach) {
      // The TV version cuts plants into squares of 40 and 24 m. Keep to the same lines.
      const strip = cast ? 40 : 48;
      const strips = new Map();
      return {
        add(x, y, z, sx, sy, sz, colour, turn) {
          const key = Math.floor(-z / strip);
          if (!strips.has(key)) strips.set(key, []);
          m.compose(p.set(x, y, z), q.copy(turn), size.set(sx, sy, sz));
          strips.get(key).push([m.clone(), colour.clone()]);
        },
        finish() {
          for (const [key, items] of strips) {
            const mesh = new T.InstancedMesh(geo, mat, items.length);
            items.forEach(([matrix, colour], i) => {
              mesh.setMatrixAt(i, matrix);
              mesh.setColorAt(i, colour);
            });
            mesh.castShadow = cast;
            mesh.receiveShadow = true;
            mesh.computeBoundingSphere();
            mesh.boundingSphere.radius += 1;
            scene.add(mesh);
            groups.push({ mesh, s: (key + 0.5) * strip, reach: reach + strip / 2 });
          }
        },
      };
    },
    groups,
  };
}

// White trunks with grey, olive and salmon streaks where the bark has peeled.
export function gumBark() {
  const n = 256,
    a = document.createElement('canvas');
  a.width = a.height = n;
  const ctx = a.getContext('2d'),
    rnd = stream(415);
  ctx.fillStyle = '#f3eee2';
  ctx.fillRect(0, 0, n, n);
  const tones = ['#a9a59650', '#fffaf0aa', '#c0ab8c50', '#dcae8c50', '#a2a78a48', '#6f665834'];
  for (let i = 0; i < 620; i++) {
    const x = n * rnd(),
      y = n * rnd(),
      w = 1 + 9 * rnd() ** 2,
      h = w * (3 + 9 * rnd());
    ctx.fillStyle = tones[i % tones.length];
    for (const dx of [-n, 0, n]) {
      ctx.beginPath();
      ctx.ellipse(x + dx, y, w, h, 0.12 * (rnd() - 0.5), 0, 2 * PI);
      ctx.fill();
    }
  }
  const map = new T.CanvasTexture(a);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

function flower() {
  const v = [],
    c = [];
  const tri = (a, b, d, tone) => {
    v.push(...a, ...b, ...d);
    for (let i = 0; i < 3; i++) c.push(...tone);
  };
  const green = [0.2, 0.27, 0.1];
  for (let f = 0; f < 5; f++) {
    const a = f * 2.4,
      r = f ? 0.11 + 0.035 * f : 0.02,
      x = cos(a) * r,
      z = sin(a) * r,
      h = 0.3 - 0.026 * f;
    tri([x * 0.4 - 0.006, 0, z * 0.4], [x * 0.4 + 0.006, 0, z * 0.4], [x, h, z], green);
    for (let i = 0; i < 5; i++) {
      const t = (i / 5) * 2 * PI,
        u = ((i + 1) / 5) * 2 * PI,
        w = 0.036;
      tri(
        [x, h + 0.012, z],
        [x + w * cos(u), h + 0.004 * cos(u), z + w * sin(u)],
        [x + w * cos(t), h + 0.004 * cos(t), z + w * sin(t)],
        [1, 1, 1],
      );
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

export function forest(scene, obstacles, canopy, height, bark) {
  const rnd = stream(2417),
    plot = planting(scene);
  const skin = barkByLength(new T.MeshLambertMaterial({ name: 'bark', map: bark }));
  const wood = plot.kind(branchShape(0.66), skin, true, 175),
    trunk = plot.kind(branchShape(0.82, true), skin, true, 175);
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
    bloom = plot.kind(
      flower(),
      new T.MeshLambertMaterial({ name: 'grass', vertexColors: true, side: T.DoubleSide }),
      false,
      48,
    );
  const up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3(),
    q = new T.Quaternion(),
    e = new T.Euler(),
    tone = new T.Color(),
    V = (x, y, z) => new T.Vector3(x, y, z);
  const rot = (a, b, c) => q.setFromEuler(e.set(a, b, c, 'YXZ'));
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
  function spray(at, w, colour, turn, pitch = 0) {
    leaf.add(at.x, at.y, at.z, w, w * 0.76, w, colour, rot(pitch + 0.8 * (rnd() - 0.5), turn, rnd() - 0.5));
  }
  const rooted = [];
  // The line of sight from the driver to the winch tie follows the lower trunk.
  function anchor(x, s, r, foot, knee, fork) {
    if (abs(x - line(s)) > 26) return;
    const tie = foot.clone().lerp(knee, min(1, 1.15 / max(1.15, knee.y - foot.y)));
    obstacles.push({ x, s, tree: true, r, tie, foot, knee, fork });
  }

  // Mountain ash: straight, very tall, rough and dark at the foot.
  function ash(x, s, h) {
    const y = height(x, s) - 0.4,
      r = h * 0.0145 + 0.06;
    const foot = V(x, y, -s),
      lean = V((rnd() - 0.5) * 0.05 * h, 0, (rnd() - 0.5) * 0.05 * h);
    const knee = foot.clone().add(V(lean.x * 0.25, h * 0.27, lean.z * 0.25)),
      fork = foot.clone().add(V(lean.x, h * 0.62, lean.z)),
      top = foot.clone().add(V(lean.x * 1.3, h * 0.9, lean.z * 1.3));
    const pale = tone
      .setHex([0xd8d3c4, 0xc9c2ae, 0xbdb7a2][Math.floor(rnd() * 3)])
      .multiplyScalar(0.72 + 0.3 * rnd())
      .clone();
    // Rough brown bark at the foot peels away to a smooth pale trunk.
    const rough = new T.Color(0x8d7660).multiplyScalar(0.75 + 0.3 * rnd()),
      peel = foot.clone().lerp(knee, 0.72 + 0.2 * rnd()),
      clean = knee.clone().lerp(fork, 0.12 + 0.12 * rnd());
    // Each length starts as wide as the one below it ends.
    limb(foot, peel, r * 1.12, rough, trunk);
    limb(peel, clean, r * 0.92, rough.clone().lerp(pale, 0.55), trunk);
    limb(clean, fork, r * 0.755, pale, trunk);
    limb(fork, top, r * 0.62, pale);
    // Ribbons of bark hang where the rough part ends.
    for (let i = 0; i < 2; i++) {
      const t = rnd() * 6;
      const a = knee.clone().add(V(cos(t) * r, 0.7, sin(t) * r));
      limb(
        a,
        a.clone().add(V(0.35 * cos(t), -1.6 - rnd(), 0.35 * sin(t))),
        0.028,
        tone.setHex(0x8d6c50).clone(),
      );
    }
    const green = new T.Color([0x5d7a4a, 0x6b8450, 0x4e6c49, 0x7c8d55][Math.floor(rnd() * 4)]);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const t = i * 2.4 + x,
        f = i / (n - 1);
      const from = fork.clone().lerp(top, f * 0.96);
      const reach = h * (0.17 - 0.07 * f) * (0.75 + 0.5 * rnd());
      const tip = from.clone().add(V(cos(t) * reach, reach * (0.42 + 0.4 * rnd()), sin(t) * reach));
      limb(from, tip, r * 0.25, pale);
      const w = h * (0.17 + 0.05 * rnd());
      spray(tip, w, tone.copy(green).multiplyScalar(0.85 + 0.35 * rnd()), t);
      spray(
        tip.clone().add(V(-0.3 * reach * cos(t), 0.2 * w, -0.3 * reach * sin(t))),
        w * 0.9,
        tone.copy(green).multiplyScalar(0.8 + 0.3 * rnd()),
        t + 1.5,
      );
    }
    anchor(x, s, r * 1.05, foot, knee, fork);
    if (abs(x - line(s)) < 24) rooted.push({ x, s, foot, knee, girth: r * 1.12, bark: rough });
  }

  // Snow gums: low, many-stemmed and bent by the wind. Old fires have left
  // some of them standing bare and silver.
  function snowGum(x, s, h, near) {
    const y = height(x, s) - 0.3,
      foot = V(x, y, -s),
      bare = rnd() < 0.2;
    const stems = near ? 2 + Math.floor(rnd() * 2) : 2;
    const skin = tone
      .setHex(bare ? 0xd6d3cc : [0xf3e9d8, 0xe6d9c0, 0xd9cfb4, 0xead0ba][Math.floor(rnd() * 4)])
      .multiplyScalar(0.98 + 0.2 * rnd())
      .clone();
    const green = new T.Color([0x8ba266, 0x9dad61, 0x7b9a6e, 0x93a87c, 0xa9ac68][Math.floor(rnd() * 5)]);
    // Beside the track the stems spread along it and away, leaving room above for a truck.
    const start = near ? (x < line(s) ? PI : 0) - 0.75 * (stems - 1) : rnd() * 6.3;
    for (let k = 0; k < stems; k++) {
      const t = start + (near ? 1.5 * k : (k * 2 * PI) / stems) + 0.5 * rnd(),
        out = h * (0.12 + 0.16 * rnd());
      // The prevailing wind comes over the spur from the left.
      const knee = foot.clone().add(V(cos(t) * out * 0.6, h * (0.24 + 0.08 * rnd()), sin(t) * out * 0.6)),
        elbow = knee.clone().add(V(cos(t + 0.8) * out * 0.7 + 0.05 * h, h * 0.2, sin(t + 0.8) * out * 0.7)),
        head = elbow
          .clone()
          .add(V(cos(t - 0.5) * out + 0.08 * h, h * (0.2 + 0.1 * rnd()), sin(t - 0.5) * out));
      const r = h * 0.024 + 0.03;
      limb(foot, knee, r * 1.15, skin);
      limb(knee, elbow, r * 0.78, skin);
      limb(elbow, head, r * 0.53, skin);
      for (let i = 0; i < 3; i++) {
        const a = t + i * 2.3 + rnd(),
          root = i ? elbow.clone().lerp(head, 0.3 * i) : knee.clone().lerp(elbow, 0.7);
        const reach = h * (0.17 + 0.12 * rnd());
        const tip = root.clone().add(V(cos(a) * reach, reach * (0.3 + 0.6 * rnd()), sin(a) * reach));
        limb(root, tip, r * 0.34, skin);
        if (bare) {
          limb(
            tip,
            tip.clone().add(V(cos(a + 0.7) * reach * 0.5, reach * 0.4, sin(a + 0.7) * reach * 0.5)),
            r * 0.2,
            skin,
          );
          continue;
        }
        const w = h * (0.3 + 0.1 * rnd());
        spray(tip, w, tone.copy(green).multiplyScalar(0.85 + 0.4 * rnd()), a);
        if (near || i === 0)
          spray(
            tip.clone().add(V(0.1 * w, 0.2 * w, 0.12 * w)),
            w * 0.86,
            tone.copy(green).multiplyScalar(0.95 + 0.4 * rnd()),
            a + 1.7,
            -0.6,
          );
      }
      if (!bare) spray(head, h * 0.36, tone.copy(green).multiplyScalar(1.05 + 0.3 * rnd()), t);
      if (k > 0) continue;
      anchor(x, s, r * 1.05, foot, knee, elbow);
      // The stems share one foot.
      if (near) rooted.push({ x, s, foot, knee, girth: r * 1.35, bark: skin });
    }
  }

  function treeFern(x, s, h) {
    const y = height(x, s) - 0.15;
    const foot = V(x, y, -s),
      head = V(x + 0.12 * sin(s), y + h, -s + 0.12 * cos(x));
    limb(foot, head, 0.15 + 0.02 * h, tone.setHex(0x4a3527).clone());
    const n = 13,
      spin = rnd() * 6;
    for (let i = 0; i < n; i++) {
      const w = 1.55 + 0.7 * rnd(),
        a = spin + (i / n) * 2 * PI;
      tone.setHex([0x5f9143, 0x6da24a, 0x4d7f40, 0x86ad4d][i % 4]).multiplyScalar(0.8 + 0.4 * rnd());
      fern.add(
        head.x,
        head.y,
        head.z,
        w * 1.35,
        w * 0.85,
        w,
        tone,
        rot(0.12 - 0.4 * rnd(), a, 0.2 * (rnd() - 0.5)),
      );
    }
    if (abs(x - line(s)) < 8)
      obstacles.push({
        tree: true,
        x,
        s,
        r: 0.17,
        foot,
        knee: foot.clone().lerp(head, 0.6),
        fork: head,
        tie: foot.clone().lerp(head, 0.45),
      });
  }

  // Keep the drivers' views open where the ground falls away.
  const clear = (s, u) => {
    const { edge, wet, bed } = section(s)(u);
    return !wet && bed > 8.4 && edge > 0 ? edge : -1;
  };
  const view = (s, u) =>
    (u > 0 && s > 256 && s < 326 && u < 24) ||
    (s > 324 && s < 390 && abs(u) < 12) ||
    (s > 428 && s < 456 && u > 0 && u < 20) ||
    (s > 473 && s < 499 && abs(u) < 11) ||
    (s > 503 && u > -13 && u < 30) ||
    s > end + 30;
  for (let i = 0; i < 760; i++) {
    const s = -46 + 330 * rnd(),
      u = (rnd() - 0.5) * 118;
    if (clear(s, u) < 2.6 || view(s, u) || rnd() < ramp(205, 285, s)) continue;
    ash(line(s) + u, s, 19 + 15 * rnd());
  }
  for (let i = 0; i < 900; i++) {
    const s = 196 + 352 * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (3 + 58 * rnd() ** 1.25);
    if (clear(s, u) < 3.3 || view(s, u) || rnd() > ramp(196, 275, s)) continue;
    snowGum(line(s) + u, s, 4.2 + 4.2 * rnd(), abs(u) < 17);
  }
  // Trees within reach of the winch on every pitch that has soil for them.
  for (const side of [-1, 1])
    for (let s = 3 + 3 * rnd(); s < 512; s += 6.5 + 4.5 * rnd()) {
      const u = side * (width(s) + (s < 215 ? 1.5 : 2.5) + 1.1 * rnd());
      if (
        clear(s, u) < 1.1 ||
        (s > 322 && s < 390) ||
        (s > 474 && s < 496) ||
        (u > 0 && s > 262 && s < 304 && rnd() < 0.55)
      )
        continue;
      if (stages.some(({ stop }) => abs(s - stop - 12) < 2.6 || abs(s - stop + 12) < 2.6)) continue;
      if (s < 215) ash(line(s) + u, s, 17 + 9 * rnd());
      else snowGum(line(s) + u, s, 4.6 + 2.6 * rnd(), true);
    }
  scene.add(...treeRoots(rooted, bark, (x, s) => clear(s, x - line(s)) > 0.3, [], height));
  // Tree ferns stand in the gullies and along the river.
  for (let i = 0; i < 330; i++) {
    const s = -24 + 250 * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (4.1 + 19 * rnd() ** 1.4);
    if (clear(s, u) < 1.8 || rnd() < ramp(150, 230, s)) continue;
    treeFern(line(s) + u, s, 0.7 + 2.7 * rnd());
  }
  // Ground ferns under the ash.
  for (let i = 0; i < 900; i++) {
    const s = -24 + 270 * rnd(),
      u = (rnd() < 0.5 ? -1 : 1) * (2.6 + 12 * rnd() ** 1.5),
      size = 0.4 + 0.65 * rnd();
    if (clear(s, u) < 0.55 || rnd() < ramp(190, 250, s)) continue;
    const x = line(s) + u,
      y = height(x, s) - 0.04,
      spin = rnd() * 6;
    for (let k = 0; k < 7; k++) {
      tone.setHex([0x5e8a3f, 0x79a044, 0x4b7539, 0x8fa64a][k % 4]).multiplyScalar(0.75 + 0.45 * rnd());
      fern.add(x, y, -s, size * 1.4, size, size, tone, rot(-0.45 * rnd(), spin + k * 0.9, 0));
    }
  }
  // Low bracken fills the forest floor between them.
  const extra = stream(5113);
  for (let i = 0; i < (light() ? 0 : 1500); i++) {
    const s = -24 + 280 * extra(),
      u = (extra() < 0.5 ? -1 : 1) * (2.9 + 17 * extra() ** 1.3),
      size = 0.3 + 0.35 * extra();
    // It grows in patches.
    if (sin(s * 0.31 + u * 0.4) + sin(u * 0.7 - s * 0.17) < extra() - 0.5) continue;
    if (clear(s, u) < 0.6 || extra() < ramp(200, 256, s)) continue;
    const x = line(s) + u,
      y = height(x, s) - 0.03,
      spin = extra() * 6;
    for (let k = 0; k < 4; k++) {
      tone.setHex([0x6d9446, 0x86a44c, 0x587f3e, 0x9a9c52][(i + k) % 4]).multiplyScalar(0.7 + 0.4 * extra());
      fern.add(x, y, -s, size * 1.5, size, size, tone, rot(-0.2 - 0.4 * extra(), spin + k * 1.6, 0));
    }
  }
  // Tussocks: green on the river flats, straw and silver on the tops.
  for (let i = 0; i < 14500; i++) {
    const s = -26 + (end + 48) * rnd(),
      high = ramp(215, 300, s);
    const u = (rnd() < 0.5 ? -1 : 1) * (width(s) + (0.15 + (8 + 7 * high) * rnd() ** 1.9));
    const { edge, wet, bed } = section(s)(u);
    if (wet || bed < 7.6 || edge < 0.12 + 0.3 * rnd()) continue;
    if (high < 0.5 && rnd() < 0.35) continue;
    const size = 0.55 + 0.95 * rnd() ** 1.6 + 0.2 * high,
      x = line(s) + u;
    tone
      .setHex(
        high > rnd()
          ? [0xffe59a, 0xead988, 0xd2d49a, 0xfff0b5, 0xc4ca7e][i % 5]
          : [0x9db551, 0xb1c05e, 0x86a046, 0xc7c267, 0x78994c][i % 5],
      )
      .multiplyScalar(0.72 + 0.42 * rnd());
    grass.add(
      x,
      height(x, s) - 0.03,
      -s,
      size,
      size * (0.9 + 0.25 * rnd()),
      size,
      tone,
      rot(0, rnd() * 6.3, 0),
    );
  }
  // Snow daisies and billy buttons, in drifts.
  for (let i = 0; i < 210; i++) {
    const s = 246 + (end + 14 - 246) * rnd(),
      side = rnd() < 0.5 ? -1 : 1,
      from = width(s) + 0.5 + 6.5 * rnd() ** 1.5,
      kind = [0xffffff, 0xffd23d, 0xffffff, 0xffc02a, 0xcdb7ff][Math.floor(rnd() * 5)];
    for (let k = 0; k < 17; k++) {
      const t = s + (rnd() + rnd() - 1) * 2.1,
        u = side * (from + (rnd() + rnd() - 1) * 1.3);
      if (section(t)(u).edge < 0.2) continue;
      const x = line(t) + u,
        w = 0.75 + 0.65 * rnd();
      bloom.add(
        x,
        height(x, t) - 0.02,
        -t,
        w,
        w,
        w,
        tone.setHex(kind).multiplyScalar(0.85 + 0.2 * rnd()),
        rot(0, rnd() * 6, 0),
      );
    }
  }
  for (const kind of [wood, trunk, leaf, fern, grass, bloom]) kind.finish();
  return (c, hazy) => {
    for (const { mesh, s, reach } of plot.groups)
      mesh.visible = abs(s - c.s) < min(reach, hazy ? 160 : reach);
  };
}
