import * as T from 'three';
import { through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of a 1979 Ford Bronco, measured off dealer photographs scaled to Ford's 104-inch
 * wheelbase and 79.3-inch width. Lengths are in metres, x across, y up, z backwards, with the wheels
 * at z ±1.321 and the ground at −0.653.
 * Side, front and rear: https://classiccars.com/listings/view/1024832/1979-ford-bronco-for-sale-in-holland-michigan-49423
 * Cut arches, flares and 40-inch tyres: https://classiccars.com/listings/view/2128520/1979-ford-bronco-for-sale-in-centerville-indiana-47330
 * Half cab, bed cage and plate rear bar: https://www.blueovaltrucks.com/?p=13932 (the "Ballistic Bronco")
 * What differs from a standard truck: the body sits about 13 cm higher on its axles, the wheel
 * openings are cut out for 42-inch tyres, and the roof behind the cab is gone.
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const mix = T.MathUtils.lerp;

export const AXLE = 1.321;
/** The bright grille surround, and the tailgate. */
export const NOSE = -2.045;
export const TAIL = 2.36;
/** Bottom of the doors, the crease along the whole body, and the foot of the side windows. */
export const SILL = 0.14;
export const CREASE = 0.69;
export const BELT = 0.965;
export const DOOR = -0.585;
export const DOOR_BACK = 0.462;
/** The bonnet's back edge, and the back of the cab below the belt. */
export const BONNET = -0.86;
export const CAB_BACK = 0.645;

/** Half-width at the crease. */
export const width = through([
  [-2.05, 0.945],
  [-1.9, 0.962],
  [-1.5, 0.98],
  [-1.0, 0.99],
  [0, 0.995],
  [1.8, 0.993],
  [2.2, 0.982],
  [2.36, 0.965],
]);
/** Height of the bonnet down its middle. */
export const crown = through([
  [-2.05, 0.735],
  [-2.02, 0.775],
  [-1.97, 0.815],
  [-1.88, 0.86],
  [-1.7, 0.905],
  [-1.45, 0.95],
  [-1.15, 0.99],
  [-0.86, 1.018],
  [-0.6, 1.03],
]);
/** How square the shoulder is: rounded at the nose, upright by the doors. */
const square = through([
  [-2.05, 4.6],
  [-1.6, 5.6],
  [-0.86, 8],
  [-0.585, 12],
]);
/** Height of the bonnet and its flanks, which run down to the crease in one curve. */
export const bonnet = (x: number, z: number) => {
  const share = Math.min(1, Math.abs(x) / width(z));
  // A raised centre panel, as pressed into the real bonnet.
  const ridge =
    0.014 * T.MathUtils.smoothstep(0.5 - Math.abs(x), 0, 0.09) * T.MathUtils.smoothstep(z, -1.95, -1.4);
  return CREASE + (crown(z) - 0.014 - CREASE) * (1 - share ** square(z)) + ridge;
};
/** Half-width of the body at any height below the glass. */
export function sideAt(y: number, z: number): number {
  const w = width(z);
  if (y > CREASE) {
    const top = z < DOOR ? crown(z) - 0.014 : crown(DOOR) - 0.014;
    return w * Math.max(0, 1 - (y - CREASE) / (top - CREASE)) ** (1 / square(z));
  }
  const drop = (CREASE - y) / (CREASE - SILL);
  // A shallow hollow under the crease, then the panel rolls under to the sill.
  return (
    w - 0.012 * Math.min(1, drop * 9) - 0.004 * Math.sin(Math.PI * Math.min(1, drop)) - 0.034 * drop ** 5
  );
}
export const skin =
  (s: number, out = 0): Surface =>
  (z, y) =>
    v(s * (sideAt(y, z) + out), y, z);

/** Half-width of the cab's windows and pillars, which lean in to the roof. */
export const glassAt = (y: number) => 0.866 - 0.345 * (y - BELT);
export const glazing =
  (s: number, inset = 0): Surface =>
  (z, y) =>
    v(s * (glassAt(y) - inset), y, z);

/** The windscreen's plane, foot and top. */
export const SCREEN = { y: 1.0, z: -0.735, top: 1.435, back: -0.452, foot: 0.79, head: 0.672 };
export const screenAt = (y: number) => mix(SCREEN.z, SCREEN.back, (y - SCREEN.y) / (SCREEN.top - SCREEN.y));
/** The cab's back edge, which leans forward over the belt. */
export const backAt = (y: number) => (y < BELT ? CAB_BACK : CAB_BACK - 0.43 * (y - BELT));

/** One cut wheel opening, from its front foot to its back foot, relative to the axle. */
const CUT: Line = [
  [-0.605, 0.14],
  [-0.592, 0.26],
  [-0.545, 0.37],
  [-0.46, 0.47],
  [-0.345, 0.55],
  [-0.2, 0.599],
  [-0.05, 0.616],
  [0.1, 0.616],
  [0.245, 0.596],
  [0.375, 0.545],
  [0.48, 0.463],
  [0.552, 0.36],
  [0.59, 0.25],
  [0.602, 0.14],
];
/** The front wing's corner is cut away higher for approach angle, and the rear quarter's for departure. */
export const FRONT_CUT: Line = CUT.slice(1).map(([z, y]) => [z - AXLE, y]);
export const REAR_CUT: Line = CUT.slice(0, -1).map(([z, y]) => [z + AXLE, y]);
export const FRONT_LOW = 0.31;
export const REAR_LOW = 0.27;

/** The nose seen from above: straight across the grille, swept back past the headlamps. */
export const lip = (x: number) => NOSE + 0.075 * (Math.abs(x) / 0.945) ** 5;
/** The tail leans forward over the crease and under it. */
export const tailAt = (y: number) =>
  y > CREASE
    ? TAIL - 0.105 * ((y - CREASE) / (BELT - CREASE)) ** 2.2
    : TAIL - 0.05 * ((CREASE - y) / 0.4) ** 1.6;

/** The cab roof: its half-width, and its height over the drip rail. */
export const ROOF = { front: -0.475, back: 0.452, edge: 1.437, half: 0.702, rise: 0.088 };
export const roofAt = (x: number, z: number) => {
  const across = 1 - Math.min(1, Math.abs(x) / ROOF.half) ** 4.5;
  const along = Math.min(1, Math.min(z - ROOF.front, ROOF.back - z) / 0.2);
  return ROOF.edge + ROOF.rise * across * (1 - (1 - Math.max(0, along)) ** 2.6);
};
