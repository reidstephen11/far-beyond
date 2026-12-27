// node_modules/.bin/vite-node checks/jammedWheel.mjs
// A wheel against a rock, or jammed between two, must only be stopped by them. Two rocks used to
// push the truck back and forth harder every step, until it was thrown about.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { WallSide } from '../src/sim/vehicle/wheelContacts.ts';

const R = await loadRapier();
const cases = {
  'a rock ahead of a front wheel': [WallSide.Ahead, 0, 0, 0],
  'a front wheel between two rocks': [WallSide.Ahead | WallSide.Behind, 0, 0, 0],
  'a wheel with rocks on all sides': [15, 0, 0, 0],
  'a rock ahead of the front, another behind the back': [WallSide.Ahead, 0, 0, WallSide.Behind],
};

for (const id of Object.keys(vehicles))
  for (const [name, walls] of Object.entries(cases))
    for (const speed of [1, -1]) {
      const physics = new Physics(R);
      const v = new Vehicle(id, physics, vehicles[id].tuning, { x: 0, y: 1.2, z: 0, headingDeg: 0 });
      physics.step();
      v.body.setLinvel({ x: 0, y: 0, z: speed }, true);
      v.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      v.wheelContacts.walls.set(walls);
      v.wheelContacts.steerCos.fill(-1);
      const moving = () => {
        const l = v.body.linvel(),
          w = v.body.angvel();
        return Math.hypot(l.x, l.y, l.z) + Math.hypot(w.x, w.y, w.z);
      };
      let most = 0;
      for (let i = 0; i < 60; i++) {
        v.meetWalls(v.body.rotation());
        most = Math.max(most, moving());
      }
      assert.ok(most < 3, `${id}, ${name}: thrown at ${most.toFixed(1)}`);
    }
console.log('jammed wheel check passed');
