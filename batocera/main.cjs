// The TV runs locally. A second listener opens on the LAN only when the player hosts a convoy.
const { app, BrowserWindow, ipcMain } = require('electron');
const { createServer } = require('node:http');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const root = path.join(__dirname, 'game');
// Keep the regular group's room on the TV, out of the public web build.
const roomFile = path.join(__dirname, 'crew.txt');
const crew = fs.existsSync(roomFile) ? fs.readFileSync(roomFile, 'utf8').trim() : '';
const port = 5197;
const local = 'http://127.0.0.1:' + port;
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain',
  '.html': 'text/html',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};
const tracks = [
  'glasshouse',
  'tasmania',
  'fraser',
  'coffs',
  'cape',
  'moab',
  'flinders',
  'smoko',
  'cruiser',
  'kimberley',
  'salt',
  'buckleys',
  'ridge',
];
let listener,
  shared,
  track = 'glasshouse';
function site(req, res) {
  const url = new URL(req.url, local);
  if (url.pathname === '/') {
    res.writeHead(302, { location: '/far-beyond/?room=convoy&track=' + track });
    res.end();
    return;
  }
  const name = url.pathname.replace(/^\/far-beyond\//, '') || 'index.html';
  const type = types[path.extname(name)];
  if (!type || !/^([a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_.-]+$/.test(name) || !fs.existsSync(path.join(root, name))) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', 'no-store');
  if (name === 'index.html') {
    res.end(
      fs
        .readFileSync(path.join(root, name), 'utf8')
        .replace(/<script id="vite-plugin-pwa:register-sw".*?<\/script>/, '')
        .replace(
          '<head>',
          req.socket.localAddress === '127.0.0.1'
            ? '<head><script>Object.defineProperty(window,"devicePixelRatio",{value:2/3})</script>'
            : '<head>',
        ),
    );
  } else fs.createReadStream(path.join(root, name)).pipe(res);
}
app.setPath('userData', process.env.FBD_SAVE_DIR || '/userdata/saves/ports/FarBeyondDriven');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app
  .whenReady()
  .then(async () => {
    const { attachRelay } = await import('./relay.mjs');
    const server = createServer(site);
    attachRelay(server);
    await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
    const win = new BrowserWindow({
      fullscreen: true,
      frame: false,
      show: !process.env.FBD_CHECK,
      backgroundColor: '#0e1917',
      webPreferences: {
        backgroundThrottling: false,
        preload: path.join(__dirname, 'preload.cjs'),
        additionalArguments:
          /^[a-zA-Z0-9_-]{1,32}$/.test(crew) && crew !== 'convoy' ? ['--crew=' + crew] : [],
      },
    });
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (e, url) => {
      if (!url.startsWith(local + '/far-beyond/')) e.preventDefault();
    });
    ipcMain.handle('convoy', async (event, choice) => {
      if (event.sender !== win.webContents) return '';
      if (!choice) {
        listener?.close();
        listener = shared = null;
        return '';
      }
      const climb = ['moab-hells-gate', 'moab-escalator'].includes(choice);
      track = climb ? 'moab&obstacle=' + choice.slice(5) : tracks.includes(choice) ? choice : 'ridge';
      if (shared) return shared;
      const ip = Object.values(os.networkInterfaces())
        .flat()
        .find(
          (i) =>
            !i.internal &&
            i.family === 'IPv4' &&
            /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
        )?.address;
      if (!ip) return '';
      const peers = createServer(site);
      peers.on('upgrade', (...args) => server.emit('upgrade', ...args));
      return new Promise((resolve) => {
        peers.once('error', () => resolve(''));
        peers.listen(port, ip, () => {
          listener = peers;
          shared = 'http://' + ip + ':' + port;
          resolve(shared);
        });
      });
    });
    ipcMain.on('quit', () => app.quit());
    let pending = false;
    win.webContents.on('before-input-event', (e, key) => {
      if (key.key !== 'F4') return;
      if (key.type === 'keyDown' && key.alt) pending = true;
      if (pending) {
        e.preventDefault();
        if (key.type === 'keyUp') app.quit();
      }
    });
    win.webContents.on('did-finish-load', () => win.webContents.insertCSS('*{cursor:none!important}'));
    win.webContents.on('console-message', (_e, d) => {
      if (d.level === 'error') console.error(d.message);
    });
    const checkTrack = process.env.FBD_CHECK && process.env.FBD_CHECK_TRACK;
    await win.loadURL(
      local +
        '/far-beyond/?track=' +
        (tracks.includes(checkTrack) ? checkTrack : 'glasshouse') +
        (process.env.FBD_CHECK ? '&intro=off' : ''),
    );
    if (process.env.FBD_CHECK) {
      const js = (code) => win.webContents.executeJavaScript(code);
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(1300);
      await js('document.getElementById("preview").decode()');
      console.log('Build', await js('document.getElementById("game-version").title'));
      console.log('Garage photo width', await js('document.getElementById("preview").naturalWidth'));
      console.log(
        'Garage',
        await js('document.title+" "+document.getElementById("start-drive").textContent'),
      );
      if (process.env.FBD_CHECK_HOST) {
        await js('document.querySelector("#convoy").click()');
        await wait(500);
        console.log('Hosting', await js('document.querySelector("#convoy").textContent'));
      }
      // A synthetic key press would unlock audio and hide a controller-only startup bug.
      await js(`{
        const pad = {
          buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
          axes: [0, 0, 0, 0],
        };
        navigator.getGamepads = () => [pad];
        window.press = (i, value) => { Object.assign(pad.buttons[i], { value, pressed: !!value }); };
        void 0;
      }`);
      await wait(200);
      if (process.env.FBD_CHECK_ONLINE) {
        await js('window.press(2,1)');
        await wait(180);
        await js('window.press(2,0)');
        await wait(180);
        console.log('Online mode', await js('document.querySelector("#crew")?.getAttribute("aria-pressed")'));
      }
      await js('window.press(0, 1)');
      for (let i = 0; i < 90; i++) {
        await wait(500);
        if (await js('document.getElementById("load").hidden && !!document.getElementById("game-canvas")'))
          break;
      }
      await js('window.press(0, 0); window.press(7, 1)');
      const start = Date.now();
      let audible = false;
      for (let i = 0; i < 45; i++) {
        await wait(100);
        if (!audible && win.webContents.isCurrentlyAudible()) {
          console.log('Controller audio detected after throttle (ms)', Date.now() - start);
          audible = true;
        }
      }
      await js('window.press(7, 0)');
      if (!audible) console.error('Controller drive produced no audible output');
      console.log(
        'Drive',
        await js('document.querySelector("#perf").textContent+" "+document.querySelector("#load").hidden'),
      );
      if (process.env.FBD_CHECK_HOST || process.env.FBD_CHECK_ONLINE) {
        await wait(12000);
        console.log(
          'Convoy',
          await js('document.querySelector("#online")?.textContent+" "+window.farBeyondOnline?.run().s'),
        );
      }
      console.log('Location', await js('document.querySelector(".mission strong")?.textContent'));
      const image = await win.webContents.capturePage(undefined, { stayHidden: true });
      fs.writeFileSync(process.env.FBD_CHECK, image.resize({ width: 840 }).toPNG());
      app.quit();
    }
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
app.on('window-all-closed', () => app.quit());
