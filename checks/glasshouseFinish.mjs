// Each Glasshouse lookout ends the drive, in free play and in a room. Keep driving carries on from there.
// Needs Vite running. URL picks another address, ONLY one of the three ways to play (0, 1 or 2) and
// CLOUD=1 suits a machine without a graphics card.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch(
  process.env.CLOUD
    ? { executablePath: '/opt/pw-browsers/chromium' }
    : { channel: 'chrome', args: ['--mute-audio', '--enable-gpu', '--use-angle=metal'] },
);
const errors = [];
const goals = [
  [0, 'West Bluff'],
  [1, 'The Saddle'],
  [2, 'Fern Hollow'],
];
async function open(query) {
  const p = await browser.newPage({ viewport: { width: 844, height: 390 } });
  p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errors.push(e.message));
  // Without a graphics card, skip the drawing so the game runs at normal speed.
  if (process.env.CLOUD)
    await p.addInitScript(() => {
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear'])
        WebGL2RenderingContext.prototype[k] = () => {};
    });
  await p.goto(base + '?track=glasshouse&vehicle=shortie' + query);
  // Some links open the menu first and some go straight to the drive.
  await p.waitForFunction(() => {
    if (window.farBeyondRun && document.querySelector('#load').hidden) return true;
    const start = document.querySelector('#start-drive');
    if (start?.offsetWidth) start.click();
    return false;
  });
  return p;
}
const phase = (p, want) => p.waitForFunction((want) => window.farBeyondRun().phase === want, want);
/** Put the truck in the last clearing, a few metres short of the lookout, and drive in. */
async function arrive(p, b) {
  await p.evaluate(async (b) => {
    const { ends, line, height } = await import('./glasshouse/route.js');
    const s = ends[b] - 4,
      x = line(s, b);
    window.farBeyondRun().vehicle.teleport({ x, y: height(x, s) + 0.74, z: -s, headingDeg: 0 });
  }, b);
  await p.keyboard.down('w');
  await phase(p, 'finished');
  await p.keyboard.up('w');
}
try {
  for (const [query, name] of [
    ['', 'Free play'],
    ['&room=finish-' + Date.now(), 'Multiplayer'],
    ['&challenge=hutrun', 'Lookout run'],
  ].filter((_, i) => !process.env.ONLY || i === Number(process.env.ONLY))) {
    const p = await open(query);
    const onward = p.getByRole('button', { name: 'Keep driving' });
    for (const [b, goal] of goals) {
      await arrive(p, b);
      assert.equal(await p.textContent('#title'), goal);
      assert.equal(await p.isVisible('#dialog'), true);
      console.log(name, '·', await p.textContent('#summary'));
      if (process.env.SHOT && !query && !b) await p.screenshot({ path: process.env.SHOT });
      if (name === 'Lookout run') assert.equal(await onward.isVisible(), false);
      else {
        // Carry on, and the same lookout doesn't end the drive a second time.
        await onward.click();
        await phase(p, 'driving');
        assert.equal(await p.isVisible('#dialog'), false);
        await p.waitForTimeout(700);
        assert.equal(await p.evaluate(() => window.farBeyondRun().phase), 'driving');
        // The next lookout still counts in the same drive.
        await arrive(p, (b + 1) % 3);
        assert.equal(await p.textContent('#title'), goals[(b + 1) % 3][1]);
      }
      await p.click('#again');
      await phase(p, 'ready');
      assert.ok((await p.evaluate(() => window.farBeyondRun().s)) < 15);
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log('All three lookouts finish the drive.');
} finally {
  await browser.close();
}
