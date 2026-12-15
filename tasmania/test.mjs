import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/', search: '?track=tasmania' };
const { testDrive } = await import('../challenges/testDrive.mjs');
const { init, create, step, operate } = await import('../crossing/simulation.js');
const { world } = await import('../crossing/world.js');
const {
  holes,
  metres,
  end,
  line,
  waterAt,
  height,
  holeAt,
  at,
  station,
  offset,
  scale,
  splitX,
  shelf,
  stageAt,
  stages,
  level,
  rocks,
  drains,
} = await import('./route.js');
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const R = await init();
const { ramp } = await import('../playground/course.js');
const { obstacles } = world(new T.Scene());
// The collision mesh must stay ordered even where the two tracks diverge.
const { points } = obstacles.find((o) => o.terrain);
for (let i = 3; i < points.length; i += 3) if (i % (97 * 3) !== 0) assert.ok(points[i] > points[i - 3]);
assert.equal(metres(end), 1200);
assert.ok(Math.abs(at(830) - at(704) - 96) < 0.01);
for (const { name, stop } of stages) {
  assert.equal(waterAt(line(stop), stop), null, name + ' should have a dry retry point');
}
for (const h of holes) {
  let distance = 0,
    rut = 0;
  for (let m = h.start - 2; m <= h.finish + 2; m += 0.1) {
    const s = at(m);
    if (waterAt(line(s), s) !== null) distance += 0.1;
    for (let a = -2; a < 2; a += 0.1) rut = Math.max(rut, Math.abs(drains(m, a)));
  }
  assert.ok(distance > h.finish - h.start - 2, h.name + ' pool is too short');
  assert.ok(rut > 0.07, h.name + ' needs an underwater obstacle');
}
for (const [x, m] of rocks) {
  const s = at(m),
    pos = line(s) + x;
  assert.equal(waterAt(pos, s), level(m));
  const cover = level(m) - height(pos, s);
  assert.ok(cover > 0.18 && cover < 0.58, 'rock must be underwater and raised above the bed');
}
const from = +process.env.FROM || 0,
  until = +process.env.UNTIL || 1200,
  shortcut = !!process.env.SHORT;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// BRAKES=1 compares identical approaches with and without the downhill clay's extra loss of grip.
function brakeRun(mark, pedal, stock) {
  const c = create(R, obstacles, 'shortie', at(mark - 12));
  const v = c.vehicle;
  if (stock) v.env.skidGrip = undefined;
  const drive = (power) => {
    const ahead = at(station(c.s) + 3.45);
    const angle = Math.atan2(line(ahead) - c.x, ahead - c.s) - c.yaw;
    step(c, { axis: clamp(2.9 * angle, -1, 1), drive: power });
  };
  while (station(c.s) < mark && c.time < 10 && !c.reason) drive(clamp((5.56 - c.v) * 1.55, -0.4, 1));
  assert.ok(station(c.s) >= mark && c.v > 5, 'must reach the braking point at speed');
  const entry = c.v;
  let locked = 0;
  for (let frame = 0; frame < 90; frame++) {
    const angle = v.wheels[0].rotation;
    drive(-pedal);
    if (v.wheels.every((w) => w.skid > 0)) {
      locked++;
      if (!stock) assert.equal(v.wheels[0].rotation, angle, 'a locked tyre must slide without rolling');
    }
  }
  const speed = c.v;
  for (let frame = 0; frame < 6; frame++) drive(0);
  assert.ok(
    v.wheels.every((w) => !w.skid),
    'lifting the brake should release the wheels',
  );
  assert.ok(v.up().y > 0.85 && !c.reason);
  c.physics.free();
  return { entry, speed, locked };
}
if (process.env.BRAKES) {
  for (const mark of [182, 848]) {
    for (const pedal of [0.4, 1]) {
      const before = brakeRun(mark, pedal, true);
      const now = brakeRun(mark, pedal, false);
      console.log({ mark, pedal, before, now });
      assert.equal(now.entry, before.entry);
      if (pedal === 1) {
        assert.ok(now.locked > 30, 'hard braking must lock all four tyres on the clay');
        assert.ok(now.speed > before.speed + 0.25, 'the truck should carry more speed in a skid');
      } else assert.equal(now.speed, before.speed, 'gentle braking should keep its grip');
    }
  }
  process.exit(0);
}
const aim = (m) => {
  const s = at(m),
    h = holeAt(s);
  if (shortcut && m > 704 && m < 830) return splitX;
  if (m > 292 && m < 346) return line(s) + shelf(m) - 0.08;
  let side = h.side;
  if (h === holes[4]) side = -1 + 2 * ramp(631, 646, m);
  if (h === holes[7]) side = 1 - 2 * ramp(1100, 1119, m);
  const edge =
    side *
    (m < 158 ? 1.36 : 1.76) *
    ramp(h.start - 8, h.start + 4, m) *
    (1 - ramp(h.finish - 3, h.finish + 6, m));
  return line(s) + edge * scale(s);
};
for (const id of (process.env.RIG || 'shortie').split(',')) {
  const c = create(R, obstacles, id, process.env.CHALLENGE ? 10 : at(from));
  const scored = testDrive(c, id);
  if (process.env.CHALLENGE === 'cv') operate(c, 'front');
  for (const k of ['range', 'rear', 'tyres', 'tyres']) operate(c, k);
  let pull = null,
    winches = 0,
    peak = 0,
    high = -1,
    prev = -100,
    idle = 0,
    stage,
    max = 0;
  for (let i = 0; i < 42000 && c.phase !== 'finished' && !c.reason; i++) {
    const m = station(c.s);
    if (m > until && until < 1200) break;
    const turn = (m > 830 && m < 966) || (m > 708 && m < 827 && !shortcut);
    const creek = m > 299 && m < 345;
    const t = m + (turn ? 3.2 : creek ? 3 : 3.8),
      angle = Math.atan2(aim(t) - c.x, at(t) - c.s) - c.yaw;
    const axis = clamp(2.9 * Math.atan2(Math.sin(angle), Math.cos(angle)), -1, 1);
    const speed =
      m > 1194 ? Math.max(0, (1200 - m) * 0.8) : turn ? 2.85 : creek ? 2.45 : m > 160 && m < 280 ? 3.9 : 5.5;
    const drive = clamp((speed - c.v) * 1.5, -0.8, 1);
    if (c.time > 3 && idle > 115 && !c.winch.attached && winches < 5) {
      console.log(m.toFixed(2), operate(c, 'winch'));
      winches++;
      pull = m;
    }
    if (c.winch.attached && m > pull + 4.6) operate(c, 'winch');
    step(c, { axis, drive, hold: m > 1199.1, winchIn: c.winch.attached });
    scored?.step();
    peak = Math.max(c.depth, peak);
    max = Math.max(max, Math.abs(offset(c.x, c.s) / scale(c.s)));
    if (c.s > high + 0.12) {
      idle = 0;
      high = c.s;
    } else idle++;
    if (stage !== stageAt(c.s) || (process.env.VERBOSE && m > prev + 1.2)) {
      stage = stageAt(c.s);
      prev = m;
      console.log(
        id,
        stage.name,
        ...[m, offset(c.x, c.s), c.v, c.depth, c.spin, c.vehicle.up().y, c.time].map((q) => q.toFixed(2)),
        c.vehicle.condition.flood.stalled ? 'flooded' : '',
      );
    }
    if (idle > 245) break;
  }
  console.log(
    id,
    c.phase,
    c.reason,
    'at',
    station(c.s).toFixed(2),
    'peak',
    peak.toFixed(2),
    'side',
    max.toFixed(2),
    'time',
    Math.round(c.time),
    'winches',
    winches,
    'retry',
    stageAt(c.retryAt).name,
  );
  scored?.check();
  if (until === 1200 ? c.phase !== 'finished' : station(c.s) < until) process.exitCode = 1;
  c.physics.free();
}
