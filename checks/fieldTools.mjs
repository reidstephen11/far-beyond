// Exercise the menus while parked. Run against npm run dev.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
p.setDefaultTimeout(90000);
p.on('pageerror', (e) => errors.push(e.message));
const press = (key) => p.keyboard.press(key);
const tool = (name) => p.locator('#options [data-action="' + name + '"]');
const loaded = () => p.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden);
try {
  await p.goto(base + '?track=coffs');
  await p.click('#drive-mode');
  await p.click('#challenge');
  const trial = p.locator('[data-run="hutrun"]');
  assert.equal(await trial.locator('b').textContent(), 'Time trial');
  assert.match(await trial.textContent(), /Spur run/);
  await trial.click();
  assert.equal(new URL(p.url()).searchParams.get('challenge'), 'hutrun');
  assert.equal(await p.textContent('#drive-mode strong'), 'Time trial');
  await p.click('#start-drive');
  await loaded();
  await press('q');
  await tool('front').click();
  await press('x');
  await tool('tyres').click();
  await press('Enter');
  assert.match(await tool('tyres').textContent(), /18 psi/);
  for (const key of ['front', 'rear', 'tyres'])
    assert.equal(await tool(key).getAttribute('aria-pressed'), 'true');
  await press('p');
  const camera = () => p.evaluate(() => window.farBeyondView().cam.position.toArray());
  const before = await camera();
  await press('c');
  assert.match(await tool('view').textContent(), /Front left/);
  assert.notDeepEqual(await camera(), before);
  await press('b');
  assert.match(await tool('collect').textContent(), /4/);
  await tool('collect').click();
  assert.match(await tool('collect').textContent(), /0/);
  await press('e');
  assert.equal(await tool('winch').getAttribute('aria-pressed'), 'true');
  await press('e');
  assert.equal(await tool('winch').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(
    await p.evaluate(() => {
      const c = window.farBeyondRun();
      return [c.time, c.vehicle.precisionCrawl, c.vehicle.differentials.front, c.vehicle.differentials.rear];
    }),
    [0, true, true, true],
  );
  await press('Escape');
  assert.ok(await p.isHidden('#kit'));
  assert.ok(await p.isHidden('#dialog'));
  await press('q');
  await press('ArrowLeft');
  await press('Enter');
  assert.ok(await p.isVisible('#kit'));
  await p.click('#close');
  assert.ok(await p.isHidden('#kit'));
  console.log('Time trial, repeated desktop adjustments, focus and frozen clock passed.');
  const picker = p.locator('#winch-view');
  const points = picker.locator('.points button');
  const selected = picker.locator('.pin[aria-pressed=true]');
  const positions = () => picker.locator('.pin').evaluateAll((pins) => pins.map((pin) => pin.style.cssText));
  const cable = () => p.evaluate(() => window.farBeyondRun().winch.anchor?.id);
  await press('q');
  await tool('target').click();
  await picker.waitFor({ timeout: 5000 });
  const count = await p.evaluate(
    async () => (await import('./glasshouse/recovery.js')).targets(window.farBeyondRun()).length,
  );
  assert.ok(count > 6);
  assert.equal(await points.count(), count);
  const initial = await positions();
  await picker.getByText('Left', { exact: true }).click();
  const filtered = await picker.locator('.points button:visible small').allTextContents();
  assert.ok(filtered.length && filtered.length < count && filtered.every((s) => s.endsWith('left')));
  await picker.getByText('All', { exact: true }).click();
  await points.last().click();
  assert.equal(await selected.textContent(), String(count));
  assert.deepEqual(await positions(), initial);
  assert.equal(await cable(), undefined);
  await press('ArrowDown');
  assert.equal(await selected.textContent(), '1');
  await press('Enter');
  assert.ok(await p.isVisible('#kit'));
  const anchor = await cable();
  assert.equal(
    anchor,
    await p.evaluate(
      async () => (await import('./glasshouse/recovery.js')).targets(window.farBeyondRun())[0].anchor.id,
    ),
  );
  await press('y');
  await press('ArrowRight');
  await press('Escape');
  assert.equal(await cable(), anchor);
  assert.ok(await p.isVisible('#kit'));
  await press('e');
  await press('q');
  await press('y');
  await picker.locator('.pin:not(.dot):not([aria-pressed=true])').first().click();
  await picker.locator('.hook').click();
  assert.ok(await cable());
  assert.ok(await p.isHidden('#kit'));
  await press('e');
  await press('y');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
    [940, 560],
    [1280, 720],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(180);
    const bad = await picker.evaluate((root) => {
      const controls = root.querySelector('footer').getBoundingClientRect();
      const left = root.querySelector('aside').getBoundingClientRect().right;
      return [...root.querySelectorAll('.pin')]
        .filter((pin) => {
          const box = pin.getBoundingClientRect();
          return box.left < left || box.right > innerWidth || box.top < 0 || box.bottom > controls.top;
        })
        .map((pin) => pin.textContent);
    });
    assert.deepEqual(bad, [], 'Misplaced pins at ' + width + ' × ' + height);
    if (await picker.locator('.toggle').isVisible()) {
      await picker.locator('.toggle').click();
      await points.nth(1).click();
      assert.equal(await selected.textContent(), '2');
      assert.ok(await picker.locator('aside').isHidden());
    }
  }
  await press('Escape');
  assert.ok(await p.isHidden('#kit'));
  assert.equal(await cable(), undefined);
  console.log(
    'Preview, filters, positions, attachment, cancellation and resizing passed for',
    count,
    'anchors.',
  );
  await p.goto(base + '?vehicle=shortie&challenge=barehands');
  await loaded();
  await press('q');
  await press('y');
  assert.ok(await picker.isHidden());
  assert.equal(await tool('target').getAttribute('aria-disabled'), 'true');
  assert.equal(await cable(), undefined);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
