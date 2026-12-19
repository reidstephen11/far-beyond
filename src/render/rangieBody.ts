import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { VehicleTuning } from '../data/vehicle';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { extrudeX, extrudeZ, inset, rounded, roundHeadlamp, sideShape, type Vtx } from './bodyShapes';
import { cleanGeometry, subdivideSurface } from './bodyRefinement';
import { movingWipers } from './wipers';
import { mirrorHead, stalk } from './mirrors';
import { print, rangiePlate, rangieColors as C } from './rangiePaint';
import { addRangieGear } from './rangieGear';
import { addRangieInterior } from './rangieInterior';
export { buildRangiePlank, buildRangieWheel } from './rangieGear';

// The early-1980s two-door Range Rover. Axes as in the game: x across, y up from the body
// origin 0.12 m above the parked hubs (the ground is 0.495 m below it on 205 R16 tyres), z
// backwards, so the nose is at -z. Heights and lengths below were read off the side and
// three-quarter photographs, scaled by the 2.54 m wheelbase and the 0.75 m tyre, and checked
// against the published 4,470 × 1,780 × 1,780 mm.
// Photographs and dimensions: reference/vehicles/range-rover-two-door/SOURCES.md.
export const AXLE = 1.27;
/** Face of the grille panel between the lamps; the bonnet lip stands 10 mm ahead of it. */
export const NOSE = -2.03;
/** The lower tailgate's face. */
export const TAIL = 2.27;
/** Half the 1.78 m width, over the wheel-arch lips. */
export const HW = 0.89;
/** Half-width of the sides between the waist crease and the sills. */
const WS = 0.86;
/** The waist crease: the bonnet's shut line along the wings, the tops of the lamps. */
export const WAIST = 0.515;
/** Top of the doors, where the glass starts. */
export const BELT = 0.708;
/** Top of the side glass, under the roof's black rails. */
export const ROOF_EDGE = 1.205;
/** Top of the roof down its middle (1.78 m off the ground). */
export const ROOF = 1.285;
const DOOR_LOW = 0.105;
const SILL = 0.045;
/** Where the sides start to tuck under towards the sills. */
const LC = 0.2;
export const FRONT_DOOR = -0.6;
/** Rear corners, nearly square in plan. */
const RC = 0.07;
/** Side skins run this far round into the rear corners so their ends stay hidden. */
const REAR = TAIL - RC + 0.012;
const TUCK = 0.12;

/** Half-width of a leaning band of the body side: a + b·y + c·z. */
type Lean = readonly [number, number, number];
const K_U = (0.85 - WS) / (BELT - WAIST);
const K_G = (0.8 - 0.85) / (ROOF_EDGE - BELT);
const LEAN_M: Lean = [WS, 0, 0];
const LEAN_U: Lean = [WS - K_U * WAIST, K_U, 0];
const LEAN_G: Lean = [0.85 - K_G * BELT, K_G, 0];
const LEAN_L: Lean = [WS - TUCK * LC, TUCK, 0];
const half = (l: Lean, y: number) => l[0] + l[1] * y;

/** Half-width of the body side at a height. */
export function wAt(y: number): number {
  if (y >= BELT) return half(LEAN_G, y);
  if (y >= WAIST) return half(LEAN_U, y);
  if (y >= LC) return WS;
  return half(LEAN_L, y);
}

// The wheel openings: flat-topped with round corners, their legs splaying out to the sills,
// and a pressed lip 30 mm proud round each.
const FRONT_OPENING: Vtx[] = [
  [-1.86, 0.09],
  [-1.63, 0.39, 0.14],
  [-0.94, 0.39, 0.14],
  [-0.71, 0.09],
];
const FRONT_FLARE: Vtx[] = [
  [-1.91, 0.09],
  [-1.66, 0.425, 0.16],
  [-0.91, 0.425, 0.16],
  [-0.66, 0.09],
];
const REAR_OPENING: Vtx[] = [
  [0.69, 0.09],
  [0.92, 0.39, 0.14],
  [1.61, 0.39, 0.14],
  [1.84, 0.09],
];
const REAR_FLARE: Vtx[] = [
  [0.64, 0.09],
  [0.89, 0.425, 0.16],
  [1.64, 0.425, 0.16],
  [1.89, 0.09],
];
/** Where a straight leg (from point i to j) of an arch outline crosses height y. */
const legAt = (chain: Vtx[], i: number, j: number, y: number) => {
  const [z0, y0] = chain[i],
    [z1, y1] = chain[j];
  return z0 + ((y - y0) / (y1 - y0)) * (z1 - z0);
};
const FRONT_LC = legAt(FRONT_FLARE, 2, 3, LC);
const FRONT_LOW = legAt(FRONT_FLARE, 2, 3, DOOR_LOW);
const REAR_LC = legAt(REAR_FLARE, 0, 1, LC);
const REAR_LOW = legAt(REAR_FLARE, 0, 1, DOOR_LOW);
const REAR_RLC = legAt(REAR_FLARE, 2, 3, LC);
const REAR_RLOW = legAt(REAR_FLARE, 2, 3, DOOR_LOW);

// The two side windows (z, y): the long door glass up the raked A-pillar, and the fixed
// quarter glass behind the thin B-pillar, ending at the broad black D-pillar.
const A_LOW = { z: FRONT_DOOR, y: BELT };
const A_TOP = { z: -0.29, y: ROOF_EDGE };
const DOOR_WINDOW: Vtx[] = [
  [-0.555, BELT + 0.018, 0.012],
  [-0.255, ROOF_EDGE - 0.02, 0.03],
  [0.545, ROOF_EDGE - 0.02, 0.03],
  [0.545, BELT + 0.018, 0.012],
];
const QUARTER_WINDOW: Vtx[] = [
  [0.625, BELT + 0.018, 0.012],
  [0.625, ROOF_EDGE - 0.02, 0.03],
  [1.97, ROOF_EDGE - 0.02, 0.03],
  [1.97, BELT + 0.018, 0.012],
];
/** Shut line between the door and the quarter panel. */
const B_SHUT = 0.585;

/** Move each vertex across to a leaning band (side skins are extruded upright first). */
function lean(g: THREE.BufferGeometry, side: number, l: Lean, ref: number): THREE.BufferGeometry {
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    p.setX(i, p.getX(i) + side * (half(l, p.getY(i)) - ref));
    const nx = n.getX(i);
    v.set(nx, n.getY(i) - side * l[1] * nx, n.getZ(i)).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}

/** A thin side skin in a side-view outline, its outer face on the leaning band `l`. */
function skin(
  b: VehicleBuilder,
  side: number,
  outline: Vtx[],
  holes: Vtx[][],
  l: Lean,
  zone: number,
  color = C.paint,
  slot: number = M.Paint,
  t = 0.035,
  bevel = 0.008,
): void {
  const ref = l[0] + l[1] * 0.6;
  extrudeX(
    b,
    sideShape(outline, holes),
    side > 0 ? ref - t : -ref,
    side > 0 ? ref : -ref + t,
    color,
    slot,
    zone,
    bevel,
    [],
    3,
    0.8,
    (g) => lean(g, side, l, ref),
  );
}

/** Side glass a little inside the skin, in an outline grown so its edge hides in the frame. */
function sideGlass(b: VehicleBuilder, side: number, verts: Vtx[], l: Lean): void {
  const g = new THREE.ShapeGeometry(
    new THREE.Shape(rounded(inset(verts, -0.012)).map((p) => new THREE.Vector2(-side * p.x, p.y))),
  );
  g.rotateY((side * Math.PI) / 2);
  lean(g, side, l, 0.014);
  b.slot = M.Glass;
  b.tag = Z.Glass;
  b.geometry(g, C.glass);
}

/**
 * A dark shut line laid on the body side through the points (z, y), split where the side
 * changes its lean so it never sinks into the panel or stands off it.
 */
function seam(b: VehicleBuilder, side: number, pts: [number, number][], r = 0.003): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [z0, y0] = pts[i],
      [z1, y1] = pts[i + 1];
    const cuts = [LC, WAIST, BELT]
      .filter((y) => (y - y0) * (y - y1) < 0)
      .map((y) => (y - y0) / (y1 - y0))
      .sort((a, c) => a - c);
    const ts = [0, ...cuts, 1];
    for (let k = 0; k + 1 < ts.length; k++) {
      const at = (t: number) => {
        const z = z0 + (z1 - z0) * t,
          y = y0 + (y1 - y0) * t;
        return { x: side * (wAt(y) + 0.0008), y, z };
      };
      b.rod(at(ts[k]), at(ts[k + 1]), r, C.rubber, M.Rubber, Z.Sides);
    }
  }
}

/** A rod along the body side (a crease or a rubber strip), standing proud by `proud`. */
function ridge(
  b: VehicleBuilder,
  side: number,
  z0: number,
  y0: number,
  z1: number,
  y1: number,
  r: number,
  color: THREE.Color,
  slot: number = M.Paint,
  proud = 0.004,
): void {
  b.rod(
    { x: side * (wAt(y0 + 0.001) - r + proud), y: y0, z: z0 },
    { x: side * (wAt(y1 + 0.001) - r + proud), y: y1, z: z1 },
    r,
    color,
    slot as typeof b.slot,
    Z.Sides,
  );
}

/** A box placed along a line from a to b, its depth facing `out` (a beam or a pillar). */
function beam(
  b: VehicleBuilder,
  a: THREE.Vector3,
  c: THREE.Vector3,
  w: number,
  d: number,
  out: THREE.Vector3,
  color: THREE.Color,
  slot: number,
  zone: number,
  radius = 0.015,
): void {
  const y = c.clone().sub(a);
  const len = y.length();
  y.normalize();
  const z = out
    .clone()
    .sub(y.clone().multiplyScalar(out.dot(y)))
    .normalize();
  const x = new THREE.Vector3().crossVectors(y, z);
  const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a.clone().add(c).multiplyScalar(0.5));
  b.slot = slot as typeof b.slot;
  b.tag = zone;
  b.push(m);
  b.geometry(new RoundedBoxGeometry(w, len, d, 2, Math.min(radius, w / 2, d / 2)), color);
  b.pop();
}

/** The bonnet's flat top along the middle, from the lip over the grille back to the scuttle. */
const SCUTTLE = -0.66;
const BONNET: [number, number][] = [
  [NOSE + 0.025, 0.548],
  [-1.5, 0.56],
  [-1.0, 0.578],
  [SCUTTLE, 0.6],
];
function bonnetAt(z: number): number {
  for (let i = 0; i + 1 < BONNET.length; i++) {
    const [z0, y0] = BONNET[i],
      [z1, y1] = BONNET[i + 1];
    if (z <= z1) return y0 + ((y1 - y0) * (Math.max(z, z0) - z0)) / (z1 - z0);
  }
  return BONNET[BONNET.length - 1][1];
}
/** The castellated rails along both edges of the bonnet. */
const RAIL_IN = 0.79;
const RAIL_OUT = 0.853;
const RAIL_UP = 0.034;

function frontClip(b: VehicleBuilder): void {
  // Below the waist crease: the front wings and the panel under the grille, one upright block
  // round the engine, cut through by the front wheel openings and tucked under at the sills.
  extrudeX(
    b,
    sideShape([
      [NOSE + 0.035, 0.14],
      [NOSE + 0.035, WAIST],
      [FRONT_DOOR, WAIST],
      [FRONT_DOOR, DOOR_LOW],
      [FRONT_OPENING[3][0], DOOR_LOW],
      FRONT_OPENING[2],
      FRONT_OPENING[1],
      [FRONT_OPENING[0][0], DOOR_LOW],
      [NOSE + 0.1, DOOR_LOW],
    ]),
    -WS,
    WS,
    C.paint,
    M.Paint,
    Z.Front,
    0.03,
    [[-AXLE, -0.12]],
    3,
    1,
    (g) => {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const x = p.getX(i) - WS + 0.03;
        p.setX(i, x - Math.sign(x) * TUCK * Math.max(0, LC - y) + WS - 0.03);
      }
      return toCreasedNormals(g, Math.PI / 5);
    },
  );
  // The clamshell bonnet above the crease: a shallow slab from its lip over the grille back to
  // the scuttle, with the wing tops as its sides.
  const bevel = 0.025;
  extrudeX(
    b,
    sideShape([
      [NOSE - 0.01, WAIST - 0.004],
      [NOSE - 0.01, 0.53, 0.006],
      [NOSE + 0.01, 0.546, 0.02],
      ...BONNET.slice(1, -1).map(([z, y]): Vtx => [z, y, 0.1]),
      [SCUTTLE, 0.6],
      [SCUTTLE, WAIST - 0.004],
    ]),
    -WS + 0.002,
    WS - 0.002,
    C.paint,
    M.Paint,
    Z.Front,
    bevel,
    [],
    3,
    0.6,
    (g) => {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const s = half(LEAN_U, Math.max(WAIST, p.getY(i))) / WS;
        p.setX(i, (p.getX(i) - WS + 0.002 + bevel) * s + WS - 0.002 - bevel);
      }
      return toCreasedNormals(g, Math.PI / 5);
    },
  );
  // The castellations: a raised rail along each edge of the bonnet.
  for (const side of [-1, 1]) {
    const top: Vtx[] = [];
    for (let z = NOSE + 0.03; z < SCUTTLE - 0.02; z += 0.25) top.push([z, bonnetAt(z) + RAIL_UP, 0.012]);
    top.push([SCUTTLE - 0.02, bonnetAt(SCUTTLE) + RAIL_UP, 0.012]);
    extrudeX(
      b,
      sideShape([
        ...top,
        [SCUTTLE - 0.02, bonnetAt(SCUTTLE) - 0.015],
        [NOSE + 0.03, bonnetAt(NOSE + 0.03) - 0.015],
      ]),
      side > 0 ? RAIL_IN : -RAIL_OUT,
      side > 0 ? RAIL_OUT : -RAIL_IN,
      C.paint,
      M.Paint,
      Z.Front,
      0.012,
      [],
      3,
      0.8,
    );
  }
  // The bonnet's shut line along the waist crease on each wing, and across the scuttle.
  for (const side of [-1, 1]) {
    b.rod(
      { x: side * (WS + 0.0008), y: WAIST, z: NOSE + 0.03 },
      { x: side * (WS + 0.0008), y: WAIST, z: FRONT_DOOR - 0.004 },
      0.003,
      C.rubber,
      M.Rubber,
      Z.Front,
    );
  }
  b.rod(
    { x: -0.78, y: bonnetAt(SCUTTLE) + 0.0015, z: SCUTTLE },
    { x: 0.78, y: bonnetAt(SCUTTLE) + 0.0015, z: SCUTTLE },
    0.0028,
    C.rubber,
    M.Rubber,
    Z.Front,
  );
  // Scuttle panel between the bonnet and the screen, with the fresh-air grille and the
  // bonnet's own intake grille to the right of centre.
  b.block(0, 0.612, -0.655, 1.66, 0.035, 0.05, C.paint, M.Paint, Z.Front, 0.01);
  b.block(0.1, 0.626, -0.655, 0.9, 0.006, 0.03, C.grille, M.Rubber, Z.Front);
  for (let i = 0; i < 18; i++)
    b.block(-0.33 + i * 0.05, 0.629, -0.655, 0.006, 0.004, 0.03, C.paint, M.Paint, Z.Front);
  b.block(0.28, bonnetAt(-0.95) + 0.012, -0.95, 0.42, 0.02, 0.1, C.paint, M.Paint, Z.Front, 0.008);
  b.block(0.28, bonnetAt(-0.95) + 0.023, -0.92, 0.34, 0.004, 0.04, C.grille, M.Rubber, Z.Front);

  // The black grille panel across the nose, holding the lamps, indicators and the slats.
  b.block(0, 0.31, NOSE + 0.02, 1.6, 0.34, 0.04, C.pillar, M.Rubber, Z.Front, 0.006);
  // Vertical slats between the lamps, in front of a dark recess.
  b.block(0, 0.315, NOSE - 0.002, 0.84, 0.3, 0.004, C.grille, M.Rubber, Z.Front);
  for (let i = 0; i < 23; i++)
    b.block(-0.396 + i * 0.036, 0.315, NOSE - 0.014, 0.012, 0.3, 0.023, C.bar, M.Paint, Z.Front, 0.004);
  for (const side of [-1, 1]) {
    const x = side * 0.56;
    // The round 7-inch lamps in their black square surrounds.
    b.block(x, 0.335, NOSE - 0.004, 0.26, 0.27, 0.01, C.pillar, M.Rubber, Z.Front, 0.006);
    roundHeadlamp(b, x, 0.335, NOSE - 0.006, 0.092, C.lamp, C.chrome, C.rubber);
    for (const y of [0.21, 0.457]) b.block(x, y, NOSE - 0.011, 0.218, 0.006, 0.006, C.bar, M.Metal, Z.Front);
    // Amber indicator over a clear park lamp outboard of each lamp.
    const ix = side * 0.725;
    b.block(ix, 0.355, NOSE - 0.01, 0.15, 0.22, 0.012, C.rubber, M.Rubber, Z.Front, 0.004);
    b.block(ix, 0.405, NOSE - 0.016, 0.138, 0.11, 0.012, C.amber, M.Amber, Z.Front, 0.004);
    b.block(ix, 0.29, NOSE - 0.016, 0.138, 0.08, 0.012, C.lamp, M.Headlamp, Z.Front, 0.004);
    for (let i = -3; i <= 3; i++) {
      const x = ix + i * 0.017;
      b.block(
        x,
        0.405,
        NOSE - 0.023,
        0.004,
        0.096,
        0.004,
        C.amber.clone().multiplyScalar(0.65),
        M.Amber,
        Z.Front,
      );
      b.block(x, 0.29, NOSE - 0.023, 0.004, 0.066, 0.004, C.argent, M.Headlamp, Z.Front);
    }
  }
  // The valance under the grille panel, and the black bumper blade with its wrapped ends.
  b.block(0, 0.12, NOSE + 0.03, 1.66, 0.06, 0.06, C.paint, M.Paint, Z.Front, 0.012);
  b.block(0, 0.08, NOSE - 0.06, 1.74, 0.1, 0.07, C.pillar, M.Rubber, Z.Front, 0.012);
  for (const side of [-1, 1])
    b.block(side * 0.865, 0.08, NOSE + 0.04, 0.05, 0.1, 0.22, C.pillar, M.Rubber, Z.Front, 0.012);
  // Rolled front edge of the clamshell. The letters face the car ahead.
  b.block(0, 0.503, NOSE - 0.001, 1.67, 0.062, 0.035, C.paint, M.Paint, Z.Front, 0.009);
  b.push()
    .translate(0, 0.504, NOSE - 0.02)
    .rotate(0, Math.PI, 0);
  print(b, 'name', 0, 0, 0, 0.578, 0.043, Z.Front);
  b.pop();
}

function windscreen(b: VehicleBuilder): void {
  // A flat screen leaning back about 30 degrees in a black rubber surround, between black
  // A-pillars, with the wipers parked along its foot.
  const base = new THREE.Vector3(0, 0.625, -0.645),
    top = new THREE.Vector3(0, 1.2, -0.305);
  const v = top.clone().sub(base);
  const height = v.length();
  v.normalize();
  const u = new THREE.Vector3(1, 0, 0),
    w = new THREE.Vector3().crossVectors(u, v);
  const m = new THREE.Matrix4().makeBasis(u, v, w).setPosition(base);
  const pane: Vtx[] = [
    [-0.79, 0, 0.03],
    [0.79, 0, 0.03],
    [0.76, height, 0.04],
    [-0.76, height, 0.04],
  ];
  b.push(m);
  b.slot = M.Glass;
  b.tag = Z.Glass;
  b.geometry(new THREE.ShapeGeometry(new THREE.Shape(rounded(pane))), C.glass);
  const surround = new THREE.Shape(rounded(inset(pane, -0.02)));
  surround.holes.push(new THREE.Path(rounded(inset(pane, 0.012))));
  extrudeZ(b, surround, -0.008, 0.008, C.rubber, M.Rubber, Z.Front, 0.003);
  for (const x of [-0.55, 0.1]) {
    b.block(x, 0.012, -0.016, 0.03, 0.03, 0.032, C.rubber, M.Rubber, Z.Front, 0.008);
    if (movingWipers) continue;
    b.rod({ x, y: 0.012, z: -0.025 }, { x: x + 0.345, y: 0.064, z: -0.025 }, 0.007, C.bar, M.Metal, Z.Front);
    b.rod(
      { x: x + 0.105, y: 0.042, z: -0.013 },
      { x: x + 0.585, y: 0.086, z: -0.013 },
      0.009,
      C.rubber,
      M.Rubber,
      Z.Front,
    );
  }
  b.pop();
  // The posts follow the windscreen all the way to the scuttle. Close the
  // triangular return from each post to the door and the raised wing top.
  for (const side of [-1, 1]) {
    const a = new THREE.Vector3(side * 0.818, 0.613, -0.64);
    const c = new THREE.Vector3(side * 0.773, 1.208, -0.286);
    beam(b, a, c, 0.072, 0.058, new THREE.Vector3(0, 0.5, -0.86), C.pillar, M.Rubber, Z.Front, 0.015);
    skin(
      b,
      side,
      [
        [SCUTTLE - 0.005, WAIST],
        [FRONT_DOOR + 0.003, WAIST],
        [FRONT_DOOR + 0.003, BELT],
        [SCUTTLE - 0.005, 0.621],
      ],
      [],
      LEAN_U,
      Z.Front,
      C.paint,
      M.Paint,
      0.076,
      0.004,
    );
  }
  b.block(0, 0.563, -0.615, 1.62, 0.119, 0.094, C.paint, M.Paint, Z.Front, 0.009);
}

function sides(b: VehicleBuilder): void {
  for (const side of [-1, 1]) {
    // The side between the waist crease and the tuck, cut round the rear wheel; the lower door
    // and quarter tucked in under it; the upper doors and quarter up to the belt; and the black
    // glasshouse leaning in to the roof.
    skin(
      b,
      side,
      [
        [FRONT_DOOR, LC],
        [REAR_LC, LC],
        ...REAR_FLARE.slice(1, 3),
        [REAR_RLC, LC],
        [REAR, LC],
        [REAR, WAIST],
        [FRONT_DOOR, WAIST],
      ],
      [],
      LEAN_M,
      Z.Sides,
    );
    skin(
      b,
      side,
      [
        [FRONT_LC, LC],
        [REAR_LC, LC],
        [REAR_LOW, DOOR_LOW],
        [FRONT_LOW, DOOR_LOW],
      ],
      [],
      LEAN_L,
      Z.Sides,
    );
    skin(
      b,
      side,
      [
        [REAR_RLC, LC],
        [REAR, LC],
        [REAR, DOOR_LOW],
        [REAR_RLOW, DOOR_LOW],
      ],
      [],
      LEAN_L,
      Z.Rear,
    );
    skin(
      b,
      side,
      [
        [FRONT_DOOR, WAIST],
        [REAR, WAIST],
        [REAR, BELT],
        [FRONT_DOOR, BELT],
      ],
      [],
      LEAN_U,
      Z.Sides,
    );
    skin(
      b,
      side,
      [
        [A_LOW.z, A_LOW.y],
        [REAR, BELT],
        [REAR, ROOF_EDGE],
        [A_TOP.z, A_TOP.y],
      ],
      [DOOR_WINDOW, QUARTER_WINDOW],
      LEAN_G,
      Z.Sides,
      C.pillar,
      M.Rubber,
    );
    for (const w of [DOOR_WINDOW, QUARTER_WINDOW]) {
      sideGlass(b, side, w, LEAN_G);
      skin(
        b,
        side,
        inset(w, -0.012),
        [w],
        [LEAN_G[0] + 0.0015, LEAN_G[1], LEAN_G[2]],
        Z.Sides,
        C.rubber,
        M.Rubber,
        0.006,
        0.002,
      );
    }
    // The door glass's divider, where its drop glass meets the fixed rear pane.
    b.rod(
      { x: side * (wAt(BELT + 0.014) - 0.006), y: BELT + 0.014, z: 0.23 },
      { x: side * (wAt(1.18) - 0.006), y: 1.191, z: 0.23 },
      0.008,
      C.rubber,
      M.Rubber,
      Z.Sides,
    );
    // The vent grille on the D-pillar.
    const vx = side * (wAt(0.98) + 0.001);
    b.block(vx, 0.98, 2.09, 0.008, 0.1, 0.08, C.grille, M.Rubber, Z.Rear, 0.004);
    for (let i = 0; i < 5; i++)
      b.block(vx + side * 0.004, 0.945 + i * 0.018, 2.09, 0.006, 0.005, 0.07, C.pillar, M.Rubber, Z.Rear);

    // Pressed lips round both wheel openings, a little proud of the side.
    for (const [outer, opening] of [
      [FRONT_FLARE, FRONT_OPENING],
      [REAR_FLARE, REAR_OPENING],
    ]) {
      const x0 = side > 0 ? WS - 0.03 : -HW,
        x1 = side > 0 ? HW : -WS + 0.03;
      extrudeX(
        b,
        sideShape([...outer, ...[...opening].reverse()]),
        x0,
        x1,
        C.paint,
        M.Paint,
        outer === FRONT_FLARE ? Z.Front : Z.Sides,
        0.012,
        [],
        3,
        0.8,
        (g) => {
          const p = g.getAttribute('position');
          for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) - side * TUCK * Math.max(0, LC - p.getY(i)));
          return toCreasedNormals(g, Math.PI / 5);
        },
      );
    }

    // The waist crease along the doors and quarter, stopping short of the shut lines, and the
    // black rubbing strip along the sill.
    for (const [z0, z1] of [
      [FRONT_DOOR + 0.004, B_SHUT - 0.004],
      [B_SHUT + 0.004, REAR - 0.012],
    ])
      ridge(b, side, z0, WAIST, z1, WAIST, 0.009, C.paint);
    ridge(
      b,
      side,
      FRONT_LOW + 0.04,
      DOOR_LOW + 0.03,
      REAR_LOW - 0.04,
      DOOR_LOW + 0.03,
      0.012,
      C.pillar,
      M.Rubber,
      0.006,
    );
    // Rubber seals under the glass.
    for (const [z0, z1] of [
      [-0.55, 0.54],
      [0.63, 1.96],
    ])
      ridge(b, side, z0, BELT + 0.006, z1, BELT + 0.006, 0.008, C.rubber, M.Rubber, 0.003);

    // Shut lines: the door, the quarter panel's front edge, and the fuel flap on the right.
    seam(b, side, [
      [FRONT_DOOR, DOOR_LOW + 0.004],
      [FRONT_DOOR, BELT - 0.004],
    ]);
    seam(b, side, [
      [B_SHUT, DOOR_LOW + 0.004],
      [B_SHUT, BELT - 0.004],
    ]);
    if (side > 0)
      seam(b, side, [
        [1.3, 0.56],
        [1.44, 0.56],
        [1.44, 0.68],
        [1.3, 0.68],
        [1.3, 0.56],
      ]);

    // Black paddle in a pressed chrome surround, push button and key barrel.
    const latch = wAt(0.578);
    b.block(side * (latch + 0.003), 0.578, 0.442, 0.013, 0.05, 0.177, C.chrome, M.Metal, Z.Sides, 0.006);
    b.block(side * (latch + 0.011), 0.578, 0.431, 0.012, 0.033, 0.126, C.rubber, M.Rubber, Z.Sides, 0.006);
    b.block(side * (latch + 0.018), 0.586, 0.431, 0.013, 0.012, 0.121, C.argent, M.Metal, Z.Sides, 0.004);
    b.rod(
      { x: side * latch, y: 0.577, z: 0.511 },
      { x: side * (latch + 0.016), y: 0.577, z: 0.511 },
      0.011,
      C.bar,
      M.Metal,
      Z.Sides,
    );
    // Enamel wing badge set into the raised edge of the bonnet.
    b.push()
      .translate(side * 0.854, 0.548, -0.948)
      .rotate(0, (side * Math.PI) / 2, 0);
    b.block(0, 0, 0, 0.173, 0.034, 0.011, C.chrome, M.Metal, Z.Front, 0.004);
    print(b, 'wing', 0, 0, 0.0065, 0.165, 0.029, Z.Front);
    b.pop();
    // Narrow coach line follows the waist crease and breaks at the door seams.
    for (const [z0, z1] of [
      [-1.98, -0.607],
      [-0.593, 0.578],
      [0.592, REAR - 0.018],
    ]) {
      b.block(side * 0.861, 0.486, (z0 + z1) / 2, 0.004, 0.009, z1 - z0, C.roof, M.Paint, Z.Sides);
      b.block(side * 0.861, 0.472, (z0 + z1) / 2, 0.004, 0.003, z1 - z0, C.argent, M.Paint, Z.Sides);
    }

    // Door-mounted mirror on a short arm.
    const mx = wAt(0.666);
    b.block(side * (mx + 0.008), 0.664, -0.48, 0.018, 0.06, 0.08, C.rubber, M.Rubber, Z.Sides, 0.008);
    stalk(
      b,
      [
        { x: side * (mx + 0.015), y: 0.68, z: -0.47 },
        { x: side * (mx + 0.08), y: 0.78, z: -0.45 },
        { x: side * (mx + 0.11), y: 0.82, z: -0.43 },
      ],
      0.009,
      C.rubber,
    );
    mirrorHead(b, side, { x: side * (mx + 0.135), y: 0.87, z: -0.42 }, 0.175, 0.15, 0.053, C.rubber);

    // Painted sills under the doors, between the arches.
    b.block(
      side * 0.815,
      (SILL + DOOR_LOW + 0.01) / 2,
      (FRONT_LOW + REAR_LOW) / 2 + 0.03,
      0.04,
      DOOR_LOW + 0.01 - SILL,
      REAR_LOW - FRONT_LOW - 0.06,
      C.paint,
      M.Paint,
      Z.Sides,
      0.015,
    );
    // At opposite ends of the travel the axle tilts the tread inwards.
    // The front wells also need space for the turned shoulders at full lock.
    b.block(side * 0.296, 0.145, -AXLE, 0.02, 0.47, 1.0, C.well, M.Rubber, Z.Trim);
    b.block(side * 0.384, 0.28, AXLE, 0.02, 0.37, 1.15, C.well, M.Rubber, Z.Trim);
    extrudeX(
      b,
      // Its bottom ends at the flare's feet (0.09): at 0.03 and 0.05 they hung below the body as
      // dark wedges at each end of the opening (there before v2.16).
      sideShape([[0.7, 0.465], [1.84, 0.465], ...[...REAR_OPENING].reverse().slice(0, -1), [0.7, 0.09]]),
      side > 0 ? 0.374 : -0.83,
      side > 0 ? 0.83 : -0.374,
      C.well,
      M.Rubber,
      Z.Trim,
      0.01,
      [[AXLE, -0.12]],
    );
    // Mud flaps behind each wheel.
    for (const [z, top] of [
      [-0.74, 0.155],
      [1.86, 0.155],
    ]) {
      b.block(side * 0.74, top - 0.204, z, 0.226, 0.408, 0.016, C.rubber, M.Rubber, Z.Trim, 0.004);
      b.block(side * 0.74, top - 0.012, z, 0.235, 0.04, 0.037, C.bar, M.Metal, Z.Trim, 0.005);
      for (let i = -2; i <= 2; i++)
        b.block(
          side * 0.74 + i * 0.037,
          top - 0.353,
          z + 0.008,
          0.006,
          0.076,
          0.006,
          C.well,
          M.Rubber,
          Z.Trim,
        );
    }
  }
}

/** Part of an upright cylinder round a rear corner, leaning in with its band of the side. */
function rearCorner(
  b: VehicleBuilder,
  side: number,
  y0: number,
  y1: number,
  l: Lean,
  r: number,
  color: THREE.Color,
  slot: number,
  zone: number,
  from = 0,
  to = 1,
  inside = false,
): void {
  const z = TAIL - RC;
  const w0 = half(l, y0),
    w1 = half(l, y1);
  const g = new THREE.CylinderGeometry(
    r,
    r,
    y1 - y0,
    12,
    1,
    true,
    side > 0 ? (from * Math.PI) / 2 : -(to * Math.PI) / 2,
    ((to - from) * Math.PI) / 2,
  );
  g.translate(0, (y1 - y0) / 2, 0);
  // An inside face: each triangle turned round, and its normal, so it faces into the body.
  let geometry: THREE.BufferGeometry = g;
  if (inside) {
    geometry = g.toNonIndexed();
    const p = geometry.getAttribute('position'),
      n = geometry.getAttribute('normal');
    for (let i = 0; i < p.count; i += 3)
      for (const a of [p, n]) {
        const x = a.getX(i + 1),
          y = a.getY(i + 1),
          zz = a.getZ(i + 1);
        a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2));
        a.setXYZ(i + 2, x, y, zz);
      }
    for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  }
  const k = (w1 - w0) / (y1 - y0);
  const m = new THREE.Matrix4().set(1, side * k, 0, side * (w0 - RC), 0, 1, 0, y0, 0, 0, 1, z, 0, 0, 0, 1);
  b.slot = slot as typeof b.slot;
  b.tag = zone;
  b.push(m);
  b.geometry(geometry, color);
  b.pop();
}

/** Half-width of the tailgate opening: the corner pillars with the lamps stay 150 mm wide. */
const GATE_X = 0.65;
/** Bottom of the lower tailgate; the black valance runs under it. */
const GATE_LOW = 0.17;

function rear(b: VehicleBuilder): void {
  // Rear corners, band by band, and the flat rear face: the lower tailgate between the lamp
  // pillars, and the upper tailgate's glass between the black D-pillars.
  const bands: [number, number, Lean, THREE.Color, number][] = [
    [DOOR_LOW, LC, LEAN_L, C.paint, M.Paint],
    [LC, WAIST, LEAN_M, C.paint, M.Paint],
    [WAIST, BELT, LEAN_U, C.paint, M.Paint],
    [BELT, ROOF_EDGE, LEAN_G, C.pillar, M.Rubber],
  ];
  for (const side of [-1, 1])
    for (const [y0, y1, l, color, slot] of bands) {
      rearCorner(b, side, y0, y1, l, RC, color, slot, Z.Rear);
      // The corner's inside face: the curved panel shows only from outside, so the sky showed
      // through each rear corner from inside (there before v2.16).
      const inner = y0 >= BELT ? C.pillar : C.trim;
      rearCorner(b, side, y0, y1, l, RC - 0.012, inner, M.Rubber, Z.Trim, 0, 1, true);
    }
  const edge = (y: number) => wAt(y + 0.0001) - RC + 0.012;
  const lower: Vtx[] = [
    [edge(DOOR_LOW), DOOR_LOW],
    [edge(WAIST), WAIST],
    [edge(BELT), BELT],
    [-edge(BELT), BELT],
    [-edge(WAIST), WAIST],
    [-edge(DOOR_LOW), DOOR_LOW],
  ];
  extrudeZ(b, new THREE.Shape(rounded(lower)), TAIL - 0.035, TAIL, C.paint, M.Paint, Z.Rear, 0.008);
  // The black upper band with the rear glass in it.
  const upper = new THREE.Shape(
    rounded([
      [edge(BELT), BELT],
      [edge(ROOF_EDGE), ROOF_EDGE],
      [-edge(ROOF_EDGE), ROOF_EDGE],
      [-edge(BELT), BELT],
    ]),
  );
  const glass: Vtx[] = [
    [-0.7, BELT + 0.03, 0.04],
    [0.7, BELT + 0.03, 0.04],
    [0.68, ROOF_EDGE - 0.025, 0.04],
    [-0.68, ROOF_EDGE - 0.025, 0.04],
  ];
  upper.holes.push(new THREE.Path(rounded(glass)));
  extrudeZ(b, upper, TAIL - 0.06, TAIL - 0.025, C.pillar, M.Rubber, Z.Rear, 0.006);
  {
    const g = new THREE.ShapeGeometry(new THREE.Shape(rounded(inset(glass, -0.012))));
    b.slot = M.Glass;
    b.tag = Z.Glass;
    b.push().translate(0, 0, TAIL - 0.04);
    b.geometry(g, C.glass);
    b.pop();
    const seal = new THREE.Shape(rounded(inset(glass, -0.014)));
    seal.holes.push(new THREE.Path(rounded(glass)));
    extrudeZ(b, seal, TAIL - 0.03, TAIL - 0.024, C.rubber, M.Rubber, Z.Rear, 0.001);
    // The upper tailgate's hinge rail under the roof, and its wiper.
    b.block(0, ROOF_EDGE - 0.006, TAIL - 0.02, 1.5, 0.02, 0.03, C.pillar, M.Rubber, Z.Rear, 0.006);
    // Spindle through the top rail, hinged arm and a sprung blade on the pane.
    b.rod(
      { x: -0.07, y: 1.19, z: TAIL - 0.04 },
      { x: -0.07, y: 1.19, z: TAIL + 0.008 },
      0.022,
      C.rubber,
      M.Rubber,
      Z.Rear,
    );
    b.rod(
      { x: -0.07, y: 1.19, z: TAIL },
      { x: 0.268, y: 0.89, z: TAIL - 0.014 },
      0.01,
      C.bar,
      M.Metal,
      Z.Rear,
    );
    b.rod(
      { x: 0.268, y: 0.89, z: TAIL - 0.014 },
      { x: 0.268, y: 0.89, z: TAIL - 0.033 },
      0.014,
      C.bar,
      M.Metal,
      Z.Rear,
    );
    b.rod(
      { x: 0.069, y: 0.975, z: TAIL - 0.031 },
      { x: 0.467, y: 0.805, z: TAIL - 0.031 },
      0.009,
      C.rubber,
      M.Rubber,
      Z.Rear,
    );
    for (const x of [-0.48, 0.48]) {
      b.block(x, 1.184, TAIL - 0.01, 0.102, 0.047, 0.038, C.bar, M.Metal, Z.Rear, 0.007);
      b.block(x, 0.204, TAIL + 0.01, 0.123, 0.046, 0.025, C.bar, M.Metal, Z.Rear, 0.006);
      b.rod(
        { x: x - 0.066, y: 0.207, z: TAIL + 0.024 },
        { x: x + 0.066, y: 0.207, z: TAIL + 0.024 },
        0.012,
        C.steel,
        M.Metal,
        Z.Rear,
      );
    }
  }
  // Shut lines round the lower tailgate.
  const line = (x0: number, y0: number, x1: number, y1: number) =>
    b.rod(
      { x: x0, y: y0, z: TAIL + 0.0008 },
      { x: x1, y: y1, z: TAIL + 0.0008 },
      0.003,
      C.rubber,
      M.Rubber,
      Z.Rear,
    );
  for (const side of [-1, 1]) line(side * GATE_X, GATE_LOW, side * GATE_X, BELT - 0.004);
  line(-GATE_X, GATE_LOW, GATE_X, GATE_LOW);
  line(-GATE_X, BELT - 0.004, GATE_X, BELT - 0.004);
  // The black valance under the tailgate, and the bumper blade with its wrapped ends.
  b.block(
    0,
    (GATE_LOW + DOOR_LOW) / 2 + 0.002,
    TAIL + 0.004,
    2 * GATE_X + 0.2,
    GATE_LOW - DOOR_LOW,
    0.012,
    C.pillar,
    M.Rubber,
    Z.Rear,
  );
  b.block(0, 0.075, TAIL + 0.05, 1.74, 0.1, 0.07, C.pillar, M.Rubber, Z.Rear, 0.012);
  for (const side of [-1, 1])
    b.block(side * 0.865, 0.075, TAIL - 0.05, 0.05, 0.1, 0.22, C.pillar, M.Rubber, Z.Rear, 0.012);
  for (const side of [-1, 1]) {
    // Tall tail lamps on the corner pillars: amber over clear over red, in a black frame.
    const lx = side * (GATE_X + 0.085);
    b.block(lx, 0.4, TAIL - 0.008, 0.137, 0.473, 0.048, C.rubber, M.Rubber, Z.Rear, 0.004);
    for (const [y0, y1, color, slot] of [
      [0.5, 0.625, C.amber, M.Amber],
      [0.4, 0.5, C.lamp, M.Lamp],
      [0.175, 0.4, C.red, M.Red],
    ] as const) {
      const y = (y0 + y1) / 2;
      b.block(lx, y, TAIL + 0.021, 0.121, y1 - y0 - 0.006, 0.022, color, slot, Z.Rear, 0.007);
      const ridge = color.clone().multiplyScalar(0.7);
      for (let k = y0 + 0.016; k < y1 - 0.009; k += 0.016)
        b.block(lx, k, TAIL + 0.032, 0.108, 0.004, 0.003, ridge, slot, Z.Rear);
    }
    b.block(side * 0.66, 0.079, TAIL + 0.076, 0.157, 0.079, 0.054, C.rubber, M.Rubber, Z.Rear, 0.012);
    b.block(side * 0.66, 0.079, TAIL + 0.105, 0.107, 0.033, 0.008, C.red, M.Red, Z.Rear, 0.003);
  }
  // Split tailgate with a full-width fold, latch, recessed plate and lamp housings.
  b.block(0, WAIST, TAIL, 1.38, 0.032, 0.017, C.paint, M.Paint, Z.Rear, 0.008);
  print(b, 'name', 0, 0.622, TAIL + 0.003, 0.89, 0.063, Z.Rear);
  b.block(0, 0.498, TAIL + 0.019, 0.238, 0.054, 0.046, C.pillar, M.Rubber, Z.Rear, 0.008);
  b.block(0, 0.506, TAIL + 0.041, 0.169, 0.016, 0.012, C.chrome, M.Metal, Z.Rear, 0.004);
  b.block(0, 0.366, TAIL + 0.006, 0.476, 0.167, 0.017, C.pillar, M.Rubber, Z.Rear, 0.007);
  rangiePlate(b, 0, 0.366, TAIL + 0.022, 1);
  for (const side of [-1, 1])
    b.block(side * 0.213, 0.367, TAIL + 0.025, 0.034, 0.092, 0.043, C.bar, M.Metal, Z.Rear, 0.008);
  b.block(0.542, 0.304, TAIL + 0.004, 0.155, 0.059, 0.01, C.chrome, M.Metal, Z.Rear, 0.004);
  print(b, 'engine', 0.542, 0.304, TAIL + 0.01, 0.148, 0.053, Z.Rear);
}

/** Plan outline (x, -z) with rounded corners, for the roof. */
function plan(front: number, back: number, w: number, rf: number, rr: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w + rf, -front);
  s.lineTo(w - rf, -front);
  s.quadraticCurveTo(w, -front, w, -front - rf);
  s.lineTo(w, -back + rr);
  s.absarc(w - rr, -back + rr, rr, 0, -Math.PI / 2, true);
  s.lineTo(-w + rr, -back);
  s.absarc(-w + rr, -back + rr, rr, -Math.PI / 2, -Math.PI, true);
  s.lineTo(-w, -front - rf);
  s.quadraticCurveTo(-w, -front, -w + rf, -front);
  return s;
}

function roof(b: VehicleBuilder): void {
  // The flat roof, crowned 40 mm down the middle, from over the screen to the lip over the
  // rear glass, sitting on the black glasshouse so it looks to float.
  const y0 = 1.2,
    y1 = ROOF - 0.04,
    bevel = 0.025;
  const w = wAt(ROOF_EDGE) + 0.012;
  const raw = new THREE.ExtrudeGeometry(plan(-0.33, TAIL + 0.01, w, 0.1, RC + 0.012), {
    depth: y1 - y0 - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelOffset: -bevel * 0.8,
    bevelSegments: 4,
    curveSegments: 8,
  });
  let g = toCreasedNormals(raw, Math.PI / 5);
  raw.dispose();
  g.rotateX(-Math.PI / 2);
  g = subdivideSurface(g, () => true, 1);
  const pos = g.getAttribute('position'),
    norm = g.getAttribute('normal');
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      t = THREE.MathUtils.clamp((pos.getY(i) + bevel) / (y1 - y0), 0, 1);
    pos.setY(i, pos.getY(i) + t * 0.04 * Math.max(0, 1 - (x / w) ** 2));
    n.set(norm.getX(i) + ((t * 0.08 * x) / (w * w)) * norm.getY(i), norm.getY(i), norm.getZ(i)).normalize();
    norm.setXYZ(i, n.x, n.y, n.z);
  }
  b.slot = M.Paint;
  b.tag = Z.Roof;
  b.push().translate(0, y0 + bevel, 0);
  b.geometry(g, C.roof);
  b.pop();
  // Black rails along both sides of the roof, over the glasshouse.
  for (const side of [-1, 1]) {
    const x = side * (w + 0.004);
    b.block(
      x,
      1.212,
      (A_TOP.z + TAIL - RC) / 2,
      0.02,
      0.028,
      TAIL - RC - A_TOP.z,
      C.pillar,
      M.Rubber,
      Z.Roof,
      0.006,
    );
  }
}

/** The two-door Range Rover with its bull bar, gutter rack, second spare and cabin. */
export function buildRangieBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  frontClip(b);
  windscreen(b);
  sides(b);
  rear(b);
  roof(b);
  addRangieInterior(b);
  addRangieGear(b, tuning, wheel);
  // Split the bonnet's broad top so dents and dirt have points to work with.
  return cleanGeometry(
    subdivideSurface(b.build(), (c, n) => n.y > 0.9 && c.z < SCUTTLE && c.y > 0.5 && c.y < 0.62, 1),
  );
}
