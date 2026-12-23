// Run against the Vite dev server for access to the local and convoy models.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
async function page(mobile = false) {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  return p;
}
async function capture(p, name) {
  if (!process.env.CAPTURE) return;
  await p.locator('#preview').evaluate((img) => img.decode());
  await p.waitForTimeout(350);
  await p.screenshot({ path: process.env.CAPTURE + '/' + name + '.png' });
}
/** The roof is a row on the Customise page. */
async function openRoof(p) {
  if (await p.locator('#customise').isVisible()) await p.tap('#customise');
  await p.tap('#willys-top');
}
async function loaded(p, style) {
  await p.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden, null, {
    timeout: 60000,
  });
  assert.equal(await p.evaluate(() => farBeyondRun().vehicle.tuning.willysStyle), style);
}
const room = 'mb-' + Date.now().toString(36);
async function join(p, query, style) {
  await p.goto(url + '?vehicle=willys&room=' + room + '&' + query);
  await loaded(p, style);
}
async function sees(p, style) {
  await p.waitForFunction(
    (s) => farBeyondOnline.net.peers().some((peer) => peer.top === s && peer.at),
    style,
    { timeout: 25000 },
  );
  return p.evaluate(() => {
    const c = farBeyondRun();
    const [body] = c.vehicle.softBodies;
    const height = farBeyondView()
      .scene.children.filter((o) => o.name === 'willys-mb')
      .map((o) => Math.round(1000 * o.getObjectByName('body-cabin-and-equipment').geometry.boundingBox.max.y))
      .sort((a, b) => a - b);
    return {
      height,
      colliders: c.physics.world.getRigidBody(body).numColliders(),
      local: c.vehicle.tuning.bodyBoxes.length + 4,
    };
  });
}
try {
  const p = await page(true);
  await p.goto(url + '?rig=willys');
  assert.equal(await p.textContent('#willys-top strong'), 'Open');
  await openRoof(p);
  await p.keyboard.press('ArrowDown');
  await capture(p, 'roof-choices-landscape');
  await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  assert.equal(await p.textContent('#willys-top strong'), 'Open');
  for (const [style, title] of [
    ['canvas', 'Canvas top'],
    ['down', 'Windscreen down'],
  ]) {
    await openRoof(p);
    await p.tap('#top-' + style);
    assert.equal(await p.textContent('#willys-top strong'), title);
    assert.equal(await p.evaluate(() => localStorage.getItem('far-beyond-willys-top')), style);
    await capture(p, 'roof-setup-' + style);
    await p.keyboard.press('Escape');
    await p.tap('#track');
    const photos = await p.locator('.postcard-row img').evaluateAll((imgs) =>
      Promise.all(
        imgs.map(async (img) => {
          await img.decode();
          return img.src;
        }),
      ),
    );
    assert.equal(photos.length, 9);
    assert.ok(photos.every((src) => src.includes('willys-' + style)));
    await p.keyboard.press('Escape');
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(url + '?rig=willys');
    assert.equal(await p.textContent('#willys-top strong'), title);
    await capture(p, 'roof-portrait-' + style);
    await openRoof(p);
    await capture(p, 'roof-choices-' + style);
    await p.keyboard.press('Escape');
    await p.keyboard.press('Escape');
  }
  await p.keyboard.press('ArrowLeft');
  assert.equal(await p.locator('#willys-top').count(), 0);
  assert.equal(new URL(p.url()).searchParams.get('screen'), null);
  await p.keyboard.press('ArrowRight');
  await p.setViewportSize({ width: 1280, height: 720 });
  await capture(p, 'roof-desktop');
  await openRoof(p);
  await capture(p, 'roof-choices-desktop');
  await p.tap('#top-canvas');
  await p.keyboard.press('Escape');
  await p.tap('#track');
  await p.tap('#fraser');
  await p.tap('#select-track');
  await p.waitForURL('**/*track=fraser*');
  assert.equal(await p.textContent('#willys-top strong'), 'Canvas top');
  console.log(
    'Willys-only menu, keyboard, touch, saved choices, track switch and all sixteen previews passed.',
  );
  for (const [query, style] of [
    ['screen=down', 'down'],
    ['top=canvas&screen=down', 'canvas'],
    ['top=open', 'open'],
  ]) {
    await p.goto(url + '?vehicle=willys&weather=rain&challenge=fumes&' + query);
    await loaded(p, style);
    const { fuel, overlay } = await p.evaluate(() => {
      let overlay = false;
      farBeyondView()
        .scene.getObjectByName('willys-mb')
        .traverse((o) => {
          if (o.material?.fragmentShader?.includes('paneUV')) overlay = true;
        });
      return { fuel: farBeyondRun().vehicle.condition.fuel, overlay };
    });
    assert.ok(fuel < 1);
    assert.equal(overlay, style !== 'down');
    assert.equal(await p.evaluate(() => localStorage.getItem('far-beyond-willys-top')), 'canvas');
    console.log(style, 'rain and On fumes passed, fuel', fuel, 'rain on screen', overlay);
  }
  await p.close();

  const a = await page(),
    b = await page();
  await join(a, 'top=canvas', 'canvas');
  await join(b, 'screen=down', 'down');
  const first = await sees(a, 'down'),
    second = await sees(b, 'canvas');
  assert.deepEqual(first.height, [871, 1322]);
  assert.deepEqual(first.height, second.height);
  assert.equal(first.local, second.colliders);
  assert.equal(second.local, first.colliders);
  // Two bow crossbars and a two-piece raised screen replace one folded frame.
  assert.equal(first.local - first.colliders, 3);
  await b.evaluate(() => farBeyondOnline.retry());
  await loaded(b, 'down');
  assert.equal((await sees(b, 'canvas')).colliders, first.local);
  await join(b, 'top=open', 'open');
  const changed = await sees(a, 'open');
  assert.ok(changed.height[0] > 1100 && changed.height[0] < 1200);
  assert.equal(changed.height[1], 1322);
  assert.equal(first.local - changed.colliders, 2);
  assert.equal(changed.height.length, 2);
  assert.deepEqual(errors, []);
  console.log('Convoy models, collisions, retry and changing configuration passed.', first, second, changed);
} finally {
  await browser.close();
}
