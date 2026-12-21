// Park at three positions on Cape York to check the phone's fading labels.
// The metres change at the second position, the stage at the third.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const p = await browser.newPage({ viewport: { width: 411, height: 840 }, isMobile: true, hasTouch: true });
  await p.goto(base + '?track=cape&challenge=highrange');
  await p.tap('#start-drive');
  await p.waitForSelector('#load', { state: 'hidden', timeout: 90000 });
  const stage = p.locator('.hud-stack .mission');
  const run = p.locator('.crawl-run');
  assert.match(await run.innerText(), /High range only/);
  await p.evaluate(() => {
    const c = window.farBeyondRun();
    c.vehicle.body.setBodyType(1, true); // fixed
    c.phase = 'driving';
    c.time = 10;
    c.vehicle.engineOff = false;
  });
  const park = async (s) => {
    const before = await stage.textContent();
    await p.evaluate((s) => {
      const body = window.farBeyondRun().vehicle.body;
      body.setTranslation({ ...body.translation(), z: -s }, true);
    }, s);
    await p.waitForFunction(
      (before) => document.querySelector('.hud-stack .mission').textContent !== before,
      before,
      { timeout: 4000 },
    );
  };
  await stage.waitFor({ state: 'visible', timeout: 4000 });
  await stage.waitFor({ state: 'hidden', timeout: 8000 });
  await park(15);
  assert.match(await stage.textContent(), /Bramwell Junction/);
  assert.ok(await stage.isHidden(), 'Distance brought the old stage back');
  assert.match((await run.innerText()).trim(), /^0:\d+\.\d$/);
  await park(110);
  assert.match(await stage.textContent(), /Palm Creek/);
  assert.ok(await stage.isVisible());
  console.log('Changing metres keep the old stage hidden. Next stage shown. Timer retained.');
} finally {
  await browser.close();
}
