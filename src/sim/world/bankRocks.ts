import { convexHull } from './convexHull';
import type { StaticRock, TrackInfo } from './features';
import type { Terrain } from './terrain';
import { trailPoint } from './crawlTrail';

type Point = number[];
type Seed = [number, number, number | null];
function stream(seed: number) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Clip one side of a joint. Both neighbours start with exactly the same cut.
function cut(poly: Point[], a: number, b: number, c: number) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const [x, y] = poly[i],
      [u, v] = poly[(i + 1) % poly.length];
    const p = x * a + y * b - c,
      q = u * a + v * b - c;
    if (p <= 0) out.push([x, y]);
    if (q <= 0 !== p <= 0) {
      const t = p / (p - q);
      out.push([x + (u - x) * t, y + (v - y) * t]);
    }
  }
  return out;
}

// Fracture a tilted bed in plan. Compress the along-strike coordinate during
// clipping so the resulting pieces are longer along the common bedding.
function fracture(
  track: TrackInfo,
  terrain: Terrain,
  boundary: Point[],
  seeds: Seed[],
  seed: number,
  strike: number,
  stretch: number,
  bank?: { x: number; z: number; size: number; height: number; angle: number },
) {
  const rng = stream(seed),
    pieces = [];
  for (const site of seeds) {
    const [u, v, height] = site;
    let poly = boundary;
    for (const other of seeds) {
      if (site === other) continue;
      const [p, q] = other;
      const b = q - v - strike * (p - u),
        a = (p - u) / (stretch * stretch) - strike * b;
      poly = cut(poly, a, b, (a * (p + u) + b * (q + v)) / 2);
    }
    if (poly.length < 3 || height === null) continue;
    const x = poly.reduce((t, p) => t + p[0], 0) / poly.length;
    const s = poly.reduce((t, p) => t + p[1], 0) / poly.length;
    // Remove wedges at selected corners. The widest gaps are on the broken ends.
    const outline = [];
    const gap = 0.012 + 0.113 * rng() ** 2;
    for (let i = 0; i < poly.length; i++) {
      const [X, S] = poly[i],
        len = Math.hypot(X - x, S - s);
      const k = 1 - Math.min(0.18, gap / Math.max(0.01, len));
      const split = rng() < 0.72;
      for (const dir of split ? [-1, 1] : [1]) {
        const [U, V] = poly[(i + dir + poly.length) % poly.length];
        const f = split ? 0.045 + 0.23 * rng() : 0;
        outline.push([x + k * (X - x + (U - X) * f), s + k * (S - s + (V - S) * f)]);
      }
    }

    // First Crossing E's shelf, turned onto the road. Keep the strike across
    // the track, but seat each block on this bank instead of a flat creek.
    const at = (u: number, v: number) => {
      if (!bank) return trailPoint(track, 3 + (v - 51.6) * 1.55, u - 3.85);
      const a = Math.cos(bank.angle) * bank.size,
        b = Math.sin(bank.angle) * bank.size;
      return { x: bank.x + a * u - b * v, z: bank.z + b * u + a * v };
    };
    const centre = at(x, s);
    const base = terrain.heightAt(centre.x, centre.z);
    const outer = x < 1.9 || x > 6.45;
    const rise = bank
      ? height * bank.height
      : outer
        ? Math.max(0.15, height * 0.85)
        : Math.max(0.085, Math.min(0.36, height * 0.62 + 0.055) * (x > 4.45 ? 0.68 : 1));
    const dip = 0.105 + (rng() - 0.5) * (outer ? 0.38 : 0.12),
      cross = -0.047 + (rng() - 0.5) * 0.14;
    const pts: number[] = [0, rise, 0];
    const weather = 0.41 + 0.36 * rng();
    for (const [X, S] of outline) {
      const p = at(X, S);
      const dx = p.x - centre.x,
        dz = p.z - centre.z;
      const ground = terrain.heightAt(p.x, p.z) - base;
      const top = rise + dip * (S - s) + cross * (X - x);
      const k = weather + (rng() - 0.5) * 0.31;
      const relief = bank ? 0.65 * rise : Math.min(0.48, rise * 0.6 + 0.05);
      pts.push(
        k * dx,
        rise + (top - rise) * k - relief * (0.065 + rng() ** 2 * 0.52),
        k * dz,
        dx,
        top - relief * (0.48 + 0.8 * rng()),
        dz,
        dx * (bank ? 1.08 : 0.91),
        Math.min(top - relief - 0.2, ground - 0.2),
        dz * (bank ? 1.08 : 0.91),
      );
    }
    pieces.push({ sandstone: true, x: centre.x, y: base, z: centre.z, ...convexHull(pts) });
  }
  return pieces;
}

export function bankRocks(track: TrackInfo, terrain: Terrain): StaticRock[] {
  return fracture(
    track,
    terrain,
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
      [3.37, 53.68, 0.082],
      [4.79, 53.94, 0.055],
      [5.86, 54.46, 0.009],
      [7.23, 54.81, 0.17],
      [8.65, 55.52, 0.31],
      [-1.67, 56.13, 1.36],
      [0.29, 55.56, 1.52],
      [1.64, 55.13, 0.68],
      [2.61, 54.74, 0.305],
      [3.81, 55.04, 0.296],
      [4.78, 55.42, 0.218],
      [5.64, 55.51, null],
      [6.46, 55.69, 0.22],
      [7.43, 56.11, 0.78],
      [8.88, 56.58, 0.77],
      [-1.21, 57.39, 1.86],
      [0.04, 56.94, 0.79],
      [1.21, 56.34, 0.96],
      [2.02, 56.21, 0.47],
      [3.09, 56.02, 0.39],
      [4.19, 56.46, 0.33],
      [5.23, 56.84, 0.354],
      [6.6, 57.09, 0.59],
      [7.69, 57.38, 1.68],
      [9.1, 57.74, 1.35],
      [-0.27, 58.21, 1.66],
      [1.1, 57.6, 0.69],
      [2.41, 57.26, 0.54],
      [3.48, 57.59, 0.436],
      [4.5, 57.98, null],
      [5.83, 58.46, 0.62],
      [7.11, 58.36, 0.94],
      [8.34, 58.87, 0.73],
      [1.16, 58.85, 0.86],
      [2.16, 58.83, 0.75],
      [3.28, 59.41, null],
      [4.96, 59.8, null],
    ],
    476,
    0.41,
    1.83,
  );
}

// A bedding plane exposed in the cuttings and again where the river has
// scoured the bank. Irregular joint spacing and a common dip within each bed.
export function valleyStone(track: TrackInfo, terrain: Terrain) {
  const pieces: StaticRock[] = [];
  const random = stream(741);
  for (const [x, z, size, height, angle] of [
    [-39, 119, 1.4, 2.5, 1.28],
    [-20, 96, 1.6, 2, 0.3],
    [17, 89, 1.35, 3, 1.61],
    [-6, 53, 1.5, 1.55, 0.3],
    [17, 50, 1.5, 1.7, -0.21],
    [-5, 34, 1.12, 2.4, 0.58],
    [17, 38, 1.05, 2.2, -0.35],
    [21, 21, 2, 3.8, 0.22],
    [-8, 19, 2.25, 2.9, -0.34],
    [-22, 23, 2.8, 4, 0.16],
    [27, 5, 2.45, 5, 0.8],
    [-5, -2, 1, 1.75, -0.37],
    [-56, -32, 1, 2.8, 1.34],
    [-70, -23, 1.55, 3.1, 1.52],
    [-14, -70, 1.5, 3, 0.15],
    [6, -74, 1.65, 3, -0.2],
    [31, -88, 1.9, 3.8, 1.2],
    [5, -121, 1.3, 2, 0.28],
    [-11, -108, 0.78, 0.9, 0.7],
  ]) {
    const seeds: Seed[] = [];
    for (let i = -2; i <= 2; i++)
      for (let j = -1; j <= 1; j++) {
        const u = i * 1.54 + random() - 0.5,
          v = j * 1.32 + random() - 0.5;
        seeds.push([u, v, (1.22 - 0.24 * Math.abs(i) - 0.39 * Math.abs(j)) * (0.65 + random() * 0.45)]);
      }
    pieces.push(
      ...fracture(
        track,
        terrain,
        [
          [-4, -1],
          [-2, -2],
          [2, -1.8],
          [4, -0.4],
          [3, 1.55],
          [0, 2],
          [-3, 1.25],
        ],
        seeds,
        Math.floor(random() * 1e6),
        random() * 0.6 - 0.3,
        1.5,
        { x, z, size, height, angle },
      ),
    );
  }
  return pieces;
}
