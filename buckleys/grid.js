// The ground at Buckley’s Hill. Squares are smallest where there are ruts, bumps or mud for the tyres to feel.
import { terrainMesh } from '../flinders/mesh.js';
import { half, summit } from './plan.js';
import { shape } from './terrain.js';

const { abs } = Math;
function detail(x, s) {
  const side = abs(x) - half(s);
  if (s > 4 && s < summit - 6 && side < 6 && [-0.8, 0, 0.8].some((d) => shape(x + d, s).fine)) return 8;
  if (s > 0 && s < summit + 4 && side < 12) return 4;
  if (s > -112 && s < 6 && abs(x) < 34) return 4;
  return abs(x) < 74 && s < summit + 20 ? 2 : 1;
}
let built = null;
export function ground() {
  return (built ??= terrainMesh({
    west: -110,
    east: 110,
    south: -140,
    north: 300,
    detail,
    shape,
    grow: 1.07,
    widest: 13,
  }));
}
