import { Groups, groups } from '../src/sim/physics.ts';
import { line, spur, stageAt, stages, width, summit } from './route.js';

// Stream only the nearby triangles into Rapier. The same triangles are drawn on screen.
export function terrainWindow(physics, obstacles) {
  const tiles = obstacles.filter((o) => o.terrain),
    active = new Map(),
    R = physics.R;
  let last = -Infinity;
  return (s) => {
    if (Math.abs(last - s) < 10) return;
    last = s;
    for (const tile of tiles) {
      const nearby = s >= tile.lo - 32 && s <= tile.hi + 32;
      if (!nearby && active.has(tile)) {
        physics.world.removeCollider(active.get(tile), false);
        active.delete(tile);
      }
      if (nearby && !active.has(tile)) {
        const shape = R.ColliderDesc.trimesh(tile.points, tile.indices, R.TriMeshFlags.FIX_INTERNAL_EDGES)
          .setFriction(0.8)
          .setCollisionGroups(groups(Groups.TERRAIN, 0xffff));
        active.set(tile, physics.world.createCollider(shape));
      }
    }
  };
}
export const exits = [0, 202, 388, 545, 799, 1014, 1203, 1467];
export function progress(c) {
  const a = c.x - line(c.s),
    i = stageAt(c.s);
  if (c.s < -15 || c.s > 1512 || a < -23 || a > spur(c.s) + 13) c.reason = 'Outside the forestry trails';
  c.lookout = false;
  if (i > 0 && i < 8 && Math.abs(a) > width(c.s) + 4) c.entered.delete(i);
  if (c.vehicle.up().y < 0.78 || Math.abs(a) > width(c.s) + 1) return;
  if (i < 8 && c.s >= stages[i][0] && c.s < stages[i][0] + 12) c.retryAt = stages[i][0];
  if (i > 0 && i < 8 && c.s >= exits[i] && c.s < exits[i] + 10 && c.entered.has(i)) c.cleared.add(i);
  if (i > 0 && i < 8 && c.s < stages[i][0] + 27) c.entered.add(i);
  c.lookout = c.s >= summit;
}
