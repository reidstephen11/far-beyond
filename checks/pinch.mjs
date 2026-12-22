import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal'],
});
try {
  const p = await browser.newPage({ viewport: { width: 432, height: 864 }, isMobile: true, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') (console.log(m.text()), errors.push(m.text()));
  });
  await p.goto(base + '?track=cape&start=nolans&trailer=boat');
  await p.tap('#start-drive');
  await p.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden, null, {
    timeout: 60000,
  });
  const client = await p.context().newCDPSession(p);
  const touch = (type, ...xs) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: xs.map((x, id) => ({ x, y: 430, id })) });
  const view = () =>
    p.evaluate(() => {
      const { chase } = window.farBeyondView();
      return [chase.distance, chase.orbitYaw, visualViewport.scale];
    });
  const before = await view();
  await touch('touchStart', 160, 270);
  await touch('touchMove', 130, 300);
  await p.waitForFunction((d) => window.farBeyondView().chase.distance < d, before[0], { timeout: 3000 });
  const near = await view();
  console.log(before, near, errors);
  assert.ok(near[0] < before[0]);
  assert.deepEqual(near.slice(1), before.slice(1));
  await touch('touchMove', 165, 265);
  await p.waitForFunction((d) => window.farBeyondView().chase.distance > d, near[0], { timeout: 3000 });
  await touch('touchEnd');
  await touch('touchStart', 160);
  await touch('touchMove', 220);
  await touch('touchEnd');
  await p.waitForFunction(() => window.farBeyondView().chase.orbitYaw !== 0, null, { timeout: 3000 });
  // Render the same patch of Nolan's Brook with dry, stopped and moving wheels.
  const changes = await p.evaluate(() => {
    const { T, scene, draw } = window.farBeyondView();
    const creek = scene.getObjectByName('Creek 769').clone();
    creek.visible = true;
    const { hubs, travel } = creek.material.uniforms;
    const pos = creek.geometry.attributes.position;
    const x = (pos.getX(0) + pos.getX(pos.count - 1)) / 2;
    const cam = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 30);
    cam.position.set(x, 10, -769);
    cam.lookAt(x, -1.9, -769);
    const target = new T.WebGLRenderTarget(128, 128);
    const old = draw.getRenderTarget();
    draw.setRenderTarget(target);
    const sample = (wet, speed) => {
      travel.value.set(0, -1);
      hubs.value[0].set(x, -769, wet, speed);
      draw.render(creek, cam);
      const pixels = new Uint8Array(128 * 128 * 4);
      draw.readRenderTargetPixels(target, 0, 0, 128, 128, pixels);
      return pixels;
    };
    const dry = sample(0, 0),
      still = sample(1, 0),
      moving = sample(1, 1);
    draw.setRenderTarget(old);
    target.dispose();
    const diff = (a, b) => a.filter((v, i) => Math.abs(v - b[i]) > 3).length;
    return [diff(dry, still), diff(still, moving)];
  });
  console.log('Water changes', changes);
  assert.ok(changes.every((n) => n > 100));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
