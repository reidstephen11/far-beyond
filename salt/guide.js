import '../flinders/map.css';
import './map.css';
import {
  at,
  areas,
  finds,
  camp,
  range,
  places,
  target,
  reached,
  visited,
  nearest,
  waterAt,
} from './route.js';
import { landings, reach } from './plan.js';
import { out, shape, silt } from './terrain.js';

const { hypot, round, max, min, PI, floor } = Math;
/** Looks past the truck to the sun over the open lake once a timed run is over. */
export function islandView(cam, c) {
  cam.position.set(c.x + 8.5, c.y + 1.5, -c.s + 4);
  cam.lookAt(c.x - 9, c.y + 1.9, -c.s - 2);
}
const away = (c, p) => hypot(c.x - p.x, c.s - p.s);
const toFlag = (c, a) => hypot(c.x - a.flag[0], c.s - a.flag[1]);
/** A find shows on the compass only from nearby. The far camp always shows. */
const NEAR = 80;

// The map fills in as the country is driven: squares of 20 m, seen from 58 m away.
const SIZE = reach + 14,
  CELL = 20,
  N = Math.ceil((2 * SIZE) / CELL),
  SIGHT = 58;
const KEY = 'far-beyond-salt-map';
function survey() {
  const seen = new Uint8Array(N * N);
  try {
    const kept = localStorage.getItem(KEY) ?? '';
    if (kept.length === N * N) for (let i = 0; i < seen.length; i++) seen[i] = kept[i] === '1' ? 1 : 0;
  } catch {
    // Private windows can refuse storage. The map still fills in for this drive.
  }
  let last = -1;
  return {
    seen,
    look(c) {
      const here = floor(c.x / 6) * 1000 + floor(c.s / 6);
      if (here === last) return;
      last = here;
      let fresh = false;
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const x = (i + 0.5) * CELL - SIZE,
            s = SIZE - (j + 0.5) * CELL;
          if (seen[j * N + i] || hypot(x - c.x, s - c.s) > SIGHT) continue;
          seen[j * N + i] = 1;
          fresh = true;
        }
      if (!fresh) return;
      try {
        localStorage.setItem(KEY, seen.join(''));
      } catch {}
    },
    forget() {
      seen.fill(0);
      last = -1;
      try {
        localStorage.removeItem(KEY);
      } catch {}
    },
  };
}
/** The ground and water seen so far, on blank paper. */
function relief(seen) {
  const n = 320,
    step = (2 * SIZE) / n,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const g = canvas.getContext('2d'),
    data = g.createImageData(n, n);
  const known = (x, s) => {
    // Soft edges between squares.
    const u = (x + SIZE) / CELL - 0.5,
      v = (SIZE - s) / CELL - 0.5,
      i = floor(u),
      j = floor(v),
      a = u - i,
      b = v - j;
    const get = (p, q) => (p < 0 || q < 0 || p >= N || q >= N ? 0 : seen[q * N + p]);
    return (
      (get(i, j) * (1 - a) + get(i + 1, j) * a) * (1 - b) +
      (get(i, j + 1) * (1 - a) + get(i + 1, j + 1) * a) * b
    );
  };
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = i * step - SIZE,
        s = SIZE - j * step,
        k = known(x, s);
      let c = [58, 45, 36];
      if (k > 0) {
        const o = shape(x, s),
          y = o.y,
          [salt, weak, sand] = [o.salt, o.weak, o.sand];
        const slope = shape(x + step, s).y - y - (shape(x, s - step).y - y),
          light = max(0.6, min(1.3, 1 - (0.5 * slope) / step)),
          level = waterAt(x, s),
          deep = level === null ? -1 : level - y,
          brown = silt(x, s),
          t = min(1, max(0, deep / 1.4));
        const paint = (from, to, f) => from.map((v, m) => v + (to[m] - v) * f);
        let land = paint([150, 104, 76], [190, 98, 56], sand).map((v) => v * light);
        // Pale salt carries a truck better than dark salt.
        land = paint(land, paint([240, 236, 228], [142, 122, 110], min(1, max(0, (weak - 0.3) / 0.6))), salt);
        if (deep > 0)
          land = paint(
            paint([122, 164, 178], [54, 100, 124], t),
            paint([196, 142, 98], [98, 56, 34], t),
            brown,
          );
        c = c.map((v, m) => v + (land[m] - v) * k);
      }
      data.data.set([...c, 255 * min(1, max(0, (SIZE - out(x, s)) / 8))], 4 * (j * n + i));
    }
  g.putImageData(data, 0, 0);
  return canvas.toDataURL();
}

export function guide(reset, travel) {
  const get = (id) => document.getElementById(id),
    dialog = get('dialog');
  dialog.classList.add('ridge');
  get('load').textContent = 'Lake Eyre country  /  Lake Reckoning';
  get('retry').title = 'Retry from the last place';
  const button = (text, act) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.onclick = act;
    return b;
  };
  const chart = survey();
  const open = button('Map', () => show(true));
  open.id = 'open-map';
  const fresh = button('Start again', () => {
    chart.forget();
    reset(true);
  });
  get('again').after(open, fresh);

  const panel = document.createElement('section');
  panel.id = 'station-map';
  panel.className = 'lake-map';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Lake map');
  panel.innerHTML = `<svg viewBox="${-SIZE} ${-SIZE} ${2 * SIZE} ${2 * SIZE}" aria-hidden="true">
    <image x="${-SIZE}" y="${-SIZE}" width="${2 * SIZE}" height="${2 * SIZE}"/>
    <g class="spots"></g><g class="others"></g>
    <path class="truck" d="M0-9L6.4 7L0 3.6L-6.4 7Z"/></svg>
    <div><h2>Lake Reckoning</h2><p></p><nav></nav></div>`;
  // Pause styles its last child as the list of buttons, so the map goes first.
  dialog.prepend(panel);
  const spots = panel.querySelector('.spots'),
    others = panel.querySelector('.others'),
    truck = panel.querySelector('.truck'),
    list = panel.querySelector('nav'),
    note = panel.querySelector('p');
  let latest, net;
  const known = (c, p) => p === camp || p === range || reached(c.found, p);
  const mark = (p, i) => (p === camp ? '⌂' : p === range ? '⚑' : i - 1);
  const rows = places
    .filter((p) => !landings.includes(p))
    .map((p, i) => {
      spots.insertAdjacentHTML(
        'beforeend',
        `<g data-id="${p.id}"><circle cx="${p.x}" cy="${-p.s}" r="9.5"/><text x="${p.x}" y="${-p.s + 4.6}">${mark(p, i)}</text></g>`,
      );
      const spot = spots.lastElementChild;
      const b = button('', () => {
        show(false);
        travel(p.stop);
      });
      b.innerHTML = `<i>${mark(p, i)}</i><span></span><small></small>`;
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
    const c = latest;
    panel.querySelector('image').setAttribute('href', relief(chart.seen));
    truck.setAttribute(
      'transform',
      `translate(${c.x.toFixed(1)} ${(-c.s).toFixed(1)}) rotate(${((c.yaw * 180) / PI).toFixed(0)})`,
    );
    note.textContent = c.timed
      ? 'The map fills in as you drive. Starting from the map is for free play.'
      : 'The map fills in as you drive. Start again from any place you have reached.';
    for (const { p, b, spot } of rows) {
      const got = known(c, p),
        done = p !== camp && reached(c.found, p);
      spot.style.display = got ? '' : 'none';
      spot.classList.toggle('done', done);
      b.classList.toggle('done', done);
      b.disabled = !!c.timed || (p !== camp && !done);
      b.querySelector('span').textContent = got ? p.name : 'Not found yet';
      b.querySelector('small').textContent = got ? round(away(c, p)) + ' m' : '';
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

  // One warning each time the wheels start to go through.
  let warned = 0;
  const near = (c) => finds.find((a) => !reached(c.found, a) && toFlag(c, a) < NEAR);
  return {
    mission(c, online) {
      latest = c;
      net = online;
      chart.look(c);
      const n = visited(c.found).length;
      if (c.timed) {
        if (n >= target) return 'Reach Far Camp · ' + round(toFlag(c, range)) + ' m';
        return n + ' of ' + target + ' places found';
      }
      const count = n === finds.length ? 'Every place found' : n + ' of ' + finds.length + ' places found';
      const close = near(c);
      if (close) return count + ' · Something is close';
      return reached(c.found, range) ? count : 'Far Camp ' + round(toFlag(c, range)) + ' m · ' + count;
    },
    news(c) {
      if (c.vehicle.up().y < 0.5) return [];
      const deep = max(0, ...(c.vehicle.wheels ?? []).map((w) => w.bog ?? 0));
      if (deep < 0.08) warned = 0;
      if (deep > 0.3 && warned < 1) {
        warned = 1;
        return ['Breaking through the salt · Get moving'];
      }
      if (deep > 0.92 && warned < 2) {
        warned = 2;
        return ['Down to the axles · Only recovery boards will help here'];
      }
      return [];
    },
    marks(c) {
      const list = areas.filter((a) => !reached(c.found, a) && (a === range || toFlag(c, a) < NEAR));
      return list.map((a) => ({
        id: a.id,
        name: a === range ? a.name : 'Something here',
        kind: 'viewpoint',
        x: a.flag[0],
        z: -a.flag[1],
        radius: 5,
      }));
    },
    approachTip(c) {
      const a = near(c);
      return a && toFlag(c, a) < 46 ? a.hint : '';
    },
    dialog(c, paused) {
      latest = c;
      const done = c.phase === 'finished',
        n = visited(c.found).length,
        here = nearest(c.x, c.s);
      dialog.classList.remove('mapping');
      panel.hidden = true;
      dialog.classList.toggle('arrival', done);
      dialog.querySelector(':scope > small').textContent = 'Lake Eyre country  /  Lake Reckoning';
      get('title').textContent = done ? 'Far Camp' : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? visited(c.found)
            .map((a) => a.name)
            .join(' · ')
        : (known(c, here) || landings.includes(here) ? here.hint : camp.hint) +
          ' ' +
          n +
          ' of ' +
          finds.length +
          ' places found.';
      get('again').textContent = done ? 'Drive again' : 'Retry · ' + at(c.retryAt).name;
      open.hidden = done;
      fresh.hidden = done || (!c.found && c.retryAt === camp.stop);
    },
  };
}
