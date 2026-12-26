// node_modules/.bin/vite-node checks/looseTyre.mjs
// A flat tyre driven on comes off its bead, then off the wheel. Checks the stages, how the truck stands
// and drives on the bare rim, the tyre left behind, fitting the spare, and every vehicle's wheel.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=salt' };
const pen = new Proxy(
  {},
  {
    get: (_, k) =>
      k === 'measureText'
        ? () => ({ width: 10 })
        : /Gradient|Pattern/.test(String(k))
          ? () => ({ addColorStop() {} })
          : /ImageData/.test(String(k))
            ? (w, h) => ({ data: new Uint8ClampedArray(4 * (w * h || 1)) })
            : () => {},
    set: () => true,
  },
);
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
globalThis.Path2D = class {
  constructor() {
    return new Proxy(this, { get: () => () => {} });
  }
};
const { ground: mesh } = await import('../salt/grid.js');
const { ground } = await import('../crossing/drive.js');
const sim = await import('../crossing/simulation.js');
const { lostTyreView } = await import('../crossing/lostTyres.js');
const { vehicles } = await import('../src/data/vehicles.ts');
const { rimRadius } = await import('../src/data/rims.ts');
const { VehicleModel } = await import('../src/render/vehicleModel.ts');
const { splitWheel } = await import('../src/render/looseTyre.ts');

const g = mesh(),
  R = await sim.init(),
  obstacles = [{ terrain: true, points: g.position, indices: g.index }];
function truckAt(id) {
  const c = sim.create(R, obstacles, id, 10, 0);
  c.vehicle.teleport({ x: 60, y: ground(60, 60) + 0.74, z: -60, headingDeg: 0 });
  c.vehicle.startEngine();
  c.phase = 'driving';
  return c;
}
const flat = (c, wheel) => {
  const k = c.vehicle.condition;
  k.tyreFault[wheel] = 'puncture';
  k.tyres[wheel] = k.tyreTarget[wheel] = 0;
};
/** Firm ground, so only the tyre is being tested. */
const firm = (c) => (c.vehicle.env = { ...c.vehicle.env, crust: undefined, soil: undefined });

for (const id of ['shortie', 'willys', 'bigbronco', 'unimog']) {
  const c = truckAt(id),
    v = c.vehicle,
    k = v.condition;
  firm(c);
  const t = v.tuning,
    model = new VehicleModel(t),
    scene = new T.Scene(),
    lost = lostTyreView(scene, model);
  flat(c, 1);
  const stages = [];
  let metres = 0,
    fastest = 0;
  const seen = new Set();
  for (let i = 0; i < 60 * 240 && k.tyreFault[1] !== 'gone'; i++) {
    sim.step(c, { drive: v.speed < 6 ? 0.35 : 0, axis: 0.06 });
    metres += Math.abs(v.speed) / 60;
    fastest = Math.max(fastest, Math.abs(v.speed));
    for (const e of c.hits) stages.push([e.fault, Math.round(metres)]);
    if (i % 30 === 0) {
      model.update(v, 1, 1 / 60);
      seen.add(k.tyreFault[1]);
      const loose = model.wheels[1].mesh.children.find((m) => m.visible && m.geometry.index.count > 9000);
      if (k.tyreFault[1] === 'rim') {
        assert.ok(loose, id + ' draws its loose tyre');
        const p = loose.geometry.getAttribute('position').array;
        assert.ok(p.every(Number.isFinite));
      }
    }
  }
  assert.deepEqual(
    stages.map(([f]) => f).filter(Boolean),
    ['rim', 'gone'],
    id + ' ' + JSON.stringify(stages),
  );
  assert.ok(stages[0][1] > 100 && stages[1][1] - stages[0][1] > 80, 'Not straight away: ' + stages);
  assert.match(c.tyreNews, /come off/);
  assert.equal(c.lostTyres.length, 1);

  // The truck settles on the rim, still upright and able to drive, and the tyre comes to rest.
  const before = metres;
  for (let i = 0; i < 60 * 12; i++) {
    sim.step(c, { drive: v.speed < 5 ? 0.8 : 0 });
    metres += Math.abs(v.speed) / 60;
    if (i % 30 === 0) lost(c, 1);
  }
  assert.ok(metres - before > 15, id + ' drives on its rim: ' + (metres - before));
  assert.ok(v.up().y > 0.9);
  assert.ok(Math.abs(v.tyreDown[1] - (t.wheelRadius - rimRadius[id])) < 1e-6);
  model.update(v, 1, 1 / 60);
  assert.ok(model.isBare(1) && !model.isBare(0));
  const tyre = c.lostTyres[0].to.p;
  const above = tyre.y - ground(tyre.x, -tyre.z);
  assert.ok(above > -0.05 && above < t.wheelRadius + 0.1, id + ' tyre lies on the ground: ' + above);
  const q = c.lostTyres[0].to.q;
  const axle = Math.abs(2 * (q.x * q.y + q.w * q.z));
  assert.ok(axle > 0.7, id + ' tyre falls over: ' + axle);
  assert.equal(lost(c, 1).length, 1);

  // Fitting the spare lifts the corner gently and draws a whole wheel again.
  while (Math.abs(v.speed) > 0.1) sim.step(c, { drive: 0, hold: true });
  assert.match(sim.operate(c, 'mend'), /Fitting spare/);
  let lift = 0;
  for (let i = 0; i < 60 * 19; i++) {
    sim.step(c, { hold: true });
    lift = Math.max(lift, v.body.linvel().y);
  }
  assert.equal(k.tyreFault[1], 'none');
  assert.equal(k.loose[1], 0);
  assert.ok(v.tyreDown[1] < 1e-6 && lift < 0.8, id + ' jumps on its spare: ' + lift);
  model.update(v, 1, 1 / 60);
  assert.ok(!model.isBare(1));
  console.log(id, JSON.stringify(stages), 'top speed', fastest.toFixed(1), 'lift', lift.toFixed(2));
  model.dispose();
  c.physics.free();
}

// Parked, a flat tyre stays as it is.
{
  const c = truckAt('shortie');
  flat(c, 0);
  for (let i = 0; i < 300; i++) sim.step(c, { hold: true });
  assert.ok(c.vehicle.condition.loose[0] < 0.01);
  c.physics.free();
}

// Every vehicle's wheel comes apart cleanly: no part of the tyre stays on the rim.
for (const [id, { tuning }] of Object.entries(vehicles)) {
  const model = new VehicleModel(tuning),
    wheel = model.wheels[0].mesh.geometry;
  const parts = splitWheel(wheel, tuning.wheelRadius, rimRadius[id]);
  const p = wheel.getAttribute('position');
  let edge = 0;
  for (const i of parts.rim.index.array) edge = Math.max(edge, Math.hypot(p.getY(i), p.getZ(i)));
  assert.ok(Math.abs(edge - rimRadius[id]) < 0.012, `${id}: rim ${edge.toFixed(3)}, listed ${rimRadius[id]}`);
  assert.equal(parts.rim.index.count + parts.tyre.index.count / 2, wheel.index.count);
  let tread = 0;
  for (const r of parts.radius) tread = Math.max(tread, r);
  assert.ok(tread > tuning.wheelRadius * 0.97, id);
  model.dispose();
}
console.log('Loose tyres passed: off the bead, off the wheel, bare rim, spare and every wheel.');
