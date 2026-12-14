// Wire Ridge surroundings, by station (metres north, c.s). Pure functions feeding the
// shared ambience, which already owns the wind, creek and bird layers; nothing here
// makes a sound or allocates per frame.
import { audioTuning } from '../src/data/audio.ts';
import { ramp } from '../playground/course.js';
const W = audioTuning.ambience.wind,
  creek = audioTuning.ambience.creek.range;
// How open the road is to the wind (0 sheltered, 1 the shared curve's top). Between
// knots the level eases with a smoothstep, so a stop or a reverse never jumps.
export const exposure = [
  [0, 0.12], // the river corridor is open to the sky
  [44, 0.12],
  [80, 0.04], // the climb into the trees
  [124, 0.04],
  [136, 0], // Pig Hollow: still air under the canopy
  [172, 0],
  [188, 0.45], // the Window opens on the right
  [202, 0.45],
  [214, 0.16], // Big Red stays low for revs and wheelspin
  [236, 0.16],
  [244, 0.48], // the open shoulder at the Tilt
  [265, 0.48],
  [277, 0.22],
  [300, 0.16], // Split Gully
  [325, 0.16],
  [337, 0.48], // the exposed turn into the Staircase
  [361, 0.48],
  [373, 0.22],
  [389, 0.24],
  [405, 0.55], // the last spur and the hut
  [420, 0.58],
];
export function open(s) {
  if (s <= exposure[0][0]) return exposure[0][1];
  for (let i = 1; i < exposure.length; i++) {
    const [b, vb] = exposure[i];
    if (s > b) continue;
    const [a, va] = exposure[i - 1];
    return va + (vb - va) * ramp(a, b, s);
  }
  return exposure[exposure.length - 1][1];
}
// Feed the shared wind curve the altitude corresponding to local shelter.
export const air = (s) => W.lowAltitude + open(s) * (W.highAltitude - W.lowAltitude);
// Running water at the ford. The shared creek is full strength at the water's edge and
// masks gravel slip. This keeps its rise and fall but eases the top to `peak` (about 5 dB
// down), returning the distance at which the shared curve plays that level.
export const peak = 0.55;
export function water(edge) {
  const near = Math.max(0, 1 - edge / creek);
  const level = peak * (1 - Math.pow(1 - near * near, 1.6));
  return creek * (1 - Math.sqrt(level));
}
