// The layout of Pentecost River. Metres east (x) and north (s). The river runs north through the middle.
// There is no route. The far camp is across the water, and seven other places are left for the driver to find.
const spot = (id, name, x, s, stop, heading, flag, hint) => ({ id, name, x, s, stop, heading, flag, hint });

export const camp = spot(
  'east-camp',
  'East Camp',
  116,
  -44,
  10,
  282,
  null,
  'Pale water is shallow. Dark green water is deep. Range Camp is across the river, under the red cliffs.',
);
/** The far camp. A timed run ends here. */
export const range = spot(
  'range-camp',
  'Range Camp',
  -152,
  22,
  20,
  262,
  [-158, 22],
  'The far side of the river, under the cliffs.',
);
/** Off to the side of any straight line across. They stay off the map until someone reaches them. */
export const finds = [
  spot(
    'drovers-island',
    'Drover’s Island',
    15,
    -92,
    30,
    20,
    [18, -78],
    'Sand banks join the island to both sides, but not opposite each other.',
  ),
  spot(
    'red-dome',
    'Red Dome',
    -98,
    -20,
    40,
    110,
    [-66, -36],
    'The west side is a ramp. The river side is a drop.',
  ),
  spot(
    'palm-gorge',
    'Palm Gorge',
    144,
    158,
    50,
    40,
    [160, 178],
    'Follow the creek up between the walls. The bed is firmest on the pale gravel.',
  ),
  spot(
    'the-terraces',
    'The Terraces',
    -146,
    134,
    60,
    100,
    [-139, 139],
    'Each pool spills into the next. The rims are lowest where the water runs over.',
  ),
  spot(
    'lily-lagoon',
    'Lily Lagoon',
    -140,
    -96,
    70,
    130,
    [-113, -121],
    'Lilies only grow where the water is shallow.',
  ),
  spot(
    'grandfather-boab',
    'Grandfather Boab',
    110,
    -149,
    80,
    200,
    [101, -162],
    'Look for the biggest tree on the southern rise.',
  ),
  spot(
    'the-ledges',
    'The Ledges',
    58,
    128,
    90,
    265,
    [12, 118],
    'Stay up on the rock. The slots between are deep.',
  ),
];
/** Every place that counts, the far camp first. A place's position here is its bit in the save. */
export const areas = [range, ...finds];
/** Level ground on the far bank, only for retries. */
export const landings = [
  spot('west-bank', 'West Bank', -58, 12, 100, 280, null, 'Range Camp is west, under the cliffs.'),
  spot('north-bank', 'North Bank', -50, 100, 110, 290, null, 'Range Camp is south-west, under the cliffs.'),
];
export const places = [camp, ...areas, ...landings];

/** The river, from the south to the north. */
export const river = [
  [-120, -640],
  [-84, -470],
  [-62, -330],
  [-30, -250],
  [2, -190],
  [18, -140],
  [16, -96],
  [24, -58],
  [12, -20],
  [-8, 18],
  [-4, 56],
  [14, 92],
  [14, 128],
  [-6, 168],
  [-24, 214],
  [-20, 280],
  [10, 360],
  [60, 480],
  [80, 640],
];
/** Half the width of the water at each place along it: metres north, metres. */
export const widths = [
  [-640, 30],
  [-250, 27],
  [-150, 32],
  [-96, 45],
  [-50, 33],
  [-14, 36],
  [30, 30],
  [60, 29],
  [116, 35],
  [150, 27],
  [220, 26],
  [640, 34],
];
/** How deep the river lies between its bars. */
export const pools = [
  [-640, 1.2],
  [-200, 1.3],
  [-140, 1.5],
  [-96, 1.45],
  [-50, 2.1],
  [-10, 1.15],
  [22, 1.75],
  [60, 1.7],
  [98, 1.9],
  [140, 2.1],
  [200, 1.4],
  [640, 1.2],
];
/**
 * Shallow ways through: points, half width, water over the top, and what it is made of. Some reach
 * right across. Others stop short, so look before driving out on one.
 */
export const bars = [
  // On and off Drover's Island. The two sides do not line up.
  {
    at: [
      [66, -126],
      [48, -122],
      [34, -108],
      [22, -100],
    ],
    half: 3.6,
    deep: 0.44,
    of: 'sand',
  },
  {
    at: [
      [8, -80],
      [-6, -70],
      [-20, -72],
      [-36, -80],
    ],
    half: 3.2,
    deep: 0.56,
    of: 'sand',
  },
  {
    at: [
      [6, -106],
      [-8, -122],
      [-20, -134],
      [-34, -136],
    ],
    half: 2.8,
    deep: 0.68,
    of: 'sand',
  },
  // A sand spit from the camp side that ends in deep water.
  {
    at: [
      [60, -66],
      [44, -62],
      [30, -60],
      [22, -56],
    ],
    half: 3.4,
    deep: 0.36,
    of: 'sand',
    stops: true,
  },
  // Cobble Bar: the widest, the fastest and the roughest.
  {
    at: [
      [56, -30],
      [36, -22],
      [16, -8],
      [-4, -6],
      [-26, -14],
      [-40, -12],
    ],
    half: 6.4,
    deep: 0.36,
    of: 'cobble',
  },
  {
    at: [
      [30, 8],
      [14, 2],
      [2, -6],
    ],
    half: 3,
    deep: 0.5,
    of: 'cobble',
  },
  // The long bar: easy until the last few metres.
  {
    at: [
      [-42, 34],
      [-26, 42],
      [-10, 46],
      [4, 56],
      [14, 62],
    ],
    half: 3.4,
    deep: 0.3,
    of: 'sand',
  },
  {
    at: [
      [12, 62],
      [22, 68],
      [34, 76],
    ],
    half: 2.6,
    deep: 0.8,
    of: 'sand',
  },
  // Another way off it, downstream.
  {
    at: [
      [-10, 46],
      [-8, 62],
      [-16, 76],
      [-28, 84],
    ],
    half: 2.8,
    deep: 0.52,
    of: 'sand',
  },
  {
    at: [
      [24, 172],
      [6, 178],
      [-14, 188],
      [-38, 192],
    ],
    half: 3,
    deep: 0.62,
    of: 'cobble',
  },
];
/** Dry ground in the river: middle, half length, half width, how far round it is turned, height. */
export const islands = [
  { x: 15, s: -90, a: 21, b: 9.5, turn: 0.12, high: 1.25 },
  { x: -18, s: 24, a: 11, b: 4.2, turn: -0.35, high: 0.35 },
  { x: 2, s: -134, a: 9, b: 3.6, turn: 0.4, high: 0.3 },
];

/** Palm Creek, from the waterfall down to the river. */
export const creek = [
  [168, 186],
  [160, 178],
  [146, 164],
  [138, 148],
  [122, 138],
  [110, 122],
  [90, 112],
  [70, 94],
  [48, 88],
  [30, 84],
];
/**
 * Smaller water: a side channel that leaves the river, loops round Red Dome and comes back, and a chain
 * of pools below Grandfather Boab. `fords` are the metres along each where it runs shallow.
 */
export const channels = [
  {
    at: [
      [-22, -58],
      [-42, -64],
      [-66, -72],
      [-94, -66],
      [-118, -46],
      [-128, -16],
      [-116, 12],
      [-118, 40],
      [-104, 64],
      [-78, 74],
      [-52, 70],
      [-24, 76],
    ],
    half: 7.4,
    deep: 0.98,
    ford: 0.34,
    fords: [44, 78, 131, 168, 214, 262],
    falls: [
      [78, 0.2],
      [168, 0.2],
      [262, 0.2],
    ],
  },
  {
    at: [
      [196, -84],
      [172, -96],
      [150, -104],
      [132, -122],
      [108, -126],
      [84, -118],
      [62, -124],
      [44, -120],
    ],
    half: 4.6,
    deep: 0.72,
    ford: 0.16,
    fords: [24, 52, 84, 116, 142],
    falls: [
      [24, 0.45],
      [52, 0.4],
      [84, 0.4],
      [116, 0.4],
    ],
  },
];

/** Old wheel tracks out of the camp. They fade out at the water and none of them says which way is best. */
export const roads = [
  [
    [150, -36],
    [128, -42],
    [106, -42],
    [84, -34],
    [60, -31],
  ],
  [
    [106, -42],
    [92, -62],
    [84, -92],
    [70, -122],
  ],
  [
    [84, -34],
    [80, 2],
    [68, 40],
    [48, 74],
  ],
  [
    [84, -92],
    [98, -120],
    [110, -143],
  ],
  [
    [-44, -12],
    [-64, 6],
    [-94, 20],
    [-126, 22],
    [-150, 22],
  ],
  [
    [-94, 20],
    [-108, 2],
    [-104, -22],
  ],
  [
    [-40, -82],
    [-66, -92],
    [-100, -84],
    [-138, -92],
  ],
  [
    [-52, 98],
    [-78, 84],
    [-104, 54],
    [-126, 24],
  ],
];
/** Play stops where the ranges and the scrub close in. */
export const reach = 196;
