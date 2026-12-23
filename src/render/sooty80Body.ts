import * as THREE from 'three';
import { movingWipers } from './wipers';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { VehicleTuning } from '../data/vehicle';
import { sooty80Cabin } from '../data/sooty80';
import {
  VehicleBuilder,
  BodyZone as Z,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { Stow, StowMarks } from './stowedBoards';
import { extrudeX, extrudeZ, sideShape, rounded, inset, cornerWrap, type Vtx } from './bodyShapes';
import { cleanGeometry, continuousTube, ROUND_BEND } from './bodyRefinement';
import { reviewRanges, markPart, attachParts } from './sooty80Parts';
import { addDialFaces, addSteeringColumn } from './vehicleInstruments';
import { mirrorHead } from './mirrors';
import { mountSpare } from './spares';
import { BADGE_GLYPHS, strokeText } from './bodyKit';
export { buildVehicleWheel } from './sooty80Wheel';
/**
 * The 80 Series shell uses the dimensions measured for Over the Cape. The
 * MkII build photos and mechanical references are linked in README.md.
 */
const F = -2.06,
  TAIL = 2.3,
  WB = 1.425,
  HW = 0.925,
  WAIST = 0.755,
  SILL = 0.035,
  ARCH = 0.56,
  ACY = -0.15,
  AFOOT = -0.615,
  ATOP = -0.205,
  HOOD = -0.8,
  RAKE = 0.62,
  LEAN = 0.53,
  ROOF = 1.275,
  CROWN = 0.045,
  CAB = 0.15;
const paint = new THREE.Color('#98A0B1');
export { paint as sooty80Paint };
const ink = new THREE.Color('#101113'),
  trim = new THREE.Color('#373942'),
  dark = new THREE.Color('#252B2D'),
  black = new THREE.Color('#1D2426'),
  steel = new THREE.Color('#A5ADAE'),
  chrome = new THREE.Color('#C1C9CB');
const glass = new THREE.Color('#6F8990'),
  red = new THREE.Color('#AE2924'),
  amber = new THREE.Color('#DB8F2E'),
  lens = new THREE.Color('#E2E3D7'),
  orange = new THREE.Color('#DE722B');
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const clamp01 = (t: number) => THREE.MathUtils.clamp(t, 0, 1);
const smooth = (t: number) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};
const tube = (
  b: VehicleBuilder,
  p: number[][],
  r: number,
  c = black,
  zone: number = Z.Trim,
  slot: VehicleMaterialId = M.Metal,
) =>
  continuousTube(
    b,
    p.map((a) => v(a[0], a[1], a[2])),
    r,
    c,
    zone,
    slot,
  );
/** A light tube for shut lines, mouldings and rubber edges: a few sides, segments by point count. */
const line = (
  b: VehicleBuilder,
  p: number[][],
  r: number,
  c: THREE.Color,
  zone: number,
  slot: VehicleMaterialId = M.Rubber,
  sides = 5,
) => {
  const curve = new THREE.CatmullRomCurve3(
    p.map((a) => v(a[0], a[1], a[2])),
    false,
    'centripetal',
  );
  b.slot = slot;
  b.tag = zone;
  b.geometry(new THREE.TubeGeometry(curve, Math.max(4, (p.length - 1) * 3), r, sides, false), c);
};
const rectangle = (x0: number, y0: number, x1: number, y1: number, r = 0.01, seg = 6) =>
  new THREE.Shape(
    rounded(
      [
        [x0, y0, r],
        [x1, y0, r],
        [x1, y1, r],
        [x0, y1, r],
      ],
      seg,
    ),
  );
/** Wing tops and bonnet edges, rising from the lamps to the windscreen pillar's foot. */
const edgeAt = (z: number) => 0.62 + 0.13 * clamp01((z - F) / (AFOOT - F));
/** The tail: upright to RAKE, then leaning forward up the liftgate to the roof. */
const zRear = (y: number) => (y <= RAKE ? TAIL : TAIL - (y - RAKE) * LEAN);
/** Glasshouse tumblehome: the side frame leans in above the window line. */
const xAt = (y: number) => HW - 0.135 * clamp01((y - WAIST) / 0.535);
/** Roof edge: it dips at the front to meet the windscreen's top. */
const roofEdge = (z: number) => ROOF - 0.06 * (1 - smooth((z - ATOP) / 0.7));
/** Windscreen base: curved in plan, further forward and higher at the middle. */
const screenZ = (x: number) => -0.7 + 0.085 * Math.min(1, (x / 0.84) ** 2);
const screenY = (x: number) => 0.745 + 0.03 * (1 - Math.min(1, (x / 0.84) ** 2));
/** Top of the lower skin: wing shoulder, window line, then down the leaning tail. */
function topAt(z: number) {
  if (z > zRear(WAIST)) return RAKE + (TAIL - z) / LEAN;
  const wing = edgeAt(z) - 0.03;
  return wing + (WAIST - wing) * smooth((z - AFOOT + 0.3) / 0.3);
}
/** Plan-view rounding of the four corners: 0.07 m in at the faces, gone 0.12 m along the sides. */
function cornerIn(y: number, z: number) {
  const round = (t: number) => 0.07 * (1 - Math.sqrt(Math.max(0, 1 - clamp01(t) ** 2)));
  const front = round(1 - (z - F) / 0.12);
  const back = round(1 - (zRear(y) - z) / 0.12) * (1 - smooth((y - RAKE) / (WAIST - RAKE)));
  return Math.max(front, back);
}
function widthAt(y: number, z: number) {
  const blend = clamp01((y - SILL) / (topAt(z) - SILL));
  return 0.905 + 0.02 * blend + 0.02 * Math.sin(Math.PI * blend) - cornerIn(y, z);
}
/** Half-width of the tail face's edge at height y, where the side skins and frames end. */
const tailX = (y: number) => (y <= WAIST ? widthAt(y, zRear(y)) : xAt(y));
function archLow(z: number) {
  // Cut away the original front and rear valances behind the high-clearance bars.
  let y = z < -1.875 ? 0.26 : z > 1.9 ? 0.168 : SILL;
  for (const axle of [-WB, WB])
    if (Math.abs(z - axle) < ARCH)
      y = Math.max(y, ACY + Math.sqrt(Math.max(0, ARCH * ARCH - (z - axle) ** 2)));
  return y;
}
function reverse(g: THREE.BufferGeometry) {
  const raw = g.index ? g.toNonIndexed() : g;
  for (const a of Object.values(raw.attributes))
    for (let i = 0; i < a.count; i += 3)
      for (let k = 0; k < a.itemSize; k++) {
        const t = a.getComponent(i + 1, k);
        a.setComponent(i + 1, k, a.getComponent(i + 2, k));
        a.setComponent(i + 2, k, t);
      }
  const n = raw.getAttribute('normal');
  if (n) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return raw;
}
/** Indexed smooth patch: longitudinal rows, cross-section columns. */
function patch(
  b: VehicleBuilder,
  rows: THREE.Vector3[][],
  color: THREE.Color,
  slot: VehicleMaterialId,
  zone: number,
  flip = false,
) {
  const cols = rows[0].length,
    positions = rows.flat().flatMap((p) => p.toArray()),
    ids: number[] = [];
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < cols - 1; j++) {
      const a = i * cols + j,
        c = a + cols + 1,
        bb = a + cols,
        d = a + 1;
      if (flip) ids.push(a, d, c, a, c, bb);
      else ids.push(a, bb, c, a, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(ids);
  g.computeVertexNormals();
  b.slot = slot;
  b.tag = zone;
  b.geometry(g, color);
}
/** A patch and its inside face, `depth` behind it along `inward`, so the panel shows from both sides. */
function shell(
  b: VehicleBuilder,
  rows: THREE.Vector3[][],
  inward: THREE.Vector3,
  depth: number,
  color: THREE.Color,
  zone: number,
  flip = false,
) {
  patch(b, rows, color, M.Paint, zone, flip);
  const off = inward.clone().multiplyScalar(depth);
  patch(
    b,
    rows.map((r) => r.map((p) => p.clone().add(off))),
    color,
    M.Paint,
    zone,
    !flip,
  );
}
/** Row positions along the car shared by the lower skins and the wing tops, so their edges meet. */
function skinRows() {
  const tail = zRear(WAIST);
  const zs = Array.from({ length: 46 }, (_, i) => F + ((TAIL - F) * i) / 45).filter((z) => z <= tail);
  for (const a of [-WB, WB])
    for (const d of [-1, 1]) zs.push(a + d * Math.sqrt(ARCH * ARCH - (SILL - ACY) ** 2));
  zs.push(AFOOT, -1.875, -1.874, 1.9, 1.901);
  for (const d of [0.004, 0.014, 0.032, 0.056, 0.086, 0.12]) zs.push(F + d, TAIL - d);
  for (let k = 0; k <= 6; k++) zs.push(zRear(RAKE + ((WAIST - RAKE) * k) / 6));
  return [...new Set(zs.map((z) => Math.round(z * 1e5) / 1e5))].sort((a, b) => a - b);
}
const rakeHeights = Array.from({ length: 7 }, (_, k) => RAKE + ((WAIST - RAKE) * k) / 6);
const frameHeights = Array.from({ length: 8 }, (_, k) => WAIST + ((ROOF - WAIST) * k) / 7);
/** Roof rows: from the windscreen top (s = 0) to the liftgate (s = 1). */
const roofRows = Array.from({ length: 41 }, (_, i) => i / 40);
const roofColumns = Array.from({ length: 25 }, (_, j) => -1 + j / 12);
const roofBackZ = (u: number) => zRear(ROOF + CROWN * (1 - u * u));
const roofZ = (u: number, s: number) => ATOP + (roofBackZ(u) - ATOP) * s;
function roofPoint(u: number, s: number) {
  const z = roofZ(u, s),
    y = roofEdge(z);
  return v(u * xAt(y), y + CROWN * (1 - u * u) * smooth((z - ATOP) / 0.45), z);
}
/** Wing-top cross-section at z: from under the bonnet edge out to the side skin's top. */
function wingPoint(side: number, z: number, t: number) {
  const top = topAt(z),
    out = widthAt(top, z);
  const roll = (Math.PI * t) / 2;
  return v(side * (0.64 + (out - 0.64) * Math.sin(roll)), top + (edgeAt(z) - top) * Math.cos(roll), z);
}
function lowerBody(b: VehicleBuilder) {
  const zs = skinRows();
  for (const side of [-1, 1]) {
    const outer = zs.map((z) =>
      Array.from({ length: 11 }, (_, j) => {
        const y = archLow(z) + ((topAt(z) - archLow(z)) * j) / 10;
        return v(side * widthAt(y, z), y, z);
      }),
    );
    const inner = outer.map((row) => row.map((p) => v(p.x - side * 0.028, p.y, p.z)));
    patch(b, outer, paint, M.Paint, Z.Sides, side > 0);
    patch(b, inner, paint, M.Paint, Z.Sides, side < 0);
    patch(
      b,
      outer.map((r, i) => [inner[i][0], r[0]]),
      dark,
      M.Rubber,
      Z.Trim,
      side < 0,
    );
    patch(
      b,
      outer.map((r, i) => [r[r.length - 1], inner[i][r.length - 1]]),
      paint,
      M.Paint,
      Z.Sides,
      side < 0,
    );
    // Rounded wing tops roll down to the side skins, on the same rows so the edges meet.
    const rows = zs
      .filter((z) => z <= AFOOT)
      .map((z) => Array.from({ length: 13 }, (_, j) => wingPoint(side, z, j / 12)));
    patch(b, rows, paint, M.Paint, Z.Front, side < 0);
  }
}
/** The flare rolls out from a seam on the guard and turns under a lip.
 * Use the same opening as the steel panel and trim the ends into the bars. */
function flares(b: VehicleBuilder) {
  for (const side of [-1, 1])
    for (const axle of [-WB, WB]) {
      const front = axle < 0;
      const lowFront = front ? 0.262 : 0.018,
        lowRear = front ? 0.018 : 0.173;
      const arch = (t: number, outer: boolean) => {
        const height = outer ? 0.677 : ARCH - 0.006;
        const n = outer ? 2.58 : 2;
        const end = (y: number) => Math.asin(((y - ACY) / height) ** (n / 2));
        const a = THREE.MathUtils.lerp(end(lowRear), Math.PI - end(lowFront), t);
        const c = Math.cos(a),
          reach = outer ? (c > 0 ? (front ? 0.643 : 0.592) : front ? 0.635 : 0.652) : height;
        return [ACY + height * Math.sin(a) ** (2 / n), axle + reach * Math.sign(c) * Math.abs(c) ** (2 / n)];
      };
      const sections = Array.from({ length: 45 }, (_, i) => {
        const p = arch(i / 44, true),
          q = arch(i / 44, false);
        const at = (x: number, f: number) =>
          v(side * x, THREE.MathUtils.lerp(p[0], q[0], f), THREE.MathUtils.lerp(p[1], q[1], f));
        const skin = widthAt(p[0], p[1]);
        return [
          at(skin - 0.012, 0),
          at(skin + 0.008, 0),
          at(0.965, 0.073),
          at(0.99, 0.269),
          at(1.006, 0.556),
          at(1.012, 0.922),
          at(1.007, 1),
          at(0.895, 1),
        ];
      });
      patch(b, sections, trim, M.Paint, front ? Z.Front : Z.Rear, side > 0);
      for (const i of [0, 44]) {
        const p = sections[i];
        for (let k = 1; k < p.length - 1; k++) {
          if ((i === 0) === side < 0) b.tri(p[0], p[k + 1], p[k], trim);
          else b.tri(p[0], p[k], p[k + 1], trim);
        }
      }
      const innerX = front ? 0.315 : 0.57;
      b.block(side * innerX, 0.32, axle, 0.025, 0.52, 1.12, dark, M.Rubber, Z.Trim);
      // Dark curved liners close the arch above a wheel at full droop.
      patch(
        b,
        sections.map((row) => [row[7], v(side * innerX, row[7].y + 0.022, row[7].z)]),
        black,
        M.Rubber,
        Z.Trim,
        side > 0,
      );
    }
}
/** Shut lines, handles, the lower moulding, fillers and lamps on the sides. */
function sideDetails(b: VehicleBuilder) {
  const onSkin = (side: number, p: number[][], r = 0.0038) =>
    line(
      b,
      p
        .flatMap(([y, z], i) => {
          if (!i) return [[y, z]];
          const [y0, z0] = p[i - 1];
          const n = Math.max(1, Math.ceil((y - y0) / 0.09));
          return Array.from({ length: n }, (_, j) => [
            y0 + ((y - y0) * (j + 1)) / n,
            z0 + ((z - z0) * (j + 1)) / n,
          ]);
        })
        .map(([y, z]) => [side * (widthAt(y, z) + 0.003), y, z]),
      r,
      dark,
      Z.Sides,
    );
  const flareTop = (z: number, axle: number, reach: number) =>
    ACY + 0.66 * Math.max(0, 1 - Math.abs((z - axle) / reach) ** 2.6) ** (1 / 2.6);
  for (const side of [-1, 1]) {
    // Front door: its leading edge rises upright, then leans back to the pillar's foot.
    onSkin(side, [
      [SILL + 0.008, -0.71],
      [0.4, -0.71],
      [0.6, -0.695],
      [0.7, -0.655],
      [WAIST - 0.004, AFOOT + 0.006],
    ]);
    onSkin(side, [
      [SILL + 0.008, 0.355],
      [WAIST - 0.004, 0.355],
    ]);
    // The rear door's back edge stops on the rear flare.
    onSkin(side, [
      [flareTop(1.2, WB, 0.64) + 0.02, 1.2],
      [WAIST - 0.004, 1.2],
    ]);
    for (const z of [0.165, 1.07]) {
      const x = side * (widthAt(0.575, z) + 0.006);
      b.block(x, 0.575, z, 0.024, 0.06, 0.135, steel, M.Metal, Z.Sides, 0.009);
      b.block(x + side * 0.013, 0.573, z - 0.006, 0.009, 0.035, 0.104, black, M.Rubber, Z.Sides, 0.003);
      b.block(x + side * 0.018, 0.583, z - 0.006, 0.015, 0.016, 0.094, chrome, M.Metal, Z.Sides);
    }
    // H-section side trim with a brushed insert, cut at each door shut.
    for (const [z0, z1] of [
      [-0.82, -0.716],
      [-0.705, 0.348],
      [0.363, 0.81],
      [1.99, 2.17],
    ]) {
      const z = (z0 + z1) * 0.5,
        x = widthAt(0.307, z);
      b.block(side * (x + 0.004), 0.307, z, 0.02, 0.087, z1 - z0, black, M.Rubber, Z.Sides, 0.006);
      b.block(
        side * (x + 0.016),
        0.308,
        z,
        0.006,
        0.051,
        z1 - z0 - 0.006,
        new THREE.Color('#BFBBA9'),
        M.Paint,
        Z.Sides,
      );
      b.block(side * (x + 0.02), 0.289, z, 0.002, 0.006, z1 - z0 - 0.008, steel, M.Metal, Z.Sides);
    }
    b.push()
      .translate(side * (widthAt(0.307, -0.41) + 0.022), 0.311, -0.41)
      .rotate(0, (side * Math.PI) / 2, 0);
    strokeText(b, 'FOUR WHEEL DRIVE', {
      x: -0.202,
      y: -0.012,
      z: 0,
      dir: 1,
      w: 0.016,
      h: 0.023,
      pitch: 0.026,
      radius: 0.0023,
      colour: ink,
      slot: M.Rubber,
      zone: Z.Sides,
      glyphs: {
        ...BADGE_GLYPHS,
        W: [
          [0, 1, 0.22, 0],
          [0.22, 0, 0.5, 0.62],
          [0.5, 0.62, 0.78, 0],
          [0.78, 0, 1, 1],
        ],
      },
    });
    b.pop();
    const x = widthAt(0.555, 1.83);
    b.block(side * (x + 0.001), 0.561, 1.83, 0.008, 0.114, 0.165, dark, M.Rubber, Z.Sides);
    b.block(side * (x + 0.004), 0.561, 1.83, 0.006, 0.104, 0.154, paint, M.Paint, Z.Sides);
    b.block(side * 0.933, 0.567, -0.893, 0.014, 0.033, 0.062, steel, M.Metal, Z.Sides);
    b.block(side * 0.942, 0.567, -0.893, 0.008, 0.024, 0.051, lens, M.Lamp, Z.Sides);
  }
}
function bonnet(b: VehicleBuilder) {
  // A low raised panel runs down the middle of the bonnet, as on the 80.
  const lift = (x: number, z: number) =>
    0.035 * (1 - (x / 0.66) ** 2) + 0.012 * smooth((0.42 - Math.abs(x)) / 0.08) * smooth((z - F) / 0.25);
  const rows = Array.from({ length: 28 }, (_, i) => {
    const z = F - 0.004 + ((HOOD - F + 0.004) * i) / 27;
    return Array.from({ length: 27 }, (_, j) => {
      const x = -0.655 + (1.31 * j) / 26;
      return v(x, edgeAt(z) + lift(x, z), z);
    });
  });
  patch(b, rows, paint, M.Paint, Z.Front);
  patch(
    b,
    rows.map((r) => r.map((p) => v(p.x, p.y - 0.035, p.z))),
    paint,
    M.Paint,
    Z.Front,
    true,
  );
  for (const j of [0, 26])
    patch(
      b,
      rows.map((r) => [v(r[j].x, r[j].y - 0.035, r[j].z), r[j]]),
      paint,
      M.Paint,
      Z.Front,
      j === 0,
    );
  for (const row of [rows[0], rows[rows.length - 1]])
    patch(b, [row.map((p) => v(p.x, p.y - 0.035, p.z)), row], paint, M.Paint, Z.Front, row !== rows[0]);
  for (const x of [-0.65, 0.65])
    line(
      b,
      [
        [x, 0.623, F],
        [x, 0.684, -1.38],
        [x, 0.735, HOOD],
      ],
      0.004,
      black,
      Z.Front,
    );
  // Scuttle panel from the bonnet's back edge to the windscreen, with its vent slots.
  const back = rows[rows.length - 1];
  const scuttle = back.map((p) =>
    Array.from({ length: 5 }, (_, k) => {
      const t = k / 4;
      return v(
        p.x,
        p.y - 0.012 + (screenY(p.x) - 0.004 - p.y + 0.012) * t,
        p.z + (screenZ(p.x) + 0.004 - p.z) * t,
      );
    }),
  );
  patch(b, scuttle, dark, M.Rubber, Z.Front, true);
  b.block(0, 0.38, -1.45, 0.58, 0.44, 1.05, black, M.Rubber, Z.Trim, 0.025);
}
/** Real openings in a tumblehome side frame, with smoothed bevels and preserved normals. */
function sidePanel(
  b: VehicleBuilder,
  side: number,
  verts: Vtx[],
  holes: Vtx[][],
  c: THREE.Color,
  slot: VehicleMaterialId,
  zone: number,
  offset = 0,
) {
  const raw = new THREE.ExtrudeGeometry(sideShape(verts, holes), {
    depth: 0.026,
    bevelEnabled: false,
    curveSegments: 16,
  });
  const g = toCreasedNormals(raw, Math.PI / 4);
  g.rotateY(Math.PI / 2);
  g.translate(side > 0 ? HW - 0.026 : -HW, 0, 0);
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, p.getX(i) + side * (xAt(y) - HW + offset));
    const nn = v(n.getX(i), n.getY(i) + ((side * 0.135) / 0.535) * n.getX(i), n.getZ(i)).normalize();
    n.setXYZ(i, nn.x, nn.y, nn.z);
  }
  b.slot = slot;
  b.tag = zone;
  b.geometry(g, c);
}
function sideGlass(b: VehicleBuilder, side: number, pts: Vtx[]) {
  let g = new THREE.ShapeGeometry(sideShape(pts), 20);
  g.rotateY(Math.PI / 2);
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    p.setX(i, side * (xAt(y) - 0.01));
    n.setXYZ(i, 1, (side * 0.135) / 0.535, 0);
  }
  if (side < 0) g = reverse(g) as THREE.ShapeGeometry;
  b.slot = M.Glass;
  b.tag = Z.Glass;
  b.geometry(g, pts[0][0] > 1 ? new THREE.Color('#1B2029') : new THREE.Color('#334050'));
}
/** Where the windscreen pillar's outer edge is at height y (straight from its foot to the roof). */
const pillarZ = (y: number) => AFOOT + ((ATOP - AFOOT) * (y - WAIST)) / (roofEdge(ATOP) - WAIST);
function glasshouse(b: VehicleBuilder) {
  // Frame outline: window line, down the leaning tail, along the roof edge, down the pillar.
  const outline: Vtx[] = [
    [AFOOT, WAIST],
    ...frameHeights.map((y): Vtx => [zRear(y), y]),
    ...roofRows
      .slice(0, -1)
      .reverse()
      .map((s): Vtx => {
        const z = roofZ(1, s);
        return [z, roofEdge(z)];
      }),
  ];
  const pillarIn = (y: number) => pillarZ(y) + 0.072;
  const windows: Vtx[][] = [
    [
      [-0.46, 0.785, 0.01],
      [-0.46, 0.84],
      [pillarIn(1.17), 1.17, 0.025],
      [0.305, 1.17, 0.02],
      [0.305, 0.785, 0.015],
    ],
    [
      [0.4, 0.785, 0.015],
      [0.4, 1.17, 0.02],
      [1.125, 1.17, 0.02],
      [1.125, 0.785, 0.015],
    ],
    [
      [1.2, 0.8, 0.015],
      [1.2, 1.17, 0.02],
      [zRear(1.17) - 0.115, 1.17, 0.09],
      [zRear(0.8) - 0.12, 0.8, 0.035],
    ],
  ];
  for (const side of [-1, 1]) {
    sidePanel(b, side, outline, windows, paint, M.Paint, Z.Sides);
    for (const outer of windows) {
      const inner = inset(outer, 0.014);
      sidePanel(b, side, outer, [inner], black, M.Rubber, Z.Sides, 0.006);
      sideGlass(b, side, inset(inner, 0.002));
    }
    // Blacked-out door pillars and the mirror sail, as on the factory body.
    for (const strip of [
      [
        [0.305, 0.77],
        [0.305, 1.185],
        [0.4, 1.185],
        [0.4, 0.77],
      ],
      [
        [1.125, 0.77],
        [1.125, 1.185],
        [1.2, 1.185],
        [1.2, 0.77],
      ],
      [
        [pillarIn(0.775) - 0.01, 0.775],
        [pillarIn(0.86), 0.86],
        [-0.46, 0.86],
        [-0.46, 0.775],
      ],
    ] as Vtx[][])
      sidePanel(b, side, strip, [], black, M.Rubber, Z.Sides, 0.004);
    // Louvred vent behind the rear quarter glass.
    for (let i = 0; i < 6; i++) {
      const y = 0.86 + i * 0.035,
        z = zRear(y) - 0.06;
      b.block(side * (xAt(y) + 0.004), y, z, 0.008, 0.012, 0.035, black, M.Rubber, Z.Sides, 0.003);
    }
    // Two arms and a separate lower blind spot mirror.
    b.block(side * 0.918, 0.825, -0.437, 0.047, 0.124, 0.142, black, M.Rubber, Z.Trim, 0.018);
    for (const y of [0.794, 0.884])
      b.rod(v(side * 0.917, y, -0.434), v(side * 1.086, y, -0.419), 0.023, dark, M.Paint, Z.Trim);
    mirrorHead(b, side, v(side * 1.117, 0.895, -0.415), 0.18, 0.17, 0.114, trim, 0.14);
    mirrorHead(b, side, v(side * 1.117, 0.78, -0.415), 0.18, 0.064, 0.114, black, 0.14);
    // Lift-up rear quarter hatch, two hinges above two recessed catches.
    for (const z of [1.32, 1.826]) {
      b.block(side * (xAt(1.167) + 0.011), 1.167, z, 0.028, 0.022, 0.108, trim, M.Paint, Z.Sides, 0.005);
      b.rod(
        v(side * (xAt(0.854) - 0.014), 0.854, z),
        v(side * (xAt(0.854) + 0.017), 0.854, z),
        0.026,
        black,
        M.Paint,
        Z.Sides,
      );
      b.block(side * (xAt(0.854) + 0.018), 0.854, z, 0.006, 0.009, 0.028, steel, M.Metal, Z.Sides);
    }
    for (const z of [0.934, 1.214])
      b.rod(
        v(side * (xAt(0.785) + 0.002), 0.785, z),
        v(side * (xAt(1.17) + 0.003), 1.17, z),
        0.012,
        black,
        M.Rubber,
        Z.Sides,
      );
    b.block(side * 0.924, 0.768, 0.784, 0.022, 0.023, 2.65, black, M.Rubber, Z.Sides, 0.005);
    // Drip rail along the roof edge.
    line(
      b,
      roofRows.map((s) => {
        const p = roofPoint(side, s);
        return [p.x + side * 0.006, p.y + 0.004, p.z];
      }),
      0.008,
      dark,
      Z.Roof,
    );
  }
  windscreen(b);
}
function windscreen(b: VehicleBuilder) {
  // Glass curved in plan between the pillars, raked back to the roof's front edge.
  const top = roofEdge(ATOP) - 0.01;
  const pane = (x0: number, x1: number, inset = 0) =>
    Array.from({ length: 9 }, (_, i) => {
      const t = i / 8;
      return Array.from({ length: 21 }, (_, j) => {
        const u = -1 + j / 10,
          xb = u * (x0 - inset),
          xt = u * (x1 - inset);
        return v(
          xb + (xt - xb) * t,
          screenY(xb) + (top - screenY(xb)) * t,
          screenZ(xb) + (ATOP - 0.01 - screenZ(xb)) * t,
        );
      });
    });
  const glassRows = pane(0.8, 0.74, 0.012);
  b.slot = M.Glass;
  patch(b, glassRows, glass, M.Glass, Z.Glass, true);
  const edge = pane(0.8, 0.74);
  line(
    b,
    [
      ...edge[0].map((p) => [p.x, p.y + 0.004, p.z]),
      ...edge.slice(1).map((r) => [r[20].x, r[20].y, r[20].z]),
    ],
    0.012,
    black,
    Z.Front,
    M.Rubber,
    6,
  );
  line(
    b,
    [
      ...[...edge[8]].reverse().map((p) => [p.x, p.y + 0.004, p.z + 0.004]),
      ...edge
        .slice(0, -1)
        .reverse()
        .map((r) => [r[0].x, r[0].y, r[0].z]),
    ],
    0.012,
    black,
    Z.Front,
    M.Rubber,
    6,
  );
  // Body-coloured pillar faces from the glass edge out to the side frame.
  for (const side of [-1, 1]) {
    const rows = edge.map((r, i) => {
      const g = r[side > 0 ? 20 : 0],
        y = WAIST + ((roofEdge(ATOP) - WAIST) * i) / 8;
      return [g, v(side * xAt(y), y, pillarZ(y))];
    });
    shell(b, rows, v(0, 0, 1), 0.02, paint, Z.Front, side < 0);
  }
  // The narrow green top strip stays above the driver's sight line.
  b.push().translate(0, 1.182, -0.248).rotate(0.84, 0, 0).scale(0.87, 0.83, 1);
  b.slot = M.Paint;
  b.tag = Z.Front;
  // Dark backing at the header hides the reversed type from inside the cab.
  b.geometry(new THREE.PlaneGeometry(0.565, 0.063).translate(0, 0, 0.001), black);
  b.geometry(new THREE.PlaneGeometry(0.565, 0.063).rotateY(Math.PI), new THREE.Color('#068468'));
  b.geometry(new THREE.PlaneGeometry(0.272, 0.052).rotateY(Math.PI).translate(0, 0, -0.002), lens);
  strokeText(b, 'CASTROL', {
    x: 0.109,
    y: -0.017,
    z: -0.006,
    dir: -1,
    w: 0.022,
    h: 0.034,
    pitch: 0.033,
    radius: 0.003,
    colour: red,
    slot: M.Paint,
    zone: Z.Front,
    glyphs: BADGE_GLYPHS,
  });
  b.pop();
  if (movingWipers) return;
  for (const x of [-0.5, 0.1]) {
    const p = edge[1][Math.round((x / 0.8 + 1) * 10)];
    b.rod(
      v(x, p.y + 0.015, p.z + 0.012),
      v(x + 0.38, p.y + 0.03, p.z + 0.02),
      0.006,
      black,
      M.Rubber,
      Z.Front,
    );
  }
}
function roof(b: VehicleBuilder) {
  const rows = roofRows.map((s) => roofColumns.map((u) => roofPoint(u, s)));
  shell(b, rows, v(0, -1, 0), 0.02, paint, Z.Roof, true);
}
/** Planar end panel from an (x, y) outline at fixed z, or leaning with zRear; both faces drawn. */
function endPanel(
  b: VehicleBuilder,
  outline: [number, number][],
  depth: (y: number) => number,
  facing: number,
  zone: number,
  holes: [number, number][][] = [],
) {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) shape.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  for (const inside of [false, true]) {
    let g: THREE.BufferGeometry = new THREE.ShapeGeometry(shape);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, depth(p.getY(i)) - (inside ? facing * 0.02 : 0));
    g.computeVertexNormals();
    if (facing < 0 !== inside) g = reverse(g);
    b.slot = M.Paint;
    b.tag = zone;
    b.geometry(g, paint);
  }
}
function frontEnd(b: VehicleBuilder) {
  // Lamp face: meets the side skins' first row and the wing tops' first row exactly.
  const lowRow = Array.from({ length: 11 }, (_, j) => archLow(F) + ((topAt(F) - archLow(F)) * j) / 10);
  const right: [number, number][] = [
    ...lowRow.map((y): [number, number] => [widthAt(y, F), y]),
    ...Array.from({ length: 12 }, (_, j): [number, number] => {
      const p = wingPoint(1, F, 1 - (j + 1) / 12);
      return [p.x, p.y];
    }),
  ];
  endPanel(
    b,
    [...right, ...right.map(([x, y]): [number, number] => [-x, y]).reverse()],
    () => F,
    -1,
    Z.Front,
  );
  // Black honeycomb grille and the recessed rectangular lights in the MkII reveal.
  b.block(0, 0.46, F - 0.012, 0.826, 0.235, 0.034, dark, M.Paint, Z.Front, 0.016);
  b.block(0, 0.46, F - 0.03, 0.774, 0.205, 0.016, ink, M.Rubber, Z.Front);
  b.slot = M.Paint;
  for (let i = -10; i <= 10; i++)
    for (let j = 0; j < 4; j++) {
      b.push()
        .translate(i * 0.035, 0.39 + 0.041 * j + (i % 2 ? 0.0205 : 0), F - 0.041)
        .rotate(0, Math.PI, 0);
      b.geometry(new THREE.RingGeometry(0.018, 0.0235, 6), trim);
      b.pop();
    }
  for (const side of [-1, 1]) {
    b.block(side * 0.594, 0.475, F - 0.011, 0.38, 0.208, 0.038, black, M.Paint, Z.Front, 0.018);
    for (const x of [0.504, 0.686]) {
      b.block(side * x, 0.474, F - 0.031, 0.168, 0.142, 0.024, steel, M.Metal, Z.Front, 0.012);
      b.block(side * x, 0.474, F - 0.044, 0.15, 0.119, 0.011, lens, M.Headlamp, Z.Front);
      for (let i = -3; i <= 3; i++)
        b.block(side * x + 0.019 * i, 0.476, F - 0.051, 0.0025, 0.109, 0.003, chrome, M.Headlamp, Z.Front);
      b.block(side * x, 0.424, F - 0.052, 0.15, 0.012, 0.004, steel, M.Metal, Z.Front);
    }
    const cx = widthAt(0.475, F);
    b.block(
      (side * (0.78 + cx)) / 2,
      0.475,
      F - 0.009,
      cx - 0.777,
      0.185,
      0.025,
      black,
      M.Rubber,
      Z.Front,
      0.009,
    );
    b.block((side * (0.79 + cx)) / 2, 0.475, F - 0.023, cx - 0.79, 0.155, 0.012, lens, M.Headlamp, Z.Front);
    // Rubber gasket around the curved corner lens and the two stepped reflectors.
    const wrap = (y: number, height: number, out: number, c: THREE.Color, slot: VehicleMaterialId) =>
      cornerWrap(b, side, side * cx, F + 0.105, 0.077 + out, 0.134 + out, y, height, c, slot, Z.Front);
    wrap(0.475, 0.183, -0.003, black, M.Rubber);
    wrap(0.475, 0.153, 0, lens, M.Headlamp);
    for (const y of [0.422, 0.514]) {
      wrap(y, 0.008, 0.002, steel, M.Metal);
      b.block((side * (0.789 + cx)) / 2, y, F - 0.031, cx - 0.789, 0.008, 0.005, steel, M.Metal, Z.Front);
    }
    b.block(side * (cx + 0.076), 0.475, F + 0.107, 0.008, 0.178, 0.012, black, M.Rubber, Z.Front);
    b.block(side * 0.595, 0.578, F - 0.008, 0.395, 0.009, 0.014, black, M.Rubber, Z.Front);
  }
}
function rearEnd(b: VehicleBuilder) {
  // Lower face, upright: the tail lamps and the drop-down tailgate.
  const lowRow = Array.from({ length: 11 }, (_, j) => archLow(TAIL) + ((RAKE - archLow(TAIL)) * j) / 10);
  const lower: [number, number][] = lowRow.map((y) => [tailX(y), y]);
  endPanel(
    b,
    [...lower, ...lower.map(([x, y]): [number, number] => [-x, y]).reverse()],
    () => TAIL,
    1,
    Z.Rear,
  );
  // Upper face, leaning: liftgate with its window, up to the roof's back edge.
  const crown = roofColumns
    .filter((u) => u >= 0)
    .reverse()
    .map((u): [number, number] => {
      const p = roofPoint(u, 1);
      return [p.x, p.y];
    });
  const right: [number, number][] = [
    ...rakeHeights.map((y): [number, number] => [tailX(y), y]),
    ...frameHeights.slice(1).map((y): [number, number] => [tailX(y), y]),
  ];
  const upper: [number, number][] = [
    ...right,
    ...crown.slice(1),
    ...crown
      .slice(0, -1)
      .reverse()
      .map(([x, y]): [number, number] => [-x, y]),
    ...right.map(([x, y]): [number, number] => [-x, y]).reverse(),
  ];
  const win = (d = 0) =>
    rounded([
      [-0.66 + d, 0.8 + d, 0.05],
      [0.66 - d, 0.8 + d, 0.05],
      [0.6 - d, 1.17 - d, 0.06],
      [-0.6 + d, 1.17 - d, 0.06],
    ]).map((p): [number, number] => [p.x, p.y]);
  endPanel(b, upper, zRear, 1, Z.Rear, [[...win()].reverse()]);
  // Window seal and glass sit just proud of the leaning liftgate.
  const lay = (
    pts: [number, number][],
    out: number,
    holes: [number, number][][],
    c: THREE.Color,
    slot: VehicleMaterialId,
  ) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ShapeGeometry(s);
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal');
    const nn = v(0, LEAN, 1).normalize();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      p.setXYZ(i, p.getX(i), y + nn.y * out, zRear(y) + nn.z * out);
      n.setXYZ(i, nn.x, nn.y, nn.z);
    }
    b.slot = slot;
    b.tag = slot === M.Glass ? Z.Glass : Z.Rear;
    b.geometry(g, c);
  };
  lay(win(-0.018), 0.006, [[...win(0.004)].reverse()], black, M.Rubber);
  lay(win(0.002), 0.004, [], new THREE.Color('#273340'), M.Glass);
  lay(
    rounded([
      [-0.13, 1.182, 0.008],
      [0.13, 1.182, 0.008],
      [0.13, 1.205, 0.008],
      [-0.13, 1.205, 0.008],
    ]).map((p): [number, number] => [p.x, p.y]),
    0.008,
    [],
    red,
    M.Red,
  );
  const nn = v(0, LEAN, 1).normalize();
  const onGate = (y: number, out: number) => zRear(y) + nn.z * out;
  b.rod(v(-0.5, 0.82, onGate(0.82, 0.02)), v(0.12, 0.84, onGate(0.84, 0.02)), 0.006, black, M.Rubber, Z.Rear);
  b.rod(
    v(-0.502, 0.73, onGate(0.73, 0.018)),
    v(-0.345, 0.832, onGate(0.832, 0.02)),
    0.014,
    trim,
    M.Paint,
    Z.Rear,
  );
  b.rod(
    v(-0.502, 0.73, onGate(0.73, 0)),
    v(-0.502, 0.73, onGate(0.73, 0.035)),
    0.029,
    black,
    M.Paint,
    Z.Rear,
  );
  b.block(0, 0.598, TAIL + 0.004, 1.51, 0.01, 0.009, black, M.Rubber, Z.Rear);
  b.block(0, 0.551, TAIL + 0.014, 0.512, 0.069, 0.025, black, M.Paint, Z.Rear, 0.008);
  b.block(0, 0.564, TAIL + 0.026, 0.394, 0.016, 0.006, steel, M.Metal, Z.Rear);
  strokeText(b, 'LAND CRUISER', {
    x: -0.701,
    y: 0.449,
    z: TAIL + 0.012,
    dir: 1,
    w: 0.028,
    h: 0.04,
    pitch: 0.042,
    radius: 0.004,
    colour: trim,
    slot: M.Paint,
    zone: Z.Rear,
    glyphs: BADGE_GLYPHS,
  });
  for (const side of [-1, 1]) {
    b.block(side * 0.755, 0.442, TAIL + 0.002, 0.009, 0.327, 0.006, black, M.Rubber, Z.Rear);
    b.block(side * 0.816, 0.47, TAIL + 0.004, 0.114, 0.316, 0.015, trim, M.Paint, Z.Rear);
    line(
      b,
      [
        [side * 0.755, 0.6, TAIL + 0.003],
        [side * 0.739, 0.788, zRear(0.788) + 0.004],
        [side * 0.692, 1.147, zRear(1.147) + 0.004],
        [side * 0.664, 1.214, zRear(1.214) + 0.004],
      ],
      0.004,
      dark,
      Z.Rear,
    );
    b.block(side * 0.605, 0.286, TAIL + 0.012, 0.131, 0.034, 0.029, trim, M.Paint, Z.Rear, 0.005);
    // Tail lamps fill the corners: amber, clear reversing lamp, then the red stop and tail lamp.
    for (const [y0, y1, c, slot] of [
      [0.55, 0.615, amber, M.Amber],
      [0.5, 0.55, lens, M.Lamp],
      [0.33, 0.5, red, M.Red],
    ] as const) {
      const y = (y0 + y1) / 2,
        cx = tailX(y);
      b.block(
        (side * (0.775 + cx)) / 2,
        y,
        TAIL + 0.018,
        cx - 0.775,
        y1 - y0 - 0.004,
        0.016,
        c,
        slot,
        Z.Rear,
        0.004,
      );
      // The shared lens points forward. Turn it around the rear corner.
      b.push()
        .translate(0, 0, TAIL - 0.116)
        .rotate(0, Math.PI, 0);
      cornerWrap(b, -side, -side * cx, 0, 0.078, 0.142, y, y1 - y0 - 0.004, c, slot, Z.Rear);
      b.pop();
      b.block(side * (cx + 0.075), y, TAIL - 0.117, 0.01, y1 - y0 - 0.004, 0.017, black, M.Rubber, Z.Rear);
    }
  }
}
function chassis(b: VehicleBuilder, t: VehicleTuning) {
  // Long, stepped ladder frame with raised sections above the spring seats.
  for (const side of [-1, 1]) {
    const front: Vtx[] = [
      [F - 0.05, 0.04],
      [-1.82, 0.255],
      [-1.02, 0.255],
      [-0.76, -0.085],
      [-0.76, 0.085],
      [-1.02, 0.425],
      [-1.82, 0.425],
      [F - 0.05, 0.21],
    ];
    const back: Vtx[] = [
      [-0.65, -0.085],
      [0.65, -0.085],
      [0.94, 0.255],
      [1.94, 0.255],
      [2.16, 0.03],
      [TAIL + 0.03, 0.03],
      [TAIL + 0.03, 0.2],
      [2.16, 0.2],
      [1.94, 0.425],
      [0.94, 0.425],
      [0.65, 0.085],
      [-0.65, 0.085],
    ];
    extrudeX(b, sideShape(front), side * 0.31 - 0.045, side * 0.31 + 0.045, black, M.Metal, Z.Trim, 0.008);
    extrudeX(b, sideShape(back), side * 0.43 - 0.045, side * 0.43 + 0.045, black, M.Metal, Z.Trim, 0.008);
    b.rod(v(side * 0.31, 0, -0.76), v(side * 0.43, 0, -0.65), 0.045, black, M.Metal, Z.Trim);
  }
  for (const z of [F + 0.1, -0.62, 0.55, TAIL - 0.08])
    b.block(0, z < -1 ? 0.22 : 0.06, z, z < -1 ? 0.62 : 0.86, 0.08, 0.09, black, M.Metal, Z.Trim);
  for (const [z0, z1, width, y] of [
    [-0.88, 0.86, 1.72, 0.14],
    [0.86, 2.0, 1.1, 0.46],
    [2.0, TAIL - 0.02, 1.7, 0.46],
  ])
    b.block(0, y, (z0 + z1) / 2, width, 0.04, z1 - z0, black, M.Rubber, Z.Trim);
  b.block(0, 0.3, 0.85, 1.1, 0.32, 0.04, black, M.Rubber, Z.Trim);
  b.block(0, -0.025, -0.25, 0.36, 0.19, 0.71, dark, M.Metal, Z.Trim, 0.03);
  b.rod(v(0.08, -0.09, -0.56), v(0.08, -0.196, -WB), 0.031, steel, M.Metal, Z.Trim);
  // From inside the transfer case's tail (from 0.13 it started 2.5 cm behind it, in the air).
  b.rod(v(0.08, -0.08, 0.08), v(0.08, -0.196, WB), 0.031, steel, M.Metal, Z.Trim);
  b.block(0.6, 0.04, 0.15, 0.27, 0.22, 0.65, black, M.Metal, Z.Trim, 0.03);
  // The exhaust runs back on the right, climbs over the rear axle between the differential and
  // the coil spring, and comes out behind the right rear wheel, as on rear.jpg. Until v2.13 it
  // ran on the left and came out behind the left wheel.
  // At x 0.23 it clears the rear shock (x 0.315, 26 mm radius) by 2.5 cm and the differential.
  tube(
    b,
    [
      [0.23, -0.07, -0.85],
      [0.23, -0.07, 1.0],
      [0.23, 0.09, 1.2],
      [0.23, 0.09, 1.65],
      [0.23, -0.05, 1.85],
      [0.7, -0.04, TAIL - 0.02],
    ],
    0.034,
    steel,
    Z.Trim,
  );
  // Rubber hangers: one up to the cab floor, one up to the raised section over the axle's floor,
  // and one from the tail to the corner of the right chassis rail.
  for (const [a, c] of [
    [v(0.23, -0.04, 0.3), v(0.23, 0.12, 0.3)],
    [v(0.23, 0.12, 1.45), v(0.23, 0.44, 1.45)],
    [v(0.52, -0.012, 2.1), v(0.45, 0.1, 2.1)],
  ])
    b.rod(a, c, 0.009, black, M.Rubber, Z.Trim);
  // Explicit coil seats and damper towers; only their intended contacts are excluded in suspension-body checks.
  markPart(b, 1024, () => {
    for (const w of t.wheels) {
      const side = Math.sign(w.x),
        sx = w.x - side * 0.42,
        rail = side * (w.front ? 0.31 : 0.43),
        dz = w.front ? 0.16 : -0.16,
        dx = sx + (w.front ? 0.02 : -0.1) * side;
      b.block(sx, 0.26, w.z, 0.21, 0.025, 0.22, black, M.Metal, Z.Trim, 0.006);
      for (const z of [w.z - 0.075, w.z + 0.075])
        b.rod(v(rail, 0.34, z), v(sx, 0.25, z), 0.017, steel, M.Metal, Z.Trim);
      b.rod(v(rail, 0.34, w.z + dz), v(dx, 0.32, w.z + dz), 0.017, steel, M.Metal, Z.Trim);
      b.block(dx, 0.32, w.z + dz, 0.07, 0.04, 0.07, black, M.Metal, Z.Trim, 0.005);
    }
  });
}
function interior(b: VehicleBuilder, t: VehicleTuning) {
  const cloth = new THREE.Color('#4C5354');
  // Dashboard tucked under the windscreen, its top rolling down to the instrument face.
  const profile = (x: number) => [
    v(x, screenY(x) - 0.016, screenZ(x) + 0.018),
    v(x, 0.8, -0.565),
    v(x, 0.8, -0.505),
    v(x, 0.762, -0.472),
    v(x, 0.55, -0.48),
    v(x, 0.47, -0.565),
  ];
  patch(
    b,
    Array.from({ length: 17 }, (_, i) => profile(-0.84 + (1.68 * i) / 16)),
    black,
    M.Rubber,
    Z.Trim,
    true,
  );
  // The footwells' front wall under the dash: the ground showed under it from the seat.
  b.block(0, 0.4, -0.7, 1.66, 0.5, 0.02, black, M.Rubber, Z.Trim);
  // Door trims inside the front doors, below the glass (the doors were bare inside).
  const doorX = 0.905 - 0.03;
  for (const side of [-1, 1]) {
    b.block(
      side * doorX,
      0.52,
      -0.08,
      0.012,
      0.42,
      0.72,
      cloth.clone().multiplyScalar(0.8),
      M.Fabric,
      Z.Trim,
      0.004,
    );
    b.block(side * (doorX - 0.025), 0.62, -0.02, 0.04, 0.03, 0.34, black, M.Rubber, Z.Trim, 0.008);
    // A capping strip along the inside of each door's sill, under the glass: the seam between
    // the lower body and the glasshouse showed the ground through it as a hairline.
    for (const [z0, z1] of [
      [-0.5, 0.3],
      [0.41, 1.19],
    ])
      b.block(side * 0.885, WAIST, (z0 + z1) / 2, 0.03, 0.04, z1 - z0, black, M.Rubber, Z.Trim, 0.006);
    // The kick panel ahead of it, under the dash's end.
    b.block(side * doorX, 0.32, -0.55, 0.012, 0.3, 0.22, black, M.Rubber, Z.Trim, 0.004);
  }
  // Keep the instrument pod behind the dial faces so the working gauges are visible.
  b.block(0.43, 0.78, sooty80Cabin.dialZ - 0.055, 0.46, 0.17, 0.1, dark, M.Rubber, Z.Trim, 0.024);
  addDialFaces(b, sooty80Cabin, t.engine.redlineRpm);
  addSteeringColumn(b, sooty80Cabin);
  b.block(-0.04, 0.66, -0.468, 0.31, 0.19, 0.022, black, M.Rubber, Z.Trim, 0.009);
  b.block(-0.04, 0.67, -0.455, 0.25, 0.125, 0.008, new THREE.Color('#506A72'), M.Paint, Z.Trim, 0.005);
  for (const x of [-0.43, 0.43]) {
    b.block(x, 0.43, 0.03 + CAB, 0.51, 0.14, 0.54, cloth, M.Fabric, Z.Trim, 0.05);
    b.seatBack(x, 0.79, 0.365 + CAB, 0.1);
    b.block(0, 0, 0, 0.51, 0.65, 0.14, cloth, M.Fabric, Z.Trim, 0.05);
    b.block(0, 0.33, 0, 0.26, 0.16, 0.095, cloth, M.Fabric, Z.Trim, 0.035);
    b.pop();
    for (const dx of [-0.16, 0.16])
      b.block(x + dx, 0.28, 0.02 + CAB, 0.025, 0.2, 0.45, steel, M.Metal, Z.Trim);
  }
  b.block(0, 0.33, 0.16 + CAB, 0.24, 0.25, 0.78, black, M.Rubber, Z.Trim, 0.025);
  for (const [x, z, h] of [
    [0.04, -0.16 + CAB, 0.62],
    [-0.08, -0.04 + CAB, 0.52],
  ]) {
    b.rod(v(x, 0.35, z + 0.1), v(x, h, z), 0.009, steel, M.Metal, Z.Trim);
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.push().translate(x, h, z);
    b.geometry(new THREE.SphereGeometry(0.025, 12, 8), black);
    b.pop();
  }
  // Rear seats removed in the MkII-inspired layout: drawers, water and a fridge instead.
  b.block(0, 0.585, 1.475, 1.25, 0.21, 1.5, dark, M.Fabric, Z.Trim, 0.018);
  for (const x of [-0.32, 0.32]) {
    b.block(x, 0.579, 2.233, 0.59, 0.16, 0.022, black, M.Metal, Z.Trim, 0.006);
    b.rod(v(x - 0.08, 0.59, 2.252), v(x + 0.08, 0.59, 2.252), 0.009, steel, M.Metal, Z.Trim);
  }
  b.block(-0.32, 0.94, 1.6, 0.54, 0.48, 0.65, new THREE.Color('#727E80'), M.Metal, Z.Trim, 0.035);
  b.block(-0.32, 1.189, 1.6, 0.55, 0.032, 0.66, black, M.Rubber, Z.Trim, 0.018);
  for (const x of [-0.56, -0.08]) b.block(x, 0.99, 1.934, 0.022, 0.1, 0.028, black, M.Rubber, Z.Trim, 0.006);
  b.block(0.35, 0.85, 1.85, 0.3, 0.32, 0.2, new THREE.Color('#969F8E'), M.Paint, Z.Trim, 0.025);
  b.block(0.35, 1.024, 1.85, 0.16, 0.04, 0.06, black, M.Rubber, Z.Trim, 0.008);
  b.block(0.28, 0.82, 1.19, 0.53, 0.27, 0.5, new THREE.Color('#6D705E'), M.Fabric, Z.Trim, 0.04);
}
// The game uses a nickname on both Queensland-style plates.
function plate(b: VehicleBuilder, x: number, y: number, z: number, facing: number) {
  b.push()
    .translate(x, y, z)
    .rotate(0, facing < 0 ? Math.PI : 0, 0);
  b.block(0, 0, 0, 0.351, 0.128, 0.022, black, M.Rubber, Z.Trim, 0.01);
  const maroon = new THREE.Color('#932438');
  b.block(0, 0, 0.011, 0.337, 0.118, 0.005, maroon, M.Paint, Z.Trim);
  b.block(0, 0, 0.014, 0.331, 0.111, 0.005, new THREE.Color('#F5F1E6'), M.Paint, Z.Trim);
  strokeText(b, 'SOOTY', {
    x: -0.126,
    y: -0.036,
    z: 0.019,
    dir: 1,
    w: 0.037,
    h: 0.071,
    pitch: 0.054,
    radius: 0.005,
    colour: maroon,
    slot: M.Paint,
    zone: Z.Trim,
    glyphs: BADGE_GLYPHS,
  });
  for (const x of [-0.149, 0.149]) b.rod(v(x, 0, 0.015), v(x, 0, 0.021), 0.005, dark, M.Metal, Z.Trim);
  b.pop();
}
/** Factory bumpers, used when the vehicle is drawn without its touring gear. */
function stockBumpers(b: VehicleBuilder) {
  b.block(0, 0.12, F - 0.03, 1.84, 0.28, 0.12, dark, M.Rubber, Z.Front, 0.04);
  for (const side of [-1, 1])
    b.block(side * 0.87, 0.12, F + 0.07, 0.12, 0.28, 0.26, dark, M.Rubber, Z.Front, 0.04);
  b.block(0, 0.11, TAIL + 0.035, 1.84, 0.22, 0.13, dark, M.Rubber, Z.Rear, 0.04);
  for (const side of [-1, 1])
    b.block(side * 0.87, 0.11, TAIL - 0.17, 0.12, 0.22, 0.42, dark, M.Rubber, Z.Rear, 0.04);
}
// Folded steel with splayed wings. Each station is [half width, face, lower lip, upper lip].
function foldedBar(b: VehicleBuilder, stations: number[][], back: number, zone: number) {
  const rows = [
    ...stations
      .slice(1)
      .reverse()
      .map(([x, ...rest]) => [-x, ...rest]),
    ...stations,
  ].map(([x, z, base, h]) => [
    v(x, h, back),
    v(x, h, z + 0.045),
    v(x, h - 0.035, z),
    v(x, base + 0.027, z),
    v(x, base, z + 0.032),
    v(x, base, back),
  ]);
  for (let i = 0; i < 6; i++) {
    patch(
      b,
      rows.map((row) => [row[i], row[(i + 1) % 6]]),
      i === 4 ? dark : trim,
      M.Paint,
      zone,
    );
  }
  for (const sign of [-1, 1]) {
    const row = rows[sign === 1 ? rows.length - 1 : 0];
    for (let j = 1; j < 5; j++) b.tri(row[0], row[sign === 1 ? j + 1 : j], row[sign === 1 ? j : j + 1], trim);
  }
}
function bullbar(b: VehicleBuilder) {
  foldedBar(
    b,
    [
      [0, -2.32, 0.106, 0.38],
      [0.408, -2.32, 0.106, 0.38],
      [0.88, -2.174, 0.235, 0.37],
      [0.99, -2.092, 0.25, 0.355],
    ],
    -1.978,
    Z.Front,
  );
  for (const s of [-1, 1]) {
    b.block(s * 0.31, 0.151, -2.04, 0.076, 0.131, 0.35, black, M.Metal, Z.Front);
    // The wings follow the guard line and kick up to the main hoop.
    tube(
      b,
      [
        [s * 0.91, 0.34, -2.1],
        [s * 0.773, 0.584, -2.123],
        [s * 0.707, 0.616, -2.135],
        [s * 0.292, 0.61, -2.202],
      ],
      0.023,
      trim,
      Z.Front,
      M.Paint,
    );
    b.push()
      .translate(s * 0.62, 0.283, -2.254)
      .rotate(0, -s * 0.3, 0);
    b.rod(v(0, 0, 0), v(0, 0, -0.018), 0.055, ink, M.Rubber, Z.Front);
    b.ring(0, 0, -0.019, 0.037, 0.006, steel, M.Metal, 'z', Z.Front);
    b.rod(v(0, 0, -0.012), v(0, 0, -0.021), 0.032, lens, M.Headlamp, Z.Front);
    b.block(s * 0.157, 0.016, -0.012, 0.119, 0.037, 0.015, black, M.Rubber, Z.Front);
    b.block(s * 0.157, 0.016, -0.021, 0.104, 0.026, 0.012, amber, M.Amber, Z.Front);
    b.pop();
    // Pair of large driving lights in U-shaped cradles, with orange sealing rings.
    const x = s * 0.139;
    b.block(x, 0.387, -2.19, 0.152, 0.022, 0.104, steel, M.Metal, Z.Front);
    for (const edge of [-1, 1])
      b.rod(
        v(x + 0.069 * edge, 0.39, -2.183),
        v(x + 0.114 * edge, 0.501, -2.183),
        0.011,
        steel,
        M.Metal,
        Z.Front,
      );
    b.rod(v(x, 0.514, -2.122), v(x, 0.514, -2.232), 0.112, black, M.Paint, Z.Front);
    b.ring(x, 0.514, -2.225, 0.112, 0.005, orange, M.Paint, 'z', Z.Front);
    b.ring(x, 0.514, -2.239, 0.104, 0.008, ink, M.Rubber, 'z', Z.Front);
    b.rod(v(x, 0.514, -2.228), v(x, 0.514, -2.236), 0.099, steel, M.DrivingLamp, Z.Front);
    for (let row = -2; row <= 2; row++)
      for (let col = -2; col <= 2; col++) {
        if (row * row + col * col > 5) continue;
        const cx = x + col * 0.036,
          cy = 0.514 + row * 0.036;
        b.slot = M.DrivingLamp;
        b.push().translate(cx, cy, -2.238).rotate(0, Math.PI, 0);
        b.geometry(new THREE.CircleGeometry(0.015, 8), lens);
        b.pop();
      }
  }
  tube(
    b,
    [
      [-0.427, 0.352, -2.261],
      [-0.235, 0.684, -2.189],
      [0.235, 0.684, -2.189],
      [0.427, 0.352, -2.261],
    ],
    0.029,
    trim,
    Z.Front,
    M.Paint,
  );
  // Sloping skid plate with four oval openings.
  const guard = rectangle(-0.382, -0.178, 0.382, 0.178, 0.025);
  for (const x of [-0.259, -0.088, 0.088, 0.259])
    guard.holes.push(
      new THREE.Path(
        rectangle(x - 0.047, -0.086, x + 0.047, 0.09, 0.046, 3)
          .getPoints()
          .reverse(),
      ),
    );
  b.push().translate(0, 0.056, -2.122).rotate(-1.12, 0, 0);
  extrudeZ(b, guard, -0.009, 0.009, trim, M.Paint, Z.Front, 0.002);
  b.pop();
  plate(b, 0, 0.282, -2.332, -1);
  const fair = rectangle(-0.152, 0.119, 0.152, 0.21, 0.023);
  fair.holes.push(new THREE.Path(rectangle(-0.1, 0.147, 0.1, 0.181, 0.015).getPoints().reverse()));
  extrudeZ(b, fair, -2.347, -2.319, ink, M.Paint, Z.Front, 0.003);
  for (const x of [-0.127, 0.127])
    b.rod(v(x, 0.164, -2.346), v(x, 0.164, -2.354), 0.009, steel, M.Paint, Z.Front);
  const hook = new THREE.Color('#E53824');
  tube(
    b,
    [
      [0.064, 0.166, -2.324],
      [0.123, 0.142, -2.371],
      [0.32, 0.088, -2.327],
    ],
    0.009,
    steel,
    Z.Front,
    M.Paint,
  );
  b.block(0.38, 0.107, -2.25, 0.041, 0.098, 0.116, black, M.Paint, Z.Front, 0.009);
  tube(
    b,
    [
      [0.316, 0.092, -2.327],
      [0.359, 0.055, -2.314],
      [0.424, 0.074, -2.285],
      [0.411, 0.114, -2.265],
      [0.37, 0.115, -2.272],
    ],
    0.016,
    hook,
    Z.Front,
    M.Paint,
  );
  b.ring(0.318, 0.086, -2.327, 0.02, 0.008, hook, M.Paint, 'z', Z.Front);
  const base = v(-0.473, 0.621, -2.175);
  b.block(base.x, base.y, base.z, 0.085, 0.036, 0.068, trim, M.Paint, Z.Front, 0.006);
  b.rod(base, v(base.x, 0.774, base.z), 0.024, black, M.Paint, Z.Front);
  for (let i = 0; i < 10; i++)
    b.ring(base.x, 0.65 + 0.012 * i, base.z, 0.024, 0.003, trim, M.Paint, 'y', Z.Front);
  b.rod(v(base.x, 0.771, base.z), v(base.x, 1.638, -2.134), 0.012, black, M.Paint, Z.Front);
  b.rod(v(base.x, 0.806, -2.174), v(base.x, 0.825, -2.173), 0.013, red, M.Paint, Z.Front);
}
function sideProtectionAndIntake(b: VehicleBuilder) {
  for (const side of [-1, 1]) {
    // Sliders on short outriggers. The build reveal shows the front rails off,
    // with the short open stubs just ahead of the front doors.
    tube(
      b,
      [
        [side * 1.007, 0.109, -0.735],
        [side * 1.021, 0.029, -0.69],
        [side * 1.021, 0.029, 0.715],
        [side * 0.954, 0.031, 0.775],
      ],
      0.027,
      trim,
      Z.Trim,
      M.Paint,
    );
    b.block(side * 0.959, 0.032, 0.012, 0.1, 0.031, 1.444, black, M.Paint, Z.Trim, 0.008);
    for (const z of [-0.57, -0.28, 0.01, 0.3, 0.59]) {
      b.rod(v(side * 0.43, 0.01, z), v(side * 1.015, 0.029, z), 0.023, black, M.Metal, Z.Trim);
      for (let j = 0; j < 5; j++)
        b.block(side * 0.962, 0.05, z + j * 0.044, 0.071, 0.004, 0.02, trim, M.Paint, Z.Trim);
    }
    b.rod(v(side * 1.007, 0.093, -0.729), v(side * 1.007, 0.109, -0.735), 0.021, ink, M.Rubber, Z.Trim);
  }
  // Four-inch black tube enters through a bolted plate in the right front guard.
  const plate = sideShape([
    [-1.338, 0.594, 0.046],
    [-1.344, 0.688, 0.04],
    [-0.805, 0.725, 0.033],
    [-0.785, 0.611, 0.032],
  ]);
  extrudeX(b, plate, 0.905, 0.938, trim, M.Paint, Z.Front, 0.004);
  for (const z of [-1.24, -1.075, -0.91])
    b.rod(v(0.936, 0.624, z), v(0.944, 0.624, z), 0.006, steel, M.Metal, Z.Front);
  const foot = v(0.981, 0.753, -0.62),
    head = v(0.936, 1.368, -0.159);
  continuousTube(
    b,
    [v(0.883, 0.665, -1.264), v(0.988, 0.671, -1.23), foot, head],
    0.055,
    trim,
    Z.Front,
    M.Paint,
    ROUND_BEND,
  );
  const up = head.clone().sub(foot).normalize();
  for (const t of [0.36, 0.79]) {
    const p = foot.clone().lerp(head, t);
    b.rod(p, v(xAt(p.y) - 0.026, p.y, pillarZ(p.y) + 0.009), 0.012, black, M.Metal, Z.Front);
  }
  b.rod(head.clone().addScaledVector(up, -0.018), head, 0.048, ink, M.Rubber, Z.Front);
  b.push().translate(head.x, head.y, head.z).rotate(Math.atan2(up.z, up.y), 0, 0);
  b.ring(0, 0, 0, 0.052, 0.004, trim, M.Paint, 'y', Z.Front);
  for (let i = -2; i <= 2; i++)
    b.block(0, 0.001, 0.016 * i, 0.082 - 0.006 * Math.abs(i), 0.003, 0.004, dark, M.Paint, Z.Front);
  b.pop();
}
/** Roof height under a point of the rack, so its feet stand on the panel. */
function roofAt(x: number, z: number) {
  const y = roofEdge(z),
    u = x / xAt(y);
  return y + CROWN * (1 - u * u) * smooth((z - ATOP) / 0.45);
}
const RACK0 = -0.24,
  RACK1 = 1.9;
function roofEquipment(b: VehicleBuilder) {
  // A full-length slatted platform on backbone rails standing on the roof.
  b.push().translate(0, -0.08, 0);
  const mid = (RACK0 + RACK1) / 2,
    len = RACK1 - RACK0;
  for (const side of [-1, 1]) {
    const rail = side * 0.66;
    for (const z of [-0.05, 0.6, 1.25, 1.8]) {
      const foot = roofAt(rail, z) + 0.08;
      b.block(rail, foot + 0.012, z, 0.12, 0.03, 0.12, black, M.Rubber, Z.Roof, 0.008);
      b.block(rail, (foot + 1.41) / 2 + 0.012, z, 0.055, 1.41 - foot, 0.08, black, M.Metal, Z.Roof, 0.006);
    }
    b.block(rail, 1.433, mid, 0.045, 0.05, len - 0.2, black, M.Metal, Z.Roof, 0.008);
    b.block(side * 0.79, 1.475, mid, 0.035, 0.06, len, black, M.Metal, Z.Roof, 0.01);
  }
  for (const z of [RACK0 + 0.0225, RACK1 - 0.0225])
    b.block(0, 1.475, z, 1.61, 0.06, 0.045, black, M.Metal, Z.Roof, 0.01);
  for (let i = 0; i < 10; i++)
    b.block(-0.72 + i * 0.16, 1.476, mid, 0.074, 0.035, len - 0.04, black, M.Metal, Z.Roof, 0.005);
  // 50 inch dual-row roof light bar; two bolted end brackets meet the platform frame.
  for (const x of [-0.642, 0.642])
    b.block(x, 1.505, RACK0 - 0.012, 0.045, 0.09, 0.075, steel, M.Metal, Z.Roof, 0.006);
  b.block(0, 1.535, RACK0 - 0.046, 1.285, 0.079, 0.085, black, M.Metal, Z.Roof, 0.012);
  for (let i = 0; i < 30; i++)
    for (const y of [1.519, 1.55])
      b.block(-0.598 + i * 0.0412, y, RACK0 - 0.092, 0.03, 0.023, 0.008, lens, M.DrivingLamp, Z.Roof, 0.004);
  // Passenger-side awning bag and three closed mounting brackets.
  for (const z of [0.05, 0.85, 1.65]) {
    b.block(-0.887, 1.47, z, 0.22, 0.035, 0.075, steel, M.Metal, Z.Roof, 0.005);
    b.block(-0.975, 1.49, z, 0.035, 0.1, 0.075, steel, M.Metal, Z.Roof, 0.005);
  }
  b.block(-1.019, 1.515, 0.86, 0.145, 0.145, 1.95, new THREE.Color('#353B37'), M.Fabric, Z.Roof, 0.045);
  for (const z of [0.12, 0.86, 1.6])
    b.block(-1.095, 1.52, z, 0.012, 0.14, 0.043, black, M.Rubber, Z.Roof, 0.004);
  // Compact camp lights sit on visible platform brackets.
  for (const side of [-1, 1])
    for (const z of [0.25, 1.6]) {
      b.block(side * 0.82, 1.458, z, 0.065, 0.045, 0.085, black, M.Metal, Z.Roof, 0.008);
      b.block(side * 0.855, 1.46, z, 0.012, 0.025, 0.06, lens, M.DrivingLamp, Z.Roof, 0.004);
    }
  b.block(0, 1.464, 1.935, 0.38, 0.057, 0.066, trim, M.Paint, Z.Roof, 0.009);
  for (let i = -5; i <= 5; i++) b.block(i * 0.031, 1.464, 1.971, 0.025, 0.028, 0.008, lens, M.Lamp, Z.Roof);
  b.pop();
}
function rearCarrier(b: VehicleBuilder, w: THREE.BufferGeometry) {
  b.push().rotate(0, Math.PI, 0);
  foldedBar(
    b,
    [
      [0, -2.49, 0.071, 0.275],
      [0.57, -2.49, 0.071, 0.275],
      [0.89, -2.414, 0.127, 0.275],
      [0.983, -2.343, 0.145, 0.268],
    ],
    -2.21,
    Z.Rear,
  );
  b.pop();
  for (const side of [-1, 1]) {
    // Folded returns wrap forward under the quarter panel into the flares.
    b.block(side * 0.93, 0.205, 2.126, 0.108, 0.126, 0.41, trim, M.Paint, Z.Rear, 0.019);
    b.block(side * 0.764, 0.208, 2.45, 0.193, 0.066, 0.043, black, M.Rubber, Z.Rear, 0.012);
    b.block(side * 0.744, 0.208, 2.476, 0.099, 0.042, 0.012, red, M.Red, Z.Rear);
    b.block(side * 0.82, 0.208, 2.475, 0.042, 0.042, 0.012, lens, M.Lamp, Z.Rear);
    b.block(side * 0.438, 0.11, 2.495, 0.072, 0.079, 0.05, ink, M.Paint, Z.Rear, 0.009);
    b.ring(side * 0.438, 0.085, 2.534, 0.035, 0.009, red, M.Paint, 'x', Z.Rear);
    b.rod(v(side * 0.452, 0.114, 2.535), v(side * 0.424, 0.114, 2.535), 0.011, chrome, M.Metal, Z.Rear);
    for (let j = 0; j < 5; j++)
      b.block(side * (0.132 + j * 0.052), 0.166, 2.492, 0.025, 0.073, 0.007, black, M.Rubber, Z.Rear);
  }
  const x = 0.37,
    y = 0.753,
    z = 2.639;
  markPart(b, 128, () => {
    b.rod(v(0.841, 0.237, 2.387), v(0.841, 0.37, 2.387), 0.044, black, M.Paint, Z.Rear);
    b.rod(v(0.841, 0.367, 2.387), v(0.841, 0.383, 2.387), 0.034, steel, M.Metal, Z.Rear);
    b.block(0.355, 0.319, 2.388, 0.985, 0.068, 0.079, dark, M.Paint, Z.Rear, 0.012);
    b.block(-0.167, 0.299, 2.401, 0.12, 0.065, 0.069, steel, M.Metal, Z.Rear, 0.006);
    b.rod(v(-0.169, 0.314, 2.426), v(-0.306, 0.34, 2.419), 0.015, black, M.Paint, Z.Rear);
    tube(
      b,
      [
        [0.727, 0.32, 2.385],
        [x + 0.081, y, 2.425],
        [x - 0.081, y, 2.425],
        [0.016, 0.323, 2.385],
      ],
      0.028,
      dark,
      Z.Rear,
      M.Paint,
    );
    b.block(x, y, z - 0.21, 0.24, 0.21, 0.05, black, M.Paint, Z.Rear, 0.012);
    b.rod(v(x, y, z - 0.21), v(x, y, z - 0.074), 0.057, black, M.Paint, Z.Rear);
  });
  markPart(b, 64, () => {
    b.tag = Z.Rear;
    mountSpare(b, w, { x, y, z }, 'back', black);
    b.block(x, y - 0.063, z + 0.194, 0.09, 0.188, 0.028, black, M.Paint, Z.Rear, 0.006);
    b.block(x, y - 0.126, z + 0.207, 0.37, 0.145, 0.019, dark, M.Paint, Z.Rear);
    plate(b, x, y - 0.126, z + 0.224, 1);
    b.block(x, y - 0.05, z + 0.24, 0.156, 0.022, 0.042, black, M.Paint, Z.Rear, 0.005);
  });
  b.block(0, 0.047, 2.473, 0.107, 0.078, 0.194, black, M.Metal, Z.Rear, 0.007);
  b.rod(v(0, 0.054, 2.557), v(0, 0.118, 2.557), 0.017, steel, M.Metal, Z.Rear);
  b.push().translate(0, 0.12, 2.557);
  b.geometry(new THREE.SphereGeometry(0.026, 12, 8), steel);
  b.pop();
}
export function buildBodyCore(t: VehicleTuning, w: THREE.BufferGeometry, modified: boolean) {
  reviewRanges.length = 0;
  const b = new VehicleBuilder();
  lowerBody(b);
  flares(b);
  sideDetails(b);
  bonnet(b);
  glasshouse(b);
  frontEnd(b);
  rearEnd(b);
  chassis(b, t);
  interior(b, t);
  markPart(b, 8, () => roof(b));
  if (modified) {
    markPart(b, 1, () => bullbar(b));
    sideProtectionAndIntake(b);
    markPart(b, 2, () => roofEquipment(b));
    markPart(b, 4, () => rearCarrier(b, w));
  } else stockBumpers(b);
  return cleanGeometry(attachParts(b.build()));
}
export function buildVehicleBody(t: VehicleTuning, w: THREE.BufferGeometry) {
  return buildBodyCore(t, w, true);
}
/** Two pairs of recovery boards: four boards, each with moulded handles and traction teeth. */
export function buildRackPlank(index: number) {
  const b = new VehicleBuilder(),
    marks = new StowMarks(b),
    x = index === 0 ? -0.29 : 0.26;
  // The teeth on top of a board, or (under the top board) its three ridges.
  const teeth = (y: number) => {
    for (const xx of [-0.11, 0, 0.11])
      for (let j = 0; j < 17; j++)
        b.block(x + xx, y + 0.0435, 0.4 + j * 0.062, 0.026, 0.023, 0.026, steel, M.Metal, Z.Roof);
  };
  const ridges = (y: number) => {
    for (const xx of [-0.11, 0, 0.11])
      b.block(x + xx, y + 0.0435, 0.896, 0.026, 0.023, 1.018, steel, M.Metal, Z.Roof);
  };
  for (const y of [1.535, 1.59]) {
    // A plain slab with the two hand holes: no bevel, and three corner steps, since the
    // boards are 1.5 m up on the rack. The top board keeps its 51 teeth as plain blocks
    // (the lower board's teeth sit under the top one, so it gets three ridges).
    const body = new THREE.Shape(
      rounded(
        [
          [-0.155, -0.58, 0.05],
          [0.155, -0.58, 0.05],
          [0.166, -0.45, 0.03],
          [0.166, 0.45, 0.03],
          [0.155, 0.58, 0.05],
          [-0.155, 0.58, 0.05],
          [-0.166, 0.45, 0.03],
          [-0.166, -0.45, 0.03],
        ],
        3,
      ),
    );
    for (const z of [-0.38, 0.38])
      body.holes.push(
        new THREE.Path(
          rectangle(-0.095, z - 0.045, 0.095, z + 0.045, 0.018, 2)
            .getPoints(1)
            .reverse(),
        ),
      );
    const g = new THREE.ExtrudeGeometry(body, { depth: 0.027, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    b.slot = M.Fabric;
    b.tag = Z.Roof;
    // v2.51: the boards go one at a time, the top one first; the lower one then shows its teeth.
    if (y > 1.55)
      marks.mark(Stow.Pair, () => {
        b.push().translate(x, y, 0.9);
        b.geometry(g, orange);
        b.pop();
        teeth(y);
      });
    else {
      b.push().translate(x, y, 0.9);
      b.geometry(g, orange);
      b.pop();
      marks.mark(Stow.Pair, () => ridges(y));
      marks.mark(Stow.Single, () => teeth(y));
    }
  }
  for (const z of [0.53, 1.27]) {
    b.block(x, 1.51, z, 0.34, 0.04, 0.06, black, M.Metal, Z.Roof, 0.006);
    // The clamp's bar over both boards, or down on the lower one (0.055 m lower).
    for (const drop of [0, 0.055])
      marks.mark(drop === 0 ? Stow.Pair : Stow.Single, () => {
        for (const dx of [-0.12, 0.12])
          b.rod(v(x + dx, 1.51, z), v(x + dx, 1.69 - drop, z), 0.007, steel, M.Metal, Z.Roof);
        b.block(x, 1.653 - drop, z, 0.32, 0.022, 0.045, black, M.Rubber, Z.Roof, 0.005);
      });
  }
  return marks.build().translate(0, -0.08, 0);
}
