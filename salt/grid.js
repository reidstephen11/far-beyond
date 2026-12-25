// The ground at Lake Reckoning. The salt needs few triangles. Squares are split along the river and tracks.
import { terrainMesh } from '../flinders/mesh.js';
import { island, nearArm, nearMain, nearRoad, out, shore } from './terrain.js';
import { bars, places, waterhole } from './plan.js';

const { abs, hypot, max } = Math;
const inBar = bars.map((b) => {
  const xs = b.at.map((p) => p[0]),
    ss = b.at.map((p) => p[1]);
  return [Math.min(...xs) - 8, max(...xs) + 8, Math.min(...ss) - 5, max(...ss) + 5];
});
function detail(x, s) {
  const e = shore(x, s);
  let level = e > -8 && e < 9 ? 2 : 1;
  if (out(x, s) > 344) return level;
  const main = nearMain(x, s),
    arm = nearArm(x, s);
  if (inBar.some(([a, b, c, d]) => x > a && x < b && s > c && s < d)) return 4;
  if (main && main.d < 28) level = main.d > 10 && main.d < 22 && s < -40 ? 4 : max(level, 2);
  if (arm && arm.d < 24) level = max(level, arm.d > 7 && arm.d < 17 ? 4 : 2);
  const road = nearRoad(x, s);
  if (road && road.d < 2.6) level = 4;
  if (e < 0 && level < 2 && island(x, s) < 1.35) level = 2;
  if (abs(x - waterhole.x) < 30 && abs(s - waterhole.s) < 22) level = max(level, 4);
  if (places.some((p) => hypot(p.x - x, p.s - s) < 20)) level = max(level, 2);
  return level;
}
export { shape } from './terrain.js';
import { shape } from './terrain.js';
export const EDGE = 352;
let built = null;
export function ground() {
  return (built ??= terrainMesh({
    west: -EDGE,
    east: EDGE,
    south: -EDGE,
    north: EDGE,
    detail,
    shape,
    grow: 1.13,
    widest: 26,
    tile: 22,
  }));
}
