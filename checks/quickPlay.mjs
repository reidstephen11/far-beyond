import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const p = await browser.newPage({ hasTouch: true });
p.setDefaultTimeout(90000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const ready = async () => {
  await p.waitForSelector('.crawl-run strong');
  await p.waitForSelector('#load', { state: 'hidden' });
  const params = new URL(p.url()).searchParams;
  for (const key of ['vehicle', 'challenge', 'weather']) assert.ok(params.get(key), key);
  for (const key of ['quick', 'room', 'rig', 'start', 'trailer']) assert.ok(!params.has(key), key);
  console.log(await p.innerText('.crawl-run strong'), params.toString());
  return params.toString();
};
try {
  await p.goto(base + '?track=moab&obstacle=escalator&room=test');
  await p.waitForSelector('#quick-play');
  console.log(await p.textContent('#game-version'), await p.getAttribute('#game-version', 'title'));
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(180);
    for (const id of ['quick-play', 'start-drive']) {
      assert.ok(
        await p.locator('#' + id).evaluate((b) => {
          const box = b.getBoundingClientRect();
          return (
            b.scrollWidth <= b.clientWidth &&
            b.scrollHeight <= b.clientHeight &&
            document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') === b
          );
        }),
        id + ' at ' + width,
      );
    }
    if (process.env.CAPTURE) await p.screenshot({ path: process.env.CAPTURE + width + '.png' });
  }

  // In development exercise the draw without loading thousands of landscapes.
  if ((await p.textContent('#game-version')) === 'Local' && !process.env.BUILT) {
    const counts = await p.evaluate(async () => {
      const { quickPlayURL } = await import('./crossing/garage.js');
      let seed = 33;
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
      const keys = ['track', 'vehicle', 'challenge', 'weather', 'direction', 'obstacle', 'lookout'];
      const seen = keys.map(() => new Set());
      const pairs = new Set();
      for (let i = 0; i < 48000; i++) {
        const params = quickPlayURL(random).searchParams;
        const [track, vehicle, run, weather, direction, obstacle, lookout] = keys.map((key, j) => {
          const value = params.get(key);
          if (value) seen[j].add(value);
          return value;
        });
        if (
          !run ||
          !vehicle ||
          !weather ||
          params.has('room') ||
          !!obstacle !== (track === 'moab') ||
          !!lookout !== (track === 'glasshouse' && direction === 'reverse') ||
          (direction && direction !== 'reverse') ||
          (!track &&
            ['perentie', 'willys', 'rangie', 'bronco', 'bigbronco', 'f150', 'prado', 'xlt'].includes(
              vehicle,
            ) &&
            ['opendiffs', 'highrange'].includes(run))
        )
          throw Error(params.toString());
        pairs.add([track, vehicle, run, direction].join('/'));
      }
      return [...seen.map((set) => set.size), pairs.size];
    });
    // Flinders Ranges, Lake Reckoning and Buckley’s Hill are open and have no direction. The hill has five runs. Wire Ridge and forward are represented by omitted parameters.
    assert.deepEqual(counts, [11, 15, 11, 5, 1, 2, 3, (9 * 15 * 11 - 16) * 2 + 2 * 15 * 11 + 15 * 5]);
    console.log('All eligible truck, track, challenge and direction combinations drawn.');
  }

  await p.tap('#garage-settings');
  await p.tap('[data-difficulty=realistic]');
  await p.tap('#preferences-done');
  await p.tap('#quick-play');
  const draw = await ready();
  await p.keyboard.press('Escape');
  await p.waitForSelector('#challenge-note');
  assert.match(await p.innerText('#challenge-note'), /^Realistic/);
  await p.click('#again');
  await p.waitForSelector('#dialog', { state: 'hidden' });
  assert.equal(await ready(), draw);
  await p.keyboard.press('Escape');
  await p.click('#change-vehicle');
  await p.waitForSelector('#quick-play');
  assert.equal(await p.innerText('#garage-difficulty'), 'Realistic');
  await p.goto(base + '?quick=1&start=climb&trailer=boat');
  await ready();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
