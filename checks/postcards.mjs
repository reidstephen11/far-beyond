import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--mute-audio'] });
const errors = [];
const ids = [
  'wire',
  'glass',
  'tas',
  'fraser',
  'coffs',
  'cape',
  'flinders',
  'smoko',
  'cruiser',
  'salt',
  'buckleys',
  'moab',
];
const names = [
  'Wire Ridge',
  'Glasshouse',
  'Tasmania',
  'Fraser Island',
  'Coffs Harbour',
  'Cape York',
  'Flinders Ranges',
  'Smoko Spur',
  'Cruiser Park',
  'Lake Reckoning',
  'Buckley’s Hill',
  'Moab',
];
const args = (p) => new URL(p.url()).searchParams;
const create = async (touch) => {
  const p = await browser.newPage({ hasTouch: touch, isMobile: touch });
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  return p;
};
async function expectCard(p, id) {
  assert.equal(await p.getAttribute('.postcard-row [aria-pressed=true]', 'id'), id);
  assert.equal(await p.getAttribute('.track-map .selected', 'data-pin'), id);
  assert.equal(await p.textContent('.track-caption h3'), names[ids.indexOf(id)]);
  assert.equal(await p.getAttribute('#preview', 'src'), await p.getAttribute('#' + id + ' img', 'src'));
}
async function expectSetup(p, id) {
  await p
    .locator('#track strong')
    .filter({ hasText: names[ids.indexOf(id)] })
    .waitFor();
  assert.equal(
    args(p).get('track'),
    {
      glass: 'glasshouse',
      tas: 'tasmania',
      fraser: 'fraser',
      coffs: 'coffs',
      cape: 'cape',
      smoko: 'smoko',
      cruiser: 'cruiser',
      salt: 'salt',
      buckleys: 'buckleys',
      moab: 'moab',
      flinders: 'flinders',
    }[id] ?? null,
  );
  assert.equal(args(p).get('rig'), null);
  assert.equal(args(p).get('vehicle'), null);
}
try {
  const p = await create(true);
  await p.goto(base + '?start=climb&rig=jeep', { waitUntil: 'domcontentloaded' });
  await expectSetup(p, 'wire');
  console.log('Menu', await p.innerText('#game-version'), await p.getAttribute('#game-version', 'title'));
  const initial = await p.getAttribute('#preview', 'src');
  await p.tap('#track');
  await p.evaluate(async () => {
    await document.fonts.ready;
    const map = new Image();
    map.src = getComputedStyle(document.querySelector('.track-map')).backgroundImage.split('"')[1];
    await map.decode();
    await Promise.all(Array.from(document.querySelectorAll('.postcard-row img'), (img) => img.decode()));
  });
  for (const [width, height] of [
    [1280, 720],
    [844, 390],
    [320, 568],
    [390, 844],
    [768, 1024],
    [568, 320],
  ]) {
    await p.setViewportSize({ width, height });
    for (const id of [
      'tas',
      'glass',
      'fraser',
      'coffs',
      'cape',
      'moab',
      'flinders',
      'smoko',
      'cruiser',
      'salt',
      'buckleys',
      'wire',
    ]) {
      const pin = await p.locator('[data-pin=' + id + ']').boundingBox();
      await p.touchscreen.tap(pin.x + pin.width / 2, pin.y + pin.height / 2);
      await expectCard(p, id);
      assert.equal(args(p).get('start'), 'climb');
      const problem = await p.evaluate(() => {
        const used = [];
        for (const el of document.querySelectorAll(
          '.postcard-row button,#back,#select-track,#menu-title,.track-caption,.track-map,.trail-title svg',
        )) {
          const r = el.getBoundingClientRect();
          if (r.x < 0 || r.y < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.height < 1)
            return el.outerHTML.slice(0, 84) + ' outside view';
          if (el.matches('button') && (r.width < 44 || r.height < 44)) return el.id + ' too small';
          for (const [e, b] of used)
            if (r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)
              return (el.id || el.className) + ' overlaps ' + (e.id || e.className);
          used.push([el, r]);
        }
        return null;
      });
      assert.equal(problem, null, width + ' × ' + height + ' ' + id + ' ' + problem);
    }
  }
  await p.tap('#moab');
  await p.tap('#select-track');
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    for (const name of ['hells-gate', 'escalator']) {
      const card = p.locator('#' + name);
      await card.locator('img').evaluate((img) => img.decode());
      const { x, y, width: w, height: h } = await card.boundingBox();
      assert.ok(x >= 0 && y >= 0 && x + w <= width + 1 && y + h <= height + 1 && h >= 44);
      assert.ok(
        await card
          .locator('span')
          .evaluate((s) => s.offsetWidth > 120 && s.scrollHeight <= s.parentElement.clientHeight),
      );
    }
  }
  await p.tap('#back');
  await expectCard(p, 'moab');
  await p.tap('#tas');
  await expectCard(p, 'tas');
  await p.tap('#back');
  await expectSetup(p, 'wire');
  assert.equal(await p.getAttribute('#preview', 'src'), initial);
  assert.equal(args(p).get('start'), 'climb');
  await p.tap('#track');
  await expectCard(p, 'wire');
  await p.tap('#glass');
  await p.tap('#select-track');
  await expectSetup(p, 'glass');
  assert.equal(args(p).get('start'), null);
  assert.match(await p.textContent('#vehicle'), /Wrangler/);
  assert.match(await p.getAttribute('#preview', 'src'), /glasshouse\/jeep.webp$/);
  console.log('Touch, 72 pin selections, rotation, cancel and Jeep passed');
  await p.close();

  const keys = await create(false);
  await keys.addInitScript(() => {
    window.pad = { buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] };
    navigator.getGamepads = () => [window.pad];
  });
  await keys.goto(base + '?track=tasmania&room=map-check&rig=perentie', { waitUntil: 'domcontentloaded' });
  await keys.click('#track');
  await keys.keyboard.press('ArrowRight');
  await expectCard(keys, 'fraser');
  await keys.keyboard.press('Escape');
  await expectSetup(keys, 'tas');
  await keys.click('#track');
  await keys.keyboard.press('ArrowLeft');
  await keys.keyboard.press('Enter');
  await expectSetup(keys, 'glass');
  assert.equal(args(keys).get('room'), 'map-check');
  await keys.click('#track');
  const press = async (button) => {
    await keys.waitForTimeout(150);
    await keys.evaluate((i) => {
      window.pad.buttons[i].pressed = true;
    }, button);
    if (button === 0) return;
    await keys.waitForTimeout(160);
    await keys.evaluate((i) => {
      window.pad.buttons[i].pressed = false;
    }, button);
  };
  await press(15);
  await expectCard(keys, 'tas');
  await press(1);
  await expectSetup(keys, 'glass');
  await keys.click('#track');
  await press(14);
  await expectCard(keys, 'wire');
  await press(14);
  await expectCard(keys, 'moab');
  await press(14);
  await expectCard(keys, 'buckleys');
  await press(15);
  await expectCard(keys, 'moab');
  await press(15);
  await expectCard(keys, 'wire');
  await press(0);
  await expectSetup(keys, 'wire');
  assert.equal(args(keys).get('room'), 'map-check');
  assert.match(await keys.innerText('#vehicle'), /Perentie/i);
  // A link to a track that is off the menu still opens it. Looking at the other tracks changes nothing.
  await keys.goto(base + '?track=kimberley&room=map-check&rig=perentie', { waitUntil: 'domcontentloaded' });
  await keys.locator('#track strong').filter({ hasText: 'The Kimberley' }).waitFor();
  await keys.click('#track');
  await expectCard(keys, 'wire');
  assert.equal(await keys.locator('.postcard-row button').count(), ids.length);
  await keys.keyboard.press('Escape');
  await keys.locator('#track strong').filter({ hasText: 'The Kimberley' }).waitFor();
  assert.equal(args(keys).get('track'), 'kimberley');
  await keys.click('#track');
  await keys.keyboard.press('Enter');
  await expectSetup(keys, 'wire');
  assert.equal(args(keys).get('room'), 'map-check');
  assert.deepEqual(errors, []);
  console.log('Keyboard, simulated controller, room and Perentie passed');
} finally {
  await browser.close();
}
