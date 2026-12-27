import { chromium, webkit } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const url = process.env.URL || 'http://127.0.0.1:5240/far-beyond/';
const ios = Boolean(process.env.WEBKIT);
const vehicle = new URL(url).searchParams.get('vehicle');
const rig =
  {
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
    ranger: 'Ranger Wildtrak',
    rodeo: 'Holden Rodeo',
    perentie: 'Perentie',
    triton: 'PPM Triton',
  }[vehicle] ?? 'FJ40';
const folder = 'work/next/' + (ios ? 'webkit' : url.startsWith('https:') ? 'published' : 'phone');
await mkdir(folder, { recursive: true });
const b = ios
  ? await webkit.launch({ headless: true })
  : await chromium.launch({
      channel: 'chrome',
      headless: true,
      args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
    });
try {
  const p = await b.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 350));
      console.error(errors.at(-1));
    }
  });
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status());
  });
  const tap = async (s) => p.locator(s).tap({ timeout: 5000 });
  const assertRig = () =>
    p
      .locator('#rig')
      .textContent()
      .then((name) => assert.equal(name, rig));
  const shot = async (name) => {
    await p.waitForTimeout(290);
    await p.screenshot({ path: folder + '/' + name + '.jpg', quality: 92, scale: 'css' });
  };
  await p.goto(url);
  if (!vehicle) {
    await p.waitForSelector('#garage');
    assert.ok((await p.locator('#fleet button').count()) >= 12);
    await tap('#start-drive');
  }
  await p.waitForSelector('#load', { state: 'hidden', timeout: 45000 });
  await p.waitForSelector('.touch-stick-base', { state: 'visible' });
  await assertRig();
  // Keep browser playtests quiet without changing the host's sound settings.
  await p.keyboard.press('m');
  assert.equal(await p.locator('#sound').getAttribute('aria-label'), 'Enable sound');
  await shot('01-ready');
  // Range, crawl and the locks live in Tools, set at the start of a trip.
  await tap('[data-tap=toolMenu]');
  for (const action of ['range', 'crawl', 'front', 'rear']) await tap('#kit [data-action=' + action + ']');
  for (const action of ['range', 'crawl', 'front', 'rear'])
    await p
      .locator('#kit [data-action=' + action + '][aria-pressed=true]')
      .waitFor({ state: 'attached', timeout: 2500 });
  await shot('03-tools');
  await tap('#close');
  for (const mark of ['lowRange', 'precision', 'frontLocked', 'rearLocked'])
    await p.locator('.touch-tools [data-mark=' + mark + '].on').waitFor({ state: 'attached', timeout: 2500 });
  await shot('02-marks');
  await tap('[data-tap=pause]');
  await shot('04-pause');
  await tap('#scheme');
  await tap('#resume');
  await shot('05-pedals');
  await tap('[data-tap=pause]');
  await tap('#scheme');
  await tap('#resume');
  for (const [width, height] of [
    [390, 844],
    [360, 640],
    [667, 320],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await shot(width + 'x' + height);
  }
  const stick = await p.locator('.touch-stick-base').boundingBox();
  assert.ok(stick.width >= 150 && stick.height === stick.width);
  const x = stick.x + stick.width / 2,
    y = stick.y + stick.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x + 8, y - stick.height / 2, { steps: 4 });
  await p.waitForTimeout(3200);
  await shot('06-drive');
  await p.mouse.up();
  console.log(
    'Controls',
    await p
      .locator('#ui')
      .innerText()
      .then((t) => t.split('\n').slice(-23).join(' ')),
  );
  await p.locator('.touch-stick-knob').evaluate((el) => {
    if (!el.style.transform.includes('0px, 0px')) throw Error('stick did not return to neutral');
  });
  assert.ok(!(await p.locator('#ui').innerText()).includes('Start the engine'));
  await tap('[data-tap=pause]');
  await tap('#again');
  await p.waitForTimeout(300);
  await p.locator('.touch-tools [data-mark=lowRange].on').waitFor({ state: 'attached', timeout: 2500 });
  if (!ios) {
    const worker = await p.evaluate(async () =>
      Promise.race([
        navigator.serviceWorker.ready.then((sw) => sw.scope),
        new Promise((resolve) => setTimeout(() => resolve('timeout'), 12000)),
      ]),
    );
    console.log('App cache', worker);
    assert.ok(worker.endsWith('/far-beyond/'));
    await p.context().setOffline(true);
    await p.reload();
    await p.waitForSelector('#load', { state: 'hidden', timeout: 35000 });
    await p.waitForSelector('.touch-stick-base', { state: 'visible' });
    await assertRig();
    await p.context().setOffline(false);
    console.log('Offline restart passed');
  }
  assert.deepEqual(errors, []);
  console.log('Phone checks passed', url);
} finally {
  await b.close();
}
