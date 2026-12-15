// Run against a production preview. Set URL, MOBILE=1, WEBKIT=1 or SLOWDOWN=4 as needed.
// Compare runs on the same machine. A frame budget depends on the hardware and browser.
import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';

assert.ok(!(process.env.WEBKIT && process.env.SLOWDOWN), 'CPU slowdown requires Chrome');
const mobile = !!process.env.MOBILE,
  slow = Number(process.env.SLOWDOWN || 1);
const browser = await (process.env.WEBKIT
  ? webkit.launch()
  : chromium.launch({
      channel: 'chrome',
      args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'],
    }));
try {
  const page = await browser.newPage({
    viewport: mobile ? { width: 844, height: 390 } : { width: 1440, height: 900 },
    hasTouch: mobile,
    deviceScaleFactor: mobile ? 3 : 2,
    serviceWorkers: 'block',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const session = slow > 1 && !process.env.WEBKIT ? await page.context().newCDPSession(page) : null;
  for (const [start, camera] of [
    ['tea-tree-dip', 'follow'],
    ['split-log-creek', 'cockpit'],
    ['soapstone-drop', 'follow'],
    ['the-corkscrew', 'follow'],
    ['the-long-pull', 'cockpit'],
  ]) {
    const url = new URL(process.env.URL || 'http://127.0.0.1:5240/far-beyond/');
    url.search = new URLSearchParams({ track: 'tasmania', start, camera, vehicle: 'shortie' });
    url.hash = 'fps';
    await page.goto(url.href);
    await page.waitForSelector('#game-canvas');
    await page.waitForSelector('#load', { state: 'hidden' });
    await page.waitForFunction(() => document.querySelector('#perf').textContent.includes('fps'));
    const distance = () =>
      page.locator('.mission strong').evaluate((el) => Number(el.textContent.match(/(\d+)\s*\//)[1]));
    const name = (await page.locator('.mission strong').textContent()).split('·')[0].trim();
    assert.equal(name.toLowerCase().replaceAll(' ', '-'), start);
    const before = await distance();
    if (session) await session.send('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.keyboard.press('l');
    await page.keyboard.down('w');
    const gaps = await page.evaluate(
      () =>
        new Promise((resolve) => {
          // Measure browser stalls even when the game omits a long frame from its own counter.
          const gaps = [];
          let previous, start;
          function sample(now) {
            start ??= now;
            if (previous !== undefined) gaps.push(now - previous);
            previous = now;
            if (now - start < 6000) requestAnimationFrame(sample);
            else resolve(gaps);
          }
          requestAnimationFrame(sample);
        }),
    );
    await page.keyboard.up('w');
    if (session) await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const after = await distance();
    assert.deepEqual(errors, []);
    assert.ok(after > before + 5, start + ' did not advance');
    const perf = await page.locator('#perf').textContent();
    console.log(
      start,
      camera,
      before,
      'to',
      after,
      'm',
      perf,
      'frames over 25 ms',
      gaps.filter((ms) => ms > 25).length,
      'longest gap',
      Math.round(Math.max(...gaps)),
      'ms',
    );
  }
} finally {
  await browser.close();
}
