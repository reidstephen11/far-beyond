import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
async function open(query) {
  const p = await browser.newPage({ viewport: { width: 750, height: 445 } });
  p.setDefaultTimeout(120000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(url + query, { waitUntil: 'domcontentloaded' });
  await ready(p);
  return p;
}
async function ready(p) {
  await p.waitForFunction(() => window.farBeyondRun && document.querySelector('#load').hidden);
}
const state = (p) =>
  p.evaluate(() => {
    const c = window.farBeyondRun();
    return { s: c.s, x: c.x, stop: c.retryAt, health: c.vehicle.condition.engine };
  });
const reload = async (p) => {
  await p.reload({ waitUntil: 'domcontentloaded' });
  await ready(p);
  await p.waitForTimeout(2550);
};
try {
  const p = await open('?vehicle=jeep&start=climb');
  await p.keyboard.press('Escape');
  await p.getByText('Back to the river', { exact: true }).click();
  await p.keyboard.press('Escape');
  await p.click('#again');
  assert.equal((await state(p)).stop, 10);
  assert.ok(!p.url().includes('start='));
  // Retry keeps the drive and headlights the driver chose.
  const chosen = () =>
    p.evaluate(() => {
      const { transfer, lights } = window.farBeyondRun().vehicle;
      return [transfer.mode, lights];
    });
  for (const mode of ['4L', '2H', '4H']) {
    await p.keyboard.press('l');
    await p.keyboard.press('n');
    const before = await chosen();
    assert.equal(before[0], mode);
    await p.keyboard.press('Escape');
    await p.click('#again');
    assert.deepEqual(await chosen(), before);
  }
  await p.keyboard.press('n');
  const churned = [[2147516416, 0.75]];
  // Settling tyres add faint churn of their own; follow the planted square.
  const churn = () =>
    p.evaluate(() =>
      window
        .farBeyondRun()
        .vehicle.env.churn.snapshot()
        .filter(([k]) => k === 2147516416),
    );
  await p.evaluate((cells) => {
    const c = window.farBeyondRun();
    c.vehicle.env.churn.restore(cells);
    c.retryAt = 76;
  }, churned);
  await p.waitForFunction(() => localStorage.getItem('far-beyond-progress:wire-ridge:jeep'));
  await reload(p);
  assert.equal((await state(p)).stop, 76);
  assert.deepEqual(await churn(), churned, 'churn restored after reload');
  // Retry from the checkpoint keeps the churned ground.
  await p.keyboard.press('Escape');
  await p.click('#again');
  assert.equal((await state(p)).stop, 76);
  assert.deepEqual(await churn(), churned, 'churn kept on checkpoint retry');
  await p.keyboard.press('Escape');
  await p.getByText('Back to the river', { exact: true }).click();
  assert.equal(await p.evaluate(() => localStorage.getItem('far-beyond-progress:wire-ridge:jeep')), null);
  assert.deepEqual(await churn(), [], 'restart clears churn');
  assert.ok((await p.evaluate(() => window.farBeyondRun().vehicle.env.churn.peak)) < 0.75);
  await p.keyboard.press('Escape');
  await p.click('#change-vehicle');
  await p.waitForSelector('#setup');
  assert.match(await p.innerText('#vehicle'), /Jeep/i);
  console.log('Practice reset, solo save, deliberate restart and return to garage passed.');
  await p.close();
  const room = '?track=fraser&room=retest' + Date.now() + '&vehicle=';
  const a = await open(room + 'shortie'),
    d = await open(room + 'ranger');
  for (const page of [a, d]) await page.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.at);
  const stop = 95.13674864638527;
  const retry = (page) =>
    page.evaluate((stop) => {
      const o = window.farBeyondOnline;
      o.run().retryAt = stop;
      o.retry();
    }, stop);
  await Promise.all([retry(a), retry(d)]);
  await a.waitForTimeout(1600);
  const [one, two] = await Promise.all([state(a), state(d)]);
  console.log('Simultaneous retries at Rainforest', one, two);
  assert.ok(Math.abs(one.s - two.s) > 6);
  assert.equal(one.stop, stop);
  assert.equal(two.stop, stop);
  await a.close();
  await d.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.away);
  await retry(d);
  assert.ok(Math.abs((await state(d)).s - one.s) > 6);
  await d.keyboard.down('w');
  await d.waitForFunction(() => window.farBeyondRun().s > 89);
  await d.keyboard.up('w');
  await d.keyboard.press('Space');
  await d.waitForTimeout(3300);
  const before = await state(d);
  assert.equal(before.health, 1);
  for (let i = 1; i <= 2; i++) {
    await reload(d);
    const after = await state(d);
    console.log('Reload', i, before, after);
    assert.ok(Math.abs(after.s - before.s) < 1.5);
    assert.equal(after.stop, stop);
  }
  assert.deepEqual(errors, []);
  console.log('Simultaneous retry, disconnected driver and two reloads passed.');
} finally {
  await browser.close();
}
