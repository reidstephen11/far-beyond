import * as T from 'three';
import { stream } from '../crossing/fracture.js';

// Lower edge, upper edge, width and horizontal pivot positions in vehicle space.
// Blades pivot on the same plane as the water, even when looking round the cab.
const screens = {
  shortie: [0.89, -0.334, 1.312, -0.253, 1.365, [-0.444, 0.13]],
  perentie: [0.842, -0.779, 1.282, -0.704, 1.431, [-0.52, 0.16]],
  ranger: [0.842, -1.109, 1.232, -0.455, 1.571, [-0.56, 0.13]],
  rodeo: [0.739, -1.022, 1.187, -0.466, 1.423, [-0.5, 0.12]],
  triton: [0.764, -1.021, 1.245, -0.463, 1.414, [-0.49, 0.12]],
};
export function windscreen(model, id) {
  const [y, z, top, back, width, pivots] = screens[id];
  const h = Math.hypot(top - y, back - z);
  const canvas = document.createElement('canvas');
  const w = (canvas.width = 960),
    d = (canvas.height = Math.round((960 * h) / width));
  const g = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const pane = new T.Mesh(
    new T.PlaneGeometry(width, h),
    new T.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      fog: false,
    }),
  );
  pane.position.set(0, (top + y) / 2, (z + back) / 2 + 0.007);
  pane.rotation.x = Math.atan2(back - z, top - y);
  pane.renderOrder = 6;
  model.bodyGroup.add(pane);
  const rand = stream(643),
    beads = [];
  const reset = (a) => {
    a.mud = false;
    a.x = rand() * w;
    a.y = rand() * d;
    a.size = 0.6 + rand() ** 2 * 2.45;
    a.speed = rand() ** 4 * 68;
    a.delay = rand() * 0.94;
  };
  for (let i = 0; i < 1670; i++) {
    const bead = {};
    reset(bead);
    bead.delay = 0;
    beads.push(bead);
  }
  const px = pivots.map((p) => w * (0.5 + p / width)),
    radius = Math.min(0.93 * d, w * 0.38);
  let time = 0,
    prev = 0.18;
  return (dt, visible, c) => {
    pane.visible = visible;
    if (!visible) return;
    time += dt;
    const angle = 0.18 + 0.93 * (1 - Math.cos(5.12 * time));
    g.clearRect(0, 0, w, d);
    g.lineCap = 'round';
    for (const b of beads) {
      if ((b.delay -= dt) > 0) continue;
      if (c.depth > 0.12 && Math.abs(c.v) > 2.1 && !b.mud && rand() < dt * 0.027) {
        b.mud = true;
        b.size *= 2.24;
        b.y = d * (0.6 + 0.4 * rand());
        b.speed += 31;
      }
      b.y += dt * b.speed;
      b.x += dt * b.speed * 0.14;
      if (b.y > d + 2) {
        reset(b);
        continue;
      }
      let wiped = false;
      for (const x of px) {
        const a = Math.atan2(d + 3 - b.y, b.x - x),
          r = Math.hypot(d + 3 - b.y, b.x - x);
        if (
          r < radius &&
          r > radius * 0.09 &&
          a > Math.min(angle, prev) - 0.019 &&
          a < Math.max(angle, prev) + 0.019
        )
          wiped = true;
      }
      if (wiped) {
        reset(b);
        continue;
      }
      g.beginPath();
      g.moveTo(b.x, b.y);
      g.lineTo(b.x - 0.4, b.y - b.size * (0.37 + b.speed * 0.057));
      g.lineWidth = b.size * 1.77;
      g.strokeStyle = b.mud ? 'rgba(94,56,32,.69)' : 'rgba(17,26,29,.37)';
      g.stroke();
      g.fillStyle = 'rgba(245,251,255,.72)';
      g.fillRect(b.x - 0.42 * b.size, b.y, b.size, 0.83 * b.size);
    }
    for (const pivot of px) {
      g.save();
      g.translate(pivot, d + 3);
      g.rotate(-angle);
      for (const [start, end, wide, tint] of [
        [0, 0.61, 5, '#25282b'],
        [0.09, 1, 9, '#111519'],
        [0.21, 0.87, 2, '#656b68'],
      ]) {
        g.strokeStyle = tint;
        g.lineWidth = wide;
        g.beginPath();
        g.moveTo(radius * start, 0);
        g.lineTo(radius * end, 0);
        g.stroke();
      }
      g.restore();
    }
    prev = angle;
    texture.needsUpdate = true;
  };
}
