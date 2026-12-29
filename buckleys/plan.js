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
  hint: 'Build speed on the flat. Pick a dark, packed ridge and follow it as it winds up.',
};
export const places = [yard];

/** How steep the hill is (rise over run) at each distance up it. It never eases until the very top. */
export const grades = [
  [-24, 0],
  [0, 0.06],
  [20, 0.16],
  [50, 0.27],
  [80, 0.36],
  [110, 0.49],
  [145, 0.68],
  [180, 0.76],
  [205, 0.87],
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
 * Where washouts begin: x, s. Water runs down from each, wanders, and joins any other it meets, so they are
 * thin and shallow near the top and few, wide and deep at the foot. wash.js works out where they go.
 * The first ones listed are the main ones, which the rest run into.
 * Some also have a slant, in metres sideways for each metre down, and the water that runs in from the slope beside.
 */
export const heads = [
  [-21, 236],
  [3, 241],
  [18, 232],
  [-8, 205],
  [27, 186],
  [-29, 178],
  [10, 158],
  [15, 184, -0.12, 60],
];
{
  const rnd = stream(77120);
  // Smaller ones, spread evenly over the face.
  for (let s = 228; s > 34; s -= 13)
    for (let x = -30; x < 30; x += 10) if (rnd() < 0.62) heads.push([x + 10 * rnd(), s + 12 * (rnd() - 0.5)]);
  // Fine rills where it is steepest.
  for (let i = 0; i < 46; i++) heads.push([54 * (rnd() - 0.5), 120 + 128 * rnd()]);
}

/**
 * The packed ridges: where each begins across the foot, and how far up it lasts. wash.js works out how they
 * wander, and `SEED` picks one layout. Anything that changes them changes how well a straight run does, so
 * check every ridge still beats every straight line.
 */
export const ridges = [
  { x: -20, to: 218 },
  { x: -6.5, to: 228 },
  { x: 6.5, to: 224 },
  { x: 20, to: 220 },
];
export const SEED = 208.96;
/** How much harder the loose clay drags at the wheels than ordinary soft sand. */
export const looseDrag = 2;
