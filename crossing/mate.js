// Drive with a mate (?mate=gq): a second truck, driven by the computer, in the same game.
//
// It is multiplayer with both ends in one place. The mate's truck has its own full simulation, the same
// as the player's, and the two are joined by crossing/online.js: each stands in the other's physics, and
// winches pull both ways. Both leave ruts in the same ground.
import { online } from './online.js';
import { create, step } from './simulation.js';
import { mateDriver, mateTuning } from './mateDriver.js';
import { finish, road } from './drive.js';
import { clearing, stops, at as stopAt } from '../ridge/route.js';
import { vehicles } from '../src/data/vehicles.ts';

/** Where they start on the beach: [distance up the track, metres right of centre]. */
const START = { follow: [3, 0], lead: [19, 0] };

/** The mate's truck from a link, or null. */
export function mateFor(params) {
  const id = params.get('mate');
  return id && Object.hasOwn(vehicles, id) ? id : null;
}

export function mate({ R, obstacles, scene, vehicle, paint, id, weather, difficulty, say, random }) {
  // The drive's own clock (ms). It stops when the player pauses.
  let now = 0;
  const time = () => now;
  const ends = [
    { me: 'you', seat: 0, time },
    { me: 'mate', seat: 1, time, unseen: true },
  ];
  ends.forEach((end, i) => (end.send = (m) => ends[1 - i].hear?.(m)));
  const net = online({ room: 'mate', vehicle, paint, scene, local: ends[0] });
  const far = online({ room: 'mate', vehicle: id, scene, local: ends[1] });
  // Each has heard of the other before the first message.
  ends[0].hear({ k: 'join', id: 'mate', seat: 1 });
  ends[1].hear({ k: 'join', id: 'you', seat: 0 });

  const driver = mateDriver({ random, say: (text) => say(text) });
  let c = null,
    player = null;
  const you = { s: 0, x: 0, v: 0, hook: null, pulling: false };
  function look() {
    you.s = player.s;
    you.x = player.x;
    you.v = player.v;
    const w = player.winch;
    you.pulling = w.attached && w.anchor.peer === 'mate';
    you.hook = you.pulling ? w.anchor.at : null;
  }
  function put([s, side], env) {
    c?.physics.free();
    c = create(R, obstacles, id, s, side, weather, null, undefined, env.churn, env.soil);
    c.vehicle.difficulty = difficulty();
    // Low range all day, and crawl off: it works the throttle itself.
    while (c.vehicle.transfer.mode !== '4L') c.vehicle.toggleRange();
    far.attach(c);
    driver.fresh(c);
    far.tell(c);
  }
  /** Hook the mate's winch to the back of the player's truck. */
  function rope() {
    if (Math.abs(player.v) > 0.6) return 'Stop first, then I’ll hook on.';
    const anchor = c.anchors.find((a) => a.kind === 'vehicle' && a.at === 'tow');
    if (!anchor) return 'I can’t reach you.';
    const apart = Math.hypot(player.x - c.x, player.s - c.s);
    if (apart < mateTuning.close + 5) return 'Too close to pull. Go ahead a bit more.';
    if (apart > mateTuning.reach) return 'Too far for my rope. Back up a bit.';
    if (c.winch.attach(c.vehicle, anchor)) return null;
    return c.winch.refused === 'blocked'
      ? 'I can’t get a clear run for the rope. Try another spot.'
      : 'Too far for my rope. Back up a bit.';
  }
  /** A place at the last stop before `s`, clear of the player. */
  function spotNear(s) {
    const stop = stopAt(Math.max(10, s))[0];
    const spots = stop === 10 ? [START.follow, START.lead, [-3, 0]] : clearing(stop);
    const clear = ([s, side]) => s < finish - 8 && Math.hypot(s - player.s, road(s) + side - player.x) > 8;
    // Behind the player if it can be, so it isn't put past something it hasn't driven.
    return spots.find((p) => clear(p) && p[0] <= stop + 1) ?? spots.find(clear) ?? spots.at(-1);
  }

  const api = {
    net,
    get run() {
      return c;
    },
    driver,
    /** The player has a new truck: a start, a restart (`whole`) or a retry from a stop. */
    attach(next, whole) {
      player = next;
      look();
      // Beside the player: in single file on the beach, or at a stop further up.
      if (whole || !c) put(player.s < 30 ? START[driver.order] : spotNear(player.s), next.vehicle.env);
      else driver.letGo(c);
      net.attach(next);
      // The finish waits for both trucks.
      next.together = c.together = () => api.home;
      net.tell(next);
      far.tell(c);
    },
    /** Before each of the player's physics steps. */
    tick(dt) {
      now += dt * 1000;
    },
    /** After it: drive the mate through the same moment. */
    step(dt) {
      look();
      net.tell(player);
      if (c.phase === 'stuck') driver.lost(c);
      else {
        far.beforeStep(c, dt);
        // Its own finish line is where it parks, not the player's.
        step(c, driver.think(c, you, rope, dt), dt);
        if (c.phase === 'stuck') driver.lost(c);
      }
      far.tell(c);
    },
    draw(wall, alpha, dt) {
      net.draw(wall, now - (1 - alpha) * dt * 1000);
    },
    get home() {
      return driver.home;
    },
    help() {
      look();
      if (driver.state === 'out' || driver.state === 'beaten') return api.bringBack();
      return driver.help(c, you, rope);
    },
    swap() {
      look();
      return driver.swap(c, you);
    },
    bringBack() {
      look();
      // Beaten by a place, it goes round to the next stop.
      const at = driver.state === 'beaten' ? (stops.find(([s]) => s > c.s) ?? stops.at(-1))[0] : c.retryAt;
      put(spotNear(at), player.vehicle.env);
      c.retryAt = Math.max(c.retryAt, at);
      return 'Back on the track at ' + stopAt(c.retryAt)[1] + '.';
    },
    /** The line at the top of the screen while the mate needs something, or null. */
    mission() {
      const gap = player.s - c.s,
        ahead = gap > 0;
      const away = Math.round(Math.hypot(player.x - c.x, gap));
      switch (driver.state) {
        case 'stuck':
          if (ahead && away < mateTuning.close + 5) return 'Go ahead a bit, to give the rope room';
          return away > mateTuning.reach
            ? `Your mate is stuck ${away} m ${ahead ? 'behind' : 'ahead'}`
            : ahead
              ? 'Stop ahead of your mate and let them hook on'
              : 'Winch your mate back';
        case 'hooked':
          return 'Hold still while your mate winches out';
        case 'out':
          return 'Your mate needs bringing back';
        case 'beaten':
          return 'Your mate can’t get up here';
        case 'come':
          return 'Your mate is coming to help';
        case 'pull':
          return 'Your mate is pulling you back';
        case 'anchor':
          return 'Hook your winch to your mate';
      }
      if (player.s >= finish - 4 && !driver.home) return `Wait here for your mate · ${away} m back`;
      return null;
    },
    /** What the mate button does now, for its prompt, or null when it isn't worth showing. */
    prompt() {
      const gap = player.s - c.s,
        still = Math.abs(player.v) < 0.6;
      const apart = Math.hypot(player.x - c.x, gap);
      const near = apart <= mateTuning.reach && apart >= mateTuning.close + 5;
      switch (driver.state) {
        case 'stuck':
          return gap > 0 && near && still ? 'Let your mate hook on' : null;
        case 'hooked':
        case 'pull':
          return 'Tell your mate to let go';
        case 'out':
          return 'Bring your mate back';
        case 'beaten':
          return 'Send your mate round to the next stop';
        case 'come':
        case 'anchor':
          return 'Tell your mate to carry on';
      }
      return null;
    },
  };
  return api;
}
