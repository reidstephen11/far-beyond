import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/ridge.html' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { steering } = await import('./line.mjs');
const { stops, end } = await import('./route.js');
const { finish, ground } = await import('../crossing/drive.js');
assert.equal(finish, end);
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  scene = new T.Scene(),
  { obstacles } = world(scene);
// Check the timber that players see, including the step outside the collision box.
const hut = obstacles.find((o) => o.wood && o.s > end && o.w > 3);
const timber = scene.getObjectByName('Wire Ridge hut');
assert.ok(hut && timber);
const up = new T.Raycaster(new T.Vector3(), new T.Vector3(0, 1, 0), 0, 1);
function checkFooting(dx, dz) {
  const x = hut.x + dx,
    s = hut.s - dz;
  const soil = ground(x, s);
  up.ray.origin.set(x, soil - 1, -s);
  assert.ok(up.intersectObject(timber).length, `Gap under hut at x=${x}, s=${s}`);
}
for (const side of [-1, 1]) {
  for (const dz of [-2.1, 0.74, 2.36]) checkFooting(side * 1.8, dz);
  checkFooting(side * 1.75, 0);
  checkFooting(0, side * 2.3);
  checkFooting(side * 0.8, 2.8);
}
export function drive(mode, id, spawn = 10) {
  const c = create(R, obstacles, id, spawn);
  if (!['high', 'rush'].includes(mode))
    for (const key of ['range', 'front', 'rear', 'crawl']) operate(c, key);
  let reverseAt = 0;
  let best = 0,
    slow = 0;
  const contact = new Set();
  let last = spawn,
    pull = 0,
    uses = 0;
  for (let i = 0; i < 33000 && ['ready', 'driving'].includes(c.phase); i++) {
    if (process.env.AIR && i === 0) for (let k = 0; k < 2; k++) operate(c, 'tyres');
    if (c.s > (Number(process.env.UNTIL) || end + 20)) break;
    if (mode === 'reverse' && c.s > 50 && slow > 135 && !reverseAt) reverseAt = c.time;
    if (mode === 'rejoin' && c.s > 215 && slow > 128 && !reverseAt) reverseAt = c.time;
    const axis = steering(
      c,
      id,
      mode === 'rush'
        ? 'centre'
        : mode === 'rejoin'
          ? reverseAt
            ? 'main'
            : 'centre'
          : mode === 'reverse'
            ? reverseAt
              ? 'retry'
              : 'square'
            : mode,
    );
    if (mode === 'winch' && slow > 160 && !uses) {
      console.log('recovery', c.s.toFixed(1), operate(c, 'winch'));
      assert.ok(c.winch.attached);
      uses++;
    }
    if (mode === 'winch' && c.winch.attached && c.s > 59) operate(c, 'winch');
    if (process.env.WINCH && c.s > 14 && slow > 94 && !c.winch.attached && uses < 8) {
      const result = operate(c, 'winch');
      console.log('recovery', c.s.toFixed(1), result);
      if (!c.winch.attached) break;
      pull = c.s;
      uses++;
      slow = 0;
    }
    if (mode !== 'winch' && c.winch.attached && c.s - pull > 2.8) operate(c, 'winch');
    if (mode === 'rejoin' && reverseAt && !uses && c.time - reverseAt > 2.5) {
      console.log('recovery', c.s.toFixed(1), operate(c, 'winch'));
      assert.ok(c.winch.attached);
      pull = c.s;
      uses++;
    }
    if (reverseAt && c.time - reverseAt < (mode === 'rejoin' ? 2.5 : 3)) step(c, { drive: -1, axis: 0 });
    else
      step(c, { drive: 1, axis: mode === 'winch' && c.winch.attached ? 0 : axis, winchIn: c.winch.attached });
    if (c.s > best + 0.22) {
      slow = 0;
      best = c.s;
    } else if (++slow > (mode === 'reverse' || mode === 'winch' || mode === 'rejoin' ? 900 : 240)) break;
    for (const w of c.vehicle.wheels) if (w.contact) contact.add(w.surface);
    if (last !== c.retryAt) {
      console.log('gate', c.retryAt, c.time.toFixed(1));
      last = c.retryAt;
    }
    if (process.env.SPLIT && c.retryAt > spawn) break;
  }
  console.log(
    id,
    mode,
    spawn,
    c.phase,
    c.s.toFixed(2),
    c.x.toFixed(2),
    c.time.toFixed(1),
    c.peak.toFixed(2),
    [...contact].join(','),
  );
  if (!process.env.UNTIL && !process.env.SPLIT && mode === 'main' && spawn === 10) {
    assert.equal(c.phase, 'finished');
    assert.equal(c.retryAt, stops.at(-1)[0]);
    assert.ok(c.peak > 0.15);
    for (const id of [3, 4, 5, 7, 9]) assert.ok(contact.has(id), 'Missing surface ' + id);
  }
  if (process.env.SPLIT) assert.ok(c.retryAt > spawn || c.phase === 'finished', 'Failed to leave ' + spawn);
  if (mode === 'reverse' || mode === 'winch')
    assert.ok(c.s >= 76 && (reverseAt || uses) && !c.winch.attached);
  if (mode === 'rejoin') assert.ok(uses && !c.winch.attached && c.s >= 251);
  if (process.env.CHECK && spawn === 209 && mode === 'rush') assert.ok(c.s < 251 && slow > 240);
  if (process.env.CHECK && spawn === 209 && ['centre', '-1.2', '1.2'].includes(mode))
    assert.ok(c.s > 215 && c.s < 251 && slow > 240);
  if (process.env.CHECK && spawn === 10 && mode === 'centre')
    assert.ok(c.s < 40 && c.peak > 0.65 && slow > 240);
  if (process.env.CHECK && mode === 'square') assert.ok(c.s > 54 && c.s < 58 && slow > 240);
  if (process.env.CHECK && mode === 'shelf') assert.ok(c.s >= 181);
  if (process.env.CHECK && spawn === 127 && mode === '0') assert.ok(c.s < 165 && contact.has(8));
  c.physics.free();
  return c.phase === 'finished';
}
if (process.env.CLIMB) {
  const id = process.env.RIG || 'shortie';
  for (const [station] of stops.filter(([pos]) => pos >= 209)) {
    drive('main', id, station);
  }
} else if (process.env.PROBE)
  for (const m of process.env.PROBE.split(','))
    drive(m, process.env.RIG || 'shortie', Number(process.env.START) || 209);
else if (process.env.SPLIT) for (const st of stops) drive('main', process.env.RIG || 'shortie', st[0]);
else drive(process.env.MODE || 'main', process.env.RIG || 'shortie', Number(process.env.START) || 10);
