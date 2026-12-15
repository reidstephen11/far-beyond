import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// Produce a single local page. No web server, game updater, account or Internet connection required.
const island = process.argv.includes('--fraser');
const label = island ? 'Fraser Island' : 'Blackwater Track';
const data = async (path, type) => 'data:' + type + ';base64,' + (await readFile(path)).toString('base64');
const truck = await data('public/models/fj40.glb', 'model/gltf-binary');
const icon = await data('public/pwa-192x192.png', 'image/png');
const result = await build({
  configFile: false,
  base: './',
  mode: island ? 'fraser' : 'tasmania',
  publicDir: false,
  define: {
    __BUILD_LABEL__: JSON.stringify(island ? label : 'Tasmania · Blackwater Track'),
    __GAME_VERSION__: JSON.stringify(island ? 'K’gari' : 'Blackwater'),
  },
  build: {
    target: 'es2022',
    write: false,
    assetsInlineLimit: 10000000,
    cssCodeSplit: false,
    modulePreload: false,
    chunkSizeWarningLimit: 12000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
  plugins: [
    {
      name: 'track-offline',
      enforce: 'pre',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          return html
            .replace(/<link rel="(apple-touch-icon|icon)"[^>]*>/g, '')
            .replaceAll('Wire Ridge', island ? label : 'Tasmania')
            .replace('<div id="load">Far Beyond Driven', '<div id="load">' + label)
            .replace(/<nav class="tracks"[\s\S]*?<\/nav>/, '<nav class="tracks"></nav>');
        },
      },
      transform(code, id) {
        if (id.endsWith('/fj40Glb.ts'))
          return code.replace('`${import.meta.env.BASE_URL}models/fj40.glb`', JSON.stringify(truck));
      },
    },
  ],
});
const out = result.output;
const worklet = out.find((f) => f.fileName.includes('engineWorklet-'));
const soundUrl = 'data:text/javascript;base64,' + Buffer.from(worklet.source).toString('base64');
const js = out
  .find((f) => f.type === 'chunk')
  .code.replace(JSON.stringify(worklet.fileName.split('/').at(-1)), JSON.stringify(soundUrl));
if (!js.includes(soundUrl)) throw Error('Missing embedded engine sound');
const css = out.find((f) => f.fileName.endsWith('.css')).source;
const html = out
  .find((f) => f.fileName === 'index.html')
  .source.replace(/<script type="module"[^>]*><\/script>/g, '')
  .replace(/<link rel="stylesheet"[^>]*>/g, '')
  .replace('</head>', () => '<link rel="icon" href="' + icon + '"><style>' + css + '</style></head>')
  .replace(
    '</body>',
    () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script></body>',
  );
if (!js.includes('data:model/gltf-binary') || !js.includes('data:image/jpeg') || !css.includes('data:font/'))
  throw Error('Missing embedded asset');
const target = resolve(
  process.argv.slice(2).find((a) => a !== '--fraser') || (island ? 'Fraser-Island.html' : 'Blackwater.html'),
);
await writeFile(target, html);
console.log(target, Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
