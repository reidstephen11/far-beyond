import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig, type Plugin } from 'vite';
import { relayPlugin } from './net/relay.mjs';

/** Keep the game, asset URLs and offline cache under the same Pages path. */
const PAGES_BASE = '/far-beyond/';
// The menu's own dark (--dark in garage.css). Android paints it behind its status and navigation bars.
const THEME_COLOR = '#12100f';
const BACKGROUND_COLOR = '#12100f';

// Short commit and UTC build time, shown when hovering the version number
// so a tester can tell exactly which build GitHub Pages is serving.
function buildLabel(): string {
  let commit = process.env.GITHUB_SHA?.slice(0, 7);
  if (!commit) {
    try {
      commit = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    } catch {
      commit = 'local';
    }
  }
  const time = new Date().toISOString().slice(0, 16).replace('T', ' ');
  return `${commit} · ${time} UTC`;
}

/**
 * The published version, such as v0.185.1. The last number goes up with each change that goes live.
 * A new feature raises "version" in package.json (to 0.186.0), and the count carries on from there.
 */
function gameVersion(): string {
  // Local builds have no number of their own.
  if (!process.env.GITHUB_RUN_NUMBER) return 'Local';
  const git = (args: string) => execSync(`git ${args}`, { encoding: 'utf8' }).trim();
  if (git('rev-parse --is-shallow-repository') === 'true')
    throw new Error('The version number counts commits: check out the full history (fetch-depth: 0)');
  const [major, minor, patch] = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).version.split('.');
  const raised = git(`log -1 --first-parent --format=%H -G'^  "version":' -- package.json`);
  const changes = Number(git(`rev-list --count --first-parent ${raised}..HEAD`));
  return `v${major}.${minor}.${Number(patch) + changes}`;
}

/** The plugin appends the manifest after Workbox transforms, so it misses the Pages prefix. */
function dropUnprefixedManifestEntry(): Plugin {
  return {
    name: 'pwa-drop-unprefixed-manifest',
    apply: 'build',
    closeBundle: {
      sequential: true,
      order: 'post',
      handler() {
        const swPath = resolve('dist/sw.js');
        if (!existsSync(swPath)) return;
        const source = readFileSync(swPath, 'utf8');
        const next = source.replace(/,\{url:"manifest\.webmanifest",revision:"[a-f0-9]+"\}/g, '');
        if (next !== source) writeFileSync(swPath, next);
      },
    },
  };
}

/**
 * Rapier's compat package inlines its 3 MB WebAssembly as 4.1 MB of base64 inside the game's
 * script, which the browser must download, parse and decode before it can compile any of it.
 * The same package also ships the binary itself, and its init accepts a URL (fetched and
 * compiled while it streams). For the browser build only, swap the inlined bytes for the
 * file's URL, so Vite emits the .wasm as its own asset. Node (unit tests, scripts) keeps the
 * package as it is (v1.46).
 */
function rapierWasmAsFile(): Plugin {
  const inlined = /[A-Za-z_$][\w$]*\.toByteArray\("AGFzbQ[A-Za-z0-9+/=]*"\)\.buffer/;
  return {
    name: 'rapier-wasm-as-file',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!/@dimforge[\\/]rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/.test(id)) return null;
      const next = code.replace(inlined, '__rapierWasmUrl');
      // A new Rapier that loads differently must not ship the base64 again unnoticed.
      if (next === code) this.error("Rapier's inlined WebAssembly was not found: check rapierWasmAsFile()");
      return { code: `import __rapierWasmUrl from './rapier_wasm3d_bg.wasm?url';\n${next}`, map: null };
    },
  };
}

// Relative base so the build works under the GitHub Pages project URL
// (/far-beyond/) and from any other static host or sub-folder.
export default defineConfig({
  base: PAGES_BASE,
  define: {
    __BUILD_LABEL__: JSON.stringify(buildLabel()),
    __GAME_VERSION__: JSON.stringify(gameVersion()),
  },
  plugins: [
    rapierWasmAsFile(),
    // Online test: drivers in the same ?room= see each other (net/relay.mjs).
    relayPlugin(),
    VitePWA({
      // Let the next build take over when players close the old tabs,
      // instead of reloading the page while someone is driving (v1.23).
      registerType: 'prompt',
      // Only register under the Far Beyond Driven Pages path.
      injectRegister: 'script',
      base: PAGES_BASE,
      scope: PAGES_BASE,
      // globPatterns already picks up public icons; extra includes were stored without the Pages prefix.
      includeManifestIcons: false,
      manifest: {
        id: PAGES_BASE,
        name: 'Far Beyond Driven',
        short_name: 'Far Beyond Driven',
        description: 'Take the old line from Paperbark Crossing to Wire Ridge.',
        start_url: PAGES_BASE,
        scope: PAGES_BASE,
        display: 'standalone',
        lang: 'en',
        theme_color: THEME_COLOR,
        background_color: BACKGROUND_COLOR,
        icons: [
          {
            src: `${PAGES_BASE}pwa-192x192.png`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${PAGES_BASE}pwa-512x512.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `${PAGES_BASE}pwa-512x512-maskable.png`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        // wasm: Rapier's physics engine, a file of its own since v1.46 (about 3 MB, under the limit below).
        // Every browser that can save the game for offline play reads woff2, so leave out the old woff copies.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,jpg,webmanifest,wasm,glb,woff2,txt,mp3}'],
        cacheId: 'far-beyond',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        navigateFallback: `${PAGES_BASE}index.html`,
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // Vite already hashes files under assets/; a Workbox query string can break large ones.
        dontCacheBustURLsMatching: /\/assets\//,
        // Keep precached files under the Pages path, including the offline fallback.
        modifyURLPrefix: { '': PAGES_BASE },
        manifestTransforms: [
          async (entries) => ({
            manifest: entries.map((entry) => ({
              ...entry,
              url: entry.url.startsWith(PAGES_BASE)
                ? entry.url
                : `${PAGES_BASE}${entry.url.replace(/^\.?\//, '')}`,
            })),
          }),
        ],
      },
    }),
    dropUnprefixedManifestEntry(),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      output: {
        // The 3D and physics libraries rarely change. In a file of their own, players keep their
        // copy when the game updates instead of downloading it again with every release.
        manualChunks: (id) => (/node_modules[\\/](three|@dimforge)[\\/]/.test(id) ? 'engine' : undefined),
      },
    },
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
