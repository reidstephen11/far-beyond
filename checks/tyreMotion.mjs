// Run against the development server. Compare the same sidewall at rest and at speed.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 800));
  });
  for (const id of ['jeep', 'shortie']) {
    await p.goto(base + '?track=coffs&vehicle=' + id);
    await p.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden);
    await p.keyboard.press('q');
    const result = await p.evaluate(async () => {
      const { T } = window.farBeyondView();
      const v = window.farBeyondRun().vehicle;
      const { VehicleModel } = await import('./src/render/vehicleModel.ts');
      const model = new VehicleModel(v.tuning);
      model.useDirtShader();
      const test = new T.Scene();
      const root = model.wheels[1].spin;
      test.add(root, new T.HemisphereLight(0xffffff, 0xffffff, 3));
      const camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 4);
      camera.position.x = 2;
      camera.lookAt(0, 0, 0);
      const draw = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      draw.setSize(300, 300);
      const gl = draw.getContext();
      function frame(rate) {
        model.turnWheel(1, 0, rate);
        draw.render(test, camera);
        const pixels = new Uint8Array(300 * 300 * 4);
        gl.readPixels(0, 0, 300, 300, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return { pixels };
      }
      const still = frame(0),
        moving = frame(14.3),
        stopped = frame(0);
      const changes = moving.pixels.filter((x, i) => Math.abs(still.pixels[i] - x) > 24).length;
      const restored = still.pixels.every((x, i) => stopped.pixels[i] === x);
      draw.dispose();
      return { changes, restored };
    });
    console.log(id, result.changes, result.restored, errors);
    assert.deepEqual(errors, []);
    assert.ok(result.changes > 100 && result.restored);
  }
} finally {
  await browser.close();
}
