// Like the landscape, the course for a scored run is fixed when the page loads.
import { stops, end } from '../ridge/route.js';
import { tas, stages as bogs, end as coast } from '../tasmania/route.js';
import { glass, stages as clearings, branch, ends } from '../glasshouse/route.js';
import { destinations } from '../glasshouse/forks.js';

export const track = tas ? 'Tasmania' : glass ? 'Glasshouse' : 'Wire Ridge';
export const wire = !tas && !glass;
export const restart = wire ? 'Back to the river' : 'Back to the start';
export const finish = tas ? 'Breaker Head' : glass ? 'any lookout' : 'the hut';
export const points = tas ? bogs.map(({ stop, name }) => [stop, name]) : glass ? clearings : stops;
export const splits = [...points.slice(1), [tas ? coast : glass ? Math.max(...ends) : end, finish]];

// Don't compare runs on the shared approach with a best from an arbitrary fork.
// The last fork is at 292 m. At the finish the actual lookout always decides.
export function course(c) {
  if (tas) return 'tasmania';
  if (!glass) return 'wire';
  if (!c || (c.s < 305 && !c.lookout)) return null;
  return 'glasshouse-' + branch(c.x, c.s);
}

export function splitName(i, c) {
  const [s, name] = splits[i];
  if (!glass) return name;
  const path = branch(c.x, c.s);
  if (i === splits.length - 1) return destinations[path];
  return s === 292 && path === 0 ? 'West Spur' : name;
}
