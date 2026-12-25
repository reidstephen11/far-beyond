import * as THREE from 'three';
import { pradoCabin, pradoTuning } from '../data/prado';
import type { Surface } from './measuredPanels';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** White, with dark door frames and glass, black steel and plastic, and bronze-grey wheels. */
export const pradoColors = {
  paint: new THREE.Color('#E6E7E2'),
  shade: new THREE.Color('#D3D4CF'),
  frame: new THREE.Color('#33373A'),
  black: new THREE.Color('#1D1F21'),
  steel: new THREE.Color('#8D9290'),
  chassis: new THREE.Color('#26282A'),
  powder: new THREE.Color('#2A2D2F'),
  chrome: new THREE.Color('#D5D9DA'),
  rubber: new THREE.Color('#1B1D1E'),
  well: new THREE.Color('#212425'),
  glass: new THREE.Color('#0D1012'),
  screen: new THREE.Color('#182023'),
  wheel: new THREE.Color('#625C55'),
  lampBody: new THREE.Color('#9AA4A9'),
  bowl: new THREE.Color('#7E888E'),
  lens: new THREE.Color('#B4B8B5'),
  lamp: new THREE.Color('#E9ECEA'),
  red: new THREE.Color('#A01A18'),
  darkRed: new THREE.Color('#3C0D10'),
  amber: new THREE.Color('#E8801C'),
  copper: new THREE.Color('#7A4230'),
  bare: new THREE.Color('#B4592C'),
  canvas: new THREE.Color('#2C2B29'),
  cloth: new THREE.Color('#54524D'),
  trim: new THREE.Color('#3A3B3C'),
  liner: new THREE.Color('#B9B6AC'),
};
const C = pradoColors;

const SIZE = 1024;
// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  plate: [12, 12, 480, 172],
  tail: [504, 12, 508, 110],
  bonnet: [504, 134, 508, 96],
  grin: [12, 196, 200, 200],
  diesel: [224, 242, 260, 100],
  oval: [224, 354, 120, 42],
  speed: [12, 408, 320, 320],
  rpm: [344, 408, 320, 320],
  oil: [676, 408, 220, 220],
  screen: [676, 640, 300, 160],
} as const;
type Print = keyof typeof prints;

/** Draws the badges, plate and instrument faces into the paint's one texture. */
export function pradoFinish(mat: THREE.MeshPhysicalMaterial): void {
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
  // The car's own Queensland plate, which its owner asked for.
  label('plate', (w, h) => {
    c.fillStyle = '#f3f1e6';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.strokeStyle = c.fillStyle = '#6b1d2f';
    c.lineWidth = 4;
    c.strokeRect(6, 6, w - 12, h - 12);
    // Tall, narrow characters with rounded corners, drawn as strokes.
    const [wide, high, r] = [46, 90, 20];
    type Step = [x: number, y: number, cornerX?: number, cornerY?: number];
    const six: Step[] = [
      [wide, 24],
      [wide / 2, 0, wide, 0],
      [0, 30, 0, 0],
      [wide / 2, high, 0, high],
      [wide, 65, wide, high],
      [wide / 2, 40, wide, 40],
      [0, 60, 0, 40],
    ];
    const characters: Record<string, Step[][]> = {
      '6': [six],
      '9': [
        six.map(([x, y, i, j]) =>
          i === undefined || j === undefined
            ? [wide - x, high - y]
            : [wide - x, high - y, wide - i, high - j],
        ),
      ],
      '0': [
        [
          [0, 45],
          [wide / 2, 0, 0, 0],
          [wide, 45, wide, 0],
          [wide / 2, high, wide, high],
          [0, 45, 0, high],
        ],
      ],
      G: [
        [
          [wide, 24],
          [wide / 2, 0, wide, 0],
          [0, 45, 0, 0],
          [wide / 2, high, 0, high],
          [wide, 50, wide, high],
          [24, 50],
        ],
      ],
      T: [
        [
          [0, 0],
          [wide, 0],
        ],
        [
          [wide / 2, 0],
          [wide / 2, high],
        ],
      ],
      '3': [
        [
          [0, 20],
          [wide / 2, 0, 0, 0],
          [wide, 34, wide, 0],
          [wide - 11, 45],
          [wide, 56],
          [wide / 2, high, wide, high],
          [0, 70, 0, high],
        ],
        [
          [wide - 11, 45],
          [20, 45],
        ],
      ],
    };
    c.lineWidth = 15;
    c.lineJoin = 'round';
    [...'690GT3'].forEach((character, i) => {
      c.save();
      c.translate(34 + i * 69 + (i > 2 ? 21 : 0), 24);
      for (const line of characters[character]) {
        c.beginPath();
        c.moveTo(line[0][0], line[0][1]);
        for (const [x, y, i, j] of line.slice(1)) {
          if (i !== undefined && j !== undefined) c.arcTo(i, j, x, y, r);
          c.lineTo(x, y);
        }
        c.stroke();
      }
      c.restore();
    });
    // The diamond between the two halves.
    c.beginPath();
    for (const [x, y] of [
      [0, -13],
      [9, 0],
      [0, 13],
      [-9, 0],
    ])
      c.lineTo(235 + x, 69 + y);
    c.fill();
    c.font = 'bold 24px Arial, sans-serif';
    c.fillText('QUEENSLAND - SUNSHINE STATE', w / 2, h - 25, w - 50);
  });
  // Bright letters on the black garnish over the back plate.
  label('tail', (w, h) => {
    c.fillStyle = '#1b1d1f';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#e2e5e4';
    c.font = 'bold 30px Arial, sans-serif';
    c.textAlign = 'left';
    c.fillText('LAND', 18, 38);
    c.fillText('CRUISER', 18, 76);
    c.font = '900 92px Arial, sans-serif';
    c.fillText('PRADO', 172, 60, 322);
  });
  // Outlined letters on the bonnet protector, with the rest of the label cut away.
  label('bonnet', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.font = '900 80px Arial, sans-serif';
    const step = w / 5;
    c.lineWidth = 16;
    c.lineJoin = 'round';
    c.strokeStyle = '#2b2f32';
    c.fillStyle = '#aeb3b3';
    [...'PRADO'].forEach((ch, i) => {
      c.strokeText(ch, (i + 0.5) * step, h * 0.54, step * 0.88);
      c.fillText(ch, (i + 0.5) * step, h * 0.54, step * 0.88);
    });
  });
  // The grin on one of the driving-lamp covers.
  label('grin', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#e4e4dc';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(w / 2 + s * 18, 86);
      c.lineTo(w / 2 + s * 70, 54);
      c.lineTo(w / 2 + s * 60, 92);
      c.fill();
    }
    c.beginPath();
    c.moveTo(24, 98);
    c.quadraticCurveTo(w / 2, 226, w - 24, 98);
    c.quadraticCurveTo(w / 2, 178, 24, 98);
    c.fill();
    // Cut the gaps between the teeth through to the black cover.
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 5;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.moveTo(w / 2 + i * 21, 100);
      c.lineTo(w / 2 + i * 17, 180);
      c.stroke();
    }
  });
  label('diesel', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#2a2e31';
    c.font = 'bold 34px Arial, sans-serif';
    c.fillText('TOYOTA', w / 2, 24);
    c.font = '900 66px Arial, sans-serif';
    c.fillText('D-4D', w / 2, 68, w - 20);
  });
  label('oval', (w, h) => {
    c.clearRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#c9cdcc';
    c.font = 'bold 34px Arial, sans-serif';
    c.fillText('TOYOTA', w / 2, h / 2, w - 6);
  });
  for (const id of ['speed', 'rpm', 'oil'] as const)
    label(id, (w, h) => {
      const d = pradoCabin.dials[id];
      c.fillStyle = '#101314';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.translate(w / 2, h / 2);
      const radius = w / 2,
        count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = DIAL_START + (DIAL_SWEEP * i) / count,
          major = n % d.major === 0;
        c.fillStyle = id === 'rpm' && n >= pradoTuning.engine.redlineRpm ? '#ff6a45' : '#f4f6f2';
        c.save();
        c.rotate(a);
        c.fillRect(major ? -3 : -1.5, -radius * 0.93, major ? 6 : 3, radius * (major ? 0.14 : 0.08));
        c.restore();
        if (!major) continue;
        const text = id === 'rpm' ? String(n / 1000) : id === 'oil' ? ['L', '', 'H'][n / d.major] : String(n);
        c.font = 'bold 29px Arial, sans-serif';
        c.fillText(text, Math.sin(a) * radius * 0.64, -Math.cos(a) * radius * 0.64);
      }
      c.fillStyle = '#c9cfce';
      c.font = 'bold 20px Arial, sans-serif';
      c.fillText({ speed: 'km/h', rpm: 'RPM × 1000', oil: 'OIL' }[id], 0, radius * 0.45);
    });
  // The centre screen: clock, heading and outside temperature.
  label('screen', (w, h) => {
    c.fillStyle = '#0f1a1c';
    c.fillRect(-3, -3, w + 6, h + 6);
    c.fillStyle = '#7fd6c8';
    c.font = 'bold 62px Arial, sans-serif';
    c.fillText('10:15', w / 2, 56);
    c.font = 'bold 30px Arial, sans-serif';
    c.fillText('NW    24°C', w / 2, 120);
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

/** A round instrument face, so its corners don't show outside the bezel. */
export function dialFace(
  b: VehicleBuilder,
  id: 'speed' | 'rpm' | 'oil',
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
export function pradoPlate(b: VehicleBuilder, x: number, y: number, z: number, dir: number): void {
  const zone = dir > 0 ? Z.Rear : Z.Front;
  b.block(x, y, z, 0.384, 0.146, 0.01, C.rubber, M.Rubber, zone, 0.004);
  print(b, 'plate', x, y, z + dir * 0.0065, 0.372, 0.1333, zone, dir);
}
