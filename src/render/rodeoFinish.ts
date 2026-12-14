import * as T from 'three';
import { VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { rodeoCabin } from '../data/rodeo';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';

// Artwork for the enamel and printed panels. Ordinary paint samples white
// at the lower left. All four corners are in local body coordinates.
const sheet = {
  left: [8, 8, 1008, 77],
  right: [8, 95, 1008, 77],
  lx: [8, 182, 130, 76],
  plate: [161, 183, 478, 158],
  lion: [664, 185, 344, 344],
  flap: [8, 362, 618, 131],
  speed: [8, 511, 240, 240],
  rpm: [261, 511, 240, 240],
  solar: [520, 545, 494, 465],
};
type Mark = keyof typeof sheet;
export function mark(
  b: VehicleBuilder,
  key: Mark,
  centre: T.Vector3,
  across: T.Vector3,
  up: T.Vector3,
  colour = new T.Color('white'),
) {
  const [x, y, w, h] = sheet[key],
    start = b.uvs.length;
  const point = (u: number, v: number) =>
    centre
      .clone()
      .addScaledVector(across, u * 0.5)
      .addScaledVector(up, v * 0.5);
  b.slot = M.Paint;
  b.quad(point(-1, 1), point(-1, -1), point(1, -1), point(1, 1), colour);
  const l = x / 1024,
    r = (x + w) / 1024,
    t = 1 - y / 1024,
    d = 1 - (y + h) / 1024;
  b.uvs.splice(start, 12, l, t, l, d, r, d, l, t, r, d, r, t);
}

export function rodeoFinish(material: T.MeshPhysicalMaterial) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const ink = '#121920',
    chrome = '#ecf1f4',
    red = '#b11320';
  c.fillStyle = 'white';
  c.fillRect(0, 0, 1024, 1024);
  function print(key: Mark, draw: (w: number, h: number) => void, background = 'white') {
    const [x, y, w, h] = sheet[key];
    c.save();
    c.translate(x, y);
    c.fillStyle = background;
    c.fillRect(-2, -2, w + 4, h + 4);
    draw(w, h);
    c.restore();
  }
  function lettering(label: string, x: number, y: number, w: number, h: number, col = ink, font = 'bold') {
    c.save();
    c.font = font + ' 100px Arial, sans-serif';
    c.fillStyle = col;
    const m = c.measureText(label);
    c.translate(x, y);
    c.scale(w / m.width, h / m.actualBoundingBoxAscent);
    c.fillText(label, 0, 0);
    c.restore();
  }
  for (const side of ['left', 'right'] as const)
    print(side, () => {
      const name = side === 'left' ? 8 : 682,
        engine = side === 'left' ? 355 : 6;
      lettering('RODEO', name, 64, 318, 54, '#39434a', '900');
      lettering('3.0', engine, 64, 145, 49, red, 'italic 900');
      lettering('intercooled TD', engine + 151, 62, 488, 43, ink, 'italic bold');
    });
  print('lx', () => lettering('LX', 4, 66, 121, 58, ink, 'bold italic'));
  print('plate', () => {
    lettering('P35TY', 23, 113, 432, 98, '#781c28');
    lettering('QUEENSLAND  ·  SUNSHINE STATE', 19, 147, 440, 19, '#781c28');
  });
  print('flap', () => lettering('H O L D E N', 52, 104, 514, 78, chrome, '900'), ink);
  // Silver lion and stone in the circular grille emblem.
  print(
    'lion',
    () => {
      c.strokeStyle = chrome;
      c.lineWidth = 15;
      c.beginPath();
      c.arc(172, 172, 156, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = chrome;
      c.fill(
        new Path2D(
          'M40 186 Q60 96 143 65 L134 43 175 61 201 55 218 78 269 97 256 125 201 120 222 141 248 140 240 159 195 156 161 127 Q151 159 184 184 L263 181 286 201 265 218 245 202 159 215 121 191 Q123 234 175 257 L139 261 187 299 Q87 284 57 206 L87 226 74 167 114 116 67 139Z',
        ),
      );
      c.beginPath();
      c.arc(230, 249, 42, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = ink;
      c.fill(new Path2D('M181 80 L208 88 196 95Z'));
    },
    ink,
  );
  for (const key of ['speed', 'rpm'] as const)
    print(
      key,
      () => {
        const d = rodeoCabin.dials[key];
        c.font = 'bold 18px Arial';
        c.fillStyle = chrome;
        c.textAlign = 'center';
        for (let n = 0; n <= d.max; n += d.major) {
          const a = DIAL_START + (n / d.max) * DIAL_SWEEP;
          c.fillText(String(key === 'speed' ? n : n / 1000), 120 + 65 * Math.sin(a), 127 - 65 * Math.cos(a));
        }
        c.font = 'bold 14px Arial';
        c.fillText(key === 'speed' ? 'km/h' : '×1000', 120, 182);
      },
      ink,
    );
  print(
    'solar',
    (w, h) => {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 5; j++) {
          const x = (w * i) / 4,
            y = (h * j) / 5;
          c.fillStyle = '#142236';
          c.fillRect(x + 1, y + 1, w / 4 - 2, h / 5 - 2);
          c.fillStyle = '#35455b';
          for (let k = 1; k < 14; k++) c.fillRect(x + (w * k) / 56, y + 1, 1, h / 5 - 2);
        }
    },
    '#89949e',
  );
  material.map = new T.CanvasTexture(canvas);
  material.map.colorSpace = T.SRGBColorSpace;
  material.map.anisotropy = 8;
}
