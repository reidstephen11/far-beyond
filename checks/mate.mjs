// node_modules/.bin/vite-node checks/mate.mjs
// Drive with a mate on Wire Ridge, without a browser. A scripted player drives ahead on a good line and
// helps when asked. The mate must follow, get properly stuck, be winched out and reach the end, and
// must help a player who asks. Set VEHICLE for the mate's truck, SEED for its choices, and
// ONLY=together, traps (TRAP for one of them), help, order or whole for one part.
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
globalThis.sessionStorage = { getItem: () => null, setItem() {} };
globalThis.WebSocket = class {};
globalThis.Path2D = function () {
  return new Proxy({}, { get: () => () => {} });
};

const { init, create, step, operate } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { mate } = await import('../crossing/mate.js');
const { steering } = await import('../ridge/line.mjs');
const { road, finish } = await import('../crossing/drive.js');
const R = await init(),
  scene = new T.Scene(),
  { obstacles, ready } = world(scene);
await ready;
const DT = 1 / 60;
const id = process.env.VEHICLE || 'gq',
  only = process.env.ONLY;
const seeded = (n) => {
  n = (n * 48271 * 16807) % 2147483647;
  return () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646;
};

function pair(seed, spawn = [10, 0]) {
  const said = [];
  const buddy = mate({
    R,
    obstacles,
    scene: new T.Scene(),
    vehicle: 'shortie',
    id,
    difficulty: () => 'normal',
    random: seeded(seed),
    say(text) {
      said.push(text);
      if (process.env.LOG)
        console.log(`  ${c.time.toFixed(0)}s mate ${buddy.run?.s.toFixed(0)} you ${c.s.toFixed(0)}: ${text}`);
    },
  });
  const c = create(R, obstacles, 'shortie', ...spawn);
  for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
  buddy.attach(c, true);
  const run = (input) => {
    now += 1000 / 60;
    buddy.tick(DT);
    buddy.net.beforeStep(c, DT);
    step(c, input, DT);
    buddy.step(DT);
    if (c.time % 1 < DT) buddy.draw(now, 0.5, DT);
  };
  return { c, buddy, said, run };
}
const wait = (p, seconds, input = { hold: true, drive: 0 }) => {
  for (let i = 0; i < seconds * 60; i++) p.run(input);
};

/** Drives the player's truck: ahead on the good line, and back to a mate who is stuck. */
function player(p) {
  const { c, buddy } = p;
  let best = c.s,
    slow = 0,
    back = 0;
  const count = { pulls: 0, brought: 0, stuck: 0 };
  let asked = 0,
    was = '',
    since = 0,
    held = null;
  const backwards = () => {
    const s = c.s - 5,
      a = Math.atan2(c.x - road(s), 5) - c.yaw;
    return { drive: c.v < -1 ? 0 : -0.6, axis: Math.max(-1, Math.min(1, -2 * a)) };
  };
  const hold = () => ({ hold: true, drive: c.v > 0.3 ? -0.5 : 0 });
  return {
    count,
    input(until = finish + 1.5) {
      const m = buddy.run,
        d = buddy.driver,
        gap = c.s - m.s;
      if (d.state !== was) {
        was = d.state;
        since = c.time;
        if (was === 'stuck') count.stuck++;
      }
      if (d.state === 'out' || d.state === 'beaten' || (d.state === 'stuck' && c.time - since > 80)) {
        buddy.bringBack();
        count.brought++;
      }
      if (c.jack.state !== 'idle') return { jack: true };
      if (d.state === 'hooked') {
        // Handbrake on, and drive ahead if the rope drags this truck back.
        held ??= c.s;
        return c.s < held - 0.6
          ? { drive: 1, axis: steering(c, 'shortie', 'main') }
          : { hold: true, drive: 0 };
      }
      held = null;
      if (d.state === 'stuck') {
        if (gap > 25) return backwards();
        if (gap < 14 && gap > 0) return { drive: 1, axis: steering(c, 'shortie', 'main') };
        if (Math.abs(c.v) < 0.2 && c.time - asked > 2) {
          asked = c.time;
          buddy.help();
          if (d.state === 'hooked') count.pulls++;
        }
        return hold();
      }
      if (gap > 26 || c.s > until) {
        slow = 0;
        best = c.s;
        return hold();
      }
      if (back > 0) {
        back -= DT;
        best = c.s;
        return backwards();
      }
      if (c.s > best + 0.5) {
        best = c.s;
        slow = 0;
      } else if ((slow += DT) > 6) {
        slow = 0;
        back = 3;
      }
      return { drive: 1, axis: steering(c, 'shortie', 'main') };
    },
  };
}
const { traps } = await import('../crossing/mateDriver.js');
const { stops } = await import('../ridge/route.js');

// Each hard place on its own: the mate takes the poor line, and is past it in the end.
if (!only || only === 'traps')
  for (const [n, [from, to]] of traps.entries()) {
    if (process.env.TRAP && +process.env.TRAP !== n) continue;
    const start = stops.findLast(([s]) => s <= from - 1)[0];
    const p = pair(1, [start, 0]),
      { c, buddy } = p;
    buddy.driver.plan.forEach((q, i) => (q.poor = i === n));
    const you = player(p);
    while (c.time < 300 && buddy.run.s < to + 2 && c.phase !== 'stuck') {
      p.run(you.input(to + 24));
      if (process.env.LOG && c.time % 5 < DT)
        console.log(
          '   ',
          c.time.toFixed(0),
          buddy.driver.state,
          'mate',
          buddy.run.s.toFixed(1),
          (buddy.run.x - road(buddy.run.s)).toFixed(1),
          'up',
          buddy.run.vehicle.up().y.toFixed(2),
          'depth',
          buddy.run.depth.toFixed(2),
          'pull',
          Math.round(buddy.run.winch.tension),
          'you',
          c.s.toFixed(1),
        );
    }
    console.log(
      `trap ${from}-${to}: mate at ${buddy.run.s.toFixed(0)}, you at ${c.s.toFixed(0)} in ${c.time.toFixed(0)} s ·`,
      `called ${you.count.stuck}, pulled ${you.count.pulls}, brought back ${you.count.brought}`,
      c.reason,
    );
    assert.ok(buddy.run.s >= to + 2, 'The mate never gets past ' + from);
  }

// The player asks for help, with the mate behind and then in front.
const none = (buddy) => buddy.driver.plan.forEach((q) => (q.poor = false));
if (!only || only === 'help') {
  const p = pair(1, [181, 0]),
    { c, buddy } = p;
  none(buddy);
  const you = player(p);
  while (c.s < 198) p.run(you.input());
  wait(p, 10);
  const from = c.s;
  c.vehicle.parkBrake = false;
  buddy.help();
  for (let i = 0; i < 40 * 60 && !(i > 60 && buddy.driver.state === 'drive'); i++) p.run({ drive: 0 });
  console.log('mate behind pulled you back', (from - c.s).toFixed(1), 'm', p.said.slice(-3));
  assert.ok(from - c.s > 2.5, 'The mate pulls the player back');
  assert.equal(buddy.run.winch.attached, false);
}
if (!only || only === 'help') {
  const p = pair(1, [181, 0]),
    { c, buddy } = p;
  none(buddy);
  buddy.driver.swap(buddy.run, { s: 0 });
  buddy.bringBack();
  buddy.run.vehicle.teleport({ x: road(194), y: buddy.run.y + 3.2, z: -194, headingDeg: 30 });
  wait(p, 25);
  console.log('leading, waiting at', buddy.run.s.toFixed(0), 'you', c.s.toFixed(0));
  assert.ok(buddy.driver.waiting && buddy.run.s - c.s > 25, 'It waits when it gets ahead');
  buddy.help();
  wait(p, 30);
  console.log('came back to', (buddy.run.s - c.s).toFixed(1), 'm,', buddy.driver.state, p.said.slice(-2));
  assert.equal(buddy.driver.state, 'anchor');
  const hooked = operate(c, 'winch');
  assert.ok(c.winch.anchor?.kind === 'vehicle', hooked);
  const from = c.s,
    held = buddy.run.s;
  wait(p, 7, { drive: 0, winchIn: true });
  console.log(
    hooked,
    '· you moved',
    (c.s - from).toFixed(1),
    'm, mate',
    (buddy.run.s - held).toFixed(1),
    'm',
  );
  assert.ok(c.s - from > 3, 'The player winches off the mate');
  assert.ok(Math.abs(buddy.run.s - held) < 2, 'The mate holds');
}

// Trading places: the mate comes past a player who has pulled over, and later lets them past.
if (!only || only === 'order') {
  const p = pair(1, [127, 0]),
    { c, buddy } = p;
  none(buddy);
  p.run({ drive: 1 });
  console.log(buddy.swap());
  wait(p, 6);
  // Pull over to the right, and stop.
  for (let i = 0; i < 60 * 12 && c.x - road(c.s) < 1.5; i++) {
    const s = c.s + 4,
      a = Math.atan2(road(s) + 1.8 - c.x, 4) - c.yaw;
    p.run({ drive: 1, axis: Math.max(-1, Math.min(1, 2 * a)) });
  }
  console.log('you are', (c.x - road(c.s)).toFixed(1), 'm right of centre at', c.s.toFixed(0));
  wait(p, 40);
  console.log(
    'mate',
    (buddy.run.s - c.s).toFixed(1),
    'm ahead',
    p.said,
    'engine',
    buddy.run.vehicle.condition.engine,
  );
  assert.ok(buddy.run.s > c.s + 6, 'It comes past');
  assert.ok(
    c.vehicle.condition.engine > 0.95 && buddy.run.vehicle.condition.engine > 0.95,
    'Without a crash',
  );
}

if (only === 'whole')
  for (const seed of (process.env.SEED || '1').split(',').map(Number)) {
    const p = pair(seed),
      { c, buddy } = p,
      you = player(p);
    while (c.time < 1300 && c.phase !== 'finished' && c.phase !== 'stuck') {
      p.run(you.input());
      if (process.env.TRACE && c.time % 5 < DT)
        console.log(
          '   ',
          c.time.toFixed(0),
          buddy.driver.state,
          'mate',
          buddy.run.s.toFixed(1),
          'you',
          c.s.toFixed(1),
          (c.x - road(c.s)).toFixed(1),
          'up',
          c.vehicle.up().y.toFixed(2),
          'yaw',
          c.yaw.toFixed(2),
          'heat',
          c.vehicle.condition.engineHeat.toFixed(2),
        );
    }
    console.log(
      `seed ${seed}`,
      c.phase,
      c.reason,
      c.time.toFixed(0) + ' s',
      you.count,
      'engine',
      buddy.run.vehicle.condition.engine,
    );
    assert.equal(c.phase, 'finished');
    assert.ok(buddy.home, 'Both trucks have to make it');
  }
process.exit(0);
