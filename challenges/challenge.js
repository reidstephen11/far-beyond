// Episode 1 challenges on Wire Ridge (challenges/PLAN.md). No page code here, so the test
// driver in challenges/verify.mjs runs exactly what the game runs.
import { stops, end } from '../ridge/route.js';

/**
 * On fumes rations, litres above idle. About three and a half times what the test driver burns
 * in crawl from the river to the hut (FJ40 0.29, Perentie 0.12, Triton 0.14, Rodeo 0.11,
 * Wildtrak 0.19, GQ 0.27, Jeep 0.17), so a hard drive without crawl still gets there (Wildtrak flat out 0.59).
 */
export const rations = { shortie: 1, perentie: 0.5, triton: 0.5, rodeo: 0.4, ranger: 0.7, gq: 1, jeep: 0.85 };

/** A restriction run: these controls refuse with the message given. Starts in high range, unlocked. */
const restrict = (banned) => (c) => {
  c.banned = banned;
  const v = c.vehicle;
  if (banned.range && v.transfer.mode === '4L') v.toggleRange();
  for (const axle of ['front', 'rear']) if (banned[axle] && v.differentials[axle]) v.toggleDiff(axle);
};

/**
 * Trucks the winching test driver (challenges/verify.mjs) gets to the hut on the harder runs.
 * The Perentie stops on The Staircase on Open diffs, and rolls 10 m past The Elbow in High range
 * only, where the ends of its bull bar catch a rock (16 Dec 2026).
 */
const provedWithWinch = {
  shortie: 'FJ40',
  triton: 'PPM Triton',
  rodeo: 'Rodeo',
  ranger: 'Wildtrak',
  gq: 'GQ Patrol',
  jeep: 'Wrangler TJ',
};

export const challenges = {
  hutrun: {
    id: 'hutrun',
    name: 'Hut run',
    rule: 'River to the hut. A retry from a stop is not counted.',
    score: 'time',
  },
  clean: {
    id: 'clean',
    name: 'Clean sheet',
    rule: 'River to the hut with the fewest damage hits. Time breaks a tie.',
    score: 'hits',
  },
  fumes: {
    id: 'fumes',
    name: 'On fumes',
    rule: 'River to the hut on a ration of fuel. Idling is free. Most left wins.',
    score: 'fuel',
    over: (c) => (c.vehicle.condition.fuel <= 0 ? 'ran out of fuel' : ''),
    /** A small tank for every new run object, burnt only above idle (crossing/simulation.js). */
    prepare(c, vehicle) {
      c.idleFree = true;
      c.vehicle.condition.fuel = rations[vehicle] ?? 0.5;
    },
  },
  opendiffs: {
    id: 'opendiffs',
    name: 'Open diffs',
    rule: 'River to the hut with both lockers switched off. Use the winch. Not in the Perentie.',
    score: 'time',
    trucks: provedWithWinch,
    testWinch: true,
    prepare: restrict({ front: 'Open diffs: no lockers', rear: 'Open diffs: no lockers' }),
  },
  barehands: {
    id: 'barehands',
    name: 'Bare hands',
    rule: 'River to the hut without the winch.',
    score: 'time',
    prepare: restrict({ winch: 'Bare hands: no winch' }),
  },
  highrange: {
    id: 'highrange',
    name: 'High range only',
    rule: 'River to the hut without low range. Not in the Perentie.',
    score: 'time',
    trucks: provedWithWinch,
    testWinch: true,
    prepare: restrict({ range: 'High range only: no low range' }),
  },
  // Breakdown runs: the same fault on the same wheel for everyone, set at the start.
  cv: {
    id: 'cv',
    name: 'Broken CV',
    rule: 'River to the hut with a broken front left CV joint. Unlocked, the front axle drives nothing; lock it for three-wheel drive.',
    score: 'time',
    testWinch: true,
    prepare: (c) => (c.vehicle.brokenDrive = [true, false, false, false]),
  },
  leak: {
    id: 'leak',
    name: 'Slow leak',
    rule: 'River to the hut with a slow leak in the front right tyre and no spare: flat in fifteen minutes. On the rim ends the run.',
    score: 'time',
    // Faster leaks stop the test driver on The Staircase once the tyre is half down.
    prepare: (c) => (c.leak = { wheel: 1, seconds: 900 }),
    over: (c) => (c.vehicle.condition.tyres[c.leak.wheel] <= 0 ? 'on the rim' : ''),
    note: (c) => 'tyre ' + Math.round(c.vehicle.condition.tyres[c.leak.wheel] * 100) + '%',
  },
  fan: {
    id: 'fan',
    name: 'Failing fan',
    rule: 'River to the hut with a failing thermo fan: the engine heats three times as fast. Boiling it ends the run.',
    score: 'time',
    // A steady crawl gets the hottest truck (the Perentie) to about 0.95 of boiling; wheelspin boils it.
    prepare: (c) => (c.vehicle.condition.heatGain = 3),
    over: (c) => (c.vehicle.condition.engineHeat > 1 ? 'boiled the engine' : ''),
    note: (c) => {
      const h = c.vehicle.condition.engineHeat;
      return h < 0.75 ? 'temp normal' : h < 0.85 ? 'running hot' : 'near boiling';
    },
  },
  alternator: {
    id: 'alternator',
    name: 'Dead alternator',
    rule: 'River to the hut on a winch battery that does not recharge: about forty seconds of hard pulling.',
    score: 'time',
    prepare(c) {
      c.battery = 1;
      c.batterySeconds = 40;
    },
    note: (c) => 'battery ' + Math.round(c.battery * 100) + '%',
  },
};
export const challengeIds = Object.keys(challenges);

/** Split points: each named stop after the river, then the hut (the game's own finish). */
export const splits = [...stops.slice(1), [end, 'The hut']];

/** The challenge a link asks for (?challenge=), or null. */
export const requested = (params) => challenges[params.get('challenge')] ?? null;

/** Why a challenge can't run on this drive, or '' when it can. */
export function unavailable({ offRidge, room, climb, def, vehicle }) {
  if (offRidge) return 'Challenges run on Wire Ridge';
  if (room) return 'Challenges are solo';
  if (climb) return 'Challenges start at the river';
  if (def?.trucks && !def.trucks[vehicle]) {
    const names = Object.values(def.trucks);
    const list =
      names.length < 3 ? names.join(' or the ') : names.slice(0, -1).join(', ') + ' or ' + names.at(-1);
    return `${def.name} is for the ${list}`;
  }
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

const sign = (d) => (d < 0 ? '−' : '+');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * How each kind of challenge is scored. `value` is read during the attempt, `lower` says which
 * way is better, `round` is the precision shown (equal after rounding means time decides).
 */
const scores = {
  time: {
    value: (a, c) => c.time,
    lower: true,
    round: (v) => Math.round(v * 10) / 10,
    text: formatTime,
    delta: formatDelta,
  },
  hits: {
    value: (a) => a.hits,
    lower: true,
    round: (v) => v,
    text: (n) => plural(n, 'hit'),
    delta: (d) => (d === 0 ? 'level' : sign(d) + plural(Math.abs(d), 'hit')),
  },
  fuel: {
    value: (a, c) => c.vehicle.condition.fuel,
    lower: false,
    round: (v) => Math.round(v * 100) / 100,
    text: (l) => l.toFixed(2) + ' L left',
    delta: (d) => (Math.abs(d) < 0.005 ? 'level' : sign(d) + Math.abs(d).toFixed(2) + ' L'),
  },
};
export const scoring = (def) => scores[def.score];

/** True when result `a` ({ value, time }) beats `b`. */
export function beats(def, a, b) {
  const k = scoring(def);
  const x = k.round(a.value),
    y = k.round(b.value);
  if (x !== y) return k.lower ? x < y : x > y;
  return a.time < b.time;
}

const key = (def, vehicle) => `far-beyond-challenge-${def.id}-${vehicle}`;

export function loadBest(def, vehicle, store) {
  try {
    const b = JSON.parse(store?.getItem(key(def, vehicle)) ?? 'null');
    if (!b || !Number.isFinite(b.time) || !Array.isArray(b.splits) || b.splits.length !== splits.length)
      return null;
    // Hut run bests from before stage 2 hold only times.
    if (def.score === 'time') return { ...b, value: b.time, marks: b.splits };
    return Number.isFinite(b.value) && Array.isArray(b.marks) && b.marks.length === splits.length ? b : null;
  } catch {
    return null;
  }
}

/** Two of the same part hit inside this many seconds count once (a scrape, not two knocks). */
const sameHit = 0.5;

/**
 * Follows one driver's attempts in one truck. The game makes a new run object on every
 * restart: one that starts at the river is a new attempt, one that starts at a later stop
 * (a retry) is not counted. Righting a rollover or getting stuck also ends the attempt.
 * Bests are kept per challenge and truck in `store` (localStorage in the game).
 */
export function tracker(def, vehicle, store) {
  const k = scoring(def);
  let best = loadBest(def, vehicle, store);
  let run = null,
    attempt = null;
  function begin(c) {
    run = c;
    def.prepare?.(c, vehicle);
    const fromRiver = !c.retries || c.retryAt <= stops[0][0];
    attempt = {
      times: [],
      marks: [],
      hits: 0,
      struck: new Map(),
      engine: c.vehicle?.condition.engine ?? 1,
      last: null,
      over: fromRiver ? '' : 'retried from a stop',
      result: null,
    };
  }
  const follow = (c) => {
    if (c !== run) begin(c);
    return attempt;
  };
  // Damage hits this step: cut tyres, bent corners, chassis knocks and crashes. The overheat
  // warning alone is not a hit; boiling the engine (health lost) is.
  function count(a, c) {
    for (const e of c.hits ?? []) {
      if (e.cause === 'overheat' && e.health >= a.engine) continue;
      const part = e.part + e.wheel;
      if (c.time - (a.struck.get(part) ?? -Infinity) >= sameHit) a.hits++;
      a.struck.set(part, c.time);
    }
    if (c.vehicle) a.engine = c.vehicle.condition.engine;
  }
  function finish(c) {
    const a = attempt;
    const value = k.value(a, c);
    while (a.times.length < splits.length) {
      a.times.push(c.time);
      a.marks.push(value);
    }
    const previous = best;
    const newBest = !previous || beats(def, { value, time: c.time }, previous);
    a.result = { time: c.time, value, previous, newBest };
    if (newBest) {
      best = {
        time: c.time,
        value,
        splits: a.times.slice(),
        marks: a.marks.slice(),
        date: new Date().toISOString(),
      };
      try {
        store?.setItem(key(def, vehicle), JSON.stringify(best));
      } catch {}
    }
    return { kind: 'finish', ...a.result };
  }
  /** "Hut run 4:51.2", "Clean sheet 2 hits · 5:02.1". */
  const headline = (value, time) =>
    def.name + ' ' + (def.score === 'time' ? formatTime(time) : k.text(value) + ' · ' + formatTime(time));
  return {
    def,
    get best() {
      return best;
    },
    /** Call after every simulation step. Returns a split or the finish when one happens. */
    update(c) {
      const a = follow(c);
      if (a.result || a.over) return null;
      count(a, c);
      if (c.jack?.state === 'righting') a.over = 'righted a rollover';
      else if (c.phase === 'stuck') a.over = (c.reason || 'stopped').toLowerCase();
      else if (def.over) a.over = def.over(c);
      if (a.over) return null;
      if (c.phase === 'finished') return finish(c);
      const i = a.times.length;
      // The hut is the game's own finish; the stops are crossed by distance up the track.
      if (i >= splits.length - 1 || c.s < splits[i][0]) return null;
      const value = k.value(a, c);
      a.times.push(c.time);
      a.marks.push(value);
      const before = best?.marks[i];
      a.last = {
        kind: 'split',
        name: splits[i][1],
        time: c.time,
        value,
        delta: before == null ? null : value - before,
      };
      return a.last;
    },
    /** The split card: title, the stop with this run's figure, and how it compares. */
    card(split) {
      const figure = def.score === 'time' ? formatTime(split.time) : k.text(split.value);
      return [
        def.name,
        split.name + '  ' + figure,
        split.delta === null ? 'First run in this truck' : k.delta(split.delta) + ' on your best',
      ];
    },
    /** The HUD's run panel: name, clock and a short note. */
    hud(c) {
      const a = follow(c);
      const r = a.result;
      let note;
      if (a.over) note = 'not counted';
      else if (r) note = r.newBest ? 'new best' : k.delta(r.value - r.previous.value);
      else if (def.score !== 'time') note = k.text(k.value(a, c));
      else if (def.note) note = def.note(c);
      else if (a.last) note = a.last.name + (a.last.delta == null ? '' : '  ' + formatDelta(a.last.delta));
      else note = best ? 'best ' + formatTime(best.time) : 'no best yet';
      return { name: def.name, seconds: r ? r.time : c.time, points: 0, note };
    },
    /** One line for the pause, stuck and finish screens. */
    summary(c, truck) {
      const a = follow(c);
      const r = a.result;
      if (r) {
        const head = headline(r.value, r.time);
        const p = r.previous;
        if (!p) return `${head} · First best for the ${truck}.`;
        if (def.score === 'time')
          return r.newBest
            ? `${head} · New best for the ${truck}, ${formatDelta(r.time - p.time)} on ${formatTime(p.time)}.`
            : `${head} · Best ${formatTime(p.time)} (${formatDelta(r.time - p.time)}).`;
        const was = k.text(p.value) + ' · ' + formatTime(p.time);
        return r.newBest ? `${head} · New best for the ${truck}, was ${was}.` : `${head} · Best ${was}.`;
      }
      if (a.over)
        return c.phase === 'finished'
          ? `${def.name} not counted: ${a.over}. Drive again for a counted run.`
          : `${def.name} not counted: ${a.over}. Back to the river starts a new run.`;
      const head = headline(k.value(a, c), c.time);
      return c.retryAt <= stops[0][0]
        ? `${head} so far. A retry starts a new run.`
        : `${head} so far. A retry from a stop isn't counted. Back to the river starts a new run.`;
    },
  };
}
