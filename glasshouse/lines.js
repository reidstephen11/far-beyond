import { band } from './route.js';

// Northing along the climb, not the distance shown on the dash.
// The second step in Clay Wash needs the truck back near the middle.
const clay = {
  cue: 'Clay Wash · Keep right ↗',
  advice:
    'Follow the pale tyre marks on the right. Ease back to the middle over the first step. If stuck, reverse a truck length and line up again.',
  offset: (s) => 1.18 * band(s, 200, 202, 5),
  fade: (s) => band(s, 195, 205, 2),
};
const gully = {
  cue: 'Red Gully · Keep left ↖',
  advice:
    'Stay on the pale tyre marks to the left over both steps. If stuck, reverse a truck length and approach in low range.',
  offset: (s) => -0.91 * band(s, 411, 420, 4) - 0.4 * band(s, 416, 420, 3),
  fade: (s) => band(s, 410, 421, 2),
};

export function climbingLine(s, b) {
  if (b === 1 && s >= 190 && s < 207) return clay;
  if (b === 2 && s >= 405 && s < 423) return gully;
}
