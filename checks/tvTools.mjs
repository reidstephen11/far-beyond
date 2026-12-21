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
  assert.deepEqual(errors, []);
  console.log('Both diff locks changed without closing Tools. Circle closed it.');
} finally {
  await browser.close();
}
