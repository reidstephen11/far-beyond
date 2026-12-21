import * as T from 'three';
import { curve, through, type Line, type Surface } from './measuredPanels';

/**
 * The shape of the two-door Range Rover's body, measured off photographs. Forty points on the car were
 * marked in six of them and the cameras worked out from the 2.54 m wheelbase and 16-inch wheels; the
 * lens settings recorded in the photographs agree with the result. Lengths are in metres, x across,
 * y up, z backwards, with the wheels at z ±1.27 and the ground at −0.505.
 * https://commons.wikimedia.org/wiki/File:1972_Range_Rover_3-door_wagon_(2010-10-02)_01.jpg
 * https://commons.wikimedia.org/wiki/File:1972_Range_Rover_3-door_wagon_(2010-10-02)_02.jpg
 * https://commons.wikimedia.org/wiki/File:1972-1984_Land_Rover_Range_Rover_3-door_wagon_(28114831941).jpg
 * https://commons.wikimedia.org/wiki/File:1975_Land_Rover_Range_Rover_3-door_wagon_(21378734579).jpg
 * https://commons.wikimedia.org/wiki/File:1981_Range_Rover.jpg
 * https://commons.wikimedia.org/wiki/File:1980_Range_Rover_3_Door.jpg
 * Two things differ from the photographs. The wheel arches are 3 to 4 cm higher, because the game's
 * springs travel further than the car's, and the roof is 2 cm lower, to pass under the rack.
 */
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const ease = T.MathUtils.smoothstep,
  mix = T.MathUtils.lerp;

export const AXLE = 1.27;
/** The bonnet's lip over the grille, and the tailgate's face. */
export const NOSE = -1.935;
export const TAIL = 2.36;
/** Top of the windows, where the roof's edge covers them. */
export const ROOF_EDGE = 1.205;
/** The roof's edge, where the rack is clamped. */
export const GUTTER = 0.758;

/** Shut lines: front of the door, back of the door, back of the bonnet. */
export const DOOR = -0.545;
export const DOOR_BACK = 0.612;
export const BONNET = -0.915;
/** Where the front wing meets the lamps, and the side meets the rear corner. */
export const LAMPS = -1.8;
export const CORNER = 2.14;
export const DOOR_LOW = -0.007;

/** Half-width of the sides, which narrow towards the nose. */
export const width = through([
  [-1.94, 0.786],
  [-1.874, 0.793],
  [-1.8, 0.8],
  [-1.5, 0.822],
  [-1.2, 0.834],
  [-0.9, 0.843],
  [-0.545, 0.849],
  [0, 0.856],
  [0.61, 0.861],
  [1.3, 0.867],
  [1.75, 0.868],
  [2.14, 0.866],
]);
/** Heights that change along the car: the waist line, the lower crease, and the top of the metal. */
export const waist = through([
  [-1.94, 0.476],
  [-0.9, 0.481],
  [-0.55, 0.484],
  [0.61, 0.499],
  [1.3, 0.509],
  [2.14, 0.519],
  [2.4, 0.522],
]);
export const crease = through([
  [-1.94, 0.214],
  [-0.9, 0.212],
  [-0.55, 0.218],
  [0.61, 0.236],
  [1.65, 0.252],
  [2.14, 0.259],
  [2.4, 0.262],
]);
export const belt = through([
  [-1.82, 0.583],
  [-1.7, 0.603],
  [-1.5, 0.621],
  [-1.28, 0.636],
  [-1.1, 0.646],
  [BONNET, 0.655],
  [-0.53, 0.666],
  [0.57, 0.684],
  [1.27, 0.702],
  [1.95, 0.712],
  [2.4, 0.713],
]);
/** How far the band between the waist and the belt leans in by its top. */
const leaning = through([
  [-1.82, 0.036],
  [-1.3, 0.028],
  [BONNET, 0.024],
  [-0.5, 0.042],
  [0.1, 0.046],
]);
/** The band's rounded section, from the waist (0) to the belt (1). */
export const roll = through([
  [0, 0],
  [0.3, 0.08],
  [0.55, 0.2],
  [0.75, 0.36],
  [0.88, 0.53],
  [0.96, 0.74],
  [1, 1],
]);
/** Below the crease the sides curl under. */
export const curl = through([
  [0, 0],
  [0.04, 0.0015],
  [0.09, 0.008],
  [0.15, 0.021],
  [0.2, 0.037],
  [0.25, 0.06],
]);

/** Half-width of the band above the waist, by height as a share of the way up to the belt. */
export const bandAt = (t: number, z: number) => width(z) + 0.003 - leaning(z) * roll(t);
export const band =
  (s: number): Surface =>
  (z, y) =>
    v(s * bandAt((y - waist(z)) / (belt(z) - waist(z)), z), y, z);
/** The flat side between the waist and the crease. */
export const flank =
  (s: number): Surface =>
  (z, y) =>
    v(s * (width(z) - 0.002), y, z);
/** Below the crease, and round the wheel arches, the metal stands a little further out. */
export const skirt =
  (s: number): Surface =>
  (z, y) =>
    v(s * (width(z) + 0.0045 - curl(Math.max(0, crease(z) - y))), y, z);
/** Half-width of the body at any height, below the glass. */
export function sideAt(y: number, z: number): number {
  if (y > waist(z)) return bandAt(Math.min(1, (y - waist(z)) / (belt(z) - waist(z))), z);
  return y > crease(z) ? width(z) - 0.002 : skirt(1)(z, y).x;
}

/** The tailgate's window slopes forward: how far back it is at a height. */
export const gateAt = (y: number) => 2.308 - 0.621 * (y - 0.711);
const glassFoot = through([
  [-0.6, 0.79],
  [-0.1, 0.785],
  [0.6, 0.795],
  [1.3, 0.8],
  [1.95, 0.806],
]);
const pillarIn = through([
  [0, 0.032],
  [0.03, 0.023],
  [0.1, 0.012],
  [0.2, 0.005],
  [0.35, 0],
]);
/** Half-width of the windows and pillars. */
export const glassAt = (y: number, z: number) => glassFoot(z) - 0.163 * (y - 0.69) - pillarIn(gateAt(y) - z);
export const glazing =
  (s: number, inset = 0): Surface =>
  (z, y) =>
    v(s * (glassAt(y, z) - inset), y, z);

/** The windscreen lies on a plane; how far back it is at a height. */
export const SCREEN = { y: 0.675, z: -0.645, top: 1.2, back: -0.202 };
export const screenAt = (y: number) => mix(SCREEN.z, SCREEN.back, (y - SCREEN.y) / (SCREEN.top - SCREEN.y));

// Wheel openings and the pressed lines round them, from the front of each arch to its back.
const raise = (line: Line, from: number, by: number): Line => {
  const top = Math.max(...line.map((p) => p[1]));
  return line.map(([z, y]) => [z, y + by * ease(y, from, top)]);
};
export const FRONT_OPENING = curve(
  raise(
    [
      [-1.703, 0.055],
      [-1.655, 0.143],
      [-1.598, 0.219],
      [-1.529, 0.279],
      [-1.445, 0.32],
      [-1.343, 0.34],
      [-1.222, 0.341],
      [-1.115, 0.319],
      [-1.02, 0.272],
      [-0.953, 0.205],
      [-0.892, 0.107],
      [-0.844, DOOR_LOW],
    ],
    0.05,
    0.043,
  ),
);
export const FRONT_ARCH = curve(
  raise(
    [
      [-1.672, 0.2125],
      [-1.634, 0.247],
      [-1.59, 0.289],
      [-1.527, 0.333],
      [-1.448, 0.367],
      [-1.355, 0.385],
      [-1.235, 0.386],
      [-1.114, 0.361],
      [-1.019, 0.313],
      [-0.952, 0.258],
      [-0.907, 0.2125],
    ],
    0.2,
    0.037,
  ),
);
export const REAR_OPENING = curve(
  raise(
    [
      [0.816, DOOR_LOW],
      [0.853, 0.08],
      [0.909, 0.185],
      [0.975, 0.264],
      [1.057, 0.318],
      [1.173, 0.348],
      [1.306, 0.353],
      [1.441, 0.332],
      [1.543, 0.276],
      [1.628, 0.186],
      [1.69, 0.096],
      [1.735, 0.028],
    ],
    0.05,
    0.032,
  ),
);
export const REAR_ARCH = curve(
  raise(
    [
      [0.906, 0.2405],
      [0.957, 0.289],
      [1.01, 0.337],
      [1.091, 0.375],
      [1.19, 0.395],
      [1.307, 0.398],
      [1.424, 0.386],
      [1.526, 0.353],
      [1.596, 0.306],
      [1.655, 0.2525],
    ],
    0.24,
    0.031,
  ),
);
/** The bottom edge of the metal ahead of the front wheels and behind the rear ones. */
export const FRONT_LOW = through([
  [-1.89, 0.088],
  [-1.7, 0.055],
]);
export const REAR_LOW = through([
  [1.735, 0.028],
  [2.11, 0.094],
  [2.3, 0.125],
]);

/** The nose seen from above: how far forward the bonnet's lip is. */
export const lip = through([
  [0, NOSE],
  [0.2, NOSE + 0.002],
  [0.4, NOSE + 0.01],
  [0.55, NOSE + 0.022],
  [0.68, NOSE + 0.038],
  [0.76, NOSE + 0.053],
  [0.8, NOSE + 0.064],
]);
export const LIP_Y = 0.476;

const middle = through([
  [-1.9, 0.545],
  [-1.8, 0.563],
  [-1.6, 0.591],
  [-1.3, 0.632],
  [-1.1, 0.663],
  [BONNET, 0.694],
]);
/**
 * The top of the bonnet: nearly flat across, with a raised pad at each front corner that fades out
 * towards the screen, and two low ribs running forward from the vents.
 */
export function bonnet(x: number, z: number): number {
  const main = middle(z) - 0.013 * (x / 0.6) ** 2 - 0.01 * ease(x, 0.44, 0.49) * ease(z, -1.5, -1.1);
  const sharp = ease(-z, 1.25, 1.75),
    edge = bandAt(1, z);
  return mix(main, belt(z), ease(x, mix(0.5, 0.652, sharp), mix(edge, 0.69, sharp)));
}
/** The panel between the bonnet and the windscreen. */
export const scuttle = (x: number, z: number) =>
  mix(bonnet(x, BONNET), mix(0.689, 0.664, ease(x, 0.3, 0.8)), ease(z, BONNET, -0.7)) +
  Math.max(0, z + 0.75) * 0.02;

/** The rear corner seen from above, from the middle of the tailgate to the side. */
export const TAIL_PLAN: Line = [
  [0, 2.382],
  [0.35, 2.38],
  [0.6, 2.376],
  [0.7, 2.373],
  [0.755, 2.363],
  [0.8, 2.34],
  [0.831, 2.3],
  [0.849, 2.25],
  [0.861, 2.19],
  [0.869, CORNER],
];

/** Roof: its edge seen from above, and its height above the edge. */
export const roofSide = through([
  [-0.24, 0.75],
  [0, 0.757],
  [0.7, 0.758],
  [1.3, 0.753],
  [1.7, 0.742],
  [1.985, 0.722],
]);
export const roofFront = (x: number) => -0.25 + 0.04 * (x / 0.76) ** 2;
export const ROOF_BACK = 1.982;
export const roofLip = through([
  [-0.25, 1.204],
  [0.5, 1.209],
  [1.3, 1.205],
  [1.985, 1.194],
]);
const roofRise = through([
  [0, 0],
  [0.02, 0.018],
  [0.06, 0.034],
  [0.15, 0.052],
  [0.35, 0.068],
  [0.7, 0.074],
]);
const roofSection = through([
  [0, 1],
  [0.45, 0.955],
  [0.65, 0.88],
  [0.8, 0.74],
  [0.9, 0.55],
  [0.96, 0.34],
  [1, 0],
]);
/** Height of the roof at x and z, over its own edge. */
export const roofTop = (x: number, z: number) =>
  0.021 +
  roofRise(Math.max(0, Math.min(z - roofFront(x), ROOF_BACK - z))) *
    roofSection(Math.min(1, Math.abs(x) / roofSide(z)));
