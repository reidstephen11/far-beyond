import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';
const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
      channel: 'chrome',
      args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
const errors = [];
const photograph = async (p, name) => {
  if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE + name + '.jpg', quality: 90 });
};
async function open(phone) {
  const p = await browser.newPage({
    viewport: { width: phone ? 390 : 1080, height: phone ? 844 : 630 },
    isMobile: phone,
    hasTouch: phone,
  });
  p.setDefaultTimeout(90000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#setup');
  return p;
}
async function checkDifficulty(p) {
  await p.goto(url + '?track=moab&obstacle=hells-gate&vehicle=jeep&challenge=hutrun');
  await p.waitForSelector('.run-tip');
  await p.waitForSelector('#load', { state: 'hidden' });
  for (const key of ['l', 'z', 'x', 'Escape']) await p.keyboard.press(key);
  await p.waitForSelector('#pause-settings');
  assert.match(await p.innerText('#challenge-note'), /^Assisted/);
  await p.click('#pause-settings');
  await p.click('[data-difficulty=realistic]');
  assert.ok(await p.isHidden('#difficulty-next'));
  await p.click('#preferences-done');
  assert.match(await p.innerText('#challenge-note'), /^Realistic/);
  if (await p.evaluate(() => !!window.farBeyondRun)) {
    const setup = () =>
      p.evaluate(() => {
        const { phase, vehicle: v } = window.farBeyondRun();
        return [phase, v.difficulty, v.transfer.mode, v.differentials.front, v.differentials.rear];
      });
    assert.deepEqual(await setup(), ['ready', 'realistic', '4L', true, true]);
    // Simulate a clock already running while paused. Retry without moving the Jeep.
    await p.evaluate(() => {
      Object.assign(window.farBeyondRun(), { phase: 'driving', time: 3 });
    });
    await p.click('#pause-settings');
    await p.click('[data-difficulty=assisted]');
    assert.match(await p.innerText('#difficulty-next'), /stays Realistic.*Assisted starts on retry/);
    await p.click('#preferences-done');
    assert.deepEqual(await setup(), ['driving', 'realistic', '4L', true, true]);
    await p.click('#again');
    await p.waitForSelector('.run-tip');
    assert.deepEqual(await setup(), ['ready', 'assisted', '4L', true, true]);
    console.log('Scored run kept its difficulty until retry. Both lockers and low range stayed engaged.');
  }
}
try {
  const t = await open(true);
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 320],
    [844, 390],
  ]) {
    await t.setViewportSize({ width, height });
    await t.waitForTimeout(280);
    await photograph(t, 'garage' + width);
    await t.tap('#garage-settings');
    await t.waitForSelector('#preferences[open]');
    assert.equal(await t.locator('#preferences [data-level]').count(), 2);
    await t.tap('[data-difficulty=realistic]');
    assert.equal(await t.getAttribute('[data-difficulty=realistic]', 'aria-pressed'), 'true');
    assert.equal(await t.getAttribute('[data-difficulty=assisted]', 'aria-pressed'), 'false');
    const fit = await t
      .locator('#preferences')
      .evaluate((e) => [e.clientWidth, e.scrollWidth, e.clientHeight, e.scrollHeight]);
    console.log(width, fit);
    assert.ok(fit[1] <= fit[0] + 1);
    await photograph(t, 'panel' + width);
    await t.tap('#about-game');
    assert.equal(await t.locator('#preferences-about details').count(), 4);
    assert.match(await t.innerText('#preferences-about'), /Mapzen/);
    await t.tap('#preferences-done');
    await t.tap('#preferences-done');
    assert.ok(await t.isHidden('#preferences'));
    assert.equal(await t.innerText('#garage-difficulty'), 'Realistic');
  }
  await t.close();
  console.log('Phone controls and credits passed.');
  if (!process.env.WEBKIT) {
    const p = await open(false);
    assert.equal(await p.innerText('#garage-difficulty'), 'Assisted');
    await p.click('#garage-settings');
    await p.waitForSelector('#preferences[open]');
    await photograph(p, 'desktop');
    await p.click('#about-game');
    await p.locator('#preferences-about summary').first().click();
    assert.match(await p.innerText('#preferences-about'), /Permission is hereby granted/);
    await photograph(p, 'about');
    await p.keyboard.press('Escape');
    await p.waitForSelector('#preferences-main');
    const truck = await p.innerText('#vehicle');
    for (const [name, value] of Object.entries({
      masterVolume: '75',
      engineVolume: '75',
      ambienceVolume: '65',
    })) {
      await p.locator('#' + name).press('ArrowLeft');
      assert.equal(await p.inputValue('#' + name), value);
    }
    await p.click('[data-level=low]');
    await p.locator('[data-difficulty=realistic]').press('Enter');
    await p.keyboard.press('Escape');
    assert.equal(await p.innerText('#vehicle'), truck);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.click('#garage-settings');
    assert.equal(await p.inputValue('#masterVolume'), '75');
    assert.equal(await p.inputValue('#ambienceVolume'), '65');
    assert.equal(await p.getAttribute('[data-level=low]', 'aria-pressed'), 'true');
    assert.equal(await p.getAttribute('[data-difficulty=realistic]', 'aria-pressed'), 'true');
    await p.click('#preferences-done');
    await p.click('#start-drive');
    await p.waitForFunction(
      () => document.querySelector('#load').hidden && document.querySelector('#game-canvas'),
    );
    const width = () => p.locator('#game-canvas').evaluate((e) => e.width);
    const low = await width();
    await p.keyboard.press('Escape');
    await p.click('#pause-settings');
    assert.equal(await p.getAttribute('[data-difficulty=realistic]', 'aria-pressed'), 'true');
    await p.click('[data-level=high]');
    const high = await width();
    assert.ok(high > low);
    await p.click('#defaults');
    assert.equal(await p.getAttribute('[data-difficulty=assisted]', 'aria-pressed'), 'true');
    assert.ok(await p.isHidden('#difficulty-next'));
    const normal = await width();
    console.log('Scene widths', { low, normal, high });
    assert.ok(normal > low && high > normal);
    assert.equal(await p.inputValue('#engineVolume'), '80');
    await p.keyboard.press('Escape');
    assert.ok(await p.isVisible('#resume'));
    await p.click('#resume');
    if (!process.env.STATIONARY) {
      await p.keyboard.down('w');
      await p.waitForTimeout(1700);
      await p.keyboard.up('w');
    }
    assert.ok(await p.isHidden('#dialog'));
    console.log('Volumes, keyboard, reload, quality changes, defaults and resume passed.');
    await checkDifficulty(p);
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
