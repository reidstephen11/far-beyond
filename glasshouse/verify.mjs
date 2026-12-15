import * as T from 'three';
import assert from 'node:assert/strict';
globalThis.location = { pathname: '/', search: '?track=glasshouse' };
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const { line, stages, grid, band, summit, metres, ends, branch } = await import('./route.js');

globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init(),
  { obstacles } = world(new T.Scene());
const { testDrive } = await import('../challenges/testDrive.mjs');
const { targets } = await import('./recovery.js');
const { ledges, names } = await import('./forks.js');
const routes = (process.env.BRANCH || '0,1,2').split(',').map(Number);
const rig = process.env.RIG || 'shortie';
const bare = !!process.env.BARE || process.env.CHALLENGE === 'barehands';
assert.equal(metres(summit), 150);
assert.ok(metres(summit - 0.1) < 150);
if (process.env.GRID) {
  for (const [s] of stages)
    for (const b of s <= 150 ? [0] : s <= 292 ? [0, 1] : routes) {
      const positions = [];
      for (let i = 0; i < 6; i++) {
        const c = create(R, obstacles, rig, ...grid(s, i, b));
        assert.ok(c.vehicle.up().y > 0.94, 'Grid slope ' + s + ' seat ' + i);
        for (const p of positions) assert.ok(Math.hypot(c.x - p.x, c.s - p.s) > 4);
        positions.push({ x: c.x, s: c.s });
        c.physics.free();
      }
      console.log('Checked six places at', s, b);
    }
}
const notes = [
  [
    [178, 1],
    [185, -0.68],
    [193, 0.87],
    [201, -0.82],
    [208, 0.82],
    [234, -0.82],
    [247, 0.65],
    [255, -0.87],
    [262, 0.82],
    [271, -0.92],
    [307, 0.89],
    [313, -0.86],
    [322, 0.81],
    [334, -0.75],
    [344, 0.88],
    [372, 0.85],
    [379, -0.72],
    [388, 0.85],
  ],
  [
    [177, -0.86],
    [186, 0.88],
    [193, -0.84],
    [200, -0.5],
    [207, 0.82],
    [234, 0.81],
    [242, -0.76],
    [248, -0.88],
    [255, 0.82],
    [262, -0.79],
    [274, 0.88],
    [320, 0.8],
    [325, -0.78],
    [335, 0.82],
    [345, -0.81],
    [374, 0.86],
    [382, -0.83],
    [395, 0.87],
    [407, -0.82],
    [417, 1],
  ],
  [
    [317, -0.85],
    [325, 0.95],
    [331, -0.7],
    [338, 0.9],
    [345, -0.84],
    [371, 0.94],
    [378, -0.86],
    [391, 0.7],
    [397, -0.9],
    [403, 0.88],
    [410, -0.83],
    [416, 0.75],
    [424, -0.75],
    [432, 0.89],
    [441, -0.84],
    [449, 0.73],
  ],
];
function drive(mode, route, from) {
  const stop = ends[route] + 1;
  const c = create(R, obstacles, rig, from, line(from, route) - line(from));
  const scored = testDrive(c, rig);
  console.log('Testing', names[route], metres(ends[route], route));

  for (const k of ['range', 'front', 'rear', 'crawl', 'tyres', 'tyres']) operate(c, k);
  let high = c.s,
    slow = 0,
    pull = 0,
    uses = [],
    retried = 0;
  for (let frame = 0; frame < 28000 && c.s < stop && !c.lookout && !c.reason; frame++) {
    const ahead = 3.12,
      t = c.s + ahead;
    let x = line(t, route);
    if (mode === 'line')
      x +=
        Number(process.env.LEFT ?? 1) * band(t, 39, 43, 4) -
        Number(process.env.RIGHT ?? 0.3) * band(t, 47, 51, 4) -
        Number(process.env.ROCK ?? 0.94) * band(t, 73, 81, 5) +
        0.87 * band(t, 85, 92, 3) +
        0.85 * band(t, 114, 121, 4) -
        0.83 * band(t, 127, 132, 4) +
        0.81 * band(t, 136, 138, 3);
    if (t > 151 && mode === 'line') {
      const b = route === 2 && t <= 293 ? 1 : route;
      let target = 0;
      for (const [j, dx] of notes[b]) target += dx * band(t, j - 1.6, j + 1.7, 4);
      for (const [j, , dir, h, len] of ledges[b]) {
        const k = band(t, j - 1.2, j + len * 0.63, 3.8);
        target += (-dir * (h > 0.5 ? 0.91 : 0.63) - target) * k;
      }
      // Take the left shoulder of the 418 m ledge on Red Gully with the GQ and TJ.
      if ((rig === 'gq' || rig === 'jeep') && b === 2) target -= 0.4 * band(t, 416, 422, 3);
      x += target;
    }
    const a = Math.atan2(x - c.x, ahead) - c.yaw;
    const axis = Math.max(-1, Math.min(1, 2.43 * Math.atan2(Math.sin(a), Math.cos(a))));
    if (c.s > high + 0.19) {
      high = c.s;
      slow = 0;
    } else slow++;
    if (c.winch.attached && c.s > pull + 2.75) {
      operate(c, 'winch');
      retried = 0;
    }
    if (c.banned?.winch && slow > 80 && slow % 90 === 0 && c.tools.planks.carried)
      console.log('Recovery at', c.s.toFixed(1), operate(c, 'boards'));
    if (slow > 205 && c.winch.attached && retried < 3) {
      c.winch.detach();
      const next = targets(c).filter(({ anchor, d }) => d > 4 && anchor.point.y > c.y + 0.35);
      const steer = (a) => Math.abs((a.point.x - c.x) / Math.max(1, -a.point.z - c.s) - (x - c.x) / ahead);
      next.sort(({ anchor: a }, { anchor: b }) => steer(a) - steer(b));
      if (retried === 1 && !c.tools.planks.placed.length) operate(c, 'boards');
      const alt = next[retried++];
      if (alt && c.winch.attach(c.vehicle, alt.anchor)) {
        slow = 0;
        uses.push([c.s.toFixed(1), alt.label]);
      }
    }
    if (frame > 160 && slow > 100 && mode === 'line' && !c.winch.attached && !bare) {
      const result = operate(c, 'winch');
      if (!c.winch.attached) break;
      uses.push([c.s.toFixed(1), result]);
      slow = 0;
      pull = c.s;
    }
    if (uses.length > 45 || slow > 340 || c.vehicle.up().y < 0.3) break;
    step(c, { drive: 1, axis, winchIn: c.winch.attached });
    scored?.step();
  }
  console.log(
    rig,
    mode,
    's',
    c.s.toFixed(2),
    'side',
    (c.x - line(c.s, route)).toFixed(2),
    c.lookout ? 'DONE' : 'STOP',
    c.reason,
    'winch',
    uses,
  );
  scored?.check();
  if (c.lookout) assert.equal(branch(c.x, c.s), route);
  if (mode === 'line' && !bare && !c.lookout) process.exitCode = 1;
  c.physics.free();
}
for (const mode of (process.env.TEST || (process.env.CHALLENGE ? 'line' : 'line,centre')).split(','))
  for (const b of mode === 'centre' && !process.env.START ? [0] : routes)
    for (const from of (process.env.START || '10').split(',').map(Number)) drive(mode, b, from);
