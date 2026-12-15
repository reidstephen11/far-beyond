// Optional scoring for the existing Glasshouse and Tasmania driving checks.
import assert from 'node:assert/strict';
import { challenges, tracker, unavailable } from './challenge.js';
export function testDrive(c, id) {
  const name = process.env.CHALLENGE;
  if (!name) return null;
  const def = challenges[name];
  assert.ok(def, name);
  assert.equal(unavailable({ def, vehicle: id }), '');
  const t = tracker(def, id, null);
  t.update(c);
  let heat = 0;
  return {
    step() {
      t.update(c);
      heat = Math.max(heat, c.vehicle.condition.engineHeat);
    },
    check() {
      console.log(
        'Challenge',
        name,
        t.summary(c, id),
        'fuel',
        c.vehicle.condition.fuel.toFixed(3),
        'heat',
        heat.toFixed(3),
      );
      assert.ok(t.best, 'No score recorded');
    },
  };
}
