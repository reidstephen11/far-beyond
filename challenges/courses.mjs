// Fast checks for the scoreboard on each track, including all three Glasshouse finishes.
// Run with TRACK=glasshouse (or coffs, fraser, tasmania, cape, moab, smoko, cruiser or wire) node_modules/.bin/vite-node challenges/courses.mjs.
import assert from 'node:assert/strict';
const params = new URLSearchParams({ track: process.env.TRACK });
if (process.env.OBSTACLE) params.set('obstacle', process.env.OBSTACLE);
globalThis.location = { pathname: '/', search: '?' + params };
const { challenges, tracker, splits, rations, unavailable, requested, explain, beats } =
  await import('./challenge.js');
const { points, track, wire } = await import('./track.js');
const { expedition } = await import('../expeditions/route.js');
const { glass, ends, line } = await import('../glasshouse/route.js');
const { progress } = await import('../glasshouse/course.js');
const { tas } = await import('../tasmania/route.js');
const { fraser } = await import('../fraser/route.js');
const { coffs } = await import('../coffs/route.js');
const cape = process.env.TRACK === 'cape',
  moab = process.env.TRACK === 'moab',
  smoko = process.env.TRACK === 'smoko',
  cruiser = process.env.TRACK === 'cruiser';
const obstacle = process.env.OBSTACLE || 'hells-gate';
const climb = obstacle === 'escalator' ? 'The Escalator' : 'Hell’s Gate';
function checkClimb(run, c) {
  if (!moab) return;
  for (const s of expedition.features) {
    Object.assign(c, { s, x: expedition.line(s) });
    assert.equal(run.update(c), null);
  }
}
const longTrack = tas || fraser || cape;
const shortClimb = glass || coffs || moab || smoko || cruiser;

const memory = new Map();
const store = { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) };
const atStart = () => ({
  phase: 'ready',
  time: 0,
  s: 10,
  x: 0,
  retryAt: 10,
  jack: {},
  towBoat() {
    this.trailer = { tyres: [1, 1], tiltDeg: () => 0 };
  },
  vehicle: {
    condition: { engine: 1, tyres: [1, 1, 1, 1] },
    transfer: { mode: '4H' },
    differentials: {},
    up: () => ({ y: 1 }),
  },
});
assert.equal(points[0][0], 10);
assert.equal(
  points[0][1],
  cape
    ? 'Bramwell Junction'
    : smoko
      ? 'The Long Ford'
      : cruiser
        ? 'Claw Gorge'
        : moab
          ? climb
          : coffs
            ? 'The Dogleg'
            : fraser
              ? 'Lake McKenzie'
              : tas
                ? 'Tea Tree Dip'
                : glass
                  ? 'The cutting'
                  : 'Paperbark Crossing',
);
assert.equal(splits.length, points.length);
assert.equal(Object.keys(challenges).length, 11);
assert.equal(
  challenges.hutrun.name,
  cape
    ? 'Telegraph run'
    : smoko
      ? 'Tower run'
      : cruiser
        ? 'Telecom run'
        : moab
          ? climb
          : coffs
            ? 'Spur run'
            : fraser
              ? 'Beach run'
              : tas
                ? 'Lighthouse run'
                : glass
                  ? 'Lookout run'
                  : 'Hut run',
);
// Check the actual garage selection, start, empty tank and saves without driving.
const { lookouts } = await import('../crossing/return.js');
const { fuelLabel, instrumentsNeedDetail } = await import('../src/ui/vehicleGauges.ts');
const { vehicles } = await import('../src/data/vehicles.ts');
const trucks = [
  'shortie',
  'perentie',
  'triton',
  'rodeo',
  'ranger',
  'gq',
  'jeep',
  'sooty80',
  'willys',
  'rangie',
  'bronco',
  'bigbronco',
  'f150',
  'prado',
  'xlt',
];
assert.deepEqual(Object.keys(rations).sort(), trucks.slice().sort());
const starts = [null, ...(glass ? lookouts : [{ id: '' }])];
for (const back of starts) {
  const options = new URLSearchParams(params);
  if (back) options.set('direction', 'reverse');
  if (back?.id) options.set('lookout', back.id);
  const def = requested(options, 'fumes');
  function startFuelRun() {
    const c = atStart();
    if (def.trip) {
      c.s = c.retryAt = def.trip.origin;
      c.x = def.trip.line(c.s);
    }
    return c;
  }
  if (fraser) assert.equal(def.rations.shortie, 0.65);
  if (moab)
    assert.equal(def.rations.shortie, obstacle === 'escalator' ? (back ? 0.035 : 0.07) : back ? 0.04 : 0.11);
  for (const id of trucks) {
    const run = tracker(def, id, null);
    const c = startFuelRun();
    run.update(c);
    const tank = c.vehicle.condition.fuel;
    assert.ok(tank > 0 && tank < 2 && c.idleFree);
    assert.equal(c.fuelRation, tank);
    const label = moab ? Math.round(tank * 1000) + ' mL' : tank.toFixed(2) + ' L';
    assert.ok(explain(def, id, 'rule').includes(label));
    assert.ok(run.hud(c).tip.includes(label));
    assert.equal(run.hud(c).note, label + ' left');
    const real = vehicles[id].tuning.engine.fuel.tankLitres;
    assert.ok(tank / real < 0.05, 'the needle starts near empty');
    assert.equal(
      instrumentsNeedDetail({ fuel: tank, tank: real, ration: tank, heat: 0.5, tyres: [] }),
      false,
    );
    assert.equal(
      instrumentsNeedDetail({ fuel: tank * 0.14, tank: real, ration: tank, heat: 0.5, tyres: [] }),
      true,
    );
    assert.equal(fuelLabel(0.0001, tank), '<1 mL');
    c.vehicle.condition.fuel = 0;
    c.phase = 'finished';
    assert.equal(run.update(c), null);
    assert.match(run.summary(c, id), /ran out of fuel/);
    assert.equal(run.best, null);
    const retry = startFuelRun();
    run.update(retry);
    assert.equal(retry.vehicle.condition.fuel, tank);
  }
  // A very small fuel advantage beats a faster time on the short Moab climbs only.
  assert.equal(beats(def, { value: 0.012, time: 12 }, { value: 0.011, time: 10 }), moab);
  if (fraser) {
    const old = 'far-beyond-challenge-fraser-' + (back ? 'reverse-' : '') + 'fumes-shortie-rain';
    const saved = JSON.stringify({
      time: 214.4,
      value: 2.49,
      marks: splits.map(() => 2.49),
      splits: splits.map(() => 0),
    });
    const records = new Map([[old, saved]]);
    const run = tracker(
      def,
      'shortie',
      { getItem: (k) => records.get(k), setItem: (k, v) => records.set(k, v) },
      'rain',
    );
    const c = startFuelRun();
    run.update(c);
    assert.equal(run.best, null);
    assert.match(run.summary(c, 'FJ40'), /Earlier rules · 2.49 L left/);
    c.vehicle.condition.fuel -= 0.51;
    c.phase = 'finished';
    assert.ok(run.update(c).newBest);
    assert.match(run.summary(c, 'FJ40'), /0.14 L left/);
    assert.equal(records.get(old), saved);
    assert.equal(records.size, 2);
  }
}
console.log(track, trucks.length, 'trucks passed fuel checks for', starts.length, 'starts');
for (const def of Object.values(challenges)) {
  assert.equal(unavailable({ def, vehicle: 'shortie' }), '');
  assert.equal(
    Boolean(unavailable({ def, vehicle: 'perentie' })),
    wire && ['highrange', 'opendiffs'].includes(def.id),
  );
  const run = tracker(def, 'shortie', store);
  // Keep the original scores. Even a slower first Realistic run earns its own record.
  for (const [difficulty, repeat] of [
    ['assisted', false],
    ['realistic', false],
    ['assisted', true],
    ['realistic', true],
  ]) {
    for (const b of glass ? [0, 1, 2] : [0]) {
      const c = atStart();
      c.vehicle.difficulty = difficulty;
      run.update(c);
      assert.ok(run.hud(c).tip);
      // The fault must be active while the explanation is visible, before any driving input.
      if (def.id === 'boat') {
        assert.match(run.hud(c).note, /Trailer tilt 0°/);
        const trailer = c.trailer;
        c.vehicle.difficulty = difficulty === 'realistic' ? 'assisted' : 'realistic';
        run.summary(c, 'FJ40');
        assert.equal(c.trailer, trailer);
        if (!glass && difficulty === 'realistic') assert.equal(run.best.time, 10 * splits.length);
        c.vehicle.difficulty = difficulty;
        run.update(c);
        c.trailer.jackknifed = true;
        assert.match(run.hud(c).note, /Pull forward/);
        c.trailer.jackknifed = false;
      }
      if (def.id === 'cv') assert.deepEqual(c.vehicle.brokenDrive, [true, false, false, false]);
      if (def.id === 'leak')
        assert.deepEqual(c.leak, { wheel: 1, seconds: (longTrack ? 25 : shortClimb ? 15 : 11) * 60 });
      if (def.id === 'fan') assert.equal(c.vehicle.condition.heatGain, longTrack ? 2 : shortClimb ? 3 : 3.45);
      if (def.id === 'alternator') {
        assert.equal(c.batterySeconds, 40);
        assert.equal(c.batteryLife, longTrack ? 0 : shortClimb ? 540 : 420);
      }
      if (def.id === 'barehands') assert.ok(c.banned.winch);
      if (def.id === 'highrange') assert.ok(c.banned.range);
      if (def.id === 'opendiffs') assert.ok(c.banned.front && c.banned.rear);
      if (def.id === 'fumes') assert.equal(c.vehicle.condition.fuel, rations.shortie);
      c.phase = 'driving';
      checkClimb(run, c);
      for (const [s] of splits.slice(0, -1)) {
        c.s = s;
        c.x = glass ? line(s, b) : 0;
        c.time += 10;
        assert.equal(run.update(c).kind, 'split');
      }
      const extraSeconds = difficulty === 'realistic' ? 5 : 0;
      c.time += 10 + b + extraSeconds + (repeat ? 1 : 0);
      if (glass) {
        c.s = ends[b];
        c.x = line(c.s, b);
        const free = { ...c, scored: false };
        progress(free);
        assert.equal(free.phase, 'finished');
        // Keep driving: the same lookout doesn't end it twice, another one does.
        free.phase = 'driving';
        progress(free);
        assert.equal(free.phase, 'driving');
        const other = (b + 1) % ends.length;
        free.s = ends[other];
        free.x = line(free.s, other);
        progress(free);
        assert.equal(free.phase, 'finished');
        progress(c);
      } else c.phase = 'finished';
      const event = run.update(c);
      assert.equal(event.kind, 'finish');
      assert.equal(event.newBest, !repeat);
      assert.equal(run.best.time, 10 * splits.length + b + extraSeconds);
      assert.equal(run.update(c), null);
    }
  }
  if (moab) {
    // Passing beside the obstacle cannot replace a best. A driver can
    // still return to a missed feature before crossing the finish.
    for (const missed of expedition.features) {
      const c = atStart();
      run.update(c);
      c.phase = 'driving';
      for (const s of expedition.features) {
        Object.assign(c, { s, x: expedition.line(s) + (s === missed ? 4.5 : 0) });
        run.update(c);
      }
      c.s++;
      assert.match(run.hud(c).note, /Return to/);
      Object.assign(c, { phase: 'finished', s: expedition.end, x: expedition.line(expedition.end) });
      assert.equal(run.update(c), null);
      assert.match(run.summary(c, 'FJ40'), /missed/);
      assert.equal(run.best.time, 10);
    }
    // Retrying the only obstacle starts a complete new timed run.
    assert.ok(run.counting({ ...atStart(), retries: 1 }));
    continue;
  }
  const retry = { ...atStart(), retries: 1, retryAt: points[1][0], s: points[1][0] };
  run.update(retry);
  assert.equal(run.hud(retry).note, 'not counted');
  assert.equal(run.hud(retry).tip, '');
}
assert.equal(memory.size, Object.keys(challenges).length * (glass ? 3 : 1) * 2);
assert.ok(
  memory.has(
    'far-beyond-challenge-' +
      (cape
        ? 'cape-'
        : smoko
          ? 'smoko-'
          : cruiser
            ? 'cruiser-'
            : moab
              ? 'moab-' + obstacle + '-'
              : coffs
                ? 'coffs-'
                : fraser
                  ? 'fraser-'
                  : tas
                    ? 'tasmania-'
                    : glass
                      ? 'glasshouse-0-'
                      : '') +
      'hutrun-shortie',
  ),
);
console.log(track, memory.size, 'separate records, splits, retries, and repeat attempts passed');

// A revised challenge never compares a run with the old rules. Old times
// stay available in Pause, even after a first best under the new rules.
for (const id of ['fan', 'leak', 'alternator']) {
  const def = challenges[id];
  const path = cape
    ? 'cape-'
    : smoko
      ? 'smoko-'
      : cruiser
        ? 'cruiser-'
        : moab
          ? 'moab-' + obstacle + '-'
          : coffs
            ? 'coffs-'
            : glass
              ? 'glasshouse-1-'
              : tas
                ? 'tasmania-'
                : fraser
                  ? 'fraser-'
                  : '';
  const old = 'far-beyond-challenge-' + path + id + '-shortie';
  const record = JSON.stringify({ time: 123, splits: splits.map((_, i) => i) });
  const records = new Map([[old, record]]);
  const run = tracker(def, 'shortie', {
    getItem: (k) => records.get(k),
    setItem: (k, v) => records.set(k, v),
  });
  const c = atStart();
  run.hud(c);
  c.s = glass ? 340 : 50;
  if (glass) c.x = line(c.s, 1);
  c.phase = 'driving';
  c.time = 150;
  checkClimb(run, c);
  run.update(c);
  const changed = !longTrack && (wire || id === 'alternator');
  assert.equal(run.best?.time, changed ? undefined : 123);
  if (changed) assert.match(run.summary(c, 'FJ40'), /2:03.0 .*separately/);
  c.phase = 'finished';
  run.update(c);
  assert.equal(records.get(old), record);
  assert.equal(records.size, changed ? 2 : 1);
}

// The Perentie keeps its original fan calibration and best time on Wire Ridge.
if (wire) {
  const key = 'far-beyond-challenge-fan-perentie';
  const record = JSON.stringify({ time: 296, splits: splits.map((_, i) => i) });
  const run = tracker(challenges.fan, 'perentie', { getItem: (k) => (k === key ? record : null) });
  const c = atStart();
  run.hud(c);
  assert.equal(c.vehicle.condition.heatGain, 3);
  assert.equal(run.best.time, 296);
}

// Running out at the finish must not award a score on timed battery courses.
// On the longer routes a flat battery still only disables the winch.
{
  const run = tracker(challenges.alternator, 'shortie', null);
  const c = atStart();
  run.hud(c);
  c.phase = 'finished';
  c.time = 540;
  c.battery = 0;
  const result = run.update(c);
  if (longTrack) assert.equal(result.kind, 'finish');
  else {
    assert.equal(result, null);
    assert.equal(run.best, null);
    assert.match(run.summary(c, 'FJ40'), /flat battery/);
  }
}
console.log(track, 'previous scores and battery rules passed');
