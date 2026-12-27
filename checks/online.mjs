// Two drivers in one room: each sees the other drive, and a winch line between the trucks
// pulls the other driver's truck in their own game.
//
//   node checks/online.mjs            starts its own Vite server (with the relay) for the check
//   SERVER=wss://relay.example node checks/online.mjs   uses that relay instead of the local one
//   BUILD=1 node checks/online.mjs   checks the finished build in dist/ (run npm run build first)
//   URL=http://127.0.0.1:5173/far-beyond/ node checks/online.mjs   uses one already running
import { chromium } from '@playwright/test';
import { createServer, preview } from 'vite';
import assert from 'node:assert/strict';

let server;
let base = process.env.URL;
if (!base && process.env.BUILD) {
  // The finished build in dist/, as `npm run online` serves it.
  server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  base = server.resolvedUrls.local[0];
} else if (!base) {
  server = await createServer({ server: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
  await server.listen();
  base = server.resolvedUrls.local[0];
}
const room = 'check-' + Date.now().toString(36);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

async function open(vehicle) {
  const p = await (await browser.newContext({ viewport: { width: 640, height: 360 } })).newPage();
  p.on('pageerror', (e) => errors.push(vehicle + ': ' + e.message));
  const relay = process.env.SERVER ? `&server=${encodeURIComponent(process.env.SERVER)}` : '';
  await p.goto(`${base}?vehicle=${vehicle}&room=${room}${relay}`);
  await p.waitForSelector('#load', { state: 'hidden', timeout: 60000 });
  return p;
}
const run = (p) =>
  p.evaluate(() => {
    const c = window.farBeyondOnline.run();
    const v = c.vehicle.position;
    return {
      at: [v.x, v.y, v.z],
      s: c.s,
      phase: c.phase,
      seat: window.farBeyondOnline.net.seat,
      winch: c.winch.anchor?.label ?? null,
      tension: c.winch.tension,
      up: c.vehicle.up().y,
    };
  });
const seen = (p) => p.evaluate(() => window.farBeyondOnline.net.peers());
const chip = (p) => p.locator('#online').textContent();

try {
  const a = await open('ranger');
  const b = await open('triton');
  for (const p of [a, b])
    await p.waitForFunction(
      () => document.getElementById('online')?.textContent.includes('2 driving'),
      null,
      {
        timeout: 20000,
      },
    );
  console.log('A:', await chip(a));
  console.log('B:', await chip(b));
  let ra = await run(a),
    rb = await run(b);
  assert.equal(ra.seat, 0);
  assert.equal(rb.seat, 1);
  // In single file on the beach, clear of each other, level.
  const startB = rb.s;
  console.log(
    `Starts: A s=${ra.s.toFixed(1)} x=${ra.at[0].toFixed(1)}, B s=${rb.s.toFixed(1)} x=${rb.at[0].toFixed(1)}`,
  );
  assert.ok(near(ra.at, rb.at) > 4, 'the two trucks start apart');
  for (const r of [ra, rb]) assert.ok(r.up > 0.96, 'each starts level');

  // B drives up the track; A's game shows B's truck where B's game has it.
  // Stop on the flat stretch within winch range. On a busy machine,
  // wall time doesn't correspond to distance or even time spent braking.
  // Release the accelerator in the driving tab on the frame it reaches
  // the mark, even when the test runner takes seconds to get CPU time.
  await b.evaluate((target) => {
    const key = (type, code) => document.body.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
    key('keydown', 'KeyW');
    function drive() {
      if (window.farBeyondOnline.run().s < target) return requestAnimationFrame(drive);
      key('keyup', 'KeyW');
      key('keydown', 'Space');
      key('keyup', 'Space');
    }
    requestAnimationFrame(drive);
  }, startB + 6);
  await b.waitForFunction((target) => window.farBeyondOnline.run().s >= target, startB + 6);
  await b.waitForFunction(() => Math.abs(window.farBeyondOnline.run().vehicle.speed) < 0.1);
  await b.waitForTimeout(500);
  rb = await run(b);
  const view = (await seen(a))[0];
  console.log(
    `B drove to s=${rb.s.toFixed(1)}; A draws B ${near(view.at, rb.at).toFixed(2)} m from where B is`,
  );
  assert.equal(view.vehicle, 'triton');
  assert.ok(rb.s - startB > 1.5, 'B moved');
  assert.ok(near(view.at, rb.at) < 0.6, 'A sees B where B is');

  // B's line drops, as a phone's does in the background: B comes back by itself as the
  // same driver, and A keeps the same truck where it was.
  const chipHas = (p, text) =>
    p.waitForFunction((t) => document.getElementById('online')?.textContent.includes(t), text, {
      timeout: 15000,
    });
  await b.evaluate(() => window.farBeyondOnline.net.dropForTest());
  await chipHas(b, 'Reconnecting');
  await chipHas(b, 'Driver 2 · 2 driving');
  await chipHas(a, '2 driving');
  const again = (await seen(a))[0];
  console.log('B dropped and came back:', await chip(b));
  assert.equal(again.id, view.id, 'B is the same driver to A');
  assert.equal(again.away, false);
  assert.ok(near(again.at, rb.at) < 0.6, 'B is where it was');

  // B lets the handbrake off, as a driver waiting to be pulled out would.
  await b.keyboard.press('Space');
  // A hooks B's rear recovery point and pulls in with the handbrake on. B has a rock behind a
  // rear wheel here, so A may slide up to B instead: whichever holds less gives way.
  await a.keyboard.press('Space');
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(300);
  ra = await run(a);
  console.log('A winch:', ra.winch);
  assert.match(ra.winch ?? '', /Driver 2’s Triton/);
  const apart = async () => near((await run(a)).at, (await run(b)).at);
  const before = await apart();
  await a.keyboard.down('KeyR');
  let peak = 0;
  for (let i = 0; i < 16; i++) {
    await a.waitForTimeout(500);
    const pull = (await seen(b))[0].pull;
    peak = Math.max(peak, pull);
    // Stop once the pull is clear. A fixed eight seconds can tow B
    // all the way back past the spot the reload check needs.
    if (before - (await apart()) > 3) break;
  }
  await a.keyboard.up('KeyR');
  await a.waitForTimeout(500);
  const after = await apart();
  console.log(
    `B's game felt up to ${(peak / 1000).toFixed(1)} kN; the gap went from ${before.toFixed(1)} m` +
      ` to ${after.toFixed(1)} m`,
  );
  assert.ok(peak > 2000, 'B felt the winch');
  assert.ok(before - after > 1, 'the winch brought them together');

  // A lets go; B's game stops pulling.
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(800);
  assert.equal((await run(a)).winch, null);
  assert.equal((await seen(b))[0].pull, 0);

  // B reloads: the same driver comes back at the last safe spot it reached.
  await b.waitForTimeout(2300); // the spot is kept every 2 s
  const safe = await b.evaluate((r) => JSON.parse(sessionStorage.getItem('far-beyond-online:' + r)).at, room);
  assert.ok(safe > 20, 'the spot is up the track, not the start');
  await b.reload();
  await b.waitForSelector('#load', { state: 'hidden', timeout: 60000 });
  await chipHas(b, 'Driver 2 · 2 driving');
  const back = await run(b);
  console.log(`B reloaded: last safe spot s=${safe.toFixed(1)}, starts again at s=${back.s.toFixed(1)}`);
  assert.ok(Math.abs(back.s - safe) < 2.5, 'B starts from its safe spot');
  assert.equal((await seen(a))[0].id, view.id, 'still the same driver to A');

  // B's damaged body is drawn on A's screen and the retry clears it.
  await b.evaluate(() => {
    window.farBeyondOnline.run().vehicle.condition.dents.push({
      x: -0.76,
      y: 0.53,
      z: -2.31,
      nx: 0,
      ny: 0,
      nz: 1,
      depth: 0.18,
      radius: 0.89,
    });
  });
  await a.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.dents === 1);

  // B retries before the first stop: back to its own spot on the beach, level.
  await b.evaluate(() => window.farBeyondOnline.retry());
  await b.waitForTimeout(500);
  const again2 = await run(b);
  console.log(`B retried: s=${again2.s.toFixed(1)} x=${again2.at[0].toFixed(1)} up=${again2.up.toFixed(2)}`);
  assert.ok(Math.abs(again2.s - startB) < 1.5 && again2.up > 0.96, 'retry puts B back on its own spot');

  await a.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.dents === 0);

  // B closes the game: A keeps the truck, marked away, for a while.
  await b.close();
  await chipHas(a, '1 away');
  assert.equal((await seen(a))[0].away, true);
  console.log('A after B left:', await chip(a));
  assert.deepEqual(errors, []);
  console.log('Online check passed');
} finally {
  await browser.close();
  await server?.close();
}
