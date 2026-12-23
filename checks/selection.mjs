import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 630 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const press = (key) => p.keyboard.press(key);
  const focus = () => p.evaluate(() => document.activeElement.id);
  await p.goto(base + '?track=glasshouse');
  await p.waitForSelector('#setup');
  console.log(await p.textContent('#game-version'), await p.getAttribute('#game-version', 'title'));
  assert.equal(await focus(), 'start-drive');
  for (const id of ['drive-mode', 'vehicle', 'customise', 'track', 'weather', 'quick-play', 'start-drive']) {
    await press('ArrowDown');
    assert.equal(await focus(), id);
    assert.equal(
      await p.locator(':focus').evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(255, 118, 58)',
    );
  }
  await press('ArrowUp');
  assert.equal(await focus(), 'quick-play');
  if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE + 'focus.png' });
  await press('s');
  await p.waitForSelector('#preferences[open]');
  await press('Escape');
  await p.click('#drive-mode');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1120, 630],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(180);
    if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE + 'modes' + width + '.png' });
    assert.ok(
      await p
        .locator('#modes')
        .evaluate((el) => [...el.children].every((b) => b.scrollHeight <= b.clientHeight + 1)),
    );
  }
  await p.click('#direction');
  await p.click('#reverse');
  await press('Escape');
  assert.equal(await focus(), 'reverse');
  await press('Escape');
  assert.equal(await focus(), 'direction');
  await press('Enter');
  await p.click('#reverse');
  await p.click('#the-saddle');
  assert.match(await p.innerText('#track'), /Reverse.*Saddle/);
  assert.equal(await focus(), 'start-drive');
  // Check the loading message gets a paint before the game canvas even exists.
  const label = await p.evaluate(
    () =>
      new Promise((resolve) => {
        document.querySelector('#start-drive').click();
        requestAnimationFrame(() => {
          const loading = document.querySelector('#load');
          resolve(loading.offsetWidth && !document.querySelector('#game-canvas') && loading.textContent);
        });
      }),
  );
  assert.match(label, /Loading Glasshouse/);
  await p.waitForFunction(
    () => document.querySelector('#load').hidden && document.querySelector('#game-canvas'),
    null,
    { timeout: 90000 },
  );
  await p.waitForTimeout(1200);
  assert.deepEqual(errors, []);
  console.log('Menu, reverse lookout and loading passed');
} finally {
  await browser.close();
}
