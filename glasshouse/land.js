import { climbingLine } from './lines.js';
import { junctions } from './signs.js';
import * as T from 'three';
import { height, line, width, beds, seam, wash, band, base, branch, ends, offset } from './route.js';
import { ledges } from './forks.js';
import { ramp } from '../playground/course.js';
import { scarp, scree } from '../ridge/stone.js';
import { addSandstone } from '../crossing/sandstoneView.js';
import { stream, fracture } from '../crossing/fracture.js';
import { lightRidge } from '../ridge/light.js';
import { details, mountains, understorey } from './scenery.js';
const { sin, cos, abs, max } = Math;
const [clay, dust, iron, earth, lichen, rock, shade] = [
  0xc07138, 0xf5c281, 0xb74d24, 0x835432, 0x6c7138, 0xc8a47e, 0x69361c,
].map((c) => new T.Color(c));
// Concentrate samples under the tyres of each branch. Interpolate the gaps
// through the bush. One continuous mesh leaves no cracks at either junction.
const cols = 252,
  rows = 2750;
function sampleRow(s) {
  const centres = [line(s)];
  if (s > 151) centres.push(line(s, 1));
  if (s > 293) centres.push(line(s, 2));
  const xs = [];
  if (s <= 151) {
    for (let u = -126; u <= 126; u++)
      xs.push(
        centres[0] + u * 0.117 + Math.sign(u) * (0.31 * max(0, abs(u) - 67) + 1.65 * max(0, abs(u) - 91)),
      );
    return xs;
  }
  // Add a dense strip to each road, then invert the cumulative sampling density.
  const lo = centres[0] - 85,
    hi = centres.at(-1) + 85,
    points = [lo, hi];
  for (const x of centres) for (const r of [4.3, 8, 16, 32]) points.push(x - r, x + r);
  points.sort((a, b) => a - b);
  const weights = [0];
  for (let i = 1; i < points.length; i++) {
    const mid = (points[i] + points[i - 1]) / 2;
    const d = Math.abs(offset(mid, s));
    weights.push(
      weights.at(-1) +
        (points[i] - points[i - 1]) *
          (d <= 4.3 ? 1 : d <= 8 ? 0.32 : d <= 16 ? 0.125 : d <= 32 ? 0.064 : 0.03),
    );
  }
  let j = 1;
  for (let i = 0; i <= cols; i++) {
    const u = (weights.at(-1) * i) / cols;
    while (j < points.length - 1 && weights[j] < u) j++;
    xs.push(
      points[j - 1] + ((points[j] - points[j - 1]) * (u - weights[j - 1])) / (weights[j] - weights[j - 1]),
    );
  }
  return xs;
}
function soil() {
  const g = new T.PlaneGeometry(1, 1, cols, rows);
  const { position: p, uv } = g.attributes,
    rgb = new Float32Array(p.count * 3);
  const c = new T.Color(),
    rng = stream(713);
  for (let j = 0; j <= rows; j++) {
    const s = 480 - j * 0.184 + max(0, 24 - j) * 2.7 - max(0, j - 2710) * 1.4;
    const xs = sampleRow(s);
    for (let k = 0; k <= cols; k++) {
      const i = j * (cols + 1) + k,
        x = xs[k],
        b = branch(x, s),
        a = x - line(s, b),
        y = height(x, s),
        d = abs(a),
        edge = d - width(s, Math.sign(a), b);
      const grain =
        0.46 * sin(2.71 * x + 0.36 * s) +
        0.22 * sin(5.1 * x - 2 * s) +
        0.31 * cos(0.93 * x + 0.78 * s) +
        0.28 * (rng() - 0.5);
      const wear = wash(a, s, b),
        rut = abs(abs(a + 0.135 * sin(0.63 * s)) - 0.78);
      const bed = seam(a, s, true, b),
        patch = 0.5 + 0.33 * sin(0.2 * s + 0.63 * x) + 0.16 * cos(1.6 * x + 0.33 * s);
      c.copy(clay)
        .lerp(iron, 0.25 + 0.52 * band(s, 27, 55, 10))
        .lerp(dust, 0.27 + 0.31 * patch + 0.11 * grain + 0.07 * ramp(64, 78, s));
      c.lerp(shade, 0.23 * (1 - ramp(0.08, 0.4, rut)) + 0.6 * ramp(0.03, 0.53, wear));
      c.lerp(rock, ramp(0.025, 0.65, bed + 0.11 * grain));
      c.lerp(earth, ramp(-0.69, 1, edge + 0.48 * grain) * (0.46 + 0.22 * patch));
      c.lerp(lichen, ramp(0.28, 3.45, edge + 0.66 * grain) * (0.68 + 0.29 * patch));
      c.lerp(earth, ramp(ends[b], ends[b] + 10, s) * 0.79);
      if (s > 163 && b !== 0)
        c.lerp(
          b === 2 ? shade : iron,
          (b === 2 ? 0.39 : 0.23) * (1 - ramp(0, 1.4, edge)) * (0.65 + patch * 0.4),
        );
      c.multiplyScalar(
        (1 + 0.19 * grain + 0.06 * cos(x * 4 + s) - 0.28 * ramp(0.01, 0.75, wear)) *
          (1 - 0.29 * ramp(1, 7, edge)),
      );
      // Worn clay in the existing ground colours. No extra meshes or collision changes.
      const path = climbingLine(s, b);
      if (path && d < 2.7) {
        const tyre = abs(abs(a - path.offset(s)) - 0.78);
        c.lerp(dust, path.fade(s) * (1 - ramp(0.1, 0.27, tyre)) * (0.85 + 0.12 * grain));
      }
      c.toArray(rgb, 3 * i);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, x / 5.5, s / 5.5);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}
function forest(gum, rnd) {
  for (let i = 0; i < 980; i++) {
    const s = -30 + rnd() * 225,
      a = (rnd() - 0.5) * 116;
    if (abs(a) < width(s, Math.sign(a)) + 1.75 || (a > 0 && s > 136 && a < 37) || (s > 148 && a > -6))
      continue;
    if (a > 0 && a < 19 && ((s > 49 && s < 70) || (s > 91 && s < 107))) continue;
    if (s <= 151) gum(line(s) + a, s, 7 + rnd() * 14);
  }
  for (const [a, s, h] of [
    [-7.7, 2, 13],
    [8.5, 4, 16],
    [-8.2, 14, 18],
    [6.7, 19, 14],
    [-3.8, 24, 16],
    [3.65, 29, 14],
    [-3.19, 33, 13],
    [4.62, 38, 16],
    [-2.81, 42.4, 12],
    [3.35, 47, 12],
    [-4.54, 51.2, 15],
    [7.6, 57, 13],
    [-8.2, 59, 12],
    [-7.9, 67, 18],
    [5.3, 70, 14],
    [-4.29, 74, 15],
    [4.7, 81, 16],
    [-3.93, 86, 14],
    [3.6, 88, 15],
    [-8.38, 95, 16],
    [8.5, 98, 15],
    [-8.02, 103, 13],
    [3.68, 109, 18],
    [-3.4, 114, 12],
    [4.66, 118, 12],
    [-3.78, 123.6, 16],
    [3.48, 127, 14],
    [-3.44, 132, 13],
    [3.8, 136, 14],
    [-6.95, 141, 15],
    [-8.2, 148, 18],
  ])
    gum(line(s) + a, s, h);
  const rng = stream(24812);
  for (let i = 0; i < 2300; i++) {
    const s = 151 + rng() * 338,
      x = line(s) - 48 + rng() * (96 + line(s, 2) - line(s));
    const b = branch(x, s),
      a = offset(x, s);
    if (abs(a) < width(s, Math.sign(a), b) + 1.9 || s > ends[b] - 7) continue;
    if ((b === 0 && a < 0 && s > 310 && s < 342) || (s < 177 && abs(a) < 14)) continue;
    gum(x, s, 7 + rng() * 14);
  }
  for (let b = 0; b < 3; b++) {
    // Trees on both shoulders just above the difficult lips for a solo winch.
    for (let s = b === 2 ? 319 : 177; s < ends[b] - 6; s += 7 + rng() * 5) {
      const dir = rng() > 0.5 ? 1 : -1;
      const x = line(s, b) + dir * (width(s, dir, b) + 1.27);
      if (abs(offset(x, s)) >= width(s, dir, b) + 0.9) gum(x, s, 12 + rng() * 6);
    }
  }
  // Keep the two high lookouts open at eye level. The lower finish is enclosed forest.
  for (let b = 0; b < 3; b++) {
    for (let i = 0; i < 156; i++) {
      const s = ends[b] - 6 + rng() * 58,
        x = line(ends[b], b) + (rng() - 0.5) * 67;
      if (branch(x, s) !== b || (s < ends[b] + 9 && abs(x - line(s, b)) < 9)) continue;
      const depth = height(line(ends[b], b), ends[b]) - height(x, s);
      const h = b === 2 ? 9 + rng() * 11 : Math.min(6 + rng() * 10, depth + 1.6 + rng() * 2.6);
      if (h > 3.4) gum(x, s, h);
    }
    const dir = b === 0 ? -1 : 1;
    gum(line(ends[b], b) + dir * 7.6, ends[b] + 1.5, 13);
    gum(line(ends[b], b) - dir * 8.2, ends[b] - 2.5, 8.8);
  }
}
function stone() {
  const pieces = scarp(beds, [77.6, 121.2, 129.1]);
  // One fractured face with the high side extending back under the bank.
  for (const [s, sign, run, depth] of [
    [77.6, 1, 6.4, 1.41],
    [85.8, -1, 3.4, 1.05],
    [121.2, -1, 4.6, 1.14],
    [129.1, 1, 3.85, 1.28],
  ]) {
    const pt = (a, t) => [line(s + t) + sign * a, s + t];
    const edge = [
      pt(1.47, 0.64),
      pt(2.91, -1.56),
      pt(5.9, -2.1),
      pt(6.43, run),
      pt(2.13, run - 0.17),
      pt(1.35, run * 0.43),
    ];
    const seeds = [
      [1.75, 0.62, 0.61],
      [3.43, 0.16, 0.93],
      [2.3, run * 0.52, 0.84],
      [4.1, run * 0.67, 1.29],
      [2.95, run, 0.7],
      [5.84, run * 0.24, 1.65],
    ].map(([a, t, h]) => [...pt(a, t), base(s + t) + depth * h, a > 3]);
    pieces.push(...fracture('cut', edge, seeds, Math.round(s * 100), -0.31 * sign, 1.8));
  }
  for (let b = 0; b < 3; b++) {
    pieces.push(...scarp(ledges[b], [189, 242, 339, 383, 326, 404, 413, 418], (s) => line(s, b)));
  }
  return pieces;
}
export function landscape(scene, sun, plants, stoneMap, evening) {
  const g = soil(),
    mat = new T.MeshLambertMaterial({ vertexColors: true, map: stoneMap() });
  const land = new T.Mesh(g, mat);
  land.name = 'ford terrain';
  land.userData.wide = true;
  // Every second row and column of the ground is skipped beyond 16 m on the TV, and beyond 60 m on a
  // computer (crossing/tvScenery.js).
  if (globalThis.tvConvoy) land.userData.fine = [0, cols];
  else if (!globalThis.matchMedia?.('(pointer: coarse)').matches)
    Object.assign(land.userData, { fine: [0, cols], close: 60 });
  land.receiveShadow = true;
  scene.add(land);
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  const shadeRock = addSandstone(
    scene,
    obstacles,
    g,
    stone(),
    [...scree(beds), ...ledges.flatMap((strata, b) => scree(strata, (s) => line(s, b)))],
    true,
  );
  plants(scene, obstacles, forest);
  junctions(scene, obstacles);
  understorey(scene);
  details()(scene, -16);
  details()(scene, 80);
  for (let b = 0; b < 3; b++) {
    const start = b === 2 ? 304 : 165;
    for (let i = start; i < ends[b]; i += 96) details()(scene, i, b);
    understorey(scene, start, ends[b], b);
  }
  evening(scene);
  const horizon = mountains(scene);
  scene.fog = new T.FogExp2(0xf0d9ba, 0.009);
  lightRidge(scene, sun);
  sun.position.set(123, 134, -157);
  sun.target.position.set(0, 14, -80);
  Object.assign(sun.shadow.camera, { left: -78, right: 78, bottom: -89, top: 89, near: 1, far: 350 });
  sun.shadow.mapSize.set(3072, 3072);
  scene.children.find((o) => o.isHemisphereLight).intensity = 1.66;
  sun.intensity = 3.97;
  let origin = { x: 0, s: 70 };
  return {
    obstacles,
    shadeRock,
    water(t, c) {
      horizon(c);
      if (Math.hypot(c.x - origin.x, c.s - origin.s) > 53) {
        origin = { x: c.x, s: c.s };
        const y = c.y;
        sun.target.position.set(c.x, y, -c.s - 7);
        sun.position.copy(sun.target.position).add(new T.Vector3(123, 120, -77));
        sun.shadow.needsUpdate = true;
      }
      const first = max(0, Math.floor((480 - c.s - 145) / 0.184));
      const end = Math.min(rows, Math.ceil((480 - c.s + 145) / 0.184));
      g.setDrawRange(first * cols * 6, (end - first) * cols * 6);
    },
  };
}
