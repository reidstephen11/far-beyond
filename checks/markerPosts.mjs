// node_modules/.bin/vite-node checks/markerPosts.mjs
// Marker posts beside the tracks. Thin stakes drop at a touch. Thick posts hold a gentle push, then
// lean over, and neither damages the truck. TRACK=smoko and so on, VEHICLE=willys tests one truck.
import assert from 'node:assert/strict';
import * as T from 'three';
const track = process.env.TRACK ?? 'tasmania';
globalThis.location = { pathname: '/', search: '?track=' + track };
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
const { markerView } = await import('../crossing/markerPosts.js');
const { ground, start } = await import('../crossing/drive.js');

const trucks = (process.env.VEHICLE ?? 'willys,shortie,f150,unimog').split(',');
const R = await init(),
  scene = new T.Scene(),
  built = world(scene);
await built.ready;
const show = markerView(scene, built.obstacles);
const list = built.obstacles.filter((o) => o.marker);
const first = create(R, built.obstacles, 'shortie', start, 0);
const stakes = first.markerPosts.filter((m) => m.stake),
  thick = first.markerPosts.filter((m) => !m.stake);
console.log(track, stakes.length, 'stakes,', thick.length, 'thick posts');
assert.ok(list.length > 1 && list.length === first.markerPosts.length);
// The ridge at Smoko Spur is too short and steep for a longer run.
const BACK = track === 'smoko' ? 3 : 5.5;
const lean = (m) => Math.hypot(m.lean.x, m.lean.z);
const drawnLean = (i) => {
  const { elements: e } = list[i].marker.parts[0].matrix;
  return Math.acos(Math.min(1, e[5] / Math.hypot(e[4], e[5], e[6])));
};

/** A truck pointed at a post along the flattest way in. */
function aim(id, at, speed, side = 0, back = BACK) {
  const c = create(R, built.obstacles, id, start, 0);
  const m = c.markerPosts[first.markerPosts.indexOf(at)];
  const solid = built.obstacles.filter(
    (o) => !o.terrain && !o.marker && Math.hypot(o.x - m.x, o.s + m.z) < 9,
  );
  let best = null;
  for (let h = 0; h < 360; h += 10) {
    const a = (h * Math.PI) / 180;
    const heights = [-back, -3, 0, 3, 6].flatMap((d) =>
      [-1, 1].map((k) =>
        ground(m.x + d * Math.sin(a) + k * Math.cos(a), -m.z + d * Math.cos(a) - k * Math.sin(a)),
      ),
    );
    let rough = Math.max(...heights) - Math.min(...heights);
    for (const o of solid) {
      const dx = o.x - m.x,
        ds = o.s + m.z,
        off = Math.abs(dx * Math.cos(a) - ds * Math.sin(a));
      if (off < 1.8) rough += 3;
    }
    if (!best || rough < best.rough) best = { h, a, rough };
  }
  const { a, h } = best;
  const x = m.x - back * Math.sin(a) - side * Math.cos(a),
    s = -m.z - back * Math.cos(a) + side * Math.sin(a);
  c.vehicle.teleport({ x, y: ground(x, s) + 0.8, z: -s, headingDeg: h });
  c.vehicle.startEngine();
  c.phase = 'driving';
  for (let i = 0; i < 50; i++) step(c, { hold: true });
  if (speed) c.vehicle.body.setLinvel({ x: speed * Math.sin(a), y: 0, z: -speed * Math.cos(a) }, true);
  const heading = { x: Math.sin(a), z: -Math.cos(a) };
  return {
    c,
    m,
    best,
    past: () => (c.x - m.x) * heading.x + (-c.s - m.z) * heading.z,
    along: () => {
      const v = c.vehicle.body.linvel();
      return v.x * heading.x + v.z * heading.z;
    },
  };
}
/** The flattest place of a kind, so only the post is being tested. */
const flattest = (kind) =>
  kind.map((m) => [m, aim('shortie', m, 0).best.rough]).sort((a, b) => a[1] - b[1])[0]?.[0];

function hit(id, at, speed, pedal, side = 0, seconds = 5) {
  const { c, m, along, past } = aim(id, at, speed, side);
  let before = 0,
    after = Infinity;
  for (let i = 0; i < seconds * 60 && c.phase === 'driving'; i++) {
    const v = along();
    step(c, { drive: pedal && c.vehicle.speed < Math.max(speed, 1.5) ? pedal : 0 });
    if (!m.touched && !lean(m)) before = v;
    else after = Math.min(after, along());
    // Stop there, before it meets anything else.
    if (past() > 5) break;
  }
  const k = c.vehicle.condition;
  console.log(
    `${id} ${speed} m/s pedal ${pedal} side ${side}`.padEnd(38),
    'lean',
    ((lean(m) * 180) / Math.PI).toFixed(0).padStart(3),
    'touch at',
    before.toFixed(2),
    'slowest',
    after.toFixed(2),
    'engine',
    k.engine.toFixed(2),
    'dents',
    k.dents.length,
  );
  assert.ok(Number.isFinite(lean(m)) && Number.isFinite(c.x));
  // On a steep bank it can slide off or roll before it gets there. That says nothing about the post.
  if (after === Infinity) return { c, m, before, after };
  assert.ok(c.vehicle.up().y > 0.6, 'The truck stays upright');
  assert.equal(k.engine, 1, 'A post hurts the engine');
  return { c, m, before, after };
}
const stake = flattest(stakes),
  post = flattest(thick.filter((m) => m.r === Math.max(...thick.map((t) => t.r))));
for (const id of trucks) {
  if (stake)
    for (const [speed, side] of [
      [1.5, 0],
      [1.5, 0.7],
      [8, 0],
      [16, 0.7],
    ]) {
      const { m, before, after } = hit(id, stake, speed, 0.5, side);
      assert.ok(m.down, 'A stake falls flat');
      assert.ok(after > before * 0.6 || speed < 2, 'A stake barely slows a truck');
    }
  if (!post) continue;
  // A crawl with no throttle doesn't move it.
  const soft = hit(id, post, 1, 0, 0, 6);
  assert.ok(lean(soft.m) < 0.35, 'A thick post stands up to a nudge');
  hit(id, post, 0, 1, 0, 8);
  const slow = hit(id, post, 3, 1);
  const quick = hit(id, post, 8, 0.5);
  assert.ok(lean(quick.m) > 0.7, 'A thick post gives way to a proper run');
  hit(id, post, 16, 0.5, 0.6);
  built.water(1, quick.c);
  show(quick.c);
  const i = quick.c.markerPosts.indexOf(quick.m);
  assert.ok(Math.abs(drawnLean(i) - lean(quick.m)) < 0.15, 'The picture follows');
  if (quick.m.anchor) assert.ok(!quick.c.anchors.includes(quick.m.anchor), 'A fallen post holds no winch');
  show(create(R, built.obstacles, id, start, 0));
  assert.ok(drawnLean(i) < 0.15, 'A retry stands it up again');
}
if (track === 'tasmania') {
  // A trailer behind the truck follows it over a stake and a thick post.
  const { road } = await import('../crossing/drive.js');
  for (const at of [stake, post]) {
    const s = -at.z - 8;
    const c = create(R, built.obstacles, 'f150', s, at.x - road(s));
    const m = c.markerPosts[first.markerPosts.indexOf(at)];
    c.towBoat();
    c.vehicle.startEngine();
    for (let i = 0; i < 1200 && c.phase !== 'stuck' && -c.s - m.z > -9; i++)
      step(c, { drive: c.vehicle.speed < 2.5 ? 0.8 : 0, steer: 0 });
    console.log(
      'towing',
      m.stake ? 'stake' : 'post',
      'lean',
      lean(m).toFixed(2),
      'past',
      (c.s + m.z).toFixed(1),
      c.reason,
    );
    assert.ok(Number.isFinite(c.trailer.body.translation().x) && !c.trailer.tipped);
  }
}
console.log('Marker posts give way');
