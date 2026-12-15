import * as T from 'three';
import { targets } from '../glasshouse/recovery.js';
import './winchView.css';

const symbols = {
  tree: 'M12 2 5 11h3l-5 7h18l-5-7h3Z M12 18v4',
  rock: 'M2 17 5 9l7-5 6 3 4 10-4 2H6Z M5 9l7 2 6-4 M12 11l3 8',
  vehicle: 'M4 17v3m16-3v3M2 17v-6l3-1 2-6h10l2 6 3 1v6Z M5 10h14M6 14h2m8 0h2',
};
const icon = (kind) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + symbols[kind] + '"/></svg>';

// Use a separate sight line so the driver's chosen camera is unchanged on return.
export function winchView(c, render, close, pad, touch) {
  const root = document.createElement('section');
  root.id = 'winch-view';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Winch points');
  root.innerHTML = `
    <header>Winch points</header>
    <button class="cancel" aria-label="Cancel">×</button>
    <svg class="cable"><line/><line/><circle r="5"/></svg>
    <div class="pins"></div>
    <footer>
      <button class="prev" aria-label="Previous winch point">‹</button>
      <div class="readout" aria-live="polite"><b></b><span></span></div>
      <button class="next" aria-label="Next winch point">›</button>
      <button class="hook">Attach</button>
    </footer>`;
  document.body.append(root);
  const find = (s) => root.querySelector(s);
  const v = c.vehicle,
    mount = v.tuning.winchMount;
  const origin = new T.Vector3().copy(v.localToWorld(mount.x, mount.y, mount.z));
  const f = v.forward(),
    forward = new T.Vector3(f.x, 0, f.z).normalize();
  const list = targets(c).map((t) => {
    const delta = new T.Vector3().subVectors(t.anchor.point, origin);
    const angle = Math.atan2(forward.x * delta.z - forward.z * delta.x, forward.dot(delta));
    return { ...t, angle };
  });
  // Prefer a mate's recovery point, otherwise a short straight pull.
  const best = list.slice().sort((a, b) => score(a) - score(b))[0];
  function score(t) {
    return (t.anchor.kind === 'vehicle' ? -100 : 0) + Math.abs(t.angle) * 10 + t.d * 0.5;
  }
  list.sort((a, b) => a.angle - b.angle);
  let selected = best;
  const camera = new T.PerspectiveCamera(64, 1, 0.06, 440);
  function show(t) {
    selected = t;
    const w = innerWidth,
      h = innerHeight;
    const aim = new T.Vector3().copy(t.anchor.point);
    camera.aspect = w / h;
    // Keep the bonnet pointing up the screen for ordinary pulls. Swing the
    // camera only as far as needed for a wide angle or a narrow phone.
    const room = Math.atan(0.36 * camera.aspect);
    const turn = t.angle - T.MathUtils.clamp(t.angle, -room, room);
    const dir = forward.clone().applyAxisAngle(new T.Vector3(0, 1, 0), -turn);
    camera.position.copy(origin).addScaledVector(dir, -4.4);
    camera.position.y += 4.8;
    const eye = camera.position;
    const start = new T.Vector3().subVectors(origin, eye).normalize();
    const end = new T.Vector3().subVectors(aim, eye).normalize();
    camera.fov = Math.max(58, T.MathUtils.radToDeg(start.angleTo(end)) * 1.85);
    camera.updateProjectionMatrix();
    // Leave the bottom strip clear of the fairlead.
    camera.lookAt(eye.clone().add(start).add(end));
    camera.rotateX(-T.MathUtils.degToRad(camera.fov) * 0.065);
    camera.updateMatrixWorld();
    render(camera);
    function project(point) {
      const p = new T.Vector3().copy(point).project(camera);
      return { x: ((1 + p.x) * w) / 2, y: ((1 - p.y) * h) / 2, z: p.z };
    }
    const a = project(origin),
      b = project(aim);
    for (const line of root.querySelectorAll('line')) {
      for (const [k, val] of Object.entries({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }))
        line.setAttribute(k, val);
    }
    find('circle').setAttribute('cx', a.x);
    find('circle').setAttribute('cy', a.y);
    const pins = find('.pins');
    pins.replaceChildren();
    const occupied = [];
    const spacing = Math.max(56, Math.min(w * 0.05, 94));
    const ordered = [t, ...list.filter((o) => o !== t).sort((a, b) => score(a) - score(b))];
    for (const item of ordered) {
      const p = project(item.anchor.point);
      if (
        item !== t &&
        (p.z > 1 ||
          p.z < 0 ||
          p.x < 32 ||
          p.x > w - 32 ||
          p.y < 78 ||
          p.y > h - 98 ||
          occupied.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < spacing))
      )
        continue;
      occupied.push(p);
      const btn = document.createElement('button');
      btn.className = 'pin';
      btn.setAttribute('aria-label', item.label);
      btn.setAttribute('aria-pressed', String(item === t));
      btn.style.left = p.x + 'px';
      btn.style.top = p.y + 'px';
      btn.innerHTML = icon(item.anchor.kind);
      btn.onclick = () => (item === selected ? attach() : show(item));
      pins.append(btn);
      if (occupied.length >= 6) break;
    }
    find('b').textContent = t.anchor.label;
    const degrees = Math.round((t.angle * 180) / Math.PI);
    find('.readout span').textContent =
      t.d.toFixed(1) +
      ' m  ·  ' +
      (Math.abs(degrees) < 3
        ? 'Straight ahead'
        : Math.abs(degrees) + '° ' + (degrees < 0 ? 'left' : 'right'));
  }
  const move = (n) => show(list[(list.indexOf(selected) + n + list.length) % list.length]);
  const attach = () => close(selected.anchor);
  const refresh = () => show(selected);
  find('.prev').onclick = () => move(-1);
  find('.next').onclick = () => move(1);
  find('.cancel').onclick = () => close();
  find('.hook').onclick = attach;
  if (!touch) {
    const key = document.createElement('kbd');
    key.textContent = pad ? '× / A' : 'Enter';
    find('.hook').append(key);
  }
  if (!best) {
    root.remove();
    return null;
  }
  show(best);
  window.addEventListener('resize', refresh);
  return {
    move,
    attach,
    dispose() {
      window.removeEventListener('resize', refresh);
      root.remove();
    },
  };
}
