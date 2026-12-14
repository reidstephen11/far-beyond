// A new version of the game, once it has downloaded, takes over at a safe moment: when the page
// opens or reloads, or before the drive has started. It never reloads the page mid-drive (v1.23).
// Without this a reload keeps the old version until every tab of the game is closed.
let busy = () => false;

/** Tell the updater when a reload would interrupt the player. */
export function holdUpdatesWhile(fn) {
  busy = fn;
}

export function takeUpdates() {
  const sw = navigator.serviceWorker;
  if (!sw || !import.meta.env.PROD) return;
  // The first visit has no old version to replace.
  const had = !!sw.controller;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    if (!had || reloading || busy()) return;
    reloading = true;
    location.reload();
  });
  const apply = (worker) => {
    if (had && !busy()) worker.postMessage({ type: 'SKIP_WAITING' });
  };
  sw.getRegistration().then((reg) => {
    if (!reg) return;
    if (reg.waiting) apply(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') apply(worker);
      });
    });
  });
}
