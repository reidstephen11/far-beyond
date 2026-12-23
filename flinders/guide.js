import './map.css';
import { camp, areas, places, target, visited, height, nearest, reach, waterAt } from './route.js';
import { creekLine } from './terrain.js';
import { roads } from './plan.js';
import { curve } from './curve.js';

const { hypot, round, max, min, PI } = Math;
/** Looks back over the truck to the ranges once a timed run is over. */
export function campView(cam, c) {
  cam.position.set(c.x - 6, c.y + 2.6, -c.s + 7);
  cam.lookAt(c.x + 4, c.y + 2.2, -c.s - 8);
}
const away = (c, p) => hypot(c.x - p.x, c.s - p.s);
const toFlag = (c, a) => hypot(c.x - a.flag[0], c.s - a.flag[1]);
const found = (c, a) => !!((c.found ?? 0) & (1 << areas.indexOf(a)));
/** The area a truck is in: anywhere between its start and a little past its flag. */
function here(c) {
  return areas.find((a) => {
    const dx = a.flag[0] - a.x,
      ds = a.flag[1] - a.s,
      l = dx * dx + ds * ds;
    const t = min(1, max(0, ((c.x - a.x) * dx + (c.s - a.s) * ds) / l));
    return hypot(c.x - a.x - t * dx, c.s - a.s - t * ds) < 17;
  });
}
/** Flags still to reach, for the compass. */
export function marks(c) {
  return areas
    .filter((a) => !found(c, a))
    .map((a) => ({ id: a.id, name: a.name, kind: 'viewpoint', x: a.flag[0], z: -a.flag[1], radius: 5 }));
}

const SIZE = reach + 14;
/** A small shaded picture of the ground, made the first time the map opens. */
function relief() {
  const n = 320,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d'),
    data = g.createImageData(n, n),
    step = (2 * SIZE) / n;
  const h = new Float32Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) h[j * n + i] = height(i * step - SIZE, SIZE - j * step);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        r = hypot(i - n / 2, j - n / 2) / (n / 2);
      const dx = h[j * n + min(n - 1, i + 1)] - h[j * n + max(0, i - 1)],
        dy = h[min(n - 1, j + 1) * n + i] - h[max(0, j - 1) * n + i];
      const light = max(0.35, min(1.4, 1 + (0.34 * (dx + dy)) / step));
      const high = min(1, max(0, (h[k] - 3) / 32));
      const wet = waterAt(i * step - SIZE, SIZE - j * step) != null;
      const c = wet ? [92, 128, 126] : [203 - 40 * high, 154 - 56 * high, 104 - 34 * high];
      data.data.set([c[0] * light, c[1] * light, c[2] * light, 255 * min(1, max(0, (1.02 - r) * 14))], 4 * k);
    }
  g.putImageData(data, 0, 0);
  return canvas.toDataURL();
}

export function guide(reset, travel) {
  const get = (id) => document.getElementById(id),
    dialog = get('dialog');
  dialog.classList.add('ridge');
  get('load').textContent = 'Flinders Ranges  /  Quandong Station';
  get('retry').title = 'Retry this area';
  const button = (text, act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = act;
    return b;
  };
  const open = button('Map', () => show(true));
  open.id = 'open-map';
  const fresh = button('Start again', () => reset(true));
  get('again').after(open, fresh);

  const panel = document.createElement('section');
  panel.id = 'station-map';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Station map');
  const path = (points) => 'M' + points.map((p) => p.x.toFixed(1) + ',' + (-p.s).toFixed(1)).join('L');
  panel.innerHTML = `<svg viewBox="${-SIZE} ${-SIZE} ${2 * SIZE} ${2 * SIZE}" aria-hidden="true">
    <image x="${-SIZE}" y="${-SIZE}" width="${2 * SIZE}" height="${2 * SIZE}"/>
    <path class="creek" d="${path(creekLine.filter((p) => hypot(p.x, p.s) < reach))}"/>
    <path class="roads" d="${roads.map((r) => path(curve(r))).join('')}"/>
    <g class="spots"></g><g class="others"></g>
    <path class="truck" d="M0-9L6.4 7L0 3.6L-6.4 7Z"/></svg>
    <div><h2>Quandong Station</h2><p></p><nav></nav></div>`;
  // Pause styles its last child as the list of buttons, so the map goes first.
  dialog.prepend(panel);
  const spots = panel.querySelector('.spots'),
    others = panel.querySelector('.others'),
    truck = panel.querySelector('.truck'),
    list = panel.querySelector('nav'),
    note = panel.querySelector('p');
  let latest, net;
  const rows = places.map((p, i) => {
    spots.insertAdjacentHTML(
      'beforeend',
      `<g data-id="${p.id}">${p.flag ? `<path class="line" d="M${p.x},${-p.s}L${p.flag[0]},${-p.flag[1]}"/>` : ''}
       <circle cx="${p.x}" cy="${-p.s}" r="9.5"/><text x="${p.x}" y="${-p.s + 4.6}">${i || '⌂'}</text></g>`,
    );
    const spot = spots.lastElementChild;
    const b = button('', () => {
      show(false);
      travel(p.stop);
    });
    b.innerHTML = `<i>${i || '⌂'}</i><span>${p.name}</span><small></small>`;
    // Tapping the map does the same as the list.
    spot.addEventListener('click', () => !b.disabled && b.click());
    b.addEventListener('focus', () => spot.classList.add('chosen'));
    b.addEventListener('blur', () => spot.classList.remove('chosen'));
    list.append(b);
    return { p, b, spot };
  });
  const close = button('Back', () => show(false));
  close.className = 'close';
  list.append(close);

  function show(on) {
    if (on && !latest) return;
    dialog.classList.toggle('mapping', on);
    panel.hidden = !on;
    if (!on) {
      open.focus({ preventScroll: true });
      return;
    }
    const image = panel.querySelector('image');
    if (!image.hasAttribute('href')) image.setAttribute('href', relief());
    const c = latest;
    truck.setAttribute(
      'transform',
      `translate(${c.x.toFixed(1)} ${(-c.s).toFixed(1)}) rotate(${((c.yaw * 180) / PI).toFixed(0)})`,
    );
    note.textContent = c.timed
      ? 'Timed run. Drive to any flag. Starting from the map is for free play.'
      : 'Choose where to start. Flags you have reached turn green.';
    for (const { p, b, spot } of rows) {
      const done = p.flag && found(c, p);
      spot.classList.toggle('done', !!done);
      b.classList.toggle('done', !!done);
      b.disabled = !!c.timed;
      b.querySelector('small').textContent = done ? 'Reached' : round(away(c, p)) + ' m';
    }
    others.innerHTML = (net?.peers() ?? [])
      .filter((o) => o.at && o.vehicle)
      .map(
        (o) =>
          `<g transform="translate(${o.at[0].toFixed(1)} ${o.at[2].toFixed(1)})"><circle r="6.5"/><text y="3.6">${o.seat + 1}</text></g>`,
      )
      .join('');
    (c.timed ? close : rows[0].b).focus({ preventScroll: true });
  }

  return {
    mission(c, online) {
      latest = c;
      net = online;
      const n = visited(c.found).length;
      const count = c.timed
        ? min(n, target) + ' of ' + target + ' flags'
        : n + ' of ' + areas.length + ' flags';
      if (c.timed && n >= target) return 'Drive back to camp · ' + round(away(c, camp)) + ' m';
      const area = here(c);
      if (area && !found(c, area)) return area.name + ' · Flag ' + round(toFlag(c, area)) + ' m';
      const left = areas.filter((a) => !found(c, a));
      if (!left.length) return 'All ' + areas.length + ' flags reached';
      const next = left.reduce((a, b) => (away(c, a) < away(c, b) ? a : b));
      return count + ' · Nearest: ' + next.name + ' ' + round(away(c, next)) + ' m';
    },
    marks,
    approachTip(c) {
      const area = here(c);
      return area && !found(c, area) && away(c, area) < 12 ? area.hint : '';
    },
    dialog(c, paused) {
      latest = c;
      const done = c.phase === 'finished',
        n = visited(c.found).length,
        area = here(c) ?? nearest(c.x, c.s);
      dialog.classList.remove('mapping');
      panel.hidden = true;
      dialog.classList.toggle('arrival', done);
      dialog.querySelector(':scope > small').textContent =
        'Flinders Ranges  /  ' + (done ? 'Quandong Station' : area.name);
      get('title').textContent = done ? 'Back at camp' : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? visited(c.found)
            .map((a) => a.name)
            .join(' · ')
        : area.hint + (n ? ' ' + n + ' of ' + areas.length + ' flags reached.' : '');
      get('again').textContent = done
        ? 'Drive again'
        : 'Retry · ' + (places.find((p) => p.stop === c.retryAt) ?? camp).name;
      open.hidden = done;
      fresh.hidden = done || (!c.found && c.retryAt === camp.stop);
    },
  };
}
