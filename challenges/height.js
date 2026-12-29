// Runs scored on how high a truck gets (Buckley’s Hill). There is no finish: a run goes on until the
// driver starts again or rolls over, and its highest point counts. Backing down for another go is allowed.
import { country } from '../expeditions/route.js';

const HILL = 'buckleys';
export const heightScored = country?.id === HILL;
export const metres = (v) => (Math.max(0, Math.round(v * 10)) / 10).toFixed(1) + ' m';
/** Seconds without gaining height, and the least height, before the result is shown. */
const SETTLED = 1.6,
  WORTH = 3;

const HIGHEST = 'far-beyond-buckleys-highest';
/**
 * The spots where the two flags stand (buckleys/flags.js): the best this truck has done under the
 * rules being driven, and the highest any truck has been under any rules. Each is { value, x, s, truck }.
 */
export const spots = { mine: null, highest: null };
/** The hill has been reshaped a few times. Heights and flags from an earlier one mean nothing on this one. Raise this if it changes again. */
const SHAPE = 4;
export const sameHill = (b) => b?.hill === SHAPE;
const isSpot = (b) => sameHill(b) && [b.value, b.x, b.s].every(Number.isFinite);
if (heightScored)
  try {
    const kept = JSON.parse(localStorage.getItem(HIGHEST) ?? 'null');
    if (isSpot(kept)) spots.highest = kept;
  } catch {
    // Private windows can refuse storage. The flags still work for this drive.
  }

/** What runs here, and how each is described. The rest need a finish, a clock or a winch. */
const kinds = {
  hutrun: { rule: country?.run.rule, tip: country?.run.tip },
  boat: {
    rule: 'Tow the boat as high as you can.',
    tip: 'Tow the boat as high as you can. Roll the trailer and the run ends.',
  },
  opendiffs: {
    rule: 'Both diff locks are off.',
    tip: 'Both diff locks are off. Keep all four wheels on the ground as you climb.',
  },
  highrange: {
    rule: 'Low range is off.',
    tip: 'Low range is locked out. You need speed for this one, so choose where to spend it.',
  },
  cv: { rule: 'No drive to the front left wheel.' },
};
/** Whether a challenge can't be run on a track because that track is scored on height. */
export const needsFinish = (def, route) => route === HILL && !Object.hasOwn(kinds, def.id);
export function scoreHeight(challenges) {
  for (const [id, words] of Object.entries(kinds)) Object.assign(challenges[id], words, { score: 'height' });
}

/** The same calls as `tracker` in challenge.js. `records` loads and saves the best for this truck. */
export function heightTracker({ def, vehicle, tip, records }) {
  let run = null,
    a = null,
    best = null,
    mode = '';
  const round = (v) => Math.round(v * 10) / 10;
  const worth = (v) => round(v) >= WORTH;
  function compare(c) {
    mode = c.vehicle?.difficulty ?? 'assisted';
    best = records.load(mode);
    a.before = best;
    spots.mine = isSpot(best) ? best : null;
  }
  function begin(c) {
    if (a) save();
    run = c;
    c.timed = true;
    a = { high: 0, time: 0, x: 0, s: 0, over: '', still: 0, shown: 0, saved: 0, before: null };
    compare(c);
    def.prepare?.(c, vehicle);
  }
  function save() {
    if (!worth(a.high) || (best && round(a.high) <= round(best.value))) return;
    best = {
      time: a.time,
      value: a.high,
      splits: [a.time],
      marks: [a.high],
      x: a.x,
      s: a.s,
      hill: SHAPE,
      truck: tracker.truck,
      date: new Date().toISOString(),
    };
    records.save(best, mode);
    spots.mine = best;
    if (spots.highest && round(a.high) <= round(spots.highest.value)) return;
    spots.highest = best;
    try {
      localStorage.setItem(HIGHEST, JSON.stringify(best));
    } catch {}
  }
  function follow(c) {
    if (c !== run) begin(c);
    else if (c.phase === 'ready' && c.vehicle?.difficulty && c.vehicle.difficulty !== mode) compare(c);
    return a;
  }
  const newBest = () => worth(a.high) && (!a.before || round(a.high) > round(a.before.value));
  const against = () =>
    newBest()
      ? a.before
        ? 'New best · was ' + metres(a.before.value)
        : 'First best in this truck'
      : a.before
        ? 'Best ' + metres(a.before.value)
        : '';
  const tracker = {
    def,
    tip,
    /** The truck's name, for its flags. */
    truck: '',
    get best() {
      return best;
    },
    /** Call after every simulation step. Returns a result to show whenever the climb has stopped. */
    update(c) {
      const wasOver = follow(c).over;
      if (wasOver) return null;
      const high = c.high ?? 0;
      if (round(high) > round(a.high)) a.still = c.time;
      if (high > a.high) {
        a.high = high;
        a.time = c.time;
        a.x = c.x;
        a.s = c.s;
      }
      if (c.jack?.state === 'righting') a.over = 'rolled over';
      else if (c.phase === 'stuck') a.over = (c.reason || 'stopped').toLowerCase();
      else if (c.phase === 'finished') a.over = 'reached the top';
      if (a.over) {
        save();
        return null;
      }
      if (c.time - a.still < SETTLED) return null;
      save();
      if (!worth(a.high) || round(a.high) <= a.shown + 0.4) return null;
      a.shown = round(a.high);
      return { kind: 'split', value: a.high };
    },
    card: () => [def.name, metres(a.high), against()],
    /** Changing the rules part way up would not be fair, but starting again always is. */
    counting: (c) => !follow(c).over,
    hud(c) {
      follow(c);
      const record =
        best && !newBest() ? 'best ' + metres(best.value) : newBest() ? 'new best' : 'no best yet';
      return {
        name: def.name,
        seconds: c.time,
        figure: metres(a.high),
        points: 0,
        note: a.over ? 'run over' : def.note && c.phase === 'driving' ? def.note(c) + ' · ' + record : record,
        tip: c.phase === 'ready' ? tip : '',
      };
    },
    summary(c, truck) {
      follow(c);
      const head = def.name + ' ' + metres(a.high);
      if (newBest())
        return `${head} · ${a.before ? 'New best' : 'First best'} for the ${truck}${a.before ? ', was ' + metres(a.before.value) : ''}.`;
      if (a.before) return `${head} · Best for the ${truck} ${metres(a.before.value)}.`;
      return worth(a.high) ? head + '.' : `${head} · Climb at least ${WORTH} m for a score.`;
    },
  };
  return tracker;
}
