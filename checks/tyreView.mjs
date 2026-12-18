// Run against npm run dev. Put a strip of real tree bark against the lens: it
// must clear over the truck and beside it. Then move it well beyond the truck:
// it must stay drawn.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
let distant = 0;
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
        function read(x, y = gl.drawingBufferHeight >> 1) {
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return [...pixel];
        }
        return {
          centre: read(gl.drawingBufferWidth >> 1),
          side: read(gl.drawingBufferWidth >> 3),
          high: read(gl.drawingBufferWidth >> 3, (gl.drawingBufferHeight * 0.85) | 0),
        };
      }
      const original = sample();
      scene.add(strip);
      const outside = sample();
      clearTyres(cam, run, 'cockpit');
      const unfiltered = sample();
      clearTyres(cam, run, chase.preset);
      // A tree well beyond the truck stays put, even from the driving camera.
      const tyre = run.tyres[0];
      const beyond = cam.position.distanceTo(new T.Vector3(tyre.x, tyre.h, -tyre.s)) + 8;
      const lift = new T.Matrix4().makeTranslation(0, 0, -beyond).scale(new T.Vector3(3, 3, 1));
      strip.setMatrixAt(0, cam.matrixWorld.clone().multiply(lift));
      strip.instanceMatrix.needsUpdate = true;
      const far = sample();
      clearTyres(cam, run, 'cockpit');
      const farUnfiltered = sample();
      clearTyres(cam, run, chase.preset);
      scene.remove(strip);
      strip.dispose();
      geo.dispose();
      return { names: [...plants.keys()].sort(), original, outside, unfiltered, far, farUnfiltered };
    });
    assert.deepEqual(result.names, ['bark', 'canopy', ...plants].sort(), track);
    assert.notDeepEqual(
      result.original.centre,
      result.unfiltered.centre,
      track + ' test obstruction must be visible from the cab',
    );
    assert.deepEqual(result.original.centre, result.outside.centre, track + ' tree blocked the truck');
    assert.notDeepEqual(result.original.side, result.unfiltered.side, track + ' missing side strip');
    assert.deepEqual(result.outside.side, result.original.side, track + ' bush against the lens stayed');
    // Terrain can hide the distant strip. Check it wherever it shows.
    if (result.farUnfiltered.high.join() !== result.original.high.join()) {
      assert.deepEqual(result.far.high, result.farUnfiltered.high, track + ' distant tree disappeared');
      distant++;
    }
    console.log(track, preset, 'clear', result.names);
    await page.close();
  }
  assert.ok(distant > 0, 'no track showed the distant strip');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
