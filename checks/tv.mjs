import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

// Run against Vite so the test can inspect the actual sound mix and camera.
const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/?track=glasshouse';
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--enable-gpu',
    '--use-angle=metal',
    '--ignore-gpu-blocklist',
  ],
});
try {
  const p = await browser.newPage({ viewport: { width: 1120, height: 690 }, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => {
    const pad = {
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      axes: [0, 0, 0, 0],
    };
    window.pad = pad;
    navigator.getGamepads = () => [pad];
    window.tvConvoy = { host: async () => '' };
  });
  // Use the same module URLs as the game, including Vite's change timestamps.
  const modules = {};
  p.on('request', (req) => {
    const path = new URL(req.url()).pathname;
    if (path.endsWith('/crossing/sound.js')) modules.sound = req.url();
    if (path.endsWith('/src/render/chaseCamera.ts')) modules.camera = req.url();
  });
  await p.goto(url);
  await p.waitForSelector('#garage');
  await p.evaluate(async (modules) => {
    const { sound } = await import(modules.sound);
    const { ChaseCamera } = await import(modules.camera);
    window.sound = sound;
    const update = ChaseCamera.prototype.update;
    ChaseCamera.prototype.update = function (...args) {
      window.cameraRig = this;
      return update.apply(this, args);
    };
  }, modules);
  await p.waitForTimeout(350);
  const garage = await p.evaluate(() => window.sound.info().state);
  await p.evaluate(() => Object.assign(window.pad.buttons[0], { value: 1, pressed: true }));
  await p.waitForFunction(() => document.querySelector('#load').hidden && window.cameraRig);
  // Different tracks start with different camera angles. Check the change in angle.
  const initialPitch = await p.evaluate(() => window.cameraRig.orbitPitch);
  await p.evaluate(() => {
    Object.assign(window.pad.buttons[0], { value: 0, pressed: false });
    Object.assign(window.pad.buttons[7], { value: 1, pressed: true });
    window.pad.axes[2] = 0.85;
    window.pad.axes[3] = 0.4;
  });
  await p.waitForFunction(() => Math.abs(window.cameraRig.orbitYaw) > 0.18);
  const result = await p.evaluate(() => {
    window.pad.axes.fill(0);
    const { orbitYaw, orbitPitch } = window.cameraRig;
    return { orbitYaw, orbitPitch };
  });
  await p.waitForTimeout(650);
  const audio = await p.evaluate(() => {
    const { state, peak, engineVoice } = window.sound.info();
    window.pad.buttons[7].value = 0;
    return { state, peak, engineVoice };
  });
  console.log({ garage, audio, initialPitch, ...result });
  assert.equal(garage, 'running');
  assert.equal(audio.state, 'running');
  assert.ok(audio.peak > 0.0001);
  assert.equal(audio.engineVoice, 'synth');
  assert.ok(result.orbitYaw < 0 && result.orbitPitch > initialPitch);
  await p.evaluate(() => {
    window.pad.axes[2] = -0.85;
  });
  await p.waitForFunction(() => window.cameraRig.orbitYaw > 0.1);
  await p.evaluate(() => {
    window.pad.axes.fill(0);
    window.cameraRig.recenter();
  });
  const cdp = await p.context().newCDPSession(p);
  const finger = (type, x) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y: 300 }] : [] });
  await finger('touchStart', 540);
  await finger('touchMove', 630);
  await finger('touchEnd');
  const touchYaw = await p.evaluate(() => window.cameraRig.orbitYaw);
  console.log('Right swipe', touchYaw);
  assert.ok(touchYaw < 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
