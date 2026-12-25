import { expedition, country } from '../expeditions/route.js';
import * as spur from '../coffs/route.js';
const { coffs } = spur;
// Like the landscape, the course for a scored run is fixed when the page loads.
import { fraser, stages as island, end as beach } from '../fraser/route.js';
import { stops, end } from '../ridge/route.js';
import { tas, stages as bogs, end as coast } from '../tasmania/route.js';
import { glass, stages as clearings, branch, ends } from '../glasshouse/route.js';

export const track = expedition
  ? expedition.name
  : coffs
    ? 'Coffs Harbour'
    : fraser
      ? 'Fraser Island'
      : tas
        ? 'Tasmania'
        : glass
          ? 'Glasshouse'
          : 'Wire Ridge';
export const route = expedition
  ? expedition.id
  : coffs
    ? 'coffs'
    : fraser
      ? 'fraser'
      : tas
        ? 'tas'
        : glass
          ? 'glass'
          : 'wire';
export const wire = route === 'wire';
export const restart = fraser ? 'Back to the lake' : wire ? 'Back to the river' : 'Back to the start';
export const finish = expedition
  ? expedition.destination
  : coffs
    ? 'Pacific Lookout'
    : fraser
      ? 'the beach'
      : tas
        ? 'Breaker Head'
        : glass
          ? 'any lookout'
          : 'the hut';
// The open track counts flags in whichever order they are reached.
export const points = country
  ? [
      [country.home, 'Camp'],
      ...Array.from({ length: country.target }, (_, i) => [i + 1, country.run.split + ' ' + (i + 1)]),
    ]
  : expedition || coffs || fraser || tas
    ? (expedition ? expedition.stages : coffs ? spur.stages : fraser ? island : bogs).map(
        ({ stop, name }) => [stop, name],
      )
    : glass
      ? clearings
      : stops;
export const splits = [
  ...points.slice(1),
  [
    expedition
      ? expedition.end
      : coffs
        ? spur.end
        : fraser
          ? beach
          : tas
            ? coast
            : glass
              ? Math.max(...ends)
              : end,
    finish,
  ],
];

// Don't compare runs on the shared approach with a best from an arbitrary fork.
// The last fork is at 292 m. At the finish the actual lookout always decides.
export function course(c) {
  if (expedition) return expedition.key ?? expedition.id;
  if (coffs) return 'coffs';
  if (fraser) return 'fraser';
  if (tas) return 'tasmania';
  if (!glass) return 'wire';
  if (!c || (c.s < 305 && !c.lookout)) return null;
  return 'glasshouse-' + branch(c.x, c.s);
}

export function splitName(i, c) {
  if (country) return c.foundNews.name;
  const [s, name] = splits[i];
  if (!glass) return name;
  const path = branch(c.x, c.s);
  return s === 292 && path === 0 ? 'West Spur' : name;
}
