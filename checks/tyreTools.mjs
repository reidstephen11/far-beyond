// Fix a tyre by keyboard, touch and controller while parked. Run against npm run dev.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const shots = process.env.CAPTURE;
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.env.SOFTWARE
    ? ['--mute-audio', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox']
    : ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
async function open(options, track = 'coffs', setup) {
  const p = await browser.newPage(options);
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  if (setup) await p.addInitScript(setup);
  await p.goto(base + '?vehicle=shortie&track=' + track);
  await p.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden);
  return p;
}
const cut = (p, wheel, fault) =>
  p.evaluate(
    ([wheel, fault]) => {
      const c = window.farBeyondRun();
      const k = c.vehicle.condition;
      k.tyreFault[wheel] = fault;
      k.tyreTarget[wheel] = 0;
      k.tyres[wheel] = 0;
      c.phase = 'driving';
    },
    [wheel, fault],
  );
const under = (p) => p.waitForFunction(() => window.farBeyondRun().tools.repair);
const fixed = async (p, wheel) => {
  await p.evaluate(() => (window.farBeyondRun().tools.repair.remaining = 0.05));
  await p.waitForFunction((i) => window.farBeyondRun().vehicle.condition.tyreFault[i] === 'none', wheel);
};
const shot = (p, name) => shots && p.screenshot({ path: shots + name + '.jpg', type: 'jpeg', quality: 85 });
const mend = '#options [data-action=mend]';
try {
  const desk = await open({ viewport: { width: 1280, height: 720 } });
  await cut(desk, 0, 'puncture');
  await desk.waitForFunction(() =>
    /Plug front left tyre/.test(document.querySelector('.prompts').textContent),
  );
  await shot(desk, 'desktop-prompt');
  await desk.keyboard.press('q');
  assert.match(await desk.getAttribute(mend, 'class'), /selected/);
  assert.match(await desk.textContent(mend), /Plug front left tyre/);
  await shot(desk, 'desktop-tools');
  await desk.keyboard.press('Enter');
  await under(desk);
  assert.ok(await desk.isHidden('#kit'));
  await desk.waitForFunction(() => /Plugging/.test(document.querySelector('.prompts').textContent));
  await shot(desk, 'desktop-working');
  await fixed(desk, 0);
  await cut(desk, 3, 'sidewall');
  await desk.keyboard.press('k');
  await under(desk);
  await fixed(desk, 3);
  assert.deepEqual(
    await desk.evaluate(() => {
      const k = window.farBeyondRun().vehicle.condition;
      return [k.plugs, k.spares];
    }),
    [2, 0],
  );
  await desk.close();
  console.log('Keyboard passed.');

  const phone = await open({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  await cut(phone, 1, 'sidewall');
  await phone.tap('[data-tap=toolMenu]');
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [568, 320],
    [667, 375],
    [844, 390],
  ]) {
    await phone.setViewportSize({ width, height });
    await phone.waitForTimeout(200);
    const clipped = await phone.locator('#kit').evaluate((k) => k.scrollHeight > k.clientHeight + 1);
    await shot(phone, 'phone-' + width);
    assert.ok(!clipped, 'Tools needs scrolling at ' + width + ' × ' + height);
  }
  await phone.tap(mend);
  await under(phone);
  assert.ok(await phone.isHidden('#kit'));
  await phone.waitForFunction(() => /Fitting spare/.test(document.querySelector('.prompts').textContent));
  await shot(phone, 'phone-working');
  await fixed(phone, 1);
  await phone.close();
  console.log('Touch passed.');

  const tv = await open({ viewport: { width: 1280, height: 720 } }, 'coffs', () => {
    const pad = {
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      axes: [0, 0, 0, 0],
    };
    window.pad = pad;
    navigator.getGamepads = () => [pad];
  });
  await cut(tv, 2, 'puncture');
  const press = async (index, done) => {
    await tv.evaluate((i) => (window.pad.buttons[i] = { value: 1, pressed: true }), index);
    await tv.waitForFunction(done);
    await tv.evaluate((i) => (window.pad.buttons[i] = { value: 0, pressed: false }), index);
    await tv.waitForTimeout(400);
  };
  await press(4, () => !document.querySelector('#kit').hidden);
  assert.match(await tv.getAttribute(mend, 'class'), /selected/);
  await shot(tv, 'pad-tools');
  await press(0, () => window.farBeyondRun().tools.repair);
  await fixed(tv, 2);
  console.log('Controller passed.');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
