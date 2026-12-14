import * as THREE from 'three';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { unimogColors } from './unimogPaint';
import { continuousTube, ROUND_BEND } from './bodyRefinement';
import { surface } from './unimogSurface';
import { TRAY } from './unimogLayout';
const { canvas, bar } = unimogColors,
  edge = canvas.clone().multiplyScalar(0.65);
/** The tilt sits on the tray's dropsides, just inside its ends (unimogLayout.ts). */
const FRONT = TRAY.front + 0.03,
  BACK = TRAY.back - 0.03,
  HALF = 1.16,
  TOP = 2.26,
  HEM = TRAY.top - 0.04;
export const TILT_BOWS = Array.from({ length: 5 }, (_, i) => FRONT + 0.1 + (i * (BACK - FRONT - 0.2)) / 4);
export const BOARD_Z = (FRONT + BACK) / 2,
  BOARD_Y = 2.36;
export const BOARD_STRAPS = [TILT_BOWS[1], TILT_BOWS[3]];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export function tiltY(x: number, z: number): number {
  const u = Math.abs(x) / HALF;
  let sag = 0;
  for (let i = 0; i < TILT_BOWS.length - 1; i++)
    if (z >= TILT_BOWS[i] && z <= TILT_BOWS[i + 1]) {
      const t = (z - TILT_BOWS[i]) / (TILT_BOWS[i + 1] - TILT_BOWS[i]);
      sag = -0.034 * Math.sin(Math.PI * t) ** 2;
      break;
    }
  return TOP - 0.025 * u * u - 0.16 * u ** 8 + sag;
}
// Pull the sides in at the shoulders. Between bows the canvas hangs in shallow
// scallops, with diagonal creases running up from the lacing along the tray.
const SHOULDER = 1.085;
const SPAN = BACK - FRONT;
const BAY = TILT_BOWS[1] - TILT_BOWS[0];

function creaseDepth(z: number, t: number): number {
  const bay = (z - TILT_BOWS[0]) / BAY;
  const sag = z <= TILT_BOWS[0] || z >= TILT_BOWS[TILT_BOWS.length - 1] ? 0 : Math.sin(Math.PI * bay) ** 2;
  const crease = Math.sin(4 * Math.PI * bay + 4 * t) + 0.6 * Math.sin(7 * Math.PI * bay - 6 * t);
  return sag * Math.sin(Math.PI * t) * (0.026 * crease - 0.014);
}

function curtain(z: number, t: number, side: number): THREE.Vector3 {
  const fold = creaseDepth(z, t);
  const x = HALF - (HALF - SHOULDER) * t + fold;
  return v(side * x, HEM + t * (tiltY(HALF, z) - HEM), z);
}

export function addCargoCanvas(b: VehicleBuilder): void {
  const roofPoint = (u: number, z: number) => v(u * SHOULDER, tiltY(u * HALF, z), z);
  surface(
    b,
    16,
    40,
    (u, t) => roofPoint(2 * u - 1, FRONT + t * SPAN),
    v(0, 1, 0),
    canvas,
    M.Fabric,
    Z.Roof,
    0.008,
    (u, t, inside) => (inside ? 0.19 + 0.34 * t * t : 1.12 - 0.21 * Math.pow(2 * u - 1, 4)),
  );
  for (const side of [-1, 1]) {
    const outward = v(side, 0, 0);
    surface(
      b,
      40,
      8,
      (u, t) => curtain(FRONT + u * SPAN, t, side),
      outward,
      canvas,
      M.Fabric,
      Z.Sides,
      0.008,
      (u, t, inside) => {
        if (inside) return 0.18 + 0.43 * u * u;
        const depth = creaseDepth(FRONT + u * SPAN, t);
        return 0.78 + 0.24 * t + depth * 5;
      },
    );
    // Doubled hem and reinforcement tapes over each bow.
    b.block(side * (HALF + 0.002), HEM + 0.024, BOARD_Z, 0.012, 0.048, SPAN, edge, M.Fabric, Z.Sides);
    for (const z of TILT_BOWS) {
      surface(
        b,
        1,
        8,
        (u, t) => curtain(z + (u - 0.5) * 0.046, t, side).addScaledVector(outward, 0.007),
        outward,
        edge,
        M.Fabric,
        Z.Sides,
      );
      const x = side * (HALF + 0.01);
      b.block(x, HEM + 0.045, z, 0.014, 0.09, 0.082, edge, M.Fabric, Z.Sides);
    }
    // Tension the cover down to cleats below the top rail. Keep the laces
    // behind the carrier and leave the rack sockets clear.
    for (let i = 0; i < 9; i++) {
      const z = FRONT + 0.17 + i * 0.44;
      if (BOARD_STRAPS.some((s) => Math.abs(s - z) < 0.12)) continue;
      const x = side * (HALF + 0.011);
      b.block(x, HEM + 0.023, z, 0.012, 0.024, 0.04, bar, M.Metal, Z.Sides);
      b.block(side * (TRAY.side + 0.011), HEM - 0.06, z, 0.03, 0.022, 0.086, bar, M.Metal, Z.Sides);
      for (const d of [-0.037, 0.037])
        b.rod(v(x, HEM + 0.023, z), v(side * 1.175, HEM - 0.06, z + d), 0.005, edge, M.Fabric, Z.Sides);
    }
  }

  // Closed headboard. Use the same edge vertices as the roof and both sides.
  const end = (u: number, t: number, z: number) =>
    v(u * curtain(z, t, 1).x, HEM + t * (tiltY(u * HALF, z) - HEM), z);
  surface(
    b,
    16,
    8,
    (u, t) => end(2 * u - 1, t, FRONT),
    v(0, 0, -1),
    canvas,
    M.Fabric,
    Z.Sides,
    0.008,
    (u, t, inside) => (inside ? 0.14 : 1 - 0.22 * (2 * u - 1) ** 2 - 0.17 * (1 - t)),
  );

  // Roll the centre panel up and buckle it to the reinforced rear flap. Looking forward
  // from chase view you can see the empty tray and the five hoops inside.
  const opening = 0.9,
    sill = 1.99;
  const sillWidth = curtain(BACK, (sill - HEM) / (tiltY(HALF, BACK) - HEM), 1).x;
  for (const side of [-1, 1]) {
    surface(
      b,
      2,
      8,
      (u, t) => {
        const outer = HALF + t * (sillWidth - HALF);
        return v(side * (opening + (outer - opening) * u), HEM + t * (sill - HEM), BACK);
      },
      v(0, 0, 1),
      canvas,
      M.Fabric,
      Z.Rear,
      0.008,
    );
    b.block(side * opening, (sill + HEM) / 2, BACK, 0.04, sill - HEM, 0.025, edge, M.Fabric, Z.Rear);
    b.block(side * opening, HEM + 0.03, BACK + 0.018, 0.064, 0.06, 0.025, bar, M.Metal, Z.Rear);
  }
  surface(
    b,
    16,
    2,
    (u, t) => {
      const top = roofPoint(u * 2 - 1, BACK);
      return v((u * 2 - 1) * (sillWidth + t * (SHOULDER - sillWidth)), sill + t * (top.y - sill), BACK);
    },
    v(0, 0, 1),
    canvas,
    M.Fabric,
    Z.Rear,
    0.008,
  );
  const rollY = sill + 0.005,
    rollZ = BACK + 0.042;
  b.rod(v(-0.94, rollY, rollZ), v(0.94, rollY, rollZ), 0.082, canvas, M.Fabric, Z.Rear);
  b.rod(
    v(-0.94, rollY - 0.025, rollZ + 0.074),
    v(0.94, rollY - 0.025, rollZ + 0.074),
    0.009,
    edge,
    M.Fabric,
    Z.Rear,
  );
  for (const x of [-0.74, 0, 0.74]) {
    b.rod(v(x - 0.026, rollY, rollZ), v(x + 0.026, rollY, rollZ), 0.093, bar, M.Fabric, Z.Rear);
    b.block(x, rollY + 0.102, BACK + 0.014, 0.05, 0.135, 0.032, bar, M.Fabric, Z.Rear);
    b.block(x, rollY + 0.14, BACK + 0.033, 0.069, 0.04, 0.013, edge, M.Metal, Z.Rear);
  }
}
export function addCargoBows(b: VehicleBuilder): void {
  for (const z of TILT_BOWS) {
    const points = [v(-1.11, HEM + 0.04, z), v(-1.045, tiltY(HALF, z) - 0.04, z)];
    for (let i = 0; i <= 20; i++) {
      const x = (i / 10 - 1) * 1.035;
      points.push(v(x, tiltY((x * HALF) / SHOULDER, z) - 0.035, z));
    }
    points.push(v(1.045, tiltY(HALF, z) - 0.04, z), v(1.11, HEM + 0.04, z));
    continuousTube(b, points, 0.015, bar, Z.Trim, M.Metal, ROUND_BEND);
  }
}
/** The rack's posts stand outside the canvas, this far out from the middle; the side spare's inner face is clear of them. */
const RACK_POST_X = 1.193;
/** The bottom of the pockets on the dropsides' outer faces that the rack's posts drop into. */
const RACK_POCKET_Y = 0.95;
export function addBoardSupports(b: VehicleBuilder): void {
  // Two cross bars over the tilt, each on a post down each side outside the canvas into a
  // pocket bolted to the dropside's outer face, with a knee brace in each corner: the rack
  // stands on the steel tray, as the SASR truck's frame does (three-quarter-museum.jpg).
  // Until v2.48 the bars stood on short legs with their feet on the canvas.
  const X = RACK_POST_X,
    top = 2.32,
    foot = RACK_POCKET_Y;
  for (const z of BOARD_STRAPS) {
    b.block(0, top, z, 2 * X + 0.04, 0.03, 0.05, bar, M.Metal, Z.Roof, 0.004);
    for (const side of [-1, 1]) {
      b.block(
        side * X,
        (foot + 0.02 + top) / 2,
        z,
        0.036,
        top - foot - 0.02,
        0.036,
        bar,
        M.Metal,
        Z.Sides,
        0.004,
      );
      b.rod(v(side * X, top - 0.2, z), v(side * (X - 0.22), top - 0.012, z), 0.012, bar, M.Metal, Z.Roof);
      // The pocket: a channel round the post with a bolted flange on the dropside, and a pin.
      b.block(side * (TRAY.side + 0.0335), foot + 0.09, z, 0.063, 0.18, 0.09, bar, M.Metal, Z.Sides, 0.004);
      b.rod(
        v(side * (X - 0.04), foot + 0.14, z),
        v(side * (X + 0.015), foot + 0.14, z),
        0.006,
        bar,
        M.Metal,
        Z.Sides,
      );
    }
  }
  // Two rails join the cross bars into one frame. They were 1.62 m long and stopped 0.11 m short
  // of each bar, so each lay over the canvas held by nothing.
  const span = BOARD_STRAPS[1] - BOARD_STRAPS[0] + 0.05;
  for (const x of [-0.64, 0.64]) b.block(x, top, BOARD_Z, 0.035, 0.03, span, bar, M.Metal, Z.Roof, 0.004);
}
