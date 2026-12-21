import { seam, erosion } from './climb.js';
import * as T from 'three';
import { outcrops } from '../playground/rocks.js';
import { ground, road, smooth as ramp } from '../crossing/drive.js';
import { hutSite, side, wet, pit, red, rut } from './route.js';
const { abs, sin, cos, max } = Math;
const cols = 192,
  join = 1770;
export function point(i) {
  const j = Math.floor(i / (cols + 1)),
    u = (i % (cols + 1)) - cols / 2;
  const s = 80 + (join - j) * (j <= join ? 0.2 : 0.25) + max(0, 40 - j) * 1.65 - max(0, j - 2150) * 1.3;
  const f = ramp(73, 88, s);
  const x =
    road(s) * f +
    u * (0.25 - 0.08 * f) +
    Math.sign(u) * (0.37 * max(0, abs(u) - 64) + 2.6 * max(0, abs(u) - 78));
  return [x, s];
}
export function bed() {
  return new T.PlaneGeometry(1, 1, cols, 2170).rotateX(-Math.PI / 2);
}
const quartz = new T.Color(0xc8a17b),
  basalt = new T.Color(0x766357),
  tex = new T.Color(0xdd9251);
const rust = new T.Color(0xb84720),
  shade = new T.Color(0x4f3021),
  clay = new T.Color(0x8d391b),
  moss = new T.Color(0x54642a),
  gravel = new T.Color(0xc49059);
export function tint(c, x, s, m) {
  const a = x - road(s),
    r = 1 - ramp(0.06, 0.43, abs(rut(a, s))),
    w = wet(s);
  const edge = ramp(1.56, 3.04, side(a, s) + m * 0.51 - ramp(409, 418, s) * 1.66);
  const mix = gravel
    .clone()
    .lerp(rust, 0.42 + 0.48 * red(s))
    .lerp(clay, w)
    .lerp(shade, pit(a, s))
    .lerp(moss, edge);
  mix.multiplyScalar((1 - 0.23 * r - 0.19 * edge + 0.19 * m + 0.08 * cos(2 * x + s)) * (1 - 0.19 * w));
  if (s > 209 && s < 394 && abs(a) < 6) {
    const stone = seam(a, s, true),
      cut = erosion(a, s) - seam(a, s);
    const q = sin(4 * a + 0.77 * s) + 0.52 * cos(8 * s - 1.2 * x);
    mix.lerp(tex, red(s) * (0.63 + 0.16 * m) * (1 - edge));
    mix.lerp(basalt.clone().lerp(quartz, 0.55 + 0.19 * q + 0.15 * m), ramp(0.07, 0.72, stone + 0.13 * m));
    mix.multiplyScalar(1 + 0.16 * m + 0.066 * q + 0.43 * Math.min(0, cut) - 0.22 * ramp(0.02, 0.18, -cut));
  }
  // Shade the soil where the sleepers and step block the sky.
  if (abs(s - hutSite.s) < 3.5) {
    const dx = abs(x - road(hutSite.s) - hutSite.offset),
      dz = hutSite.s - s;
    const base = max(dx - 1.82, abs(dz) - 2.38);
    const step = max(dx - 0.85, abs(dz - 2.62) - 0.26);
    mix.multiplyScalar(0.3 + 0.7 * ramp(0, 0.46, Math.min(base, step)));
  }
  c.lerp(mix, ramp(72, 82, s));
}
export function crags(scene, obstacles, geo) {
  const field = [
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
  ];
  const place = (form, rnd) => {
    for (const r of field) form(...r);
    for (let i = 0; i < 44; i++) {
      const s = 84 + rnd() * 19,
        r = 0.39 + rnd() * 1.26;
      form((i % 2 ? 1 : -1) * (3.6 + rnd() * 2.6), s, r, 0.81 * r, r * (0.52 + rnd() * 0.51));
    }
    for (let i = 0; i < 725; i++) {
      const r = 0.018 + 0.073 * rnd() ** 2;
      form((rnd() - 0.5) * 8, 81 + rnd() * 51, r, r * 0.71, r * 0.48, rnd() * 3, true);
    }
  };
  function shade(footprints) {
    const { position: p, color: c } = geo.attributes;
    for (const { x, s, rx, rz } of footprints) {
      const row = join - Math.round((s - 80) * 5),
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
  outcrops(scene, obstacles, geo, { line: road, height: ground, round: true, place, shade });
}
export function forest(gum, rnd) {
  for (let i = 0; i < 1400; i++) {
    const s = rnd() * 441 - 20,
      a = (rnd() - 0.5) * 112,
      x = road(s) + a;
    if (
      side(a, s) < 5.7 ||
      abs(s - 43 - 1.4 * sin(x * 0.28) - 0.09 * x) < 13 ||
      (s > 399 && a > -6) ||
      (s > 404 && abs(a) < 10)
    )
      continue;
    if (a > 0 && ((s > 98 && s < 128) || (s > 173 && s < 214) || (s > 242 && s < 267)) && a < 22) continue;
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
  for (let s = 71; s < 406; s += 3.36) {
    const left = rnd() < 0.56;
    if (!left && ((s > 98 && s < 127) || (s > 173 && s < 214) || (s > 242 && s < 267) || s > 386)) continue;
    const a = (left ? -1 : 1) * (3.25 + 1.92 * rnd());
    if (side(a, s) < 3.1) continue;
    // Two uphill limbs of the gum below Split Gully break through the shelf.
    const trim = !left && abs(s - 343.16) < 0.1 ? { limbs: [1, 3] } : undefined;
    gum(road(s) + a, s, (9 + 7 * rnd()) * (s > 210 ? 0.77 : 1), undefined, trim);
  }
  for (const [a, s] of [
    [3.14, 153],
    [-5.1, 166],
    [-3.2, 233],
    [3.78, 265],
  ])
    gum(road(s) + a, s, 11);
}
