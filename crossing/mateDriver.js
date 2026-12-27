// How a computer mate drives Wire Ridge (crossing/mate.js runs the truck).
//
// It has only the controls a player has. It gets stuck because it sometimes picks a poor line, not
// because the game says so: the ground, the tyres and the mud decide. Then it does what a driver
// would: back up and have another go, and if that fails, ask for help.
import { steering } from '../ridge/line.mjs';
import { at } from '../ridge/route.js';
import { clamp, finish, road } from './drive.js';

export const mateTuning = {
  /** Truck to truck along the track (m): stop this close, and set off again past the second. */
  near: 10,
  far: 13,
  /** Leading, wait for the player when they drop this far back, until they are this close (m). */
  waitAt: 32,
  goAt: 20,
  /** Trying to move this long (s) and getting less than this far (m) is stuck. */
  stuckFor: 5,
  stuckWithin: 0.8,
  /** Most goes at an obstacle before asking for help, and how often it asks after the first. */
  tries: 2,
  /** Pulls that don't get it out of one place before it gives up and goes round. */
  pulls: 3,
  asksEarly: 0.5,
  /** How hot the engine gets before it stops to let it cool, and how cool before it goes on (0.5 is normal). */
  hot: 0.97,
  cool: 0.88,
  /** Longest rope it will hook up (m), and how close a pull brings the trucks. */
  reach: 27,
  close: 6.8,
  /** Dragging the player this far back (m) means they are on poor ground: it lets go. */
  dragged: 2.5,
  /** A pull on the player's truck is done once it has moved this far (m). */
  freed: 4,
  /** Top speed (m/s) between the hard parts, and on them. */
  cruise: 2.6,
  crawl: 1.35,
};

/**
 * Places with a line that looks all right and often isn't: [from, to, the poor line (ridge/line.mjs), how
 * often it takes it, with the diff locks forgotten]. Not the creek: a truck off the gravel there is washed
 * down into the deep, which is no fun for either driver.
 */
export const traps = [
  [78, 101, '1.2', 0.6],
  [138, 168, '0', 0.6],
  [214, 247, 'centre', 0.6],
  [323, 336, '0', 0.5],
];

/** These need the same extra room at Split Gully's ledge as the Patrol does (ridge/line.mjs). */
const WIDE = ['willys', 'bigbronco', 'f150', 'xlt'];
const lineFor = ({ vehicle }) => (WIDE.includes(vehicle.tuning.id) ? 'gq' : vehicle.tuning.id);

/** Where it parks at the end: ahead of the player beside the hut's track, or behind them. */
const HOME = { lead: [413, 2.85], follow: [finish - 13, 0] };
/** Anywhere past here counts as having made it. */
const ARRIVED = finish - 16;

export function mateDriver({ random = Math.random, say }) {
  const T = mateTuning;
  // Always leave it at least one poor choice, so there is something to do together.
  const plan = traps.map((trap) => ({ trap, poor: random() < trap[3] }));
  if (!plan.some((p) => p.poor)) plan[Math.floor(random() * plan.length)].poor = true;

  let state = 'drive',
    order = 'follow',
    clock = 0,
    tries = 0,
    best = 0,
    slow = 0,
    from = 0,
    furthest = 0,
    still = 0,
    yours = 0,
    fails = 0,
    failedAt = null,
    parked = true,
    cooling = false,
    remembers = false,
    playerFrom = null,
    stuckAt = null,
    told = {};
  function to(next) {
    state = next;
    clock = 0;
    slow = 0;
  }
  /** Say something, but not the same thing again within a while. */
  function remark(key, text, every = 15) {
    if (told[key] !== undefined && told.time - told[key] < every) return;
    told[key] = told.time;
    say(text);
  }
  told.time = 0;

  const placeName = (s) => at(Math.max(10, s))[1];
  const flat = (a, b) => Math.hypot(a.x - b.x, a.s - b.s);

  /** The line to steer: its own choice at a hard place, and the good one after a failed go. */
  function lineAt(s) {
    const here = plan.find(({ trap: [a, b] }) => s > a - 4 && s < b);
    return here?.poor ? here.trap[2] : 'main';
  }
  /** It has been pulled out, or helped: take the good line past this place. */
  function learn(s) {
    for (const p of plan) if (s > p.trap[0] - 14 && s < p.trap[1] + 6) p.poor = false;
  }

  /** Steer for a point `side` metres right of the track's centre. */
  function steerFor(c, side) {
    const s = c.s + 4;
    const a = Math.atan2(road(s) + side - c.x, 4) - c.yaw;
    return clamp(2.3 * Math.atan2(Math.sin(a), Math.cos(a)), -1, 1);
  }
  /** Steer down the track in reverse, where the wheel goes the other way. */
  function backwards(c) {
    const s = c.s - 5;
    return clamp(-2 * (Math.atan2(c.x - road(s), 5) - c.yaw), -1, 1);
  }
  /** Throttle or brake for a speed. Climbing, or down in the mud, it takes all the throttle it needs. */
  function pace(c, target) {
    const short = target - c.v;
    if (short < -0.6) return -clamp((-short - 0.6) * 0.5);
    const throttle = clamp(0.4 + short * 0.9 + (c.vehicle.forward().y > 0.08 ? 0.35 : 0));
    // Wheels spinning on the spot only dig and heat the engine.
    return c.spin > 0.7 && c.v < 0.5 ? Math.min(throttle, 0.65) : throttle;
  }
  const inTrap = (s) => traps.some(([a, b]) => s > a && s < b);
  const hard = (s) => s < 62 || plan.some(({ trap: [a, b] }) => s > a - 5 && s < b + 3) || s > 340;

  function drive(c, you, input, dt) {
    const gap = you.s - c.s;
    const leading = order === 'lead';
    // Told to go ahead, but the player's truck is in front of it.
    const passing = leading && gap > -6.5 && gap < 14;
    // Told to follow, but it is in front: pull over so the player can come past.
    const yielding = !leading && gap < -1;
    const home = HOME[leading || yielding ? 'lead' : 'follow'];
    const left = home[0] - c.s;
    if (left < 0.5) {
      to('home');
      return;
    }

    const locked = remembers || lineAt(c.s) === 'main';
    if (c.vehicle.differentials.front !== locked && Math.abs(c.v) < 1.6)
      for (const axle of ['front', 'rear']) c.vehicle.differentials[axle] = locked;

    let axis = steering(c, lineFor(c), lineAt(c.s));
    let speed = hard(c.s) ? T.crawl : T.cruise;
    if (left < 22) {
      axis = steerFor(c, home[1] * clamp((22 - left) / 12));
      speed = T.crawl;
    }

    if (passing) {
      const side = you.x - road(you.s);
      const room = Math.abs(side) > 0.9;
      if (gap < 9 && gap > 0 && (!room || Math.abs(you.v) > 0.5)) {
        remark('room', 'Pull over to one side and stop, and I’ll come past.');
        parked = true;
      } else {
        parked = false;
        if (room) axis = steerFor(c, side > 0 ? side - 2.7 : side + 2.7);
        speed = 1;
      }
    } else if (yielding) {
      parked = gap < -T.near || gap > -8;
      if (Math.abs(you.v) < 0.5 && gap > -14) remark('pass', 'I’ve pulled over. Come past me.', 40);
      axis = steerFor(c, -1.6);
      // Get off the middle first, then wait.
      if (c.x - road(c.s) > -1.1 && c.s - from < 10) parked = false;
      else parked = true;
      speed = 1;
    } else if (leading) {
      const back = -gap;
      parked = parked ? back > T.goAt : back > T.waitAt;
      if (parked) remark('waiting', 'I’ll wait here for you.', 60);
    } else {
      parked = parked ? gap < T.far : gap < T.near;
      // Close up behind them gently.
      speed = Math.min(speed, Math.max(0.7, (gap - T.near) * 0.5));
      if (gap > 30) speed = Math.max(speed, hard(c.s) ? T.crawl : 3.2);
    }
    // The player is backing up for another go: get out of the way.
    if (!leading && gap > 0 && gap < T.near + 1 && you.v < -0.2) {
      input.drive = c.v < -1.4 ? 0 : -0.6;
      input.axis = backwards(c);
      best = c.s;
      slow = 0;
      return;
    }
    if (parked) {
      input.hold = true;
      if (c.v > 0.4) input.drive = -0.5;
      best = c.s;
      slow = 0;
      return;
    }
    // A bog can take a lot of throttle. Lift off before the engine cooks.
    const heat = c.vehicle.condition.engineHeat ?? 0.5;
    if (cooling ? heat > T.cool : heat > T.hot) {
      if (!cooling) remark('hot', 'Getting hot. I’ll let it cool down a bit.', 60);
      cooling = true;
      input.hold = true;
      return;
    }
    cooling = false;
    // The second go is with a bit more speed.
    if (tries === 1) speed *= 1.5;
    input.axis = axis;
    input.drive = pace(c, speed);
    if (c.s > best + T.stuckWithin) {
      best = c.s;
      slow = 0;
      // Well past the last trouble.
      if (stuckAt !== null && c.s > stuckAt + 6) {
        tries = 0;
        stuckAt = null;
        remembers = false;
      }
    } else if ((slow += dt) > T.stuckFor) {
      stuckAt = stuckAt === null ? c.s : Math.max(stuckAt, c.s);
      if (++tries > T.tries || (tries === 1 && random() < T.asksEarly)) call(c);
      else {
        if (tries === 1) remark('try', 'Lost it here. I’ll back up and have another go.');
        from = c.s;
        to('back');
      }
    }
  }
  /** A pull that didn't work: another go on the good line, or give up on the place. */
  function failed(c, text) {
    learn(c.s);
    if (failedAt === null || Math.abs(c.s - failedAt) > 12) fails = 0;
    failedAt = c.s;
    if (++fails >= T.pulls) {
      to('beaten');
      say('This one’s got me beaten. I’ll go round and meet you further up.');
      return;
    }
    say(text);
    tries = T.tries - 1;
    from = c.s;
    to('back');
  }
  function call(c) {
    say(`I’m stuck at ${placeName(c.s)}. Can you give me a hand?`);
    to('stuck');
    from = c.s;
    // It remembers the diff locks about now.
    remembers = true;
    for (const axle of ['front', 'rear']) c.vehicle.differentials[axle] = true;
  }

  return {
    get state() {
      return state;
    },
    get order() {
      return order;
    },
    /** Parked at the end of the track. */
    get home() {
      return state === 'home';
    },
    get waiting() {
      return state === 'drive' && parked;
    },
    plan,
    /** A new truck for it, after a restart or being brought back. */
    fresh(c) {
      to('drive');
      tries = 0;
      stuckAt = null;
      best = from = c.s;
      parked = true;
    },
    /** The player's truck jumped to another place: any rope between them is gone. */
    letGo(c) {
      c.winch.detach();
      if (['hooked', 'come', 'pull', 'anchor'].includes(state)) this.fresh(c);
    },
    swap(c, you) {
      order = order === 'follow' ? 'lead' : 'follow';
      told = { time: told.time };
      from = best = c.s;
      slow = 0;
      parked = false;
      if (state === 'home' && c.s < ARRIVED) to('drive');
      if (order === 'follow') return 'Righto, you go ahead.';
      return you.s > c.s ? 'Righto, I’ll come past you.' : 'Righto, I’ll go ahead.';
    },
    /**
     * The mate button. What it does depends on who needs help. `rope(c)` hooks the mate's winch to the
     * back of the player's truck and returns null, or says why not.
     */
    help(c, you, rope) {
      if (state === 'hooked' || state === 'pull') {
        c.winch.detach();
        if (state === 'pull') this.fresh(c);
        else to('stuck');
        return 'Righto, letting go.';
      }
      if (state === 'come' || state === 'anchor') {
        this.fresh(c);
        return 'No worries. Carrying on.';
      }
      if (state === 'out' || state === 'beaten') return null;
      if (state === 'stuck') {
        if (c.towed) return 'You’re hooked on. Pull away.';
        if (you.s < c.s) return 'Hook your winch on the back of me.';
        const trouble = rope(c);
        if (trouble) return trouble;
        to('hooked');
        from = furthest = c.s;
        still = 0;
        yours = you.s;
        return 'Hooked on to you. Handbrake on and hold still.';
      }
      playerFrom = null;
      to('come');
      tries = 0;
      return you.s > c.s ? 'Hang on, I’ll hook on and pull you back.' : 'Hang on, I’ll back up to you.';
    },
    /** One physics step: the controls it holds. `you` is the player's truck. */
    think(c, you, rope, dt) {
      const input = { drive: 0, axis: 0 };
      clock += dt;
      told.time += dt;
      // On its side: use the jack, as a player would.
      if (c.jack.state !== 'idle') {
        input.jack = true;
        remark('rolled', 'Whoops. Rolled it. Give me a minute.');
        if (state === 'drive' || state === 'back') this.fresh(c);
        return input;
      }
      const v = c.vehicle;
      const gap = you.s - c.s;

      // The player has hooked their winch to it: help them, driving the way they pull.
      if (c.towed && state !== 'come' && state !== 'anchor') {
        if (state === 'drive' || state === 'back') {
          from = c.s;
          to('stuck');
        }
        const ahead = you.hook === 'front';
        input.drive = ahead ? 0.6 : -0.5;
        input.axis = ahead ? steering(c, lineFor(c), 'main') : 0;
        if (Math.abs(c.s - from) > 3.5) remark('free', 'That’s got me. You can unhook.', 8);
        return input;
      }

      if (state === 'drive') drive(c, you, input, dt);
      else if (state === 'back') {
        input.drive = -0.8;
        if (clock > 5 || from - c.s > 4 || (clock > 1 && gap < 0 && gap > -7)) {
          to('drive');
          best = c.s;
          parked = false;
          if (tries >= T.tries) learnSome(c.s);
        }
      } else if (state === 'stuck') {
        input.hold = true;
        if (Math.abs(c.s - from) > 2.5) {
          // Someone has pulled it off the obstacle. Go again on the better line.
          learn(c.s);
          say('Beauty, thanks. I’ll take the other line.');
          this.fresh(c);
          from = c.s;
        }
      } else if (state === 'hooked') {
        // Don't drag the player down on top of it.
        const sliding = you.v < -0.25;
        if (sliding) remark('sliding', 'You’re sliding back. Drive ahead and I’ll winch along with you.', 12);
        input.winchIn = !sliding;
        input.drive = 0.55;
        input.axis = steering(c, lineFor(c), 'main');
        // All the way past the hard part, or right up behind the player.
        if (yours - you.s > T.dragged) {
          c.winch.detach();
          failed(c, 'I’m only dragging you back. I’ll try another line.');
          return input;
        }
        if (c.s > furthest + 0.4) {
          furthest = c.s;
          still = 0;
        } else if (!sliding) still += dt;
        const free = c.s - from > 5 && v.up().y > 0.88 && !inTrap(c.s);
        if (!c.winch.attached || free || gap < T.close || still > 14) {
          c.winch.detach();
          if (gap < T.close || (free && c.s - from > 1.5)) {
            learn(c.s);
            say('Beauty, I’m out. Thanks, mate.');
            this.fresh(c);
          } else {
            // It slipped the rope, or it is wedged against something. Back off it and come at it on the better line.
            failed(c, 'That’s not shifting me. I’ll back off and try another line.');
          }
        }
      } else if (state === 'come') {
        const ahead = gap < 0;
        const d = flat(c, you);
        // Behind them, it needs a run of rope to pull with.
        if (!ahead && d < T.close + 6 && clock < 12) {
          input.drive = c.v < -1.2 ? 0 : -0.5;
        } else if (ahead ? d < 15 : d < T.close + 8) {
          input.hold = true;
          if (Math.abs(c.v) < 0.15) {
            if (ahead) {
              say('Right, hook on to me. I’ll hold.');
              to('anchor');
            } else {
              const trouble = rope(c);
              if (trouble) {
                say(trouble);
                this.fresh(c);
              } else {
                say('Hooked on. Pulling you back.');
                playerFrom = { x: you.x, s: you.s };
                to('pull');
              }
            }
          }
        } else if (clock > 40) {
          say('I can’t get to you from here.');
          this.fresh(c);
        } else if (ahead) {
          input.drive = c.v < -1.2 ? 0 : -0.55;
          input.axis = backwards(c);
        } else {
          input.axis = steering(c, lineFor(c), 'main');
          input.drive = pace(c, T.crawl);
        }
      } else if (state === 'pull') {
        input.hold = true;
        input.winchIn = true;
        const moved = flat(you, playerFrom);
        if (!c.winch.attached || moved > T.freed || flat(c, you) < T.close || clock > 40) {
          c.winch.detach();
          say(moved > 1.5 ? 'That’s got you. Have another go.' : 'No good. It won’t budge from here.');
          this.fresh(c);
        }
      } else if (state === 'anchor') {
        input.hold = true;
        if (clock > 90 && !you.pulling) this.fresh(c);
      } else if (state === 'home' || state === 'beaten') {
        input.hold = true;
        if (c.v > 0.3) input.drive = -0.5;
      }
      return input;
    },
    /** Its truck is wrecked or off the track. */
    lost(c) {
      if (state === 'out') return;
      c.winch.detach();
      learn(c.s);
      to('out');
      say(`${c.reason || 'That’s me done'}. I need bringing back.`);
    },
    learn,
  };
  /** The last go before asking for help is on the same poor line half the time, and a better one the other. */
  function learnSome(s) {
    if (random() < 0.35) learn(s);
  }
}
