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
  await press('c');
  assert.match(await tool('view').textContent(), /Front left/);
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
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
