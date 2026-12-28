import { expedition, country } from '../expeditions/route.js';
import { returnTrip } from '../crossing/return.js';
import { coffs } from '../coffs/route.js';
// Shared by the browser and the driving tests.
import { fraser } from '../fraser/route.js';
import { tas } from '../tasmania/route.js';
import { glass } from '../glasshouse/route.js';
import { course, points, splits, splitName, wire, route as currentRoute, restart } from './track.js';
import { fuelAllowances } from './fuel.js';
import { heightScored, heightTracker, metres, needsFinish, sameHill, scoreHeight } from './height.js';
export { splits };

const fuelRoute = expedition?.key ?? currentRoute;
export const rations = fuelAllowances(fuelRoute);
const moabFuel = currentRoute === 'moab';
const fuelScale = moabFuel ? 1000 : 100;
const fuelAmount = (litres) => {
  const units = Math.round(litres * fuelScale);
  if (moabFuel) return (litres > 0 && !units ? '<1' : units) + ' mL';
  return (litres > 0 && !units ? '<0.01' : (units / 100).toFixed(2)) + ' L';
};

const longTrack = tas || fraser || expedition?.id === 'cape' || country;
const leakMinutes = wire ? 11 : longTrack ? 25 : 15;
// Full-throttle low-range tests on Wire Ridge put these trucks close to the
// Perentie (94% peak). Keep the existing settings on the three other climbs.
const wireHeat = {
  shortie: 3.45,
  perentie: 3,
  jeep: 4.6,
  willys: 3, // Use the untested-vehicle default.
  rodeo: 4,
  triton: 4.1,
  gq: 4,
  ranger: 4.3,
  sooty80: 4,
};
const fanHeat = (vehicle) => (wire ? (wireHeat[vehicle] ?? 3) : longTrack ? 2 : 3);
const batteryMinutes = wire
  ? 7
  : coffs || glass || ['moab', 'smoko', 'cruiser'].includes(expedition?.id)
    ? 9
    : 0;

/** A restriction run: these controls refuse with the message given. Starts in high range, unlocked. */
const restrict = (banned) => (c) => {
  c.banned = { ...c.banned, ...banned };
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
  sooty80: 'Sooty',
};

export const challenges = {
  hutrun: {
    id: 'hutrun',
    name: country
      ? country.run.name
      : expedition
        ? expedition.id === 'moab'
          ? expedition.title
          : expedition.id === 'smoko'
            ? 'Tower run'
            : expedition.id === 'cruiser'
              ? 'Telecom run'
              : 'Telegraph run'
        : coffs
          ? 'Spur run'
          : fraser
            ? 'Beach run'
            : tas
              ? 'Lighthouse run'
              : glass
                ? 'Lookout run'
                : 'Hut run',
    rule: country
      ? country.run.rule
      : expedition
        ? 'Race to ' + expedition.destination + '.'
        : coffs
          ? 'Race up six climbs to Pacific Lookout.'
          : fraser
            ? 'Race from the lake to the beach.'
            : tas
              ? 'Stop between the white posts.'
              : glass
                ? 'Beat your time to each lookout.'
                : 'Beat your time from the river to the hut.',
    tip: country
      ? country.run.tip
      : expedition
        ? expedition.id === 'moab'
          ? expedition.obstacle.hint
          : expedition.id === 'smoko'
            ? 'Climb out of the mist to the old fire tower. Finish between the flags.'
            : expedition.id === 'cruiser'
              ? 'Get up Telecom Hill by any line. Finish between the flags.'
              : 'Cross the creeks and finish beyond Nolan’s Brook. Both lines at Gunshot count.'
        : coffs
          ? 'Climb Sawtooth Spur to the lookout. Find a foothold for each tyre on the broken ledges.'
          : fraser
            ? 'Race from Lake McKenzie to the surf. Drive between the orange flags to finish.'
            : tas
              ? 'Race to Breaker Head. Stop between the white posts to finish.'
              : glass
                ? 'Finish at any lookout. Each of the three finishes has its own best time.'
                : 'Race from the river to the hut. Each stop shows how you compare with your best run.',
    score: 'time',
  },
  boat: {
    id: 'boat',
    name: 'Boat Run',
    rule: 'Tow the boat. Keep the trailer upright.',
    tip: 'Tow the boat to the finish. Swing wide and brake early. Roll the trailer and the run ends.',
    score: 'time',
    prepare: (c) => c.towBoat(),
    note(c) {
      const t = c.trailer;
      if (t.jackknifed) return 'Pull forward to straighten';
      if (t.tyres.includes(0)) return 'Flat trailer tyre';
      const tilt = Math.round(t.tiltDeg());
      return tilt >= 35 ? `Ease off · ${tilt}°` : `Trailer tilt ${tilt}°`;
    },
  },
  clean: {
    id: 'clean',
    name: 'Clean sheet',
    rule: 'Finish with the fewest damaging hits.',
    tip: 'Minimise hits to the engine, tyres and suspension. Dents alone don’t count. Time breaks a tie.',
    score: 'hits',
  },
  fumes: {
    id: 'fumes',
    name: 'On fumes',
    rule: 'Start with {fuel}. Most left wins.',
    tip: 'You start with {fuel}. Idling is free. Finish with the most fuel left.',
    score: 'fuel',
    rations,
    revised: () => true,
    over: (c) => (c.vehicle.condition.fuel <= 0 ? 'ran out of fuel' : ''),
    /** A small tank for every new run object, burnt only above idle (crossing/simulation.js). */
    prepare(c, vehicle) {
      c.idleFree = true;
      c.fuelRation = this.rations[vehicle];
      c.vehicle.condition.fuel = c.fuelRation;
    },
  },
  opendiffs: {
    id: 'opendiffs',
    name: 'Open diffs',
    rule: glass ? 'No diff locks. Try the Patrol on West Spur.' : 'Both diff locks are off. You can winch.',
    tip: glass
      ? 'Both diff locks are off. Try West Spur in the Patrol and winch up the ledges.'
      : 'Both diff locks are off for the whole run. Use the winch if you lose grip.',
    score: 'time',
    trucksByRoute: { wire: provedWithWinch },
    testWinch: true,
    prepare: restrict({ front: 'Open diffs: no lockers', rear: 'Open diffs: no lockers' }),
  },
  barehands: {
    id: 'barehands',
    name: 'Bare hands',
    rule: glass ? 'No winch. Try the Jeep on Split Rock.' : 'Finish without using the winch.',
    tip: glass
      ? 'No winch. Try the Jeep in low range. Take the right fork, then left up Split Rock.'
      : 'The winch is out of bounds. Use low range and lock the diffs for grip.',
    score: 'time',
    prepare: restrict({ winch: 'Bare hands: no winch' }),
  },
  highrange: {
    id: 'highrange',
    name: 'High range only',
    rule: 'Low range is off. You can winch.',
    tip: 'Low range is locked out. Use the winch if you stall on a climb.',
    score: 'time',
    trucksByRoute: { wire: provedWithWinch },
    testWinch: true,
    prepare: restrict({ range: 'High range only: no low range' }),
  },
  // Breakdown runs: the same fault on the same wheel for everyone, set at the start.
  cv: {
    id: 'cv',
    name: 'Broken CV',
    rule: glass ? 'Front left loses drive. Try the Jeep on Split Rock.' : 'No drive to the front left wheel.',
    tip: 'The front left CV is broken from the start. Lock the front diff to get three-wheel drive.',
    note: (c) => (c.vehicle.differentials.front && c.vehicle.transfer.mode !== '2H' ? '3WD' : 'rear drive'),
    score: 'time',
    testWinch: true,
    prepare: (c) => (c.vehicle.brokenDrive = [true, false, false, false]),
  },
  leak: {
    id: 'leak',
    name: 'Slow leak',
    rule: `Front right tyre flat in ${leakMinutes} minutes.`,
    tip: wire
      ? `The front right tyre goes flat in ${leakMinutes} minutes. Winch early if you get stuck in Split Gully.`
      : `The front right tyre leaks from the start. Finish before it goes flat in ${leakMinutes} minutes.`,
    // The Wildtrak cleared the ledge in Split Gully with one pull.
    testWinch: wire,
    score: 'time',
    // Keep more than half the tyre through The Staircase at a steady crawl.
    revised: () => wire,
    prepare(c) {
      c.leak = { wheel: 1, seconds: leakMinutes * 60 };
      c.banned = { ...c.banned, mend: 'Slow leak: no tyre repairs' };
    },
    over: (c) => (c.vehicle.condition.tyres[c.leak.wheel] <= 0 ? 'on the rim' : ''),
    note: (c) => 'tyre ' + Math.ceil(c.vehicle.condition.tyres[c.leak.wheel] * 100) + '%',
  },
  fan: {
    id: 'fan',
    name: 'Failing fan',
    rule: 'Ease off when hot. Boiling ends the run.',
    revised: (vehicle) => wire && fanHeat(vehicle) !== 3,
    tip: 'Ease off when the temperature climbs. Let the engine cool before the next ledge. Boiling ends the run.',
    score: 'time',
    prepare: (c, vehicle) => (c.vehicle.condition.heatGain = fanHeat(vehicle)),
    over: (c) => (c.vehicle.condition.engineHeat > 1 ? 'boiled the engine' : ''),
    note: (c) => {
      const h = c.vehicle.condition.engineHeat;
      if (h < 0.75) return 'temp normal';
      return Math.floor(h * 100) + '% · ' + (h < 0.85 ? 'hot' : 'ease off');
    },
  },
  alternator: {
    id: 'alternator',
    name: 'Dead alternator',
    rule: batteryMinutes
      ? `${batteryMinutes} min of charge. Winching drains it faster.`
      : 'About 40 seconds of hard winching.',
    tip: batteryMinutes
      ? `You have ${batteryMinutes} minutes. Each second at full winch load costs another ${(batteryMinutes * 60) / 40} seconds. A flat battery ends the run.`
      : 'The alternator is already dead. You have about 40 seconds of hard winching and no recharge.',
    score: 'time',
    revised: () => !!batteryMinutes,
    over: (c) => (batteryMinutes && c.battery <= 0 ? 'flat battery' : ''),
    prepare(c) {
      c.battery = 1;
      c.batterySeconds = 40;
      c.batteryLife = batteryMinutes * 60;
    },
    note: (c) => 'battery ' + Math.ceil(c.battery * 100) + '%',
  },
};
// Buckley’s Hill has no finish, so the runs that make sense there are scored on height.
if (heightScored) scoreHeight(challenges);

/** Show the same fuel allowance in the garage and at the start. */
export const explain = (def, vehicle, field = 'tip') =>
  def.rations ? def[field].replace('{fuel}', fuelAmount(def.rations[vehicle])) : def[field];

/** The challenge a link asks for (?challenge=), or null. */
export function requested(params, id = params.get('challenge')) {
  if (!Object.hasOwn(challenges, id)) return null;
  const def = challenges[id];
  const trip = returnTrip(params);
  if (!trip) return def;
  // The fixed lookout is known from the start, including on the shared trail.
  if (id === 'fumes') return { ...def, trip, rations: fuelAllowances(fuelRoute, trip) };
  const back = { ...def, trip, revised: null };
  if (id === 'hutrun') {
    back.name = 'Return run';
    back.rule = 'Race back to ' + trip.to + '.';
    back.tip = trip.from + ' to ' + trip.to + '. Beat your time on the return trip.';
  }
  if (glass && id === 'opendiffs') {
    back.rule = 'Both diff locks are off. You can winch.';
    back.tip = 'Both diff locks are off. Use the winch if you lose grip.';
  }
  if (glass && id === 'barehands') {
    back.rule = 'Finish without using the winch.';
    back.tip = 'Use low range and both locks. Lay boards over the deep ruts.';
  }
  if (glass && id === 'cv') back.rule = 'No drive to the front left wheel.';
  return back;
}

/** Why a challenge can't run on this drive, or '' when it can. */
export function unavailable({ room, climb, def, vehicle, route = currentRoute }) {
  if (room) return 'Challenges are solo';
  if (climb) return 'Challenges start at the beginning of the track';
  if (def && needsFinish(def, route)) return def.name + ' isn’t run on Buckley’s Hill';
  const trucks = def?.trucksByRoute?.[route];
  if (trucks && !trucks[vehicle]) {
    const names = Object.values(trucks);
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
    round: (v) => Math.round(v * fuelScale) / fuelScale,
    text: (l) => fuelAmount(l) + ' left',
    delta: (d) => (Math.round(Math.abs(d) * fuelScale) === 0 ? 'level' : sign(d) + fuelAmount(Math.abs(d))),
  },
  height: {
    value: (a, c) => c.high ?? 0,
    lower: false,
    round: (v) => Math.round(v * 10) / 10,
    text: metres,
    delta: (d) => sign(d) + metres(Math.abs(d)),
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

// Separate changed rules without deleting older scores or moving unaffected records.
const key = (def, vehicle, path, weather, style, difficulty) =>
  `far-beyond-challenge-${path === 'wire' ? '' : path + '-'}${def.id}-${vehicle}${def.revised?.(vehicle) ? '-v2' : ''}` +
  (weather ? '-' + weather : '') +
  // Preserve the original MB records for the open vehicle.
  (vehicle === 'willys' && (style === 'canvas' || style === 'down') ? '-' + style : '') +
  // Existing records were all set with the low-range suspension assist.
  (difficulty === 'realistic' ? '-realistic' : '');

function recordCourse(def, c) {
  return def.trip ? (glass ? 'glasshouse' : course()) + '-' + def.trip.key : course(c);
}

export function loadBest(def, vehicle, store, path = recordCourse(def), weather, style, difficulty) {
  if (!path) return null;
  try {
    const b = JSON.parse(store?.getItem(key(def, vehicle, path, weather, style, difficulty)) ?? 'null');
    if (!b || !Number.isFinite(b.time) || !Array.isArray(b.splits) || b.splits.length !== splits.length)
      return null;
    if (def.score === 'height' && !sameHill(b)) return null;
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
 * restart: one that starts at the beginning is a new attempt, one that starts at a later stop
 * (a retry) is not counted. Righting a rollover or getting stuck also ends the attempt.
 * Bests are kept per challenge and truck in `store` (localStorage in the game).
 */
export function tracker(def, vehicle, store, weather, style) {
  const k = scoring(def);
  const climb = expedition?.id === 'moab' ? expedition : null;
  const tip =
    explain(def, vehicle) +
    (climb && (def.id !== 'hutrun' || def.trip)
      ? climb.obstacle.id === 'escalator'
        ? ' Stay in the crack past all three holes.'
        : ' Pass through the notch.'
      : '');
  if (def.score === 'height')
    return heightTracker({
      def,
      vehicle,
      tip,
      records: {
        load: (mode) => loadBest(def, vehicle, store, course(), weather, style, mode),
        save(best, mode) {
          try {
            store?.setItem(key(def, vehicle, course(), weather, style, mode), JSON.stringify(best));
          } catch {}
        },
      },
    });
  const trip = def.trip;
  const direction = trip ? -1 : 1;
  const gates = trip ? trip.points.slice(1) : splits.slice(0, -1);
  const again = trip ? 'Back to the start' : restart;
  const atStart = (c) =>
    country
      ? !c.found && c.retryAt === country.home
      : trip
        ? c.retryAt === trip.origin
        : c.retryAt <= points[0][0];
  let path = recordCourse(def);
  let difficulty = 'assisted';
  let best = loadBest(def, vehicle, store, path, weather, style, difficulty);
  function compare(c) {
    const next = recordCourse(def, c);
    const mode = c.vehicle?.difficulty ?? 'assisted';
    if (next !== path || mode !== difficulty) {
      path = next;
      difficulty = mode;
      best = loadBest(def, vehicle, store, path, weather, style, difficulty);
    }
  }
  let run = null,
    attempt = null;
  function begin(c) {
    run = c;
    if (glass && !trip) c.scored = true;
    if (country) c.timed = true;
    compare(c);
    def.prepare?.(c, vehicle);
    const fromStart = !c.retries || atStart(c);
    attempt = {
      times: [],
      marks: [],
      feature: climb && trip ? climb.features.length - 1 : 0,
      hits: 0,
      struck: new Map(),
      engine: c.vehicle?.condition.engine ?? 1,
      last: null,
      over: fromStart ? '' : 'retried from a stop',
      result: null,
    };
  }
  const follow = (c) => {
    if (c !== run) begin(c);
    // Changing difficulty before the clock starts must not reapply faults or hitch a second trailer.
    else if (c.phase === 'ready' && c.vehicle?.difficulty && c.vehicle.difficulty !== difficulty) compare(c);
    return attempt;
  };
  // Damage hits this step: cut tyres, bent corners, chassis knocks and crashes. The overheat
  // warning alone is not a hit; boiling the engine (health lost) is.
  function count(a, c) {
    for (const e of c.hits ?? []) {
      if (e.cause === 'overheat' && e.health >= a.engine) continue;
      // The hit that let the tyre down has been counted. Driving on it is no new hit.
      if (e.cause === 'drivenOn') continue;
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
        store?.setItem(key(def, vehicle, path, weather, style, difficulty), JSON.stringify(best));
      } catch {}
    }
    return { kind: 'finish', ...a.result };
  }
  /** "Hut run 4:51.2", "Clean sheet 2 hits · 5:02.1". */
  const headline = (value, time) =>
    def.name + ' ' + (def.score === 'time' ? formatTime(time) : k.text(value) + ' · ' + formatTime(time));
  return {
    def,
    tip,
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
      if (climb?.features[a.feature] !== undefined && climb.atFeature(a.feature, c.x, c.s))
        a.feature += direction;
      if (c.phase === 'finished') {
        if (climb?.features[a.feature] !== undefined) {
          a.over = 'missed ' + climb.featureName(a.feature);
          return null;
        }
        compare(c);
        return finish(c);
      }
      const i = a.times.length;
      // Only the game can mark the finish, including stopping between the posts in Tasmania.
      if (
        i >= gates.length ||
        (trip
          ? c.retryAt > gates[i][0]
          : country
            ? country.visited(c.found).length < gates[i][0]
            : c.s < gates[i][0])
      )
        return null;
      const value = k.value(a, c);
      a.times.push(c.time);
      a.marks.push(value);
      compare(c);
      const before = best?.marks[i];
      a.last = {
        kind: 'split',
        name: trip ? gates[i][1] : splitName(i, c),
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
        path === null
          ? 'Each lookout has its own best'
          : split.delta === null
            ? 'First run in this truck'
            : k.delta(split.delta) + ' on your best',
      ];
    },
    counting(c) {
      const a = follow(c);
      return !a.over && !a.result;
    },
    /** The HUD's run panel: name, clock and a short note. */
    hud(c, touch = false) {
      const a = follow(c);
      const r = a.result;
      const next = climb?.features[a.feature];
      // The rule stays in Pause. Only quiet the title and old split/best
      // on phones, never a live score, a fault or an instruction to return.
      const brief = touch && c.phase === 'driving' && c.time >= 5;
      let note;
      if (a.over) note = 'not counted';
      else if (next !== undefined && direction * (c.s - next) > 0.65)
        note = 'Return to ' + climb.featureName(a.feature);
      else if (r) note = r.newBest ? 'new best' : k.delta(r.value - r.previous.value);
      else if (def.score !== 'time') note = k.text(k.value(a, c));
      else if (def.note) note = def.note(c);
      else if (brief && c.time - (a.last?.time ?? 0) >= 5) note = '';
      else if (a.last) note = a.last.name + (a.last.delta == null ? '' : '  ' + formatDelta(a.last.delta));
      else note = !path ? 'any lookout' : best ? 'best ' + formatTime(best.time) : 'no best yet';
      return {
        name: brief ? '' : def.name,
        seconds: r ? r.time : c.time,
        points: 0,
        note,
        tip: c.phase === 'ready' && !a.over ? tip : '',
      };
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
          : `${def.name} not counted: ${a.over}. ${again} starts a new run.`;
      const head = headline(k.value(a, c), c.time);
      const retry = atStart(c)
        ? 'A retry starts a new run.'
        : `A retry from a stop isn't counted. ${again} starts a new run.`;
      const earlier =
        def.revised?.(vehicle) &&
        loadBest(
          { ...def, revised: null },
          vehicle,
          store,
          path,
          def.rations ? weather : undefined,
          style,
          difficulty,
        );
      const oldTime = earlier
        ? ` Earlier rules · ${def.rations ? k.text(earlier.value) + ' · ' : ''}${formatTime(earlier.time)} (kept separately).`
        : '';
      return `${head} so far. ${retry}${oldTime}`;
    },
  };
}
