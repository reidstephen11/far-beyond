import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

// Check repeated controller selections while parked on the TV.
const url = process.env.URL || 'http://127.0.0.1:4173/far-beyond/?track=glasshouse';
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--enable-gpu',
    '--use-angle=metal',
    '--ignore-gpu-blocklist',
  ],
});
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 690 }, hasTouch: false });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    const pad = {
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      axes: [0, 0, 0, 0],
    };
    window.pad = pad;
    navigator.getGamepads = () => [pad];
    window.tvConvoy = { host: async () => '' };
  });
  await p.goto(url);
  await p.waitForSelector('#garage');
  console.log(await p.locator('#game-version').textContent());
  const tap = (index) =>
    p.evaluate(async (i) => {
      for (const pressed of [true, false]) {
        Object.assign(window.pad.buttons[i], { pressed, value: Number(pressed) });
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }, index);
  await p.waitForTimeout(1200);
  const focused = () => p.evaluate(() => document.activeElement.id);
  const truck = () => p.locator('#vehicle strong').innerText();
  const original = await truck();
  await tap(14);
  assert.equal(await focused(), 'quick-play');
  await tap(15);
  assert.equal(await focused(), 'start-drive');
  assert.equal(await truck(), original);
  await tap(13);
  assert.equal(await focused(), 'drive-mode');
  await tap(13);
  assert.equal(await focused(), 'vehicle');
  await tap(15);
  assert.notEqual(await truck(), original);
  await tap(14);
  assert.equal(await truck(), original);
  await tap(12);
  await tap(12);
  assert.equal(await focused(), 'start-drive');
  await tap(0);
  await p.waitForSelector('#garage', { state: 'detached' });
  await p.waitForSelector('#load', { state: 'hidden' });
  await p.waitForTimeout(500);
  await tap(4);
  await p.waitForSelector('#kit');
  for (const action of ['front', 'rear']) {
    await tap(action === 'front' ? 13 : 15);
    const tool = p.locator('#options .selected');
    assert.equal(await tool.getAttribute('data-action'), action);
    const before = await tool.getAttribute('aria-pressed');
    await tap(0);
    assert.ok(await p.isVisible('#kit-status'));
    assert.notEqual(await tool.getAttribute('aria-pressed'), before);
  }
  await tap(1);
  assert.ok(await p.isHidden('#kit'));
  await tap(4);
  for (let i = 0; i < 8 && (await focused()) !== 'close'; i++) await tap(13);
  assert.equal(await focused(), 'close');
  assert.ok(await p.isVisible('#close.selected'));
  await tap(0);
  assert.ok(await p.isHidden('#kit'));
  console.log('Selected Back to driving with the D-pad and Cross');
  await p.goto(url);
  await p.waitForSelector('#garage');
  await p.waitForTimeout(400);
  await tap(14);
  assert.equal(await focused(), 'quick-play');
  await Promise.all([
    p.waitForURL((u) => u.searchParams.has('challenge') && u.searchParams.has('vehicle')),
    p.evaluate(() => Object.assign(window.pad.buttons[0], { pressed: true, value: 1 })),
  ]);
  await p.waitForSelector('.crawl-run strong');
  console.log('Controller started Quick Play');
  assert.deepEqual(errors, []);
  console.log('Both diff locks changed without closing Tools. Circle closed it.');
} finally {
  await browser.close();
}
