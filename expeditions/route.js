import * as cape from './cape.js';
import * as moab from './moab.js';
import * as smoko from '../smoko/route.js';
import * as cruiser from '../cruiser/route.js';
import * as flinders from '../flinders/route.js';
import * as kimberley from '../kimberley/route.js';
import * as salt from '../salt/route.js';
import * as buckleys from '../buckleys/route.js';

const selected =
  !['fraser', 'tasmania'].includes(import.meta.env.MODE) &&
  new URLSearchParams(globalThis.location?.search).get('track');
export const expedition = ['cape', 'cape-york', 'capeyork'].includes(selected)
  ? course(cape)
  : selected === 'moab'
    ? course(moab)
    : selected === 'smoko'
      ? course(smoko)
      : selected === 'cruiser'
        ? course(cruiser)
        : selected === 'flinders'
          ? flinders
          : selected === 'kimberley'
            ? kimberley
            : selected === 'salt'
              ? salt
              : selected === 'buckleys'
                ? buckleys
                : null;
/** The open track chosen, or null on the ones with a line to follow. */
export const country = expedition?.open ? expedition : null;

export function course(route) {
  const { stages, line, end, section, waterAt } = route;
  const stageAt = (s) => stages.findLast((h) => s >= h.stop) ?? stages[0];
  const sample = (x, s) => section(s)(x - line(s));
  return {
    ...route,
    stageAt,
    creekDistance(s) {
      return route.creeks?.reduce((d, c) => Math.min(d, Math.max(0, Math.abs(s - c.s) - c.half)), 100) ?? 100;
    },
    height: (x, s) => sample(x, s).y,
    softness: (x, s) => sample(x, s).soft,
    surface: (x, s) => sample(x, s).type,
    // Six places on each dry shelf. Keep the approach clear for a trailer.
    clearing(stop, reverse = false) {
      return [0, reverse ? 7 : -7].flatMap((ds) =>
        [0, -3.15, 3.15].map((side) => {
          // Some shelves are shorter on the right. Tuck that pair in so the back truck isn't over the edge.
          if (side > 0 && route.tight?.includes(stop)) {
            if (reverse) return [stop + (ds ? 5.6 : -1), ds ? 2.7 : side];
            if (ds) return [stop - 6.6, 2.7];
          }
          return [stop + ds, side];
        }),
      );
    },
    progress(c) {
      const dx = c.x - line(c.s);
      const { distance } = sample(c.x, c.s);
      if (distance > 14 || c.s < -30 || c.s > end + 12) {
        c.reason = route.offTrack;
        return;
      }
      if (c.trip) return c.trip.progress(c);
      if (c.reason || Math.abs(dx) > 3.25 || c.vehicle.up().y < 0.8 || c.depth > 0.04) return;
      c.retryAt = Math.max(c.retryAt, stageAt(c.s).stop);
      if (c.s >= end) c.phase = 'finished';
    },
    // The same water level is used for the engine intake, spray and tyres.
    depth(x, s, h) {
      return Math.max(0, (waterAt(x, s) ?? h) - h);
    },
  };
}
