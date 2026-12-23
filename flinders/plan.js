// The layout of the station. Metres east (x) and north (s) of the camp.
// There is no order. Each area has a level pad at its foot and a flag beyond the hard part.
const area = (id, name, x, s, flag, hint) => ({ id, name, x, s, stop: s, flag, hint });

export const camp = {
  ...area('camp', 'Camp', 0, 10, null, 'Take any track out of camp, or choose an area on the map.'),
  heading: 0,
};
export const areas = [
  area(
    'gum-creek',
    'Gum Creek',
    37,
    -26,
    [61, 47],
    'Climb the creek bed from boulder to boulder. The gaps are wider on the outside of each bend.',
  ),
  area(
    'the-narrows',
    'The Narrows',
    73,
    90,
    [127, 170],
    'Wade the pool, then lift a wheel onto the wedged rocks. The walls close in at the top.',
  ),
  area(
    'the-staircase',
    'The Staircase',
    -62,
    94,
    [-99, 145],
    'Each ledge is lowest on the left and tallest on the right.',
  ),
  area(
    'razorback',
    'Razorback',
    10,
    98,
    [-30, 173],
    'Line up before you climb. The crest is barely wider than the truck.',
  ),
  area(
    'the-slab',
    'The Slab',
    112,
    38,
    [160, 27],
    'The rock steepens to the right. Step over the broken sheet halfway up with one tyre at a time.',
  ),
  area(
    'the-soak',
    'The Soak',
    96,
    -52,
    [138, -82],
    'Three lines cross the black soil. Drop the tyres to 18 psi and keep moving.',
  ),
  area(
    'the-washouts',
    'The Washouts',
    34,
    -104,
    [37, -170],
    'The middle line twists the axles. Straddle the gully on the left or drop through the holes on the right.',
  ),
  area(
    'red-dunes',
    'Red Dunes',
    -92,
    -62,
    [-151, -86],
    'Set 18 psi and carry speed. Turn back down the face if you stall.',
  ),
  area(
    'old-ghan',
    'Old Ghan Bridge',
    -72,
    -42,
    [-20, -106],
    'Sleepers are missing on both sides. Check where each front tyre will land.',
  ),
  area(
    'the-diggings',
    'The Diggings',
    -104,
    22,
    [-161, 37],
    'Three benches, each with a gentle ramp and a steep one. The mullock slides under your tyres.',
  ),
];
for (const a of areas) a.heading = (Math.atan2(a.flag[0] - a.x, a.flag[1] - a.s) * 180) / Math.PI;
// Gum Creek and Razorback bend after the start, so face the way in rather than the flag.
areas[0].heading = 52;
areas[1].heading = 40;
areas[3].heading = 0;
export const places = [camp, ...areas];

/** Gum Creek, from the gorge in the north-east to the plain in the south-west. */
export const creek = [
  [172, 250],
  [150, 208],
  [128, 172],
  [105, 137],
  [85, 106],
  [67, 78],
  [59, 48],
  [64, 18],
  [53, -12],
  [23, -37],
  [-14, -50],
  [-46, -74],
  [-72, -104],
  [-112, -130],
  [-162, -146],
  [-240, -158],
];

/** Two-wheel tracks between the areas. */
export const roads = [
  // Down to the race circuit on the southern flat.
  [
    [8, -113],
    [0, -132],
    [-14, -149],
    [-34, -160],
  ],
  [
    [0, -2],
    [0, 10],
    [-2, 45],
    [5, 72],
    [10, 98],
    [10, 106],
  ],
  [
    [-2, 42],
    [-24, 66],
    [-62, 94],
    [-67, 101],
  ],
  [
    [0, 10],
    [-34, 15],
    [-70, 26],
    [-104, 22],
    [-112, 24],
  ],
  [
    [-104, 22],
    [-114, 52],
    [-91, 80],
    [-62, 94],
  ],
  [
    [-104, 22],
    [-113, -14],
    [-92, -62],
    [-98, -65],
  ],
  [
    [-92, -62],
    [-84, -46],
    [-72, -42],
    [-46, -16],
    [-20, -3],
    [0, 10],
  ],
  [
    [-20, -106],
    [8, -113],
    [34, -104],
    [34, -112],
  ],
  [
    [0, 10],
    [28, 5],
    [62, 8],
    [88, 14],
    [112, 38],
    [119, 36],
  ],
  [
    [28, 5],
    [29, -11],
    [37, -26],
  ],
  [
    [88, 14],
    [101, -16],
    [96, -52],
    [102, -56],
  ],
  [
    [96, -52],
    [86, -84],
    [60, -106],
    [34, -104],
  ],
  [
    [34, -104],
    [15, -78],
    [8, -46],
    [5, -18],
    [0, 10],
  ],
  [
    [112, 38],
    [101, 65],
    [73, 90],
  ],
  [
    [10, 98],
    [41, 99],
    [73, 90],
  ],
  [
    [127, 172],
    [153, 156],
    [166, 112],
    [160, 74],
    [168, 46],
    [162, 28],
  ],
  [
    [160, 74],
    [136, 58],
    [112, 38],
  ],
  [
    [-99, 145],
    [-70, 164],
    [-38, 172],
  ],
  [
    [-161, 37],
    [-160, 70],
    [-133, 112],
    [-101, 144],
  ],
  [
    [138, -82],
    [118, -106],
    [86, -118],
    [60, -106],
  ],
  [
    [37, -170],
    [66, -152],
    [78, -124],
    [86, -118],
  ],
  [
    [-151, -86],
    [-154, -48],
    [-134, -16],
    [-113, -14],
  ],
];
/** Play stops where the ranges begin. */
export const reach = 212;
