// Run after npm run build. Serve consecutive releases to the same installed game.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium, webkit } from '@playwright/test';

const files = new Map();
for (const entry of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = entry.parentPath + '/' + entry.name;
  files.set(file.slice('dist/'.length), readFileSync(file));
}
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
let release = 1;
let download;
const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice('/far-beyond/'.length) || 'index.html';
  let data = files.get(name);
  if (!data) return res.writeHead(404).end();
  // Change the cached HTML and its matching revision without rebuilding the whole game.
  if (name === 'index.html') {
    if (download) await download.promise;
    data = data.toString().replace('<html ', `<html data-release="${release}" `);
  }
  if (name === 'sw.js')
    data = data.toString().replace('index.html",revision:"', `index.html",revision:"test-${release}-`);
  res.writeHead(200, {
    'Content-Type': types[extname(name)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  res.end(data);
});
const browser = process.env.WEBKIT ? await webkit.launch() : await chromium.launch({ channel: 'chrome' });
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const menu = async () => {
    await page.waitForSelector(`html[data-release="${release}"] #game-version`, { timeout: 10000 });
    await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated');
    await page.waitForLoadState('load');
    console.log('Installed release', release);
  };
  await page.goto(`http://127.0.0.1:${server.address().port}/far-beyond/?track=glasshouse`);
  await menu();
  await page.evaluate(() => localStorage.setItem('far-beyond-rig', 'willys'));
  release++;
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await menu();
  assert.match(await page.locator('#vehicle strong').textContent(), /Willys/);
  release++;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await menu();

  // Left open and untouched, the menu finds a release by itself within about a minute.
  release++;
  await page.waitForSelector(`html[data-release="${release}"]`, { state: 'attached', timeout: 80000 });
  await menu();

  // A second refresh mid-download must not strand the completed update until all tabs close.
  release++;
  download = Promise.withResolvers();
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await reg.update();
  });
  await page.reload({ timeout: 10000 });
  await page.waitForSelector('#game-version');
  assert.equal(
    await page.evaluate(async () => (await navigator.serviceWorker.ready).installing?.state),
    'installing',
  );
  download.resolve();
  await menu();
  assert.equal(await page.evaluate(() => localStorage.getItem('far-beyond-rig')), 'willys');
  assert.equal(new URL(page.url()).searchParams.get('track'), 'glasshouse');

  // A link to a track this copy has never heard of waits for the newer game, with the link kept.
  // Naming a truck would otherwise start a Wire Ridge drive before the update arrives.
  release++;
  await page.goto(page.url().split('?')[0] + '?track=not-known-yet&vehicle=jeep', { waitUntil: 'commit' });
  await page.waitForSelector(`html[data-release="${release}"]`, { state: 'attached', timeout: 20000 });
  assert.equal(new URL(page.url()).searchParams.get('track'), 'not-known-yet');
  console.log('An unknown track waited for release', release);
} finally {
  download?.resolve();
  await browser.close();
  server.close();
}
