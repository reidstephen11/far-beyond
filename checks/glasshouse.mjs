import { chromium } from '@playwright/test';
import { preview } from 'vite';
import assert from 'node:assert/strict';
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const room = 'glass-' + Date.now(),
  errors = [];
async function open(rig, track = true) {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await page.goto(
    server.resolvedUrls.local[0] + '?vehicle=' + rig + '&room=' + room + (track ? '&track=glasshouse' : ''),
    { waitUntil: 'domcontentloaded', timeout: 60000 },
  );
  await page.waitForFunction(() => window.farBeyondOnline && document.querySelector('#load').hidden, null, {
    timeout: 90000,
  });
  return page;
}
try {
  const a = await open('shortie'),
    b = await open('ranger');
  await a.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.at);
  for (const p of [a, b])
    assert.ok(await p.evaluate(() => window.farBeyondOnline.run().vehicle.up().y > 0.96));
  await a.keyboard.press('b');
  await b.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.boards === 4);
  await a.keyboard.press('g');
  await b.waitForFunction(() => window.farBeyondOnline.net.peers()[0]?.boards === 0);
  console.log('The other driver saw four boards placed and picked up.');
  await b.keyboard.down('w');
  await b.waitForFunction(() => window.farBeyondOnline.run().s > 20);
  await b.keyboard.up('w');
  await b.keyboard.press('Space');
  await a.waitForTimeout(500);
  await a.keyboard.press('y');
  const driver = a.locator('#winch-view .pin[aria-pressed=true][aria-label*="Driver 2"]');
  await driver.click({ timeout: 3000 });
  await a.click('#winch-view .hook');
  await a.keyboard.down('r');
  await b.waitForFunction(() => window.farBeyondOnline.net.peers()[0].winch?.T > 50);
  await a.keyboard.up('r');
  await a.keyboard.press('e');
  console.log('The Ranger received the FJ40 winch pull.');
  const ridge = await open('triton', false);
  assert.equal(await ridge.evaluate(() => window.farBeyondOnline.net.peers().length), 0);
  console.log('Wire Ridge is separate with the same room name.');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
