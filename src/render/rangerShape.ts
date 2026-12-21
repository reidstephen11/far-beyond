import * as T from 'three';
import { type VehicleBuilder as Builder, VehicleMaterial as M, BodyZone as Z } from './vehicleGeometry';
import { bendBody } from './bendBody';
import { press } from './bodyPanels';

// The Ranger's painted lower body, measured off these photographs of the current shape:
// https://commons.wikimedia.org/wiki/File:2024_Ford_Ranger_V6_Limited_(Argentina),_side.jpg
// https://commons.wikimedia.org/wiki/File:Ford_Ranger_(T6,_P703)_Wildtrak_IMG_7320.jpg
// https://commons.wikimedia.org/wiki/File:Ford_Ranger_(T6,_P703)_Wildtrak_IMG_7323.jpg
// https://commons.wikimedia.org/wiki/File:2024_Ford_Ranger_Wildtrak_Double-Cab_3.0L_V6_Turbo_4WD.jpg
// https://commons.wikimedia.org/wiki/File:2022_Ford_Ranger_Wildtrak_Double-Cab_2.0L_Bi-Turbo_4x4.jpg

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ease = T.MathUtils.smoothstep,
  mix = T.MathUtils.lerp;
const sides = [-1, 1];

/** Shut lines: front of the front door, between the doors, and behind the rear door. */
export const DOORS = [-0.915, 0.155, 1.066];
const SILL = 0.026;

/** A smooth line through [z, value] stations. */
export function through(stations: [number, number][]) {
  const last = stations.length - 1;
  const slope = (i: number) => {
    const a = stations[Math.max(0, i - 1)],
      c = stations[Math.min(last, i + 1)];
    return (c[1] - a[1]) / (c[0] - a[0]);
  };
  return (z: number) => {
    if (z <= stations[0][0]) return stations[0][1];
    if (z >= stations[last][0]) return stations[last][1];
    const i = stations.findIndex(([at]) => at > z) - 1;
    const [z0, a] = stations[i],
      [z1, c] = stations[i + 1],
      d = z1 - z0,
      t = (z - z0) / d;
    return (
      a * (1 + 2 * t) * (1 - t) ** 2 +
      c * t * t * (3 - 2 * t) +
      d * (slope(i) * t * (1 - t) ** 2 - slope(i + 1) * t * t * (1 - t))
    );
  };
}
const plan = through([
  [-2.41, 0.9],
  [-2.38, 0.911],
  [-2.24, 0.94],
  [-2, 0.957],
  [-1.64, 0.964],
  [-1.25, 0.952],
  [-0.915, 0.937],
  [-0.4, 0.93],
  [1.12, 0.93],
]);
/** Height of the shoulder where the guard turns over into the bonnet, and of the doors' top edge. */
const shoulder = through([
  [-2.4, 0.7],
  [-2.33, 0.738],
  [-2.24, 0.756],
  [-2.07, 0.774],
  [-1.56, 0.797],
  [-1.08, 0.812],
  [-0.915, 0.814],
  [1.12, 0.814],
]);
/** The crease pressed low in the doors, climbing towards the tail. */
const crease = (z: number) => 0.315 + 0.058 * (z + 0.9);

/** Half-width of the truck's side at height y and station z: one surface from lamp to tray. */
export function sideAt(y: number, z: number): number {
  const roll = Math.max(0, 1 - (shoulder(z) - y) / 0.115),
    tuck = Math.max(0, (0.17 - y) / 0.145);
  const hollow = 0.03 * ease(z, -0.93, -0.5) * (1 - ease(z, 0.75, 1.11)),
    fold = crease(z);
  const into =
    y >= fold
      ? T.MathUtils.clamp((0.67 - y) / (0.67 - fold), 0, 1) ** 1.7
      : ease(y, 0.09, fold + 0.12) * 1.18;
  return plan(z) - 0.034 * roll ** 2 - 0.044 * tuck ** 2 - hollow * Math.min(1, into);
}
const skin = (s: number, y: number, z: number, out = 0) => v(s * (sideAt(y, z) + out), y, z);

// The wheel opening: flat-topped with full corners, measured from its centre on the sill line.
const ARCH = { z: -1.641, half: 0.522, top: 0.372, n: 2.5 };
const opening = (a: number) =>
  ((Math.abs(Math.cos(a)) / ARCH.half) ** ARCH.n + (Math.sin(a) / ARCH.top) ** ARCH.n) ** (-1 / ARCH.n);
/** Angle 0 points forward along the sill, a half turn points back. */
const archPoint = (a: number, grow: number) => ({
  z: ARCH.z - Math.cos(a) * (opening(a) + grow),
  y: SILL + Math.sin(a) * (opening(a) + grow),
});
const FLARE = 0.074;

/** Shoulder and bonnet sections; `z` is the section's place on the centreline. */
const STATIONS: [z: number, height: number, crease: number][] = [
  [-2.482, 0.716, 0],
  [-2.474, 0.737, 0.1],
  [-2.452, 0.76, 0.3],
  [-2.412, 0.781, 0.6],
  [-2.324, 0.8, 0.95],
  [-2.16, 0.815, 1],
  [-1.925, 0.829, 1],
  [-1.647, 0.84, 1],
  [-1.371, 0.846, 0.95],
  [-1.166, 0.848, 0.85],
];
const heightAt = through(STATIONS.map(([z, h]) => [z, h])),
  raiseAt = through(STATIONS.map(([z, , c]) => [z, c]));
const SECTIONS = STATIONS.flatMap(([z], i) => {
  if (!i) return [z];
  const before = STATIONS[i - 1][0],
    n = Math.max(1, Math.round((z - before) / 0.07));
  return Array.from({ length: n }, (_, k) => mix(before, z, (k + 1) / n));
}).map((z): (typeof STATIONS)[number] => [z, heightAt(z), raiseAt(z)]);
const CREASE = 0.03;
/** A point on the bonnet: `u` is 0 on the centreline and 1 (or -1) on the shoulder. */
function bonnet([z, height, raise]: (typeof SECTIONS)[number], u: number): T.Vector3 {
  const edgeZ = z + 0.087,
    edgeY = shoulder(edgeZ),
    w = sideAt(edgeY, edgeZ),
    au = Math.abs(u),
    fold = foldAt(z),
    peak = height + CREASE * raise;
  const y =
    au < fold
      ? height + CREASE * raise * (au / fold) ** 5
      : peak - (peak - edgeY) * ((au - fold) / (1 - fold)) ** 2.3;
  return v(u * w, y, z + 0.087 * au ** 1.8);
}
/** The two bonnet creases spread from the grille's corners towards the windscreen pillars. */
const foldAt = (z: number) => mix(0.47, 0.67, ease(z, -2.9, -0.8));

export interface RangerNose {
  /** Front edge of the bonnet at a share of its half-width, signed. */
  lip(u: number): T.Vector3;
  /** Side edges of the bonnet ahead of the guard, over the lamp. */
  brow(s: number): T.Vector3[];
  /** Front corner of each side, from the sill to the shoulder. */
  corner(s: number): T.Vector3[];
}
const CORNER_Z = -2.38;
const CORNER = [0.042, 0.17, 0.391, 0.559, 0.688];
export const rangerNose: RangerNose = {
  lip: (u) => bonnet(SECTIONS[0], u),
  brow: (s) => SECTIONS.filter(([z]) => z + 0.087 <= CORNER_Z + 0.004).map((row) => bonnet(row, s)),
  corner: (s) => CORNER.map((y) => skin(s, y, CORNER_Z)),
};

export function rangerBonnet(b: Builder, paint: T.Color, gap: T.Color) {
  b.tag = Z.Front;
  const span = (z: number, from: number, to: number, n: number) => {
    const f = foldAt(z),
      place = (k: number) => (Math.abs(k) === 2 ? Math.sign(k) * f : k);
    return Array.from({ length: n + 1 }, (_, i) => mix(place(from), place(to), i / n));
  };
  // Three pressings meeting at the creases, so each crease stays crisp.
  for (const [from, to, n] of [
    [-1, -2, 12],
    [-2, 2, 20],
    [2, 1, 12],
  ])
    press(
      b,
      SECTIONS.map((s) => span(s[0], from, to, n).map((u) => bonnet(s, u))),
      v(0, 1, -0.4),
      paint,
    );
  // Black cowl from the bonnet's back edge down under the windscreen.
  const last = SECTIONS[SECTIONS.length - 1],
    back = Array.from({ length: 41 }, (_, i) => bonnet(last, -1 + i / 20).add(v(0, -0.002, -0.004)));
  press(
    b,
    [back, back.map((p) => v(p.x * 0.985, Math.min(p.y - 0.012, 0.806), -1.02))],
    v(0, 1, 0),
    gap,
    M.Rubber,
  );
  b.chain(
    Array.from({ length: 41 }, (_, i) => bonnet(SECTIONS[0], -1 + i / 20)),
    0.005,
    gap,
    M.Rubber,
    Z.Front,
  );
  for (const s of sides)
    b.chain(
      SECTIONS.map((row) => bonnet(row, s * 0.945).add(v(0, 0.0005, 0))),
      0.003,
      gap,
      M.Rubber,
      Z.Front,
    );
}

/** One curved guard from the lamp to the front door, with the black flare standing out of it. */
export function rangerGuard(b: Builder, s: number, paint: T.Color, plastic: T.Color, dark: T.Color) {
  const out = v(s, 0, 0);
  // The guard's outline as [z, y], front foot to rear foot.
  const outline: [number, number][] = [
    [CORNER_Z, SILL],
    ...CORNER.map((y): [number, number] => [CORNER_Z, y]),
    [CORNER_Z, shoulder(CORNER_Z)],
    ...SECTIONS.filter(([z]) => z + 0.087 > CORNER_Z + 0.004).map(([z]): [number, number] => [
      z + 0.087,
      shoulder(z + 0.087),
    ]),
    [-0.99, shoulder(-0.99)],
    [DOORS[0], shoulder(DOORS[0])],
    [DOORS[0], SILL],
  ];
  const angle = ([z, y]: [number, number]) => Math.atan2(y - SILL, ARCH.z - z);
  const angles = [
    ...new Set([
      ...Array.from({ length: 37 }, (_, i) => (i / 36) * Math.PI),
      ...outline.map((p) => T.MathUtils.clamp(angle(p), 0, Math.PI)),
    ]),
  ]
    .sort((p, q) => p - q)
    .filter((a, i, all) => !i || a - all[i - 1] > 1e-6);
  /** Where a ray from the wheel's centre leaves the guard. */
  const edge = (a: number) => {
    const i = Math.min(
      outline.length - 1,
      Math.max(
        1,
        outline.findIndex((p) => angle(p) >= a - 1e-9),
      ),
    );
    const [z0, y0] = outline[i - 1],
      [z1, y1] = outline[i];
    const dz = -Math.cos(a),
      dy = Math.sin(a);
    const cross = dz * (y1 - y0) - dy * (z1 - z0);
    if (Math.abs(cross) < 1e-9) return { z: z1, y: y1 };
    const t = ((z0 - ARCH.z) * (y1 - y0) - (y0 - SILL) * (z1 - z0)) / cross;
    return { z: ARCH.z + dz * t, y: SILL + dy * t };
  };
  b.tag = Z.Sides;
  const steps = 9;
  const rows = Array.from({ length: steps + 1 }, (_, k) =>
    angles.map((a) => {
      const inner = archPoint(a, FLARE - 0.012),
        outer = edge(a);
      return skin(s, mix(inner.y, outer.y, k / steps), mix(inner.z, outer.z, k / steps));
    }),
  );
  // A narrow return tucked behind the bonnet, lamp and door edges, so no gap shows between them.
  rows.push(rows[steps].map((p) => v(p.x - 0.014 * s, p.y - 0.003, p.z)));
  const g = new T.BufferGeometry().setFromPoints(rows.flat());
  const index: number[] = [],
    w = angles.length;
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < w; i++) {
      const k = j * w + i,
        h = k - w - 1;
      if (s < 0) index.push(h, h + 1, k, h, k, k - 1);
      else index.push(h, k, h + 1, h, k - 1, k);
    }
  g.setIndex(index);
  // Normals from the surface itself: averaged off these fanned strips they show as rays.
  const step = 0.004;
  const normals = rows.flat().flatMap((p) => {
    const dy = (sideAt(p.y + step, p.z) - sideAt(p.y - step, p.z)) / (2 * step),
      dz = (sideAt(p.y, p.z + step) - sideAt(p.y, p.z - step)) / (2 * step);
    return v(s, -dy, -dz).normalize().toArray();
  });
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  b.slot = M.Paint;
  b.geometry(g, paint);

  // The flare: a rolled lip round the opening, a broad face, and an edge down to the paint.
  const swept = Array.from({ length: 41 }, (_, i) => (i / 40) * Math.PI);
  const line = (grow: number, stand: number) =>
    swept.map((a) => {
      const { y, z } = archPoint(a, grow);
      return skin(s, y, z, stand);
    });
  const lip = line(0, 0.012);
  press(
    b,
    [lip, line(0.004, 0.024), line(0.015, 0.029), line(0.04, 0.026), line(0.064, 0.018)],
    out,
    plastic,
    M.Rubber,
  );
  press(b, [line(0.064, 0.018), line(FLARE, -0.004)], out, plastic, M.Rubber);
  press(b, [lip, lip.map((p) => v(0.578 * s, p.y, p.z))], v(0, -1, 0), dark, M.Rubber);
  // The front bumper meets the guard along a line from the lamp back to the flare.
  const seam = through([
    [CORNER_Z, 0.478],
    [-2.21, 0.437],
    [-2.05, 0.392],
  ]);
  b.chain(
    Array.from({ length: 9 }, (_, i) => mix(CORNER_Z + 0.004, -2.055, i / 8)).map((z) =>
      skin(s, seam(z), z, 0.0004),
    ),
    0.0024,
    dark,
    M.Rubber,
    Z.Sides,
  );
}

/** Both doors as one stamping, creased low down, with the three shut lines drawn over it. */
export function rangerDoors(b: Builder, s: number, paint: T.Color, gap: T.Color) {
  const out = v(s, 0, 0);
  const lower = (z: number) =>
    [0.026, 0.05, 0.085, 0.125, 0.17, 0.215, 0.26, 1].map((y) =>
      y === 1 ? crease(z) : Math.min(y, crease(z) - 0.004),
    );
  const upper = (z: number) => [
    ...[0, 0.16, 0.33, 0.5, 0.67, 0.84].map((t) => mix(crease(z), 0.67, t)),
    0.67,
    0.71,
    0.74,
    0.765,
    0.785,
    0.802,
    0.814,
  ];
  const stations = [
    DOORS[0],
    -0.86,
    -0.79,
    -0.71,
    -0.62,
    -0.5,
    -0.2,
    0.155,
    0.5,
    0.75,
    0.84,
    0.92,
    1,
    1.066,
    1.105,
  ];
  b.tag = Z.Sides;
  for (const part of [lower, upper])
    press(
      b,
      stations.map((z) => part(z).map((y) => skin(s, y, z))),
      out,
      paint,
    );
  for (const z of DOORS) {
    const seam = [...lower(z), ...upper(z).slice(1)];
    press(
      b,
      [z - 0.0035, z + 0.0035].map((at) => seam.map((y) => skin(s, y, at, 0.0015))),
      out,
      gap,
      M.Rubber,
    );
  }
}

/**
 * How far the front of the truck is swept back at a point. Seen from above, the real nose is an
 * arc: the lamps wrap round it and end about 35 cm behind the badge. The body is drawn with a
 * squarer front and bent here, so lamps, bumper, bonnet and guards all follow the same arc.
 */
export function rangerSweep(p: T.Vector3): T.Vector3 {
  const out = Math.min(1.05, Math.abs(p.x) / 0.92),
    high = ease(p.y, 0.04, 0.48),
    near = 1 - ease(p.z, -2.4, mix(-2.16, -1.93, high)),
    along = 1 - ease(p.z, -2.6, -1.5);
  p.z += mix(0.13, 0.235, high) * out ** 3.1 * near;
  p.x *= 1 - 0.045 * out ** 2 * along;
  return p;
}
/** Where the guard ends beside the front bumper, as finally shaped. */
export const rangerCorner = (s: number, y: number) => rangerSweep(skin(s, y, CORNER_Z));
/** Lower edge of the lamp's housing from the grille to the guard, before and after the sweep. */
export const lampFoot = (s: number) => [
  ...[
    [0.48, 0.391, -2.475],
    [0.69, 0.391, -2.442],
    [0.835, 0.391, -2.406],
    [0.89, 0.386, -2.388],
  ].map(([x, y, z]) => v(s * x, y, z)),
  skin(s, 0.391, CORNER_Z),
];
export const rangerLampFoot = (s: number) => lampFoot(s).map(rangerSweep);
export function sweepNose(source: T.BufferGeometry): T.BufferGeometry {
  return bendBody(source, (_zone, _y, z) => (z < -1.6 ? 0.13 : Infinity), rangerSweep);
}
