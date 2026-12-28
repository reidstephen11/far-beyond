// Where the camera goes before each track. Every shot moves from one place to another while it looks at a
// third: [metres up the track, metres right of its centre, metres above the ground]. The open tracks have
// no centre line, so there it is [metres north, metres east, metres above the ground].
import { route } from '../challenges/track.js';
import { finish, staged } from './drive.js';

const at = (m) => staged.at(m);
const tracks = {
  wire: () => [
    { from: [21, 2.6, 2.6], to: [33, 1.4, 1.7], look: [62, 0, 1.2] },
    { from: [390, 1.6, 1.8], to: [402, 1.8, 2.8], look: [418, 2.4, 2.6] },
  ],
  glass: () => [
    { from: [24, 0.6, 1.5], to: [38, 0.4, 1.7], look: [62, 0, 1] },
    { from: [262, 1, 2.2], to: [276, 0.6, 2.6], look: [305, 0, 1.6] },
  ],
  tas: () => [
    { from: [at(488), 2, 1.3], to: [at(506), 1.4, 1], look: [at(545), 0, 0.8] },
    { from: [finish - 30, 7, 3.4], to: [finish - 18, 9, 5], look: [finish + 2, 1, 5] },
  ],
  fraser: () => [
    { from: [56, 3.4, 1.4], to: [46, 2.6, 2.2], look: [12, -1, 0.9] },
    { from: [at(1090), -2, 1.2], to: [at(1112), -1, 2.2], look: [at(1165), 7, 0.6] },
  ],
  coffs: () => [
    { from: [58, 0.8, 1.2], to: [68, 0.4, 1.8], look: [88, 0, 1] },
    { from: [finish - 26, 0, 2], to: [finish - 13, -1.4, 2.6], look: [finish + 2, 0, 2] },
  ],
  cape: () => [
    { from: [738, 2.4, 1.8], to: [750, 1.6, 1.4], look: [778, 0, 0.8] },
    { from: [393, 1, 0.9], to: [386, 0.4, 1.6], look: [372, 0, 1.6] },
  ],
  moab: () => [
    { from: [18, 1.6, 1.2], to: [30, 1, 1.8], look: [58, 0, 2.4] },
    { from: [finish - 10, 0.3, 2.6], to: [finish - 3, 0.2, 3.4], look: [finish + 18, 0, 3.4] },
  ],
  smoko: () => [
    { from: [40, 5, 1.6], to: [54, 4, 1.3], look: [86, 0, 0.8] },
    { from: [finish - 28, 1.6, 2.2], to: [finish - 18, 2.6, 3], look: [finish, -2.6, 4.6] },
  ],
  cruiser: () => [
    { from: [40, 0.6, 2.4], to: [52, 0.2, 1.8], look: [74, 0, 0.8] },
    { from: [548, 0.4, 1.8], to: [557, 0.2, 3], look: [592, -1, 4] },
  ],
  flinders: () => [
    { from: [-14, -12, 2.4], to: [4, -8, 5], look: [120, 26, 8] },
    { from: [94, 77, 1.6], to: [116, 92, 2], look: [165, 124, 3] },
  ],
  buckleys: () => [
    { from: [-46, -13, 2.2], to: [-34, -9, 3.4], look: [70, 2, 0] },
    { from: [58, -12, 3], to: [66, -8, 4.5], look: [138, 6, 2] },
  ],
  salt: () => [
    { from: [-238, 62, 3.2], to: [-224, 56, 2.2], look: [-172, 30, 0] },
    { from: [10, 14, 0.9], to: [44, 15, 1.7], look: [262, 22, 8] },
  ],
};
/** Two views of the track. A track without any opens on the truck. */
export const views = tracks[route]?.() ?? [];
