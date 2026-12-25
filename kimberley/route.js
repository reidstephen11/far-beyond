// Pentecost River, a made-up stretch of the real one in the Kimberley, Western Australia. The far camp
// is in sight from the start. How to get there, and what to look for on the way, is up to the driver.
import { camp, areas, finds, places, range, reach } from './plan.js';
import { material, softnessAt, waterAt, stream, waterEdge, out } from './terrain.js';
import { ground } from './grid.js';
import { rows, touching } from '../flinders/pads.js';

export { camp, areas, finds, range, places, waterAt };
export const id = 'kimberley',
  key = 'kimberley',
  // Room names have to fit in the relay's 40 characters.
  room = 'kimb',
  name = 'The Kimberley',
  title = 'Pentecost River',
  destination = 'Range Camp';
/** No set direction and no line to follow. See flinders/route.js. */
export const open = true;
export const stages = places;
/** Out of reach. The far camp ends a timed run, not a distance. */
export const end = 1e6;
/** Places to find in a timed run, before the far camp. */
export const target = 3;
export const run = {
  name: 'River run',
  rule: 'Find any three places, then reach Range Camp.',
  tip: 'Find any three places, then cross to Range Camp under the red cliffs. Take any line you like.',
  split: 'Place',
};
export const fence = reach + 16;
export const home = camp.stop;
/** Where the reflections on paint and glass are captured: x, s and height, over the river. */
export const eye = [44, -40, 3.4];

const { hypot } = Math;
export const line = () => 0;
export const at = (stop) => places.find((p) => p.stop === stop) ?? camp;
export const stageAt = at;
export const height = (x, s) => ground().height(x, s);
export const softness = softnessAt;
export const surface = material;
export const contains = (x, s) => out(x, s) < fence + 8;
export const creeks = [];
export const creekDistance = (s, x = 0) => waterEdge(x, s);
export const depth = (x, s, h) => Math.max(0, (waterAt(x, s) ?? h) - h);
export const flow = stream;

export const narrow = new Set(['palm-gorge', 'drovers-island']);
export function clearing(stop) {
  const p = at(stop);
  return rows(p, narrow.has(p.id));
}
export const nearest = (x, s) =>
  places.reduce((a, b) => (hypot(b.x - x, b.s - s) < hypot(a.x - x, a.s - s) ? b : a));
export const headingAt = (x, s) => nearest(x, s).heading;
export const sideBySide = (stop, [s, x], p) => touching(headingAt(x, s), [s, x], p);

/** Every place reached is one bit, so the save and the other drivers need one number. */
export const reached = (bits, a) => !!((bits ?? 0) & (1 << areas.indexOf(a)));
/** The places found, not counting the far camp. */
export const visited = (bits = 0) => finds.filter((a) => reached(bits, a));
export function progress(c) {
  c.found ??= 0;
  if (out(c.x, c.s) > fence) {
    c.reason = 'Lost in the ranges';
    return;
  }
  if (c.reason || c.vehicle.up().y < 0.8) return;
  for (const a of areas) {
    if (!reached(c.found, a) && hypot(c.x - a.flag[0], c.s - a.flag[1]) < (a === range ? 13 : 5.5)) {
      if (a === range && c.timed) {
        if (visited(c.found).length < target) continue;
        c.phase = 'finished';
      }
      c.found |= 1 << areas.indexOf(a);
      c.retryAt = a.stop;
      c.foundNews = a;
      c.flagNews = a.name;
    }
  }
  // Reaching the level ground on a far bank moves the retry point without a word.
  for (const p of places)
    if (c.retryAt !== p.stop && c.time > 2 && hypot(c.x - p.x, c.s - p.s) < 9) c.retryAt = p.stop;
}
