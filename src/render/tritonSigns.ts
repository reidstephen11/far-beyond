import * as T from 'three';
import { tritonCabin } from '../data/triton';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// One sheet for all printed panels. Leave its lower left corner white for
// ordinary, unprinted paint (the builder gives it coordinates of -1, -1).
const size = 2048;
const panels = {
  left: [12, 12, 1944, 796],
  right: [12, 828, 1944, 796],
  rear: [12, 1644, 736, 390],
  door: [776, 1644, 542, 352],
  plate: [1340, 1644, 456, 150],
  bull: [1812, 1644, 216, 94],
  flap: [1564, 1917, 212, 96],
  badge: [1340, 1816, 398, 86],
  speed: [1812, 1760, 218, 218],
  rpm: [1340, 1916, 204, 124],
};
type Sign = keyof typeof panels;

export function printedPanel(
  b: VehicleBuilder,
  name: Sign,
  corners: T.Vector3Like[],
  color: T.Color,
  left = 0,
  top = 0,
  right = 1,
  bottom = 1,
) {
  const [x, y, w, h] = panels[name];
  const u = (n: number) => (x + w * n) / size,
    v = (n: number) => 1 - (y + h * n) / size;
  const start = b.uvs.length;
  b.slot = M.Paint;
  // Clockwise from top left, as viewed from outside.
  const [a, c, d, e] = corners;
  // Project onto the rear door in metres. Stretching the sign to the width
  // of each strip bends the letters where the canopy tapers.
  const tx = (point: T.Vector3Like, fallback: number) => u(name === 'rear' ? 0.5 + point.x / 1.86 : fallback);
  b.quad(a, e, d, c, color);
  b.uvs.splice(
    start,
    12,
    tx(a, left),
    v(top),
    tx(e, left),
    v(bottom),
    tx(d, right),
    v(bottom),
    tx(a, left),
    v(top),
    tx(d, right),
    v(bottom),
    tx(c, right),
    v(top),
  );
}

export function tritonFinish(paint: T.MeshPhysicalMaterial) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const red = '#e00026',
    ink = '#071324',
    white = '#ffffff';
  ctx.fillStyle = white;
  ctx.fillRect(0, 0, size, size);
  function panel(name: Sign, w: number, h: number, draw: () => void) {
    const [x, y, width, height] = panels[name];
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / w, height / h);
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.clip();
    draw();
    ctx.restore();
  }
  function path(d: string, colour: string) {
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(d));
  }
  function rect(x: number, y: number, w: number, h: number, col: string) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }
  function text(value: string, x: number, y: number, w: number, h: number, col: string, weight = 'bold') {
    ctx.save();
    ctx.fillStyle = col;
    ctx.font = weight + ' 100px Arial, sans-serif';
    const m = ctx.measureText(value);
    ctx.translate(x, y);
    ctx.scale(w / m.width, h / m.actualBoundingBoxAscent);
    ctx.fillText(value, 0, 0);
    ctx.restore();
  }
  function orkin(x: number, y: number, w: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 500, w / 500);
    path('M0 134 L250 0 500 134 250 268Z', '#e10621');
    text('ORKIN', 86, 182, 328, 99, white, '900');
    text('A U S T R A L I A', 78, 349, 344, 48, ink);
    ctx.restore();
  }
  // Tall tapered serifs and the open bowls on the two Ps in the reference.
  function ppm(x: number, y: number, w: number, h: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 790, h / 336);
    const p =
      'M0 0 H107 C240 0 223 203 83 181 C182 162 175 29 96 29 H62 V293 Q62 328 83 336 H1 Q22 327 22 293 V42 Q22 9 0 0';
    path(p, ink);
    ctx.translate(219, 0);
    path(p, red);
    ctx.translate(207, 0);
    path(
      'M0 0 H62 L146 249 220 0 H277 Q265 8 268 37 L278 202 242 236 228 72 145 336 125 315 40 72 29 292 Q27 325 47 336 H-20 Q1 324 3 292 L19 36 Q20 8 0 0',
      red,
    );
    path('M239 318 C248 152 342 244 357 130 Q381 316 239 318', '#00984a');
    path('M239 318 Q252 233 331 223 Q274 248 239 318', '#63c440');
    ctx.restore();
  }
  for (const name of ['left', 'right', 'rear'] as const) {
    const rear = name === 'rear',
      w = rear ? 1860 : 2420;
    panel(name, w, 990, () => {
      rect(0, 774, w, 216, ink);
      rect(0, 691, w, 39, red);
      if (!rear) {
        ctx.save();
        if (name === 'right') {
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
        }
        path('M0 0 H36 Q107 689 765 692 L765 727 H0Z', red);
        ctx.restore();
      }
      const logo = rear ? 978 : 1010,
        x = (w - logo) * 0.5 + (rear ? 0 : name === 'left' ? 56 : -56);
      ppm(x, 47, logo, 382);
      text('P R O T E C T A N T', x, 534, logo * 0.91, 80, ink, '900');
      text('PEST MANAGEMENT', x, 638, logo * 0.91, 78, '#a3122d', '500');
      orkin(x + logo * 0.965, 477, 200);
      const k = w / 1860;
      ctx.save();
      ctx.scale(k, 1);
      ctx.strokeStyle = white;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(86, 884, 60, 0, Math.PI * 2);
      ctx.stroke();
      path('M63 840 L76 835 87 859 73 870 Q78 891 99 901 L110 890 130 906 119 923 Q70 921 54 859Z', white);
      text('1300 552 532', 167, 929, 640, 101, white, '900');
      text('protectantpestmanagement.com', 1030, 912, 797, 65, white);
      ctx.restore();
    });
  }
  panel('door', 540, 365, () => orkin(20, 6, 500));
  panel('bull', 216, 94, () => {
    rect(0, 0, 216, 94, ink);
    text('B U L L', 16, 71, 184, 49, white, 'italic bold');
  });
  panel('flap', 212, 96, () => {
    text('BULL', 18, 58, 176, 51, '#8c202b', 'italic 900');
    text('1300 BULL MB', 14, 85, 184, 20, ink, 'bold');
  });
  panel('badge', 398, 86, () => text('TRITON', 10, 78, 372, 68, ink, 'italic 900'));
  panel('plate', 456, 150, () => {
    // Use a game plate rather than copying the road registration from the reference.
    text('PPM·RIDGE', 16, 111, 424, 99, '#701329');
    text('QUEENSLAND · SUNSHINE STATE', 18, 141, 420, 19, '#701329');
  });
  for (const key of ['speed', 'rpm'] as const) {
    const dial = tritonCabin.dials[key];
    panel(key, 200, 200, () => {
      rect(0, 0, 200, 200, '#1a2330');
      ctx.textAlign = 'center';
      ctx.font = 'bold 15px Arial, sans-serif';
      ctx.fillStyle = white;
      for (let n = 0; n <= dial.max; n += dial.major) {
        const a = DIAL_START + (n / dial.max) * DIAL_SWEEP;
        ctx.fillText(String(key === 'rpm' ? n / 1000 : n), 100 + 53 * Math.sin(a), 105 - 53 * Math.cos(a));
      }
      ctx.font = 'bold 12px Arial, sans-serif';
      ctx.fillText(key === 'speed' ? 'km/h' : '×1000', 100, 145);
      ctx.textAlign = 'left';
    });
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  paint.map = map;
}
