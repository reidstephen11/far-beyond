import { branchShape, bushClump, leafSpray } from '../crossing/treeShapes.js';
import { rootMesh } from '../crossing/roots.js';
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { frond, sedge } from '../tasmania/forest.js';
import { gust, wheelMarks } from '../tasmania/vegetation.js';
import { crown as gtCrown, scape as gtScape, trunk as gtTrunk } from './grasstree.js';
import {
  height,
  line,
  offset,
  span,
  metres,
  width,
  forest,
  lakeEdge,
  coast,
  nearest,
  channel,
  end,
} from './route.js';

const { abs, sin, cos, PI } = Math;
const up = new T.Vector3(0, 1, 0);
const point = (x, y, s) => new T.Vector3(x, y, -s);
const color = (hex) => new T.Color(hex);
// Grass-tree tints: crowns and scapes take near-white multipliers that only
// shade the vertex gradient; trunks are fire-blackened against the bark map.
const gtCrownTints = [0xf4f2e6, 0xe9edda, 0xf1efe0, 0xe2e7d0],
  gtScapeTints = [0xf6f1de, 0xefe9d2, 0xfaf6e8],
  gtTrunkTints = [0x5c5148, 0x4a4038, 0x6d5f50, 0x534a40];

// On the TV, sections of forest further off than this use simpler shapes.
const FAR = 30;
// The same corners, joined by fewer triangles.
function thinner(g, index, count = Infinity) {
  const thin = new T.BufferGeometry().setIndex(index);
  for (const [name, attribute] of Object.entries(g.attributes)) thin.setAttribute(name, attribute);
  thin.setDrawRange(0, count);
  return thin;
}
function simpler({ geometry: g, material }, poles) {
  if (material.name === 'bark' && g.type === 'CylinderGeometry') return poles;
  if (material.name === 'sedge') return thinner(g, null, 20 * 3); // 20 of the 34 blades.
  // The dead leaves under the crown are the last of its 100.
  if (material.name === 'grass-tree-crown') return thinner(g, null, 60 * 36);
  if (material.name !== 'fern') return null;
  // Half the bends along each frond.
  const { widthSegments: across, heightSegments: along } = g.parameters;
  const indices = [];
  for (let row = 0; row < along; row += 2)
    for (let i = 0; i < across; i++) {
      const a = row * (across + 1) + i,
        b = Math.min(along, row + 2) * (across + 1) + i;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  return thinner(g, new T.Uint16BufferAttribute(indices, 1));
}

// Build in short sections. Only nearby sections need to draw or cast shadows.
function scatter(group, [geometry, material], count, shadow = true) {
  const mesh = new T.InstancedMesh(geometry, material, count);
  mesh.receiveShadow = true;
  mesh.castShadow = shadow;
  mesh.count = 0;
  group.add(mesh);
  const transform = new T.Object3D();
  return (p, w, h, d, tint, rotation) => {
    if (mesh.count >= count) throw Error('Fraser Island scenery batch full');
    transform.position.copy(p);
    transform.scale.set(w, h, d);
    if (rotation.isQuaternion) transform.quaternion.copy(rotation);
    else transform.rotation.copy(rotation);
    transform.updateMatrix();
    mesh.setMatrixAt(mesh.count, transform.matrix);
    mesh.setColorAt(mesh.count++, tint);
    return transform.matrix;
  };
}
export function rainforest(scene, obstacles, canopy, barkMap, light) {
  const rnd = stream(32972),
    pick = (items) => items[Math.floor(rnd() * items.length)];
  const treeGeo = branchShape(0.66);
  const bark = [treeGeo, new T.MeshLambertMaterial({ name: 'bark', map: barkMap() })];
  const roots = new T.MeshLambertMaterial({ name: 'roots', map: bark[1].map, vertexColors: true });
  const crown = [
    leafSpray(),
    new T.MeshLambertMaterial({
      name: 'canopy',
      map: canopy(),
      alphaTest: 0.32,
      side: T.DoubleSide,
    }),
  ];
  // Low growth further off. One spray that large would have leaves as long as a person.
  const bush = [bushClump(), crown[1].clone()];
  bush[1].vertexColors = true;
  // Pushing through one from the driver's seat would fill the cab with leaves.
  bush[1].customProgramCacheKey = () => 'thicket';
  bush[1].onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif(dot(vViewPosition,vViewPosition)<3.6) discard;',
    );
  };
  // Check every leaf tip against the bend, including the foreshortening on the dunes.
  const tip = new T.Vector3();
  function clearTrack(x, s, w, rotation, side) {
    const vertices = crown[0].attributes.position;
    const turn = new T.Quaternion().setFromEuler(rotation);
    const scale = new T.Vector3(w * 1.35, w, w);
    let shift = 0;
    for (let i = 0; i < vertices.count; i++) {
      tip.fromBufferAttribute(vertices, i).multiply(scale).applyQuaternion(turn);
      const station = s - tip.z;
      shift = Math.max(shift, 3.7 * span(station) - side * (x + tip.x - line(station)));
    }
    return x + side * shift;
  }
  const palm = frond(),
    tussock = sedge(),
    gtCrownPair = gtCrown(),
    gtScapePair = gtScape(),
    gtTrunkGeo = gtTrunk();
  gtCrownPair[0].computeBoundingBox();
  const crownBounds = gtCrownPair[0].boundingBox,
    crownBox = new T.Matrix4()
      .makeTranslation(crownBounds.getCenter(new T.Vector3()))
      .scale(crownBounds.getSize(new T.Vector3()).multiplyScalar(0.5));
  // Only dense clusters of leaves cast solid shadows. Overlapping twig tips
  // otherwise seal off every opening when viewed from a low sun angle.
  const canopyShadow = new T.MeshDepthMaterial({
    depthPacking: T.RGBADepthPacking,
    map: crown[1].map,
    alphaTest: 0.95,
    side: T.DoubleSide,
  });
  const litter = [
    new T.CircleGeometry(1, 5).rotateX(-PI / 2),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  ];
  // The grass-tree trunk reuses the lit bark material; crowns and scapes
  // carry their own vertex-coloured materials and need the island light too.
  for (const pair of [bark, crown, palm, tussock, litter, gtCrownPair, gtScapePair, bush, [null, roots]])
    light(pair[1]);
  const patches = [],
    grass = wheelMarks(),
    poles = globalThis.window?.tvConvoy && new T.CylinderGeometry(0.66, 1, 1, 5, 1, true);
  const rot = (a, p = 0, z = 0) => new T.Euler(p, a, z, 'YXZ');
  const turn = () => rnd() * 2 * PI;
  const side = () => (rnd() < 0.5 ? -1 : 1);
  for (let lo = -96; lo < end + 130; lo += 48) {
    const group = new T.Group();
    group.visible = lo < 116;
    scene.add(group);
    const shapes = [];
    patches.push({ lo, group, shapes });
    const wood = scatter(group, bark, 1950),
      leaf = scatter(group, crown, 2050);
    const fern = scatter(group, palm, 1840),
      tuft = scatter(group, tussock, 900, false);
    const fallen = scatter(group, litter, 700, false);
    // Grass trees: crowns sway with the gust, trunks reuse the lit bark
    // material, scapes are rigid. Placed after the five native batches so
    // children[1] stays the canopy leaf mesh for the depth-material line.
    const gtCrowns = scatter(group, gtCrownPair, 96),
      gtTrunks = scatter(group, [gtTrunkGeo, bark[1]], 96),
      gtScapes = scatter(group, gtScapePair, 24, false);
    const thicket = scatter(group, bush, 541);
    group.children[1].customDepthMaterial = group.children.at(-1).customDepthMaterial = canopyShadow;
    // The crown under each spike. Both clear together in front of the truck (crossing/tyreView.js).
    const spikeCrowns = [],
      rooted = [];
    const place = () => lo + 48 * rnd();
    const branch = (a, b, r, tint) => {
      const dir = b.clone().sub(a),
        h = dir.length();
      wood(
        a.clone().lerp(b, 0.5),
        r,
        h + 0.035,
        r,
        tint,
        new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
      );
    };
    const anchor = (x, s, r, foot, knee, fork) => {
      const tie = foot.clone().lerp(knee, Math.min(1, 1.31 / (knee.y - foot.y)));
      obstacles.push({ tree: true, x, s, r, foot, knee, fork, tie });
    };
    function tree(x, s, h, r) {
      const y = height(x, s),
        near = abs(offset(x, s)) < 13;
      const foot = point(x, y - 0.59, s),
        knee = point(x + rnd() * 0.56 - 0.28, y + h * 0.32, s + rnd() * 0.56 - 0.28);
      const fork = point(x + rnd() * 2 - 1, y + h * 0.71, s + rnd() * 2 - 1);
      const tint = color(pick([0x827159, 0x66533c, 0x9f9178, 0x74634f, 0x534231]));
      branch(foot, knee, r, tint);
      branch(knee, fork, r * 0.69, tint);
      if (near) {
        anchor(x, s, r, foot, knee, fork);
        rooted.push({ x, s, foot, knee, girth: r, bark: tint });
        // The old roots used this many random numbers. Skip as many, so nothing else moves.
        for (let j = 0; j < 12; j++) rnd();
        // Thin lianas hang off the mature trees.
        if (rnd() < 0.6) {
          const hook = point(x + 1.25 * cos(s), y + h * 0.47, s + 1.25 * sin(s));
          const vine = color(0x42572a);
          branch(fork, hook, 0.044, vine);
          branch(hook, point(hook.x + 0.14, y + 0.8 + rnd() * 4, -hook.z), 0.027, vine);
        }
      }
      const green = color(pick([0x76a044, 0x51783b, 0x315b32, 0x68904b, 0x34562e]));
      for (let j = 0; j < (near ? 6 : 3); j++) {
        const a = j * 2.4 + x,
          l = h * (0.14 + 0.17 * rnd());
        const joint = fork.clone().add(point(cos(a) * l, h * (0.08 + rnd() * 0.22), sin(a) * l));
        branch(fork.clone().lerp(knee, j * 0.055), joint, r * 0.35, tint);
        const w = h * (near ? 0.44 : 0.56);
        leaf(joint, w, w * 0.8, w, green, rot(a, 0.45 * rnd(), rnd() - 0.5));
        leaf(joint, w, w * 0.82, w, green, rot(a + 1.6, -0.62 - rnd() * 0.58));
      }
      if (near && h > 10) {
        for (let j = 0; j < 3; j++) {
          const a = j * 2.4 + s;
          const tip = knee.clone().add(point(2.4 * cos(a), j * 1.21, 2.4 * sin(a)));
          branch(knee, tip, 0.077, tint);
          leaf(tip, 4.6, 3.2, 4.6, green, rot(a, -0.54, 0.4 * sin(a)));
          leaf(tip, 4.1, 3.8, 4.1, green, rot(a + 1.88, -0.91));
        }
      }
    }
    function dry(x, s) {
      if (s < 106 && lakeEdge(x, s) < 4.3) return false;
      if (s > 950 && coast(s) - x < 21) return false;
      const c = nearest(s);
      return abs(channel(x, s, c)) > c.width + 1;
    }
    const sand = lo > 560 && lo < 950;
    if (!sand) {
      for (let j = 0; j < 137; j++) {
        const s = place(),
          m = metres(s),
          f = forest(m);
        const u = side() * (j < 19 ? 3.45 + 3.62 * rnd() : 7 + 55 * rnd());
        const x = line(s) + u * span(s);
        if (u > 10 && f > 0.1 && sin((s - x * 1.22) * 0.25) > 0.1) continue;
        if (!dry(x, s) || (m > 595 && m < 1080) || (m >= 1080 && u > -29)) continue;
        if (m < 65 && u > 0 && x < 36) continue;
        if (m > 537 && m < 610 && abs(u) < (m - 537) * 0.88) continue;
        const h = (9 + rnd() * 11) * (0.72 + 0.53 * f);
        tree(x, s, h, (0.18 + 0.35 * rnd()) * (0.7 + f * 0.49));
      }
    }
    // Grass trees stand off the driving line: loose clusters in the dry
    // eucalypt forest, wind-tilted singles on the Sandblow dunes. Purely
    // decorative — no obstacle entries, difficulty untouched. Patches past
    // the forest limit (lo >= 950) grow nothing.
    const gt = stream(7731 + lo),
      gtPick = (items) => items[Math.floor(gt() * items.length)];
    const grassTree = (x, s, tilt) => {
      const ground = height(x, s),
        w = 0.13 + 0.13 * gt(),
        h = 0.8 + 2.6 * gt();
      gtTrunks(point(x, ground - 0.06, s), w, h, w, color(gtPick(gtTrunkTints)), rot(gt() * 2 * PI));
      const k = 0.5 + 0.14 * h,
        crownY = ground - 0.06 + h - 0.05 * k;
      const crownAt = gtCrowns(
        point(x, crownY, s),
        k,
        k,
        k,
        color(gtPick(gtCrownTints)),
        tilt ?? rot(gt() * 2 * PI),
      );
      if (gt() < 0.18) {
        const r = 0.05 + 0.05 * gt(),
          hs = 0.8 + 1.4 * gt();
        spikeCrowns.push(...crownAt.clone().multiply(crownBox).elements);
        gtScapes(point(x, crownY, s), r, hs, r, color(gtPick(gtScapeTints)), tilt ?? rot(gt() * 2 * PI));
      }
    };
    if (lo < 950) {
      if (sand) {
        for (let j = 0, n = Math.floor(gt() * 3); j < n; j++) {
          const s = lo + 48 * gt(),
            m = metres(s);
          const u = (gt() < 0.5 ? -1 : 1) * (width(m) + 0.8 + gt() * 8);
          const x = line(s) + u * span(s);
          if (!dry(x, s)) continue;
          const wind = gt() * 2 * PI;
          grassTree(
            x,
            s,
            new T.Quaternion().setFromAxisAngle(new T.Vector3(-sin(wind), 0, cos(wind)), 0.1 + 0.2 * gt()),
          );
        }
      } else {
        for (let c = 0, clusters = 1 + Math.floor(gt() * 3); c < clusters; c++) {
          const s_c = lo + 48 * gt(),
            dir = gt() < 0.5 ? -1 : 1,
            spread = 6 + 14 * gt();
          for (let j = 0, members = 3 + Math.floor(gt() * 6); j < members; j++) {
            const s = s_c + 6 * (gt() + gt() - 1),
              m = metres(s);
            if (forest(m) <= 0.24) continue;
            const u = dir * (width(m) + 0.5 + gt() * gt() * spread);
            const x = line(s) + u * span(s);
            if (!dry(x, s)) continue;
            grassTree(x, s, null);
          }
        }
      }
    }
    for (let i = 0; i < (sand ? 145 : 835); i++) {
      const s = place(),
        m = metres(s),
        f = forest(m),
        dir = side();
      const d = width(m) - 0.28 + 11 * rnd() ** 2,
        u = dir * d;
      const x = line(s) + u * span(s),
        y = height(x, s);
      if (!dry(x, s)) continue;
      if (m > 558 && abs(sin(s * 0.17 + x * 0.87) + 0.57 * sin(0.31 * s)) < 1.16) continue;
      if (m > 1050 && (dir > 0 || d < 9)) continue;
      if (m < 61 && dir > 0) continue;
      if (f > 0.16 && i < 157 && d > 2.28) {
        const big = i < 17 && d > 3.4;
        const h = big ? 2.1 + rnd() * 5 : 0.08 + 0.55 * rnd();
        const size = big ? 1.3 + rnd() * 1.4 : 0.43 + rnd() * 0.76;
        const base = point(x, y - 0.19, s),
          head = point(x + sin(s) * h * 0.094, y + h, s + 0.11 * h * cos(x));
        if (big) {
          const knee = base.clone().lerp(head, 0.52);
          branch(base, head, 0.124, color(0x8d7654));
          anchor(x, s, 0.11, base, knee, head);
        }
        const a = turn();
        for (let j = 0; j < (big ? 12 : 7); j++) {
          const shade = color(pick([0x80b940, 0x529442, 0x94bd50, 0x387242, 0x65a14b]));
          const w = size * (0.74 + rnd() * 0.56);
          fern(head, 1.62 * w, w, w, shade, rot(a + j * 2.4, rnd() * 0.89 - 0.64, 0.26 * rnd()));
        }
      } else {
        const w = 0.42 + rnd() ** 2 * 1.21;
        const shade = color(
          pick(
            f > 0.23 ? [0x51832d, 0x83a43a, 0x4d7336, 0x7b8b33] : [0xb7ab58, 0xb1b44b, 0xd2b867, 0x7f8932],
          ),
        );
        tuft(point(x, y - 0.06, s), w, w, w, shade, rot(turn()));
      }
    }
    if (!sand)
      for (let i = 0; i < 690; i++) {
        const s = place(),
          m = metres(s),
          u = side() * (width(m) - 0.14 + 1.56 * (rnd() - 0.5) + 0.85 * rnd());
        const x = line(s) + u * span(s);
        if (forest(m) < 0.16 || !dry(x, s)) continue;
        const w = 0.03 + 0.13 * rnd();
        fallen(
          point(x, height(x, s) + 0.016, s),
          w,
          1,
          0.35 * w,
          color(pick([0x704a22, 0xb27b37, 0x443523, 0xabb042])),
          rot(turn(), 0.21 * rnd()),
        );
      }
    // A second, lower canopy behind the trunks keeps the horizon under cover.
    const cover = stream(281 + lo);
    if (!sand)
      for (let j = 0; j < 176; j++) {
        const s = lo + 48 * cover(),
          m = metres(s),
          side = j % 2 ? 1 : -1;
        const x = line(s) + side * (9 + 37 * cover());
        if (forest(m) < 0.28 || !dry(x, s)) continue;
        const w = 3 + 8 * cover(),
          y = height(x, s);
        thicket(
          point(x, y + w * 0.23, s),
          w,
          w * 0.84,
          w,
          color(j % 3 ? 0x446f39 : 0x63903c),
          rot(cover() * 6.28, -0.21),
        );
      }
    // Low, continuous woodland fringes the lake and the foredunes. Keep
    // the ocean side clear all the way to the horizon.
    if (lo < 96 || lo > 490)
      for (let j = 0; j < 365; j++) {
        const s = lo + 48 * cover(),
          m = metres(s),
          lake = m < 96,
          beach = m > 1000;
        let x;
        if (lake) {
          const side = j % 2 ? 1 : -1;
          const dx = Math.sqrt(Math.max(0, 1 - ((s - 13) / 58) ** 2)) * 71;
          x = 69 + side * (dx + cover() * 15);
          if (x < line(s) + 4 || lakeEdge(x, s) < 4.6) continue;
        } else if (beach) {
          x = coast(s) - 26 - 5.1 * sin(0.12 * s) - cover() * 43;
          if (x > line(s) - 7.7) continue;
        } else {
          x = line(s) + (j % 2 ? 1 : -1) * (58 + 12 * sin(s * 0.099) + cover() * 34);
          if (m < 553) continue;
        }
        const w = (4.5 + cover() * 6) * (lake ? 1.23 : beach ? 0.84 : 0.54);
        const y = height(x, s) + w * (0.14 + 0.27 * cover());
        const tint = color([0x374e2b, 0x536b32, 0x727e3a, 0x456234, 0x6c8441][j % 5]);
        const rotation = rot(cover() * 6.28, -0.28);
        if (lake || beach) x = clearTrack(x, s, w, rotation, lake ? 1 : -1);
        thicket(point(x, y, s), w * 1.35, w, w, tint, rotation);
      }
    if (rooted.length) {
      const clear = (x, s) => abs(offset(x, s)) > width(metres(s)) - 0.2;
      group.add(rootMesh(rooted, roots, clear, [], 9043 + lo, height));
    }
    for (const mesh of [...group.children]) {
      if (!mesh.isInstancedMesh) continue;
      if (!mesh.count) group.remove(mesh);
      else if (mesh.material === tussock[1]) grass.add(mesh);
      else if (mesh.material === gtScapePair[1]) {
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.setAttribute(
          'sprayBox',
          new T.InstancedBufferAttribute(new Float32Array(spikeCrowns), 16),
        );
      }
    }
    if (poles)
      for (const mesh of group.children) {
        const far = simpler(mesh, poles);
        if (far) shapes.push({ mesh, near: mesh.geometry, far });
      }
  }
  return (t, c) => {
    gust.value.set(t, 0.2);
    grass.press(t, c);
    const reach = c.s < 82 ? 161 : c.s > 520 ? 215 : 108;
    for (const { lo, group, shapes } of patches) {
      group.visible = lo < c.s + reach && lo + 48 > c.s - reach;
      const distant = lo > c.s + FAR || lo + 48 < c.s - FAR;
      for (const { mesh, near, far } of shapes) mesh.geometry = distant ? far : near;
    }
  };
}
