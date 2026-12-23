import * as T from 'three';
import { willysCabin, willysGauges } from '../data/willys';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

// Estimated daylight shades. Leave the canvas corners white for plain metal.
export const drab = new T.Color('#62674a'),
  shade = new T.Color('#4c5138'),
  lip = new T.Color('#76795b'),
  black = new T.Color('#1c1f1c'),
  canvas = new T.Color('#777450'),
  chalk = new T.Color('#edead8');
const stamps = {
  serial: [20, 16, 980, 128],
  speed: [20, 160, 304, 304],
  fuel: [338, 160, 150, 150],
  oil: [338, 314, 150, 150],
  amps: [496, 160, 150, 150],
  temp: [496, 314, 150, 150],
  unit: [668, 170, 324, 100],
  number: [668, 300, 324, 100],
  cautions: [20, 485, 230, 220],
  shift: [268, 485, 230, 220],
  WILLYS: [515, 485, 235, 220],
  service: [765, 485, 235, 220],
  star: [20, 720, 291, 291],
};
type Stamp = keyof typeof stamps;
export function willysFinish(mat: T.MeshPhysicalMaterial) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 1024;
  const c = sheet.getContext('2d')!;
  c.fillStyle = 'white';
  c.fillRect(0, 0, 1024, 1024);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const ink = '#eeeada',
    green = drab.getStyle(),
    // White stencils don't show on a light repaint.
    stencilInk = drab.g > 0.4 ? '#2b3026' : ink;
  function print(id: Stamp, background: string, draw: (w: number, h: number) => void) {
    const [x, y, w, h] = stamps[id];
    c.save();
    c.translate(x, y);
    c.fillStyle = background;
    c.fillRect(-2, -2, w + 4, h + 4);
    c.fillStyle = c.strokeStyle = background === green ? stencilInk : ink;
    draw(w, h);
    c.restore();
  }
  // Fictional registration and unit markings with stencil bridges.
  function stencil(id: Stamp, lines: string[]) {
    print(id, green, (w, h) => {
      lines.forEach((line, j) => {
        const size = (h / lines.length) * (j === 0 && lines.length > 1 ? 0.76 : 1.07);
        c.font = '900 ' + size + 'px monospace';
        const wide = id === 'serial' && j === 1;
        const width = wide ? w / (line.length + 0.4) : Math.min(size * 0.68, w / line.length);
        [...line].forEach((ch, i) => {
          const x = w / 2 + (i - (line.length - 1) / 2) * width,
            y = ((j + 0.5) * h) / lines.length;
          c.fillStyle = stencilInk;
          c.save();
          c.translate(x, y);
          if (wide) c.scale(2.35, 1);
          c.fillText(ch, 0, 0, width * 0.98);
          c.restore();
          if ('04869ABDPOQR'.includes(ch)) {
            c.fillStyle = green;
            c.fillRect(x - width * 0.023, y - size * 0.433, width * 0.046, size * 0.82);
          }
        });
      });
    });
  }
  stencil('serial', ['U.S.A.', '20438617']);
  stencil('unit', ['29-116-I']);
  stencil('number', ['HQ  12']);
  print('star', green, (w, h) => {
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5,
        r = w * (i % 2 ? 0.186 : 0.486);
      c.lineTo(w / 2 + Math.sin(a) * r, h / 2 - Math.cos(a) * r);
    }
    c.closePath();
    c.fill();
  });
  function gauge(id: Stamp, label: string, marks: string[], steps: number) {
    print(id, '#161918', (w) => {
      const r = w / 2;
      c.translate(r, r);
      for (let i = 0; i <= (marks.length - 1) * steps; i++) {
        const a = DIAL_START + (DIAL_SWEEP * i) / ((marks.length - 1) * steps);
        const x = Math.sin(a),
          y = -Math.cos(a),
          major = i % steps === 0;
        c.lineWidth = major ? 4 : 2;
        c.beginPath();
        c.moveTo(x * r * 0.93, y * r * 0.93);
        c.lineTo(x * r * (major ? 0.78 : 0.86), y * r * (major ? 0.78 : 0.86));
        c.stroke();
        if (major) {
          c.font = 'bold ' + (id === 'speed' ? 29 : 17) + 'px Arial';
          c.fillText(marks[i / steps], x * r * 0.621, y * r * 0.621);
        }
      }
      c.font = 'bold ' + (id === 'speed' ? 18 : 14) + 'px Arial';
      c.fillText(label, 0, r * 0.58);
      if (id === 'speed') {
        c.fillStyle = '#ddd9bd';
        c.fillRect(-51, -45, 102, 26);
        c.fillStyle = '#1d211c';
        c.font = 'bold 22px monospace';
        c.fillText('0 0 1 2', 0, -31);
      }
    });
  }
  gauge('speed', 'MPH', ['0', '10', '20', '30', '40', '50', '60'], 5);
  gauge('fuel', 'FUEL', ['E', '½', 'F'], 2);
  gauge('amps', 'AMP', ['–30', '0', '30'], 3);
  gauge('oil', 'OIL', ['0', '20', '40', '60'], 2);
  gauge('temp', 'TEMP', ['100', '180', '260'], 4);
  for (const [id, lines] of [
    [
      'cautions',
      ['CAUTION', 'MAXIMUM SPEED', 'HIGH   65 MPH', 'LOW    33 MPH', '4 WHEEL DRIVE', 'ON SOFT GROUND'],
    ],
    ['shift', ['SHIFT PATTERN', 'R     2', '│──┼──│', '1     3', 'FRONT AXLE', 'IN       OUT']],
    ['WILLYS', ['WILLYS', 'TRUCK  ¼ TON  4×4', 'MODEL   MB', 'ORDNANCE DEPT.', 'U.S. ARMY', 'TOLEDO, OHIO']],
    [
      'service',
      ['CAUTION', 'SERVICE EVERY', '1000 MILES', 'CHECK OIL DAILY', 'USE LOW RANGE', 'ON STEEP GRADES'],
    ],
  ] as const) {
    print(id, '#1d211f', (w, h) => {
      c.lineWidth = 3;
      c.strokeRect(4, 4, w - 8, h - 8);
      lines.forEach((s, i) => {
        c.font = 'bold ' + (i ? 19 : 28) + 'px monospace';
        c.fillText(s, w / 2, 28 + i * 32, w - 22);
      });
      for (const x of [13, w - 13]) for (const y of [13, h - 13]) c.fillRect(x - 3, y - 3, 6, 6);
    });
  }
  const map = new T.CanvasTexture(sheet);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  mat.map = map;
}

// XY stamp facing +z. Use the same transformed points for the markings and
// the sheet metal so both pick up dents and dirt.
export function mark(
  b: VehicleBuilder,
  id: Stamp,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  zone: number = Z.Trim,
  segments = 0,
) {
  const [u, v, width, height] = stamps[id];
  b.slot = segments ? M.DialMarks : M.Paint;
  b.tag = zone;
  const white = new T.Color('white');
  const pt = (s: number, t: number) => ({ x: x + s * w, y: y + t * h, z });
  const uv = (s: number, t: number) => [(u + (0.5 + s) * width) / 1024, 1 - (v + (0.5 - t) * height) / 1024];
  if (!segments) {
    const i = b.uvs.length;
    b.quad(pt(-0.5, -0.5), pt(0.5, -0.5), pt(0.5, 0.5), pt(-0.5, 0.5), white);
    b.uvs.splice(
      i,
      12,
      ...uv(-0.5, -0.5),
      ...uv(0.5, -0.5),
      ...uv(0.5, 0.5),
      ...uv(-0.5, -0.5),
      ...uv(0.5, 0.5),
      ...uv(-0.5, 0.5),
    );
    return;
  }
  for (let j = 0; j < segments; j++) {
    const a = (2 * Math.PI * j) / segments,
      d = (2 * Math.PI * (j + 1)) / segments;
    const s = 0.5 * Math.cos(a),
      t = 0.5 * Math.sin(a),
      p = 0.5 * Math.cos(d),
      q = 0.5 * Math.sin(d);
    const i = b.uvs.length;
    b.tri(pt(0, 0), pt(s, t), pt(p, q), white);
    b.uvs.splice(i, 6, ...uv(0, 0), ...uv(s, t), ...uv(p, q));
  }
}

export function willysDials(b: VehicleBuilder) {
  const c = willysCabin;
  for (const [id, x, y, r] of [
    ['speed', c.dials.speed.x, c.dialY, c.dials.speed.radius],
    ['fuel', c.dials.rpm.x, c.dialY, c.dials.rpm.radius],
    ['oil', c.dials.oil.x, c.dials.oil.y!, c.dials.oil.radius],
    ['amps', willysGauges.amps.x, willysGauges.amps.y, willysGauges.amps.radius],
    ['temp', willysGauges.temp.x, willysGauges.temp.y, willysGauges.temp.radius],
  ] as const) {
    b.rod({ x, y, z: -0.178 }, { x, y, z: c.dialZ }, r + 0.003, black, M.Rubber);
    b.ring(x, y, c.dialZ + 0.003, r + 0.001, 0.004, black, M.Paint);
    mark(b, id, x, y, c.dialZ + 0.004, r * 2, r * 2, Z.Trim, 36);
  }
}
