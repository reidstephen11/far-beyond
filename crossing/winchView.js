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

// Frame the whole fan once, with room for the list and the attach bar.
// Browsing points only moves the cable. It never rotates or zooms the scene.
function frame(origin, forward, points, bounds) {
  const camera = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.06, 440);
  camera.position.copy(origin).addScaledVector(forward, -7);
  camera.position.y += 9;
  const elevations = [origin, ...points].map((p) => {
    const v = new T.Vector3().subVectors(p, camera.position);
    return Math.atan2(v.y, v.dot(forward));
  });
  const pitch = (Math.min(...elevations) + Math.max(...elevations)) / 2;
  camera.lookAt(camera.position.clone().add(forward));
  camera.rotateX(pitch);
  camera.updateMatrixWorld();
  const project = (p) => new T.Vector3().copy(p).project(camera);
  const start = project(origin);
  const projected = [start, ...points.map(project)];
  const left = Math.min(...projected.map((p) => p.x));
  const right = Math.max(...projected.map((p) => p.x));
  const bottom = Math.min(...projected.map((p) => p.y));
  const top = Math.max(...projected.map((p) => p.y));
  const width = innerWidth - bounds.left;
  const height = bounds.bottom - bounds.top;
  const zoom = (camera.zoom = Math.min(
    1.42,
    (2 * (width - 74)) / (innerWidth * Math.max(0.01, right - left)),
    (2 * Math.max(10, height - 54)) / (innerHeight * Math.max(0.01, top - bottom)),
  ));
  // Centre the truck where possible. Only shift it when a wide pull needs room.
  const shift = T.MathUtils.clamp(
    0,
    37 - (width + left * zoom * innerWidth) / 2,
    (width - right * zoom * innerWidth) / 2 - 37,
  );
  const foot = Math.min(
    bounds.bottom - 0.5 * (start.y - bottom) * zoom * innerHeight,
    (bounds.top + bounds.bottom) / 2 + 0.25 * (top - start.y) * zoom * innerHeight + 50,
  );
  camera.setViewOffset(
    innerWidth,
    innerHeight,
    -bounds.left / 2 - shift,
    ((1 - start.y * zoom) * innerHeight) / 2 - foot,
    innerWidth,
    innerHeight,
  );
  return camera;
}

export function winchView(c, render, close, pad, touch) {
  const v = c.vehicle,
    m = v.tuning.winchMount;
  const origin = new T.Vector3().copy(v.localToWorld(m.x, m.y, m.z));
  const f = v.forward(),
    forward = new T.Vector3(f.x, 0, f.z).normalize();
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
    <svg class="cable" aria-hidden="true"><line/><line/><circle r="5"/></svg>
    <div class="pins"></div>
    <aside>
      <header>Choose anchor <span></span></header>
      <div class="sectors" aria-label="Direction"></div>
      <div class="points"></div>
    </aside>
    <button class="toggle" aria-expanded="false">List</button>
    <button class="cancel" aria-label="Cancel">×</button>
    <footer>
      <button class="prev" aria-label="Previous winch point">‹</button>
      <div class="readout" aria-live="polite"><b></b><span></span></div>
      <button class="next" aria-label="Next winch point">›</button>
      <button class="hook">Attach</button>
    </footer>`;
  document.body.append(root);
  const find = (s) => root.querySelector(s);
  const attach = () => close(selected.anchor);
  const toggle = (open) => {
    root.classList.toggle('expanded', open);
    find('.toggle').setAttribute('aria-expanded', String(open));
    find('.toggle').textContent = open ? 'Map' : 'List';
    if (open) selected.row.scrollIntoView({ block: 'nearest' });
  };
  function show(item, scroll = true) {
    selected = item;
    for (const entry of all) {
      for (const button of [entry.row, entry.pin])
        button.setAttribute('aria-pressed', String(entry === item));
    }
    for (const line of root.querySelectorAll('line')) {
      line.setAttribute('x2', item.x);
      line.setAttribute('y2', item.y);
    }
    find('.readout b').textContent = item.number + ' · ' + item.anchor.label;
    find('.readout span').textContent = item.distance + '  ·  ' + item.direction;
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
    pin.textContent = number;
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
    row.onpointerenter = () => pin.classList.add('highlight');
    row.onpointerleave = () => pin.classList.remove('highlight');
    pin.onpointerenter = () => row.classList.add('highlight');
    pin.onpointerleave = () => row.classList.remove('highlight');
    find('.points').append(row);
    find('.pins').append(pin);
  }
  // Keep the numbers and positions fixed. Crowded points remain directly
  // selectable in the list, even if two points lie on the very same ray.
  function spacePins() {
    const occupied = [preferred(list)];
    const spacing = Math.max(48, Math.min(78, innerWidth * 0.046));
    for (const item of all) {
      const hidden = !list.includes(item);
      item.row.hidden = item.pin.hidden = hidden;
      if (hidden) continue;
      const crowded =
        item !== occupied[0] && occupied.some((o) => Math.hypot(o.x - item.x, o.y - item.y) < spacing);
      item.pin.classList.toggle('dot', crowded);
      if (!crowded && item !== occupied[0]) occupied.push(item);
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
      spacePins();
      show(list.includes(selected) ? selected : preferred(list));
    };
    find('.sectors').append(button);
  }
  find('header span').textContent = all.length;
  function refresh() {
    const compact = find('.toggle').offsetWidth > 0;
    if (!compact) toggle(false);
    const camera = frame(
      origin,
      forward,
      all.map((t) => t.anchor.point),
      {
        left: compact ? 0 : find('aside').getBoundingClientRect().right,
        top: find('.cancel').getBoundingClientRect().bottom,
        bottom: find('footer').getBoundingClientRect().top - Math.min(116, innerHeight * 0.14),
      },
    );
    render(camera);
    function project(point) {
      const p = new T.Vector3().copy(point).project(camera);
      return { x: ((1 + p.x) * innerWidth) / 2, y: ((1 - p.y) * innerHeight) / 2 };
    }
    const a = project(origin);
    for (const line of root.querySelectorAll('line')) {
      line.setAttribute('x1', a.x);
      line.setAttribute('y1', a.y);
    }
    find('circle').setAttribute('cx', a.x);
    find('circle').setAttribute('cy', a.y);
    for (const item of all) {
      Object.assign(item, project(item.anchor.point));
      item.pin.style.left = item.x + 'px';
      item.pin.style.top = item.y + 'px';
    }
    spacePins();
    show(selected);
  }
  find('.prev').onclick = () => move(-1);
  find('.next').onclick = () => move(1);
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
