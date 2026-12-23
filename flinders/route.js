// Quandong Station, a made-up run in the Flinders Ranges, South Australia. Unlike the other
// tracks it has no line to follow. Each area has a pad to start from and a flag to reach.
import { camp, areas, places as pads, reach } from './plan.js';
import { start, markers, grid, race, lapAt, place, HALF, out as distance } from './circuit.js';
import { material, softnessAt, waterAt, creekAt, stream } from './terrain.js';
import { ground } from './grid.js';

export { camp, areas, reach, waterAt };
/** Everywhere the map can start you: camp, the ten areas and the race circuit. */
export const places = [...pads, start];
export const circuit = start;
export const id = 'flinders',
  key = 'flinders',
  name = 'Flinders Ranges',
  title = 'Quandong Station',
  destination = 'Camp';
/** No set direction, no finish. The rest of the game asks for this before assuming either. */
export const open = true;
export const stages = places;
export const end = reach;
/** Flags needed in a timed run, before driving back to camp. */
export const target = 5;
/** The run ends out here. The Narrows runs a little way into the ranges, so allow for its flag. */
export const fence = reach + 15;
/** Camp is home. Retry anywhere else goes back to the last area reached. */
export const home = camp.stop;

const { hypot, sin, cos, PI, min } = Math;
export const line = () => 0;
export const at = (stop) =>
  places.find((p) => p.stop === stop) ?? markers.find((p) => p.stop === stop) ?? camp;
export const stageAt = at;
export const height = (x, s) => ground().height(x, s);
export const softness = softnessAt;
export const surface = material;
export const contains = (x, s) => distance(x, s) < fence + 8;
export const creeks = [];
export const creekDistance = (s, x = 0) => creekAt(x, s)?.d ?? 60;
export const depth = (x, s, h) => Math.max(0, (waterAt(x, s) ?? h) - h);
export function flow(x, s, out) {
  return stream(x, s, out);
}

/** Six places on each pad, in two rows of three facing the obstacle. */
export function clearing(stop) {
  if (stop >= start.stop) return grid(stop);
  const p = at(stop),
    h = (p.heading * PI) / 180;
  // The creek pads are narrow, so trucks line up in pairs.
  const narrow = p.id === 'gum-creek' || p.id === 'the-narrows';
  return Array.from({ length: 6 }, (_, i) => {
    const across = narrow ? (i % 2 ? 3.1 : 0) - (i > 1 ? 1.5 : 0) : [0, -3.3, 3.3][i % 3];
    const along = narrow ? -6.7 * Math.floor(i / 2) : -6.8 * Math.floor(i / 3);
    return [p.s + along * cos(h) - across * sin(h), p.x + along * sin(h) + across * cos(h)];
  });
}
/** Would a truck put down at this spot touch the one at p? Trucks here face the obstacle, not north. */
export function sideBySide(stop, [s, x], p) {
  const h = (headingAt(x, s) * PI) / 180,
    ds = p.s - s,
    dx = p.x - x;
  return Math.abs(ds * cos(h) + dx * sin(h)) < 6.5 && Math.abs(dx * cos(h) - ds * sin(h)) < 2.65;
}
/** Which way a truck faces when it is put down here. */
export function headingAt(x, s) {
  const lap = lapAt(x, s);
  if (lap && lap.d < HALF) return place(lap.l).heading;
  return nearest(x, s).heading;
}
export const nearest = (x, s) =>
  places.reduce((a, b) => (hypot(b.x - x, b.s - s) < hypot(a.x - x, a.s - s) ? b : a));

// Areas reached are kept as a set of bits, so the save and the other drivers need one number.
export const visited = (bits = 0) => areas.filter((_, i) => bits & (1 << i));
export function progress(c) {
  c.found ??= 0;
  if (distance(c.x, c.s) > fence) {
    c.reason = 'Beyond the station fence';
    return;
  }
  if (c.reason || c.vehicle.up().y < 0.8) return;
  for (const [i, a] of areas.entries()) {
    // Reaching a flag counts from any side. Finding a pad only moves the retry point.
    if (!(c.found & (1 << i)) && hypot(c.x - a.flag[0], c.s - a.flag[1]) < 4.6) {
      c.found |= 1 << i;
      c.retryAt = a.stop;
      c.foundNews = a;
      c.flagNews = a.name;
    }
    if (c.retryAt !== a.stop && hypot(c.x - a.x, c.s - a.s) < 8) c.retryAt = a.stop;
  }
  // Laps are for free play and racing friends. They don't move a timed run's retry place.
  if (!c.timed) race(c);
  if (hypot(c.x - camp.x, c.s - camp.s) < 11) {
    if (c.time > 2) c.retryAt = camp.stop;
    // Free play carries on. A timed run ends back at camp with enough flags.
    if (c.timed && visited(c.found).length >= min(target, areas.length)) c.phase = 'finished';
  }
}
