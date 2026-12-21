import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { vehicles } from '../data/vehicles';
import * as T from 'three';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { cornerWrap, extrudeZ, rounded, type Vtx } from './bodyShapes';
import { buildStowedPair } from './stowedBoards';
import { touringWear } from './wornPaint';

// Australian petrol GQ. The two views of the '89 ST by OSX show the factory
// sheet metal and step. The stripped nose and bare roof follow the creek photos.
// https://commons.wikimedia.org/wiki/File:1989_Nissan_Patrol_(GQ)_ST_wagon_(2015-06-15)_01.jpg
// https://commons.wikimedia.org/wiki/File:1989_Nissan_Patrol_(GQ)_ST_wagon_(2015-06-15)_02.jpg
const c = (n: string) => new T.Color(n);
const paint = c('#585f6c'),
  jet = c('#141719'),
  rubber = c('#242628'),
  slate = c('#494c50'),
  bright = c('#e1e3de'),
  steel = c('#999ea0'),
  amber = c('#dd671a'),
  red = c('#981e23');
export const gqPaint = {
  paint,
  lower: paint,
  flare: c('#6f7377'),
  screen: c('#4c617c'),
  window: c('#222c3d'),
};
const v = (x: number, y: number, z: number) => ({ x, y, z });
const signs = {
  plate: [10, 10, 560, 184],
  grille: [12, 214, 760, 158],
  badge: [10, 392, 620, 80],
  hub: [620, 10, 192, 164],
  speed: [824, 6, 192, 192],
  rpm: [824, 212, 192, 192],
};
// All labels share the same paint texture and draw call. Leave the bottom
// left white for the unlabelled panels and all of the dash.
export function gqFinish(material: T.MeshPhysicalMaterial) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1024, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const stamp = (name: keyof typeof signs, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = signs[name];
    ctx.save();
    ctx.translate(x, y);
    draw(w, h);
    ctx.restore();
  };
  stamp('plate', (w, h) => {
    ctx.fillStyle = '#eeeade';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = '#551c28';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(5, 5, w - 10, h - 10, 12);
    ctx.stroke();
    ctx.font = 'bold 139px Arial, sans-serif';
    ctx.fillText('806', 137, 83, 222);
    ctx.fillText('KKP', 410, 83, 224);
    ctx.beginPath();
    ctx.arc(275, 86, 8, 0, 2 * Math.PI);
    ctx.fill();
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText('QUEENSLAND - SUNSHINE STATE', 280, 158, 490);
    for (const x of [83, 477]) {
      ctx.fillStyle = '#686861';
      ctx.beginPath();
      ctx.arc(x, 20, 7, 0, 2 * Math.PI);
      ctx.fill();
    }
  });
  stamp('grille', (w, h) => {
    ctx.fillStyle = '#111317';
    ctx.fillRect(0, 0, w, h);
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#c5cad2');
    shade.addColorStop(0.27, '#ffffff');
    shade.addColorStop(0.52, '#eaecef');
    shade.addColorStop(0.54, '#b7bec2');
    shade.addColorStop(1, '#f5f6ee');
    ctx.translate(w / 2, h / 2);
    ctx.scale(1.055, 0.95);
    ctx.font = '900 187px Arial, sans-serif';
    ctx.lineWidth = 6;
    ctx.fillStyle = ctx.strokeStyle = shade;
    ctx.strokeText('NISSAN', 0, 9, 690);
    ctx.fillText('NISSAN', 0, 9, 690);
  });
  stamp('badge', (w, h) => {
    ctx.fillStyle = '#292b30';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#dbdfe2';
    ctx.font = '900 92px Arial,sans-serif';
    ctx.fillText('PATROL', 203, 45, 392);
    ctx.font = 'italic bold 70px Arial,sans-serif';
    ctx.fillText('4WD', 507, 49, 184);
  });
  stamp('hub', (w, h) => {
    ctx.fillStyle = '#23262a';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e0e1dc';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 68, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#353942';
    ctx.fillRect(0, 56, w, 52);
    ctx.font = 'bold 43px Arial,sans-serif';
    ctx.fillStyle = 'white';
    ctx.fillText('NISSAN', 96, 86, 180);
  });
  for (const id of ['speed', 'rpm'] as const)
    stamp(id, (w, h) => {
      const dial = vehicles.gq.cabin.dials[id];
      ctx.fillStyle = '#16191a';
      ctx.fillRect(0, 0, w, h);
      ctx.translate(w / 2, h / 2);
      ctx.font = 'bold 19px Arial,sans-serif';
      for (let n = 0; n <= dial.max; n += dial.major) {
        const a = DIAL_START + (DIAL_SWEEP * n) / dial.max;
        ctx.fillStyle = id === 'rpm' && n >= vehicles.gq.tuning.engine.redlineRpm ? '#fc705a' : '#f7f2d8';
        ctx.fillText(String(id === 'rpm' ? n / 1000 : n), Math.sin(a) * 71, -Math.cos(a) * 71);
      }
      ctx.fillStyle = '#e4e5db';
      ctx.font = 'bold 14px Arial,sans-serif';
      ctx.fillText(id === 'speed' ? 'km/h' : '×1000', 0, 46);
    });
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  material.map = tex;
  const [front, , rear] = vehicles.gq.tuning.wheels;
  touringWear(material, [front.z, rear.z]);
}

function mark(
  b: VehicleBuilder,
  name: keyof typeof signs,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  dx: number,
  dz = 0,
) {
  const [u, v0, w, h] = signs[name],
    p = (a: number, k: number) => v(x + (a * dx * width) / 2, y + (k * height) / 2, z + (a * dz * width) / 2);
  const i = b.uvs.length;
  b.slot = M.Paint;
  b.quad(p(-1, 1), p(-1, -1), p(1, -1), p(1, 1), c('#ffffff'));
  const l = u / 1024,
    r = (u + w) / 1024,
    t = 1 - v0 / 512,
    bt = 1 - (v0 + h) / 512;
  b.uvs.splice(i, 12, l, t, l, bt, r, bt, l, t, r, bt, r, t);
}

function numberPlate(b: VehicleBuilder, x: number, y: number, z: number, dir: number) {
  b.block(x, y, z, 0.381, 0.137, 0.019, jet, M.Rubber, dir > 0 ? Z.Rear : Z.Front, 0.006);
  mark(b, 'plate', x, y, z + dir * 0.0105, 0.362, 0.121, dir);
}

// The grille moulding is one piece. The three air openings lean in a little
// towards the badge. The lamp bowls flare out towards the indicators.
export function gqFace(b: VehicleBuilder) {
  const nose = -2.27;
  const face = (outline: Vtx[], a: number, d: number, col: T.Color, bevel = 0.003) => {
    extrudeZ(b, new T.Shape(rounded(outline)), nose - d, nose - a, col, M.Rubber, Z.Front, bevel);
  };
  b.block(0, 0.416, nose - 0.009, 1.541, 0.354, 0.052, slate, M.Rubber, Z.Front, 0.022);
  b.block(0, 0.585, nose - 0.025, 1.54, 0.026, 0.046, steel, M.Metal, Z.Front, 0.009);
  b.block(0, 0.252, nose - 0.011, 1.56, 0.047, 0.036, rubber, M.Rubber, Z.Front, 0.009);
  for (const side of [-1, 0, 1]) {
    const cx = side * 0.327;
    const pt = (x: number, y: number): Vtx => [cx + x - side * (y - 0.42) * 0.107, y, 0.018];
    face(
      [pt(-0.15, 0.294), pt(0.15, 0.294), pt(0.15, 0.54), pt(-0.15, 0.54)],
      0.03,
      0.042,
      c('#0b0e11'),
      0.005,
    );
    for (let i = 0; i < 6; i++) {
      const y = 0.312 + i * 0.039;
      b.push()
        .translate(cx - side * (y - 0.42) * 0.107, y, nose - 0.047)
        .rotate(-0.19, 0, 0);
      b.block(0, 0, 0, 0.288, 0.014, 0.016, c('#34373b'), M.Rubber, Z.Front, 0.002);
      b.pop();
    }
  }
  b.block(0, 0.427, nose - 0.057, 0.469, 0.106, 0.019, jet, M.Rubber, Z.Front, 0.006);
  mark(b, 'grille', 0, 0.427, nose - 0.067, 0.461, 0.098, -1);
  b.block(0, 0.643, nose - 0.056, 0.093, 0.071, 0.009, slate, M.Metal, Z.Front, 0.004);
  mark(b, 'hub', 0, 0.643, nose - 0.061, 0.091, 0.072, -1);
  for (const s of [-1, 1]) {
    const x = s * 0.64,
      y = 0.427,
      z = nose - 0.054;
    face(
      [
        [s * 0.532, 0.289, 0.027],
        [s * 0.747, 0.289, 0.023],
        [s * 0.748, 0.554, 0.022],
        [s * 0.502, 0.554, 0.023],
      ],
      0.027,
      0.049,
      rubber,
    );
    b.block(x, 0.294, nose - 0.047, 0.184, 0.018, 0.024, steel, M.Metal, Z.Front, 0.005);
    b.ring(x, y, z + 0.001, 0.096, 0.013, jet, M.Rubber, 'z', Z.Front);
    b.ring(x, y, z - 0.011, 0.091, 0.005, bright, M.Metal, 'z', Z.Front);
    // Convex fluted glass, with the darker upper reflector visible through it.
    const node = (i: number, j: number) => {
      const phi = (i * Math.PI) / 18,
        a = (j * Math.PI) / 12;
      return v(
        x + 0.087 * Math.cos(a) * Math.cos(phi),
        y + 0.087 * Math.sin(a),
        z - 0.009 - 0.024 * Math.cos(a) * Math.sin(phi),
      );
    };
    b.slot = M.Headlamp;
    b.tag = Z.Front;
    for (let j = -6; j < 6; j++)
      for (let i = 0; i < 18; i++) {
        const k =
          (j > 2 ? 0.17 : j > 0 ? 0.27 : j === 0 ? 0.56 : j === -2 ? 0.68 : 0.42) *
          (i % 2 ? 0.73 : 1) *
          (i >= 7 && i <= 10 && Math.abs(j) < 2 ? 1.35 : 1);
        b.quad(
          node(i, j),
          node(i + 1, j),
          node(i + 1, j + 1),
          node(i, j + 1),
          bright.clone().multiplyScalar(k * (Math.abs(i - 9) < 2 && j === -1 ? 1.4 : 0.6)),
        );
      }
    b.ring(x, y, z - 0.019, 0.082, 0.0025, steel, M.Metal, 'z', Z.Front);
    // Small bright prism at the focus, above the chrome lower ring.
    b.block(x - 0.012, y - 0.024, z - 0.034, 0.015, 0.007, 0.002, bright, M.Headlamp, Z.Front);
    const wrap = (dy: number, h: number, d: number, col: T.Color, slot: number) => {
      cornerWrap(b, s, s * 0.749, nose + 0.068, 0.125 + d, 0.103 + d, dy, h, col, slot, Z.Front, 0, 0.98);
    };
    wrap(0.41, 0.327, 0.002, rubber, M.Rubber);
    wrap(0.501, 0.068, 0.008, c('#797c82'), M.Headlamp);
    for (let line = 0; line < 4; line++) wrap(0.473 + line * 0.016, 0.004, 0.009, steel, M.Headlamp);
    wrap(0.377, 0.164, 0.009, c('#a1400f'), M.Amber);
    // A recessed bulb and a narrow highlight on the clear corner lens.
    for (let i = 0; i < 8; i++) {
      const edge = i / 8;
      cornerWrap(
        b,
        s,
        s * 0.749,
        nose + 0.068,
        0.136,
        0.114,
        0.37,
        0.11 - (0.047 * Math.abs(i - 3.5)) / 3.5,
        i > 1 && i < 6 ? amber : c('#bc491a'),
        M.Amber,
        Z.Front,
        edge + 0.012,
        edge + 0.106,
      );
    }
    for (let k = 0; k < 7; k++) wrap(0.311 + 0.022 * k, 0.005, 0.01, c('#b94b14'), M.Amber);
    b.block(s * 0.874, 0.474, -0.89, 0.021, 0.046, 0.091, rubber, M.Rubber, Z.Front, 0.008);
    b.block(s * 0.884, 0.474, -0.89, 0.011, 0.038, 0.081, amber, M.Amber, Z.Front, 0.005);
    // Bare box-section ends below the front panel, no bull bar or driving lights.
    const hx = s * 0.35;
    b.block(hx, 0.021, -2.247, 0.099, 0.152, 0.193, rubber, M.Metal, Z.Trim, 0.009);
    b.block(hx, 0.021, -2.345, 0.077, 0.111, 0.005, jet, M.Rubber, Z.Trim);
    b.block(hx, 0.105, -2.258, 0.134, 0.025, 0.174, slate, M.Metal, Z.Trim, 0.005);
    for (const k of [-1, 1])
      b.block(hx + k * 0.05, 0.087, -2.346, 0.012, 0.016, 0.012, steel, M.Metal, Z.Trim);
  }
  b.block(0, 0.174, -2.217, 1.45, 0.138, 0.14, jet, M.Rubber, Z.Trim, 0.009);
  b.block(0, 0.124, -2.267, 0.845, 0.093, 0.064, rubber, M.Metal, Z.Trim, 0.007);
  numberPlate(b, 0, 0.154, -2.31, -1);
}

export function gqTrim(b: VehicleBuilder) {
  for (const s of [-1, 1]) {
    b.tag = Z.Sides;
    mark(b, 'badge', s * 0.877, 0.591, -0.984, 0.306, 0.039, 0, -s);
    b.block(0.884 * s, 0.59, 0.17, 0.012, 0.027, 0.024, bright, M.Metal, Z.Sides, 0.005);
    b.block(0.892 * s, 0.593, 0.17, 0.005, 0.004, 0.014, jet, M.Rubber, Z.Sides);
    b.block(0.875 * s, 0.142, 0.01, 0.031, 0.073, 1.86, rubber, M.Rubber, Z.Sides, 0.006);
  }
  // Whip aerial on the passenger side of the guard.
  b.rod(v(-0.768, 0.726, -0.878), v(-0.768, 0.793, -0.878), 0.013, rubber, M.Rubber, Z.Front);
  b.rod(v(-0.768, 0.792, -0.878), v(-0.793, 1.434, -0.791), 0.0035, steel, M.Metal, Z.Front);
}

export function gqRear(b: VehicleBuilder) {
  b.tag = Z.Rear;
  mark(b, 'badge', -0.475, 0.727, 2.456, 0.386, 0.043, 1);
  numberPlate(b, -0.441, 0.433, 2.467, 1);
  for (const s of [-1, 1]) {
    const x = s * 0.797;
    b.block(x, 0.424, 2.453, 0.15, 0.362, 0.045, rubber, M.Rubber, Z.Rear, 0.015);
    for (const [y, h, col, slot] of [
      [0.515, 0.148, red, M.Red],
      [0.399, 0.062, bright, M.Lamp],
      [0.313, 0.101, c('#c65319'), M.Amber],
    ] as const) {
      b.block(x, y, 2.478, 0.143, h, 0.029, col, slot, Z.Rear, 0.009);
      b.block(s * 0.877, y, 2.414, 0.019, h, 0.119, col, slot, Z.Rear, 0.007);
      for (const dy of [-0.27, 0, 0.27])
        b.block(x, y + dy * h, 2.494, 0.134, 0.003, 0.003, col.clone().multiplyScalar(0.68), slot, Z.Rear);
    }
    b.block(s * 0.85, 0.118, 2.397, 0.069, 0.125, 0.174, steel, M.Metal, Z.Rear, 0.024);
    b.block(s * 0.645, 0.104, 2.514, 0.494, 0.16, 0.192, steel, M.Metal, Z.Rear, 0.032);
    b.block(s * 0.429, 0.093, 2.559, 0.093, 0.21, 0.168, rubber, M.Rubber, Z.Rear, 0.013);
    for (const off of [0.51, 0.806])
      b.block(s * off, 0.103, 2.611, 0.016, 0.017, 0.008, bright, M.Metal, Z.Rear, 0.003);
  }
  b.block(0, 0.025, 2.534, 0.815, 0.041, 0.191, bright, M.Metal, Z.Rear, 0.012);
  for (let i = 0; i < 5; i++) b.block(0, 0.047, 2.48 + i * 0.03, 0.805, 0.006, 0.012, steel, M.Metal, Z.Rear);
  b.block(0, 0.008, 2.56, 0.084, 0.068, 0.24, rubber, M.Metal, Z.Trim, 0.008);
  b.ring(0, 0.02, 2.681, 0.032, 0.012, steel, M.Metal, 'y', Z.Trim);
}
export function gqNumbers(b: VehicleBuilder, widen: number) {
  const cab = vehicles.gq.cabin;
  b.tag = Z.Trim;
  for (const key of ['rpm', 'speed'] as const) {
    const dial = cab.dials[key],
      d = 1.29 * dial.radius;
    mark(b, key, dial.x / widen, cab.dialY, cab.dialZ + 0.0058, d / widen, d, 1);
  }
}

export function gqBoards(index: number) {
  return buildStowedPair('maxtrax', { x: index ? 0.26 : -0.26, y: 0.245, z: 1.757, zone: Z.Trim });
}
