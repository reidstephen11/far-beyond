// Quandong Station's ground. Squares are split along the tracks and creek, and again on the obstacles.
import { shape, frame, creekAt, roadAt, upstream, crestLine, heaps } from './terrain.js';
import { network } from './curve.js';
import { out, lapAt, jump } from './circuit.js';
import { terrainMesh } from './mesh.js';

const { abs, max, hypot } = Math;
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
// The close-up ground, in metres east and north. It runs further south to take in the circuit.
export function ground() {
  return (built ??= terrainMesh({ west: -216, east: 216, south: -320, north: 216, detail, shape }));
}
