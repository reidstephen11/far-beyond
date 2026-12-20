// Run against npm run dev. Put a strip of real tree bark in front of the lens.
// Right against the lens it clears everywhere. A little further out it clears
// only where it covers the truck. Level with the truck or beyond it, it stays.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
let distant = 0,
  beside = 0;
try {
  for (const [track, preset, phone, plants] of [
    ['wire', 'frontRight', false, ['bank leaves', 'grass']],
    ['glasshouse', 'follow', true, ['grass']],
    ['coffs', 'frontLeft', false, ['fern', 'sedge']],
    ['cape', 'follow', true, ['sedge']],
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
      function at(distance, scale = 1) {
        const m = new T.Matrix4().makeTranslation(0, 0, -distance).scale(new T.Vector3(scale, scale, 1));
        strip.setMatrixAt(0, cam.matrixWorld.clone().multiply(m));
        strip.instanceMatrix.needsUpdate = true;
        const shown = sample();
        clearTyres(cam, run, 'cockpit');
        const unfiltered = sample();
        clearTyres(cam, run, chase.preset);
        return { shown, unfiltered };
      }
      // Against the lens: clears everywhere.
      const lens = at(0.6);
      // Between the lens and the truck: clears over the truck, stays beside it.
      const near = at(1.7);
      // Level with the truck, and well beyond it: stays beside it.
      const tyre = run.tyres[0];
      const truck = cam.position.distanceTo(new T.Vector3(tyre.x, tyre.h, -tyre.s));
      const level = at(truck, 3);
      const far = at(truck + 8, 3);
      scene.remove(strip);
      strip.dispose();
      geo.dispose();
      return { names: [...plants.keys()].sort(), original, lens, near, level, far };
    });
    assert.deepEqual(result.names, ['bark', 'canopy', ...plants].sort(), track);
    const { original, lens, near, level, far } = result;
    assert.notDeepEqual(
      original.centre,
      near.unfiltered.centre,
      track + ' test strip must be visible from the cab',
    );
    assert.deepEqual(
      near.shown.centre,
      original.centre,
      track + ' tree between the lens and the truck stayed',
    );
    assert.notDeepEqual(original.side, near.unfiltered.side, track + ' missing side strip');
    assert.deepEqual(
      near.shown.side,
      near.unfiltered.side,
      track + ' tree beside the line of sight disappeared',
    );
    assert.notDeepEqual(original.side, lens.unfiltered.side, track + ' missing lens strip');
    assert.deepEqual(lens.shown.side, original.side, track + ' bush against the lens stayed');
    // Terrain can hide the level and distant strips. Check them wherever they show.
    if (level.unfiltered.side.join() !== original.side.join()) {
      assert.deepEqual(
        level.shown.side,
        level.unfiltered.side,
        track + ' tree level with the truck disappeared',
      );
      beside++;
    }
    if (far.unfiltered.high.join() !== original.high.join()) {
      assert.deepEqual(far.shown.high, far.unfiltered.high, track + ' distant tree disappeared');
      distant++;
    }
    console.log(track, preset, 'clear', result.names);
    await page.close();
  }
  assert.ok(distant > 0, 'no track showed the distant strip');
  assert.ok(beside > 0, 'no track showed the strip level with the truck');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
