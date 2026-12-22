// Exercise Tools by touch while parked. Set WEBKIT=1 to use the Safari engine.
import assert from 'node:assert/strict';
import { chromium, webkit } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = process.env.WEBKIT
  ? await webkit.launch()
  : await chromium.launch({
      channel: 'chrome',
      args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const tap = (s) => p.tap(s, { timeout: 5000 });
  const tool = (key) => '#kit [data-action=' + key + ']';
  const menu = '[data-tap=toolMenu]';
  await p.goto(base + '?track=coffs&challenge=hutrun');
  await p.waitForSelector('#start-drive');
  console.log(await p.textContent('#game-version'), await p.getAttribute('#game-version', 'title'));
  await tap('#start-drive');
  await p.waitForSelector('#load', { state: 'hidden', timeout: 90000 });
  await tap(menu);
  for (const key of ['crawl', 'front', 'rear', 'tyres', 'tyres']) {
    await tap(tool(key));
    assert.ok(await p.isVisible('#kit'), key + ' closed Tools');
    assert.equal(await p.getAttribute(tool(key), 'aria-pressed'), 'true');
  }
  assert.match(await p.innerText('#kit-status'), /18 psi/);
  assert.equal(await p.locator('#kit kbd').count(), 0);
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [568, 320],
    [667, 375],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(200);
    const clipped = await p.locator('#kit').evaluate((k) => k.scrollHeight > k.clientHeight + 1);
    assert.ok(!clipped, 'Tools needs scrolling at ' + width + ' × ' + height);
    if (process.env.CAPTURE)
      await p.screenshot({ path: process.env.CAPTURE + width + 'x' + height + '.jpg' });
  }
  await tap(tool('lights'));
  await tap(tool('view'));
  assert.match(await p.innerText(tool('view')), /Rear close/);
  await tap(tool('boards'));
  assert.match(await p.innerText(tool('collect')), /4/);
  await tap(tool('collect'));
  assert.match(await p.innerText(tool('collect')), /0/);
  await tap(tool('target'));
  await tap('#winch-view .cancel');
  assert.ok(await p.isVisible('#kit'));
  await tap(tool('target'));
  await tap('#winch-view .hook');
  assert.equal(await p.getAttribute(tool('winch'), 'aria-pressed'), 'true');
  await tap(tool('winch'));
  await tap('#close');
  assert.ok(await p.isVisible(menu));
  await tap(menu);
  for (const key of ['front', 'rear', 'crawl'])
    assert.equal(await p.getAttribute(tool(key), 'aria-pressed'), 'true');
  assert.match(await p.innerText(tool('tyres')), /18 psi/);
  await tap('#close');
  await tap('[data-tap=winch]');
  await p.setViewportSize({ width: 329, height: 673 });
  const view = p.locator('#winch-view');
  await view.locator('.map-filters').getByText('Left', { exact: true }).tap();
  assert.match(await view.locator('.readout span').textContent(), /left$/);
  await tap('#winch-view .toggle');
  await view.locator('aside').getByText('All', { exact: true }).tap();
  await tap('#winch-view .toggle');
  await tap('#winch-view .next');
  await tap('#winch-view .hook');
  await p.waitForSelector('[data-hold=winchIn]:visible');
  assert.ok(await p.isVisible('[data-hold=winchOut]'));
  assert.equal(await p.innerText('[data-tap=winch]'), 'RELEASE');
  assert.doesNotMatch(await p.innerText('.prompts'), /winch/i);
  assert.doesNotMatch(await p.textContent('.inst-lamps'), /LOCK|CRAWL|LIGHTS|BEAM|WINCH|psi/);
  await tap('[data-tap=winch]');
  await p.waitForSelector('[data-hold=winchIn]', { state: 'hidden' });
  assert.equal(await p.innerText('[data-tap=winch]'), 'WINCH');
  await tap('[data-tap=winch]');
  await tap('#winch-view .cancel');
  assert.ok(await p.isHidden('#kit'));
  assert.ok(await p.isVisible(menu));
  assert.deepEqual(errors, []);
  console.log('Repeated touch adjustments, rotation, winch, close and reopen passed.');
} finally {
  await browser.close();
}
