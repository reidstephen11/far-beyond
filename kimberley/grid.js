// The ground at Pentecost River. Squares are split along the water, and again where the rock is steep.
import { terrainMesh } from '../flinders/mesh.js';
import {
  shape,
  nearCreek,
  nearRiver,
  nearRoad,
  nearSide,
  nearTerrace,
  lagoonAt,
  lagoon,
  out,
  waterEdge,
} from './terrain.js';
import { channels } from './plan.js';

const { abs, max } = Math;
function detail(x, s) {
  const r = out(x, s);
  if (r > 206) return nearRiver(x, s)?.d < 40 ? 2 : 1;
  let level = 2;
  const terrace = nearTerrace(x, s);
  if (terrace && terrace.d < 13 && terrace.l > 8 && terrace.l < 112) return 8;
  const stream = nearCreek(x, s);
  if (stream && stream.d < 14) level = stream.l < 98 ? 8 : 4;
  const river = nearRiver(x, s);
  if (river && river.d < 52) {
    if (abs(x - 13) < 38 && s > 98 && s < 136) return 8;
    if (waterEdge(x, s) < 6) level = max(level, 4);
  }
  channels.forEach((c, i) => {
    const hit = nearSide[i](x, s);
    if (hit && hit.d < c.half + 7) level = max(level, 4);
  });
  if (abs(x - lagoon.x) < 50 && abs(s - lagoon.s) < 44 && lagoonAt(x, s) < 1.2) level = max(level, 4);
  if (abs(x + 66) < 38 && abs(s + 36) < 34) level = max(level, 4);
  const road = nearRoad(x, s);
  if (road && road.d < 4) level = max(level, 4);
  return level;
}
let built = null;
export function ground() {
  return (built ??= terrainMesh({ west: -216, east: 216, south: -216, north: 216, detail, shape }));
}
