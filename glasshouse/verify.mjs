import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=glasshouse' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { line, stages, grid, band, spur } = await import('./route.js');
const { exits, progress } = await import('./course.js');
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  { obstacles } = world(new T.Scene());
const rig = process.env.RIG || 'shortie';
const bare = !!process.env.BARE;
// All six drivers must start upright and clear of each other. The forestry road
// must never award a stage even when a driver crossed the start line.
const trucks = [];
for (let seat = 0; seat < 6; seat++) {
  const c = create(R, obstacles, rig, ...grid(10, seat));
  assert.ok(c.vehicle.up().y > 0.95);
  for (const p of trucks) assert.ok(Math.hypot(p.x - c.x, p.s - c.s) > 4);
  trucks.push({ x: c.x, s: c.s });
  for (let i = 1; i < 8; i++) {
    c.entered.add(i);
    c.s = exits[i];
    c.x = line(c.s) + spur(c.s);
    progress(c);
    assert.ok(!c.cleared.has(i) && !c.entered.has(i));
  }
  c.physics.free();
}
console.log(rig, 'all six grid positions and forestry road scoring OK');
function drive(i) {
  const s = stages[i][0],
    c = create(R, obstacles, rig, s);
  for (const k of ['range', 'front', 'rear', 'crawl', 'tyres', 'tyres']) operate(c, k);
  let last = s,
    slow = 0,
    pull = 0,
    uses = [];
  const target = i === 7 ? 1481 : stages[i + 1][0] + 1;
  for (let j = 0; j < 26000 && c.s < target && !c.reason; j++) {
    const ahead = 3.5,
      t = c.s + ahead;
    let x = line(t) + (Number(process.env.WASH) || (rig === 'perentie' ? 1.9 : 0)) * band(t, 118, 191, 14);
    if (!bare)
      x +=
        (Number(process.env.SWAMP) || -4.6) * band(t, 292, 382, 15) +
        (Number(process.env.TWIN) || -3.5) * band(t, 891, 1008, 17) -
        1.55 * band(t, 490, 536, 12) -
        (Number(process.env.STAIR) || 2) * band(t, 1104, 1198, 10) -
        (Number(process.env.FINAL) || (rig === 'perentie' ? -1.8 : 1.5)) * band(t, 1299, 1460, 11);
    const a = Math.atan2(x - c.x, ahead) - c.yaw;
    const axis = Math.max(-1, Math.min(1, 2.55 * Math.atan2(Math.sin(a), Math.cos(a))));
    if (c.s > last + 0.23) {
      slow = 0;
      last = c.s;
    } else slow++;
    if (!bare && j > 160 && slow > 86 && !c.winch.attached) {
      operate(c, 'winch');
      if (!c.winch.attached) break;
      uses.push(Math.round(c.s));
      pull = c.s;
      slow = 0;
    }
    if (c.winch.attached && c.s > pull + 3) operate(c, 'winch');
    if (slow > 400 || uses.length > 25) break;
    step(c, { drive: 1, axis, winchIn: c.winch.attached });
  }
  console.log(
    rig,
    i,
    c.s >= target ? 'OK' : 'STOP',
    c.s.toFixed(1),
    (c.x - line(c.s)).toFixed(1),
    c.vehicle.up().y.toFixed(2),
    c.reason,
    'pulls',
    uses,
    'cleared',
    ...c.cleared,
  );
  if (!bare && (c.s < target || (i > 0 && !c.cleared.has(i)))) process.exitCode = 1;
  c.physics.free();
}
for (const i of (process.env.TEST || '0,1,2,3,4,5,6,7').split(',')) drive(+i);
