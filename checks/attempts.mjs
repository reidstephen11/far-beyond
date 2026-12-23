// Run against the development game. Place a checkpoint or tip the truck only for the two
// situations which would otherwise require driving the full course to reproduce.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
const open = async (query, touch = false) => {
  const p = await browser.newPage({
    viewport: touch ? { width: 320, height: 568 } : { width: 940, height: 560 },
    hasTouch: touch,
    isMobile: touch,
  });
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url + '?vehicle=shortie&challenge=hutrun' + query, { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden);
  return p;
};
try {
  const p = await open('');
  for (const key of ['h', 'r']) {
    await p.keyboard.down(key);
    await p.waitForTimeout(750);
    if (key === 'h') await p.waitForFunction(() => window.farBeyondRun().vehicle.horn);
    await p.keyboard.up(key);
    assert.equal(await p.innerText('.crawl-run-time'), '0:00.0');
  }
  await p.keyboard.press('Escape');
  assert.match(await p.innerText('#challenge-note'), /pale gravel/i);
  await p.click('#resume');
  await p.keyboard.down('w');
  await p.waitForFunction(() => window.farBeyondRun().time > 0.3);
  await p.keyboard.up('w');
  await p.evaluate(() => (window.farBeyondRun().retryAt = 76));
  await p.keyboard.press('Backspace');
  await p.waitForSelector('#dialog');
  assert.equal(await p.innerText('#again'), 'Retry for practice');
  assert.ok(await p.evaluate(() => window.farBeyondRun().time > 0));
  await p.click('#resume');
  await p.click('#retry');
  await p.click('#again');
  await p.waitForFunction(() => document.querySelector('.crawl-run-points').textContent === 'not counted');
  await p.keyboard.press('Escape');
  await p.getByText('Back to the river', { exact: true }).click();
  await p.waitForFunction(() => document.querySelector('.crawl-run-points').textContent !== 'not counted');
  await p.keyboard.down('w');
  await p.waitForFunction(() => window.farBeyondRun().time > 0.2);
  await p.keyboard.up('w');
  await p.evaluate(() => {
    const body = window.farBeyondRun().vehicle.body;
    const pos = body.translation();
    body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    body.setTranslation({ ...pos, y: pos.y + 1.1 }, true);
    body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true);
  });
  await p.waitForFunction(
    // The warning sits beside the Upright button when there is one, otherwise under the clock.
    () =>
      /ends this attempt/.test(document.querySelector('#ui').textContent) &&
      window.farBeyondRun().jack.state === 'available',
    null,
    { timeout: 30000 },
  );
  await p.keyboard.down('j');
  await p.waitForFunction(
    () => document.querySelector('.crawl-run-points').textContent === 'not counted',
    null,
    { timeout: 30000 },
  );
  await p.keyboard.up('j');
  console.log('Horn, empty winch, creek advice, score warning, practice, restart and rollover passed.');
  await p.close();
  const t = await open('&track=fraser', true);
  for (const [width, height] of [
    [320, 568],
    [360, 640],
  ]) {
    await t.setViewportSize({ width, height });
    await t.waitForSelector('.run-tip');
    await t.waitForTimeout(500);
    const b = await t.locator('.crawl-run').boundingBox();
    assert.ok(b.y + b.height < height * 0.44, JSON.stringify(b));
    if (process.env.CAPTURE) await t.screenshot({ path: process.env.CAPTURE + width + '.jpg' });
  }
  await t.keyboard.press('b');
  await t.waitForFunction(() => window.farBeyondRun().time > 0);
  console.log('Portrait instructions and timed board use passed.');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
