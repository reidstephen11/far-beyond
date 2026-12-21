// Run against npm run preview -- --port 5287. The simulated Quest stays parked throughout.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import * as T from 'three';
import { divideScenery } from '../quest/scenery.js';
import { controls } from '../quest/controls.js';
import { timing } from '../quest/timing.js';

const pad = controls();
const sources = ['left', 'right'].map((handedness) => ({
  handedness,
  gamepad: {
    mapping: 'xr-standard',
    buttons: Array.from({ length: 6 }, () => ({ value: 0, pressed: false })),
    axes: [0, 0, 0, 0],
  },
}));
const [left, right] = sources.map((s) => s.gamepad);
right.buttons[0].value = 1;
assert.equal(pad.read(sources).input.drive, 0);
right.buttons[0].value = 0;
assert(pad.read(sources).armed);
left.axes[2] = -1;
right.buttons[0].value = 0.7;
let input = pad.read(sources).input;
assert.equal(input.axis, -1);
assert.equal(input.drive, 0.7);
left.buttons[0].value = 1;
right.buttons[0].value = 0;
assert.equal(pad.read(sources).input.drive, -1);
assert.equal(pad.read(sources.slice(1)).armed, false);
assert.equal(pad.read(sources).input.drive, 0);
const timer = timing();
for (let i = 0; i <= 73; i++) timer.tick((i * 1000) / 72, 72);
timer.interrupt();
timer.tick(9000, 72);
assert.equal(timer.fps, 72);
assert.match(timer.report(), /0 long gaps/);
timer.tick(9030, 72);
assert.match(timer.report(), /1 long gap/);

// A turn behind the seat must restore previously unseen trees. A shadow
// refresh needs the whole forest. Never widen a track's own moving road limit.
const scene = new T.Scene();
const road = new T.Mesh(new T.PlaneGeometry(12, 80, 5, 220).rotateX(-Math.PI / 2));
road.name = 'ford terrain';
const source = road.geometry;
const trees = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 600);
trees.frustumCulled = false;
for (let i = 0; i < 600; i++) {
  trees.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, i % 2 ? 30 : -30));
  trees.setColorAt(i, new T.Color(i % 2 ? 0xff0000 : 0x00ff00));
}
scene.add(road, trees);
divideScenery(scene, scene.children);
const camera = new T.PerspectiveCamera(80, 1, 0.1, 100);
function face(direction, bake = false) {
  camera.rotation.y = direction;
  camera.updateMatrixWorld();
  scene.onBeforeRender({ shadowMap: { needsUpdate: bake } }, scene, camera);
  const { start, count } = road.geometry.drawRange;
  if (count) {
    assert(start >= source.drawRange.start);
    assert(start + count <= source.drawRange.start + source.drawRange.count);
  }
}
source.setDrawRange(30 * 15, 30 * 180);
face(0);
assert.equal(trees.count, 300);
assert.equal(trees.instanceMatrix.array[14], -30);
assert.equal(trees.instanceColor.array[1], 1);
source.setDrawRange(30 * 82, 30 * 138);
face(Math.PI);
assert.equal(trees.count, 300);
assert.equal(trees.instanceMatrix.array[14], 30);
assert.equal(trees.instanceColor.array[0], 1);
face(Math.PI, true);
assert.equal(trees.count, 600);

const url = process.env.URL || 'http://127.0.0.1:5287/far-beyond/';
const folder = 'test-results/quest';
await mkdir(folder, { recursive: true });
const iwer = await readFile(new URL('../node_modules/iwer/build/iwer.min.js', import.meta.url), 'utf8');
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
async function createPage() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 740 }, serviceWorkers: 'block' });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || /INVALID_|GL_INVALID|GL_OUT_OF_MEMORY/.test(m.text())) {
      errors.push(m.text());
      console.error(m.text().slice(0, 350));
    }
  });
  return page;
}
try {
  const flat = await createPage();
  await flat.goto(url);
  const version = flat.locator('#game-version');
  await version.waitFor();
  console.log('Main menu', await version.textContent(), await version.getAttribute('title'));
  await flat.goto(url + '?vr');
  await flat.waitForFunction(() =>
    document.querySelector('#quest [role=status]')?.innerText.includes('Meta Quest Browser'),
  );
  await flat.waitForLoadState('networkidle');
  await flat.screenshot({ path: folder + '/briefing.png' });
  await flat.locator('#quest footer a').click();
  await version.waitFor();
  await flat.close();
  const page = await createPage();
  await page.addInitScript({
    content:
      iwer +
      '\n;(' +
      function install() {
        const d = (window.device = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }));
        d.installRuntime({ forceInstall: true });
        // Observe the actual dashboard and pause menu text without a debug API in the game.
        const original = CanvasRenderingContext2D.prototype.fillText;
        window.labels = {};
        CanvasRenderingContext2D.prototype.fillText = function (text, x, y, ...rest) {
          if (
            (this.canvas.width === 640 && this.canvas.height === 224) ||
            (this.canvas.width === 900 && this.canvas.height === 660)
          )
            window.labels[y] = text;
          return original.call(this, text, x, y, ...rest);
        };
      }.toString() +
      ')()',
  });
  // Compare the actual stereo pictures, including the view after recentring.
  async function sample(png) {
    return page.evaluate(async (bytes) => {
      const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + bytes)).blob());
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(bitmap, 0, 0, 256, 128);
      const eye = (x) => Array.from(ctx.getImageData(x, 0, 128, 128).data);
      return [eye(0), eye(128)];
    }, png.toString('base64'));
  }
  const difference = (a, b) => a.reduce((v, x, i) => v + Math.abs(x - b[i]), 0) / a.length;
  const shot = async (name) => page.screenshot({ path: folder + '/' + name + '.png' });
  const press = async (hand, key, value) => {
    await page.evaluate(
      ([hand, key, value]) => {
        const ctl = device.controllers[hand];
        if (Array.isArray(value)) ctl.updateAxes(key, ...value);
        else ctl.updateButtonValue(key, value);
      },
      [hand, key, value],
    );
    await page.waitForTimeout(250);
  };
  for (const track of (process.env.TRACKS || 'glasshouse,wire-ridge,tasmania').split(',')) {
    await page.goto(url + '?vr&track=' + track);
    const enter = page.locator('#quest button');
    await page.waitForFunction(
      () =>
        document.querySelector('#quest button:enabled') || document.querySelector('#quest button[hidden]'),
      null,
      { timeout: 60000 },
    );
    console.log(track, await page.locator('#quest [role=status]').innerText());
    await shot(track + '-entry');
    await enter.click({ timeout: 5000 });
    await page.waitForFunction(
      () => window.labels[67] || document.querySelector('#quest button:enabled'),
      null,
      { timeout: 20000 },
    );
    assert.equal(await page.evaluate(() => device.activeSession?.inputSources.length), 2);
    await page.waitForFunction(() => /^\d+ fps$/.test(labels[67]), null, { timeout: 12000 });
    const [a, b] = await sample(await shot(track));
    assert(difference(a, b) > 1, 'The two eyes must have different views');
    if (track === 'glasshouse') {
      await press('left', 'x-button', 1);
      await press('left', 'x-button', 0);
      await page.waitForFunction(() => labels[69] === 'Paused');
      const [front] = await sample(await shot('pause'));
      await page.evaluate(() => device.quaternion.set(0, 1, 0, 0));
      await page.waitForTimeout(300);
      const [rear] = await sample(await shot('rear'));
      assert(difference(front, rear) > 8);
      await press('right', 'thumbstick', 1);
      await press('right', 'thumbstick', 0);
      const [centred] = await sample(await shot('centred'));
      assert(difference(front, centred) < 3);
      await press('right', 'thumbstick', [0, 1]);
      await press('right', 'thumbstick', [0, 0]);
      await press('right', 'a-button', 1);
      await press('right', 'a-button', 0);
      await page.waitForFunction(() => labels[545] === '4L');
      await press('left', 'x-button', 1);
      await press('left', 'x-button', 0);
      await page.waitForFunction(() => labels[65]?.includes('4L'));
    }
    if (track === 'glasshouse') {
      await page.evaluate(() => {
        window.labels = {};
        device.updateVisibilityState('visible-blurred');
      });
      await page.waitForTimeout(250);
      await page.evaluate(() => device.updateVisibilityState('visible'));
      await page.waitForFunction(() => labels[69] === 'Paused');
      await press('right', 'thumbstick', [0, -1]);
      await press('right', 'thumbstick', [0, 0]);
      await press('right', 'a-button', 1);
      await press('right', 'a-button', 0);
    } else await page.evaluate(() => device.activeSession.end());
    await page.waitForFunction(() => document.querySelector('#quest button:enabled'));
    const report = await page.locator('#quest output').innerText();
    console.log(track, report);
    assert.equal(await page.evaluate(() => localStorage.length), 0);
    await shot(track + '-report');
    assert.match(report, /fps average.*per eye/);
    if (track === 'glasshouse') {
      await page.evaluate(() => (window.labels = {}));
      await enter.click();
      await page.waitForFunction(() => labels[65]?.includes('4H'));
      await page.evaluate(() => device.activeSession.end());
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
