// Run with node_modules/.bin/vite-node checks/boat.mjs. Set TRACK, VEHICLE or DIRECTION=reverse.
// Nothing is driven here. The boat is parked behind the truck at every stop, as a retry leaves it.
// Straight behind the truck put it in the rocks on The Staircase and on its side at Wire Ridge.
// A sharp fold is allowed: at The Vice in reverse the boat pushes the light Willys round.
import assert from 'node:assert/strict';
import * as T from 'three';
const params = new URLSearchParams();
if (process.env.TRACK) params.set('track', process.env.TRACK);
if (process.env.OBSTACLE) params.set('obstacle', process.env.OBSTACLE);
if (process.env.DIRECTION) params.set('direction', process.env.DIRECTION);
if (process.env.LOOKOUT) params.set('lookout', process.env.LOOKOUT);
globalThis.location = { pathname: '/ridge.html', search: '?' + params };
const createElement = () => ({
  addEventListener() {},
  getContext: () =>
    new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
});
globalThis.document = { createElement, createElementNS: createElement };
const { init, create } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { returnTrip } = await import('../crossing/return.js');
const { points } = await import('../challenges/track.js');
const { rotate } = await import('../src/sim/vehicle/math.ts');
const { emptyInput } = await import('../src/sim/input/vehicleInput.ts');
const { challenges, requested } = await import('../challenges/challenge.js');

assert.equal(challenges.quad, undefined);
assert.equal(requested(new URLSearchParams('challenge=boat')).name, 'Boat Run');

const R = await init();
const { obstacles } = world(new T.Scene());
const trip = returnTrip(params);
const stops = trip ? trip.points : points;
const problems = [];
let worst = 0;
for (const id of (process.env.VEHICLE ?? 'shortie').split(',')) {
  for (const [at, name] of stops) {
    const [s, side] = trip ? trip.spot(at) : [at, 0];
    const c = create(R, obstacles, id, s, side, null, trip);
    const v = c.vehicle;
    c.towBoat();
    const t = c.trailer;
    let gap = 0,
      dig = 0;
    const hold = { ...emptyInput(), handbrake: true };
    const from = { ...v.body.translation() };
    for (let i = 0; i < 150; i++) {
      v.step(hold, 1 / 60);
      t.step(1 / 60);
      c.physics.step();
      v.postStep(1 / 60);
      t.postStep(1 / 60);
      // Allow a second for it to settle on its springs.
      if (i < 60) continue;
      gap = Math.max(gap, t.distanceToHitch(v));
      if (i !== 149) continue;
      for (let k = 0; k < t.body.numColliders(); k++) {
        const part = t.body.collider(k);
        c.physics.world.contactPairsWith(part, (other) =>
          c.physics.world.contactPair(part, other, (m) => {
            for (let n = 0; n < m.numContacts(); n++) dig = Math.max(dig, -m.contactDist(n));
          }),
        );
      }
    }
    const to = v.body.translation();
    // Lean to the side, up to where the game warns of a rollover. The rig can point steeply up or down a climb.
    const tilt = (Math.asin(Math.abs(rotate(t.body.rotation(), 1, 0, 0).y)) * 180) / Math.PI,
      moved = Math.hypot(to.x - from.x, to.z - from.z);
    worst = Math.max(worst, tilt);
    if (tilt > 35 || t.tipped || gap > 0.01 || dig > 0.03 || moved > 0.4)
      problems.push(
        `${id} ${name}: lean ${tilt.toFixed(1)}°, hitch ${(gap * 1000).toFixed(0)} mm, overlap ${(dig * 1000).toFixed(0)} mm, truck moved ${moved.toFixed(2)} m`,
      );
    if (at === stops[0][0]) {
      // Flood the first stop past the gunwales. The hull must lift the trailer off its wheels.
      const { ground } = c.physics,
        dry = ground.waterSurfaceAt;
      const height = t.body.translation().y;
      ground.waterSurfaceAt = () => height + 1;
      t.unhitch();
      for (let i = 0; i < 400; i++) {
        t.step(1 / 60);
        c.physics.step();
        t.postStep(1 / 60);
      }
      ground.waterSurfaceAt = dry;
      const rise = t.body.translation().y - height;
      if (rise < 0.2 || rise > 1.2 || t.tipped)
        problems.push(`${id}: afloat, the hull rose ${rise.toFixed(2)} m`);
    }
    c.physics.free();
  }
}
assert.deepEqual(problems, []);
console.log(`${stops.length} parked starts passed, most lean ${worst.toFixed(1)}°. The hull floats.`);
