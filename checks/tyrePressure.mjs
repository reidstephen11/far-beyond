// node_modules/.bin/vite-node checks/tyrePressure.mjs
// The four tyre pressures: choosing them, what each does on soft ground, and what 12 psi costs on hard ground.
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=salt' };
const { ground: mesh } = await import('../salt/grid.js');
const { ground } = await import('../crossing/drive.js');
const sim = await import('../crossing/simulation.js');
const { updateDamage } = await import('../src/sim/vehicle/damage.ts');
const { tyreGripMultiplier } = await import('../src/sim/vehicle/condition.ts');
const { pressurePsi, setPressure, sandPressure, nextPressure } =
  await import('../src/sim/vehicle/tyrePressure.ts');
const { SurfaceId } = await import('../src/data/surfaces.ts');

const g = mesh(),
  R = await sim.init(),
  obstacles = [{ terrain: true, points: g.position, indices: g.index }];
function truckAt(x, s, speed, psi, id = 'shortie') {
  const c = sim.create(R, obstacles, id, 10, 0);
  c.vehicle.teleport({ x, y: ground(x, s) + 0.74, z: -s, headingDeg: 0 });
  c.vehicle.startEngine();
  for (let i = 0; i < 40; i++) {
    c.vehicle.step({ throttle: 0, brake: 0, steer: 0, handbrake: true }, 1 / 60);
    c.physics.step();
    c.vehicle.postStep(1 / 60);
  }
  setPressure(c.vehicle.condition, psi);
  c.phase = 'driving';
  c.vehicle.body.setLinvel({ x: 0, y: 0, z: -speed }, true);
  return c;
}

// The Tyres button steps down through all four and back up, but only on a parked truck.
const c = truckAt(60, 60, 0, 36);
const seen = [];
for (let i = 0; i < 4; i++) seen.push(sim.operate(c, 'tyres'));
assert.deepEqual(seen, ['24 psi', '18 psi', '12 psi', '36 psi']);
assert.equal(nextPressure(12), 36);
c.vehicle.speed = 5;
assert.match(sim.operate(c, 'tyres'), /Stop/);

// Each step down floats better and grips better.
const at = (psi) => ({
  tyrePressurePsi: psi,
  lowPressure: psi < 36,
  tyres: [1, 1, 1, 1],
  tyreFault: Array(4).fill('none'),
});
for (const [high, low] of [
  [36, 24],
  [24, 18],
  [18, 12],
]) {
  assert.ok(sandPressure(at(low)).sink < sandPressure(at(high)).sink);
  assert.ok(sandPressure(at(low)).drag < sandPressure(at(high)).drag);
  assert.ok(tyreGripMultiplier(at(low), 0) > tyreGripMultiplier(at(high), 0));
}
assert.equal(pressurePsi({ lowPressure: true }), 18);

// A slow crawl over dark salt, seconds before the wheels are half way down their holes.
const lasts = (psi) => {
  const c = truckAt(60, 60, 0, psi);
  c.vehicle.env = { ...c.vehicle.env, crust: { weakAt: () => 1 } };
  let t = 0;
  while (t < 40 && Math.max(...c.vehicle.wheels.map((w) => w.bog)) < 0.4) {
    sim.step(c, { drive: 0, hold: true });
    t += 1 / 60;
  }
  return t;
};
const [hard, soft, slack] = [36, 18, 12].map(lasts);
assert.ok(hard < soft && soft < slack, 'Salt: ' + [hard, soft, slack]);

// The rest looks at one tyre meeting a rock, a hole and a corner at each pressure.
const cuts = (psi, change) => {
  const c = truckAt(60, 60, 0, psi),
    v = c.vehicle;
  v.wheelLandings.fill(0);
  v.wheelStrikes.fill(0);
  v.rand = () => 0.004;
  Object.defineProperty(v, 'cornering', { value: 0, writable: true });
  change(v);
  updateDamage(v, 1 / 60);
  return v.condition.tyreFault.find((f) => f !== 'none') ?? 'none';
};
const landing = (speed) => (v) => {
  v.wheels[0].surface = SurfaceId.Rock;
  v.wheelLandings[0] = speed;
};
assert.deepEqual(
  [36, 18, 12].map((psi) => cuts(psi, landing(5.8))),
  ['none', 'none', 'puncture'],
);
// Crawling over the tracks' rocks lands at up to 3.6 m/s and must stay safe.
assert.equal(cuts(12, landing(3.6)), 'none');
assert.deepEqual(
  [36, 18, 12].map((psi) => cuts(psi, (v) => (v.wheelStrikes[0] = 5))),
  ['none', 'none', 'puncture'],
);
const corner = (v) => {
  v.speed = 9;
  v.cornering = 10.5;
  v.wheels[0].load = 9000;
  v.wheels[0].contact = true;
};
assert.deepEqual(
  [36, 18, 12].map((psi) => cuts(psi, corner)),
  ['none', 'none', 'rim'],
);
// A rock knocking the truck sideways at a crawl is not a hard corner.
assert.equal(
  cuts(12, (v) => {
    corner(v);
    v.speed = 2;
    v.cornering = 20;
  }),
  'none',
);
// Turning as hard as it will go on grippy salt, the F-150 keeps its tyres on at every pressure.
for (const psi of [24, 18, 12])
  for (const axis of [() => 1, (t) => Math.sin(t * 1.1)]) {
    const c = truckAt(60, 60, 0, psi, 'f150');
    let peak = 0;
    for (let i = 0; i < 60 * 25; i++) {
      sim.step(c, { drive: 1, axis: axis(i / 60) });
      peak = Math.max(peak, c.vehicle.cornering);
    }
    assert.ok(peak > 5, 'a hard turn: ' + peak);
    assert.ok(
      c.vehicle.condition.tyreFault.every((f) => f === 'none'),
      psi + ' psi: a tyre came off in a turn',
    );
    c.physics.free();
  }
console.log(
  'Tyre pressures passed: seconds on dark salt',
  hard.toFixed(1),
  soft.toFixed(1),
  slack.toFixed(1),
);
