import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

// R3 changes the view, R1 works the winch, Share centres the camera, Circle sets crawl or rights a rolled truck.
// Run against Vite so the test can reach the truck.
const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/?track=glasshouse';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 690 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.pad = {
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      axes: [0, 0, 0, 0],
    };
    navigator.getGamepads = () => [window.pad];
    window.tvConvoy = { host: async () => '' };
  });
  let jack;
  p.on('request', (req) => {
    if (new URL(req.url()).pathname.endsWith('/src/sim/tools/jack.ts')) jack = req.url();
  });
  await p.goto(url);
  await p.waitForSelector('#garage');
  await p.evaluate(async (jack) => {
    const { Jack } = await import(jack);
    const step = Jack.prototype.step;
    Jack.prototype.step = function (v, ...args) {
      window.jack = this;
      window.truck = v;
      return step.call(this, v, ...args);
    };
  }, jack);
  const set = (i, on) =>
    p.evaluate(
      ([i, on]) => Object.assign(window.pad.buttons[i], { value: Number(on), pressed: on }),
      [i, on],
    );
  const tap = async (i, ms = 200) => {
    await set(i, true);
    await p.waitForTimeout(ms);
    await set(i, false);
    await p.waitForTimeout(200);
  };
  await p.waitForTimeout(1200);
  await tap(0);
  await p.waitForFunction(() => document.querySelector('#load').hidden);
  await p.waitForTimeout(500);
  // The truck is first simulated when the accelerator is pressed.
  await tap(7);
  await p.waitForFunction(() => window.truck);
  await p.waitForTimeout(500);
  const view = () => p.textContent('.camera-preset-name span');
  const crawl = () => p.evaluate(() => window.truck.precisionCrawl);

  const views = [await view()];
  for (let i = 0; i < 5; i++) {
    await tap(11);
    views.push(await view());
  }
  assert.deepEqual(views, ['Follow', 'Rear close', 'Front left', 'Front right', 'Driver', 'Follow']);
  assert.equal(await p.textContent('.camera-preset kbd'), 'R3');
  const cable = async () => {
    await tap(4);
    const on = await p.getAttribute('[data-action=winch]', 'aria-pressed');
    await tap(4);
    return on;
  };
  await tap(5);
  assert.equal(await view(), 'Follow', 'R1 leaves the view alone');
  assert.equal(await cable(), 'true', 'R1 attaches the winch');
  await tap(5);
  assert.equal(await cable(), 'false', 'R1 releases the winch');
  await tap(11);
  await tap(8);
  assert.equal(await view(), 'Follow', 'Share centres the camera');

  assert.equal(await crawl(), false);
  await tap(1);
  assert.equal(await crawl(), true);
  await tap(1, 2500);
  assert.equal(await crawl(), false, 'Holding Circle counts once');
  await tap(4);
  await tap(1);
  assert.ok(await p.isHidden('#kit'));
  assert.equal(await crawl(), false, 'Closing Tools with Circle leaves crawl alone');

  await tap(1);
  assert.equal(await crawl(), true);
  await p.evaluate(() => {
    const b = window.truck.body,
      at = b.translation();
    b.setTranslation({ x: at.x, y: at.y + 1.2, z: at.z }, true);
    b.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true);
  });
  await tap(1);
  assert.equal(await crawl(), true, 'Circle leaves crawl alone while rolled and still moving');
  await p.waitForFunction(() => window.jack.state === 'available', null, { timeout: 15000 });
  await set(1, true);
  await p.waitForFunction(() => window.jack.state === 'righting');
  await p.waitForFunction(() => window.jack.state === 'idle');
  await p.waitForTimeout(700);
  await set(1, false);
  assert.ok((await p.evaluate(() => window.truck.tiltDeg())) < 45);
  assert.equal(await crawl(), true, 'Righting leaves crawl alone');
  assert.deepEqual(errors, []);
  console.log('R3 views, R1 winch, Share, Circle crawl and Circle righting passed');
} finally {
  await browser.close();
}
