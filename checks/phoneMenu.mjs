import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
      channel: 'chrome',
      args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
try {
  const page = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 411, height: 842 },
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  const version = page.locator('#game-version');
  await version.waitFor();
  console.log(await version.textContent(), await version.getAttribute('title'));
  await page.goto(base + '?vehicle=jeep&track=coffs&weather=rain');
  await page.waitForSelector('#load', { state: 'hidden', timeout: 90000 });
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.waitFor();
  // Show the longest convoy label without joining a real room.
  await page.evaluate(() => {
    const chip = document.createElement('div');
    chip.id = 'online';
    chip.innerHTML = '<span>Test</span><span>Driver 1 · 2 driving · 1 away</span>';
    document.body.append(chip);
  });
  const shot = async (name) => {
    if (process.env.OUT) await page.screenshot({ path: process.env.OUT + '/' + name + '.png' });
  };
  for (const [width, height] of [
    [411, 842],
    [320, 568],
    [360, 640],
    [390, 844],
    [692, 290],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    await shot('dash-' + width);
    const [dials, button, compass] = await Promise.all(
      [page.locator('.inst-cluster'), menu, page.locator('.inst-compass')].map((el) => el.boundingBox()),
    );
    const convoy = await page.locator('#online').boundingBox();
    assert.ok(convoy.y >= button.y + button.height);
    assert.ok(compass.width >= 80);
    assert.ok(dials.y < 16 && dials.x + dials.width < compass.x && compass.x + compass.width < button.x);
    assert.ok(button.width >= 44 && button.height >= 44 && button.x + button.width === width - 8);
    if (width > height) assert.ok(Math.abs(compass.x + compass.width / 2 - width / 2) < 1);
    for (const part of [button, compass])
      assert.ok(Math.abs(part.y + part.height / 2 - dials.y - dials.height / 2) < 2);
    assert.equal(await page.locator('.camera-help:visible, #hud nav:visible').count(), 0);
    await menu.tap();
    await page.waitForSelector('#dialog');
    await shot('menu-' + width);
    assert.equal(await page.textContent('#title'), 'Menu');
    assert.ok((await page.locator('#dialog small').boundingBox()).y >= 0);
    if (width === 411) {
      await page.tap('#phone-sound');
      assert.equal(await page.textContent('#phone-sound'), 'Enable sound');
      await page.tap('#phone-sound');
      assert.equal(await page.textContent('#phone-sound'), 'Mute sound');
      await page.tap('#phone-view');
      assert.equal(await page.textContent('#view-name'), 'Rear close');
      await page.tap('#resume');
      await page.waitForFunction(
        () => document.querySelector('.camera-preset-name span').textContent === 'Rear close',
      );
      await menu.tap();
      await page.tap('#phone-reset');
      assert.equal(await page.textContent('#view-name'), 'Follow');
      // Headless Chrome reports support even when the browser declines full screen.
      if (!process.env.WEBKIT && (await page.isVisible('#phone-fullscreen'))) {
        await page.tap('#phone-fullscreen');
        await page.waitForFunction(
          () => document.fullscreenElement || document.querySelector('#phone-fullscreen').hidden,
        );
        if (await page.evaluate(() => !!document.fullscreenElement)) {
          await page.tap('#phone-fullscreen');
          await page.waitForFunction(() => !document.fullscreenElement);
        } else console.log('Full screen declined by browser. Control hidden.');
      }
    }
    await page.tap('#resume');
    await menu.waitFor();
    await page.waitForFunction(
      () => document.querySelector('.camera-preset-name span').textContent === 'Follow',
    );
  }
  await page.tap('[data-tap=toolMenu]');
  assert.ok(await menu.isHidden());
  await page.tap('#close');
  await menu.tap();
  await page.tap('#scheme');
  await page.tap('#swap');
  await page.tap('#resume');
  await page.locator('.touch-gas[data-hold]').waitFor();
  assert.ok(await page.locator('body.touch-swap').count());
  assert.deepEqual(errors, []);
  console.log('Phone menu OK');
} finally {
  await browser.close();
}
