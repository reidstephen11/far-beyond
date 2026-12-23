import * as T from 'three';
import * as S from './bigBroncoShape';
import { curve, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of a 1977 Ford F-150 with the short bed. Its cab, doors and the skin along its sides
 * are the ones Ford also used on the 1979 Bronco, so they come from bigBroncoShape.ts. The nose, wheel
 * openings, tray, mouldings and two-tone line were scaled off a square-on photograph with the
 * 117 in wheelbase, and checked against pictures of a second truck from the front, back and inside.
 * Side and front: https://barnfinds.com/factory-400-1977-ford-f150-ranger-xlt-4x4
 * All round, cab and tray: https://classiccars.com/listings/view/2087096/1977-ford-f150-for-sale-in-holland-michigan-49423
 *
 * These are the Bronco's own axes. The truck is drawn `OFFSET` from them, which puts the axles at
 * z ±1.486 and takes the body down to a 2.5 in lift.
 */
export const OFFSET = { y: -0.07, z: -0.16 };
export const AXLE = { front: -1.326, rear: 1.646 };

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ease = T.MathUtils.smoothstep;

export const { NOSE, SILL, CREASE, BELT, DOOR, DOOR_BACK, BONNET, CAB_BACK } = S;
/** The tray: the front of its sides, its tail at the crease, the top of its rails and its floor. */
export const TRAY = 0.668;
export const TAIL = 2.77;
export const RAIL = 0.925;
export const FLOOR = 0.47;
/** The body's lower edge behind the back wheels and ahead of the front ones. */
export const LOW = 0.17;

/** The skin narrows a little to the tail. */
const taper = through([
  [0.6, 1],
  [2.3, 0.998],
  [2.62, 0.988],
  [2.77, 0.97],
]);
export const width = (z: number) => (z < DOOR ? S.width(z) : S.width(0.6) * taper(z));

/** Height of the bonnet's edge, over a blunter nose than the Bronco's. */
const top = through([
  [-2.045, 0.768],
  [-2.0, 0.804],
  [-1.94, 0.846],
  [-1.85, 0.882],
  [-1.7, 0.913],
  [-1.45, 0.945],
  [-1.15, 0.978],
  [-0.86, 1.004],
  [-0.585, 1.016],
]);
const square = through([
  [-2.045, 14],
  [-1.7, 9],
  [-1.2, 8],
  [-0.86, 8],
  [-0.585, 12],
]);
/** Height of the bonnet, with its two pressed ridges and the fold down its middle. */
export function bonnet(x: number, z: number): number {
  const a = Math.abs(x),
    share = Math.min(1, a / width(z)),
    back = ease(z, -1.95, -1.5);
  const ridge = 0.014 * ease(0.52 - a, 0, 0.09) * back + 0.006 * (1 - ease(a, 0, 0.03)) * back;
  return CREASE + (top(z) - CREASE) * (1 - share ** square(z)) + ridge;
}
/** Half-width of the body at any height below the glass. */
export function sideAt(y: number, z: number): number {
  if (z >= DOOR) return S.sideAt(y, Math.min(z, 0.6)) * taper(z);
  if (y <= CREASE) return S.sideAt(y, z);
  return width(z) * Math.max(0, 1 - (y - CREASE) / (top(z) - CREASE)) ** (1 / square(z));
}
export const skin =
  (s: number, out = 0): Surface =>
  (z, y) =>
    v(s * (sideAt(y, z) + out), y, z);

// --- Nose -----------------------------------------------------------------------------------------

/** The bright surround: its top and bottom, and how far its foot sits behind its top. */
export const FACE = { top: 0.768, low: 0.372, half: 0.945, rake: 0.1 };
export const face =
  (s: number, out = 0): Surface =>
  (x, y) =>
    v(
      s * x,
      y,
      NOSE +
        0.055 * (Math.abs(x) / FACE.half) ** 6 +
        (FACE.rake * (FACE.top - y)) / (FACE.top - FACE.low) -
        out,
    );
/** The surround's top edge follows the front of the bonnet. */
export const brow = (x: number) =>
  CREASE + (FACE.top - CREASE) * (1 - Math.min(1, Math.abs(x) / FACE.half) ** 14);
export const LAMP = { x: 0.748, y: 0.528, r: 0.089 };

// --- Openings and mouldings, as z and y -------------------------------------------------------------

/** Wheel openings, relative to their axles, from front to back. */
export const FRONT_ARCH: Line = curve(
  (
    [
      [-0.43, LOW],
      [-0.43, 0.23],
      [-0.4, 0.36],
      [-0.35, 0.438],
      [-0.28, 0.488],
      [-0.16, 0.511],
      [0, 0.514],
      [0.15, 0.511],
      [0.27, 0.49],
      [0.38, 0.432],
      [0.46, 0.336],
      [0.508, 0.235],
      [0.53, SILL],
    ] as Line
  ).map(([z, y]) => [AXLE.front + z, y]),
);
export const REAR_ARCH: Line = curve(
  (
    [
      [-0.49, SILL],
      [-0.475, 0.23],
      [-0.42, 0.35],
      [-0.35, 0.432],
      [-0.25, 0.477],
      [-0.12, 0.494],
      [0.02, 0.496],
      [0.16, 0.492],
      [0.27, 0.462],
      [0.36, 0.39],
      [0.425, 0.28],
      [0.45, LOW],
    ] as Line
  ).map(([z, y]) => [AXLE.rear + z, y]),
);

/** The foot of the dark band: along the doors, and up over each wheel opening. */
export const BAND = 0.292;
const over = (points: [number, number][]) => through(points);
export const bandFront = over([
  [-1.93, 0.385],
  [-1.84, 0.462],
  [-1.72, 0.55],
  [-1.58, 0.597],
  [-1.4, 0.611],
  [-1.2, 0.606],
  [-1.04, 0.545],
  [-0.92, 0.435],
  [-0.82, 0.338],
  [-0.72, 0.298],
  [DOOR, BAND],
]);
export const bandRear = over([
  [TRAY, BAND],
  [0.99, 0.294],
  [1.1, 0.33],
  [1.21, 0.42],
  [1.33, 0.52],
  [1.49, 0.575],
  [1.67, 0.584],
  [1.84, 0.57],
  [1.97, 0.5],
  [2.07, 0.392],
  [2.18, 0.314],
  [2.29, 0.296],
  [2.58, 0.298],
  [2.69, 0.318],
]);

/** The tail leans forward above the crease and tucks in below it. */
export const tailAt = (y: number) =>
  y > CREASE
    ? TAIL - 0.075 * ((y - CREASE) / (RAIL - CREASE)) ** 2
    : TAIL - 0.04 * ((CREASE - y) / 0.5) ** 1.6;
export const tail =
  (out = 0): Surface =>
  (x, y) =>
    v(-x, y, tailAt(y) + out - 0.02 * (Math.abs(x) / 0.965) ** 8);
/** Half-width of the tail at a height. */
export const tailHalf = (y: number) => sideAt(y, tailAt(y) - 0.012) - 0.004;
