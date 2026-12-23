import * as THREE from 'three';
import { fj40Cabin, fj40Tuning } from '../data/vehicles';
import { pal } from './colors';
import type { Surface } from './measuredPanels';
import { DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleMaterial as M, type VehicleBuilder } from './vehicleGeometry';

const paint = pal('vehicleBody').clone();

/** A late-1970s hardtop in beige with the white roof, bezel and wheels. */
export const fj40Colors = {
  paint,
  shade: paint.clone().multiplyScalar(0.62),
  under: paint.clone().multiplyScalar(0.4),
  roof: pal('vehicleRoof').clone().lerp(new THREE.Color(0xfcfaf0), 0.34),
  bezel: new THREE.Color('#F3F1E8'),
  chrome: new THREE.Color('#D0D2CE'),
  steel: new THREE.Color('#8F9390'),
  bumper: new THREE.Color('#A9ACA9'),
  casing: new THREE.Color('#4A4D4D'),
  frame: new THREE.Color('#1F2223'),
  rubber: new THREE.Color('#1C1D1C'),
  well: new THREE.Color('#1B1D1D'),
  glass: new THREE.Color('#9CB9B5'),
  red: new THREE.Color('#B3201C'),
  amber: new THREE.Color('#EE7E1A'),
  lamp: new THREE.Color('#E8E9E0'),
  vinyl: new THREE.Color('#77705B'),
  mat: new THREE.Color('#2A2C2A'),
};

const SIZE = 1024;
// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  mesh: [12, 12, 520, 200],
  slot: [12, 228, 240, 60],
  intake: [268, 228, 264, 60],
  toyota: [548, 12, 460, 84],
  plate: [548, 112, 300, 76],
  emblem: [864, 112, 144, 100],
  script: [548, 228, 420, 80],
  speed: [12, 304, 400, 300],
  rpm: [428, 324, 240, 150],
  oil: [684, 324, 240, 150],
  data: [428, 490, 240, 110],
};
export type Print = keyof typeof prints;

/** Draws the grille mesh, the badges and the instrument faces into the paint's one texture. */
export function fj40Finish(mat: THREE.MeshPhysicalMaterial): void {
  if (typeof document === 'undefined') return;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = SIZE;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, SIZE, SIZE);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = (key: Print, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = prints[key];
    c.save();
    c.translate(x, y);
    c.beginPath();
    c.rect(-6, -6, w + 12, h + 12);
    c.clip();
    draw(w, h);
    c.restore();
  };
  const clear = (w: number, h: number) => c.clearRect(-5, -5, w + 10, h + 10);
  // Expanded steel mesh: black diamonds between dark strands.
  const weave = (w: number, h: number, step: number) => {
    c.save();
    c.fillStyle = '#060707';
    c.fillRect(-6, -6, w + 12, h + 12);
    c.strokeStyle = '#34383a';
    c.lineWidth = step * 0.24;
    c.beginPath();
    for (let x = -h * 2; x < w + h * 2; x += step) {
      c.moveTo(x, -6);
      c.lineTo(x + (h + 12) * 1.7, h + 6);
      c.moveTo(x, h + 6);
      c.lineTo(x + (h + 12) * 1.7, -6);
    }
    c.stroke();
    c.restore();
  };
  label('mesh', (w, h) => weave(w, h, 23));
  label('slot', (w, h) => weave(w, h, 27));
  label('intake', (w, h) => weave(w, h, 21));
  const spread = (word: string, w: number, y: number, font: string, fill: string, wide: number) => {
    const step = w / word.length;
    c.font = font;
    c.fillStyle = fill;
    Array.from(word).forEach((ch, i) => c.fillText(ch, (i + 0.5) * step, y, step * wide));
  };
  label('toyota', (w, h) => {
    clear(w, h);
    spread('TOYOTA', w, h * 0.56, '900 100px "Arial Black", Arial, sans-serif', '#f1efe2', 0.8);
  });
  // The pressed name plate on the rear corner.
  label('plate', (w, h) => {
    c.fillStyle = '#c9cbc4';
    c.fillRect(-4, -4, w + 8, h + 8);
    c.strokeStyle = '#83867f';
    c.lineWidth = 4;
    c.strokeRect(4, 4, w - 8, h - 8);
    spread('TOYOTA', w, h * 0.55, '900 62px "Arial Black", Arial, sans-serif', '#25282a', 0.86);
  });
  label('emblem', (w, h) => {
    clear(w, h);
    c.fillStyle = '#c3c6c4';
    c.beginPath();
    c.arc(44, 40, 38, 0, Math.PI * 2);
    c.fill();
    c.fillRect(44, 34, w - 46, h - 38);
    c.fillStyle = '#8f2a22';
    c.font = 'bold 62px Georgia, serif';
    c.fillText('4', 42, 42);
    c.fillStyle = '#3b3f40';
    c.font = 'bold 27px Arial, sans-serif';
    c.fillText('WHEEL', 98, 52, 82);
    c.fillText('DRIVE', 98, 80, 82);
  });
  label('script', (w, h) => {
    clear(w, h);
    c.fillStyle = '#cfd2d0';
    c.fillRect(2, 12, 84, 30);
    c.fillStyle = '#23282a';
    c.font = 'bold 20px Arial, sans-serif';
    c.fillText('TOYOTA', 44, 28, 76);
    c.font = 'italic 700 66px "Brush Script MT", "Segoe Script", "URW Chancery L", Georgia, serif';
    for (const [dx, dy, fill] of [
      [2.5, 3, '#4b4636'],
      [0, 0, '#dfe2df'],
    ] as const) {
      c.fillStyle = fill;
      c.fillText('Land Cruiser', 252 + dx, h * 0.55 + dy, 322);
    }
  });
  // The gauges: a fan speedometer over two long windows, cream on black.
  const cream = '#f2eed9';
  const fan = (
    key: 'speed' | 'rpm' | 'oil',
    text: (n: number) => string,
    { long, short, size, ring }: { long: number; short: number; size: number; ring: number },
  ) =>
    label(key, (w, h) => {
      const d = fj40Cabin.dials[key],
        [, , width] = faces[key],
        scale = w / width,
        [cx, cy] = [w / 2, h / 2 - (d.y! - faces[key][1]) * scale],
        radius = d.radius * scale;
      c.fillStyle = '#121414';
      c.fillRect(-3, -3, w + 6, h + 6);
      const sweep = d.sweep ?? DIAL_SWEEP;
      c.save();
      c.translate(cx, cy);
      const count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = sweep * (i / count - 0.5),
          major = Math.abs(n / d.major - Math.round(n / d.major)) < 1e-6;
        const hot = (key === 'rpm' && n >= fj40Tuning.engine.redlineRpm) || (key === 'oil' && i === 0);
        c.fillStyle = hot ? '#ff6f45' : cream;
        c.save();
        c.rotate(a);
        c.fillRect(major ? -2.6 : -1.3, -radius * ring, major ? 5.2 : 2.6, radius * (major ? long : short));
        c.restore();
        if (!major || !text(n)) continue;
        c.font = `bold ${size}px Arial, sans-serif`;
        const r = radius * (ring - long) - size * 0.72;
        c.fillText(text(n), Math.sin(a) * r, -Math.cos(a) * r);
      }
      c.restore();
      c.fillStyle = '#d9d4bd';
    });
  fan('speed', String, { long: 0.13, short: 0.07, size: 27, ring: 1 });
  fan('rpm', (n) => String(n / 1000), { long: 0.17, short: 0.1, size: 24, ring: 1 });
  fan('oil', (n) => ['L', '', 'H'][Math.round(n * 2)], { long: 0.17, short: 0.1, size: 24, ring: 1 });
  const caption = (key: 'speed' | 'rpm' | 'oil', text: string, x: number, y: number, size: number) =>
    label(key, (w, h) => {
      c.fillStyle = '#d9d4bd';
      c.font = `bold ${size}px Arial, sans-serif`;
      c.fillText(text, w * x, h * y);
    });
  caption('speed', 'km/h', 0.5, 0.62, 22);
  caption('rpm', 'RPM × 1000', 0.5, 0.9, 17);
  caption('oil', 'OIL', 0.5, 0.9, 19);
  // The shift pattern and warning plate on the dash, too small to read, as on the real truck.
  label('data', (w, h) => {
    c.fillStyle = '#b8bab4';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#23272a';
    c.fillRect(8, 8, w - 16, h - 16);
    c.fillStyle = '#d6d6cc';
    c.font = 'bold 17px Arial, sans-serif';
    c.fillText('TOYOTA LAND CRUISER', w / 2, 24, w - 30);
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 9; k++) c.fillRect(20 + k * 23, 42 + row * 12, 9 + ((row * 5 + k * 7) % 12), 4);
  });
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  mat.map = map;
  mat.alphaTest = 0.4;
  mat.addEventListener('dispose', () => map.dispose());
}

/** The gauges' windows on the dash: centre x and y, width and height. */
export const faces = {
  speed: [0.38, 0.79, 0.184, 0.138],
  rpm: [0.294, 0.689, 0.096, 0.06],
  oil: [0.466, 0.689, 0.096, 0.06],
} as const;

/** Prints a label on a surface: `at` gives the point for a share of the way along it and up it. */
export function printOn(
  b: VehicleBuilder,
  id: Print,
  zone: number,
  at: Surface,
  columns = 8,
  slot: number = M.Paint,
): void {
  const [u, t0, w, h] = prints[id];
  b.tag = zone;
  b.slot = slot as typeof b.slot;
  for (let i = 0; i < columns; i++) {
    const [l, r] = [i / columns, (i + 1) / columns],
      k = b.uvs.length;
    b.quad(at(l, 0), at(r, 0), at(r, 1), at(l, 1), new THREE.Color('white'));
    const [x0, x1] = [l, r].map((n) => (u + n * w) / SIZE),
      [y0, y1] = [1 - (t0 + h) / SIZE, 1 - t0 / SIZE];
    b.uvs.splice(k, 12, x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1);
  }
}

/** A flat label facing backwards from (x, y, z). */
export function print(
  b: VehicleBuilder,
  id: Print,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  slot: number = M.Paint,
): void {
  printOn(
    b,
    id,
    Z.Trim,
    (a, t) => new THREE.Vector3(x + (a - 0.5) * width, y + (t - 0.5) * height, z),
    1,
    slot,
  );
}
