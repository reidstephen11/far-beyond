// Leaf, needle and bark pictures, painted once while the track loads.
import * as T from 'three';
import { stream } from '../crossing/fracture.js';

const { sin, cos, PI } = Math;
function canvas(w, h, draw, colour = true) {
  const a = document.createElement('canvas');
  a.width = w;
  a.height = h;
  draw(a.getContext('2d'), w, h);
  const t = new T.CanvasTexture(a);
  if (colour) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Long leaves hanging from a forked twig, as on a river red gum. */
export function gumLeaves() {
  const rnd = stream(77);
  return canvas(512, 512, (g, n) => {
    g.lineCap = 'round';
    for (let k = 0; k < 13; k++) {
      const a = -PI / 2 + (rnd() - 0.5) * 2.9,
        l = n * (0.2 + 0.27 * rnd());
      const x0 = n / 2,
        y0 = n * 0.52,
        x1 = x0 + l * cos(a),
        y1 = y0 + l * sin(a) * 0.95;
      g.strokeStyle = '#8b7360';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + 0.5 * l * cos(a), y0 + 0.75 * l * sin(a), x1, y1);
      g.stroke();
      for (let i = 0; i < 40; i++) {
        const t = 0.25 + 0.8 * rnd(),
          x = x0 + (x1 - x0) * t + (rnd() - 0.5) * 46,
          y = y0 + (y1 - y0) * t + (rnd() - 0.5) * 40;
        const down = PI / 2 + (rnd() - 0.5) * 1.5,
          len = 24 + 30 * rnd(),
          w = 2.7 + 2.5 * rnd();
        const v = 118 + 88 * rnd();
        g.fillStyle = `rgb(${v * 0.93},${v},${v * 0.72})`;
        g.beginPath();
        g.moveTo(x, y);
        const ex = x + len * cos(down),
          ey = y + len * sin(down),
          px = -sin(down) * w,
          py = cos(down) * w,
          mx = x + 0.42 * len * cos(down),
          my = y + 0.42 * len * sin(down),
          curl = (rnd() - 0.5) * 9;
        g.quadraticCurveTo(mx + px + curl, my + py, ex, ey);
        g.quadraticCurveTo(mx - px + curl, my - py, x, y);
        g.fill();
      }
    }
  });
}
/** Fine, dense foliage for the native pines, and with rounder marks for the saltbush. */
export function sprig(round) {
  const rnd = stream(round ? 31 : 53);
  return canvas(256, 256, (g, n) => {
    for (let i = 0; i < (round ? 760 : 1250); i++) {
      const a = rnd() * 2 * PI,
        r = Math.sqrt(rnd()) * n * 0.46 * (0.76 + 0.24 * sin(a * 5 + 1) * cos(a * 3));
      const x = n / 2 + r * cos(a),
        y = n / 2 + r * sin(a),
        v = 105 + 115 * rnd() - 0.18 * (y - n / 2);
      g.fillStyle = `rgb(${v},${v},${v * 0.94})`;
      g.strokeStyle = g.fillStyle;
      g.beginPath();
      if (round) {
        g.ellipse(x, y, 2.4 + 2.6 * rnd(), 4 + 4 * rnd(), rnd() * PI, 0, 2 * PI);
        g.fill();
      } else {
        g.lineWidth = 1.5;
        g.moveTo(x, y);
        g.lineTo(x + 13 * cos(a + rnd() - 0.5), y + 13 * sin(a + rnd() - 0.5) - 3);
        g.stroke();
      }
    }
  });
}
/** Smooth cream and grey bark, with old brown plates near the foot of the picture. */
export function bark() {
  const rnd = stream(19);
  const t = canvas(256, 1024, (g, w, h) => {
    g.fillStyle = '#d9cdbb';
    g.fillRect(0, 0, w, h);
    const streak = (x, y, rx, ry, c) => {
      g.fillStyle = c;
      // Draw across the joins so the picture wraps around the trunk and up it.
      for (const dx of [-w, 0, w])
        for (const dy of [-h, 0, h]) {
          g.beginPath();
          g.ellipse(x + dx, y + dy, rx, ry, 0.08 * sin(y), 0, 2 * PI);
          g.fill();
        }
    };
    const tones = ['#b9a99266', '#efe6d877', '#a1978d5c', '#c79b7855', '#f4ead655', '#8d837a44'];
    for (let i = 0; i < 260; i++)
      streak(rnd() * w, rnd() * h, 6 + 26 * rnd(), 24 + 120 * rnd(), tones[Math.floor(rnd() * tones.length)]);
    for (let i = 0; i < 700; i++)
      streak(rnd() * w, rnd() * h, 0.6 + 1.8 * rnd(), 5 + 44 * rnd(), i % 3 ? '#6b5a4a50' : '#fff6e466');
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
