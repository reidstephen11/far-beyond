// Run against npm run dev. Put a strip of real tree bark between the lens and
// the truck, then read the centre pixel with and without the strip in one frame.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
try {
  for (const [track, preset, phone, plants] of [
    ['wire', 'frontRight', false, ['bank leaves', 'grass']],
    ['glasshouse', 'follow', true, ['grass']],
    ['coffs', 'frontLeft', false, ['fern', 'sedge']],
    ['tasmania', 'rear', false, ['fern', 'sedge']],
    ['fraser', 'frontRight', true, ['fern', 'sedge']],
  ]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 844, height: 390 } : { width: 1024, height: 576 },
      isMobile: phone,
      hasTouch: phone,
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    if (phone)
      await page.addInitScript(() =>
        localStorage.setItem('far-beyond-settings', JSON.stringify({ picture: 'low' })),
      );
    await page.goto(base + '?vehicle=sooty80&track=' + track);
    await page.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden, null, {
      timeout: 60000,
    });
    await page.evaluate((p) => window.farBeyondView().chase.selectPreset(p), preset);
    // The camera eases into the selected angle over several frames.
    await page.waitForTimeout(1100);
    const result = await page.evaluate(() => {
      const { T, scene, cam, draw, clearTyres, chase } = window.farBeyondView();
      const run = window.farBeyondRun();
      const plants = new Map();
      scene.traverse(({ material }) => {
        if (material?.stencilFunc === T.NotEqualStencilFunc) plants.set(material.name, material);
      });
      if (!plants.has('bark')) throw Error('Tree trunks have no view protection');
      const geo = new T.PlaneGeometry(8, 4);
      // Tasmanian bark has a wind effect. Hold the test strip still at the lens.
      geo.setAttribute('groundY', new T.InstancedBufferAttribute(new Float32Array([cam.position.y + 20]), 1));
      const strip = new T.InstancedMesh(geo, plants.get('bark'), 1);
      strip.renderOrder = 2;
      strip.setColorAt(0, new T.Color('#ff00ff'));
      strip.setMatrixAt(0, cam.matrixWorld.clone().multiply(new T.Matrix4().makeTranslation(0, 0, -1.7)));
      const gl = draw.getContext(),
        pixel = new Uint8Array(4);
      function sample() {
        draw.render(scene, cam);
        function read(x) {
          gl.readPixels(x, gl.drawingBufferHeight >> 1, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return [...pixel];
        }
        return { centre: read(gl.drawingBufferWidth >> 1), side: read(gl.drawingBufferWidth >> 3) };
      }
      const original = sample();
      scene.add(strip);
      const outside = sample();
      clearTyres(run, 'cockpit');
      const unfiltered = sample();
      clearTyres(run, chase.preset);
      scene.remove(strip);
      strip.dispose();
      geo.dispose();
      return { names: [...plants.keys()].sort(), original, outside, unfiltered };
    });
    assert.deepEqual(result.names, ['bark', 'canopy', ...plants].sort(), track);
    assert.notDeepEqual(
      result.original.centre,
      result.unfiltered.centre,
      track + ' test obstruction must be visible from the cab',
    );
    assert.deepEqual(result.original.centre, result.outside.centre, track + ' tree blocked the truck');
    assert.notDeepEqual(result.original.side, result.unfiltered.side, track + ' missing side strip');
    assert.deepEqual(result.outside.side, result.unfiltered.side, track + ' tree beside truck disappeared');
    console.log(track, preset, 'clear', result.names);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
