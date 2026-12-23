import * as THREE from 'three';
import { f150Cabin, f150Tuning } from '../data/f150';
import type { Surface } from './measuredPanels';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** Ford's two-tone for 1977: bright blue over and under a dark blue band, with bright mouldings. */
export const f150Colors = {
  paint: new THREE.Color('#2478A6'),
  dark: new THREE.Color('#172350'),
  shade: new THREE.Color('#1F5C7F'),
  chrome: new THREE.Color('#D3D7D6'),
  argent: new THREE.Color('#B9BEBE'),
  steel: new THREE.Color('#8D9290'),
  frame: new THREE.Color('#26282A'),
  rubber: new THREE.Color('#1C1E1F'),
  well: new THREE.Color('#222526'),
  liner: new THREE.Color('#23282E'),
  grille: new THREE.Color('#151718'),
  glass: new THREE.Color('#405862'),
  red: new THREE.Color('#B3201C'),
  amber: new THREE.Color('#EE8A1E'),
  lamp: new THREE.Color('#E8E9DF'),
  vinyl: new THREE.Color('#2F4763'),
  cloth: new THREE.Color('#5F7F9A'),
};

const SIZE = 1024;
// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  ford: [12, 12, 1000, 70],
  tail: [12, 94, 1000, 110],
  badge: [12, 216, 360, 160],
  plate: [384, 216, 380, 178],
  radio: [776, 216, 236, 80],
  speed: [12, 406, 320, 320],
  rpm: [344, 406, 320, 320],
  oil: [676, 406, 220, 220],
} as const;
type Print = keyof typeof prints;

/** Draws the badges, plate and instrument faces into the paint's one texture. */
export function f150Finish(mat: THREE.MeshPhysicalMaterial): void {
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
  // Separate letters, with the rest of the label cut away.
  const spread = (key: Print, size: number, ink: string) =>
    label(key, (w, h) => {
      c.clearRect(-4, -4, w + 8, h + 8);
      c.font = `900 ${size}px Arial, sans-serif`;
      c.fillStyle = ink;
      Array.from('FORD').forEach((ch, i) => {
        // Ford's letters are much wider than they are tall.
        c.save();
        c.translate(((i + 0.5) * w) / 4, h * 0.54);
        c.scale(1.55, 1);
        c.fillText(ch, 0, 0);
        c.restore();
      });
    });
  spread('ford', 76, '#e4e6e2');
  spread('tail', 104, '#17191b');
  label('badge', (w, h) => {
    c.clearRect(-4, -4, w + 8, h + 8);
    c.lineJoin = 'round';
    for (const [text, y, size] of [
      ['F150', 0.27, 74],
      ['RANGER', 0.74, 66],
    ] as const) {
      c.font = `900 ${size}px Arial, sans-serif`;
      c.lineWidth = 8;
      c.strokeStyle = '#22272b';
      c.strokeText(text, w / 2, h * y, w - 24);
      c.fillStyle = '#e4e6e2';
      c.fillText(text, w / 2, h * y, w - 24);
    }
  });
  label('plate', (w, h) => {
    c.fillStyle = '#f3f1e6';
    c.fillRect(0, 0, w, h);
    c.strokeStyle = c.fillStyle = '#23426b';
    c.lineWidth = 7;
    c.strokeRect(8, 8, w - 16, h - 16);
    c.font = 'bold 140px "Arial Narrow", Arial, sans-serif';
    c.fillText('1977', w / 2, h * 0.55, w - 60);
  });
  label('radio', (w, h) => {
    c.fillStyle = '#20241f';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#efdcae';
    c.font = 'bold 22px Arial, sans-serif';
    c.fillText('54  60  80  100  140  160', w / 2, 24, w - 16);
    for (let i = 0; i <= 22; i++) c.fillRect(8 + i * 10, 46, 2, i % 4 ? 9 : 22);
    c.fillStyle = '#e3582e';
    c.fillRect(128, 6, 4, 66);
  });
  for (const id of ['speed', 'rpm', 'oil'] as const)
    label(id, (w, h) => {
      const d = f150Cabin.dials[id];
      c.fillStyle = '#15181a';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.translate(w / 2, h / 2);
      const radius = w / 2,
        count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = DIAL_START + (DIAL_SWEEP * i) / count,
          major = n % d.major === 0;
        c.fillStyle = id === 'rpm' && n >= f150Tuning.engine.redlineRpm ? '#ff6f45' : '#f4f1df';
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
  slot: typeof b.slot = M.Paint,
): void {
  const [u, t, w, h] = prints[id];
  b.tag = zone;
  b.slot = slot;
  for (let i = 0; i < columns; i++) {
    const [l, r] = [i / columns, (i + 1) / columns],
      k = b.uvs.length;
    b.quad(at(l, 0), at(r, 0), at(r, 1), at(l, 1), new THREE.Color('white'));
    const [x0, x1] = [l, r].map((n) => (u + n * w) / SIZE),
      [y0, y1] = [1 - (t + h) / SIZE, 1 - t / SIZE];
    b.uvs.splice(k, 12, x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1);
  }
}

/** A flat label centred at (x, y, z), facing backwards (`dir` 1) or forwards (-1). */
export const print = (
  b: VehicleBuilder,
  id: Print,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  zone: number = Z.Trim,
  dir = 1,
  slot: typeof b.slot = M.Paint,
) =>
  printOn(b, id, zone, (a, t) => new THREE.Vector3(x + dir * (a - 0.5) * w, y + (t - 0.5) * h, z), 1, slot);
