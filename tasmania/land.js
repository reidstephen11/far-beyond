import { treeWind, wheelMarks, fernDrops } from './vegetation.js';
import { atmosphere } from './air.js';
import { landmarks } from './landmarks.js';
import { signs } from './markers.js';
import { wetEarth } from './shade.js';
import { forest } from './forest.js';
import { pools } from './water.js';
import { forestFloor } from '../forest/floor.js';
import { treeRoots } from '../crossing/roots.js';
import * as T from 'three';
import {
  line,
  height,
  bank,
  rut,
  softness,
  end,
  station,
  scale,
  splitX,
  fork,
  offset,
  level,
  hills,
  channel,
  at,
  shelf,
} from './route.js';
import { ramp } from '../playground/course.js';
import { stream } from '../crossing/fracture.js';

const { sin, cos, abs, min, max } = Math;
export function terrain() {
  const n = 96,
    rows = Math.ceil((end + 64) / 0.2);
  // Use the same triangles for suspension contact and rendering. At Windthrow
  // stretch just the centre cells so both branches keep fine wheel detail.
  const g = new T.PlaneGeometry(1, 1, n, rows),
    { position: p, uv } = g.attributes;
  const col = new Float32Array(p.count * 3),
    film = new Uint8Array(p.count),
    color = new T.Color(),
    rnd = stream(249);
  const [earth, clay, silt, moss, bare, peat, stone, straw] = [
    0x886748, 0xba9160, 0x483528, 0x536133, 0x473a26, 0x34271f, 0x94918a, 0x977444,
  ].map((v) => new T.Color(v));
  for (let j = 0; j <= rows; j++) {
    const s = end + 24 - j * 0.2,
      m = station(s),
      centre = line(s),
      spread = scale(s);
    const gap = fork(s) ? Math.max(0, splitX - centre) : 0;
    const f = ramp(0, 10, gap);
    const creek = m > 297 && m < 349,
      gravel = (m > 370 && m < 517) || m > 1154;
    for (let k = 0; k <= n; k++) {
      const u = k - n / 2;
      const dx = u * 0.144 * spread + Math.sign(u) * (max(0, abs(u) - 34) * 0.31 + max(0, abs(u) - 41) * 7.8);
      // Keep the two inner edges ordered while the lanes part and rejoin.
      const leftStep = min(0.205 * spread, gap / 40),
        rightStep = min(0.205, gap / 40);
      const branch =
        u <= -3
          ? (u + 20) * leftStep
          : u >= 3
            ? gap + (u - 20) * rightStep
            : 17 * leftStep + ((u + 3) / 6) * (gap - 17 * (leftStep + rightStep));
      const x =
          centre +
          dx * (1 - f) +
          f * (branch + Math.sign(u) * (max(0, abs(u) - 39) * 0.67 + max(0, abs(u) - 43) * 8)),
        a = offset(x, s),
        y = height(x, s),
        i = j * (n + 1) + k;
      const edge = (abs(a) - bank(s, Math.sign(a))) / spread;
      const fleck =
        0.23 * cos(x * 5 - 2 * s) +
        0.22 * sin(2 * x + 0.78 * s) +
        0.25 * sin(s * 0.24 + x * 1.76) +
        0.38 * (rnd() - 0.5);
      const dry = hills(m) || gravel ? 1 : ramp(0, 0.31, y - level(m));
      // Pool the sky reflection in the pressed wheel marks, not in the moss.
      const grooves = 1 - ramp(0.09, 0.46, rut(a, s));
      film[i] = 255 * (1 - ramp(-0.45, 0.6, edge)) * (gravel ? 0.48 : 0.34 + 0.65 * grooves);
      color
        .copy(earth)
        .lerp(clay, 0.46 + 0.4 * fleck)
        .lerp(silt, 0.68 * (1 - ramp(0.01, 0.38, rut(a, s))) + 0.25 * softness(x, s))
        .lerp(peat, 0.82 * (1 - dry))
        .lerp(bare, ramp(-0.85, 0.31, edge + 0.54 * fleck))
        .lerp(moss, ramp(-0.16, 1.85, edge + fleck) * (0.76 + 0.22 * sin(s * 0.81 + x * 0.7)));
      if (m > 158 && edge < 0.4) {
        const hard =
          gravel ||
          (hills(m) && (abs(a / spread) > 2.14 || (m < 286 && a < -0.95))) ||
          (creek && abs(a - shelf(m)) < 1.64);
        if (hard) color.lerp(stone, 0.61 + 0.24 * fleck);
        if (m > 518 && abs(a) > 1.9 && m < 1153) color.lerp(clay, 0.33 * dry);
      }
      if ((m > 510 && m < 697) || m > 961) color.lerp(straw, 0.48 * ramp(0.1, 1.3, edge));
      color.multiplyScalar((1 + 0.44 * fleck) * (1 - 0.34 * ramp(0, 5, edge)));
      color.toArray(col, 3 * i);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, x / 3.8, s / 3.8);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setAttribute('film', new T.BufferAttribute(film, 1, true));
  g.computeVertexNormals();
  return g;
}
function trees(gum, rnd, lo, hi) {
  const open = (m) => (m > 515 && m < 700) || m > 952;
  for (let i = 0; i < 720; i++) {
    const s = lo + rnd() * (hi - lo),
      m = station(s),
      a = (rnd() - 0.5) * 114,
      x = line(s) + a;
    if (abs(offset(x, s)) < bank(s, Math.sign(a)) + 2.8 || m > 1150 || abs(channel(x, s)) < 17) continue;
    if (
      (open(m) && (abs(a) < 23 || rnd() < 0.75)) ||
      (m > 840 && m < 922 && a > 0) ||
      (m > 387 && m < 497 && a < 0 && a > -15)
    )
      continue;
    gum(x, s, open(m) ? 5 + 6 * rnd() : 9 + 14 * rnd());
  }
  for (const dir of [-1, 1]) {
    for (let s = lo + 2; s < hi; s += 6.9 + 6.2 * rnd()) {
      const m = station(s),
        a = dir * (bank(s, dir) + 1.26 + rnd() * 1.23),
        x = line(s) + a;
      if (open(m) || abs(channel(x, s)) < 16.5 || abs(offset(x, s)) < bank(s, dir) + 1) continue;
      if ((m > 840 && m < 922 && a > 0) || (m > 387 && m < 497 && a < 0)) continue;
      gum(x, s, 14 + 6 * rnd());
    }
  }
}
// Keep the original plant positions, but let each camera skip short stretches
// independently. Otherwise a single visible fern draws 143 m of forest.
function splitForest(source, lo, hi, scene, sections, grass, ferns) {
  const count = 5,
    step = (hi - lo) / count;
  const patches = Array.from({ length: count }, (_, i) => {
    const group = new T.Group();
    group.matrixAutoUpdate = false;
    group.visible = lo + i * step < 100;
    scene.add(group);
    sections.push({ lo: lo + i * step, hi: lo + (i + 1) * step, group });
    return group;
  });
  const colour = new T.Color();
  for (const mesh of source.children) {
    if (!mesh.count) continue;
    const roots = mesh.userData.roots;
    if (roots) treeWind(mesh.material, mesh.geometry.type === 'CylinderGeometry');
    const bins = patches.map(() => []);
    for (let i = 0; i < mesh.count; i++) {
      const s = -mesh.instanceMatrix.array[i * 16 + 14];
      bins[max(0, min(count - 1, Math.floor((s - lo) / step)))].push(i);
    }
    bins.forEach((indices, i) => {
      if (!indices.length) return;
      const batch = new T.InstancedMesh(mesh.geometry, mesh.material, indices.length);
      batch.matrixAutoUpdate = false;
      batch.castShadow = mesh.castShadow;
      batch.receiveShadow = mesh.receiveShadow;
      indices.forEach((index, j) => {
        batch.instanceMatrix.copyAt(j, mesh.instanceMatrix, index);
        mesh.getColorAt(index, colour);
        batch.setColorAt(j, colour);
      });
      if (roots) {
        batch.geometry = mesh.geometry.clone();
        batch.geometry.setAttribute(
          'groundY',
          new T.InstancedBufferAttribute(
            Float32Array.from(indices, (index) => roots[index]),
            1,
          ),
        );
      }
      if (mesh.material.name === 'sedge') grass.add(batch);
      if (mesh.material.name === 'fern') ferns.push(batch);
      batch.computeBoundingSphere();
      // Wind can bend the top of a grass blade outside its resting bounds.
      batch.boundingSphere.radius += 0.75;
      patches[i].add(batch);
    });
  }
}

// Keep the tyre contact mesh intact. Trim only the rows sent to each camera,
// including the upside-down camera used for the water. A bounding box covers
// every vertex in a strip, including both edges where it joins the next one.
export function roadView(land) {
  const g = land.geometry,
    { widthSegments: columns, heightSegments: rows } = g.parameters;
  const stride = columns + 1,
    size = columns * 6,
    step = 32;
  const points = g.attributes.position.array,
    boxes = [];
  for (let row = 0; row < rows; row += step) {
    const stop = min(row + step, rows);
    boxes.push(new T.Box3().setFromArray(points.subarray(row * stride * 3, (stop + 1) * stride * 3)));
  }
  const view = new T.Frustum(),
    projection = new T.Matrix4();
  let lo = 0,
    hi = 0;
  land.onBeforeRender = (_, scene, camera) => {
    if (!hi) return; // Keep the initial range for the six loading-time views.
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    let start = lo,
      end = hi;
    while (start < end && !view.intersectsBox(boxes[Math.floor(start / step)]))
      start += step - (start % step);
    while (end > start && !view.intersectsBox(boxes[Math.floor((end - 1) / step)])) end -= end % step || step;
    if (start >= end) g.setDrawRange(0, 0);
    else g.setDrawRange(start * size, (end - start) * size);
  };
  return (row) => {
    lo = max(0, row - 530);
    hi = min(rows, row + 530);
  };
}

export function landscape(scene, sun, plants, stoneMap) {
  const g = terrain();
  const land = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ map: stoneMap(), vertexColors: true, roughness: 0.81 }),
  );
  g.setDrawRange(g.index.count - 820 * 96 * 6, 820 * 96 * 6);
  land.name = 'ford terrain';
  land.receiveShadow = true;
  scene.add(land);
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  const grass = wheelMarks(),
    ferns = [];
  const sections = [],
    maps = {},
    texture = stoneMap();
  for (let lo = -28; lo < end + 16; lo += 143) {
    const hi = lo + 143,
      group = new T.Group();
    plants(group, obstacles, (gum, rnd) => trees(gum, rnd, lo, hi), maps);
    forest(group, texture, lo, hi, maps);
    splitForest(group, lo, hi, scene, sections, grass, ferns);
  }
  const clear = (x, s) => {
    const a = offset(x, s);
    return abs(a) > bank(s, Math.sign(a)) + 0.1;
  };
  const near = obstacles.filter(({ girth, x, s }) => girth && abs(offset(x, s)) < 14);
  for (const mesh of treeRoots(near, maps.bark, clear)) {
    mesh.geometry.computeBoundingBox();
    const { min: back, max: front } = mesh.geometry.boundingBox;
    scene.add(mesh);
    sections.push({ lo: -front.z, hi: -back.z, group: mesh });
  }
  if (scene.userData.weather?.rain ?? true) fernDrops(scene, ferns);
  const posts = signs(scene, obstacles),
    road = roadView(land);
  const animate = landmarks(scene, obstacles);
  scene.fog = new T.FogExp2(0xa4b4b6, 0.03);
  scene.background = new T.Color(0xb1bfc4);
  const sky = scene.children.find((o) => o.isHemisphereLight);
  sky.color.set(0xe2f1ff);
  sky.groundColor.set(0xd8bd9a);
  sky.intensity = 2.23;
  sun.color.set(0xe1e9f4);
  sun.intensity = 2.23;
  sun.target.position.set(0, 0, -28);
  sun.position.set(-38, 62, -65);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 46, bottom: -46, near: 1, far: 178 });
  sun.shadow.normalBias = 0.035;
  sun.shadow.bias = -0.00018;
  const skyWeather = scene.userData.weather ? null : atmosphere(scene, sun, sky);
  const water = pools(scene);
  const shadeRock = wetEarth(land.material);
  return {
    obstacles,
    shadeRock,
    ready: forestFloor(land.material),
    water(t, c) {
      grass.press(t, c);
      skyWeather?.(t, c);
      water(t, c);
      // Keep the chase camera, shadows and scenery beyond 99% fog cover. Drifting fog thins out more slowly.
      const reach = scene.userData.weather?.id === 'fog' ? 91 : min(91, 12 + 2.25 / scene.fog.density);
      for (const { lo, hi, group } of sections) group.visible = c.s > lo - reach && c.s < hi + reach;
      posts(c.s);
      road(Math.round((end + 24 - c.s) * 5));
      if (Math.abs(c.s + sun.target.position.z) > 24) {
        sun.target.position.set(c.x, height(c.x, c.s), -c.s - 8);
        sun.position.copy(sun.target.position).add(new T.Vector3(-38, 62, -37));
        sun.shadow.needsUpdate = true;
      }
      animate(t, c);
    },
  };
}
