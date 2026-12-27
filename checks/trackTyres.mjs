// node_modules/.bin/vite-node checks/trackTyres.mjs
// The old tyres round the Claypan Circuit. Half-buried ones fold under a truck and stand up again,
// stacked ones scatter, and neither hurts the truck. Trucks are pointed straight at them.
// VEHICLE=willys tests one truck.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=flinders' };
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
const { vehicles } = await import('../src/data/vehicles.ts');
const { ground } = await import('../crossing/drive.js');
const { place, lapAt, hairpin, HALF, length } = await import('../flinders/circuit.js');

const trucks = (process.env.VEHICLE ?? 'f150,shortie,willys,unimog').split(',');
const R = await init();
const scene = new T.Scene(),
  built = world(scene);
await built.ready;
const list = built.obstacles.filter((o) => o.rubber);
const buried = list.filter((o) => o.rubber === 'buried');
assert.ok(buried.length > 50 && list.length - buried.length > 50);
console.log(buried.length, 'buried tyres,', list.length - buried.length, 'stacked');

/** A truck `back` metres short of a point, heading for it at `speed`. */
function aim(id, x, s, heading, speed, back = 7, side = 0) {
  const c = create(R, built.obstacles, id, -9, 0);
  const h = (heading * Math.PI) / 180;
  const px = x - back * Math.sin(h) + side * Math.cos(h),
    ps = s - back * Math.cos(h) - side * Math.sin(h);
  c.vehicle.teleport({ x: px, y: ground(px, ps) + 0.74, z: -ps, headingDeg: heading });
  c.vehicle.startEngine();
  c.phase = 'driving';
  for (let i = 0; i < 40; i++) step(c, { hold: true });
  c.vehicle.body.setLinvel({ x: speed * Math.sin(h), y: 0, z: -speed * Math.cos(h) }, true);
  return c;
}
const drive = (c, speed, seconds, each, pedal = 0.6) => {
  for (let i = 0; i < seconds * 60; i++) {
    step(c, { drive: c.vehicle.speed < speed ? pedal : 0 });
    each?.(c);
  }
};
const unhurt = (c, what) => {
  const k = c.vehicle.condition;
  assert.equal(k.engine, 1, what + ' hurts the engine');
  assert.ok(
    k.suspension.every((h) => h === 1),
    what + ' bends the suspension',
  );
  assert.equal(k.dents.length, 0, what + ' dents the body');
  assert.ok(c.vehicle.up().y > 0.8, what + ' tips the truck');
};

// On the flat start straight, so only the tyre is being tested.
const flat = buried
  .map((o) => ({ ...o, l: lapAt(o.x, o.s).l }))
  .filter((o) => o.l > 15 && o.l < 60)
  .slice(0, 1)[0];
for (const id of trucks)
  for (const speed of [2, 8, 16])
    for (const [way, turn, side] of [
      ['along', 0, vehicles[id].tuning.wheels[1].x],
      ['across', 90, vehicles[id].tuning.wheels[1].x],
      ['belly', 90, 0],
    ]) {
      const what = `${id} at ${speed} m/s, ${way}`;
      const c = aim(id, flat.x, flat.s, place(flat.l).heading + turn, speed, 7, side);
      const m = c.trackTyres.buried.find((t) => t.x === flat.x && t.s === flat.s);
      let least = 1,
        slowest = 99,
        belly = 0,
        shake = 0;
      drive(c, speed, 12 / speed + 0.5, () => {
        least = Math.min(least, m.stand);
        if (m.touched) {
          slowest = Math.min(slowest, c.vehicle.speed);
          belly = Math.max(belly, c.vehicle.bodyContact.force);
          shake = Math.max(shake, Math.abs(c.vehicle.body.linvel().y));
        }
      });
      console.log(
        what.padEnd(30),
        'folds to',
        least.toFixed(2),
        'slowest',
        slowest.toFixed(1),
        'lift',
        shake.toFixed(2),
        'belly',
        belly.toFixed(0),
      );
      assert.ok(way === 'belly' || least < 0.6, what + ': the tyre stays up');
      assert.ok(slowest > speed * (speed > 5 ? 0.7 : 0.4), what + ': the tyre stops the truck');
      assert.equal(belly, 0, what + ': the belly rests on the tyre');
      unhurt(c, what);
      drive(c, 0, 2.5);
      if (!m.touched) assert.equal(m.stand, 1, what + ': the tyre stands up again');
    }

// Parked on one, nothing creeps or shivers.
{
  const c = aim('f150', flat.x, flat.s, place(flat.l).heading + 90, 0, 1.486, 0.82);
  for (let i = 0; i < 180; i++) step(c, { hold: true });
  const m = c.trackTyres.buried.find((t) => t.x === flat.x && t.s === flat.s);
  assert.ok(m.stand < 0.5, 'A parked wheel holds it down');
  const at = c.vehicle.position,
    stand = m.stand;
  for (let i = 0; i < 120; i++) step(c, { hold: true });
  const now = c.vehicle.position;
  assert.ok(Math.hypot(now.x - at.x, now.y - at.y, now.z - at.z) < 0.15);
  assert.ok(Math.abs(m.stand - stand) < 0.05);
}

// Another driver's truck parked on one holds it down here too, and lets it up when it leaves.
{
  const c = create(R, built.obstacles, 'f150', -9, 0);
  c.phase = 'driving';
  const t = vehicles.shortie.tuning,
    w = t.wheels[0],
    m = c.trackTyres.buried.find((o) => o.x === flat.x && o.s === flat.s);
  const hub = w.y - t.suspensionRestLength + t.suspensionTravel * 0.5;
  const body = c.physics.world.createRigidBody(
    R.RigidBodyDesc.kinematicPositionBased().setTranslation(m.x - w.x, m.y + t.wheelRadius - hub, m.z - w.z),
  );
  c.otherTrucks = new Map([[body.handle, { body, tuning: t }]]);
  for (let i = 0; i < 60; i++) step(c, { hold: true });
  assert.ok(m.stand < 0.4, "Another driver's wheel folds it");
  c.otherTrucks.clear();
  for (let i = 0; i < 150; i++) step(c, { hold: true });
  assert.equal(m.stand, 1);
}

// Straight into the wall outside the hairpin.
for (const id of trucks)
  for (const speed of [3, 10, 18]) {
    const p = place(hairpin, HALF + 2.5),
      what = `${id} into the tyre wall at ${speed} m/s`;
    const c = aim(id, p.x, p.s, p.heading + 90, speed, 6.5);
    assert.ok(
      c.trackTyres.loose.every((t) => !t.moved),
      'The walls stand still until they are hit',
    );
    let least = 99;
    drive(c, speed, speed < 5 ? 5 : 1.2, () => (least = Math.min(least, c.vehicle.speed)), 1);
    const moved = c.trackTyres.loose.filter((t) => t.moved);
    console.log(what.padEnd(44), moved.length, 'tyres moved, down to', least.toFixed(1), 'm/s');
    assert.ok(moved.length > 2, what);
    unhurt(c, what);
    let settled = 0;
    while (settled < 60 * 25 && c.trackTyres.loose.some((t) => !t.resting && t.pace > 0.1)) {
      step(c, { hold: true });
      settled++;
    }
    const last = c.trackTyres.loose.filter((t) => t.moved);
    console.log('  settled after', (settled / 60).toFixed(1), 's,', last.length, 'moved in the end');
    assert.ok(settled < 60 * 25, what + ': the tyres never settle');
    for (const t of c.trackTyres.loose) {
      const { x, y, z } = t.to.p;
      assert.ok(y > ground(x, -z) - 0.15 && y < ground(x, -z) + 2.5, what + ': a tyre left the ground');
    }
    // The picture follows, and a retry puts the wall back.
    const meshes = scene.children.filter((o) => o.isInstancedMesh && o.geometry.type === 'TorusGeometry');
    assert.ok(meshes.length >= 4);
    built.water(1, c);
    const again = create(R, built.obstacles, id, -9, 0);
    built.water(2, again);
    assert.ok(again.trackTyres.loose.every((t) => !t.moved));
  }
assert.ok(length > 600);
console.log('Track tyres give way');
