import * as THREE from 'three';
import { sooty80Cabin, sooty80Tuning } from '../data/sooty80';
import type { Surface } from './measuredPanels';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** Satin silver blue, with textured black steel and flares, black wheels and grey cloth. */
export const sooty80Colors = {
  paint: new THREE.Color('#8E99A4'),
  powder: new THREE.Color('#323538'),
  flare: new THREE.Color('#383B3E'),
  black: new THREE.Color('#1B1D1F'),
  rubber: new THREE.Color('#17191A'),
  chassis: new THREE.Color('#222426'),
  well: new THREE.Color('#1C1E1F'),
  steel: new THREE.Color('#8F9594'),
  chrome: new THREE.Color('#D3D8DA'),
  bowl: new THREE.Color('#8A9398'),
  surround: new THREE.Color('#3E4246'),
  strip: new THREE.Color('#BDB8A8'),
  glass: new THREE.Color('#0E1214'),
  screen: new THREE.Color('#1A2326'),
  lens: new THREE.Color('#C9CECD'),
  lamp: new THREE.Color('#ECEFED'),
  red: new THREE.Color('#A61B18'),
  amber: new THREE.Color('#E07A18'),
  orange: new THREE.Color('#E0662A'),
  hook: new THREE.Color('#D92A20'),
  copper: new THREE.Color('#A8623C'),
  canvas: new THREE.Color('#2A2D2B'),
  cloth: new THREE.Color('#5B5F62'),
  bolster: new THREE.Color('#3B3E41'),
  trim: new THREE.Color('#4A4D50'),
  dash: new THREE.Color('#2C2F31'),
  liner: new THREE.Color('#A5A59E'),
};
const C = sooty80Colors;

const SIZE = 1024;
// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  plate: [12, 12, 480, 172],
  strip: [504, 12, 508, 100],
  drive: [504, 124, 508, 60],
  tail: [504, 196, 508, 60],
  speed: [12, 268, 300, 300],
  rpm: [324, 268, 300, 300],
  oil: [636, 268, 180, 180],
  fuel: [828, 268, 180, 180],
  screen: [636, 460, 372, 210],
  shift: [324, 580, 120, 120],
} as const;
export type Sooty80Print = keyof typeof prints;

/** Draws the plate, badges and instrument faces into the paint's one texture. */
export function sooty80Finish(mat: THREE.MeshPhysicalMaterial): void {
  if (typeof document === 'undefined') return;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = SIZE;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, SIZE, SIZE);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = (key: Sooty80Print, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = prints[key];
    c.save();
    c.translate(x, y);
    draw(w, h);
    c.restore();
  };
  // Maroon on white, as Queensland's are, with the truck's nickname for a number.
  label('plate', (w, h) => {
    c.fillStyle = '#f3f1e8';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.strokeStyle = c.fillStyle = '#7a1c33';
    c.lineWidth = 5;
    c.strokeRect(7, 7, w - 14, h - 14);
    c.font = 'bold 118px "Arial Narrow", Arial, sans-serif';
    const step = 76;
    [...'SOOTY'].forEach((ch, i) => c.fillText(ch, w / 2 + (i - 2) * step, 72, 58));
    c.font = 'bold 23px Arial, sans-serif';
    c.fillText('QUEENSLAND - SUNSHINE STATE', w / 2, h - 25, w - 60);
  });
  // The sun strip across the top of the windscreen.
  label('strip', (w, h) => {
    c.fillStyle = '#1c7c3a';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#f2f2ea';
    c.fillRect(110, 14, w - 220, h - 28);
    c.fillStyle = '#b3202a';
    c.font = 'italic 900 70px Arial, sans-serif';
    c.fillText('SOOTY', w / 2, h / 2 + 3, w - 250);
  });
  label('drive', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#26282a';
    c.font = '900 50px Arial, sans-serif';
    c.fillText('FOUR WHEEL DRIVE', w / 2, h / 2 + 2, w - 8);
  });
  label('tail', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#d5d9d8';
    c.font = '900 46px Arial, sans-serif';
    c.fillText('LAND CRUISER', w / 2, h / 2 + 2, w - 10);
  });
  for (const id of ['speed', 'rpm', 'oil', 'fuel'] as const)
    label(id, (w, h) => {
      const small = id === 'oil' || id === 'fuel';
      const d = id === 'fuel' ? sooty80Cabin.dials.oil : sooty80Cabin.dials[id];
      c.fillStyle = '#0f1112';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.translate(w / 2, h / 2);
      const radius = w / 2,
        count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = DIAL_START + (DIAL_SWEEP * i) / count,
          major = n % d.major === 0;
        c.fillStyle = id === 'rpm' && n >= sooty80Tuning.engine.redlineRpm ? '#ff5a3c' : '#f1f3ee';
        c.save();
        c.rotate(a);
        c.fillRect(major ? -3 : -1.5, -radius * 0.93, major ? 6 : 3, radius * (major ? 0.15 : 0.08));
        c.restore();
        if (!major) continue;
        const ends = id === 'fuel' ? ['E', '', 'F'] : ['L', '', 'H'];
        const text = id === 'rpm' ? String(n / 1000) : small ? ends[Math.round(n / d.major)] : String(n);
        c.font = `bold ${small ? 26 : 27}px Arial, sans-serif`;
        c.fillText(text, Math.sin(a) * radius * 0.64, -Math.cos(a) * radius * 0.64);
      }
      c.fillStyle = '#c7ccc8';
      c.font = 'bold 18px Arial, sans-serif';
      c.fillText({ speed: 'km/h', rpm: '×1000r/min', oil: 'OIL', fuel: 'FUEL' }[id], 0, radius * 0.45);
    });
  // The touchscreen: a map with a track winding across it.
  label('screen', (w, h) => {
    c.fillStyle = '#1d2a24';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      c.strokeStyle = i % 2 ? '#33503f' : '#2a4335';
      c.beginPath();
      c.moveTo(0, 30 + i * 34);
      c.bezierCurveTo(w * 0.3, -20 + i * 40, w * 0.6, 90 + i * 30, w, 10 + i * 36);
      c.stroke();
    }
    c.strokeStyle = '#e8a13a';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(40, h);
    c.bezierCurveTo(80, 90, 190, 190, 210, 105);
    c.bezierCurveTo(225, 40, 300, 90, 330, 0);
    c.stroke();
    c.fillStyle = '#4fb3ff';
    c.beginPath();
    c.arc(207, 112, 11, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#11171a';
    c.fillRect(-3, -3, w + 6, 34);
    c.fillStyle = '#e6ebe8';
    c.font = 'bold 22px Arial, sans-serif';
    c.fillText('10:15', w - 45, 16);
  });
  label('shift', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#eceee9';
    c.font = 'bold 30px Arial, sans-serif';
    for (const [text, x, y] of [
      ['1', 24, 24],
      ['2', 24, 96],
      ['3', 60, 24],
      ['4', 60, 96],
      ['5', 96, 24],
      ['R', 96, 96],
    ] as const)
      c.fillText(text, x, y);
    c.fillRect(22, 58, 76, 4);
    for (const x of [22, 58, 94]) c.fillRect(x, 42, 4, 36);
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
  id: Sooty80Print,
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
  id: Sooty80Print,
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

/** A round instrument face, so its corners don't show outside the bezel. */
export function dialFace(
  b: VehicleBuilder,
  id: 'speed' | 'rpm' | 'oil' | 'fuel',
  x: number,
  y: number,
  z: number,
  r: number,
): void {
  const [u, t, w, h] = prints[id],
    n = 48;
  b.tag = Z.Trim;
  b.slot = M.DialMarks;
  const rim = (i: number) => {
    const a = (i / n) * 2 * Math.PI;
    return [Math.cos(a), Math.sin(a)];
  };
  for (let i = 0; i < n; i++) {
    const points = [[0, 0], rim(i), rim(i + 1)],
      k = b.uvs.length;
    const [a, c, d] = points.map(([px, py]) => new THREE.Vector3(x + px * r, y + py * r, z));
    b.tri(a, c, d, new THREE.Color('white'));
    b.uvs.splice(
      k,
      6,
      ...points.flatMap(([px, py]) => [
        (u + (w / 2) * (1 + px * 0.99)) / SIZE,
        1 - (t + (h / 2) * (1 - py * 0.99)) / SIZE,
      ]),
    );
  }
}

/** The number plate on its black backing, facing backwards (`dir` 1) or forwards (-1). */
export function sooty80Plate(b: VehicleBuilder, x: number, y: number, z: number, dir: number): void {
  const zone = dir > 0 ? Z.Rear : Z.Front;
  b.block(x, y, z, 0.38, 0.142, 0.01, C.rubber, M.Rubber, zone, 0.004);
  print(b, 'plate', x, y, z + dir * 0.0065, 0.37, 0.1326, zone, dir);
}
