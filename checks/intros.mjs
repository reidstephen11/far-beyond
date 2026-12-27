// The film when the game opens and the look around before a track: when they play, that every way of
// skipping them works without pressing anything underneath, and that Settings turns them off.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
async function fresh(options = {}) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, ...options });
  await context.addInitScript(() => {
    window.pad = null;
    navigator.getGamepads = () => [window.pad];
    // Hold the film still, so it can't end by itself or need a codec this browser lacks.
    HTMLMediaElement.prototype.play = async function () {
      if (window.silent && !this.muted) throw new DOMException('Touch the page first', 'NotAllowedError');
      this.dataset.playing = 'true';
      clearInterval(this.fake);
      let at = 0;
      this.fake = setInterval(() => (at += 0.05), 50);
      Object.defineProperty(this, 'currentTime', { configurable: true, get: () => at });
      this.onerror = null;
    };
  });
  const p = await context.newPage();
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
}
const film = (p) => p.locator('#opening').count();
const menu = (p) => p.waitForSelector('#garage:not([hidden])');
const gone = (p) => p.waitForSelector('#opening', { state: 'detached' });
const button = (p, i, pressed) =>
  p.evaluate(
    ([i, pressed]) => {
      window.pad ??= {
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      };
      Object.assign(window.pad.buttons[i], { pressed, value: Number(pressed) });
    },
    [i, pressed],
  );
/** Still in the menu, with Drive ready and nothing opened by the press that skipped the film. */
const untouched = async (p) => {
  await p.waitForTimeout(400);
  assert.equal(await p.locator('#start-drive').isVisible(), true);
  assert.equal(await p.locator('#garage').evaluate((g) => g.inert), false);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'start-drive');
};
try {
  let p = await fresh();
  // Keys.
  await p.goto(base + '?intro');
  await menu(p);
  assert.equal(await film(p), 1, 'plays when the game opens');
  await p.keyboard.press('Enter');
  await gone(p);
  await untouched(p);
  // A reload with the menu open, and coming back from a drive.
  await p.reload();
  await menu(p);
  assert.equal(await film(p), 0, 'not on a reload');
  await p.goto(base + '?intro&rig=jeep');
  await menu(p);
  assert.equal(await film(p), 0, 'not on the way back to the menu');
  for (const link of ['?intro&room=intro-check', '?intro&challenge=hutrun', '']) {
    p = await fresh();
    await p.goto(base + link);
    await menu(p);
    assert.equal(await film(p), 0, 'not for ' + link);
  }
  // Controller: held through the end of the fade, it still doesn't press Drive.
  p = await fresh();
  await p.goto(base + '?intro');
  await menu(p);
  await button(p, 0, false);
  await p.waitForTimeout(200);
  await button(p, 0, true);
  await gone(p);
  await p.waitForTimeout(300);
  await button(p, 0, false);
  await untouched(p);
  // A browser that starts silent: the first tap brings the sound, the next one skips.
  p = await fresh({ hasTouch: true, isMobile: true });
  await p.addInitScript(() => (window.silent = true));
  await p.goto(base + '?intro');
  await menu(p);
  await p.waitForSelector('.intro-sound:not([hidden])');
  assert.equal(await p.locator('#opening video').evaluate((v) => v.muted), true);
  await p.touchscreen.tap(300, 150);
  assert.equal(await p.locator('#opening video').evaluate((v) => v.muted), false);
  assert.equal(await film(p), 1);
  await p.touchscreen.tap(300, 150);
  await gone(p);
  assert.equal(await p.locator('#start-drive').isVisible(), true);
  console.log('opening film ok');

  // Before a track. Skipping it goes straight to a truck that hasn't moved, with the clock not started.
  p = await fresh();
  await p.goto(base + '?intro&rig=shortie');
  await menu(p);
  await p.click('#start-drive');
  await p.waitForSelector('#arrival', { state: 'attached' });
  assert.match(await p.textContent('.arrival-name'), /Wire Ridge/);
  await p.keyboard.press('KeyL');
  await p.waitForFunction(() => !document.body.classList.contains('arriving'));
  await p.waitForSelector('#arrival', { state: 'detached' });
  if (await p.evaluate(() => !!window.farBeyondRun)) {
    const [phase, time, range] = await p.evaluate(() => {
      const c = window.farBeyondRun();
      return [c.phase, c.time, c.vehicle.transfer.mode];
    });
    assert.deepEqual([phase, time, range], ['ready', 0, '4H'], 'the skip key does nothing else');
  }
  await p.keyboard.press('Backspace');
  assert.equal(await p.locator('#arrival').count(), 0, 'not on a retry');
  await p.reload();
  await p.waitForFunction(() => document.querySelector('#load').hidden);
  assert.equal(await p.locator('#arrival').count(), 0, 'not on a reload');
  console.log('track intro ok');

  // Settings.
  p = await fresh();
  await p.goto(base + '?rig=shortie');
  await menu(p);
  await p.click('#garage-settings');
  await p.click('[data-intros=false]');
  assert.equal(await p.getAttribute('[data-intros=false]', 'aria-pressed'), 'true');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('far-beyond-settings')).intros), false);
  await p.reload();
  await menu(p);
  assert.equal(await p.getAttribute('[data-intros=false]', 'aria-pressed'), 'true');
  assert.deepEqual(errors, []);
  console.log('settings ok');
} finally {
  await browser.close();
}
