import { ground, road, bar, smooth } from './drive.js';
import { chunk, fracture, rubble, stream } from './fracture.js';

export const exitLine = (s) => bar(s) + (road(s) - bar(s)) * smooth(50, 57, s);

// Tilted, fractured ribs continue into both banks. Heights are absolute metres
// above creek level. Null cells are eroded through to the original terrain.
export function exitLedges() {
  return fracture(
    'far',
    [
      [-2.8, 53.85],
      [-1.1, 52.25],
      [2.7, 51.63],
      [5.01, 51.96],
      [8.93, 54.74],
      [10.03, 57.7],
      [8.21, 59.34],
      [4.41, 60.36],
      [0.42, 59.34],
      [-2.53, 57.29],
    ],
    [
      [-1.48, 53.87, -0.085],
      [0.31, 53.24, 0.08],
      [1.77, 52.88, null],
      [3.39, 52.53, null],
      [4.66, 52.81, -0.11],
      [5.91, 52.88, null],
      [7.08, 53.74, -0.08],
      [-1.49, 54.99, 0.56],
      [0.14, 54.49, 0.52],
      [1.14, 54.13, 0.12],
      [2.11, 53.92, 0.035],
      [3.37, 53.68, 0.155],
      [4.79, 53.94, 0.06],
      [5.86, 54.46, 0.095],
      [7.23, 54.81, 0.17],
      [8.65, 55.52, 0.31],
      [-1.67, 56.13, 1.36],
      [0.29, 55.56, 1.52, true],
      [1.64, 55.13, 1.18],
      [2.61, 54.74, 1.06],
      [3.81, 55.04, 0.82],
      [4.78, 55.42, 0.43],
      [5.64, 55.51, 0.355],
      [6.46, 55.69, 0.34],
      [7.43, 56.11, 1.23],
      [8.88, 56.58, 0.77],
      [-1.21, 57.39, 1.86],
      [0.04, 56.94, 0.79],
      [1.21, 56.34, 0.96],
      [2.02, 56.21, 1.42],
      [3.09, 56.02, 1.45],
      [4.19, 56.46, 0.71],
      [5.23, 56.84, 0.59],
      [6.6, 57.09, 0.73],
      [7.69, 57.38, 1.68, true],
      [9.1, 57.74, 1.35],
      [-0.27, 58.21, 1.66],
      [1.1, 57.6, 1.76],
      [2.41, 57.26, 1.67],
      [3.48, 57.59, 1.36],
      [4.5, 57.98, 1.03],
      [5.83, 58.46, 1.04],
      [7.11, 58.36, 1.68],
      [8.34, 58.87, 1.95],
      [1.16, 58.85, 1.72],
      [2.16, 58.83, 1.52],
      [3.28, 59.41, 1.41],
      [4.96, 59.8, 1.45],
    ],
    476,
    0.41,
    1.83,
  );
}

export function withinExit(x, s) {
  return s > 51.6 && s < 60.5 && x > -2.85 && x < 10.2;
}

// Cobble pockets nest beside larger stones with quieter gravel in between.
export function submergedStones() {
  const rng = stream(64383),
    out = [];
  for (let cluster = 0; cluster < 45; cluster++) {
    const v = 35.6 + 15.9 * rng(),
      u = exitLine(v) + (rng() - 0.5) * (cluster < 19 ? 3.65 : 13);
    for (let i = 0; i < 5; i++) {
      const a = rng() * 6.283,
        radius = i === 0 ? 0 : 0.33 + rng() * 1.19;
      const x = u + radius * Math.cos(a),
        s = v + 0.62 * radius * Math.sin(a) + 0.18 * (x - u);
      const size = i === 0 ? 0.31 + 0.21 * rng() : 0.11 + 0.21 * rng();
      if (out.some((p) => Math.hypot(x - p.x, s - p.s) < 0.73 * (size + p.r))) continue;
      const g = ground(x, s),
        top = Math.min(-0.085, g + size * (0.25 + 0.31 * rng()));
      if (top - g < 0.045) continue;
      const n = 6 + Math.floor(rng() * 4),
        rot = rng() * 6.28,
        stretch = 0.5 + 0.5 * rng();
      const outline = Array.from({ length: n }, (_, j) => {
        const angle = rot + ((j + rng() * 0.3) * 6.283) / n;
        const dx = size * Math.cos(angle) * (0.87 + rng() * 0.3);
        return [x + dx, s + size * stretch * Math.sin(angle) + 0.27 * dx];
      });
      const dx = 0.17 * (rng() - 0.5),
        dz = 0.15 * (rng() - 0.5);
      const cap = (X, S) => Math.min(-0.052, top + dx * (X - x) + dz * (S - s));
      out.push(chunk('bed-' + out.length, outline, cap, rng, { tone: 4 + Math.floor(4 * rng()), bed: true }));
    }
  }
  return out;
}

export function exitRubble() {
  return rubble(
    [
      [1.58, 55.61, 2.94, 1.35, 46],
      [3.59, 53.73, 3, 0.97, 51],
      [6.6, 54.57, 1.74, 0.94, 38],
      [4.64, 57.61, 2.29, 1.33, 38],
      [6.7, 57.52, 2.1, 1.88, 48],
      [2.28, 58.6, 1.98, 0.9, 34],
      [1.29, 53.8, 2.59, 1.05, 27],
      [2.68, 38, 2.9, 1.1, 45],
      [4.51, 44.92, 3, 1.76, 72],
      [5.17, 49.2, 2.37, 1.78, 51],
      [3.98, 40.56, 1.8, 1.02, 42],
    ],
    945,
  );
}

// Short runs of broken rock beside the deeper channel. At least the lower
// third of each piece is buried. These replace the old isolated spheres.
export function channelSpurs() {
  const rng = stream(83951),
    out = [];
  for (const [cx, cs, rise, len] of [
    [-3.6, 37, 1.39, 1.28],
    [10.6, 42.3, 1.82, 1.57],
    [11.9, 48.9, 1.78, 1.72],
    [-3.4, 50.82, 1.27, 1.25],
    [7.53, 32.27, 1.17, 1.32],
  ]) {
    for (const [a, b, k] of [
      [0, 0, 1],
      [-1.28, 0.12, 0.72],
      [1.37, 0.24, 0.76],
      [0.65, -0.86, 0.68],
      [-0.37, 0.96, 0.54],
      [1.72, 1, 0.42],
      [-1.77, -0.46, 0.39],
      [0.12, -1.22, 0.31],
    ]) {
      const x = cx + a * len,
        s = cs + (a * 0.32 + b) * len,
        y = ground(x, s) + rise * k;
      const span = len * k,
        tilt = (rng() - 0.5) * 0.51;
      const outline = [
        [-1, -0.15],
        [-0.65, -0.64],
        [0.05, -0.54],
        [0.86, -0.45],
        [1, 0.29],
        [0.67, 0.54],
        [-0.85, 0.46],
      ].map(([u, v]) => [
        x + span * u * (0.78 + 0.32 * rng()),
        s + span * (v * (0.72 + 0.55 * rng()) + 0.32 * u),
      ]);
      out.push(
        chunk('spur-' + out.length, outline, (X, S) => y + tilt * (X - x) - 0.29 * (S - s), rng, {
          anchor: k === 1 && y > 0.15,
          tone: Math.floor(4 * rng()),
        }),
      );
    }
  }
  // Fallen blocks lean against the exposed ends of the larger outcrops.
  for (const [x, s, r, y] of [
    [1.7, 54.7, 0.65, 0.43],
    [1.17, 54.1, 0.56, 0.38],
    [1.86, 55.61, 0.44, 0.56],
    [0.59, 53.57, 0.81, 0.33],
    [0.93, 53.35, 0.47, 0.14],
    [2.29, 56.71, 0.42, 0.37],
    [6.88, 56.54, 0.73, 0.71],
    [7.78, 55.82, 0.65, 0.49],
    [8.24, 55.36, 0.51, 0.38],
    [7.07, 57.76, 0.54, 0.87],
    [7.21, 58.18, 0.46, 0.72],
    [-3.3, 31.08, 0.84, 0.37],
    [-3.14, 31.63, 0.54, 0.2],
    [-2.45, 31.77, 0.5, 0.21],
    [-1.78, 32.6, 0.5, 0.27],
    [-1.19, 33.12, 0.34, 0.14],
    [-0.83, 33.17, 0.25, 0.08],
  ]) {
    const outline = [
      [-1, -0.26],
      [-0.63, -0.56],
      [0.46, -0.61],
      [1, 0.18],
      [0.65, 0.58],
      [-0.61, 0.74],
    ].map(([u, v]) => [x + r * u * (0.83 + 0.27 * rng()), s + r * (v + u * 0.25)]);
    const slope = (rng() - 0.5) * 0.7;
    out.push(
      chunk('fallen-' + out.length, outline, (X, S) => y + slope * (X - x) + 0.23 * (S - s), rng, {
        tone: Math.floor(4 * rng()),
      }),
    );
  }
  return out;
}
