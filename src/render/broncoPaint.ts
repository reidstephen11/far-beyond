import * as THREE from 'three';
import { broncoCabin, broncoTuning } from '../data/bronco';
import type { Surface } from './measuredPanels';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** Ford's 1972 press photograph: a gold wagon with the white hardtop and bright trim. */
export const broncoColors = {
  paint: new THREE.Color('#B78B2F'),
  shade: new THREE.Color('#7E5F20'),
  roof: new THREE.Color('#EFEBDC'),
  grille: new THREE.Color('#E6E4DA'),
  chrome: new THREE.Color('#D3D7D6'),
  steel: new THREE.Color('#8D9290'),
  frame: new THREE.Color('#26282A'),
  rubber: new THREE.Color('#1C1E1F'),
  well: new THREE.Color('#222526'),
  glass: new THREE.Color('#405058'),
  red: new THREE.Color('#B3201C'),
  amber: new THREE.Color('#EE8A1E'),
  lamp: new THREE.Color('#E8E9DF'),
  vinyl: new THREE.Color('#B59A6A'),
  trim: new THREE.Color('#8C744A'),
};

const SIZE = 1024;
// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  plate: [12, 12, 420, 210],
  ford: [444, 12, 560, 150],
  bar: [444, 174, 560, 70],
  script: [12, 236, 420, 130],
  engine: [444, 256, 200, 80],
  speed: [12, 380, 336, 336],
  rpm: [360, 380, 336, 336],
  oil: [708, 380, 212, 212],
  radio: [708, 604, 300, 90],
};
export type Print = keyof typeof prints;

/** Draws the badges, plate and instrument faces into the paint's one texture. */
export function broncoFinish(mat: THREE.MeshPhysicalMaterial): void {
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
    draw(w, h);
    c.restore();
  };
  const clear = (w: number, h: number) => c.clearRect(-5, -5, w + 10, h + 10);
  // The plate reads as it does in Ford's photograph.
  label('plate', (w, h) => {
    c.fillStyle = '#f3f1e6';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = c.fillStyle = '#23262a';
    c.lineWidth = 7;
    c.strokeRect(9, 9, w - 18, h - 18);
    c.font = 'bold 172px "Arial Narrow", Arial, sans-serif';
    c.fillText('1972', w / 2, h * 0.54, w - 66);
  });
  const spread = (word: string, w: number, h: number, size: number, fill: string, wide: number) => {
    const step = w / word.length;
    c.font = `900 ${size}px "Arial Narrow", Arial, sans-serif`;
    Array.from(word).forEach((ch, i) => {
      c.fillStyle = fill;
      c.fillText(ch, (i + 0.5) * step, h * 0.54, step * wide);
    });
  };
  label('ford', (w, h) => {
    clear(w, h);
    spread('FORD', w, h, 186, '#f2efe4', 0.66);
  });
  label('bar', (w, h) => {
    clear(w, h);
    spread('FORD', w, h, 84, '#b3241e', 0.62);
  });
  label('script', (w, h) => {
    clear(w, h);
    // The small red and white emblem beside the word.
    c.fillStyle = '#eef0ec';
    c.fillRect(2, 2, 74, 62);
    c.fillStyle = '#a8231f';
    c.fillRect(9, 9, 60, 24);
    c.fillStyle = '#3a4650';
    c.fillRect(9, 38, 60, 19);
    c.font = 'italic 700 106px "Brush Script MT", "Segoe Script", "URW Chancery L", Georgia, serif';
    for (const [dx, dy, fill] of [
      [3, 4, '#4b3a17'],
      [0, 0, '#eef0ec'],
    ] as const) {
      c.fillStyle = fill;
      c.fillText('Bronco', w * 0.54 + dx, h * 0.54 + dy, w - 56);
    }
    // The stroke that runs back under the word.
    c.lineWidth = 7;
    c.strokeStyle = '#eef0ec';
    c.beginPath();
    c.moveTo(w * 0.26, h * 0.95);
    c.quadraticCurveTo(w * 0.6, h * 0.86, w * 0.97, h * 0.89);
    c.stroke();
  });
  label('engine', (w, h) => {
    clear(w, h);
    c.font = 'italic 900 78px Arial, sans-serif';
    c.fillStyle = '#eef0ec';
    c.fillText('302', w / 2, h * 0.55, w - 16);
  });
  for (const id of ['speed', 'rpm', 'oil'] as const)
    label(id, (w, h) => {
      const d = broncoCabin.dials[id];
      c.fillStyle = '#171a1a';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.translate(w / 2, h / 2);
      const radius = w / 2,
        count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = DIAL_START + (DIAL_SWEEP * i) / count,
          major = n % d.major === 0;
        c.fillStyle = id === 'rpm' && n >= broncoTuning.engine.redlineRpm ? '#ff6f45' : '#f4f1df';
        c.save();
        c.rotate(a);
        c.fillRect(major ? -3 : -1.5, -radius * 0.93, major ? 6 : 3, radius * (major ? 0.14 : 0.08));
        c.restore();
        if (!major) continue;
        const text = id === 'rpm' ? String(n / 1000) : id === 'oil' ? ['L', '', 'H'][n / d.major] : String(n);
        c.font = 'bold 29px Arial, sans-serif';
        c.fillText(text, Math.sin(a) * radius * 0.64, -Math.cos(a) * radius * 0.64);
      }
      c.fillStyle = '#d9d4bd';
      c.font = 'bold 20px Arial, sans-serif';
      c.fillText({ speed: 'km/h', rpm: 'RPM × 1000', oil: 'OIL' }[id], 0, radius * 0.45);
    });
  label('radio', (w, h) => {
    c.fillStyle = '#20241f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#efdcae';
    c.font = 'bold 25px Arial, sans-serif';
    c.fillText('54  60  70  80  100  140  160', w / 2, 27, w - 18);
    for (let i = 0; i <= 28; i++) c.fillRect(10 + i * 10, 50, 2, i % 4 ? 10 : 24);
    c.fillStyle = '#e3582e';
    c.fillRect(168, 8, 4, 74);
  });
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  mat.map = map;
  mat.alphaTest = 0.4;
  mat.addEventListener('dispose', () => map.dispose());
}

/** Prints a label on a surface: `at` gives the point for a share of the way along it and up it. */
export function printOn(
  b: VehicleBuilder,
  id: Print,
  zone: number,
  at: Surface,
  columns = 8,
  slot: number = M.Paint,
): void {
  const [u, w0, w, h] = prints[id];
  b.tag = zone;
  b.slot = slot as typeof b.slot;
  for (let i = 0; i < columns; i++) {
    const [l, r] = [i / columns, (i + 1) / columns],
      k = b.uvs.length;
    b.quad(at(l, 0), at(r, 0), at(r, 1), at(l, 1), new THREE.Color('white'));
    const [x0, x1] = [l, r].map((n) => (u + n * w) / SIZE),
      [y0, y1] = [1 - (w0 + h) / SIZE, 1 - w0 / SIZE];
    b.uvs.splice(k, 12, x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1);
  }
}

/** A flat label facing backwards from (x, y, z), in the builder's current frame. */
export function print(
  b: VehicleBuilder,
  id: Print,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  zone: number = Z.Trim,
): void {
  if (id === 'speed' || id === 'rpm' || id === 'oil') {
    // A round face, cut from the middle of its square print.
    const [u, t, w, h] = prints[id],
      n = 48;
    b.tag = zone;
    b.slot = M.DialMarks;
    const at = (a: number, r: number) =>
      new THREE.Vector3(x + (Math.cos(a) * r * width) / 2, y + (Math.sin(a) * r * height) / 2, z);
    const uv = (a: number, r: number) => [
      (u + (w / 2) * (1 + r * Math.cos(a))) / SIZE,
      1 - (t + (h / 2) * (1 - r * Math.sin(a))) / SIZE,
    ];
    for (let i = 0; i < n; i++) {
      const [p, q] = [i, i + 1].map((k) => (k / n) * 2 * Math.PI),
        k = b.uvs.length;
      b.tri(at(0, 0), at(p, 1), at(q, 1), new THREE.Color('white'));
      b.uvs.splice(k, 6, ...uv(0, 0), ...uv(p, 1), ...uv(q, 1));
    }
    return;
  }
  printOn(b, id, zone, (a, t) => new THREE.Vector3(x + (a - 0.5) * width, y + (t - 0.5) * height, z), 1);
}
