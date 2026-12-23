import * as THREE from 'three';
import { bigBroncoCabin, bigBroncoTuning } from '../data/bigBronco';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** Burnt orange with a 1970s three-colour stripe, black steelwork and bare alloy on the engine. */
export const bigBroncoColors = {
  paint: new THREE.Color('#C2521A'),
  stripes: [new THREE.Color('#F0DFB4'), new THREE.Color('#E8A32B'), new THREE.Color('#4A2115')],
  chrome: new THREE.Color('#C9CCC6'),
  alloy: new THREE.Color('#B4B9B8'),
  bar: new THREE.Color('#26292B'),
  frame: new THREE.Color('#33373A'),
  steel: new THREE.Color('#8E938C'),
  rubber: new THREE.Color('#1B1D1F'),
  letters: new THREE.Color('#E6E4DA'),
  flare: new THREE.Color('#212426'),
  well: new THREE.Color('#25282A'),
  liner: new THREE.Color('#303336'),
  glass: new THREE.Color('#405769'),
  grille: new THREE.Color('#17191A'),
  red: new THREE.Color('#C32E22'),
  amber: new THREE.Color('#E97B1B'),
  cover: new THREE.Color('#F2C230'),
  lamp: new THREE.Color('#E3E4D6'),
  seat: new THREE.Color('#2B2C2E'),
  harness: new THREE.Color('#D8741F'),
};

// Leave the lower left white. Everything unmarked samples it.
const prints = {
  ford: [12, 12, 1000, 84],
  tail: [12, 110, 1000, 150],
  badge: [12, 276, 460, 130],
  cubes: [490, 276, 300, 130],
  plate: [12, 420, 540, 178],
  speed: [12, 612, 260, 260],
  rpm: [560, 420, 420, 420],
  oil: [290, 612, 200, 200],
} as const;
type Print = keyof typeof prints;

export function bigBroncoFinish(mat: THREE.MeshPhysicalMaterial): void {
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
  // Separate letters over the paint, with the rest of each label cut away.
  const letters = (key: Print, text: string, font: string, ink: string, edge: string, share = 0.94) =>
    label(key, (w, h) => {
      c.clearRect(-4, -4, w + 8, h + 8);
      c.font = font;
      c.lineJoin = 'round';
      const step = w / text.length;
      Array.from(text).forEach((ch, i) => {
        const at = (i + 0.5) * step;
        c.lineWidth = 9;
        c.strokeStyle = edge;
        c.strokeText(ch, at, h * 0.54, step * share);
        c.fillStyle = ink;
        c.fillText(ch, at, h * 0.54, step * share);
      });
    });
  letters('ford', 'FORD', '900 84px Arial, sans-serif', '#e9e9e2', '#23221f');
  letters('tail', 'BRONCO', '900 142px Arial, sans-serif', '#f0dfb4', '#4a2115');
  letters('badge', 'BRONCO', '900 104px Arial, sans-serif', '#e9e9e2', '#23221f');
  letters('cubes', '545', 'italic 900 124px Arial, sans-serif', '#f0c23a', '#23221f');
  // Fictional Queensland plate, front and back.
  label('plate', (w, h) => {
    c.fillStyle = '#f4f0de';
    c.fillRect(0, 0, w, h);
    c.lineWidth = 6;
    c.strokeStyle = c.fillStyle = '#681e2c';
    c.strokeRect(5, 5, w - 10, h - 10);
    c.font = 'bold 134px Arial, sans-serif';
    c.fillText('LUMPY', w / 2, 83, 488);
    c.font = 'bold 24px Arial, sans-serif';
    c.fillText('QUEENSLAND   •   SUNSHINE STATE', w / 2, 149);
  });
  for (const id of ['speed', 'rpm', 'oil'] as const)
    label(id, (w, h) => {
      const d = bigBroncoCabin.dials[id];
      const white = id === 'rpm';
      c.fillStyle = white ? '#ece9dc' : '#151919';
      c.fillRect(-3, -3, w + 6, h + 6);
      c.translate(w / 2, h / 2);
      const radius = w / 2,
        count = Math.round(d.max / d.minor);
      const redline = bigBroncoTuning.engine.redlineRpm;
      if (white) {
        c.beginPath();
        // Canvas angles start at three o'clock, a quarter turn on from the dial's.
        const turn = (n: number) => DIAL_START + (DIAL_SWEEP * n) / d.max - Math.PI / 2;
        c.arc(0, 0, radius * 0.88, turn(redline), turn(d.max));
        c.lineWidth = radius * 0.09;
        c.strokeStyle = '#cf3a22';
        c.stroke();
      }
      for (let i = 0; i <= count; i++) {
        const n = i * d.minor,
          a = DIAL_START + (DIAL_SWEEP * i) / count,
          major = n % d.major === 0;
        c.fillStyle = white ? '#191b1b' : '#fff6d4';
        c.save();
        c.rotate(a);
        c.fillRect(major ? -3 : -1.5, -radius * 0.92, major ? 6 : 3, radius * (major ? 0.15 : 0.08));
        c.restore();
        if (major) {
          const txt = white ? String(n / 1000) : id === 'oil' ? ['L', '', 'H'][n / d.major] : String(n);
          c.font = `bold ${white ? 50 : 26}px Arial, sans-serif`;
          c.fillText(txt, Math.sin(a) * radius * 0.63, -Math.cos(a) * radius * 0.63);
        }
      }
      c.fillStyle = white ? '#191b1b' : '#e4dfc8';
      c.font = `bold ${white ? 26 : 18}px Arial, sans-serif`;
      c.fillText({ speed: 'km/h', rpm: 'RPM × 1000', oil: 'OIL' }[id], 0, radius * 0.43);
    });
  const map = new THREE.CanvasTexture(sheet);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  mat.map = map;
  mat.alphaTest = 0.4;
  mat.addEventListener('dispose', () => map.dispose());
}

/** One label laid on any surface: `at` gives the point for a share of the way along it, and up it. */
export function printOn(
  b: VehicleBuilder,
  id: Print,
  zone: number,
  at: (along: number, rise: number) => THREE.Vector3Like,
  columns = 8,
): void {
  const [u, v, w, h] = prints[id];
  b.tag = zone;
  b.slot = M.Paint;
  for (let i = 0; i < columns; i++)
    for (const [d, t] of [
      [0, 0.5],
      [0.5, 1],
    ]) {
      const [l, r] = [i / columns, (i + 1) / columns],
        k = b.uvs.length;
      b.quad(at(l, d), at(r, d), at(r, t), at(l, t), new THREE.Color('white'));
      const [x0, x1] = [l, r].map((n) => (u + n * w) / 1024),
        [y0, y1] = [d, t].map((n) => 1 - (v + (1 - n) * h) / 1024);
      b.uvs.splice(k, 12, x0, y0, x1, y0, x1, y1, x0, y0, x1, y1, x0, y1);
    }
}

/** A flat label facing backwards (`dir` 1) or forwards (−1), centred at x, y. */
export const print = (
  b: VehicleBuilder,
  id: Print,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  zone: number,
  dir = 1,
) => printOn(b, id, zone, (u, t) => ({ x: x + dir * (u - 0.5) * w, y: y + (t - 0.5) * h, z }), 1);

/** A round dial face, facing backwards. */
export function printDial(
  b: VehicleBuilder,
  id: 'speed' | 'rpm' | 'oil',
  x: number,
  y: number,
  z: number,
  r: number,
): void {
  const [u, v, w, h] = prints[id];
  b.tag = Z.Trim;
  b.slot = M.DialMarks;
  const steps = 48;
  const at = (i: number) => {
    const a = (i * 2 * Math.PI) / steps;
    return [Math.cos(a), Math.sin(a)];
  };
  for (let i = 0; i < steps; i++) {
    const corners = [[0, 0], at(i), at(i + 1)];
    const k = b.uvs.length;
    const [p, q, s] = corners.map(([c, d]) => ({ x: x + c * r, y: y + d * r, z }));
    b.tri(p, q, s, new THREE.Color('white'));
    b.uvs.splice(
      k,
      6,
      ...corners.flatMap(([c, d]) => [(u + ((c + 1) / 2) * w) / 1024, 1 - (v + ((1 - d) / 2) * h) / 1024]),
    );
  }
}

export function bigBroncoPlate(b: VehicleBuilder, x: number, y: number, z: number, dir: number): void {
  const zone = dir > 0 ? Z.Rear : Z.Front;
  b.block(x, y, z, 0.389, 0.139, 0.014, bigBroncoColors.rubber, M.Rubber, zone, 0.006);
  print(b, 'plate', x, y, z + dir * 0.0085, 0.373, 0.123, zone, dir);
}
