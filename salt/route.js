// Lake Reckoning, a made-up salt lake in the desert country around Kati Thanda (Lake Eyre), South Australia.
// A river in flood lies between the camp and the salt. How to cross both is up to the driver.
import { sweptTuning } from '../src/data/surfaces.ts';
import { camp, areas, finds, places, range, reach } from './plan.js';
import { material, softnessAt, waterAt, stream, waterEdge, out, shore, weakAt } from './terrain.js';
import { ground } from './grid.js';
import { rows, touching } from '../flinders/pads.js';

export { camp, areas, finds, range, places, waterAt };
export const id = 'salt',
  key = 'salt',
  name = 'Lake Reckoning',
  title = 'Salt and floodwater',
  destination = 'Far Camp';
/** No set direction and no line to follow. See flinders/route.js. */
export const open = true;
export const stages = places;
/** Out of reach. The far camp ends a timed run, not a distance. */
export const end = 1e6;
/** Places to find in a timed run, before the far camp. */
export const target = 3;
export const run = {
  name: 'Salt run',
  rule: 'Find any three places, then reach Far Camp.',
  tip: 'Find any three places, then cross the salt to Far Camp. Keep moving: a slow or spinning wheel goes through.',
  split: 'Place',
};
export const fence = reach + 16;
export const home = camp.stop;
/** Where the reflections on paint and glass are captured: x, s and height, over the salt. */
export const eye = [40, 20, 2.6];

const { hypot, min } = Math;
export const line = () => 0;
export const at = (stop) => places.find((p) => p.stop === stop) ?? camp;
export const stageAt = at;
export const height = (x, s) => ground().height(x, s);
export const softness = softnessAt;
export const surface = material;
export const contains = (x, s) => out(x, s) < fence + 6;
export const creeks = [];
export const creekDistance = (s, x = 0) => waterEdge(x, s);
export const depth = (x, s, h) => Math.max(0, (waterAt(x, s) ?? h) - h);
export const flow = stream;
/** Salt that wheels can go through, and floodwater strong enough to turn a truck (src/sim/vehicle). */
export const crust = { weakAt: (x, z) => weakAt(x, -z) };
export const flood = { turn: 2.4, surge: 0.22 };

export const narrow = new Set(['the-old-truck']);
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

/** Seconds at the bottom of its own holes before a truck is given up for lost. */
const LOST = 6;
/** Buried past saving, with no boards down and nobody close enough to pull it out. */
function buried(c) {
  const v = c.vehicle;
  // A truck on its side or roof has other troubles.
  if (!v.wheels || Math.abs(v.speed) > 0.3 || v.up().y < 0.5) return false;
  const deep = v.wheels.filter((w) => w.bog > 0.9).length;
  if (deep < 3 || c.tools?.planks.placed.length || c.winch?.attached) return false;
  return !c.anchors?.some((a) => a.kind === 'vehicle' && hypot(a.point.x - c.x, a.point.z + c.s) < 30);
}
export function progress(c) {
  c.found ??= 0;
  if (out(c.x, c.s) > fence) {
    c.reason = shore(c.x, c.s) < 0 ? 'Out in the open lake' : 'Lost in the dunes';
    return;
  }
  if (c.vehicle.swept >= sweptTuning.seconds) {
    c.reason = 'Swept away by the flood';
    return;
  }
  c.sinking = buried(c) ? (c.sinking ?? 0) + min(0.1, c.time - (c.sankAt ?? c.time)) : 0;
  c.sankAt = c.time;
  if (c.sinking > LOST) {
    c.reason = 'Down to the sills in salt';
    return;
  }
  if (c.reason || c.vehicle.up().y < 0.8) return;
  for (const a of areas) {
    if (!reached(c.found, a) && hypot(c.x - a.flag[0], c.s - a.flag[1]) < (a === range ? 13 : 7)) {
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
  // Reaching firm ground past the river moves the retry point without a word.
  for (const p of places)
    if (c.retryAt !== p.stop && c.time > 2 && hypot(c.x - p.x, c.s - p.s) < 9) c.retryAt = p.stop;
}
