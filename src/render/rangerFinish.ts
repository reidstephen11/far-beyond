import { touringWear } from './wornPaint';
import * as T from 'three';
import { VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { rangerCabin } from '../data/ranger';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';

// Artwork for the enamel and printed panels. Ordinary paint samples white
// at the lower left. All four corners are in local body coordinates.
const sheet = {
  ford: [8, 8, 480, 196],
  plate: [8, 216, 480, 158],
  badge: [8, 392, 480, 76],
  vent: [8, 476, 170, 82],
  grille: [8, 571, 1000, 425],
  screen: [522, 12, 223, 335],
  speed: [774, 8, 234, 234],
  rpm: [774, 254, 234, 234],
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
  if (key === 'ford') {
    // Trim the enamel to its oval. The raised rim joins the grille bar
    // even where the bar curves back behind the badge.
    const normal = across.clone().cross(up).normalize();
    const rim = new T.Color('#b4c3cd');
    const edge = (i: number) => new T.Vector2(Math.cos((i * Math.PI) / 16), Math.sin((i * Math.PI) / 16));
    const uv = (a: T.Vector2) => [
      (x + w * (0.5 + 0.495 * a.x)) / 1024,
      1 - (y + h * (0.5 - 0.49 * a.y)) / 1024,
    ];
    const skirt = (p: T.Vector3) =>
      p
        .clone()
        .lerp(centre, -0.063)
        .addScaledVector(normal, -0.044 * up.length());
    const back = (p: T.Vector3) => p.clone().addScaledVector(normal, -0.25 * up.length());
    for (let i = 0; i < 32; i++) {
      const a = edge(i),
        d = edge(i + 1);
      const q = point(a.x, a.y),
        t = point(d.x, d.y);
      b.slot = M.Paint;
      b.tri(centre, q, t, colour);
      b.uvs.splice(b.uvs.length - 6, 6, ...uv(new T.Vector2()), ...uv(a), ...uv(d));
      b.slot = M.Metal;
      b.quad(q, skirt(q), skirt(t), t, rim);
      b.quad(skirt(q), back(q), back(t), skirt(t), rim);
    }
    b.slot = M.Paint;
    return;
  }
  b.quad(point(-1, 1), point(-1, -1), point(1, -1), point(1, 1), colour);
  const l = x / 1024,
    r = (x + w) / 1024,
    t = 1 - y / 1024,
    d = 1 - (y + h) / 1024;
  b.uvs.splice(start, 12, l, t, l, d, r, d, l, t, r, d, r, t);
}

export function rangerFinish(material: T.MeshPhysicalMaterial) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const ink = '#121920',
    chrome = '#ecf1f4';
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

  print('plate', () => {
    lettering('TIM 81G', 19, 114, 442, 96, '#761626');
    lettering('QUEENSLAND  ·  SUNSHINE STATE', 19, 147, 442, 19, '#761626');
  });
  print('badge', () => lettering('WILDTRAK', 12, 64, 456, 51, chrome, 'italic 900'), ink);
  print('vent', () => lettering('V6', 10, 67, 146, 52, chrome, 'italic 900'), ink);
  print(
    'ford',
    (w, h) => {
      const oval = (r: number, col: string) => {
        c.fillStyle = col;
        c.beginPath();
        c.ellipse(w / 2, h / 2, w / 2 - r, h / 2 - r, 0, 0, 2 * Math.PI);
        c.fill();
      };
      oval(2, chrome);
      oval(10, '#061838');
      oval(15, chrome);
      oval(19, '#092b60');
      // Connected script on the blue enamel badge.
      c.strokeStyle = 'white';
      c.lineCap = 'round';
      c.lineJoin = 'round';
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
    },
    ink,
  );
  print(
    'grille',
    (w, h) => {
      // Staggered cells with a dark inner return and a sunlit lower lip.
      // Reuse the body sheet so this costs no extra draw in the game.
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      c.lineJoin = 'round';
      for (let j = 0; j <= 12; j++) {
        for (let i = -1; i <= 20; i++) {
          const x = (i + (j % 2) * 0.5) * 52,
            y = j * 36;
          const opening = new Path2D();
          opening.moveTo(x - 16, y - 14);
          opening.lineTo(x + 16, y - 14);
          opening.lineTo(x + 24, y);
          opening.lineTo(x + 16, y + 14);
          opening.lineTo(x - 16, y + 14);
          opening.lineTo(x - 24, y);
          opening.closePath();
          c.lineWidth = 5;
          c.strokeStyle = '#384552';
          c.stroke(opening);
          c.lineWidth = 3;
          c.strokeStyle = '#586572';
          c.beginPath();
          c.moveTo(x - 21, y + 4);
          c.lineTo(x - 15, y + 12);
          c.lineTo(x + 15, y + 12);
          c.stroke();
        }
      }
    },
    '#090c10',
  );
  print(
    'screen',
    (w, h) => {
      lettering('OFF-ROAD', 15, 32, 112, 16, chrome);
      lettering('4WD', 161, 31, 46, 14, '#ffb260');
      c.fillStyle = '#152d44';
      c.fillRect(6, 48, w - 12, h - 112);
      c.strokeStyle = '#356079';
      c.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        c.beginPath();
        c.ellipse(23, 174, 39 + 12 * i, 64 + 17 * i, -0.48, 0, Math.PI * 2);
        c.stroke();
      }
      c.strokeStyle = '#ffc35c';
      c.lineWidth = 5;
      c.stroke(new Path2D('M99 266 Q164 211 120 168 T134 108 L178 48'));
      c.fillStyle = chrome;
      c.fill(new Path2D('M110 141 L130 177 L111 169 L94 177Z'));
      lettering('W I L D T R A K', 35, 311, 151, 16, chrome, 'italic bold');
    },
    ink,
  );
  for (const key of ['speed', 'rpm'] as const)
    print(
      key,
      () => {
        const d = rangerCabin.dials[key];
        c.font = 'bold 18px Arial';
        c.fillStyle = chrome;
        c.textAlign = 'center';
        for (let n = 0; n <= d.max; n += d.major) {
          const a = DIAL_START + (n / d.max) * DIAL_SWEEP;
          c.fillText(String(key === 'speed' ? n : n / 1000), 117 + 65 * Math.sin(a), 124 - 65 * Math.cos(a));
        }
        c.font = 'bold 14px Arial';
        c.fillText(key === 'speed' ? 'km/h' : '×1000', 120, 182);
      },
      ink,
    );
  material.map = new T.CanvasTexture(canvas);
  material.map.colorSpace = T.SRGBColorSpace;
  material.map.anisotropy = 8;
  touringWear(material, [-1.635, 1.635], 0.45);
}
