import * as T from 'three';
import { jeepCabin, jeepTuning } from '../data/jeep';
import { DIAL_START, DIAL_SWEEP } from './vehicleInstruments';
import { VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

/** Red enamel, with the darker red of its edges and shut lines. The side badges are printed on it too. */
export const jeepColors = {
  red: new T.Color('#cf2430'),
  lip: new T.Color('#b21f29'),
  darkRed: new T.Color('#50161c'),
};

// One small texture shared by both side badges, a fictional plate and the instrument faces.
const signs = {
  badge: [8, 8, 239, 280],
  plate: [8, 305, 484, 157],
  speed: [261, 8, 128, 128],
  rpm: [261, 156, 128, 128],
};
export function jeepFinish(mat: T.MeshPhysicalMaterial) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 512, 512);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const stamp = (id: keyof typeof signs, fn: (w: number, h: number) => void) => {
    const [x, y, w, h] = signs[id];
    ctx.save();
    ctx.translate(x, y);
    fn(w, h);
    ctx.restore();
  };
  stamp('plate', (w, h) => {
    ctx.fillStyle = '#f6f3db';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = ctx.fillStyle = '#6a1b25';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.font = 'bold 98px Arial';
    ctx.fillText('TJ • 040', w / 2, 64, w - 30);
    ctx.font = 'bold 21px Arial';
    ctx.fillText('QUEENSLAND', w / 2, 130);
  });
  stamp('badge', (w, h) => {
    ctx.fillStyle = jeepColors.red.getStyle();
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e6e2d2';
    ctx.shadowColor = '#351118';
    ctx.shadowOffsetY = 3;
    ctx.font = 'bold 38px Arial';
    ctx.fillText('WRANGLER', w / 2, 24, w * 0.89);
    ctx.font = 'bold 24px Arial';
    ctx.fillText('4.0L', w / 2, 55);
    ctx.font = 'italic bold 46px Georgia';
    ctx.fillText('Sport', w / 2, 97);
    ctx.font = '900 72px Arial';
    ctx.fillText('Jeep', w / 2, 217);
  });
  for (const key of ['speed', 'rpm'] as const)
    stamp(key, (w, h) => {
      const d = jeepCabin.dials[key];
      ctx.fillStyle = '#202126';
      ctx.fillRect(0, 0, w, h);
      ctx.font = 'bold 14px Arial';
      for (let n = 0; n <= d.max; n += d.major) {
        const a = DIAL_START + (DIAL_SWEEP * n) / d.max;
        ctx.fillStyle = key === 'rpm' && n >= jeepTuning.engine.redlineRpm ? '#f66' : '#fffbdd';
        ctx.fillText(
          String(key === 'rpm' ? n / 1000 : n),
          w / 2 + Math.sin(a) * 50,
          h / 2 - Math.cos(a) * 50,
        );
      }
      ctx.fillStyle = '#e9ebda';
      ctx.font = '12px Arial';
      ctx.fillText(key === 'rpm' ? '×1000' : 'km/h', 64, 90);
    });
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  mat.map = tex;
}

export function lettering(
  b: VehicleBuilder,
  id: keyof typeof signs,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  dx: number,
  dz: number,
) {
  const pt = (i: number, j: number) => ({
    x: x + (i * dx * w) / 2,
    y: y + (j * h) / 2,
    z: z + (i * dz * w) / 2,
  });
  const [u, v, r, d] = signs[id],
    left = u / 512,
    right = (u + r) / 512,
    top = 1 - v / 512,
    btm = 1 - (v + d) / 512;
  const i = b.uvs.length;
  b.slot = M.Paint;
  b.quad(pt(-1, 1), pt(-1, -1), pt(1, -1), pt(1, 1), new T.Color('#ffffff'));
  b.uvs.splice(i, 12, left, top, left, btm, right, btm, left, top, right, btm, right, top);
}
