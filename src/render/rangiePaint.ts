import * as THREE from 'three';
import { rangieCabin, rangieTuning } from '../data/rangie';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Deeper green with a limestone roof and matching coach line. Keep the
// simulator's black pillars, silver Rostyles and tan vinyl.
export const rangieColors = {
  paint: new THREE.Color('#395F46'),
  roof: new THREE.Color('#E3D9BC'),
  /** The black pillars, roof rails, grille panel and bumpers. */
  pillar: new THREE.Color('#202322'),
  chrome: new THREE.Color('#C9CCC6'),
  bar: new THREE.Color('#232628'),
  rubber: new THREE.Color('#1D2021'),
  well: new THREE.Color('#25282A'),
  glass: new THREE.Color('#405769'),
  grille: new THREE.Color('#1A1C1D'),
  argent: new THREE.Color('#A4A8A3'),
  vinyl: new THREE.Color('#A8814F'),
  trim: new THREE.Color('#6B5637'),
  wheel: new THREE.Color('#A3A8A6'),
  steel: new THREE.Color('#8E938C'),
  red: new THREE.Color('#C32E22'),
  amber: new THREE.Color('#E97B1B'),
  lamp: new THREE.Color('#E3E4D6'),
};

// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  plate: [12, 12, 540, 178],
  name: [12, 202, 1000, 74],
  wing: [578, 12, 422, 76],
  engine: [578, 105, 220, 80],
  speed: [12, 292, 336, 336],
  rpm: [360, 292, 336, 336],
  oil: [710, 292, 212, 212],
  radio: [12, 648, 540, 128],
  bar: [578, 648, 292, 144],
};
type Print = keyof typeof prints;
export function rangieFinish(mat: THREE.MeshPhysicalMaterial) {
  if (typeof document === 'undefined') return;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1024, 1024);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const label = (key: Print, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = prints[key];
    c.save();
    c.translate(x, y);
    draw(w, h);
    c.restore();
  };
  // Fictional Queensland plate on the winch bar and lower tailgate.
  label('plate', (w, h) => {
    c.fillStyle = '#f4f0de';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 6;
    c.strokeStyle = c.fillStyle = '#681e2c';
    c.strokeRect(5, 5, w - 10, h - 10);
    c.font = 'bold 134px Arial, sans-serif';
    c.fillText('RANGIE', w / 2, 83, 488);
    c.font = 'bold 24px Arial, sans-serif';
    c.fillText('QUEENSLAND   •   SUNSHINE STATE', w / 2, 149);
  });
  for (const key of ['name', 'wing', 'engine'] as const)
    label(key, (w, h) => {
      // Individual silver letters above the paint. The small badges have enamel backing.
      if (key === 'name') c.clearRect(-4, -4, w + 8, h + 8);
      else {
        c.fillStyle = '#1a2321';
        c.fillRect(0, 0, w, h);
      }
      const text = key === 'engine' ? '3.5 V8' : 'RANGE ROVER';
      c.font = 'bold ' + (key === 'name' ? 83 : 50) + 'px Arial, sans-serif';
      const step = w / text.length;
      Array.from(text).forEach((ch, i) => {
        const x = (i + 0.5) * step;
        c.fillStyle = '#141d1b';
        c.fillText(ch, x + 3, h * 0.57, step * 0.9);
        c.fillStyle = '#e5e5d7';
        c.fillText(ch, x, h * 0.53, step * 0.9);
      });
    });
  for (const id of ['speed', 'rpm', 'oil'] as const)
    label(id, (w, h) => {
      const d = rangieCabin.dials[id];
      c.fillStyle = '#151919';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.translate(w / 2, h / 2);
      const radius = w / 2;
      const count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor;
        const a = DIAL_START + (DIAL_SWEEP * i) / count;
        const major = n % d.major === 0;
        c.fillStyle = id === 'rpm' && n >= rangieTuning.engine.redlineRpm ? '#ff774c' : '#fff6d4';
        c.save();
        c.rotate(a);
        c.fillRect(major ? -3 : -1.5, -radius * 0.92, major ? 6 : 3, radius * (major ? 0.135 : 0.078));
        c.restore();
        if (major) {
          const txt =
            id === 'rpm' ? String(n / 1000) : id === 'oil' ? ['L', '', 'H'][n / d.major] : String(n);
          c.font = 'bold 27px Arial, sans-serif';
          c.fillText(txt, Math.sin(a) * radius * 0.64, -Math.cos(a) * radius * 0.64);
        }
      }
      c.fillStyle = '#e4dfc8';
      c.font = 'bold 19px Arial, sans-serif';
      c.fillText({ speed: 'km/h', rpm: 'RPM × 1000', oil: 'OIL' }[id], 0, radius * 0.43);
    });
  label('radio', (w, h) => {
    c.fillStyle = '#1c211c';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#f5d8a0';
    c.font = 'bold 36px Arial, sans-serif';
    c.fillText('88   92   96   100   104   108', w / 2, 36);
    for (let i = 0; i <= 50; i++) c.fillRect(20 + i * 10, 72, 3, i % 5 ? 14 : 33);
    c.fillStyle = '#e3582e';
    c.fillRect(311, 9, 6, 110);
  });
  label('bar', (w, h) => {
    c.clearRect(-4, -4, w + 8, h + 8);
    c.beginPath();
    c.roundRect(5, 5, w - 10, h - 10, 38);
    c.fillStyle = '#c4261c';
    c.fill();
    c.lineWidth = 9;
    c.strokeStyle = '#eceadb';
    c.stroke();
    c.fillStyle = '#f3eedc';
    c.fillRect(20, 21, w - 40, h - 42);
    c.fillStyle = '#15191b';
    c.font = '900 109px Arial, sans-serif';
    c.fillText('ARB', w / 2, h * 0.56, w - 49);
  });
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  mat.map = map;
  mat.alphaTest = 0.4;
  mat.addEventListener('dispose', () => map.dispose());
}

// Local +z is the printed face. Rotate the whole panel for the nose and wings.
export function print(
  b: VehicleBuilder,
  id: Print,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  zone: number,
) {
  const [u, v, w, h] = prints[id];
  const i = b.uvs.length;
  b.tag = zone;
  b.slot = id === 'speed' || id === 'rpm' || id === 'oil' ? M.DialMarks : M.Paint;
  const pt = (s: number, t: number) => ({ x: x + (s * width) / 2, y: y + (t * height) / 2, z });
  b.quad(pt(-1, -1), pt(1, -1), pt(1, 1), pt(-1, 1), new THREE.Color('white'));
  const l = u / 1024,
    r = (u + w) / 1024,
    t = 1 - v / 1024,
    d = 1 - (v + h) / 1024;
  b.uvs.splice(i, 12, l, d, r, d, r, t, l, d, r, t, l, t);
}

/** Letters on a curved panel: `at` gives the point for a share of the way along them, and up them. */
export function printOn(
  b: VehicleBuilder,
  id: Print,
  zone: number,
  at: (along: number, rise: number) => THREE.Vector3,
) {
  const [u, v, w, h] = prints[id],
    columns = 10,
    rows = 2;
  b.tag = zone;
  b.slot = M.Paint;
  for (let i = 0; i < columns; i++)
    for (let j = 0; j < rows; j++) {
      const [l, r] = [i / columns, (i + 1) / columns],
        [d, t] = [j / rows, (j + 1) / rows],
        k = b.uvs.length;
      b.quad(at(l, d), at(r, d), at(r, t), at(l, t), new THREE.Color('white'));
      const [x0, x1] = [l, r].map((n) => (u + n * w) / 1024),
        [y0, y1] = [d, t].map((n) => 1 - (v + (1 - n) * h) / 1024);
      b.uvs.splice(k, 12, x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1);
    }
}

export function rangiePlate(b: VehicleBuilder, x: number, y: number, z: number, dir: number) {
  const zone = dir > 0 ? Z.Rear : Z.Front;
  b.push()
    .translate(x, y, z)
    .rotate(0, dir > 0 ? 0 : Math.PI, 0);
  b.block(0, 0, 0, 0.389, 0.139, 0.016, rangieColors.rubber, M.Rubber, zone, 0.008);
  print(b, 'plate', 0, 0, 0.009, 0.373, 0.123, zone);
  for (const side of [-1, 1])
    b.rod(
      { x: side * 0.175, y: 0, z: 0.009 },
      { x: side * 0.175, y: 0, z: 0.012 },
      0.004,
      rangieColors.chrome,
      M.Metal,
      zone,
    );
  b.pop();
}
