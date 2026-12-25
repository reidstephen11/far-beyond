import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import { gumLeaves, sprig, bark } from './leaves.js';
import { creekLine, creekAt, roadAt, upstream } from './terrain.js';
import { places, reach } from './plan.js';
import { out as distance } from './circuit.js';
import { noise } from './noise.js';
import { crowd } from './crowd.js';

const { sin, cos, hypot, max, min, PI, floor, sqrt } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
export const breeze = { value: 0 };
/** Share of the normal distance at which low plants are drawn. */
export const plantReach = { value: 1 };

/** Leaves lit as one rounded crown, with some sun shining through from behind. */
export function foliage(name, map, { sway = 0.05, alpha = 0.42, near = 0, glow = 0.34 } = {}) {
  const mat = new T.MeshLambertMaterial({ name, map, alphaTest: alpha, side: T.DoubleSide });
  mat.customProgramCacheKey = () => 'flinders-leaves-' + near + '-' + sway + '-' + glow;
  mat.onBeforeCompile = (s) => {
    s.uniforms.breeze = breeze;
    s.uniforms.plantReach = plantReach;
    s.vertexShader =
      'uniform float breeze, plantReach; attribute vec4 bulge; varying float inner;\n' +
      s.vertexShader
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n inner=bulge.w;')
        .replace(
          '#include <defaultnormal_vertex>',
          `#include <defaultnormal_vertex>
          #ifdef WHOLE
            vec3 crown=mat3(instanceMatrix)*bulge.xyz;
          #else
            vec3 crown=bulge.xyz;
          #endif
          transformedNormal=normalize(normalMatrix*crown);`,
        )
        .replace(
          '#include <project_vertex>',
          `
          vec3 root=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
          ${near ? `transformed*=1.-smoothstep(${(near * 0.62).toFixed(1)},${near.toFixed(1)},distance(cameraPosition.xz,root.xz)/plantReach);` : ''}
          float gust=sin(breeze*1.7+root.x*.35+root.z*.21)+.5*sin(breeze*4.1+root.x*1.3+position.x*3.);
          transformed.xz+=${sway.toFixed(3)}*gust*(.4+max(0.,position.y))*vec2(.8,.5);
          #include <project_vertex>`,
        );
    s.fragmentShader =
      'varying float inner;\n' +
      s.fragmentShader
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\n normal=normalize(vNormal);',
        )
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=mix(.42,1.,inner);`)
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS>0
          {
            float through=max(0.,dot(-normalize(vNormal),directionalLights[0].direction))*.7+.12;
            reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*through*${glow.toFixed(2)}*vec3(1.05,1.,.5)*.5;
          }
          #endif`,
        );
  };
  return mat;
}

export function tube(path, radii, sides, out) {
  const rings = [];
  let up = 0;
  const side = V(1, 0, 0.2),
    dir = V(0, 0, 0);
  path.forEach((p, i) => {
    dir.subVectors(path[min(i + 1, path.length - 1)], path[max(0, i - 1)]).normalize();
    const u = V(0, 0, 0).crossVectors(dir, side).normalize(),
      v = V(0, 0, 0).crossVectors(u, dir);
    if (i) up += p.distanceTo(path[i - 1]);
    const ring = [];
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * 2 * PI,
        lump = 1 + 0.07 * sin(3 * a + i) + 0.04 * sin(5 * a - i * 2);
      const n = u.clone().multiplyScalar(cos(a)).addScaledVector(v, sin(a));
      ring.push(out.p.length / 3);
      out.p.push(
        ...n
          .clone()
          .multiplyScalar(radii[i] * lump)
          .add(p)
          .toArray(),
      );
      out.n.push(...n.toArray());
      out.uv.push((k / sides) * max(1, Math.round(radii[i] * 3)), up / 5);
    }
    if (i)
      for (let k = 0; k < sides; k++) {
        const a = rings[i - 1][k],
          b = rings[i - 1][k + 1],
          c = ring[k],
          d = ring[k + 1];
        out.i.push(a, b, c, b, d, c);
      }
    rings.push(ring);
  });
}
export const solidify = ({ p, n, uv, i }) => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(n, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(i);
  return g;
};

/**
 * One river red gum, about fifteen metres tall: a leaning trunk, a few heavy limbs, drooping ends.
 * `distant` keeps the same tree and leaves out most of the points along and around its wood.
 */
export function gum(seed, phone, distant = false) {
  const rnd = stream(seed),
    wood = { p: [], n: [], uv: [], i: [] },
    leaves = [];
  const h = 13 + 4 * rnd(),
    girth = 0.42 + 0.2 * rnd();
  const foot = V(0, -0.5, 0),
    fork = V((rnd() - 0.5) * 2.2, h * (0.2 + 0.1 * rnd()), (rnd() - 0.5) * 2.2),
    knee = fork
      .clone()
      .multiplyScalar(0.46)
      .add(V((rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.4));
  tube(
    [
      foot,
      V(0, 0.15, 0).lerp(knee, 0.12),
      knee.clone().multiplyScalar(0.55),
      knee,
      knee.clone().lerp(fork, 0.55),
      fork,
    ],
    [girth * 1.75, girth * 1.3, girth * 1.05, girth, girth * 0.94, girth * 0.9],
    distant ? 6 : phone ? 8 : 11,
    wood,
  );
  const spray = (p, size) => leaves.push({ p, size });
  function limb(from, dir, length, r, depth) {
    const path = [from.clone()],
      radii = [r],
      n = depth === 0 ? 6 : 4;
    const d = dir.clone(),
      p = from.clone();
    for (let i = 1; i <= n; i++) {
      d.x += (rnd() - 0.5) * 0.5;
      d.z += (rnd() - 0.5) * 0.5;
      // Heavy limbs reach out before their ends turn back up to the light.
      d.y += (rnd() - 0.42) * 0.4 + (depth ? 0.02 : 0.1 * (i / n));
      d.normalize();
      p.addScaledVector(d, length / n);
      path.push(p.clone());
      radii.push(r * (1 - (0.55 * i) / n));
    }
    if (distant) {
      const keep = (_, i) => i % 2 === 0;
      tube(path.filter(keep), radii.filter(keep), depth ? 3 : 5, wood);
    } else tube(path, radii, max(4, (phone ? 6 : 8) - 2 * depth), wood);
    const tip = path.at(-1);
    if (depth < 2) {
      const kids = depth ? 3 : 4 + floor(rnd() * 2);
      for (let k = 0; k < kids; k++) {
        const t = 0.42 + (0.58 * (k + 0.6 * rnd())) / kids,
          at = path[min(n, Math.round(t * n))];
        const a = rnd() * 2 * PI,
          out = d
            .clone()
            .multiplyScalar(0.75)
            .add(V(cos(a) * 0.95, 0.12 + 0.55 * rnd(), sin(a) * 0.95));
        limb(at, out.normalize(), length * (0.46 + 0.2 * rnd()), r * (0.36 + 0.12 * rnd()), depth + 1);
      }
    }
    if (depth) {
      const n2 = phone ? 4 : 6;
      for (let k = 0; k < n2; k++) {
        const a = rnd() * 2 * PI,
          q = 0.2 + 1.05 * rnd();
        spray(tip.clone().add(V(cos(a) * q, (rnd() - 0.45) * 1.1, sin(a) * q)), 1.5 + 0.8 * rnd());
      }
      if (depth === 2 && !phone) spray(path[2].clone().add(V(0, 0.2, 0)), 1.4);
    }
  }
  const limbs = 3 + floor(rnd() * 2),
    turn = rnd() * 6;
  for (let k = 0; k < limbs; k++) {
    const a = turn + (k * 2 * PI) / limbs + (rnd() - 0.5) * 0.7;
    limb(
      fork.clone().add(V(0, -0.25, 0)),
      V(cos(a) * 0.75, 0.55 + 0.6 * rnd(), sin(a) * 0.75).normalize(),
      h * (0.4 + 0.14 * rnd()),
      girth * 0.6,
      0,
    );
  }
  const middle = leaves.reduce((t, l) => t.add(l.p), V(0, 0, 0)).divideScalar(leaves.length);
  let span = 0;
  for (const l of leaves) span = max(span, l.p.distanceTo(middle));
  for (const l of leaves) {
    l.out = l.p
      .clone()
      .sub(middle)
      .add(V(0, 0.8, 0));
    l.deep = min(1, l.p.distanceTo(middle) / span + 0.15 + 0.3 * max(0, (l.p.y - middle.y) / span));
    l.out.normalize();
    l.turn = new T.Quaternion().setFromEuler(
      new T.Euler((rnd() - 0.5) * 1.3, rnd() * 6.28, (rnd() - 0.5) * 0.9),
    );
  }
  return { wood: solidify(wood), leaves, foot, knee, fork, girth };
}

/** A square of leaves with a crease, so it never disappears edge-on. */
export function card() {
  const g = new T.PlaneGeometry(1, 1, 2, 2),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, -0.55 * (p.getX(i) ** 2 + p.getY(i) ** 2));
  return g.translate(0, -0.06, 0);
}
/** Several cards joined into one plant: [x, y, z, size] each. */
export function clump(cards, middle, seed) {
  const rnd = stream(seed),
    parts = cards.map(([x, y, z, size]) => {
      const g = new T.PlaneGeometry(size, size);
      g.applyMatrix4(
        new T.Matrix4()
          .makeRotationFromEuler(new T.Euler((rnd() - 0.5) * 1.1, rnd() * 6.28, (rnd() - 0.5) * 0.6))
          .setPosition(x, y, z),
      );
      const p = g.attributes.position,
        b = new Float32Array(16),
        out = V(0, 0, 0);
      for (let i = 0; i < 4; i++) {
        out.fromBufferAttribute(p, i).sub(middle);
        const deep = min(1, 0.25 + out.length() * 0.9);
        out.y += 0.35;
        out.normalize().toArray(b, 4 * i);
        b[4 * i + 3] = deep;
      }
      g.setAttribute('bulge', new T.BufferAttribute(b, 4));
      return g;
    });
  return mergeGeometries(parts);
}

/** The shapes the river gums are drawn from. */
export const gums = (phone) => Array.from({ length: phone ? 4 : 6 }, (_, i) => gum(400 + 31 * i, phone));
/** Plant a river gum at each place in a list, solid enough to winch from. */
export function grove(scene, obstacles, land, list, options) {
  const {
    variants,
    rnd,
    wood,
    phone,
    updates,
    trunk = 0xfff4e6,
    hues = [0xc3cf9a, 0xd0d8a2, 0xb6c796, 0xdcdcaa],
  } = options;
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = V(0, 1, 0),
    colour = new T.Color();
  const leaf = foliage('canopy', gumLeaves(), { sway: 0.035 });
  const cardShape = card();
  const cells = new Map();
  const byKind = variants.map(() => []);
  for (const t of list) {
    const kind = floor(rnd() * variants.length),
      v = variants[kind];
    t.y = land.height(t.x, t.s);
    q.setFromAxisAngle(up, rnd() * 6.283);
    m.compose(V(t.x, t.y, -t.s), q, V(t.size, t.size, t.size));
    byKind[kind].push({ matrix: m.clone(), tone: rnd() });
    const [foot, knee, fork] = [v.foot, v.knee, v.fork].map((p) => p.clone().applyMatrix4(m));
    const r = v.girth * t.size;
    // The cable goes around the trunk a metre up.
    const tie = foot.clone().lerp(knee, min(1, (t.y + 1.05 - foot.y) / (knee.y - foot.y)));
    obstacles.push({ tree: true, x: t.x, s: t.s, r, foot, knee, fork, tie });
    const key = floor(t.x / 60) + ',' + floor(t.s / 60);
    if (!cells.has(key)) cells.set(key, []);
    const hue = hues[floor(rnd() * hues.length)];
    for (const l of v.leaves) {
      const k = l.size * t.size;
      cells.get(key).push({
        matrix: m.clone().multiply(new T.Matrix4().compose(l.p, l.turn, V(l.size, l.size, l.size))),
        out: l.out.clone().applyQuaternion(q),
        deep: l.deep,
        hue,
        tone: 0.84 + 0.3 * rnd(),
        k,
      });
    }
  }
  variants.forEach((v, i) => {
    if (!byKind[i].length) return;
    const mesh = new T.InstancedMesh(v.wood, wood, byKind[i].length);
    byKind[i].forEach((t, j) => {
      mesh.setMatrixAt(j, t.matrix);
      mesh.setColorAt(j, colour.setHex(trunk).multiplyScalar(0.78 + 0.28 * t.tone));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    updates.push(
      crowd(mesh, [
        [v.wood, 3],
        [gum(400 + 31 * i, phone, true).wood, Infinity],
      ]),
    );
  });
  for (const group of cells.values()) {
    if (!group.length) continue;
    const g = cardShape.clone(),
      bulge = new Float32Array(group.length * 4);
    const mesh = new T.InstancedMesh(g, leaf, group.length);
    group.forEach((l, j) => {
      mesh.setMatrixAt(j, l.matrix);
      mesh.setColorAt(j, colour.setHex(l.hue).multiplyScalar(l.tone));
      l.out.toArray(bulge, 4 * j);
      bulge[4 * j + 3] = l.deep;
    });
    g.setAttribute('bulge', new T.InstancedBufferAttribute(bulge, 4));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.name = 'gum leaves';
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
}

export function trees(scene, obstacles, land, rocks, phone) {
  const rnd = stream(6120);
  const variants = gums(phone),
    updates = [];
  const list = [];
  const spaced = (x, s, gap) => list.every((t) => hypot(t.x - x, t.s - s) > gap);
  const clear = (x, s, gap) =>
    places.every(
      (p) =>
        hypot(p.x - x, p.s - s) > 13 &&
        hypot(x - 23, s - 25) > 8.5 &&
        hypot(x + 14, s - 23) > 5 &&
        (!p.flag || hypot(p.flag[0] - x, p.flag[1] - s) > 7),
    ) &&
    (roadAt(x, s)?.d ?? 9) > gap &&
    !land.core(x, s) &&
    rocks.every((b) => hypot(b.x - x, b.s - s) > b.r + 0.9);
  // Old trees shade both banks. Two stand by the homestead.
  for (const [x, s, size] of [
    [-19, 27, 1.15],
    [33, 34, 0.95],
    [15, -13, 1.05],
  ])
    list.push({ x, s, size });
  for (let i = 0; i < 2600 && list.length < 96; i++) {
    const p = creekLine[floor(rnd() * creekLine.length)],
      a = rnd() * 6.283,
      d = 7.4 + 8 * rnd() ** 1.6;
    const x = p.x + d * cos(a),
      s = p.s + d * sin(a);
    if (distance(x, s) > reach - 4 || upstream(x, s) > 2) continue;
    if ((creekAt(x, s)?.d ?? 99) < 7.3 || !spaced(x, s, 8.5) || !clear(x, s, 4.4)) continue;
    list.push({ x, s, size: 0.62 + 0.55 * rnd() });
  }
  for (let i = 0; i < 900 && list.length < 122; i++) {
    const a = rnd() * 6.283,
      d = 30 + 165 * sqrt(rnd());
    const x = d * sin(a),
      s = d * cos(a);
    if (!spaced(x, s, 17) || !clear(x, s, 5) || (creekAt(x, s)?.d ?? 99) < 14 || land.upright(x, s) < 0.93)
      continue;
    list.push({ x, s, size: 0.45 + 0.3 * rnd() });
  }

  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = V(0, 1, 0),
    colour = new T.Color();
  const barkMap = bark();
  const wood = new T.MeshLambertMaterial({ name: 'bark', map: barkMap });
  grove(scene, obstacles, land, list, { variants, rnd, wood, phone, updates });

  // Native pines hold on across the stony slopes, thickest in the gullies.
  const cards = [];
  for (let i = 0; i < 26; i++) {
    const t = i / 26,
      a = i * 2.4,
      r = 0.95 * (1 - t) ** 0.8 * (0.55 + 0.45 * (((i * 7) % 3) / 2));
    cards.push([r * cos(a), 1 + 3.7 * t, r * sin(a), 1.55 - 0.75 * t]);
  }
  const crown = clump(cards, V(0, 2.4, 0), 8),
    needles = foliage('canopy', sprig(false), { sway: 0.012, alpha: 0.36, glow: 0.12 });
  needles.defines = { WHOLE: 1 };
  const trunk = new T.CylinderGeometry(0.05, 0.13, 3.2, 6, 1, true).translate(0, 1.1, 0);
  const stands = new Map();
  let made = 0;
  for (let i = 0; i < 9000 && made < (phone ? 900 : 1900); i++) {
    const a = rnd() * 6.283,
      d = 95 + 330 * rnd();
    const x = d * sin(a),
      s = d * cos(a);
    const inside = distance(x, s) < reach + 6;
    if (inside && (rnd() < 0.6 || !clear(x, s, 4.2) || (creekAt(x, s)?.d ?? 99) < 13)) continue;
    const lean = land.upright(x, s);
    if (lean < 0.64 || noise(x / 38, s / 38) + 0.4 * noise(x / 11, s / 11) < (inside ? 0.12 : -0.12))
      continue;
    if (inside && !spaced(x, s, 6)) continue;
    const size = (inside ? 0.62 : 0.95) + 0.7 * rnd(),
      y = land.height(x, s) - 0.15;
    made++;
    if (inside) {
      list.push({ x, s });
      obstacles.push({
        tree: true,
        x,
        s,
        r: 0.13 * size,
        foot: V(x, y - 0.3, -s),
        knee: V(x, y + 1.3 * size, -s),
        fork: V(x, y + 2.6 * size, -s),
        tie: V(x, y + 0.8, -s),
      });
    }
    const key = inside ? floor(x / 90) + ',' + floor(s / 90) : 'far' + floor(a / 0.8);
    if (!stands.has(key)) stands.set(key, []);
    stands.get(key).push({ x, y, s, size, turn: rnd() * 6.283, tone: rnd(), wide: 0.85 + 0.3 * rnd() });
  }
  for (const group of stands.values()) {
    const tops = new T.InstancedMesh(crown, needles, group.length),
      trunks = new T.InstancedMesh(trunk, wood, group.length);
    group.forEach((t, j) => {
      m.compose(
        V(t.x, t.y, -t.s),
        q.setFromAxisAngle(up, t.turn),
        V(t.size * t.wide, t.size, t.size * t.wide),
      );
      tops.setMatrixAt(j, m);
      trunks.setMatrixAt(j, m);
      tops.setColorAt(
        j,
        colour
          .setHex([0x82996a, 0x8fa673, 0x78916f][floor(t.tone * 3)])
          .multiplyScalar(0.8 + 0.4 * ((t.tone * 13) % 1)),
      );
      trunks.setColorAt(j, colour.setHex(0x6d5a4c));
    });
    for (const mesh of [tops, trunks]) {
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
    trunks.name = 'pine trunks';
  }

  // Dead timber left in the creek by floods.
  const log = { p: [], n: [], uv: [], i: [] };
  for (const [x, s, turn, length, r] of [
    [59, 63, 0.7, 5.4, 0.3],
    [20, -46, 2.2, 6.4, 0.34],
    [-25, -51, 1.2, 4.8, 0.27],
    [-87, -121, 0.4, 6, 0.32],
  ]) {
    const dx = cos(turn),
      ds = sin(turn);
    const pt = (t, lift = 0) =>
      V(x + t * dx, land.height(x + t * dx, s + t * ds) + r * 0.62 + lift, -(s + t * ds));
    const a = pt(0),
      b = pt(length * 0.5, 0.06),
      c = pt(length, 0.16);
    tube(
      [a, a.clone().lerp(b, 0.5), b, b.clone().lerp(c, 0.5), c],
      [r * 1.05, r, r * 0.93, r * 0.8, r * 0.6],
      9,
      log,
    );
    tube(
      [b, b.clone().add(V(0.3, 0.7, 0.3)), b.clone().add(V(0.5, 1.5, 0.9))],
      [r * 0.4, r * 0.28, 0.04],
      6,
      log,
    );
    obstacles.push({ tree: true, x, s, r, foot: a, knee: b, fork: c, tie: a.clone().lerp(b, 0.3) });
  }
  const timber = new T.Mesh(solidify(log), new T.MeshLambertMaterial({ map: barkMap, color: 0xb5a698 }));
  timber.castShadow = timber.receiveShadow = true;
  scene.add(timber);
  return { list, updates };
}
