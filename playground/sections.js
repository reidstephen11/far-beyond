// Keep these keys stable. Saved driver notes and direct links use them.
export const sections = [
  [
    'rocks-a',
    'Rocks A',
    'Split ledges',
    'Climb tilted slabs of rust-red sandstone. Try putting one wheel up first.',
    0.14,
  ],
  [
    'rocks-b',
    'Rocks B',
    'Boulder wash',
    'Thread between water-worn granite boulders. Watch the clearance under the diffs.',
    0.34,
  ],
  [
    'mud-a',
    'Mud A',
    'Red clay',
    'Follow the twin ruts or straddle their edges. Watch for sideways slip on the exit.',
    0.89,
  ],
  [
    'mud-b',
    'Mud B',
    'Black bog',
    'Pick a path past the deep pools. Try the edge if the middle sucks you in.',
    0.95,
  ],
  [
    'sand-a',
    'Sand A',
    'Dry riverbed',
    'Cross the ripples and soft pockets. Try stopping in the middle and moving off again.',
    0.04,
  ],
  [
    'sand-b',
    'Sand B',
    'Dune climb',
    'Carry speed over the crest. Compare road pressure with 18 psi on the same line.',
    0.02,
  ],
].map(([key, label, name, hint, wetness], i) => ({
  key,
  label,
  name,
  hint,
  wetness,
  index: i,
  kind: key.split('-')[0],
  b: i % 2 === 1,
}));
export const run = null;
