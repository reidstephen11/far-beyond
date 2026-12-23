// Run against npm run dev. Exercise the phone picture with the truck parked.
// Check work submitted per frame, since timings vary with the machine.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  for (const track of ['glasshouse', 'wire-ridge', 'coffs', 'tasmania']) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      viewport: { width: 844, height: 390 },
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    // Simulate the callbacks of a fast screen or a phone that has slowed
    // down. Every callback for the same refresh must get the same time.
    if (track === 'glasshouse' || track === 'tasmania')
      await page.addInitScript(
        (hz) => {
          const schedule = window.requestAnimationFrame.bind(window);
          let previous, time;
          window.requestAnimationFrame = (fn) =>
            schedule((stamp) => {
              if (stamp !== previous) {
                time = previous === undefined ? stamp : time + 1000 / hz;
                previous = stamp;
              }
              fn(time);
            });
        },
        track === 'glasshouse' ? 90 : 28,
      );
    await page.goto(base + '?track=' + track + '&vehicle=shortie');
    await page.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden, null, {
      timeout: 90000,
    });
    const result = await page.evaluate(async () => {
      const { scene, draw } = window.farBeyondView();
      const run = window.farBeyondRun();
      const road = scene.getObjectByName('ford terrain');
      const body = scene.getObjectByName('body-cabin-and-equipment').geometry;
      const original = body.attributes.color.version;
      for (const amount of [0.3, 0.7, 1, 0]) {
        run.vehicle.condition.dirt.sides = amount;
        await new Promise(requestAnimationFrame);
      }
      return {
        phase: run.phase,
        uploads: body.attributes.color.version - original,
        pickup: body.hasAttribute('soilPickup'),
        bands: scene.children.filter((m) => m.visible && m.material === road.material).length,
        triangles: draw.info.render.triangles,
      };
    });
    assert.equal(result.phase, 'ready');
    assert.equal(result.uploads, 0);
    assert.ok(result.pickup);
    if (track !== 'tasmania') {
      assert.ok(result.bands > 3, 'The road is drawn in lengths');
      assert.ok(result.triangles < 1700000, track + ' drew the full course');
    } else {
      const width = await page.locator('#game-canvas').evaluate((el) => el.width);
      await page.waitForFunction(
        () => window.farBeyondView().scene.getObjectByName('Blackwater').userData.lowDetail,
      );
      const canvas = await page.locator('#game-canvas').evaluate((el) => [el.width, el.clientWidth]);
      assert.ok(canvas[0] < width);
      assert.equal(canvas[1], 844);
    }
    if (track === 'glasshouse') {
      await page.waitForFunction(() => document.getElementById('perf').textContent.includes('fps'));
      const fps = parseInt(await page.textContent('#perf'), 10);
      assert.ok(Math.abs(fps - 60) <= 1, '90 Hz screen drew ' + fps + ' fps');
    }
    assert.deepEqual(errors, []);
    console.log(track, result.triangles, 'triangles, no truck colour uploads');
    await page.close();
  }
} finally {
  await browser.close();
}
