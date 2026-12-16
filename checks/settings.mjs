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
  }
  await t.close();
  console.log('Phone controls and credits passed.');
  if (!process.env.WEBKIT) {
    const p = await open(false);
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
    await p.keyboard.press('Escape');
    assert.equal(await p.innerText('#vehicle'), truck);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.click('#garage-settings');
    assert.equal(await p.inputValue('#masterVolume'), '75');
    assert.equal(await p.inputValue('#ambienceVolume'), '65');
    assert.equal(await p.getAttribute('[data-level=low]', 'aria-pressed'), 'true');
    await p.click('#preferences-done');
    await p.click('#start-drive');
    await p.waitForFunction(
      () => document.querySelector('#load').hidden && document.querySelector('#game-canvas'),
    );
    const width = () => p.locator('#game-canvas').evaluate((e) => e.width);
    const low = await width();
    await p.keyboard.press('Escape');
    await p.click('#pause-settings');
    await p.click('[data-level=high]');
    const high = await width();
    assert.ok(high > low);
    await p.click('#defaults');
    const normal = await width();
    console.log('Scene widths', { low, normal, high });
    assert.ok(normal > low && high > normal);
    assert.equal(await p.inputValue('#engineVolume'), '80');
    await p.keyboard.press('Escape');
    assert.ok(await p.isVisible('#resume'));
    await p.click('#resume');
    await p.keyboard.down('w');
    await p.waitForTimeout(1700);
    await p.keyboard.up('w');
    assert.ok(await p.isHidden('#dialog'));
    console.log('Volumes, keyboard, reload, quality changes, defaults and resume passed.');
    await p.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
