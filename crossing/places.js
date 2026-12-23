// Where each driver in a room restarts at a stop, as [metres up the track, metres right of its centre].
import { expedition } from '../expeditions/route.js';
import { coffs, clearing as bay } from '../coffs/route.js';
import { fraser, waterAt as islandWater } from '../fraser/route.js';
import { tas, waterAt as tasWater } from '../tasmania/route.js';
import { glass } from '../glasshouse/route.js';
import { clearing as shelf } from '../ridge/route.js';
import { training } from '../training/route.js';
import { road, ground, staged, start } from './drive.js';

export function drySpot(s) {
  const x = road(s);
  // Tasmania's stops are far enough from level ground to need a longer search (retry.js). Leave out
  // steep parts where a parked truck slides, and both ends of the track, where the drive would finish.
  if (tas) {
    const rise = ground(road(s + 1.4), s + 1.4) - ground(road(s - 1.4), s - 1.4);
    if (s < start + 2 || s > staged.end || Math.abs(rise) > 0.65) return false;
  }
  const water = expedition ? expedition.waterAt(x, s) : fraser ? islandWater(x, s) : tas ? tasWater(x, s) : 0;
  return water == null || ground(x, s) >= water;
}
/** These tracks queue trucks along the road (retry.js). The others have six places chosen at each stop. */
export const queued = (stop, trip) => training || (fraser && !trip) || (tas && stop !== trip?.origin);
export function places(stop, trip) {
  if (trip)
    return Array.from({ length: 6 }, (_, i) => trip.spot(stop, i)).filter(([s]) => glass || drySpot(s));
  return expedition ? expedition.clearing(stop) : coffs ? bay(stop) : shelf(stop);
}
