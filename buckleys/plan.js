// The layout of Buckley’s Hill. Metres east (x) and north (s), with the foot of the hill at s = 0.

/** Repeatable random numbers. (The copy in crossing/fracture.js needs a track to be loaded first.) */
export const stream = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;

/** The level yard where every run starts. The run-up is everything between it and the hill. */
export const yard = {
  id: 'the-yard',
  name: 'The Yard',
  x: 0,
  s: -88,
  stop: 10,
  heading: 0,
  hint: 'Look for the ramps through each ledge. None of them line up, so pick the next one before you get there.',
};
export const places = [yard];

/** How steep the hill is (rise over run) at each distance up it. It never eases until the very top. */
export const grades = [
  [-14, 0],
  [0, 0.05],
  [14, 0.24],
  [34, 0.42],
  [60, 0.58],
  [84, 0.76],
  [104, 0.95],
  [122, 1.2],
  [138, 1.55],
  [148, 1.2],
  [158, 0.12],
  [176, -0.08],
];
export const summit = 156;
/** Half the width of the bare face, before its ragged edge. */
export const half = (s) => 29 - 0.05 * Math.max(0, s);

/**
 * Broken ledges cross the whole face. Each has a few ways up, set between the ways up the ledge below, so
 * every one of them leads on to two more and no straight line gets far.
 *   slab   a short, steep ramp of bare rock. The best grip.
 *   steps  three small rock steps. Slow, and hard on tyres.
 *   wash   a clay chute with a rut worn down the middle.
 *   scree  a long, gentle fan of loose stone. The least grip.
 */
const kinds = ['slab', 'wash', 'steps', 'scree'];
/** How far down the hill from its ledge each way up begins, and half its width. */
const shapes = { slab: [2.6, 1.9], steps: [2.9, 2.2], wash: [4.6, 2], scree: [6.4, 2.5] };
const rows = [16, 27, 38.5, 50, 61, 72, 83, 94, 105, 116, 127];
// Higher ledges are lower: up there the slope itself does the stopping.
export const ledges = [];
{
  const rnd = stream(7319);
  rows.forEach((s, i) => {
    const ways = [],
      wide = half(s) - 3;
    // Shuffled in fours, so no part of the hill gets all the easy ones.
    let deck = [];
    for (let x = -30 + (i % 2 ? 6 : 0) + 3 * (rnd() - 0.5); x < wide; x += 11.4 + 2.4 * (rnd() - 0.5)) {
      if (!deck.length) deck = kinds.filter((k) => k !== 'scree' || i < 7).sort(() => rnd() - 0.5);
      const kind = deck.pop(),
        size = 0.9 + 0.25 * rnd();
      if (x > -wide) ways.push({ x, kind, run: shapes[kind][0] * size, half: shapes[kind][1] * size });
    }
    ledges.push({ s, high: i < 6 ? 0.36 + 0.1 * i : 0.86 - 0.12 * (i - 6), lean: 0.5 * (rnd() - 0.5), ways });
  });
}

/**
 * Washed-out gullies. They wander across the face, split and join, so following one changes your line.
 * Each is a list of [x, s] going up the hill, then its width and depth.
 */
export const gullies = [
  {
    path: [
      [-24, 7],
      [-19, 24],
      [-21, 40],
      [-11, 58],
      [-9, 76],
      [-16, 97],
    ],
    wide: 1.1,
    deep: 0.8,
  },
  {
    path: [
      [-21, 40],
      [-24, 54],
      [-20, 72],
    ],
    wide: 0.85,
    deep: 0.55,
  },
  {
    path: [
      [-8, 5],
      [-11, 18],
      [-3, 33],
      [-5, 48],
    ],
    wide: 0.9,
    deep: 0.65,
  },
  {
    path: [
      [-3, 33],
      [6, 47],
      [4, 63],
      [12, 80],
      [9, 101],
      [13, 121],
    ],
    wide: 1.2,
    deep: 0.95,
  },
  {
    path: [
      [4, 63],
      [-4, 78],
      [-2, 96],
    ],
    wide: 0.95,
    deep: 0.65,
  },
  {
    path: [
      [9, 8],
      [6, 21],
      [15, 36],
      [19, 52],
      [15, 66],
    ],
    wide: 1,
    deep: 0.75,
  },
  {
    path: [
      [15, 36],
      [8, 45],
    ],
    wide: 0.75,
    deep: 0.45,
  },
  {
    path: [
      [23, 14],
      [21, 31],
      [25, 46],
    ],
    wide: 0.85,
    deep: 0.55,
  },
  {
    path: [
      [19, 52],
      [23, 70],
      [18, 88],
      [21, 108],
    ],
    wide: 1,
    deep: 0.8,
  },
];
/** Blocks set by hand, where a straight run would otherwise get too far: x, s, radius. */
export const blocks = [
  [9.4, 44.5, 0.75],
  [0.4, 33.2, 0.7],
  [17.2, 55, 0.7],
  [23.2, 57, 0.8],
  [-21.4, 60.5, 0.8],
];
/** Holes dug by everyone who tried before: x, s, radius, depth. */
export const holes = [];
{
  const rnd = stream(911);
  for (const { s, ways } of ledges)
    for (const way of ways)
      if (rnd() < 0.55)
        holes.push([
          way.x + 2.6 * (rnd() - 0.5),
          s - way.run - 1.2 - 1.6 * rnd(),
          0.8 + 0.5 * rnd(),
          0.25 + 0.3 * rnd(),
        ]);
}
