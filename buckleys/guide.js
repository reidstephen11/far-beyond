import { metres } from '../challenges/height.js';
import { climbed, run } from './route.js';
import { yard } from './plan.js';

/** Looks back past the truck, over the hill below it. */
export function topView(cam, c) {
  cam.position.set(c.x + 6, c.y + 3.4, -c.s - 8);
  cam.lookAt(c.x - 3, c.y - 1, -c.s + 12);
}
export function guide(reset) {
  const get = (id) => document.getElementById(id),
    dialog = get('dialog');
  dialog.classList.add('ridge');
  get('load').textContent = 'Western Victoria  /  Buckley’s Hill';
  get('retry').title = 'Back to the yard';
  // How high each of the other drivers has been. They only send where they are.
  const others = new Map();
  let crew = [];
  const watch = (net) => {
    crew = (net?.peers() ?? [])
      .filter((p) => p.at && p.vehicle)
      .map((p) => {
        const high = Math.max(others.get(p.seat) ?? 0, climbed(p.at[0], -p.at[2]));
        others.set(p.seat, high);
        return [p.name || 'Driver ' + (p.seat + 1), high];
      })
      .sort((a, b) => b[1] - a[1]);
  };
  return {
    mission(c, net) {
      watch(net);
      const mine = c.s > 0 ? metres(climbed(c.x, c.s)) + ' up' : 'Take a run-up';
      const rivals = crew
        .slice(0, 3)
        .map(([name, high]) => name + ' ' + metres(high))
        .join(' · ');
      return net ? 'You ' + metres(c.high ?? 0) + (rivals ? ' · ' + rivals : '') : mine;
    },
    approachTip: (c) => (c.phase === 'ready' ? yard.hint : ''),
    dialog(c, paused) {
      const done = c.phase === 'finished';
      dialog.classList.toggle('arrival', done);
      dialog.querySelector(':scope > small').textContent = 'Western Victoria  /  Buckley’s Hill';
      get('title').textContent = done ? 'You beat Buckley’s' : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? 'Nobody was meant to get up here.'
        : paused
          ? run.tip
          : 'Your highest point was ' + metres(c.high ?? 0) + '.';
      get('again').textContent = done ? 'Drive again' : 'Have another go';
    },
  };
}
