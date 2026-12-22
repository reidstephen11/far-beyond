import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { preview } from 'vite';
const server = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'error' });
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--mute-audio',
    '--enable-gpu',
    '--use-angle=metal',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const room = process.env.CREW || 'test-' + Date.now();
  const errors = [];
  tv.on('pageerror', (e) => errors.push(e.message));
  await tv.addInitScript((room) => {
    const pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    navigator.getGamepads = () => [pad];
    window.press = (n, v) => Object.assign(pad.buttons[n], { pressed: !!v, value: v });
    window.tvConvoy = { crew: room, host: async (track) => (track ? 'http://test.local/' : '') };
  }, room);
  const press = async (n) => {
    await tv.evaluate((n) => window.press(n, 1), n);
    await tv.waitForTimeout(175);
    await tv.evaluate((n) => window.press(n, 0), n);
    await tv.waitForTimeout(190);
  };
  const current = () => new URL(tv.url()).searchParams.get('room');
  await tv.goto(server.resolvedUrls.local[0] + '?track=glasshouse');
  await tv.waitForSelector('#drive-mode');
  await tv.waitForTimeout(220);
  assert.equal(current(), null);
  await press(3);
  assert.equal(current(), 'convoy');
  await press(2);
  assert.equal(current(), room);
  await press(2);
  assert.equal(current(), null);
  await press(2);
  assert.equal(current(), room);
  await tv.reload();
  await tv.waitForSelector('#crew[aria-pressed="true"]', { state: 'attached' });
  await tv.waitForTimeout(220);
  assert.equal(current(), room);
  console.log('TV selects Wi-Fi, online, solo and restores online on reload.');
  const remote = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  remote.on('pageerror', (e) => errors.push(e.message));
  await remote.goto('https://reidstephen11.github.io/far-beyond/?track=glasshouse&room=' + room);
  await remote.waitForSelector('#start-drive');
  assert.equal(await remote.locator('#tv-modes').count(), 0);
  await Promise.all([press(0), remote.locator('#start-drive').tap()]);
  for (const p of [tv, remote]) {
    await p.waitForFunction(
      () =>
        window.farBeyondOnline?.net.peers().some((x) => x.at) &&
        document.querySelector('#online').textContent.includes('2 driving'),
      null,
      { timeout: 60000 },
    );
    console.log(await p.locator('#online').textContent());
  }
  await press(4);
  await press(14); // Wrap from Range to Back to driving,
  await press(14); // then Choose anchor.
  await press(0);
  const selected = tv.locator('#winch-view .pin[aria-pressed=true]');
  const label = await selected.getAttribute('aria-label', { timeout: 3000 });
  await press(15);
  assert.notEqual(await selected.getAttribute('aria-label'), label);
  await press(0);
  assert.ok(await tv.evaluate(() => window.farBeyondOnline.run().winch.attached));
  await press(8);
  assert.ok(await tv.evaluate(() => !window.farBeyondOnline.run().winch.attached));
  console.log('D-pad picked a different anchor, Cross attached and Share released.');
  await tv.keyboard.press('b');
  await remote.waitForFunction(() => window.farBeyondOnline.net.peers().some((p) => p.boards === 4));
  console.log('Phone saw the TV driver place four boards.');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
