// Vehicle colours: the Customise page, what it saves, the painted truck in the drive and in another
// driver's game. Nothing is driven. Run against the Vite dev server.
//   URL=http://127.0.0.1:5173/far-beyond/ node checks/paint.mjs
//   CHROMIUM=/path/to/chromium node checks/paint.mjs   uses that browser with software graphics
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch(
  process.env.CHROMIUM
    ? {
        executablePath: process.env.CHROMIUM,
        args: ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
      }
    : {
        channel: 'chrome',
        args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
      },
);
const errors = [];
const wait = { timeout: 150000 };
async function open(query, viewport = { width: 1280, height: 720 }) {
  const p = await (await browser.newContext({ viewport })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url + query, wait);
  return p;
}
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('far-beyond-paint') ?? '{}'));
const param = (p) => new URL(p.url()).searchParams.get('paint');
const row = (p) => p.textContent('#customise strong');
const focus = (p) => p.evaluate(() => document.activeElement.id);
const preview = (p, shown) =>
  p.waitForFunction((s) => document.querySelector('.photo.painted')?.dataset.shown === s, shown, wait);
/** Share of the body, by vertex, drawn in this colour or a shade of it. */
async function coated(p, hex, name) {
  await p.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden, null, wait);
  return p.evaluate(
    ([hex, name]) => {
      const { T, scene } = farBeyondView();
      const want = new T.Color(hex);
      const colours = scene.getObjectByName(name).getObjectByName('body-cabin-and-equipment').geometry
        .attributes.color;
      let n = 0;
      for (let i = 0; i < colours.count; i++)
        if (
          Math.abs(colours.getX(i) - want.r) +
            Math.abs(colours.getY(i) - want.g) +
            Math.abs(colours.getZ(i) - want.b) <
          0.002
        )
          n++;
      return n / colours.count;
    },
    [hex, name],
  );
}

async function menu() {
  const p = await open('?rig=shortie');
  await p.waitForSelector('#customise', wait);
  assert.equal(await row(p), 'Stock beige');
  assert.equal(await p.locator('.photo.painted').count(), 0, 'stock vehicles keep their photo');
  await p.click('#customise');
  assert.equal(await focus(p), 'paint-stock');
  await preview(p, 'shortie stock');
  // Looking at a colour doesn't choose it.
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown']) await p.keyboard.press(key);
  assert.equal(await focus(p), 'paint-green');
  await preview(p, 'shortie #24513A');
  assert.equal(param(p), null);
  await p.keyboard.press('ArrowUp');
  assert.equal(await focus(p), 'paint-sand');
  await p.keyboard.press('Escape');
  assert.equal(await focus(p), 'customise');
  assert.equal(await row(p), 'Stock beige');
  await p.waitForFunction(() => !document.querySelector('.photo.painted'));
  await p.click('#customise');
  await p.click('#paint-red');
  assert.equal(await p.getAttribute('#paint-red', 'aria-pressed'), 'true');
  assert.deepEqual(await saved(p), { shortie: 'red' });
  assert.equal(param(p), 'red');
  await p.keyboard.press('Escape');
  assert.equal(await row(p), 'Red');
  await preview(p, 'shortie #A81F1D');
  // Each vehicle has its own colour, and the PPM Triton has none to choose.
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  assert.equal(await p.textContent('#vehicle strong'), 'Mitsubishi Triton');
  assert.equal(await p.locator('#customise').isVisible(), false);
  assert.equal(param(p), null);
  await p.waitForFunction(() => !document.querySelector('.photo.painted'));
  for (let i = 0; i < 2; i++) await p.keyboard.press('ArrowLeft');
  assert.equal(await row(p), 'Red');
  // The drive uses it, and so does the menu afterwards.
  await p.click('#start-drive');
  assert.ok((await coated(p, '#A81F1D', '40-series-4wd')) > 0.1);
  assert.equal(await p.locator('#paint-preview').count(), 0);
  await p.goto(url + '?rig=shortie&paint=red', wait);
  await p.waitForSelector('#customise', wait);
  await p.click('#customise');
  await p.click('#paint-stock');
  assert.deepEqual(await saved(p), {});
  assert.equal(param(p), null);
  console.log('Menu, keyboard, saving, the Triton, and driving in a chosen colour passed');
}

async function links() {
  const p = await open('?vehicle=triton&paint=red');
  assert.equal(await coated(p, '#A81F1D', 'ppm-mitsubishi-triton'), 0);
  await p.evaluate(() => localStorage.setItem('far-beyond-paint', '{"jeep":"blue"}'));
  await p.goto(url + '?vehicle=jeep&paint=nonsense', wait);
  assert.equal(await coated(p, '#1F4B8C', 'jeep-wrangler-tj'), 0);
  await p.goto(url + '?vehicle=jeep', wait);
  assert.ok((await coated(p, '#1F4B8C', 'jeep-wrangler-tj')) > 0.1);
  await p.goto(url + '?vehicle=jeep&paint=white', wait);
  assert.ok((await coated(p, '#E9E8E1', 'jeep-wrangler-tj')) > 0.1);
  assert.deepEqual(await saved(p), { jeep: 'blue' });
  console.log('Links, bad links, the locked Triton and saved colours passed');
}

async function together() {
  const room = 'paint-' + Date.now().toString(36);
  const small = { width: 480, height: 270 };
  const a = await open('?vehicle=jeep&paint=yellow&room=' + room, small);
  const b = await open('?vehicle=rodeo&room=' + room, small);
  const peer = (p, colour) =>
    p.waitForFunction(
      (c) => window.farBeyondOnline?.net.peers().some((o) => o.vehicle && (o.colour ?? null) === c),
      colour,
      wait,
    );
  await Promise.all([peer(b, '#DDA51F'), peer(a, null)]);
  assert.ok((await coated(b, '#DDA51F', 'jeep-wrangler-tj')) > 0.1);
  console.log('Another driver sees the chosen colour');
}

try {
  const parts = { menu, links, together };
  const chosen = process.env.PART ? [process.env.PART] : Object.keys(parts);
  for (const part of chosen) await parts[part]();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
