// Simulate a slow display while parked. A canvas resize after the last draw
// clears the drawing buffer and presents a blank frame on slower devices.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    const gl = WebGL2RenderingContext.prototype;
    let now = 0;
    window.framesChecked = [];
    window.requestAnimationFrame = (callback) =>
      request((time) => {
        const canvas = document.getElementById('game-canvas');
        const before = canvas?.width;
        now = Math.max(now + 160, time);
        callback(now);
        if (!canvas || before === canvas.width || !document.querySelector('#load').hidden) return;
        const context = canvas.getContext('webgl2');
        const pixel = new Uint8Array(4);
        gl.readPixels.call(
          context,
          canvas.width >> 1,
          canvas.height >> 1,
          1,
          1,
          context.RGBA,
          context.UNSIGNED_BYTE,
          pixel,
        );
        window.framesChecked.push({ width: canvas.width, rgb: [...pixel.slice(0, 3)] });
      });
  });
  for (const track of ['coffs', 'glasshouse']) {
    await page.goto(base + '?track=' + track + '&vehicle=sooty80');
    await page.waitForFunction(() => window.framesChecked.length >= 2, null, {
      timeout: 90000,
      polling: 200,
    });
    const samples = await page.evaluate(() => window.framesChecked);
    console.log(track, samples);
    assert.ok(samples.every(({ rgb }) => rgb.some(Boolean)));
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
