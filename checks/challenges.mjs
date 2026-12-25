// Runs against Vite. The dev game exposes the run so these checks can compare the
// explanation with what actually happens to the truck, before and after setting off.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
const visit = async (p, query = '') => {
  await p.goto(url + query);
  await p.waitForSelector('#garage');
};
const challenge = (p) => new URL(p.url()).searchParams.get('challenge');
const active = (p) => p.evaluate(() => document.activeElement.dataset.run);
const options = [
  'hutrun',
  'clean',
  'fumes',
  'boat',
  'opendiffs',
  'barehands',
  'highrange',
  'cv',
  'leak',
  'fan',
  'alternator',
  'free',
];
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => errors.push(e.message));
  await visit(p, '?start=climb&rig=shortie');
  await p.keyboard.press('c');
  assert.equal(await active(p), 'free');
  await p.keyboard.press('ArrowRight');
  assert.equal(await active(p), 'hutrun');
  await p.keyboard.press('ArrowDown');
  assert.equal(await active(p), 'opendiffs');
  await p.keyboard.press('Escape');
  assert.equal(challenge(p), null);
  assert.match(p.url(), /start=climb/);
  await p.keyboard.press('c');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('Enter');
  assert.equal(challenge(p), 'hutrun');
  assert.ok(!p.url().includes('start='));
  assert.ok(await p.locator('#garage').isVisible());
  await p.keyboard.press('c');
  await p.click('[data-run=highrange]');
  await p.keyboard.press('ArrowRight');
  assert.match(await p.textContent('#drive-mode'), /Unavailable/);
  await p.click('#start-drive');
  for (const key of ['highrange', 'opendiffs']) assert.ok(await p.isDisabled('[data-run=' + key + ']'));
  await p.click('[data-run=cv]');
  await p.keyboard.press('ArrowLeft');
  await p.keyboard.press('Enter');
  await p.waitForSelector('.run-tip', { timeout: 60000 });
  const tip = await p.textContent('.run-tip');
  assert.match(tip, /front left.*from the start/i);
  assert.match(tip, /Lock the front diff/i);
  const fault = () =>
    p.evaluate(() => {
      const run = window.farBeyondRun();
      return [run.time, run.vehicle.brokenDrive[0]];
    });
  assert.deepEqual(await fault(), [0, true]);
  await p.keyboard.press('z');
  await p.getByText('3WD', { exact: true }).waitFor();
  await p.keyboard.down('w');
  await p.waitForFunction(() => window.farBeyondRun().time > 0.1);
  await p.keyboard.up('w');
  assert.ok(await p.isHidden('.run-tip'));
  await p.keyboard.press('Escape');
  assert.equal(await p.textContent('#summary'), tip);
  await p.click('#again');
  await p.waitForSelector('.run-tip');
  assert.deepEqual(await fault(), [0, true]);
  console.log(
    'Keyboard selection, cancel, vehicle restrictions, start, front lock, drive, pause and restart passed.',
  );
  await p.close();

  const touch = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  touch.on('pageerror', (e) => errors.push(e.message));
  await visit(touch);
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [667, 375],
  ]) {
    await touch.setViewportSize({ width, height });
    for (const key of options) {
      await touch.tap('#drive-mode');
      await touch.tap('#challenge');
      assert.equal(await touch.locator('#challenges [data-run]').count(), options.length);
      assert.equal(
        await touch.locator('#challenges [aria-pressed=true]').getAttribute('data-run'),
        challenge(touch) ?? 'free',
      );
      assert.match(await touch.textContent('#challenges'), /fault.*from the start/i);
      assert.ok(
        await touch
          .locator('#challenges')
          .evaluate((d) => d.scrollWidth <= d.clientWidth && d.scrollHeight <= d.clientHeight),
      );
      await touch.tap('[data-run=' + key + ']');
      assert.equal(challenge(touch), key === 'free' ? null : key);
    }
    console.log('All choices in view, selectable and reversible at', width, height);
  }
  await touch.close();

  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  tv.on('pageerror', (e) => errors.push(e.message));
  await tv.addInitScript(() => {
    const pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    navigator.getGamepads = () => [pad];
    window.press = (n, down) => Object.assign(pad.buttons[n], { pressed: down, value: Number(down) });
    window.tvConvoy = { crew: 'test-room', host: async () => '' };
  });
  const press = async (n) => {
    for (const down of [true, false]) {
      await tv.evaluate(([n, down]) => window.press(n, down), [n, down]);
      await tv.waitForTimeout(160);
    }
  };
  await visit(tv);
  await tv.waitForTimeout(160);
  await press(5);
  await press(14);
  assert.equal(await active(tv), 'alternator');
  await press(1);
  assert.equal(challenge(tv), null);
  await press(5);
  await press(14);
  await press(0);
  assert.equal(challenge(tv), 'alternator');
  assert.ok(await tv.isVisible('#garage'));
  await press(2);
  assert.equal(challenge(tv), null);
  assert.match(await tv.textContent('#drive-mode'), /Multiplayer/);
  await press(2);
  assert.match(await tv.textContent('#drive-mode'), /Free play/);
  console.log('Controller select, cancel, return and solo/room switching passed.');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
