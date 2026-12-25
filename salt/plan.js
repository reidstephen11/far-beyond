// The layout of Lake Reckoning. Metres east (x) and north (s). A river in flood runs west across the south,
// in two arms, and out into the lake. North of it is salt. There is no route.
const spot = (id, name, x, s, stop, heading, flag, hint) => ({ id, name, x, s, stop, heading, flag, hint });

export const camp = spot(
  'river-camp',
  'River Camp',
  78,
  -286,
  10,
  352,
  null,
  'Rough, pale water is shallow. Smooth, dark water is deep. Point upstream and keep correcting.',
);
/** The island at the far end of the salt. A timed run ends here. */
export const range = spot(
  'far-camp',
  'Far Camp',
  22,
  262,
  20,
  176,
  [22, 272],
  'Keep your speed up on the salt and go easy on the throttle. Dark salt is the softest.',
);
/** Everything else worth reaching. These stay off the map until someone gets there. */
export const finds = [
  spot(
    'the-siding',
    'The Siding',
    4,
    -147,
    30,
    80,
    [22, -142],
    'The old railway stands on the ground between the two arms of the river.',
  ),
  spot(
    'the-waterhole',
    'The Waterhole',
    -232,
    -254,
    40,
    250,
    [-250, -262],
    'Follow the coolabahs west, on the camp side of the river.',
  ),
  spot(
    'yacht-club',
    'The Yacht Club',
    262,
    30,
    50,
    290,
    [252, 38],
    'Leave from the eastern shore. Get up to speed before you reach the salt.',
  ),
  spot(
    'the-old-truck',
    'The Old Truck',
    168,
    112,
    60,
    200,
    [176, 110],
    'Someone stopped here once. There is one firm patch beside it.',
  ),
  spot(
    'pelican-island',
    'Pelican Island',
    -150,
    70,
    70,
    120,
    [-158, 73],
    'The salt is wet all the way along its western side. Come in from the east.',
  ),
  spot(
    'the-salt-works',
    'The Salt Works',
    236,
    232,
    80,
    230,
    [246, 236],
    'White heaps in the far north-east. The open lake begins just behind them.',
  ),
  spot(
    'the-cairn',
    'The Cairn',
    -206,
    236,
    90,
    130,
    [-214, 241],
    'The longest run on the lake. Pick the palest salt and do not lift.',
  ),
];
/** Every place that counts, the far camp first. A place's position here is its bit in the save. */
export const areas = [range, ...finds];
/** Firm ground past the river, only for retries. */
export const landings = [
  spot('north-shore', 'North Shore', 62, -60, 100, 0, null, 'Get up to speed before you reach the salt.'),
  spot('west-shore', 'West Shore', -140, -59, 110, 20, null, 'Get up to speed before you reach the salt.'),
  spot('east-shore', 'East Shore', 288, -82, 120, 345, null, 'Get up to speed before you reach the salt.'),
];
export const places = [camp, ...areas, ...landings];

/** The main arm, from upstream in the east to where it runs out over the salt. */
export const river = [
  [980, -240],
  [760, -210],
  [560, -150],
  [430, -168],
  [330, -196],
  [240, -178],
  [150, -196],
  [60, -206],
  [-30, -190],
  [-110, -196],
  [-190, -172],
  [-252, -120],
  [-286, -50],
  [-292, 20],
];
/** The northern arm leaves it in the east and joins it again in the west. */
export const arm = [
  [240, -178],
  [210, -138],
  [160, -112],
  [96, -104],
  [30, -92],
  [-40, -100],
  [-110, -92],
  [-180, -108],
  [-240, -132],
];
/** Half widths, and the fastest water in each (metres a second). */
export const mainArm = { half: 15.5, pool: 1.75, fast: 2.7 };
export const northArm = { half: 11, pool: 1.5, fast: 2.3 };
/**
 * Shallow ways through: points from the south bank to the north, half width, water over the top, and
 * what it is made of. One stops short, so look before driving out on it.
 */
export const bars = [
  // The old road crossing, with depth posts.
  {
    on: 'main',
    at: [
      [64, -230],
      [66, -214],
      [72, -200],
      [79, -182],
    ],
    half: 4,
    deep: 0.62,
    of: 'cobble',
  },
  {
    on: 'main',
    at: [
      [-56, -218],
      [-71, -202],
      [-66, -186],
      [-80, -168],
    ],
    half: 3.4,
    deep: 0.54,
    of: 'sand',
  },
  // The only way that crosses once, through the deepest and fastest water.
  {
    on: 'main',
    at: [
      [290, -216],
      [297, -201],
      [306, -186],
      [308, -168],
    ],
    half: 3.6,
    deep: 0.78,
    of: 'cobble',
  },
  {
    on: 'main',
    at: [
      [-222, -190],
      [-212, -172],
      [-196, -160],
      [-192, -142],
    ],
    half: 4.4,
    deep: 0.46,
    of: 'sand',
  },
  // Ends in deep water.
  {
    on: 'main',
    at: [
      [176, -214],
      [172, -204],
      [164, -197],
    ],
    half: 3.4,
    deep: 0.4,
    of: 'cobble',
    stops: true,
  },
  {
    on: 'arm',
    at: [
      [164, -130],
      [155, -117],
      [143, -106],
      [140, -88],
    ],
    half: 3.6,
    deep: 0.58,
    of: 'cobble',
  },
  {
    on: 'arm',
    at: [
      [20, -112],
      [11, -98],
      [0, -88],
      [2, -72],
    ],
    half: 3.3,
    deep: 0.7,
    of: 'cobble',
  },
  {
    on: 'arm',
    at: [
      [-108, -112],
      [-120, -99],
      [-134, -88],
      [-132, -72],
    ],
    half: 3.7,
    deep: 0.5,
    of: 'sand',
  },
];
/** Firm ground out on the lake: middle, half length, half width, how far it is turned, height. */
export const islands = [
  { x: 24, s: 266, a: 46, b: 25, turn: 0.1, high: 1.9 },
  { x: -150, s: 70, a: 25, b: 16, turn: -0.3, high: 1.1 },
  { x: 170, s: 112, a: 17, b: 14, turn: 0.4, high: 0.45 },
  { x: 260, s: 32, a: 23, b: 17, turn: 0.2, high: 0.8 },
  { x: 238, s: 233, a: 23, b: 17, turn: 0.5, high: 0.8 },
  { x: -208, s: 237, a: 22, b: 16, turn: 0.4, high: 1.7 },
];
/** White heaps at the salt works: middle, radius, height. */
export const heaps = [
  [250, 222, 6.6, 3.1],
  [255, 233, 5.4, 2.4],
  [243, 246, 6, 2.8],
];
/** Still water under the coolabahs. */
export const waterhole = { x: -266, s: -272, a: 24, b: 9, turn: -0.35 };

/** Old wheel tracks. They fade out at the water and at the edge of the salt. */
export const roads = [
  [
    [104, -340],
    [90, -306],
    [76, -276],
    [64, -250],
    [63, -232],
  ],
  [
    [76, -276],
    [30, -262],
    [-20, -240],
    [-52, -222],
  ],
  [
    [30, -262],
    [-60, -262],
    [-150, -250],
    [-222, -252],
  ],
  [
    [90, -306],
    [150, -272],
    [220, -246],
    [272, -230],
    [288, -218],
  ],
  [
    [80, -180],
    [70, -160],
    [36, -148],
    [-6, -146],
    [-60, -150],
    [-104, -128],
    [-110, -112],
  ],
  [
    [36, -148],
    [26, -128],
    [20, -114],
  ],
  [
    [80, -180],
    [120, -158],
    [152, -142],
    [163, -131],
  ],
  [
    [140, -87],
    [120, -72],
    [86, -62],
    [60, -56],
    [58, -40],
  ],
  [
    [2, -71],
    [24, -62],
    [60, -56],
  ],
  [
    [309, -166],
    [306, -130],
    [290, -90],
    [280, -56],
  ],
];
/** Play stops where the lake is still full, and where the big dunes begin. */
export const reach = 330;
