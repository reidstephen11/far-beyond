// Use Vite's local game and local relay. The two drivers use separate browser profiles.
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const errors = [];
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const page = async () => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.setDefaultTimeout(90000);
  p.on('pageerror', (e) => errors.push(e.message));
  return p;
};
const params = (p) => new URL(p.url()).searchParams;
async function pickTrack(p, id, name, climb) {
  await p.click('#track');
  await p.click('#' + id);
  await p.click('#select-track');
  if (climb) {
    await p.click('#' + climb);
    await p
      .locator('#track small')
      .filter({ hasText: climb === 'escalator' ? 'Escalator' : 'Gate' })
      .waitFor();
    assert.equal(params(p).get('obstacle'), climb);
  }
  await p.locator('#track strong').filter({ hasText: name }).waitFor();
  assert.match(await p.textContent('#vehicle'), /Wrangler/);
  assert.equal(params(p).get('challenge'), 'hutrun');
}
try {
  const a = await page();
  // Intercept only this test tab's copy button, leaving the computer clipboard alone.
  await a.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (link) => {
          window.invite = link;
        },
      },
    }),
  );
  await a.goto(base);
  await a.waitForSelector('#setup');
  assert.deepEqual(await a.locator('#setup b').allTextContents(), [
    'Drive mode',
    'Vehicle',
    'Customise',
    'Track',
    'Weather',
  ]);
  await a.click('#vehicle');
  await a.click('#fleet button[aria-label="Jeep Wrangler TJ"]');
  await a.click('#drive-mode');
  await a.click('#challenge');
  await a.click('[data-run=hutrun]');
  for (const [id, track, name, climb] of [
    ['tas', 'Tasmania', 'Lighthouse run'],
    ['fraser', 'Fraser Island', 'Beach run'],
    ['coffs', 'Coffs Harbour', 'Spur run'],
    ['cape', 'Cape York', 'Telegraph run'],
    ['moab', 'Moab', 'Hell’s Gate', 'hells-gate'],
    ['moab', 'Moab', 'The Escalator', 'escalator'],
    ['flinders', 'Flinders Ranges', 'Five flags'],
    ['smoko', 'Smoko Spur', 'Tower run'],
    ['cruiser', 'Cruiser Park', 'Telecom run'],
    ['salt', 'Lake Reckoning', 'Salt run'],
    ['kimberley', 'The Kimberley', 'River run'],
    ['glass', 'Glasshouse', 'Lookout run'],
  ]) {
    // The Kimberley is off the menu. A link still opens it.
    if (id === 'kimberley') await a.goto(base + '?track=kimberley&rig=jeep&challenge=hutrun');
    else await pickTrack(a, id, track, climb);
    assert.match(await a.textContent('#drive-mode'), new RegExp(name));
    await a.click('#start-drive');
    await a.waitForSelector('.run-tip');
    assert.equal(await a.textContent('.crawl-run strong'), name);
    assert.equal(params(a).get('vehicle'), 'jeep');
    assert.ok(!/\b(river|hut)\b/i.test(await a.textContent('.run-tip')));
    const goal = await a.evaluate(async (id) => {
      const { ground } = await import('./crossing/drive.js');
      const path = { tas: 'tasmania', glass: 'glasshouse', fraser: 'fraser', coffs: 'coffs' }[id];
      const route = ['cape', 'moab', 'flinders', 'smoko', 'cruiser', 'salt', 'kimberley'].includes(id)
        ? (await import('./expeditions/route.js')).expedition
        : await import('./' + path + '/route.js');
      if (id === 'flinders') {
        // Any five flags count. Reach four by moving the truck, drive off, and go back to camp.
        const c = window.farBeyondRun();
        c.found = 31;
        c.vehicle.teleport({ x: 0, y: ground(0, 0) + 0.74, z: 0, headingDeg: 0 });
        return { found: c.found };
      }
      if (id === 'salt' || id === 'kimberley') {
        // Any three finds count, and then the far camp.
        const c = window.farBeyondRun(),
          { range } = route;
        c.found = 14;
        c.vehicle.teleport({ x: range.x, y: ground(range.x, range.s) + 0.74, z: -range.s, headingDeg: 270 });
        return { found: c.found };
      }
      const s = id === 'glass' ? route.ends[2] + 0.05 : route.end + (id === 'tas' ? 0 : 0.1);
      const x = route.line(s, 2);
      const c = window.farBeyondRun();
      if (id === 'moab') {
        // The climb only counts if the truck has been through each notch.
        const { features } = await import('./expeditions/moab.js');
        c.phase = 'driving';
        for (const at of features) {
          const across = route.line(at);
          for (let i = 0; i < 6; i++) {
            c.vehicle.teleport({ x: across, y: ground(across, at) + 0.74, z: -at, headingDeg: 0 });
            await new Promise((r) => setTimeout(r, 60));
          }
        }
      }
      c.vehicle.teleport({ x, y: ground(x, s) + 0.74, z: -s, headingDeg: 0 });
      return { s, x };
    }, id);
    await a.keyboard.down('w');
    await a.waitForFunction(() => window.farBeyondRun().phase === 'finished', null, { timeout: 15000 });
    await a.keyboard.up('w');
    assert.match(
      await a.textContent('#title'),
      {
        cape: /Nolan’s camp/,
        moab: climb === 'escalator' ? /Escalator rim/ : /Gate rim/,
        coffs: /Pacific Lookout/,
        tas: /Breaker Head/,
        flinders: /Back at camp/,
        smoko: /Smoko Tower/,
        cruiser: /Telecom Hill/,
        salt: /Far Camp/,
        kimberley: /Range Camp/,
        fraser: /Seventy Five Mile Beach/,
        glass: /Fern Hollow/,
      }[id],
    );
    assert.match(await a.textContent('#challenge-note'), /First best/);
    console.log(track, name, 'finish screen and score', goal);
    await a.click('#again');
    await a.waitForFunction(() => window.farBeyondRun().phase === 'ready');
    assert.equal(await a.evaluate(() => window.farBeyondRun().retryAt), 10);
    await a.keyboard.press('Escape');
    await a.click('#change-vehicle');
    await a.waitForSelector('#setup');
  }
  await a.click('#drive-mode');
  await a.click('#multiplayer');
  const code = await a.inputValue('#room-name');
  await a.click('#new-code');
  assert.notEqual(await a.inputValue('#room-name'), code);
  await a.fill('#room-name', 'test-room_7');
  await a.click('#copy-room');
  const link = await a.evaluate(() => window.invite);
  assert.equal(new URL(link).searchParams.get('room'), 'test-room_7');
  assert.equal(new URL(link).searchParams.get('track'), 'glasshouse');
  assert.ok(!link.includes('vehicle') && !link.includes('challenge'));
  await a.click('#use-room');
  assert.equal(params(a).get('room'), 'test-room_7');
  assert.equal(params(a).get('challenge'), null);
  const b = await page();
  await b.goto(link);
  await b.waitForSelector('#setup');
  assert.match(await b.textContent('#drive-mode'), /Multiplayer/);
  await Promise.all([a.click('#start-drive'), b.click('#start-drive')]);
  for (const p of [a, b]) {
    await p.waitForFunction(() => document.querySelector('#online')?.textContent.includes('2 driving'));
    assert.equal(await p.locator('.crawl-run').isVisible(), false);
  }
  console.log('Both drivers joined via the local invite and see each other.');
  await a.keyboard.press('Escape');
  await a.click('#change-vehicle');
  await a.click('#drive-mode');
  await a.click('#free-play');
  assert.equal(params(a).get('room'), null);
  assert.match(await a.textContent('#drive-mode'), /Free play/);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
