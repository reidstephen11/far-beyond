// Stationary checks against Vite or the published game (set URL).
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  p.setDefaultTimeout(60000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const beach = '?track=fraser&direction=reverse&challenge=fumes';
  await p.goto(url + beach);
  await p.waitForSelector('#game-version');
  console.log(await p.textContent('#game-version'), await p.getAttribute('#game-version', 'title'));
  assert.match(await p.innerText('#drive-mode'), /0\.65 L/);
  for (const [query, amount] of [
    [beach + '&vehicle=shortie', '0.65 L'],
    ['?track=moab&obstacle=escalator&direction=reverse&challenge=fumes&vehicle=rodeo', '16 mL'],
  ]) {
    await p.goto(url + query);
    await p.waitForSelector('.run-tip');
    await p.waitForSelector('#load', { state: 'hidden' });
    assert.ok((await p.textContent('.run-tip')).includes(amount));
    assert.equal(await p.textContent('.fuel-litres'), amount);
    // Near empty against the real tank, but no running-out warning until the allowance is nearly gone.
    assert.equal(await p.locator('.status-fuel.low').count(), 1);
    assert.equal(await p.locator('.strip-fuel.low').count(), 0);
    console.log(query, amount, 'shown at start');
    if (await p.evaluate(() => !!window.farBeyondRun)) {
      // Empty the stationary truck without touching the accelerator.
      await p.evaluate(() => {
        const c = window.farBeyondRun();
        c.vehicle.condition.fuel = 0;
        c.phase = 'driving';
      });
      await p.waitForSelector('#challenge-note');
      assert.match(await p.innerText('#challenge-note'), /ran out of fuel/);
      assert.equal(await p.textContent('#title'), 'Ran out of fuel');
      await p.tap('#again');
      await p.waitForSelector('.run-tip');
      assert.equal(await p.textContent('.fuel-litres'), amount);
      console.log('Empty tank and restart passed');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
