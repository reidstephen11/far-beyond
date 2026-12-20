// Manual gearbox: choose it in the garage and from Pause, change gear by touch, keys and
// controller, and reverse in R. Needs the dev server (window.farBeyondRun). WEBKIT=1 for Safari.
import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
      channel: 'chrome',
      args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
const run = (p, fn) => p.evaluate(fn);
const gear = (p) =>
  run(p, () => window.farBeyondRun().vehicle.drivetrain).then((d) =>
    d.neutral ? 'N' : d.gear < 0 ? 'R' : String(d.gear + 1),
  );
try {
  // --- Phone: pick Manual in the garage, shift by tapping, reverse, then Automatic from Pause.
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tap = (s) => p.tap(s, { timeout: 5000 });
  await p.goto(base + '?track=coffs');
  await p.waitForSelector('#start-drive');
  await tap('#garage-settings');
  await tap('[data-gearbox=manual]');
  assert.equal(await p.getAttribute('[data-gearbox=manual]', 'aria-pressed'), 'true');
  assert.match(await p.innerText('#gearbox-caption'), /▼ ▲ buttons/);
  await tap('#preferences-done');
  assert.equal(await run(p, () => JSON.parse(localStorage.getItem('far-beyond-settings')).gearbox), 'manual');
  await tap('#start-drive');
  await p.waitForSelector('#load', { state: 'hidden', timeout: 90000 });
  await p.waitForSelector('.touch-shifter:not([hidden])');
  assert.equal(await run(p, () => window.farBeyondRun().vehicle.gearboxMode), 'manual');
  assert.equal(await gear(p), '1');
  assert.equal(await p.innerText('.touch-gear'), '1');
  const sequence = [];
  for (const dir of ['Down', 'Down', 'Down', 'Up', 'Up', 'Up', 'Down']) {
    await tap(`[data-tap=shift${dir}]`);
    await p.waitForTimeout(80);
    sequence.push(await gear(p));
  }
  assert.deepEqual(sequence, ['N', 'R', 'R', 'N', '1', '2', '1']);
  assert.equal(await p.innerText('.touch-gear'), '1');
  assert.equal(await run(p, () => window.farBeyondRun().phase), 'ready', 'shifting must not start the clock');
  // R and GAS: backwards. Brake alone in first does not reverse.
  await tap('[data-tap=shiftDown]');
  await tap('[data-tap=shiftDown]');
  // Joystick only is the phone default: push the stick forward for GAS.
  if (process.env.WEBKIT) {
    // WebKit has no touch injection here; the keyboard drives the same pedal.
    await p.keyboard.down('KeyW');
    await p.waitForTimeout(1800);
    await p.keyboard.up('KeyW');
  } else {
    const stick = await p.locator('.touch-stick-base').boundingBox();
    const cdp = await p.context().newCDPSession(p);
    const cx = stick.x + stick.width / 2,
      cy = stick.y + stick.height / 2;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: cx, y: cy, id: 1 }],
    });
    for (let i = 1; i <= 5; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: cx, y: cy - (stick.height * 0.45 * i) / 5, id: 1 }],
      });
      await p.waitForTimeout(30);
    }
    await p.waitForTimeout(1800);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  const back = await run(p, () => window.farBeyondRun().vehicle.speed);
  assert.ok(back < -0.3, 'R and GAS should reverse, speed ' + back);
  await tap('.touch-pile-toggle');
  await tap('[data-tap=handbrake]');
  assert.equal(await run(p, () => window.farBeyondRun().vehicle.parkBrake), true, 'HAND in the 4WD pile');
  await tap('[data-tap=handbrake]');
  await tap('.touch-pile-toggle');
  // Layout: the shifter fits beside the pedals and inside the screen at every size, both schemes.
  for (const scheme of ['stick', 'pedals']) {
    for (const [width, height] of [
      [390, 844],
      [320, 568],
      [568, 320],
      [667, 375],
      [844, 390],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(250);
      const r = await p.evaluate(() => {
        const rect = (s) => document.querySelector(s)?.getBoundingClientRect();
        const s = rect('.touch-shifter'),
          up = rect('[data-tap=shiftUp]'),
          down = rect('[data-tap=shiftDown]');
        const others = [...document.querySelectorAll('.touch-controls .touch-btn')]
          .filter((b) => b.offsetWidth && !b.closest('.touch-shifter'))
          .map((b) => b.getBoundingClientRect());
        const overlap = others.some(
          (o) => o.left < s.right && o.right > s.left && o.top < s.bottom && o.bottom > s.top,
        );
        return { s, up, down, overlap, w: innerWidth, h: innerHeight };
      });
      const at = `${scheme} ${width} × ${height}`;
      assert.ok(r.s.width > 0, 'shifter hidden at ' + at);
      assert.ok(
        r.s.left >= 0 && r.s.right <= r.w && r.s.top >= 0 && r.s.bottom <= r.h,
        'shifter off screen at ' + at,
      );
      assert.ok(r.up.height >= 40 && r.down.height >= 40 && r.up.width >= 44, 'shifter too small at ' + at);
      assert.ok(!r.overlap, 'shifter overlaps another button at ' + at);
      if (process.env.CAPTURE)
        await p.screenshot({ path: `${process.env.CAPTURE}${scheme}-${width}x${height}.jpg` });
      // HAND now lives in the 4WD pile. It must open on screen and clear of the stick.
      await tap('.touch-pile-toggle');
      const hand = await p.evaluate(() => {
        const h = document.querySelector('[data-tap=handbrake]').getBoundingClientRect();
        const st = document.querySelector('.touch-stick-base').getBoundingClientRect();
        const clear = h.right <= st.left || h.left >= st.right || h.bottom <= st.top || h.top >= st.bottom;
        return { on: h.width > 0 && h.top >= 0 && h.right <= innerWidth, clear };
      });
      assert.ok(hand.on && hand.clear, 'HAND hidden or under the stick at ' + at);
      if (process.env.CAPTURE)
        await p.screenshot({ path: `${process.env.CAPTURE}${scheme}-${width}x${height}-4wd.jpg` });
      await tap('.touch-pile-toggle');
    }
    // Switch to Joystick only from the phone settings in Pause.
    await tap('[data-tap=pause]');
    await tap('#scheme');
    await tap('#resume');
  }
  // Pause → Settings → Automatic: the shifter goes and the truck changes gear itself again.
  await tap('[data-tap=pause]');
  await tap('#pause-settings');
  await tap('[data-gearbox=automatic]');
  await tap('#preferences-done');
  await tap('#resume');
  await p.waitForSelector('.touch-shifter', { state: 'hidden' });
  assert.equal(await run(p, () => window.farBeyondRun().vehicle.gearboxMode), 'automatic');
  assert.deepEqual(errors, []);
  console.log('Phone: garage choice, ▲ ▼ through R N 1 2, reverse in R, layouts and Pause switch passed.');
  await p.close();

  // --- Desktop keyboard: Manual set before loading; , and . change gear; S only brakes.
  const k = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  k.on('pageerror', (e) => errors.push(e.message));
  await k.goto(base + '?track=coffs');
  await k.evaluate(() => localStorage.setItem('far-beyond-settings', JSON.stringify({ gearbox: 'manual' })));
  await k.reload();
  await k.click('#start-drive');
  await k.waitForSelector('#load', { state: 'hidden', timeout: 90000 });
  await k.waitForTimeout(300);
  assert.equal(await gear(k), '1');
  await k.keyboard.down('KeyS');
  await k.waitForTimeout(1500);
  await k.keyboard.up('KeyS');
  assert.ok((await run(k, () => window.farBeyondRun().vehicle.speed)) > -0.2, 'S must not reverse in Manual');
  await k.keyboard.press('Comma');
  await k.keyboard.press('Comma');
  assert.equal(await gear(k), 'R');
  await k.keyboard.down('KeyW');
  await k.waitForTimeout(1500);
  await k.keyboard.up('KeyW');
  assert.ok((await run(k, () => window.farBeyondRun().vehicle.speed)) < -0.3, 'W in R should reverse');
  await k.keyboard.press('Period');
  await k.keyboard.press('Period');
  await k.keyboard.press('Period');
  assert.equal(await gear(k), '2');
  // A simulated controller: D-pad ← and → change gear in Manual.
  await k.evaluate(() => {
    const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false }));
    window.fakePad = { id: 'check', index: 0, connected: true, buttons, axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => [window.fakePad];
  });
  const press = async (i) => {
    await k.evaluate((i) => (window.fakePad.buttons[i] = { value: 1, pressed: true }), i);
    await k.waitForTimeout(120);
    await k.evaluate((i) => (window.fakePad.buttons[i] = { value: 0, pressed: false }), i);
    await k.waitForTimeout(120);
  };
  await press(14);
  await press(14);
  assert.equal(await gear(k), 'N', 'D-pad ← changes down');
  await press(15);
  assert.equal(await gear(k), '1', 'D-pad → changes up');
  assert.deepEqual(errors, []);
  console.log(
    'Keyboard and controller: , . and D-pad through R N 1 2, S only brakes, W reverses in R passed.',
  );
} finally {
  await browser.close();
}
