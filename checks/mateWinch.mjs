// node_modules/.bin/vite-node checks/mateWinch.mjs
// Two drivers in one room, without a browser: one winches the other, then pauses, drops off the
// network, comes back or retries. The rope must reel only while its own driver is reeling, and a truck that
// retries must not hit the others on its way.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = {
  pathname: '/',
  search: '?track=wire-ridge',
  host: 'check',
  hostname: 'check',
  protocol: 'http:',
};
const image = () => {
  const on = {};
  return {
    width: 4,
    height: 4,
    style: {},
    classList: { toggle() {} },
    append() {},
    setAttribute() {},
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
  measureText: () => ({ width: 40 }),
  getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
};
const context = new Proxy(pixels, { get: (t, k) => t[k] || (() => {}) });
globalThis.document = {
  createElementNS: image,
  createElement: () => ({ ...image(), getContext: () => context }),
  body: { append() {} },
  addEventListener() {},
};
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
// A clock that runs with the steps, so a slow machine gives the same answer.
let now = 1000;
performance.now = () => now;
let tab;
globalThis.sessionStorage = { getItem: () => null, setItem() {} };
/** The relay: passes messages on after a twelfth of a second. */
const DELAY = 5;
let post = [];
function deliver() {
  const due = post.filter((p) => --p.wait <= 0);
  post = post.filter((p) => p.wait > 0);
  for (const { to, m } of due) to.hear(m);
}
const lines = [];
globalThis.WebSocket = class {
  static OPEN = 1;
  readyState = 1;
  constructor() {
    this.id = tab;
    lines.push(this);
  }
  on = {};
  addEventListener(k, f) {
    this.on[k] = f;
  }
  hear(m) {
    this.on.message({ data: JSON.stringify(m) });
  }
  send(text) {
    if (text === 'ping') return;
    for (const other of lines)
      if (other !== this) post.push({ to: other, m: { ...JSON.parse(text), from: this.id }, wait: DELAY });
  }
  close() {}
};
globalThis.setInterval = () => 0;

const { init, create, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { online } = await import('../crossing/online.js');
const { road, ground } = await import('../crossing/drive.js');
const R = await init(),
  scene = new T.Scene(),
  built = world(scene);
await built.ready;

// A steady climb.
const LOW = +(process.env.AT ?? 100);
/** What a retry looks like to the other driver. */
function place(d, s) {
  d.c.vehicle.teleport({ x: road(s), y: ground(road(s), s) + 0.75, z: -s, headingDeg: 0 });
}
/** Two trucks on a climb. The one above hooks the front of the other. */
function pair() {
  lines.length = 0;
  post = [];
  const drivers = ['driver-a', 'driver-b'].map((id, i) => {
    tab = id.replace('-', '');
    const vehicle = i ? 'willys' : 'sooty80';
    const net = online({ room: 'check', vehicle, scene: new T.Scene() });
    const c = create(R, built.obstacles, vehicle, i ? LOW : LOW + 17);
    net.attach(c);
    c.phase = 'driving';
    return { net, c, line: lines.at(-1), paused: false, input: {} };
  });
  drivers.forEach((d, i) =>
    d.line.hear({ k: 'welcome', id: d.line.id, seat: i, peers: [{ id: lines[1 - i].id, seat: 1 - i }] }),
  );
  return drivers;
}
function run(drivers, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    now += 1000 / 60;
    deliver();
    for (const d of drivers) {
      if (d.gone) continue;
      d.net.frame(d.c, now);
      if (d.paused) continue;
      d.net.beforeStep(d.c, 1 / 60);
      step(d.c, d.input);
    }
  }
}
function hooked() {
  const [a, b] = pair();
  run([a, b], 1);
  // Turn the first truck round, so its winch faces the other.
  const p = a.c.vehicle.position;
  a.c.vehicle.teleport({ x: road(-p.z), y: p.y + 0.1, z: p.z, headingDeg: 180 });
  a.input = { hold: true };
  run([a, b], 1);
  const anchor = a.c.anchors.find((k) => k.kind === 'vehicle' && k.at === 'front');
  assert.ok(a.c.winch.attach(a.c.vehicle, anchor), 'The winch hooks up');
  a.input = { hold: true, winchIn: true };
  const from = b.c.s;
  let fastest = 0;
  for (let i = 0; i < 100; i++) {
    run([a, b], 0.05);
    fastest = Math.max(fastest, b.c.vehicle.speed);
  }
  console.log('reeled in', (b.c.s - from).toFixed(2), 'm, fastest', fastest.toFixed(2), 'm/s');
  assert.ok(b.c.s - from > 2, 'A winch pulls the other truck');
  // The drum turns at 1 m/s.
  assert.ok(fastest < 2, 'A winch flings the other truck along');
  return [a, b];
}
const moved = (b, drivers, seconds) => {
  const from = b.c.s;
  run(drivers, seconds);
  return b.c.s - from;
};
{
  const [a, b] = hooked();
  a.paused = true;
  run([a, b], 1);
  const m = moved(b, [a, b], 6);
  console.log('while its driver is paused', m.toFixed(2), 'm, pull', Math.round(b.net.peers()[0].pull));
  assert.ok(Math.abs(m) < 0.4, 'A paused winch keeps reeling');
  a.paused = false;
  const again = moved(b, [a, b], 3);
  console.log('after Pause', again.toFixed(2), 'm');
  assert.ok(again > 0.8, 'It reels again after Pause');
}
{
  const [a, b] = hooked();
  a.gone = true;
  b.line.hear({ k: 'leave', id: a.line.id });
  run([a, b], 1);
  const m = moved(b, [a, b], 6);
  console.log('after its driver drops out', m.toFixed(2), 'm');
  assert.ok(Math.abs(m) < 0.4, 'A driver who left keeps reeling');
  run([a, b], 3);
  assert.equal(b.c.towed, false, 'The rope lets go in the end');
  assert.equal(b.net.peers()[0].winch, null);
}
{
  // Pulled along by a truck that drives off with the drum still.
  const [a, b] = hooked();
  a.input = { drive: -0.6 };
  let jerk = 0,
    was = b.c.vehicle.speed;
  const from = b.c.s;
  for (let i = 0; i < 240; i++) {
    run([a, b], 1 / 60);
    jerk = Math.max(jerk, Math.abs(b.c.vehicle.speed - was));
    was = b.c.vehicle.speed;
  }
  console.log('towed', (b.c.s - from).toFixed(2), 'm, sharpest jerk', jerk.toFixed(2), 'm/s in a step');
  assert.ok(b.c.s - from > 0.5, 'The rope tows the other truck');
}
{
  // The driver being winched retries from a little further down the track.
  const [a, b] = hooked();
  place(b, LOW - 9);
  run([a, b], 1);
  assert.equal(a.c.winch.attached, false, 'A retry lets go of the rope');
}
{
  // A driver retries from just past another truck.
  const [a, b] = pair();
  a.input = b.input = { hold: true, drive: 0.01 };
  run([a, b], 1);
  place(a, LOW + 6);
  run([a, b], 1);
  place(a, LOW - 6);
  run([a, b], 1);
  assert.equal(b.c.vehicle.condition.engine, 1, 'Their truck hits nothing on the way');
  assert.equal(b.c.vehicle.condition.dents.length, 0);
}
console.log('A winch from another driver stops when they do');
process.exit(0);
