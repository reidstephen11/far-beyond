import * as T from 'three';
import { targets } from '../glasshouse/recovery.js';
import './winchView.css';

const symbols = {
  tree: 'M12 2 5 11h3l-5 7h18l-5-7h3Z M12 18v4',
  rock: 'M2 17 5 9l7-5 6 3 4 10-4 2H6Z M5 9l7 2 6-4 M12 11l3 8',
  vehicle: 'M4 17v3m16-3v3M2 17v-6l3-1 2-6h10l2 6 3 1v6Z M5 10h14M6 14h2m8 0h2',
  post: 'M8 22V3h8v19M8 8h8M5 22h14',
};
const icon = (kind) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + symbols[kind] + '"/></svg>';

// Look straight down with the front of the truck up the screen. The same
// number of pixels always means the same distance, even on a tall phone.
function frame(origin, forward, points, bounds) {
  const right = new T.Vector3(-forward.z, 0, forward.x);
  const offsets = points.map((p) => new T.Vector3().subVectors(p, origin));
  const sides = offsets.map((d) => d.dot(right));
  const left = Math.min(-3, ...sides);
  const width = Math.max(3, ...sides) - left;
  const depth = Math.max(8, ...offsets.map((d) => d.dot(forward)));
  const scale = Math.max(
    1,
    Math.min(
      (bounds.right - bounds.left - 64) / width,
      (bounds.bottom - bounds.top - 56) / (depth + 5),
      Math.min(innerHeight, innerWidth) / 14,
    ),
  );
  const x = (bounds.left + bounds.right) / 2 - (left + width / 2) * scale;
  const y = (bounds.top + bounds.bottom + (depth - 5) * scale) / 2;
  const camera = new T.OrthographicCamera(
    -x / scale,
    (innerWidth - x) / scale,
    y / scale,
    (y - innerHeight) / scale,
    0.1,
    150,
  );
  camera.position.copy(origin);
  camera.position.y += 42;
  camera.up.copy(forward);
  camera.lookAt(origin);
  camera.updateMatrixWorld();
  return { camera, x, y, scale };
}

export function winchView(c, render, close, pad, touch) {
  const v = c.vehicle,
    m = v.tuning.winchMount;
  const origin = new T.Vector3().copy(v.localToWorld(m.x, m.y, m.z));
  const f = v.forward();
  const forward = new T.Vector3(f.x, 0, f.z).normalize();
  if (!forward.lengthSq()) forward.set(0, 0, -1);
  // targets() puts recovery points on other trucks first, then nearest first.
  const all = targets(c).map(({ anchor, d }, i) => {
    const delta = new T.Vector3().subVectors(anchor.point, origin);
    const angle = Math.atan2(forward.x * delta.z - forward.z * delta.x, forward.dot(delta));
    const degrees = Math.round(T.MathUtils.radToDeg(angle));
    const side = degrees < 0 ? 'left' : 'right';
    const direction = Math.abs(degrees) < 3 ? 'Straight' : Math.abs(degrees) + '° ' + side;
    const sector = Math.abs(degrees) <= 15 ? 'ahead' : side;
    const distance = d.toFixed(1) + ' m';
    const number = i + 1;
    const score = (anchor.kind === 'vehicle' ? -100 : 0) + Math.abs(angle) * 10 + d * 0.5;
    return { anchor, angle, distance, number, direction, sector, score };
  });
  if (!all.length) return null;
  const preferred = (set) => set.reduce((a, b) => (a.score <= b.score ? a : b));
  let list = all,
    selected = preferred(all);

  const root = document.createElement('dialog');
  root.id = 'winch-view';
  root.setAttribute('aria-label', 'Choose anchor');
  root.innerHTML = `
    <svg class="cable" aria-hidden="true">
      <g class="ranges"><circle/><circle/><circle/></g>
      <line/><line/><circle class="mount" r="4"/>
    </svg>
    <div class="pins"></div>
    <aside>
      <header>Choose anchor <span></span></header>
      <div class="sectors" aria-label="Direction"></div>
      <div class="points"></div>
    </aside>
    <button class="toggle" aria-expanded="false"></button>
    <div class="map-title">Winch points</div>
    <button class="cancel" aria-label="Cancel">×</button>
    <div class="map-filters"></div>
    <footer>
      <button class="prev" aria-label="Previous winch point">‹</button>
      <div class="readout" aria-live="polite"><b></b><span></span></div>
      <button class="next" aria-label="Next winch point">›</button>
      <button class="hook">Attach</button>
    </footer>`;
  document.body.append(root);
  const find = (s) => root.querySelector(s);
  const attach = () => close(selected.anchor);
  const sectors = find('.sectors');
  const filters = find('.map-filters');
  const toggle = (open) => {
    root.classList.toggle('expanded', open);
    find('.toggle').setAttribute('aria-expanded', String(open));
    find('.toggle').textContent = open ? 'Map' : 'List · ' + list.length;
    // Upright phones have room to filter and zoom without opening the list.
    const onMap = !open && getComputedStyle(filters).display !== 'none';
    if (onMap && sectors.parentNode !== filters) filters.append(sectors);
    if (!onMap && sectors.parentNode === filters) find('.points').before(sectors);
    if (open) selected.row.scrollIntoView({ block: 'nearest' });
  };
  function showReadout(item) {
    find('.readout b').textContent = item.number + ' · ' + item.anchor.label;
    find('.readout span').textContent = item.distance + '  ·  ' + item.direction;
  }
  function show(item, scroll = true) {
    selected = item;
    item.pin.hidden = false;
    spacePins();
    for (const entry of all) {
      for (const button of [entry.row, entry.pin])
        button.setAttribute('aria-pressed', String(entry === item));
    }
    for (const line of root.querySelectorAll('line')) {
      line.setAttribute('x2', item.x);
      line.setAttribute('y2', item.y);
    }
    showReadout(item);
    if (scroll) item.row.scrollIntoView({ block: 'nearest' });
  }
  function move(n, across = false) {
    const order = across ? [...list].sort((a, b) => a.angle - b.angle) : list;
    show(order[(order.indexOf(selected) + n + order.length) % order.length]);
  }
  for (const item of all) {
    const { anchor, number, distance, direction } = item;
    const pin = (item.pin = document.createElement('button'));
    const row = (item.row = document.createElement('button'));
    pin.className = 'pin';
    pin.tabIndex = -1;
    pin.hidden = true;
    pin.innerHTML = '<b>' + number + '</b>';
    const name = number + ' · ' + anchor.label + ' · ' + distance + ' · ' + direction;
    pin.setAttribute('aria-label', name);
    pin.title = name;
    row.innerHTML =
      '<b></b>' +
      icon(anchor.label === 'Winch post' ? 'post' : anchor.kind) +
      '<span><strong></strong><small></small></span><em></em>';
    row.querySelector('b').textContent = number;
    row.querySelector('strong').textContent = anchor.label;
    row.querySelector('small').textContent = direction;
    row.querySelector('em').textContent = distance;
    pin.onclick = () => {
      show(item);
      find('.hook').focus();
    };
    row.onclick = () => {
      show(item, false);
      toggle(false);
      find('.hook').focus();
    };

    pin.onpointerenter = () => row.classList.add('highlight');
    pin.onpointerleave = () => row.classList.remove('highlight');
    find('.points').append(row);
    find('.pins').append(pin);
  }
  // Never cover the chosen anchor, the truck or the cable with another
  // button. Even points on top of one another are available by list or arrow.
  let mount;
  function spacePins() {
    const occupied = [];
    const size = selected.pin.offsetWidth;
    const end = new T.Vector3(selected.x, selected.y, 0);
    // Lift a short pull's number off the bumper. Keep the cable endpoint exact.
    const short = mount.distanceTo(end) < size * 0.85;
    selected.pin.classList.toggle('short', short);
    occupied.push({ x: end.x, y: end.y - (short ? size * 0.75 : 0) });
    const pull = new T.Line3(mount, end);
    const nearest = new T.Vector3();
    for (const item of all) {
      item.row.hidden = !list.includes(item);
      if (item === selected) continue;
      item.pin.classList.remove('short');
      const point = new T.Vector3(item.x, item.y, 0);
      pull.closestPointToPoint(point, true, nearest);
      item.pin.hidden =
        item.row.hidden ||
        point.distanceTo(nearest) < size * 0.72 ||
        occupied.some((o) => Math.abs(o.x - item.x) < size && Math.abs(o.y - item.y) < size);
      if (!item.pin.hidden) occupied.push(item);
    }
  }
  for (const sector of ['All', 'Left', 'Ahead', 'Right']) {
    const button = document.createElement('button');
    const matches = sector === 'All' ? all : all.filter((t) => t.sector === sector.toLowerCase());
    button.textContent = sector;
    button.disabled = !matches.length;
    button.setAttribute('aria-pressed', String(matches === all));
    button.onclick = () => {
      list = matches;
      for (const b of find('.sectors').children) b.setAttribute('aria-pressed', String(b === button));
      find('header span').textContent = list.length;
      selected = list.includes(selected) ? selected : preferred(list);
      refresh();
    };
    find('.sectors').append(button);
  }
  find('header span').textContent = all.length;
  function refresh() {
    const compact = find('.toggle').offsetWidth > 0;
    toggle(compact && root.classList.contains('expanded'));
    // On short screens use the space between the corner buttons as well.
    const wide = compact && innerHeight < 420 && innerWidth >= 480;
    const gutter = wide ? find('.toggle').getBoundingClientRect().right : 0;
    const { camera, x, y, scale } = frame(
      origin,
      forward,
      list.map((t) => t.anchor.point),
      {
        left: compact ? gutter : find('aside').getBoundingClientRect().right,
        right: innerWidth - gutter,
        top: wide ? 0 : find('.cancel').getBoundingClientRect().bottom,
        bottom: find('footer').getBoundingClientRect().top - filters.offsetHeight,
      },
    );
    render(camera);
    mount = new T.Vector3(x, y, 0);
    for (const line of root.querySelectorAll('line')) {
      line.setAttribute('x1', x);
      line.setAttribute('y1', y);
    }
    find('.mount').setAttribute('cx', x);
    find('.mount').setAttribute('cy', y);
    root.querySelectorAll('.ranges circle').forEach((circle, i) => {
      circle.setAttribute('cx', x);
      circle.setAttribute('cy', y);
      circle.setAttribute('r', (i + 1) * 10 * scale);
    });
    for (const item of all) {
      const p = new T.Vector3().copy(item.anchor.point).project(camera);
      item.x = ((1 + p.x) * innerWidth) / 2;
      item.y = ((1 - p.y) * innerHeight) / 2;
      item.pin.style.left = item.x + 'px';
      item.pin.style.top = item.y + 'px';
    }
    show(selected);
  }
  find('.prev').onclick = () => move(-1, true);
  find('.next').onclick = () => move(1, true);
  find('.toggle').onclick = () => toggle(!root.classList.contains('expanded'));
  find('.cancel').onclick = () => close();
  root.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  find('.hook').onclick = attach;
  if (!touch) {
    const key = document.createElement('kbd');
    key.textContent = pad ? '× / A' : 'Enter';
    find('.hook').append(key);
  }
  showReadout(selected);
  root.showModal();
  find('.hook').focus();
  refresh();
  window.addEventListener('resize', refresh);
  return {
    move,
    attach,
    cancel: () => close(),
    dispose() {
      window.removeEventListener('resize', refresh);
      root.close();
      root.remove();
    },
  };
}
