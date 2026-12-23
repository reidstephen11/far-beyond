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
  // The first download attaches to the open page. Only a replacement needs a reload.
  let controller = sw.controller;
  let reloading = false;
  sw.addEventListener('controllerchange', () => {
    const previous = controller;
    controller = sw.controller;
    if (!previous || !controller || previous === controller) return;
    // WebKit can switch controllers before the new offline copy is ready to serve the page.
    const reload = () => {
      if (controller?.state !== 'activated' || reloading || busy()) return;
      reloading = true;
      location.reload();
    };
    if (controller.state === 'activating') controller.addEventListener('statechange', reload, { once: true });
    else reload();
  });
  // On a first visit the browser registers the game after the menu has loaded.
  sw.ready.then((reg) => {
    const apply = (worker) => {
      if (sw.controller && !busy()) worker.postMessage({ type: 'SKIP_WAITING' });
    };
    const watchDownload = () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed') apply(worker);
      });
    };
    reg.addEventListener('updatefound', watchDownload);
    watchDownload(); // Refreshing during a download can miss updatefound.
    if (reg.waiting) apply(reg.waiting);

    // Phones often resume the same page for days without loading it again.
    const check = () => {
      if (document.hidden || busy() || reloading || reg.installing) return;
      if (reg.waiting) return apply(reg.waiting);
      if (navigator.onLine) reg.update().catch(() => {}); // Retry on the next return or reconnect.
    };
    // The main menu keeps looking while it's left open. Only the menu: a headset drive isn't busy().
    setInterval(() => {
      const menu = document.getElementById('garage');
      if (menu && !menu.hidden && !menu.inert) check();
    }, 60000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    window.addEventListener('pageshow', (event) => {
      if (event.persisted) check();
    });
  });
}

/** Wait for a newer game to download and reload the page. Returns if there isn't one. */
export async function newerGame() {
  const sw = navigator.serviceWorker;
  if (!import.meta.env.PROD || !sw?.controller) return;
  try {
    const reg = await sw.ready;
    await reg.update();
    const worker = reg.installing ?? reg.waiting;
    if (!worker) return;
    // takeUpdates() reloads the page once this copy is in charge. A failed download carries on.
    await new Promise((done) => {
      worker.addEventListener('statechange', () => worker.state === 'redundant' && done());
      setTimeout(done, 120000);
    });
  } catch {
    // Offline: play the copy that is here.
  }
}
