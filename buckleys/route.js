// Buckley’s Hill, a made-up hill climb in western Victoria. “You’ve got Buckley’s” means no chance at all.
// The hill gets steeper all the way, and nothing is meant to reach the top. The score is how high you get.
import { ground } from './grid.js';
import { beside, material, out, top } from './terrain.js';
import { looseDrag, places, summit, yard } from './plan.js';
import { rows, touching } from '../flinders/pads.js';

export const id = 'buckleys',
  key = 'buckleys',
  name = 'Buckley’s Hill',
  title = 'You’ve got Buckley’s',
  destination = 'the top';
/** No line to follow. See flinders/route.js. */
export const open = true;
export { looseDrag, places, top };
export const stages = places,
  camp = yard,
  home = yard.stop;
/** Nothing to collect on the way. A run is scored on height alone. */
export const areas = [],
  target = 0;
export const visited = () => [];
export const end = 1e6;
export const run = {
  name: 'Hill climb',
  rule: 'Get as high as you can. Height is the score.',
  tip: 'Take a run-up and keep your speed. Follow the darker, packed ridges as they wind up: the loose clay between them drags at the wheels. Your highest point is your score.',
  split: '',
};
/** Rope and recovery boards would get anything to the top. */
const no = 'Not on Buckley’s Hill: drive it';
export const banned = { winch: no, boards: no, behind: no, collect: no };

const { max, hypot } = Math;
export const line = () => 0;
export const at = () => yard;
export const stageAt = at,
  nearest = at;
export const height = (x, s) => ground().height(x, s);
export const softness = () => 0;
export const surface = material;
export const contains = (x, s) => out(x, s) < 185;
export const creeks = [];
export const creekDistance = () => 60;
export const waterAt = () => null;
export const depth = () => 0;
export function flow(x, s, to) {
  to.x = to.z = 0;
  return to;
}
export const clearing = () => rows(yard);
export const headingAt = () => yard.heading;
export const sideBySide = (stop, spot, p) => touching(yard.heading, spot, p);

/** Metres climbed: the ground under the middle of the truck, measured from the yard. */
export const climbed = (x, s) => (s > 0 ? max(0, height(x, s)) : 0);
export function progress(c) {
  c.high ??= 0;
  if (hypot(c.x, c.s + 45) > 85 && c.s < 0) c.reason = 'Wrong way. The hill is behind you';
  else if (c.s >= 0 && beside(c.x, c.s) > 9) c.reason = 'Off the side of the hill';
  if (c.reason) return;
  const v = c.vehicle;
  // Only on its wheels: a truck thrown up the hill on its roof has not climbed it.
  if (v.up().y < 0.45 || v.wheels.filter((w) => w.contact).length < 2) return;
  c.high = max(c.high, climbed(c.x, c.s));
  if (c.s > summit) c.phase = 'finished';
}
