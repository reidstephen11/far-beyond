// Hook the winch rope to every anchor in reach along a track, then carry the fairlead up the track
// and check that the rope never runs through the ground, a rock, a trunk or timber. TRACK picks
// the track and OBSTACLE the Moab climb. Nothing is driven.
import assert from 'node:assert/strict';
import * as T from 'three';
const { TRACK = 'wire', OBSTACLE, EVERY = 12 } = process.env;
const query = new URLSearchParams({ track: TRACK });
if (OBSTACLE) query.set('obstacle', OBSTACLE);
globalThis.location = { pathname: '/', search: '?' + query };
// Enough of a page for the scenery to build without pictures.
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
const { road, ground, finish } = await import('../crossing/drive.js');
const { RopeRoute } = await import('../src/sim/tools/ropeRoute.ts');
const { Groups, groups } = await import('../src/sim/physics.ts');
const R = await init();
const built = world(new T.Scene());
await built.ready;
const c = create(R, built.obstacles, process.env.RIG || 'jeep', 10);
step(c, { drive: 0, axis: 0 });
const solid = groups(Groups.DYNAMIC, Groups.TERRAIN | Groups.STATIC);
const groundOnly = groups(Groups.DYNAMIC, Groups.TERRAIN);
const down = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** How much of a rope is inside something (m), leaving out the first and last 30 cm. */
function buried(route, a, b) {
  const nodes = [a, ...route.bends, b];
  const total = nodes.slice(1).reduce((l, p, i) => l + gap(nodes[i], p), 0);
  let inside = 0,
    run = 0;
  for (let i = 1; i < nodes.length; i++) {
    const p = nodes[i - 1],
      q = nodes[i],
      l = gap(p, q),
      n = Math.ceil(l / 0.05);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n,
        s = run + l * u;
      if (s < 0.3 || s > total - 0.3) continue;
      const at = { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, z: p.z + (q.z - p.z) * u };
      // Under the drawn ground, or inside a hull or trunk (the ground's mesh has no inside).
      down.origin = { ...at, y: at.y + 30 };
      const land = c.physics.world.castRay(down, 30 - 0.02, true, undefined, groundOnly);
      let hit = !!land;
      if (!hit)
        c.physics.world.intersectionsWithPoint(
          at,
          (col) => ((hit = col.shapeType() !== R.ShapeType.TriMesh), !hit),
          undefined,
          solid,
        );
      if (hit) inside += l / n;
    }
    run += l;
  }
  return inside;
}

const tally = { ropes: 0, straightThrough: 0, bent: 0, blocked: 0, reach: 0, steps: 0 };
let worst = 0,
  worstAt = '',
  dirty = 0,
  jump = 0,
  most = 0,
  slowest = 0,
  spent = 0,
  laying = 0,
  longest = 0;
const mount = (s, side) => {
  const x = road(s) + side;
  return { x, y: ground(x, s) + 0.75, z: -s };
};
for (let s = 10; s < finish - 5; s += Number(EVERY)) {
  for (const side of [-1.5, 1.5]) {
    const a = mount(s, side);
    const near = c.anchors
      .map((o) => ({ o, d: gap(o.point, a) }))
      .filter(({ o, d }) => d < 29 && d > 3 && -o.point.z > s)
      .sort((p, q) => p.d - q.d);
    // The nearest, the furthest and some between.
    for (const { o } of near.filter((_, i) => i % Math.ceil(near.length / 5) === 0)) {
      const b = { ...o.point };
      if (o.kind === 'tree') {
        const l = Math.hypot(a.x - b.x, a.z - b.z);
        b.x += ((a.x - b.x) / l) * (o.radius + 0.18);
        b.z += ((a.z - b.z) / l) * (o.radius + 0.18);
      }
      const route = new RopeRoute(c.physics);
      b.y += route.liftFor(b);
      tally.ropes++;
      if (buried(route, a, b) > 0.1) tally.straightThrough++;
      const t0 = performance.now();
      const laid = route.lay(a, b, 29.7);
      const t1 = performance.now() - t0;
      laying += t1;
      longest = Math.max(longest, t1);
      if (laid !== 'laid') {
        tally[laid]++;
        if (process.env.SHOW)
          console.log(laid, s, side, o.label, gap(a, b).toFixed(1), JSON.stringify([a, b]));
        continue;
      }
      if (route.bends.length) tally.bent++;
      let last = route.length;
      const pace = 1 / 60;
      for (let k = 0; k <= 240; k++) {
        const m = mount(s + k * pace, side);
        // A truck's bumper can't go inside a rock, so stop where this one would.
        if (gap(m, b) < 1.2 || !route.free(m)) break;
        const t = performance.now();
        const fresh = route.follow(m, b);
        const ms = performance.now() - t;
        spent += ms;
        slowest = Math.max(slowest, ms);
        tally.steps++;
        most = Math.max(most, route.bends.length);
        const grew = route.length - last - fresh;
        if (grew > jump) {
          jump = grew;
          if (process.env.SHOW) console.log('grew', grew.toFixed(3), s, side, o.id, k);
        }
        last = route.length;
        if (k % 6) continue;
        const bad = buried(route, m, b);
        if (bad > 0.1) dirty++;
        if (bad > worst) {
          worst = bad;
          worstAt = [s, side, o.id, k].join(' ');
        }
      }
    }
  }
}
console.log(TRACK, OBSTACLE || '', JSON.stringify(tally));
console.log(
  'inside things: worst',
  worst.toFixed(2),
  'm at',
  worstAt,
  '·',
  dirty,
  'of',
  Math.round(tally.steps / 6),
  'looks over 10 cm · most bends',
  most,
  '· biggest growth in a step',
  jump.toFixed(3),
  'm · ms a step',
  (spent / tally.steps).toFixed(3),
  'worst',
  slowest.toFixed(1),
  '· ms to lay',
  (laying / tally.ropes).toFixed(1),
  'worst',
  longest.toFixed(1),
);
assert.ok(tally.ropes > 0);
assert.ok(dirty === 0, 'The rope ran through something at ' + worstAt);
assert.ok(jump < 0.15, 'The rope grew suddenly');

// Now reel parked trucks in on bent ropes: the pull must stay within the winch's limit, and a bend
// must never tighten the rope with a jerk. A truck may still roll downhill on a slack rope.
let pulls = 0,
  stretch = 0,
  hardest = 0,
  moved = 0;
for (
  let s = 14;
  s < finish - 25 && pulls < (Number(process.env.PULLS) || 6);
  s += Math.max(9, (finish - 40) / 24)
) {
  const t = create(R, built.obstacles, process.env.RIG || 'jeep', s);
  t.phase = 'driving';
  for (let i = 0; i < 60; i++) step(t, { drive: 0, axis: 0, hold: true });
  const v = t.vehicle;
  const hooked = t.anchors.some(
    (o) =>
      gap(o.point, v.position) < 25 && -o.point.z > t.s + 6 && t.winch.attach(v, o) && t.winch.bends.length,
  );
  if (hooked && t.phase === 'driving') {
    pulls++;
    const from = { ...v.position },
      rope = t.winch.distance();
    for (let i = 0; i < 360 && t.winch.attached && t.phase === 'driving'; i++) {
      step(t, { drive: 0, axis: 0, winchIn: true });
      // A truck that rolls away and is brought up short stretches it fairly.
      if (Math.hypot(...Object.values(v.body.linvel())) < 2)
        stretch = Math.max(stretch, t.winch.distance() - t.winch.length);
      hardest = Math.max(hardest, t.winch.tension / (v.tuning.mass * 9.81));
      if (i % 6 === 0 && t.winch.attached)
        assert.ok(
          buried(t.winch, t.winch.mount, t.winch.anchorPos) <= 0.1,
          'A pulled rope ran through something',
        );
    }
    moved += gap(from, v.position);
    console.log(
      'pull at',
      s.toFixed(0),
      t.phase,
      'rope',
      rope.toFixed(1),
      'to',
      t.winch.distance().toFixed(1),
      'm',
    );
  }
  t.physics.free();
}
console.log(
  pulls,
  'pulls · most stretch',
  stretch.toFixed(2),
  'm · hardest',
  hardest.toFixed(2),
  'of its weight · moved',
  moved.toFixed(1),
  'm',
);
assert.ok(hardest <= 1.51, 'The winch pulled too hard');
assert.ok(stretch < 0.8, 'The rope tightened with a jerk');
