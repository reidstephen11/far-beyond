import * as T from 'three';
import { outcrops } from '../playground/rocks.js';
import { centre, height, creekLevel, shore, tyre, sand, peat, mire, clay, gravel } from './route.js';
import { ramp } from '../playground/course.js';
import { coast } from './coast.js';
import { surfaceLight } from './surface.js';
const { sin, cos, abs, max } = Math;
const C = (n) => new T.Color(n);
const beach = C(0xffdfa3),
  wet = C(0x9f7a55),
  cliff = C(0xa94826),
  forest = C(0x43572c),
  grit = C(0xb68660),
  mud = C(0x412b21),
  red = C(0x8e341a);
function soil(scene) {
  const cols = 152,
    rows = 1470;
  const geo = new T.PlaneGeometry(1, 1, cols, rows).rotateX(-Math.PI / 2);
  const p = geo.attributes.position,
    colors = [],
    layers = [],
    color = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const u = (i % (cols + 1)) - cols / 2,
      j = Math.floor(i / (cols + 1));
    const s = 277 - j / 5 + max(0, 24 - j) * 2.28 - max(0, j - 1460) * 0.11;
    const x =
      centre(s) + u * 0.155 + Math.sign(u) * (0.57 * max(0, abs(u) - 48) + 3.15 * max(0, abs(u) - 63));
    const y = height(x, s),
      a = x - centre(s),
      d = abs(a);
    const grain =
      0.36 * sin(x * 2 + s * 0.4) +
      0.25 * sin(x * 4 - s * 2) +
      0.11 * cos(x * 11 + s * 4) +
      0.24 * sin(x * 0.81 + s * 0.59);
    const r = 1 - ramp(0.03, 0.36, abs(tyre(x, s)));
    const edge = ramp(1.91, 3.78, d + 0.56 * grain);
    const river = gravel(x, s),
      dune = sand(s),
      slip = clay(s),
      black = peat(s);
    const plants = max(edge, ramp(276, 281, s)) * (1 - river) * max(ramp(39, 62, s), ramp(4, 10, a));
    color
      .copy(cliff)
      .lerp(grit, 0.5 + grain * 0.45)
      .lerp(red, slip)
      .lerp(mud, black * 0.68 + 0.32 * mire(x, s));
    color
      .lerp(grit, river)
      .lerp(beach, dune)
      .lerp(wet, 1 - ramp(0.1, 0.45, y))
      .lerp(forest, plants);
    color.multiplyScalar(
      (1 + 0.22 * grain) * (1 - r * (0.095 + 0.14 * (black + slip))) * (1 - 0.32 * plants),
    );
    p.setXYZ(i, x, y, -s);
    colors.push(color.r, color.g, color.b);
    layers.push(dune * (1 - plants), max(black, slip) * (1 - 0.9 * edge), r);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute('zone', new T.Float32BufferAttribute(layers, 3));
  geo.computeVertexNormals();
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true }));
  m.name = 'ford terrain';
  m.receiveShadow = true;
  scene.add(m);
  surfaceLight(m);
  return geo;
}

function rocks(scene, obstacles, bed, round) {
  const shade = (footprints) => {
    const { color, position } = bed.attributes;
    for (const { x, s, rx, rz, angle } of footprints) {
      const j0 = Math.round((277 - s) * 5),
        r = Math.ceil(5 * (max(rx, rz) + 0.7));
      for (let j = j0 - r; j <= j0 + r; j++) {
        for (let i = 153 * j + 25; i < 153 * j + 128; i++) {
          const dx = position.getX(i) - x,
            dz = position.getZ(i) + s;
          const q = Math.hypot(
            (cos(angle) * dx - sin(angle) * dz) / (rx + 0.06),
            (sin(angle) * dx + cos(angle) * dz) / (rz + 0.06),
          );
          if (q >= 1.28) continue;
          const f = 0.48 + 0.52 * ramp(0.5, 1.28, q);
          color.setXYZ(i, color.getX(i) * f, color.getY(i) * f, color.getZ(i) * f);
        }
      }
    }
  };
  const place = (form, rnd) => {
    const field = round
      ? [
          [-1.87, 165.7, 1, 0.86, 0.67],
          [0.46, 166, 0.58, 0.73, 0.15],
          [2.58, 167, 1.03, 1, 0.71],
          [1.74, 170, 0.84, 0.86, 0.43],
          [-0.93, 171, 0.67, 0.73, 0.18],
          [-2.7, 173, 1.08, 0.86, 0.93],
          [-1.42, 176.4, 0.98, 1.12, 0.51],
          [1.2, 179, 0.89, 0.8, 0.26],
          [-2.23, 182, 1.06, 1.01, 1.1],
          [-0.41, 184, 0.46, 0.65, 0.15],
          [2, 186, 0.72, 0.86, 0.51],
          [-1.57, 189.6, 0.9, 0.97, 0.55],
          [0.84, 190.2, 0.57, 0.66, 0.2],
          [2.42, 192, 0.87, 0.77, 0.63],
          [-0.96, 194, 0.74, 0.63, 0.21],
        ]
      : [
          [-1.84, 76, 1.46, 1.1, 0.53, -0.31],
          [0.87, 76.4, 1.34, 1.11, 0.19, -0.26],
          [-0.61, 79.84, 1.67, 0.92, 0.218, 0.26],
          [2.41, 80.58, 1.26, 1.14, 0.59, 0.31],
          [1.46, 85, 1.79, 1.25, 0.35, -0.32],
          [-1.48, 85.7, 1.12, 1, 0.18, -0.31],
          [-1.62, 90, 1.6, 1.16, 0.4, 0.25],
          [1, 90.81, 1.24, 0.85, 0.197, 0.24],
          [-2.33, 94.76, 1.53, 1.43, 0.66, 0.35],
          [0.24, 95.6, 1.26, 1.25, 0.217, 0.33],
          [2.5, 96.24, 1.13, 1.16, 0.39, 0.33],
          [1.3, 99.8, 1.64, 1.31, 0.38, -0.43],
          [-1.19, 100.81, 1.23, 0.98, 0.17, -0.39],
        ];
    for (const item of field) form(...item);
    const base = round ? 163 : 74;
    for (let i = 0; i < 50; i++) {
      const s = base + 30 * rnd(),
        r = 0.45 + 1.3 * rnd() ** 2;
      form(
        i % 2 ? 5.45 + 1.62 * rnd() : -3.45 - 2 * rnd(),
        s,
        r,
        r * (0.63 + 0.41 * rnd()),
        r * (0.65 + 0.74 * rnd()),
      );
    }
    for (let i = 0; i < 90; i++) {
      const r = 0.115 + 0.25 * rnd() ** 2;
      form((rnd() - 0.5) * 6.9, base + 30 * rnd(), r, r * (0.61 + 0.3 * rnd()), r * (0.27 + 0.25 * rnd()));
    }
    for (let i = 0; i < 710; i++) {
      const r = 0.018 + 0.077 * rnd() ** 3;
      form(
        (rnd() - 0.5) * 10,
        base - 4 + 39 * rnd(),
        r,
        r * (0.42 + 0.48 * rnd()),
        r * (0.4 + 0.24 * rnd()),
        rnd() * 3,
        true,
      );
    }
  };
  outcrops(scene, obstacles, bed, { height, line: centre, shade, place, round });
}

export function trainingScene(scene, obstacles, plants, creek) {
  const bed = soil(scene);
  obstacles.push({ terrain: true, points: bed.attributes.position.array, indices: bed.index.array });
  rocks(scene, obstacles, bed, false);
  rocks(scene, obstacles, bed, true);
  plants(scene, obstacles);
  const flow = creek(scene),
    m = scene.getObjectByName('flowing creek');
  const g = m.geometry,
    p = g.attributes.position,
    d = g.attributes.depth;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      s = 179 + (-p.getZ(i) - 43) * 0.54;
    p.setXYZ(i, x, creekLevel, -s);
    d.setX(i, creekLevel - height(x, s));
  }
  const ocean = coast(scene, obstacles, shore);
  const water = (time, c) => {
    flow(time, c);
    ocean(time, c);
  };
  return { obstacles, water, shadeRock: () => {} };
}
