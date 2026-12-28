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
  hint: 'Build speed on the flat. Stay on the firm ground and look for where it goes next.',
};
export const places = [yard];

/** How steep the hill is (rise over run) at each distance up it. It never eases until the very top. */
export const grades = [
  [-24, 0],
  [0, 0.06],
  [20, 0.16],
  [50, 0.27],
  [80, 0.36],
  [110, 0.45],
  [145, 0.54],
  [180, 0.65],
  [205, 0.8],
  [222, 1],
  [236, 1.35],
  [246, 1.8],
  [254, 2],
  [260, 1.4],
  [268, 0.12],
  [285, -0.08],
];
export const summit = 266;
/** Half the width of the bare face, before its ragged edge. */
export const half = (s) => 32 - 0.04 * Math.max(0, s);

/**
 * Poor ground lies across the hill in rows, with a few firm ways through each. A way through one row leads
 * to the middle of a poor patch in the next, so the fastest line keeps swinging from side to side.
 *   sand   soft, and drags the speed out of a truck.
 *   loose  loose dirt and small stones. Rolls easily, but the tyres spin.
 *   chop   firm but bumpy. The tyres skip over it.
 * Nothing here can stop a truck. It costs speed, and speed is what the steep part takes away.
 */
/** Where each row begins and how far it runs up the hill. They close up as the trucks slow down. */
const spans = [
  [18, 30],
  [58, 30],
  [104, 23],
  [133, 20],
  [158, 18],
  [181, 16],
  [201, 14],
  [218, 12],
];
export const rows = [];
{
  const rnd = stream(5440366);
  spans.forEach(([s, long], i) => {
    const ways = [];
    // The ways lean left in one row and right in the next, so a straight run always cuts across the poor ground.
    for (let x = -40 + (i % 2 ? 5 : 0) + 2 * (rnd() - 0.5); x < 40; x += 12.5 + 2 * (rnd() - 0.5))
      ways.push({ x, half: (i < 2 ? 1.6 : 1.25) + 0.6 * rnd(), drift: (i % 2 ? 1 : -1) * (5 + 3 * rnd()) });
    // Mostly sand low down, where speed is there to be lost. Mostly loose dirt higher up, where grip runs out.
    const patches = Array.from({ length: ways.length + 1 }, () => {
      const pick = rnd();
      return pick < 0.12 ? 'chop' : pick < 0.82 === i < 2 ? 'sand' : 'loose';
    });
    rows.push({ s, long, lean: 0.35 * (rnd() - 0.5), ways, patches });
  });
}

/** A spring keeps one seam of clay wet right across the hill. It is narrow at the `fords`: x, half width. */
export const seam = {
  s: 99,
  lean: 0.16,
  wide: 1.7,
  fords: [
    [-19, 2.4],
    [-1, 2],
    [15.5, 2.3],
  ],
};

/**
 * A few shallow ruts, worn by water and by everyone who tried before. They wander up the hill, so a wheel
 * that drops into one is led off its line. Each is a list of [x, s] going up, then half its width and its depth.
 */
export const ruts = [
  {
    path: [
      [-13, 12],
      [-9, 36],
      [-14, 62],
      [-10, 90],
      [-15, 118],
    ],
    wide: 0.75,
    deep: 0.15,
  },
  {
    path: [
      [4, 24],
      [8, 50],
      [3, 78],
      [6, 104],
    ],
    wide: 0.8,
    deep: 0.17,
  },
  {
    path: [
      [19, 18],
      [15, 46],
      [20, 70],
      [14, 98],
      [17, 130],
    ],
    wide: 0.7,
    deep: 0.15,
  },
  {
    path: [
      [-3, 88],
      [-6, 112],
      [0, 140],
      [-3, 166],
    ],
    wide: 0.8,
    deep: 0.24,
  },
];
