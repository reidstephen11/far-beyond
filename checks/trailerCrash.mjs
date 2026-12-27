// node_modules/.bin/vite-node checks/trailerCrash.mjs
// Clipping a post with the boat trailer must stop the truck, not throw it back the way it came.
import assert from 'node:assert/strict';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { boatLoad, boatTrailer } from '../src/data/trailers.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { Trailer, clearPoseBehind } from '../src/sim/trailer.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';

const R = await loadRapier();
const DT = 1 / 60;
const idle = { throttle: 0, brake: 0, steer: 0 };
// Where the post stands across the trailer: at either guard, and further in on the frame.
const posts = [
  { x: 1, hx: 0.1 },
  { x: -1.05, hx: 0.1 },
  { x: 0.75, hx: 0.3 },
  { x: -0.6, hx: 0.2 },
];
let worst = 0;
for (const id of ['shortie', 'prado', 'f150'])
  for (const speed of [3, 6, 12])
    for (const { x, hx } of posts) {
      const physics = new Physics(R);
      physics.addStaticBox({ x: 0, y: -0.5, z: 0, hx: 60, hy: 0.5, hz: 60, yaw: 0 }, SurfaceId.Dirt);
      const v = new Vehicle(id, physics, vehicles[id].tuning, { x: 0, y: 0.9, z: 0, headingDeg: 0 });
      const t = new Trailer(
        'boat',
        physics,
        boatTrailer,
        clearPoseBehind(v, boatTrailer, () => 0, boatLoad.mass),
      );
      t.setLoad(boatLoad.mass, boatLoad.com, boatLoad.half);
      t.hitch(v);
      const step = (input) => {
        v.step(input, DT);
        t.step(DT);
        physics.step();
        t.absorb();
        v.postStep(DT);
        t.postStep(DT);
      };
      for (let i = 0; i < 120; i++) step({ ...idle, handbrake: true });
      const { z } = t.body.translation();
      physics.addStaticBox({ x, y: 0.6, z: z - 0.9, hx, hy: 0.6, hz: 0.1, yaw: 0 }, SurfaceId.Rock);
      for (const body of [v.body, t.body]) body.setLinvel({ x: 0, y: 0, z: -speed }, true);
      let back = 0,
        slowest = speed;
      for (let i = 0; i < 60; i++) {
        step(idle);
        for (const body of [v.body, t.body]) back = Math.max(back, body.linvel().z);
        slowest = Math.min(slowest, Math.abs(t.body.linvel().z));
      }
      const at = `${id} at ${speed} m/s, post at ${x}`;
      assert.ok(slowest < speed / 2, `${at}: the trailer went through the post`);
      assert.ok(back < 1.2, `${at}: thrown back at ${back.toFixed(1)} m/s`);
      worst = Math.max(worst, back);
      physics.free();
    }
console.log(`trailer crash check passed, sent back at ${worst.toFixed(1)} m/s at most`);
