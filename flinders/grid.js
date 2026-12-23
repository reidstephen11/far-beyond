// One mesh for the picture, the tyres and the scenery. Two-metre squares out on the plain,
// split into smaller ones along the tracks and creek, and smaller again on the obstacles.
import { shape, frame, creekAt, roadAt, upstream, crestLine, heaps } from './terrain.js';
import { network } from './curve.js';
import { out, lapAt, jump } from './circuit.js';

const { abs, floor, min, max, hypot } = Math;
export const CELL = 2;
// The close-up ground, in metres east and north. It runs further south to take in the circuit.
const WEST = -216,
  EAST = 216,
  SOUTH = -320,
  NORTH = 216;
function spread(from, to) {
  const lines = [],
    beyond = [];
  let at = 0,
    step = CELL;
  while (at < 644) {
    step = min(9, step * 1.045);
    at += step;
    beyond.push(at);
  }
  for (const v of [...beyond].reverse()) lines.push(from - v);
  for (let v = from; v <= to; v += CELL) lines.push(v);
  lines.push(...beyond.map((v) => to + v));
  return lines;
}
const across = spread(WEST, EAST),
  up = spread(SOUTH, NORTH);
const n = across.length - 1,
  rows = up.length - 1;
const first = [across.indexOf(WEST), up.indexOf(SOUTH)],
  last = [across.indexOf(EAST), up.indexOf(NORTH)];
const within = (i, j) => i >= first[0] && i < last[0] && j >= first[1] && j < last[1];

const boxes = [
  // Area, from and to along its heading, half width, squares along each 2 m edge.
  ['the-staircase', 10, 58, 17, 8],
  ['the-slab', 10, 54, 19, 8],
  ['the-washouts', 10, 58, 16, 8],
  ['the-soak', 4, 50, 18, 8],
  ['the-diggings', 4, 56, 24, 4],
  ['red-dunes', 8, 84, 38, 2],
  ['old-ghan', 8, 74, 7, 4],
].map(([id, from, to, half, level]) => ({ ...frame(id), from, to, half, level }));
const nearCrest = network([crestLine], 9);
const dig = frame('the-diggings');

/** How finely to split the square centred here. */
function detail(x, s) {
  const r = out(x, s);
  let level = r < 196 ? 2 : 1;
  const lap = lapAt(x, s);
  if (lap && lap.d < 17) level = lap.d < 9 && Math.abs(lap.l - jump) < 12 ? 8 : 4;
  const wash = creekAt(x, s);
  if (wash && r < 208) {
    const q = upstream(x, s);
    if (q > 0 && q < 66 && wash.d < 13) level = 8;
    else if (wash.d < 14) level = max(level, x > 30 && s > -34 && s < 100 ? 4 : 4);
  }
  if (r < 204) {
    const road = roadAt(x, s);
    if (road && road.d < 5) level = max(level, 4);
    const crest = nearCrest(x, s);
    if (crest) level = max(level, crest.d < 5 ? 8 : 4);
  }
  for (const b of boxes) {
    if (b.level <= level) continue;
    const u = b.u(x, s);
    if (u > b.from && u < b.to && abs(b.v(x, s)) < b.half) level = b.level;
  }
  if (level < 4)
    for (const [hu, hv, h] of heaps) if (hypot(dig.u(x, s) - hu, dig.v(x, s) - hv) < h * 1.7 + 2) level = 4;
  return level;
}

let built = null;
export function ground() {
  return (built ??= build());
}

function build() {
  const levels = new Uint8Array(n * rows);
  let points = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const inside = within(i, j);
      const level = inside ? detail((across[i] + across[i + 1]) / 2, (up[j] + up[j + 1]) / 2) : 1;
      levels[j * n + i] = level;
      points += (level + 1) ** 2;
    }
  // Shared corners and edges use one vertex, so normals and tyres cross them smoothly.
  const offset = new Uint32Array(n * rows);
  const lattice = new Uint32Array(points);
  const xs = [],
    ss = [];
  const corner = new Map();
  const vertex = (x, s, i, j, a, b, level) => {
    const onEdge = a === 0 || b === 0 || a === level || b === level;
    if (onEdge) {
      const key = (i * 8 + (a * 8) / level) * 8192 + j * 8 + (b * 8) / level;
      const old = corner.get(key);
      if (old !== undefined) return old;
      corner.set(key, xs.length);
    }
    xs.push(x);
    ss.push(s);
    return xs.length - 1;
  };
  let at = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const level = levels[j * n + i];
      offset[j * n + i] = at;
      const x = across[i],
        s = up[j],
        w = across[i + 1] - x,
        h = up[j + 1] - s;
      for (let b = 0; b <= level; b++)
        for (let a = 0; a <= level; a++)
          lattice[at++] = vertex(x + (w * a) / level, s + (h * b) / level, i, j, a, b, level);
    }
  const count = xs.length;
  const position = new Float32Array(count * 3);
  // Two sets of blends for the shader: rock, sand, pebble, clay / road, rut, mud, grass.
  const blend = new Uint8Array(count * 4),
    marks = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const o = shape(xs[i], ss[i]);
    position[3 * i] = xs[i];
    position[3 * i + 1] = o.y;
    position[3 * i + 2] = -ss[i];
    blend[4 * i] = 255 * o.rock;
    blend[4 * i + 1] = 255 * o.sand;
    blend[4 * i + 2] = 255 * o.pebble;
    blend[4 * i + 3] = 255 * o.clay;
    marks[4 * i] = 255 * o.road;
    marks[4 * i + 1] = 255 * max(o.rut, 0);
    marks[4 * i + 2] = 255 * o.mud;
    marks[4 * i + 3] = 255 * o.middle;
  }
  // Where a fine square meets a coarse one, rest the extra points on the coarse edge.
  const seam = (cell, level, coarse, pick) => {
    const step = level / coarse;
    for (let k = 0; k < coarse; k++) {
      const p = lattice[offset[cell] + pick(k * step)],
        q = lattice[offset[cell] + pick((k + 1) * step)];
      for (let m = 1; m < step; m++) {
        const v = lattice[offset[cell] + pick(k * step + m)];
        position[3 * v + 1] = position[3 * p + 1] + ((position[3 * q + 1] - position[3 * p + 1]) * m) / step;
      }
    }
  };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const cell = j * n + i,
        level = levels[cell],
        row = level + 1;
      if (level === 1) continue;
      const other = (a, b) => (a < 0 || b < 0 || a >= n || b >= rows ? level : levels[b * n + a]);
      let c;
      if ((c = other(i - 1, j)) < level) seam(cell, level, c, (k) => k * row);
      if ((c = other(i + 1, j)) < level) seam(cell, level, c, (k) => k * row + level);
      if ((c = other(i, j - 1)) < level) seam(cell, level, c, (k) => k);
      if ((c = other(i, j + 1)) < level) seam(cell, level, c, (k) => level * row + k);
    }

  // Triangles in square tiles, so distant and hidden ground can be skipped.
  const TILE = 14;
  const tiles = new Map();
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      const inside = within(i, j);
      const key = inside
        ? floor((i - first[0]) / TILE) * 64 + floor((j - first[1]) / TILE)
        : 1e5 + floor(i / 52) * 64 + floor(j / 52);
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push(j * n + i);
    }
  let quads = 0;
  for (const level of levels) quads += level * level;
  const index = new Uint32Array(quads * 6);
  const parts = [];
  let k = 0;
  for (const cells of tiles.values()) {
    const start = k;
    for (const cell of cells) {
      const level = levels[cell],
        row = level + 1,
        base = offset[cell];
      for (let b = 0; b < level; b++)
        for (let a = 0; a < level; a++) {
          const p = lattice[base + b * row + a],
            q = lattice[base + b * row + a + 1],
            r = lattice[base + (b + 1) * row + a],
            t = lattice[base + (b + 1) * row + a + 1];
          index[k++] = p;
          index[k++] = q;
          index[k++] = r;
          index[k++] = q;
          index[k++] = t;
          index[k++] = r;
        }
    }
    parts.push({ start, count: k - start, cells });
  }
  // The same ground with fewer triangles, for tiles further away. Each square keeps at most `most`
  // steps a side. The tile's outer edge keeps every point, so it meets a full tile without a gap.
  const simpler = (most) => {
    const list = [];
    for (const part of parts) {
      const cells = new Set(part.cells);
      part.far ??= [];
      const start = list.length;
      for (const cell of part.cells) {
        const level = levels[cell],
          steps = min(level, most),
          k = level / steps,
          i = cell % n;
        const at = (a, b) => lattice[offset[cell] + b * (level + 1) + a];
        const edges = [
          !cells.has(cell - n),
          i === n - 1 || !cells.has(cell + 1),
          !cells.has(cell + n),
          i === 0 || !cells.has(cell - 1),
        ];
        for (let b = 0; b < level; b += k)
          for (let a = 0; a < level; a += k) {
            const outer = [
              edges[0] && b === 0,
              edges[1] && a + k === level,
              edges[2] && b + k === level,
              edges[3] && a === 0,
            ];
            if (k === 1 || !outer.includes(true)) {
              const q = at(a + k, b),
                r = at(a, b + k);
              list.push(at(a, b), q, r, q, at(a + k, b + k), r);
              continue;
            }
            // Fan out from the middle to each point kept around the outside.
            const ring = [];
            for (let side = 0; side < 4; side++)
              for (let m = 0; m < k; m += outer[side] ? 1 : k)
                ring.push(
                  [
                    [a + m, b],
                    [a + k, b + m],
                    [a + k - m, b + k],
                    [a, b + k - m],
                  ][side],
                );
            const middle = at(a + k / 2, b + k / 2);
            ring.forEach((p, m) => list.push(middle, at(...p), at(...ring[(m + 1) % ring.length])));
          }
      }
      part.far.push({ start, count: list.length - start });
    }
    return new Uint32Array(list);
  };
  const coarse = [simpler(4), simpler(2)];
  const normal = new Float32Array(count * 3);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [3 * index[i], 3 * index[i + 1], 3 * index[i + 2]];
    const ux = position[b] - position[a],
      uy = position[b + 1] - position[a + 1],
      uz = position[b + 2] - position[a + 2];
    const vx = position[c] - position[a],
      vy = position[c + 1] - position[a + 1],
      vz = position[c + 2] - position[a + 2];
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    for (const v of [a, b, c]) {
      normal[v] += nx;
      normal[v + 1] += ny;
      normal[v + 2] += nz;
    }
  }
  for (let i = 0; i < normal.length; i += 3) {
    const l = hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
    normal[i] /= l;
    normal[i + 1] /= l;
    normal[i + 2] /= l;
  }

  const find = (lines, v) => {
    let lo = 0,
      hi = lines.length - 1;
    // The close-up squares are all one size.
    const k = lines === across ? first[0] : first[1],
      guess = k + floor((v - lines[k]) / CELL);
    if (guess >= k && guess < (lines === across ? last[0] : last[1])) return guess;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lines[mid] <= v) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  // The triangle under a point, exactly as drawn.
  function locate(x, s) {
    const i = find(across, x),
      j = find(up, s),
      cell = j * n + i,
      level = levels[cell];
    const u = min(1, max(0, (x - across[i]) / (across[i + 1] - across[i]))) * level,
      v = min(1, max(0, (s - up[j]) / (up[j + 1] - up[j]))) * level;
    const a = min(level - 1, floor(u)),
      b = min(level - 1, floor(v)),
      base = offset[cell] + b * (level + 1) + a;
    const fu = u - a,
      fv = v - b;
    const q = lattice[base + 1],
      r = lattice[base + level + 1];
    return fu + fv <= 1
      ? [lattice[base], 1 - fu - fv, q, fu, r, fv]
      : [lattice[base + level + 2], fu + fv - 1, q, 1 - fv, r, 1 - fu];
  }
  const height = (x, s) => {
    const [a, wa, b, wb, c, wc] = locate(x, s);
    return position[3 * a + 1] * wa + position[3 * b + 1] * wb + position[3 * c + 1] * wc;
  };
  /** How level the ground is: 1 when flat, 0 when vertical. */
  const upright = (x, s) => {
    const [a, wa, b, wb, c, wc] = locate(x, s);
    return normal[3 * a + 1] * wa + normal[3 * b + 1] * wb + normal[3 * c + 1] * wc;
  };
  return { position, normal, blend, marks, index, coarse, parts, height, upright, count };
}
