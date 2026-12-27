// Run with TRACK=wire, glasshouse, fraser, tasmania, cape, moab, smoko, cruiser or coffs via vite-node.
// Exercise the route rules at known places. Steve tests the actual driving.
import assert from 'node:assert/strict';
const params = new URLSearchParams({ track: process.env.TRACK || 'wire' });
if (process.env.OBSTACLE) params.set('obstacle', process.env.OBSTACLE);
globalThis.location = { pathname: '/', search: '?' + params };
const { returnTrip, lookouts } = await import('../crossing/return.js');
const { road, start } = await import('../crossing/drive.js');
const { expedition } = await import('../expeditions/route.js');
const { requested, challenges, tracker } = await import('../challenges/challenge.js');
const { glass } = await import('../glasshouse/route.js');
const { track } = await import('../challenges/track.js');
const memory = new Map();
const store = { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) };
assert.equal(returnTrip(params), null);
params.set('direction', 'reverse');
for (const lookout of glass ? lookouts : [null]) {
  if (lookout) params.set('lookout', lookout.id);
  const trip = returnTrip(params);
  if (lookout) assert.equal(trip.from, lookout.name);
  const slots = Array.from({ length: 6 }, (_, seat) => trip.spot(trip.origin, seat));
  for (const [i, [s, side]] of slots.entries()) {
    assert.ok(Math.cos((trip.heading(s) * Math.PI) / 180) < 0);
    for (const [t, d] of slots.slice(0, i))
      assert.ok(Math.abs(t - s) > 6.4 || Math.abs(road(s) + side - road(t) - d) > 2.3);
  }
  const run = () => ({
    trip,
    time: 0,
    depth: 0,
    phase: 'driving',
    s: trip.origin,
    x: trip.line(trip.origin),
    retryAt: trip.origin,
    vehicle: {
      condition: { engine: 1, engineHeat: 0, fuel: 1, tyres: [1, 1, 1, 1] },
      transfer: { mode: '4H' },
      differentials: {},
      up: () => ({ y: 1 }),
    },
    towBoat() {
      this.trailer = { hitchedTo: this.vehicle, tyres: [1, 1], tiltDeg: () => 0 };
    },
  });
  for (const id of Object.keys(challenges)) {
    const def = requested(params, id);
    const t = tracker(def, 'shortie', store);
    assert.equal(t.best, null);
    const c = run();
    const visit = (s) => {
      c.s = s;
      c.x = trip.line(s);
      c.time++;
      trip.progress(c);
      return t.update(c);
    };
    assert.equal(visit(trip.origin), null);
    assert.equal(c.phase, 'driving');
    if (id === 'boat') assert.equal(c.trailer.hitchedTo, c.vehicle);
    if (expedition?.features) {
      c.s = expedition.features.at(-1) - 1;
      c.x = road(c.s) + 4.5;
      t.update(c);
      assert.match(t.hud(c).note, /Return to/);
      for (const s of [...expedition.features].reverse()) assert.equal(visit(s), null);
      assert.doesNotMatch(t.hud(c).note, /Return to/);
    }
    for (const [s, name] of trip.points.slice(1)) {
      const event = visit(s - 0.05);
      assert.equal(event.name, name);
      assert.equal(c.retryAt, s);
      assert.equal(visit(s + 1), null);
      assert.equal(c.retryAt, s);
    }
    assert.equal(visit(start - 0.01).kind, 'finish');
    assert.ok(tracker(def, 'shortie', store).best);
    assert.equal(tracker(def, 'shortie', store, 'rain').best, null);
    assert.equal(tracker(challenges[id], 'shortie', store).best, null);
    const retryAt = trip.points[1]?.[0] ?? trip.origin;
    assert.equal(t.counting({ ...run(), retries: 1, retryAt }), retryAt === trip.origin);
  }
  console.log(
    track,
    trip.from,
    trip.to,
    trip.points.length - 1,
    'stops, start positions, scores and practice retries passed',
  );
}
assert.equal(memory.size, Object.keys(challenges).length * (glass ? 3 : 1));
