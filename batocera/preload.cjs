const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tvConvoy', {
  crew: process.argv.find((arg) => arg.startsWith('--crew='))?.slice(7),
  host: (track) => ipcRenderer.invoke('convoy', track),
});
let since = 0;
setInterval(() => {
  const held = Array.from(navigator.getGamepads()).some(
    (p) => p?.buttons[8]?.pressed && p.buttons[9]?.pressed,
  );
  if (!held) since = 0;
  else if (!since) since = Date.now();
  else if (Date.now() - since > 1500) ipcRenderer.send('quit');
}, 100);
