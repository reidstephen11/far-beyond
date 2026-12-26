import * as THREE from 'three';
import { xltCabin, xltTuning } from '../data/xlt';
import type { Surface } from './measuredPanels';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** Dark warm-grey metallic with chrome, black plastic, and silver wheels. */
export const xltColors = {
  paint: new THREE.Color('#525256'),
  frame: new THREE.Color('#202325'),
  black: new THREE.Color('#1B1D1F'),
  plastic: new THREE.Color('#2B2D30'),
  tread: new THREE.Color('#3A3D40'),
  cover: new THREE.Color('#1F2123'),
  steel: new THREE.Color('#8D9290'),
  chassis: new THREE.Color('#222426'),
  chrome: new THREE.Color('#DDE1E3'),
  rubber: new THREE.Color('#17191A'),
  well: new THREE.Color('#1C1E1F'),
  glass: new THREE.Color('#14181A'),
  screen: new THREE.Color('#1B2326'),
  wheel: new THREE.Color('#A9ADAF'),
  lampBody: new THREE.Color('#A6ADB0'),
  bowl: new THREE.Color('#8C9592'),
  housing: new THREE.Color('#444B4B'),
  lens: new THREE.Color('#C3C7C5'),
  lamp: new THREE.Color('#E9ECEA'),
  red: new THREE.Color('#A91518'),
  darkRed: new THREE.Color('#5E0C10'),
  amber: new THREE.Color('#D98A3A'),
  cloth: new THREE.Color('#25272A'),
  trim: new THREE.Color('#34363A'),
  liner: new THREE.Color('#B4B1A8'),
};

const SIZE = 1024;
// Leave the lower left white. The unmarked panels, wheels and boards all sample it.
const prints = {
  plate: [12, 12, 480, 173],
  ford: [504, 12, 300, 132],
  xlt: [816, 12, 196, 60],
  wax: [816, 84, 100, 100],
  letters: [12, 198, 600, 62],
  tail: [12, 272, 600, 50],
  mesh: [624, 156, 180, 180],
  probation: [816, 196, 196, 150],
  dealer: [624, 348, 130, 50],
  speed: [12, 408, 320, 320],
  rpm: [344, 408, 320, 320],
  oil: [676, 408, 220, 220],
  screen: [676, 640, 300, 180],
  fourByFour: [676, 836, 320, 88],
  litres: [676, 940, 200, 54],
  climate: [344, 740, 180, 32],
} as const;
type Print = keyof typeof prints;

/** Characters of the number plate as strokes: `[x, y]` draws a line, two more numbers round a corner. */
type Step = [x: number, y: number, cornerX?: number, cornerY?: number];
const WIDE = 46,
  HIGH = 88;
const characters: Record<string, Step[][]> = {
  '5': [
    [
      [WIDE - 3, 0],
      [5, 0],
      [2, 40],
      [WIDE / 2, 33, 8, 33],
      [WIDE, 58, WIDE, 33],
      [WIDE / 2, HIGH, WIDE, HIGH],
      [0, 70, 0, HIGH],
    ],
  ],
  '6': [
    [
      [WIDE, 22],
      [WIDE / 2, 0, WIDE, 0],
      [0, 30, 0, 0],
      [WIDE / 2, HIGH, 0, HIGH],
      [WIDE, 63, WIDE, HIGH],
      [WIDE / 2, 38, WIDE, 38],
      [0, 58, 0, 38],
    ],
  ],
  '4': [
    [
      [33, HIGH],
      [33, 0],
      [0, 64],
      [WIDE + 2, 64],
    ],
  ],
  Z: [
    [
      [0, 0],
      [WIDE, 0],
      [0, HIGH],
      [WIDE, HIGH],
    ],
  ],
  S: [
    [
      [WIDE, 20],
      [WIDE / 2, 0, WIDE, 0],
      [0, 22, 0, 0],
      [WIDE / 2, 44, 0, 41],
      [WIDE, 66, WIDE, 47],
      [WIDE / 2, HIGH, WIDE, HIGH],
      [0, 68, 0, HIGH],
    ],
  ],
  D: [
    [
      [0, 0],
      [WIDE / 2, 0],
      [WIDE, 28, WIDE, 0],
      [WIDE, 60],
      [WIDE / 2, HIGH, WIDE, HIGH],
      [0, HIGH],
      [0, 0],
    ],
  ],
};

/** Draws the badges, plates and instrument faces into the paint's one texture. */
export function xltFinish(mat: THREE.MeshPhysicalMaterial): void {
  if (typeof document === 'undefined') return;
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = SIZE;
  const c = sheet.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, SIZE, SIZE);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  /** `ground` fills the label first; without one it is cut out round its letters. */
  const label = (key: Print, ground: string | null, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = prints[key];
    c.save();
    c.translate(x, y);
    if (ground) {
      c.fillStyle = ground;
      c.fillRect(-3, -3, w + 6, h + 6);
    } else c.clearRect(-3, -3, w + 6, h + 6);
    draw(w, h);
    c.restore();
  };
  // The car's own Queensland plate, which Steve asked to keep.
  label('plate', '#f3f2ec', (w, h) => {
    c.strokeStyle = c.fillStyle = '#7a1b2c';
    c.lineWidth = 15;
    c.lineJoin = 'round';
    [...'564ZSD'].forEach((character, i) => {
      c.save();
      c.translate(26 + i * 70 + (i > 2 ? 32 : 0), 22);
      for (const line of characters[character]) {
        c.beginPath();
        c.moveTo(line[0][0], line[0][1]);
        for (const [x, y, i, j] of line.slice(1)) {
          if (i !== undefined && j !== undefined) c.arcTo(i, j, x, y, 20);
          c.lineTo(x, y);
        }
        c.stroke();
      }
      c.restore();
    });
    // The diamond between the two halves.
    c.beginPath();
    for (const [x, y] of [
      [0, -12],
      [7, 0],
      [0, 12],
      [-7, 0],
    ])
      c.lineTo(237 + x, 68 + y);
    c.fill();
    c.font = 'bold 26px Arial, sans-serif';
    c.fillText('QUEENSLAND - SUNSHINE STATE', w / 2, h - 26, w - 36);
  });
  label('ford', '#0b2350', (w, h) => {
    c.strokeStyle = '#dfe4e8';
    c.lineWidth = 4;
    c.beginPath();
    c.ellipse(w / 2, h / 2, w / 2 - 12, h / 2 - 10, 0, 0, 2 * Math.PI);
    c.stroke();
    // Connected script on the blue enamel, as on the Wildtrak's badge.
    c.scale(w / 480, h / 196);
    c.strokeStyle = 'white';
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = 9;
    c.stroke(
      new Path2D(
        'M122 83 C76 88 104 25 185 40 S285 52 300 38 M217 44 C173 65 175 157 114 151 C68 147 85 108 111 114 M139 107 Q166 86 210 92 C227 96 229 77 214 82 Q201 89 214 99',
      ),
    );
    c.lineWidth = 11;
    c.stroke(
      new Path2D(
        'M233 99 C207 79 167 151 205 145 Q225 144 236 105 Q254 120 273 92 L245 144 Q268 103 301 94 Q275 137 314 112 M350 101 C328 75 279 151 315 145 Q336 138 380 64 C299 189 372 140 392 116',
      ),
    );
  });
  label('xlt', null, (w, h) => {
    c.font = 'italic 900 62px Arial, sans-serif';
    c.lineWidth = 6;
    c.strokeStyle = '#4b5054';
    c.fillStyle = '#e8ebec';
    c.translate(w / 2, h / 2 + 3);
    c.scale(1.5, 0.78);
    c.strokeText('XLT', 0, 0);
    c.fillText('XLT', 0, 0);
  });
  // The sticker on the tray's sides: silver figures outlined in dark grey, with a red cross.
  label('fourByFour', null, (w, h) => {
    c.font = 'italic 900 84px Arial, sans-serif';
    c.lineJoin = 'round';
    c.translate(w / 2, h / 2 + 5);
    for (const [text, x, color] of [
      ['4', -92, '#6d7276'],
      ['4', 88, '#6d7276'],
      ['X', 0, '#c0281f'],
    ] as const) {
      c.save();
      c.translate(x, 0);
      c.scale(text === 'X' ? 1.15 : 2.1, 0.94);
      c.lineWidth = 9;
      c.strokeStyle = '#d5d8da';
      c.strokeText(text, 0, 0);
      c.fillStyle = color;
      c.fillText(text, 0, 0);
      c.restore();
    }
  });
  label('litres', null, (w, h) => {
    c.font = '900 50px Arial, sans-serif';
    c.fillStyle = '#4b5054';
    c.fillText('3.2', w * 0.36, h / 2 + 3);
    c.font = '900 30px Arial, sans-serif';
    c.fillText('TDCi', w * 0.78, h / 2 + 10);
  });
  // Wide-spaced letters: pressed into the chrome in front, stuck on the tailgate behind.
  const spread = (w: number, h: number, draw: (letter: string) => void) => {
    c.font = '900 62px Arial, sans-serif';
    [...'RANGER'].forEach((letter, i) => {
      const wide = c.measureText(letter).width;
      const at = 40 + (i * (w - 80)) / 5;
      c.save();
      c.translate(at, h / 2 + 2);
      c.scale(66 / wide, (h * 0.96) / 62);
      draw(letter);
      c.restore();
    });
  };
  label('letters', null, (w, h) => {
    c.lineWidth = 4;
    c.strokeStyle = '#8b959b';
    c.fillStyle = '#c6ccd0';
    spread(w, h, (letter) => {
      c.fillText(letter, 0, 0);
      c.strokeText(letter, 0, 0);
    });
  });
  label('tail', null, (w, h) => {
    c.fillStyle = '#9b9ea1';
    spread(w, h, (letter) => c.fillText(letter, 0, 0));
  });
  // Honeycomb at each end of the grille.
  label('mesh', '#0c0e0f', (w, h) => {
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    c.lineWidth = 3;
    c.strokeStyle = '#34393d';
    for (let j = 0; j <= 14; j++)
      for (let i = -1; i <= 6; i++) {
        const x = (i + (j % 2) * 0.5) * 39,
          y = j * 13.5;
        c.beginPath();
        for (const [dx, dy] of [
          [-9, -10],
          [9, -10],
          [18, 0],
          [9, 10],
          [-9, 10],
          [-18, 0],
        ])
          c.lineTo(x + dx, y + dy);
        c.closePath();
        c.stroke();
      }
  });
  // The red P of a provisional licence, front and back.
  label('probation', '#f1f2ee', (w, h) => {
    c.fillStyle = '#c3202a';
    c.font = '900 150px Arial, sans-serif';
    c.fillText('P', w / 2 + 6, h / 2 + 12);
    c.fillStyle = '#6c7072';
    c.fillRect(12, h - 26, 30, 4);
    c.fillRect(12, h - 18, 22, 4);
  });
  label('dealer', null, (w, h) => {
    c.fillStyle = '#eef0f0';
    c.font = 'italic 900 46px Arial, sans-serif';
    c.fillText('JMC', w / 2, h / 2 - 3, w - 12);
    c.fillRect(14, h - 8, w - 40, 4);
  });
  // The round surf-wax freshener on the mirror.
  label('wax', null, (w, h) => {
    c.fillStyle = '#dcd9b8';
    c.beginPath();
    c.arc(w / 2, h / 2, w / 2 - 3, 0, 2 * Math.PI);
    c.fill();
    c.strokeStyle = '#7f8f8a';
    c.lineWidth = 3;
    for (const r of [40, 20]) {
      c.beginPath();
      c.arc(w / 2, h / 2, r, 0, 2 * Math.PI);
      c.stroke();
    }
    c.fillStyle = '#5a6a68';
    c.font = '900 20px Arial, sans-serif';
    c.fillText('SURF', w / 2, h / 2 - 1);
  });
  for (const id of ['speed', 'rpm', 'oil'] as const)
    label(id, '#0f1214', (w, h) => {
      const d = xltCabin.dials[id];
      c.translate(w / 2, h / 2);
      const radius = w / 2,
        count = Math.round(d.max / d.minor);
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = DIAL_START + (DIAL_SWEEP * i) / count,
          major = n % d.major === 0;
        c.fillStyle = id === 'rpm' && n >= xltTuning.engine.redlineRpm ? '#ff5a45' : '#eef4f6';
        c.save();
        c.rotate(a);
        c.fillRect(major ? -3 : -1.5, -radius * 0.93, major ? 6 : 3, radius * (major ? 0.14 : 0.08));
        c.restore();
        if (!major) continue;
        const text = id === 'rpm' ? String(n / 1000) : id === 'oil' ? ['L', '', 'H'][n / d.major] : String(n);
        c.font = 'bold 27px Arial, sans-serif';
        c.fillText(text, Math.sin(a) * radius * 0.65, -Math.cos(a) * radius * 0.65);
      }
      c.fillStyle = '#7fc4dc';
      c.font = 'bold 20px Arial, sans-serif';
      c.fillText({ speed: 'km/h', rpm: 'RPM × 1000', oil: 'OIL' }[id], 0, radius * 0.45);
    });
  // The centre screen: clock, radio and outside temperature.
  label('screen', '#0c1c2c', (w, h) => {
    c.fillStyle = '#16324a';
    c.fillRect(10, 46, w - 20, h - 86);
    c.fillStyle = '#dcebf2';
    c.font = 'bold 28px Arial, sans-serif';
    c.fillText('10:15', w / 2, 24);
    c.fillText('4x4', 46, h - 20);
    c.fillText('26°C', w - 48, h - 20);
    c.font = 'bold 44px Arial, sans-serif';
    c.fillText('FM 91.9', w / 2, h / 2 + 4);
  });
  label('climate', '#0f1214', (w, h) => {
    c.fillStyle = '#7fc4dc';
    c.font = 'bold 24px Arial, sans-serif';
    c.fillText('22°   A/C   22°', w / 2, h / 2 + 1);
  });
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  mat.map = map;
  mat.alphaTest = 0.4;
  mat.addEventListener('dispose', () => map.dispose());
}

const white = new THREE.Color('white');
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
    b.quad(at(l, 0), at(r, 0), at(r, 1), at(l, 1), white);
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

/** A round label facing backwards (`dir` 1) or forwards (-1), so its corners don't show. */
export function disc(
  b: VehicleBuilder,
  id: Print,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  slot: typeof b.slot,
  zone: number = Z.Trim,
  dir = 1,
): void {
  const [u, t, w, h] = prints[id],
    n = 48;
  b.tag = zone;
  b.slot = slot;
  const rim = (i: number) => {
    const a = (i / n) * 2 * Math.PI;
    return [Math.cos(a), Math.sin(a)];
  };
  for (let i = 0; i < n; i++) {
    const points = [[0, 0], rim(i), rim(i + 1)],
      k = b.uvs.length;
    const [a, c, d] = points.map(([px, py]) => new THREE.Vector3(x + dir * px * rx, y + py * ry, z));
    b.tri(a, c, d, white);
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

/** Ford's oval in its chrome rim, facing backwards (`dir` 1) or forwards (-1). */
export function oval(b: VehicleBuilder, x: number, y: number, z: number, rx: number, dir: number): void {
  const zone = dir > 0 ? Z.Rear : Z.Front,
    ry = rx * 0.43;
  b.tag = zone;
  b.slot = M.Metal;
  b.push()
    .translate(x, y, z)
    .rotate((dir * Math.PI) / 2, 0, 0);
  b.push().scale(rx, 1, ry);
  b.geometry(new THREE.CylinderGeometry(0.93, 1, 0.016, 48), xltColors.chrome);
  b.pop();
  b.pop();
  disc(b, 'ford', x, y, z + dir * 0.0092, rx * 0.9, ry * 0.86, M.Paint, zone, dir);
}

/** The number plate in its black frame, facing backwards (`dir` 1) or forwards (-1). */
export function xltPlate(b: VehicleBuilder, x: number, y: number, z: number, dir: number): void {
  const zone = dir > 0 ? Z.Rear : Z.Front;
  b.block(x, y - 0.006, z, 0.4, 0.168, 0.012, xltColors.black, M.Rubber, zone, 0.005);
  print(b, 'plate', x, y, z + dir * 0.0075, 0.366, 0.132, zone, dir);
}
