import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const url = process.env.URL || 'http://127.0.0.1:5240/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const p = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  await p.goto(url);
  const rigs = {
    shortie: 'FJ40',
    perentie: 'Perentie',
    triton: 'PPM Triton',
    rodeo: 'Holden Rodeo',
    ranger: 'Ranger Wildtrak',
    gq: 'GQ Patrol',
    jeep: 'Wrangler TJ',
    sooty80: 'Sooty MkII',
    willys: 'Willys MB',
    rangie: 'Range Rover',
    bronco: 'Ford Bronco',
    bigbronco: 'Bronco ’79',
    f150: 'Ford F-150',
    prado: 'Prado 120',
    xlt: 'Ranger XLT',
  };
  const menu = p.locator('#garage');
  const waitMenu = () => menu.waitFor({ state: 'visible', timeout: 30000 });
  await waitMenu();
  assert.match(await p.title(), /Far Beyond Driven/);
  const version = p.locator('#game-version');
  assert.ok(await version.isVisible());
  assert.match(
    await version.textContent(),
    url.startsWith('https://') ? /^v\d+\.\d+\.\d+$/ : /^(Local|v\d+\.\d+\.\d+)$/,
  );
  console.log('Title screen', await version.textContent(), await version.getAttribute('title'));
  const cards = p.locator('#fleet button');
  assert.equal(await cards.count(), Object.keys(rigs).length);
  await p.keyboard.press('ArrowLeft');
  assert.equal(await cards.last().getAttribute('aria-pressed'), 'true');
  await p.keyboard.press('ArrowRight');
  for (const [i, id] of Object.keys(rigs).entries()) {
    if (i === 4) await p.setViewportSize({ width: 390, height: 844 });
    await p.tap('#vehicle');
    await cards.nth(i).tap();
    await p.locator('#preview').evaluate((img) => img.decode());
    assert.ok((await p.locator('#preview').getAttribute('src')).endsWith(id + '.webp'));
    await p.locator('#start-drive').tap();
    await p.locator('.touch-stick-base').waitFor({ state: 'visible', timeout: 45000 });
    await p.waitForSelector('#load', { state: 'hidden', timeout: 45000 });
    assert.equal(new URL(p.url()).searchParams.get('vehicle'), id);
    assert.equal(await p.locator('#rig').textContent(), rigs[id]);
    await p.locator('[data-tap=pause]').tap();
    await p.locator('#change-vehicle').tap();
    await waitMenu();
    assert.equal(await cards.nth(i).getAttribute('aria-pressed'), 'true');
    console.log('Selected, loaded and returned to menu:', id);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
