import * as T from 'three';
import { outcrops } from '../playground/rocks.js';
import { ground, road, smooth as ramp } from '../crossing/drive.js';
import { side, wet, pit, red, rut } from './route.js';
const { abs, sin, cos, max } = Math;
const cols = 192,
  seam = 1170;
export function point(i) {
  const j = Math.floor(i / (cols + 1)),
    u = (i % (cols + 1)) - cols / 2;
  const s = 80 + (seam - j) * (j <= seam ? 0.2 : 0.25) + max(0, 40 - j) * 1.65 - max(0, j - 1550) * 1.3;
  const f = ramp(73, 88, s);
  const x =
    road(s) * f +
    u * (0.25 - 0.08 * f) +
    Math.sign(u) * (0.37 * max(0, abs(u) - 64) + 2.6 * max(0, abs(u) - 78));
  return [x, s];
}
export function bed() {
  return new T.PlaneGeometry(1, 1, cols, 1570).rotateX(-Math.PI / 2);
}
const rust = new T.Color(0xb84720),
  shade = new T.Color(0x4f3021),
  clay = new T.Color(0x8d391b),
  moss = new T.Color(0x54642a),
  gravel = new T.Color(0xc49059);
export function tint(c, x, s, m) {
  const a = x - road(s),
    r = 1 - ramp(0.06, 0.43, abs(rut(a, s))),
    w = wet(s);
  const edge = ramp(1.56, 3.04, side(a, s) + m * 0.51 - ramp(289, 298, s) * 1.66);
  const mix = gravel
    .clone()
    .lerp(rust, 0.42 + 0.48 * red(s))
    .lerp(clay, w)
    .lerp(shade, pit(a, s))
    .lerp(moss, edge);
  mix.multiplyScalar((1 - 0.23 * r - 0.19 * edge + 0.19 * m + 0.08 * cos(2 * x + s)) * (1 - 0.19 * w));
  c.lerp(mix, ramp(72, 82, s));
}
export function crags(scene, obstacles, geo) {
  for (const round of [true, false]) {
    const field = round
      ? [
          [-2.31, 89, 1.18, 1.08, 1.04],
          [0.72, 91, 0.84, 0.65, 0.2],
          [2.5, 94, 1.29, 1.24, 0.86],
          [-0.87, 96, 0.73, 0.76, 0.26],
          [-2.35, 98, 1.1, 1.45, 0.96],
          [0.3, 99.6, 0.62, 0.62, 0.21],
          [2.32, 100.8, 0.89, 0.6, 0.82],
          [-4.8, 134, 1.31, 0.91, 0.84],
          [3.36, 157, 1.14, 1.57, 0.9],
          [-3.69, 171, 1.26, 0.83, 0.72],
        ]
      : [
          [-2.3, 213, 1.38, 1.22, 0.93, -0.33],
          [-0.69, 214.7, 0.97, 0.78, 0.116, 0.31],
          [2.98, 216, 1.18, 1, 0.69, -0.4],
          [-1.4, 220, 1.14, 0.89, 0.15, -0.38],
          [1.91, 222, 1.25, 0.84, 0.17, 0.26],
          [-2.85, 225, 1.22, 1.09, 0.76, 0.15],
          [0.86, 227, 1.1, 0.95, 0.15, -0.38],
          [2.77, 229, 1.2, 1, 0.87, 0.32],
          [-1.24, 231, 1.21, 0.7, 0.16, -0.2],
          [3.07, 249, 1.11, 0.98, 0.62, 0.23],
          [-1.12, 250, 1.24, 0.91, 0.14, -0.17],
          [-2.62, 253, 1.28, 0.91, 0.78, -0.1],
          [1.16, 255, 1.08, 0.92, 0.107, 0.38],
          [-1.95, 258, 1.38, 0.88, 0.128, -0.32],
          [2.99, 259, 1.01, 0.92, 0.77, -0.31],
          [0.12, 262, 1.41, 0.88, 0.18, -0.38],
          [-2.2, 264, 1, 0.83, 0.74, 0.25],
        ];
    const place = (form, rnd) => {
      for (const r of field) form(...r);
      for (let i = 0; i < 44; i++) {
        const s = round ? 84 + rnd() * 19 : 211 + rnd() * 57,
          r = 0.39 + rnd() * 1.26;
        form(
          (i % 2 ? 1 : -1) * ((s > 241 ? 4.25 : 3.6) + rnd() * 2.6),
          s,
          r,
          0.81 * r,
          r * (0.52 + rnd() * 0.51),
        );
      }
      for (let i = 0; i < 725; i++) {
        const r = 0.018 + 0.073 * rnd() ** 2;
        form(
          (rnd() - 0.5) * 8,
          round ? 81 + rnd() * 51 : 188 + rnd() * 103,
          r,
          r * 0.71,
          r * 0.48,
          rnd() * 3,
          true,
        );
      }
    };
    function shade(footprints) {
      const { position: p, color: c } = geo.attributes;
      for (const { x, s, rx, rz } of footprints) {
        const row = seam - Math.round((s - 80) * 5),
          n = Math.ceil(5 * (max(rx, rz) + 0.68));
        for (let j = row - n; j <= row + n; j++)
          for (let i = (cols + 1) * j + 38; i < (cols + 1) * j + 155; i++) {
            const q = Math.hypot((p.getX(i) - x) / (rx + 0.1), (p.getZ(i) + s) / (rz + 0.1));
            if (q > 1.35) continue;
            const a = 0.49 + 0.51 * ramp(0.5, 1.35, q);
            c.setXYZ(i, c.getX(i) * a, c.getY(i) * a, c.getZ(i) * a);
          }
      }
    }
    outcrops(scene, obstacles, geo, { line: road, height: ground, round, place, shade });
  }
}
export function forest(gum, rnd) {
  for (let i = 0; i < 1090; i++) {
    const s = rnd() * 321 - 20,
      a = (rnd() - 0.5) * 112,
      x = road(s) + a;
    if (
      side(a, s) < 5.7 ||
      abs(s - 43 - 1.4 * sin(x * 0.28) - 0.09 * x) < 13 ||
      (s > 279 && a > -6) ||
      (s > 284 && abs(a) < 10)
    )
      continue;
    if (a > 0 && ((s > 98 && s < 128) || (s > 173 && s < 214) || (s > 231 && s < 247)) && a < 22) continue;
    gum(x, s, (6 + rnd() * 12) * (s > 212 ? 0.72 : 1));
  }
  for (const [x, s, h] of [
    [-8, 1, 14],
    [5, 5, 15],
    [-6.8, 11, 12],
    [1.98, 17, 15],
    [-3.55, 23, 11],
    [8, 28, 13],
    [-5, 57, 14],
    [9.4, 60, 11],
    [4.36, 64.7, 14],
    [-0.25, 59.7, 11],
    [5.9, 26.8, 11],
    [3.94, 23, 10],
  ])
    gum(x, s, h);
  for (let s = 71; s < 286; s += 3.36) {
    const left = rnd() < 0.56;
    if (!left && ((s > 98 && s < 127) || (s > 173 && s < 214) || (s > 230 && s < 247) || s > 266)) continue;
    const a = (left ? -1 : 1) * (3.25 + 1.92 * rnd());
    if (side(a, s) < 3.1) continue;
    gum(road(s) + a, s, (9 + 7 * rnd()) * (s > 210 ? 0.77 : 1));
  }
  for (const [a, s] of [
    [3.14, 153],
    [-5.1, 166],
    [-3.2, 233],
    [3.78, 265],
  ])
    gum(road(s) + a, s, 11);
}
