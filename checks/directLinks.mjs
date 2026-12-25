// Links that name a starting place go straight to the drive. Links to a whole track, a challenge or a
// room open the menu, and so do Main menu and a reload with the menu open.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const p = await browser.newPage({ viewport: { width: 844, height: 390 } });
p.setDefaultTimeout(120000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const params = () => new URL(p.url()).searchParams;
/** 'menu' or 'drive', whichever the page settles on. */
const lands = async () => {
  const at = await p.waitForFunction(() =>
    document.querySelector('#garage')?.hidden === false
      ? 'menu'
      : !document.querySelector('#garage') && document.querySelector('#load').hidden && 'drive',
  );
  return at.jsonValue();
};
const open = async (link) => {
  await p.goto(base + link);
  const at = await lands();
  console.log(at, link);
  return at;
};
try {
  assert.equal(await open('?track=coffs&start=high-side&weather=rain'), 'drive');
  assert.equal(params().get('vehicle'), 'shortie');
  assert.equal(params().get('start'), 'high-side');
  assert.equal(params().get('weather'), 'rain');

  // Main menu keeps the place, and a reload there stays in the menu.
  await p.keyboard.press('Escape');
  await p.click('#change-vehicle');
  await p.waitForSelector('#start-drive');
  assert.equal(params().get('start'), 'high-side');
  await p.reload();
  assert.equal(await lands(), 'menu');

  for (const link of ['?track=coffs', '?track=coffs&challenge=hutrun', '?track=coffs&room=links-check'])
    assert.equal(await open(link), 'menu');
  // Moab adds its climb to the address by itself. That alone is not a link to a place.
  assert.equal(await open('?track=moab'), 'menu');
  await p.reload();
  assert.equal(await lands(), 'menu');

  // The last truck driven on this device is the one that starts.
  await p.evaluate(() => localStorage.setItem('far-beyond-rig', 'jeep'));
  for (const link of ['?track=moab&obstacle=escalator', '?direction=reverse', '?start=climb']) {
    assert.equal(await open(link), 'drive');
    assert.equal(params().get('vehicle'), 'jeep');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
