import * as T from 'three';
import { VehicleBuilder, VehicleMaterial as M, BodyZone as Z } from './vehicleGeometry';

// The Blender front mesh combines the two guards with the bonnet, grille and
// scuttle. Follow their welded edges from the outside lip to keep the cowl and remove the
// superseded guards, bonnet and front panel. Keep the paint and dirt tags on the remaining triangles.
export function removeFront(
  s: { pos: number[]; nrm: number[]; col: number[]; tag: number[]; slot: number[] },
  start: number,
) {
  const parent = new Map<string, string>();
  function root(k: string): string {
    const p = parent.get(k);
    if (!p || p === k) return k;
    const r = root(p);
    parent.set(k, r);
    return r;
  }
  const keys: string[] = [],
    seeds: string[] = [];
  for (let i = start; i < s.slot.length; i++) {
    const j = i * 3,
      x = s.pos[j],
      y = s.pos[j + 1],
      z = s.pos[j + 2];
    const k = [x, y, z].map((v) => Math.round(v * 10000)).join(',');
    keys.push(k);
    if ((i - start) % 3) parent.set(root(k), root(keys[keys.length - 2]));
    if (z < -0.9) seeds.push(k);
  }
  const old = new Set(seeds.map(root));
  let to = start;
  for (let i = start; i < s.slot.length; i++) {
    if (old.has(root(keys[i - start]))) continue;
    for (const a of [s.pos, s.nrm, s.col]) for (let k = 0; k < 3; k++) a[to * 3 + k] = a[i * 3 + k];
    s.tag[to] = s.tag[i];
    s.slot[to++] = s.slot[i];
  }
  for (const a of [s.pos, s.nrm, s.col]) a.length = to * 3;
  s.tag.length = s.slot.length = to;
}

// Matched cross sections. Winding is mirrored with the guard, so either side
// can be viewed from underneath without enabling two-sided paint.
export function loft(rows: T.Vector3[][], flip: boolean, loop = false) {
  const g = new T.BufferGeometry().setFromPoints(rows.flat());
  const index: number[] = [],
    n = rows[0].length;
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - (loop ? 0 : 1); j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n);
      if (flip) index.push(a, b, a + n, b, b + n, a + n);
      else index.push(a, a + n, b, b, a + n, b + n);
    }
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function addGuards(b: VehicleBuilder, paint: T.Color, lift: number) {
  const curve = new T.CatmullRomCurve3(
    [
      [-1.695, 0.315],
      [-1.56, 0.321],
      [-1.475, 0.36],
      [-1.34, 0.462],
      [-1.26, 0.485],
      [-1.13, 0.493],
      [-0.985, 0.49],
      [-0.92, 0.468],
      [-0.843, 0.38],
      [-0.712, 0.138],
      [-0.665, 0.093],
      [-0.585, 0.087],
      [-0.35, 0.087],
    ].map(([z, y]) => new T.Vector3(0, y, z)),
  );
  const path = curve.getSpacedPoints(56);
  for (const sign of [-1, 1]) {
    const rows = path.map((v, i) => {
      const slope = path[Math.min(i + 1, path.length - 1)]
        .clone()
        .sub(path[Math.max(i - 1, 0)])
        .normalize();
      const point = (x: number, d: number) =>
        new T.Vector3(sign * x, v.y + lift + d * slope.z, v.z - d * slope.y);
      const inset = 0.505 + 0.21 * T.MathUtils.smoothstep(v.z, -0.695, -0.585);
      return [
        point(inset, -0.031),
        point(inset, 0.002),
        point(0.66 + Math.max(0, inset - 0.62), 0.001),
        point(0.782, 0),
        point(0.804, -0.004),
        point(0.82, -0.014),
        point(0.831, -0.033),
        point(0.833, -0.052),
        point(0.827, -0.064),
        point(0.817, -0.067),
        point(0.81, -0.059),
        point(0.802, -0.042),
        point(0.78, -0.033),
        point(inset, -0.031),
      ];
    });
    b.slot = M.Paint;
    b.tag = Z.Front;
    b.geometry(loft(rows, sign < 0), paint);
    for (const end of [0, rows.length - 1]) {
      const r = rows[end];
      for (let j = 1; j < r.length - 2; j++) {
        if ((end === 0) === sign > 0) b.tri(r[0], r[j], r[j + 1], paint);
        else b.tri(r[0], r[j + 1], r[j], paint);
      }
    }
    // Join the return to the valance along the inboard edge.
    const cheek = path
      .filter((p) => p.z < -0.64)
      .map((v) => [
        new T.Vector3(sign * 0.521, lift + 0.472, v.z),
        new T.Vector3(sign * 0.521, lift + v.y - 0.022, v.z),
      ]);
    b.geometry(loft(cheek, sign < 0), paint);
    // A dark recessed inner return, clear of the swept steering envelope.
    const lining = path
      .filter((p) => p.z < -0.665)
      .map((v) => [
        new T.Vector3(sign * 0.508, lift + v.y - 0.028, v.z),
        new T.Vector3(sign * 0.508, lift + 0.024, v.z),
      ]);
    b.slot = M.Rubber;
    b.geometry(loft(lining, sign < 0), new T.Color(0x211f1d));
    // Curved leading tip carries the two-colour side repeater.
    const lampX = sign * 0.69;
    b.block(lampX, 0.343 + lift, -1.645, 0.156, 0.061, 0.085, paint, M.Paint, Z.Front, 0.014);
    b.block(
      lampX,
      0.424 + lift,
      -1.664,
      0.164,
      0.142,
      0.095,
      new T.Color(0x38352f),
      M.Rubber,
      Z.Front,
      0.018,
    );
    b.block(lampX, 0.405 + lift, -1.715, 0.152, 0.085, 0.034, new T.Color(0xf98115), M.Amber, Z.Front, 0.013);
    b.block(
      lampX,
      0.466 + lift,
      -1.715,
      0.152,
      0.039,
      0.034,
      new T.Color(0xdedbcb),
      M.Headlamp,
      Z.Front,
      0.009,
    );
    b.block(
      sign * 0.774,
      0.405 + lift,
      -1.664,
      0.028,
      0.083,
      0.085,
      new T.Color(0xe8780e),
      M.Amber,
      Z.Front,
      0.012,
    );
  }
}

// The original tyre had uninterrupted circumferential ribs. Keep its bead,
// wheel centre and outside diameter, and build separate staggered shoulders.
export function roadTyre(radius: number) {
  const b = new VehicleBuilder();
  b.slot = M.Rubber;
  b.tag = Z.Trim;
  const rubber = new T.Color(0x292929),
    tread = new T.Color(0x343332);
  const profile = [
    [0.074, 0.196],
    [0.088, 0.207],
    [0.099, 0.222],
    [0.109, 0.259],
    [0.113, 0.303],
    [0.111, 0.328],
    [0.109, 0.345],
    [0.105, 0.355],
    [0.096, 0.363],
    [0.078, 0.366],
    [0.04, 0.367],
  ];
  const ring = [
    ...profile,
    [0, 0.367],
    ...profile
      .slice()
      .reverse()
      .map(([x, r]) => [-x, r]),
  ];
  const tau = 2 * Math.PI;
  const point = (x: number, r: number, a: number) => new T.Vector3(x, r * Math.cos(a), r * Math.sin(a));
  const rows = Array.from({ length: 81 }, (_, i) => ring.map(([x, r]) => point(x, r, (tau * i) / 80)));
  b.geometry(loft(rows, true), rubber);
  const N = 40;
  for (let i = 0; i < N; i++)
    for (const sign of [-1, 1]) {
      const theta = (tau * (i + (sign < 0 ? 0.44 : 0))) / N;
      for (const centre of [false, true]) {
        const dx = i % 2 ? 0.006 : -0.003;
        const section = centre
          ? [
              [0.003, 0.366, radius],
              [0.037 + dx, 0.366, radius],
            ]
          : [
              [0.048 + dx, 0.365, radius],
              [0.085, 0.36, radius - 0.001],
              [0.104, 0.351, radius - 0.01],
              [0.112, 0.337, 0.351],
            ];
        const rows = section.map(([x, base, r]) => {
          const mid = theta + (centre ? 0.072 : 0) + (x - 0.05) * (centre ? -0.95 : 0.83);
          const l = centre ? 0.045 : 0.054;
          return [
            [-l - 0.009, base - 0.004],
            [-l, r - 0.002],
            [-l + 0.008, r],
            [l - 0.008, r],
            [l, r - 0.002],
            [l + 0.009, base - 0.004],
          ].map(([a, y]) => point(sign * x, y, mid + a));
        });
        const shape = loft(rows, sign > 0);
        b.geometry(shape, tread);
        for (const j of [0, rows.length - 1]) {
          const r = rows[j];
          for (let k = 1; k < r.length - 1; k++) {
            if ((j === 0) === sign < 0) b.tri(r[0], r[k], r[k + 1], rubber);
            else b.tri(r[0], r[k + 1], r[k], rubber);
          }
        }
      }
    }
  return b.build();
}
