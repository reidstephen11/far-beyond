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
  headlamp: [40, 768, 270, 190],
  indicator: [330, 768, 170, 190],
};
export type Mark = keyof typeof sheet;
/** Where a piece of artwork is on the sheet: left, right, top and bottom. */
export function artwork(key: Mark) {
  const [x, y, w, h] = sheet[key];
  return { l: x / 1024, r: (x + w) / 1024, t: 1 - y / 1024, d: 1 - (y + h) / 1024 };
}
export function mark(
  b: VehicleBuilder,
  key: Mark,
  centre: T.Vector3,
  across: T.Vector3,
  up: T.Vector3,
  colour = new T.Color('white'),
) {
  const { l, r, t, d } = artwork(key),
    start = b.uvs.length;
  const point = (u: number, v: number) =>
    centre
      .clone()
      .addScaledVector(across, u * 0.5)
      .addScaledVector(up, v * 0.5);
  b.slot = M.Paint;
  b.quad(point(-1, 1), point(-1, -1), point(1, -1), point(1, 1), colour);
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
  // Silver lion and stone in the circular grille emblem, facing the driver's side.
  print(
    'lion',
    (w) => {
      c.translate(w, 0);
      c.scale(-1, 1);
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
      // Locks of the mane, and the folds of the shoulder and haunch.
      c.strokeStyle = ink;
      c.lineWidth = 5;
      c.lineCap = 'round';
      c.stroke(
        new Path2D(
          'M151 84 Q118 98 92 128 M160 104 Q122 116 99 150 M158 124 Q128 134 112 168 M150 142 Q134 152 128 180 M116 200 Q92 222 104 256 M196 170 Q222 176 246 194',
        ),
      );
    },
    ink,
  );
  print('headlamp', headlampGlass, '#c9d0d3');
  print('indicator', indicatorGlass, '#d6dbdd');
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
  // Clear lamps. The left of each picture is the end nearer the grille.
  function shade(x: number, y: number, w: number, h: number, stops: string[], down = false) {
    const g = c.createLinearGradient(x, y, down ? x : x + w, down ? y + h : y);
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col));
    c.fillStyle = g;
    c.fillRect(x, y, w, h);
  }
  function headlampGlass(w: number, h: number) {
    // Faceted reflector: broad upright facets that each run from bright to dark.
    const facets = [0, 26, 48, 74, 98, 172, 196, 220, 246, w];
    for (let i = 1; i < facets.length; i++) {
      const x = facets[i - 1],
        n = facets[i] - x;
      shade(x, 0, n, h * 0.56, i % 2 ? ['#eef2f4', '#97a3a9', '#4d5960'] : ['#75828a', '#e9eef0', '#aab4b9']);
      shade(
        x,
        h * 0.56,
        n,
        h * 0.44,
        i % 2 ? ['#66737a', '#d3dadd', '#f2f5f6'] : ['#e6ebed', '#84919a', '#c3ccd0'],
      );
    }
    shade(0, 0, w, h * 0.16, ['rgba(38,48,56,.72)', 'rgba(38,48,56,0)'], true);
    shade(0, h * 0.8, w, h * 0.2, ['rgba(255,255,255,0)', 'rgba(255,255,255,.75)'], true);
    c.fillStyle = 'rgba(52,62,69,.55)';
    for (const y of [0.33, 0.56, 0.76]) c.fillRect(0, h * y, w, 2.5);
    // The bulb sits in a soft dark hollow, its shield catching the light.
    const x = w * 0.52,
      y = h * 0.44;
    const hollow = c.createRadialGradient(x, y, 8, x, y, 62);
    hollow.addColorStop(0, 'rgba(47,58,66,.85)');
    hollow.addColorStop(0.45, 'rgba(82,95,103,.5)');
    hollow.addColorStop(1, 'rgba(82,95,103,0)');
    c.fillStyle = hollow;
    c.fillRect(0, 0, w, h);
    shade(x - 15, y - 12, 30, 25, ['#98a4aa', '#f8fafa', '#77838a']);
    rim(w, h);
  }
  function indicatorGlass(w: number, h: number) {
    // Upright flutes over a silver reflector, with the amber bulb faint behind them.
    shade(0, 0, w, h, ['#eef2f3', '#c0c9cd', '#e6ebec', '#b4bec3']);
    const bulb = c.createRadialGradient(w * 0.42, h * 0.46, 3, w * 0.42, h * 0.46, 40);
    bulb.addColorStop(0, 'rgba(226,140,62,.75)');
    bulb.addColorStop(1, 'rgba(226,140,62,0)');
    c.fillStyle = bulb;
    c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 13) {
      shade(x, 0, 13, h, ['rgba(88,101,109,.62)', 'rgba(255,255,255,.5)', 'rgba(150,162,168,.15)']);
    }
    c.fillStyle = 'rgba(80,92,99,.45)';
    for (let i = 1; i < 6; i++) c.fillRect(0, (h * i) / 6, w, 2);
    rim(w, h);
  }
  // The moulded edge of the lens.
  function rim(w: number, h: number) {
    c.strokeStyle = 'rgba(236,241,243,.85)';
    c.lineWidth = 9;
    c.strokeRect(3, 3, w - 6, h - 6);
    c.strokeStyle = 'rgba(66,77,84,.6)';
    c.lineWidth = 2;
    c.strokeRect(9, 9, w - 18, h - 18);
  }
  material.map = new T.CanvasTexture(canvas);
  material.map.colorSpace = T.SRGBColorSpace;
  material.map.anisotropy = 8;
}
