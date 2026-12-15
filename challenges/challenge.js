// Episode 1 challenges on Wire Ridge (challenges/PLAN.md). No page code here, so the test
// driver in challenges/verify.mjs runs exactly what the game runs.
import { stops, end } from '../ridge/route.js';

export const challenges = {
  hutrun: { id: 'hutrun', name: 'Hut run', rule: 'River to the hut. A retry from a stop is not counted.' },
};
export const challengeIds = Object.keys(challenges);

/** Split points: each named stop after the river, then the hut (the game's own finish). */
export const splits = [...stops.slice(1), [end, 'The hut']];

/** The challenge a link asks for (?challenge=), or null. */
export const requested = (params) => challenges[params.get('challenge')] ?? null;

/** Why a challenge can't run on this drive, or '' when it can. */
export function unavailable({ offRidge, room, climb }) {
  if (offRidge) return 'Challenges run on Wire Ridge';
  if (room) return 'Challenges are solo';
  if (climb) return 'Challenges start at the river';
  return '';
}

/** 75.04 → "1:15.0", as the HUD's run clock shows it. */
export function formatTime(seconds) {
  // Round first, so 9.96 reads 0:10.0 and 59.96 reads 1:00.0.
  const tenths = Math.round(seconds * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths - m * 600) / 10;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

/** Against the best: "−1.2" ahead, "+1.2" behind. */
export const formatDelta = (d) => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(1);

const key = (def, vehicle) => `far-beyond-challenge-${def.id}-${vehicle}`;

export function loadBest(def, vehicle, store) {
  try {
    const b = JSON.parse(store?.getItem(key(def, vehicle)) ?? 'null');
    return b && Number.isFinite(b.time) && Array.isArray(b.splits) && b.splits.length === splits.length
      ? b
      : null;
  } catch {
    return null;
  }
}

/**
 * Follows one driver's attempts in one truck. The game makes a new run object on every
 * restart: one that starts at the river is a new attempt, one that starts at a later stop
 * (a retry) is not counted. Righting a rollover or getting stuck also ends the attempt.
 * Bests are kept per challenge and truck in `store` (localStorage in the game).
 */
export function tracker(def, vehicle, store) {
  let best = loadBest(def, vehicle, store);
  let run = null,
    attempt = null;
  function begin(c) {
    run = c;
    const fromRiver = !c.retries || c.retryAt <= stops[0][0];
    attempt = { times: [], last: null, over: fromRiver ? '' : 'retried from a stop', result: null };
  }
  const follow = (c) => {
    if (c !== run) begin(c);
    return attempt;
  };
  function finish(c) {
    const a = attempt;
    while (a.times.length < splits.length) a.times.push(c.time);
    const previous = best;
    const newBest = !previous || c.time < previous.time;
    a.result = { time: c.time, previous, newBest };
    if (newBest) {
      best = { time: c.time, splits: a.times.slice(), date: new Date().toISOString() };
      try {
        store?.setItem(key(def, vehicle), JSON.stringify(best));
      } catch {}
    }
    return { kind: 'finish', ...a.result };
  }
  return {
    def,
    get best() {
      return best;
    },
    /** Call after every simulation step. Returns a split or the finish when one happens. */
    update(c) {
      const a = follow(c);
      if (a.result || a.over) return null;
      if (c.jack?.state === 'righting') a.over = 'righted a rollover';
      else if (c.phase === 'stuck') a.over = (c.reason || 'stopped').toLowerCase();
      if (a.over) return null;
      if (c.phase === 'finished') return finish(c);
      const i = a.times.length;
      // The hut is the game's own finish; the stops are crossed by distance up the track.
      if (i >= splits.length - 1 || c.s < splits[i][0]) return null;
      a.times.push(c.time);
      const before = best?.splits[i];
      a.last = {
        kind: 'split',
        name: splits[i][1],
        time: c.time,
        delta: before == null ? null : c.time - before,
      };
      return a.last;
    },
    /** The HUD's run panel: name, clock and a short note. */
    hud(c) {
      const a = follow(c);
      const r = a.result;
      let note;
      if (a.over) note = 'not counted';
      else if (r) note = r.newBest ? 'new best' : formatDelta(r.time - r.previous.time);
      else if (a.last) note = a.last.name + (a.last.delta == null ? '' : '  ' + formatDelta(a.last.delta));
      else note = best ? 'best ' + formatTime(best.time) : 'no best yet';
      return { name: def.name, seconds: r ? r.time : c.time, points: 0, note };
    },
    /** One line for the pause, stuck and finish screens. */
    summary(c, truck) {
      const a = follow(c);
      const r = a.result;
      const head = def.name + ' ' + formatTime(r ? r.time : c.time);
      if (r && r.newBest)
        return r.previous
          ? `${head} · New best for the ${truck}, ${formatDelta(r.time - r.previous.time)} on ${formatTime(r.previous.time)}.`
          : `${head} · First best for the ${truck}.`;
      if (r)
        return `${head} · Best ${formatTime(r.previous.time)} (${formatDelta(r.time - r.previous.time)}).`;
      if (a.over)
        return c.phase === 'finished'
          ? `${def.name} not counted: ${a.over}. Drive again for a counted run.`
          : `${def.name} not counted: ${a.over}. Back to the river starts a new run.`;
      return c.retryAt <= stops[0][0]
        ? `${head} so far. A retry starts a new run.`
        : `${head} so far. A retry from a stop isn't counted. Back to the river starts a new run.`;
    },
  };
}
