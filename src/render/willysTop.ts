import * as T from 'three';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { drab, lip, shade } from './willysPaint';

// TM 9-803, para 170. Top fastened to the windscreen and both bows,
// removable side curtains off. Heights relative to the 450 mm body origin.
// Estimate the bow stations, folds, window, fastenings and colours from
// drawing 83091 and photos 03, 12, 23, 24, 33, 34 and 64.
const cloth = new T.Color('#888362'),
  lining = new T.Color('#59563b'),
  binding = new T.Color('#aaa17a'),
  webbing = new T.Color('#777150'),
  buckle = new T.Color('#867f63');
const point = (x: number, y: number, z: number) => ({ x, y, z });
type Surface = (u: number, v: number) => T.Vector3Like;
const { sin, cos, PI } = Math;
const front = -0.087,
  mid = 0.754,
  rear = 1.532;
const mix = T.MathUtils.lerp;

// Each span hangs between its supports. The bows flatten the creases
// across the width and turn down at the shoulders.
function roof(u: number, z: number) {
  const fore = z < mid;
  const t = fore ? (z - front) / (mid - front) : (z - mid) / (rear - mid);
  const x = Math.abs(u);
  const round = Math.max(0, (x - 0.8125) / 0.1875);
  const curl = 0.034 * round ** 2;
  const crown = 0.014 * Math.max(0, 1 - (x / 0.8125) ** 2) ** 2;
  const height = fore ? mix(1.147, 1.264, t) : mix(1.264, 1.322, t);
  const tension = fore ? t : 1;
  const ripple = sin(19 * u + 4 * t) + 0.52 * sin(39 * u - 3 * t);
  const sag = sin(PI * t) * ((fore ? 0.021 : 0.016) + 0.004 * ripple);
  return point(u * (0.628 + 0.071 * tension), height - sag - (crown + curl) * tension, z);
}

// The valance curls around the upper corners of the back curtain.
function skirt(side: number, z: number, t: number) {
  const p = roof(side, z);
  const f = Math.min(1, (z - front) / 0.43);
  const depth = 0.012 + f * (0.066 + 0.007 * sin(6 * z + side) + 0.004 * cos(12 * z));
  return point(p.x + side * t * (0.012 + 0.005 * sin(10 * z)), p.y - t * depth, z);
}

// Straps draw in the lower corners and pucker the hem. Build around
// a real opening so the seat backs and the track show through the rear.
function curtain(u: number, t: number) {
  const top = roof(u, rear);
  const loose = (1 - t) ** 2;
  const ripple = sin(46 * u + 4 * t) + 0.5 * cos(33 * u - 11 * t);
  const pull = cos(5 * PI * u);
  return point(
    top.x - u * (0.112 * loose + 0.01 * sin(t * PI)),
    mix(0.564, top.y, t) + loose * (0.008 * pull + 0.003 * ripple),
    mix(1.57, rear, t) + sin(PI * t) * (0.009 + 0.005 * ripple + 0.014 * loose * pull),
  );
}

// Smooth each made-up cloth panel, with a darker reverse visible from
// the seat. Both sides stay part of the normal dent and dirt geometry.
function panel(b: VehicleBuilder, at: Surface, nx: number, ny: number, reverse = false, window = false) {
  const positions: number[] = [],
    indices: number[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const p = at(i / nx, j / ny);
      positions.push(p.x, p.y, p.z);
      if (!i || !j) continue;
      const d = j * (nx + 1) + i,
        a = d - nx - 2;
      indices.push(a, a + 1, d, a, d, d - 1);
    }
  b.slot = window ? M.Glass : M.Fabric;
  b.tag = Z.Roof;
  for (const outside of window ? [true] : [true, false]) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setIndex(outside === reverse ? indices.slice().reverse() : indices);
    g.computeVertexNormals();
    b.geometry(g, window ? new T.Color('#a4af9e') : outside ? cloth : lining);
  }
}

export function willysTop(b: VehicleBuilder) {
  function seam(at: (t: number) => T.Vector3Like, n: number, r = 0.004, col = binding) {
    b.chain(
      Array.from({ length: n + 1 }, (_, i) => at(i / n)),
      r,
      col,
      M.Fabric,
      Z.Roof,
    );
  }
  for (const [a, z] of [
    [front, mid],
    [mid, rear],
  ]) {
    panel(b, (s, t) => roof(2 * s - 1, mix(a, z, t)), 32, 16, true);
    for (const side of [-1, 1]) {
      panel(b, (s, t) => skirt(side, mix(a, z, s), t), 16, 2, side < 0);
      seam((s) => skirt(side, mix(a, z, s), 1), 16);
      seam((s) => roof(side * 0.335, mix(a, z, s)), 16, 0.0025, webbing);
    }
    // TM bow flaps wrap the cross tubes. The centre of the tube
    // stays below the cloth even where the canvas hangs lowest.
    const bow = [point(-0.716, 0.557, 1.235), point(-0.689, roof(-1, z).y - 0.056, z)];
    for (let i = -8; i <= 8; i++) {
      const p = roof(i / 8, z);
      bow.push(point(p.x * 0.971, p.y - 0.021, z - 0.018));
    }
    bow.push(point(0.689, roof(1, z).y - 0.056, z), point(0.716, 0.557, 1.235));
    b.chain(bow, 0.013, lip, M.Paint, Z.Roof);
    seam(
      (s) => {
        const p = roof(2 * s - 1, z);
        return point(p.x, p.y - 0.005, p.z);
      },
      32,
      0.005,
      webbing,
    );
  }
  // Header tape and the row of snaps above the two wiper pivots.
  b.block(0, 1.139, front, 1.258, 0.022, 0.036, webbing, M.Fabric, Z.Roof, 0.006);
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.118;
    b.rod(point(x, 1.138, front - 0.017), point(x, 1.138, front - 0.023), 0.006, shade, M.Metal, Z.Roof);
  }
  for (const s of [-1, 1]) {
    const x = s * 0.716;
    b.rod(point(x - 0.017, 0.557, 1.235), point(x + 0.017, 0.557, 1.235), 0.022, shade, M.Paint, Z.Trim);
    b.block(x, 0.565, 1.235, 0.073, 0.012, 0.025, drab, M.Paint, Z.Trim);
  }

  // Four strips follow the rounded window cut-out. Match the horizontal
  // and vertical radii in metres despite the different panel dimensions.
  // At the top and bottom joins, 12 + 8 + 12 columns at 1/16 intervals
  // keep the rippled fabric watertight across all three panels.
  const low = 0.445,
    high = 0.811;
  const inset = (t: number) => Math.max(0, 1 - Math.min(t - low, high - t) / 0.074);
  const half = (t: number) => 0.25 + 0.078 * Math.sqrt(Math.max(0, 1 - inset(t) ** 2));
  for (const [a, z] of [
    [0, low],
    [high, 1],
  ])
    panel(b, (s, t) => curtain(2 * s - 1, mix(a, z, t)), 32, 10);
  const row = (v: number) => mix(low, high, 0.5 - 0.5 * cos(PI * v));
  for (const s of [-1, 1]) {
    panel(b, (u, v) => curtain(s * mix(half(row(v)), 1, u), row(v)), 12, 20, s < 0);
    seam((t) => curtain(s, t), 20, 0.0055);
    seam((v) => curtain(s * half(row(v)), row(v)), 20, 0.007, webbing);
  }
  panel(b, (u, v) => curtain((2 * u - 1) * half(row(v)), row(v)), 8, 20, false, true);
  for (const t of [low, high]) seam((u) => curtain(0.25 * (2 * u - 1), t), 8, 0.007, webbing);
  seam((u) => curtain(2 * u - 1, 0), 32, 0.007, webbing);
  for (const u of [-0.96, -0.64, -0.32, 0, 0.32, 0.64, 0.96]) {
    const { x, y, z } = curtain(u, 0);
    b.block(x, y - 0.018, z + 0.008, 0.029, 0.121, 0.009, webbing, M.Fabric, Z.Rear);
    b.block(x, y - 0.024, z + 0.014, 0.04, 0.025, 0.014, buckle, M.Metal, Z.Rear);
    b.block(x, y - 0.024, z + 0.023, 0.026, 0.013, 0.006, shade, M.Fabric, Z.Rear);
  }
}
