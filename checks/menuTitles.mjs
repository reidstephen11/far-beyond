import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

// Every vehicle name must sit on one line, with its label and engine inside the row's border.
const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chrome' }),
  args: ['--mute-audio'],
});
try {
  const check = async ([width, height]) => {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.waitForSelector('#setup button', { timeout: 90000 });
    await page.evaluate(() => document.fonts.ready);
    const count = await page.locator('#fleet button').count();
    assert.ok(count > 0);
    for (let i = 0; i < count; i++) {
      await page.click('#vehicle');
      await page.locator('#fleet button').nth(i).click();
      if (await page.isHidden('#setup')) await page.click('#back');
      await page.waitForSelector('#vehicle');
      // The rows are fitted when they come back into view, in the next frame.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const rows = await page.$$eval('#setup button:not([hidden])', (buttons) =>
        buttons.map((b) => {
          const box = b.getBoundingClientRect(),
            strong = b.querySelector('strong'),
            text = document.createRange();
          text.selectNodeContents(strong);
          return {
            name: strong.textContent,
            size: parseFloat(getComputedStyle(strong).fontSize),
            lines: text.getClientRects().length,
            wide: strong.scrollWidth - strong.clientWidth,
            // The rows and the Drive button below them share a right edge.
            edge: Math.abs(box.right - document.querySelector('#start-drive').getBoundingClientRect().right),
            spill: Math.max(
              ...[...b.querySelectorAll('b, strong, small')].flatMap((el) => {
                const r = el.getBoundingClientRect();
                return [box.top - r.top, r.bottom - box.bottom];
              }),
            ),
          };
        }),
      );
      for (const r of rows) {
        const where = `${r.name} at ${width}×${height}: ${JSON.stringify(r)}`;
        assert.equal(r.lines, 1, where);
        assert.ok(r.wide <= 0, where);
        assert.ok(r.edge < 1, where);
        assert.ok(r.spill <= 0.5, where);
        assert.ok(r.size >= 14, where);
      }
      const { name, size } = rows.find((r, n) => n === 1);
      console.log(`${width}×${height}  ${name}  ${size}px`);
      if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/${width}-${i}.png` });
    }
    assert.deepEqual(errors, []);
    await page.close();
  };
  const sizes = [
    [320, 568],
    [360, 800],
    [390, 844],
    [432, 908],
    [844, 390],
    [1280, 720],
  ];
  for (let i = 0; i < sizes.length; i += 3) await Promise.all(sizes.slice(i, i + 3).map(check));
  console.log('Menu titles OK');
} finally {
  await browser.close();
}
