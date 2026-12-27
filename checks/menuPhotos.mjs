// The menu's pictures: every track has a background for repainted vehicles and a place noted for each
// vehicle's photo, and on an upright phone the vehicle shows above the first menu row.
//   URL=http://127.0.0.1:5173/far-beyond/ node checks/menuPhotos.mjs
//   CHROMIUM=/path/to/chromium uses that browser. TRACK and VEHICLE check just one.
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { places } from '../crossing/menuPlaces.js';
import { spots } from '../crossing/photoFrame.js';

const slugs = { glass: 'glasshouse', tas: 'tasmania' };
const folders = { wire: 'public/garage', tas: 'tasmania/garage', fraser: 'fraser/garage' };
for (const [track, vehicles] of Object.entries(spots)) {
  assert.ok(existsSync(`public/garage/places/${places[track]?.picture}.webp`), track + ' has a background');
  const folder = folders[track] ?? 'public/garage/' + (slugs[track] ?? track);
  const photos = readdirSync(folder).filter((f) => f.endsWith('.webp') && f !== 'australia.webp');
  for (const f of photos)
    assert.ok(vehicles[f.slice(0, -5)], `${f} on ${track} has no place in photoFrame.js`);
}
assert.deepEqual(Object.keys(places).sort(), Object.keys(spots).sort());

const url = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch(
  process.env.CHROMIUM
    ? { executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] }
    : { channel: 'chrome' },
);
try {
  const page = await browser.newPage({ viewport: { width: 412, height: 924 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let count = 0;
  for (const track of process.env.TRACK ? [process.env.TRACK] : Object.keys(spots)) {
    for (const id of process.env.VEHICLE ? [process.env.VEHICLE] : ['prado', 'jeep', 'rodeo', 'willys']) {
      await page.goto(`${url}?intro=off&track=${slugs[track] ?? track}&rig=${id}`);
      await page.waitForSelector('#customise');
      const seen = await page.evaluate(([x0, x1, , y1]) => {
        const photo = document.getElementById('preview').getBoundingClientRect();
        const row = document.getElementById('setup').getBoundingClientRect().top;
        const at = (x) => photo.left + (photo.width * x) / 100;
        return { left: at(x0), right: at(x1), wheels: photo.top + (photo.height * y1) / 100, row };
      }, spots[track][id]);
      const where = `${id} on ${track}: ${JSON.stringify(seen)}`;
      assert.ok(seen.wheels <= seen.row + 1, 'The menu covers the ' + where);
      assert.ok(seen.left >= -8 && seen.right <= 420, 'The screen cuts off the ' + where);
      count++;
    }
    // A chosen colour stands in the track's own scenery.
    await page.goto(`${url}?intro=off&track=${slugs[track] ?? track}&rig=bronco&paint=blue`);
    await page.waitForSelector('.photo.painted', { timeout: 60000 });
    const scenery = await page.evaluate(() => {
      const picture = document.getElementById('paint-place');
      const [a, b] = [picture, picture.parentElement].map((e) => e.getBoundingClientRect());
      const covers =
        a.left <= b.left + 1 && a.top <= b.top + 1 && a.right >= b.right - 1 && a.bottom >= b.bottom - 1;
      return covers && picture.naturalWidth && getComputedStyle(picture).visibility;
    });
    assert.equal(scenery, 'visible', track + ' shows its scenery behind a repainted vehicle');
  }
  assert.deepEqual(errors, []);
  console.log(`${count} photos sit clear of the phone menu, and every track's background shows`);
} finally {
  await browser.close();
}
