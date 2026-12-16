import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=coffs' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { stages, beds, end, line, rise, clearing } = await import('./route.js');
const { finish, smooth, clamp } = await import('../crossing/drive.js');
assert.equal(finish, end);
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const { obstacles } = world(new T.Scene());
const R = await init();
console.log(rise, 'metres uphill', obstacles.length, 'shapes');
// This steering is used only here. The game has no preferred route or steering aid.
function aim(s, mode) {
  if (mode !== 'line' && mode !== 'right') return mode === 'rush' ? 0 : Number(mode);
  if (s >= 60 && s <= 88) return 1.09 * smooth(62, 68, s) * (1 - smooth(83, 88, s));
  const island = (mode === 'line' ? -1 : 1) * 1.99 * smooth(232, 239, s) * (1 - smooth(245, 252, s));
  return (
    island +
    beds.reduce(
      (v, [t, , side, h]) =>
        v + (h < 0.46 ? 0 : -side * 1.08 * smooth(t - 6.9, t - 2.3, s) * (1 - smooth(t + 4.4, t + 7.6, s))),
      0,
    )
  );
}
function run(id, spawn, mode, until) {
  const c = create(R, obstacles, id, spawn);
  if (process.env.TOOLS) {
    operate(c, 'winch');
    assert.ok(c.winch.attached, 'No anchor from ' + spawn);
    operate(c, 'winch');
    assert.equal(c.winch.attached, false);
    operate(c, 'boards');
    assert.ok(c.tools.planks.placed.length);
    operate(c, 'collect');
    assert.equal(c.tools.planks.placed.length, 0);
  }
  if (mode !== 'rush') for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
  let high = spawn,
    last = 0,
    peak = 0,
    light = 0,
    mark = spawn;
  const gates = new Set([spawn]);
  while (c.phase !== 'finished' && !c.reason && c.time < 600 && c.s < until) {
    const ahead = 2.9,
      s = c.s + ahead;
    const angle = Math.atan2(line(s) + aim(s, mode) - c.x, ahead) - c.yaw;
    step(c, { drive: 1, axis: clamp(2.42 * Math.atan2(Math.sin(angle), Math.cos(angle)), -1, 1) });
    gates.add(c.retryAt);
    peak = Math.max(peak, Math.abs(c.vehicle.up().x));
    if (c.tyres.some((t) => !t.contact)) light++;
    if (c.s > high + 0.22) {
      high = c.s;
      last = c.time;
    }
    if (process.env.TRACE && c.s > mark + 0.5) {
      mark = c.s;
      console.log(
        c.s.toFixed(1),
        (c.x - line(c.s)).toFixed(2),
        c.v.toFixed(1),
        c.vehicle.up().x.toFixed(2),
        c.tyres.map((t) => +t.contact).join(''),
      );
    }
    if (c.time - last > 5) break;
  }
  const ok = until === end ? c.phase === 'finished' : c.s >= until;
  console.log(
    id,
    mode,
    spawn,
    ok ? 'pass' : 'stalled',
    c.reason,
    c.s.toFixed(2),
    'offset',
    (c.x - line(c.s)).toFixed(2),
    c.time.toFixed(1) + 's',
    'tilt',
    Math.round((Math.asin(peak) * 180) / Math.PI),
    'wheel up',
    Math.round(light / 60) + 's',
    gates.size,
  );
  c.physics.free();
  if (mode === 'line' || mode === 'right') {
    assert.ok(ok);
    if (spawn === 10 && until === end) assert.equal(gates.size, stages.length);
  } else if (process.env.CHECK) {
    assert.ok(!ok, 'A fixed line cleared the climb at ' + spawn);
  }
}
for (const id of (process.env.RIG || 'shortie').split(',')) {
  if (process.env.GRID) {
    for (const { stop } of stages.slice(1)) {
      for (const [s, side] of clearing(stop)) {
        const c = create(R, obstacles, id, s, side);
        console.log(id, stop, s, side, c.vehicle.up().y.toFixed(3), c.v.toFixed(3));
        assert.ok(
          c.vehicle.up().y > 0.96 &&
            Math.abs(c.v) < 0.15 &&
            Math.abs(c.s - s) < 0.3 &&
            Math.abs(c.x - line(s) - side) < 0.3,
        );
        c.physics.free();
      }
    }
    continue;
  }
  for (const mode of (process.env.PROBE || 'line').split(',')) {
    if (process.env.SPLIT) stages.forEach(({ stop }, i) => run(id, stop, mode, stages[i + 1]?.stop ?? end));
    else run(id, Number(process.env.START) || 10, mode, Number(process.env.UNTIL) || end);
  }
}
