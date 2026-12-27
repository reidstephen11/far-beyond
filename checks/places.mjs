// Park a truck in every multiplayer restart place on a track. Nobody should come back on a rock or
// on its side. TRACK picks the track, REV=1 the drive back, LOOK the Glasshouse lookout.
// Nothing is driven.
import assert from 'node:assert/strict';
import * as T from 'three';
const { TRACK = 'wire', REV, LOOK } = process.env;
const query = new URLSearchParams({ track: TRACK });
if (REV) query.set('direction', 'reverse');
if (LOOK) query.set('lookout', LOOK);
globalThis.location = { pathname: '/', search: '?' + query };
// Enough of a page for the scenery to build without pictures.
const image = () => {
  const on = {};
  return {
    width: 4,
    height: 4,
    style: {},
    addEventListener: (k, f) => (on[k] = f),
    removeEventListener() {},
    decode: async () => {},
    set src(_) {
      setTimeout(() => on.load?.call(this), 0);
    },
  };
};
globalThis.Image = function () {
  return image();
};
const pixels = {
  createImageData: () => ({ data: { set() {} } }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
};
const context = new Proxy(pixels, { get: (t, k) => t[k] || (() => {}) });
globalThis.document = { createElementNS: image, createElement: () => ({ getContext: () => context }) };
const { init, create, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { returnTrip } = await import('../crossing/return.js');
const { road, staged } = await import('../crossing/drive.js');
const { stops } = await import('../ridge/route.js');
const { country } = await import('../expeditions/route.js');
const { glass } = await import('../glasshouse/route.js');
const { places, queued, drySpot } = await import('../crossing/places.js');
const { retrySpot } = await import('../crossing/retry.js');
const R = await init();
const built = world(new T.Scene());
await built.ready;
const trip = returnTrip(query);
assert.ok(trip || !glass, 'Glasshouse outbound uses its starting grid at every stop');
// The first stop outbound is the start line, which has a grid of its own.
const all = trip
  ? trip.points.map(([s]) => s)
  : (staged?.stages.map((h) => h.stop) ?? stops.map(([s]) => s)).slice(1);
const trucks = (process.env.TRUCKS || 'ranger,willys,perentie,bigbronco').split(',');
const faults = [];
let parked = 0;
for (const stop of all) {
  const seats = Array.from({ length: 6 }, (_, seat) => seat);
  const spots = queued(stop, trip)
    ? seats
        .map((seat) =>
          retrySpot(
            stop,
            seat,
            seats.map((o) => ({ seat: o, s: -999 })).filter((o) => o.seat !== seat),
            drySpot,
          ),
        )
        .filter((s) => s !== undefined)
        .map((s) => [s, 0])
    : places(stop, trip);
  if (spots.length < 6) console.log('Stop', Math.round(stop), 'has', spots.length, 'dry places');
  // The open country lines trucks up its own way, which checks/flinders.mjs covers.
  for (let i = 0; i < spots.length && !country; i++)
    for (let j = 0; j < i; j++) {
      const [a, b] = [spots[i], spots[j]];
      const across = Math.abs(road(a[0]) + a[1] - road(b[0]) - b[1]);
      if (Math.abs(a[0] - b[0]) < 6.4 && across < 2.3) faults.push(`${stop}: places ${j} and ${i} overlap`);
    }
  for (const [seat, [s, side]] of spots.entries())
    for (const id of trucks) {
      const c = create(R, built.obstacles, id, s, side, undefined, trip);
      c.phase = 'driving';
      const before = { ...c.vehicle.position };
      for (let i = 0; i < 90; i++) step(c, { hold: true }, 1 / 60);
      const p = c.vehicle.position,
        k = c.vehicle.condition;
      const moved = Math.hypot(p.x - before.x, p.y - before.y, p.z - before.z);
      const tilt = (Math.acos(Math.min(1, c.vehicle.up().y)) * 180) / Math.PI;
      if (c.phase !== 'driving' || tilt > 22 || moved > 0.5 || k.dents.length || k.tyres.some((t) => t < 1))
        faults.push(
          `${stop.toFixed(0)} seat ${seat} ${id}: ${c.phase}, tilt ${tilt.toFixed(0)}, moved ${moved.toFixed(2)} m, ${k.dents.length} dents`,
        );
      c.physics.free();
      parked++;
    }
}
assert.deepEqual(faults, []);
console.log(`${TRACK}${REV ? ' back' : ''}: ${parked} trucks parked level at ${all.length} stops.`);
