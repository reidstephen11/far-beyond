// Vite exposes the current drive only in development.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => errors.push(e.message));
const param = (name) => new URL(page.url()).searchParams.get(name);
const ready = () => page.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden);
const info = () =>
  page.evaluate(() => {
    const c = window.farBeyondRun();
    return [c.retryAt, c.trailer?.hitchedTo === c.vehicle, c.trailer?.mass, c.trailer?.drums, c.phase];
  });
try {
  await page.goto(base + '?start=climb&rig=shortie');
  await page.click('#drive-mode');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(param('trailer'), 'boat');
  assert.equal(param('start'), 'climb');
  assert.equal(param('challenge'), null);
  await page.click('#start-drive');
  await ready();
  const expected = [209, true, 1150, 0, 'ready'];
  assert.deepEqual(await info(), expected);
  assert.ok(!(await page.isVisible('.crawl-run')));
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.farBeyondRun().time > 0.7);
  await page.keyboard.up('w');
  await page.evaluate(() =>
    window.farBeyondRun().trailer.body.setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }, true),
  );
  await page.waitForSelector('#dialog');
  assert.match(await page.innerText('#title'), /trailer rolled/i);
  assert.ok(!(await page.isVisible('#challenge-note')));
  await page.click('#again');
  await ready();
  assert.deepEqual(await info(), expected);
  await page.keyboard.press('Escape');
  await page.click('#change-vehicle');
  await page.waitForSelector('#setup');
  assert.match(await page.textContent('#drive-mode'), /Free play \+ trailer/);
  await page.click('#drive-mode');
  await page.click('#challenge');
  await page.click('[data-run=boat]');
  assert.equal(param('trailer'), null);
  assert.equal(param('challenge'), 'boat');
  await page.click('#drive-mode');
  await page.click('#free-tow');
  assert.equal(param('challenge'), null);
  await page.click('#drive-mode');
  await page.click('#multiplayer');
  await page.click('#use-room');
  assert.equal(param('trailer'), null);
  await page.click('#drive-mode');
  await page.click('#free-tow');
  assert.equal(param('room'), null);
  await page.click('#drive-mode');
  await page.click('#free-play');
  assert.equal(param('trailer'), null);
  await page.click('#start-drive');
  await ready();
  assert.equal((await info())[1], false);
  assert.deepEqual(errors, []);
  console.log(
    'Free towing, section start, rollover, retry, return, mode changes and normal free play passed.',
  );
} finally {
  await browser.close();
}
