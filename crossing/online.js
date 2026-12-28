import { expedition, country } from '../expeditions/route.js';
import { coffs } from '../coffs/route.js';
import { fraser } from '../fraser/route.js';
import { tas } from '../tasmania/route.js';
import { boards, pack } from '../glasshouse/recovery.js';
import { glass, offset } from '../glasshouse/route.js';
// Online test (?room=name): every driver in the room sees the others drive, can bump them
// and can winch to them.
//
// Each game simulates only its own truck and sends where it is 15 times a second through
// the relay (net/relay.mjs). Other trucks are drawn from those messages a little in the
// past, so there are always two poses to blend between, and stand in this game's physics
// as solid bodies moved along that path (they push, but are not pushed). A winch line to
// another truck pulls this truck here; its driver's game is told the line's tension and
// pulls their truck back along it, so the pull reaches both trucks, one message late.
import * as T from 'three';
import { mistOver } from './mist.js';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { paintFor } from '../src/data/paintwork.ts';
import { willysFor } from '../src/data/willys.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { Groups, groups } from '../src/sim/physics.ts';
import { DentedCorners } from '../src/sim/vehicle/dentShape.ts';
import { wearTuning, winchTuning } from '../src/data/tools.ts';
import { damageTuning } from '../src/data/damage.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { anchorPoint } from '../src/sim/tools/anchors.ts';
import { road, ground, recoveryTools } from './drive.js';
import { retrySpot, reservePlace } from './retry.js';
import { ropeView } from './ropeView.js';
import { places, queued, drySpot } from './places.js';

const NAMES = {
  shortie: 'FJ40',
  perentie: 'Perentie',
  ranger: 'Ranger',
  rodeo: 'Rodeo',
  triton: 'Triton',
  gq: 'Patrol',
  jeep: 'Jeep',
  willys: 'Willys MB',
  rangie: 'Range Rover',
  bronco: 'Bronco',
  bigbronco: 'Bronco ’79',
  f150: 'F-150',
  prado: 'Prado',
  xlt: 'Ranger XLT',
  sooty80: 'Sooty',
};
const CLOUD_RELAY = 'wss://far-beyond-relay.reid-stephen11.workers.dev';
const SEND_EVERY = 1000 / 15;
/** How long a dropped driver's truck stays, parked and marked away, waiting for them (ms). */
const AWAY_FOR = 90000;
/** With nothing heard from a driver for this long, their winch lets go (ms). */
const ROPE_FOR = 8000;
/** How far behind the newest message the other trucks are drawn (ms). */
const DELAY = 140;
/** Quicker than any truck drives (m/s). */
const FASTEST = 70;
const SOLID = groups(Groups.DYNAMIC, 0xffff);
const r3 = (n) => Math.round(n * 1000) / 1000;

/**
 * `local`: the other driver is the computer, in this same game (crossing/mate.js). Messages then go
 * straight across after every physics step, timed by the drive itself, with no relay and no delay.
 * With `local.unseen` nothing is drawn: that end is the computer's own view of the player.
 */
export function online({ room, vehicle, paint, scene, server, trip, local }) {
  const time = local ? local.time : () => performance.now();
  // The published game uses the Cloudflare relay (cloud/relay.js); a local server has its own.
  const origin = server
    ? server.replace(/\/$/, '')
    : location.hostname.endsWith('github.io') || (room !== 'convoy' && window.tvConvoy?.crew === room)
      ? CLOUD_RELAY
      : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  // This tab's driver: the same id and seat after a dropped connection or a reload, so the
  // others see the same truck come back. Kept for the tab only (sessionStorage).
  const forward = expedition
    ? (expedition.obstacle?.id === 'escalator' ? 'steps' : (expedition.room ?? expedition.id)) + ':' + room
    : coffs
      ? 'coffs:' + room
      : fraser
        ? 'fraser:' + room
        : tas
          ? 'tas:' + room
          : glass
            ? 'forks:' + room
            : room;
  // Relay names are capped at 40 characters. Even a 32-character code
  // must fit in full, with a separate room for each returning lookout.
  const route = expedition
    ? country
      ? 'q'
      : expedition.id === 'cape'
        ? 'y'
        : expedition.id === 'smoko'
          ? 's'
          : expedition.id === 'cruiser'
            ? 'p'
            : expedition.obstacle?.id === 'escalator'
              ? 'e'
              : 'm'
    : glass && trip
      ? 'g' + trip.branch
      : coffs
        ? 'c'
        : fraser
          ? 'f'
          : tas
            ? 't'
            : 'w';
  const channel = trip ? 'rev-' + route + ':' + room : forward;
  const KEY = 'far-beyond-online:' + channel;
  let saved = {};
  try {
    if (!local) saved = JSON.parse(sessionStorage.getItem(KEY) || '{}');
  } catch {}
  const key =
    typeof saved.key === 'string' && /^[a-z0-9]{6,24}$/.test(saved.key)
      ? saved.key
      : Math.random().toString(36).slice(2, 12);
  function remember(more) {
    if (local) return;
    saved = { ...saved, ...more, key };
    try {
      sessionStorage.setItem(KEY, JSON.stringify(saved));
    } catch {}
  }
  remember({});
  // Where this tab's truck had safely got to, for a reload.
  const resume =
    typeof saved.at === 'number'
      ? {
          s: saved.at,
          retryAt: Number.isFinite(saved.retryAt) ? saved.retryAt : null,
          side: typeof saved.side === 'number' ? saved.side : 0,
          found: Number.isInteger(saved.found) ? saved.found : 0,
        }
      : null;
  const url = local
    ? ''
    : `${origin}${import.meta.env.BASE_URL}net?room=${encodeURIComponent(channel)}&me=${key}`;
  const peers = new Map();
  // Each change replaces a mark in the list. Send a full, small snapshot on
  // changes and joins, including an empty list on a retry.
  let sentDents = null;
  let me = local?.me ?? null,
    seat = local?.seat ?? (Number.isInteger(saved.seat) ? saved.seat : 0),
    c = null,
    status = 'Connecting…',
    full = false,
    joined = false,
    lastSend = 0,
    lastSaved = 0,
    safeAt = null,
    clock = time() - (local ? 0 : DELAY);

  const chip = document.createElement('div');
  chip.id = 'online';
  chip.setAttribute('role', 'status');
  const roomLabel = document.createElement('span');
  roomLabel.textContent = room;
  const count = document.createElement('span');
  chip.append(roomLabel, count);
  if (!local) document.body.append(chip);
  const show = () => {
    const all = [...peers.values()].filter((p) => p.vehicle);
    const away = all.filter((p) => p.away).length;
    const text = me
      ? `Driver ${seat + 1} · ${1 + all.length - away} driving` + (away ? ` · ${away} away` : '')
      : `${status}`;
    if (count.textContent !== text) {
      count.textContent = text;
      chip.classList.toggle('connected', !!me);
    }
  };
  show();

  // The connection: try again after a drop (sooner when the game comes back on screen), and
  // treat a line that has gone quiet as dropped. The relay answers "ping" with "pong".
  let ws = null,
    tries = 0,
    retry = 0,
    heard = 0,
    resolveReady;
  const ready = new Promise((resolve) => {
    resolveReady = resolve;
    // Building the truck can hold up the page past the 4 s. The half second lets a reply that
    // is already waiting be read, so two drivers don't start on the same spot.
    setTimeout(() => setTimeout(() => resolve(false), 500), 4000);
  });
  function connect() {
    clearTimeout(retry);
    if (full || (ws && ws.readyState <= WebSocket.OPEN)) return;
    const socket = new WebSocket(url + (Number.isInteger(saved.seat) ? '&seat=' + saved.seat : ''));
    ws = socket;
    heard = performance.now();
    socket.addEventListener('message', (e) => {
      if (socket !== ws) return;
      heard = performance.now();
      if (e.data !== 'pong') handle(JSON.parse(e.data));
    });
    socket.addEventListener('close', () => {
      if (socket !== ws) return;
      ws = null;
      me = null;
      if (full) status = 'Room full';
      else {
        status = joined ? 'Reconnecting…' : 'Looking for the relay…';
        retry = setTimeout(connect, Math.min(8000, 400 * 2 ** tries++));
      }
      show();
    });
  }
  function reconnect() {
    const old = ws;
    ws = null;
    me = null;
    try {
      old?.close();
    } catch {}
    connect();
  }
  function handle(m) {
    if (m.k === 'welcome' || m.k === 'join') sentDents = null;
    if (m.k === 'welcome') {
      me = m.id;
      seat = m.seat;
      tries = 0;
      joined = true;
      remember({ seat });
      const here = new Set(m.peers.map((p) => p.id));
      for (const p of m.peers) back(p.id, p.seat);
      // Anyone who left for good while this game was away.
      for (const id of [...peers.keys()]) if (!here.has(id)) drop(id);
      resolveReady(true);
    } else if (m.k === 'full') full = true;
    else if (m.k === 'join') back(m.id, m.seat);
    else if (m.k === 'leave') away(m.id);
    else if (m.k === 's') receive(m);
    show();
  }
  if (!local)
    setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN) {
        if (performance.now() - heard > 12000) reconnect();
        else ws.send('ping');
      }
    }, 4000);
  if (!local)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      // Back on screen: a phone has usually dropped the line while it was in the background.
      if (!ws || performance.now() - heard > 5000) reconnect();
    });
  if (local) {
    local.hear = handle;
    resolveReady(true);
  } else {
    addEventListener('online', reconnect);
    connect();
  }

  function retag(p) {
    show();
    if (!p.tag) return;
    const next = tag(label(p) + (p.away ? ' · away' : ''));
    p.tag.material.map.dispose();
    p.tag.material.dispose();
    p.tag.material = next.material;
  }

  /** A driver's connection dropped: leave their truck where it stopped, marked away, for a while. */
  function away(id) {
    const p = peers.get(id);
    if (!p) return;
    p.away = performance.now();
    retag(p);
  }
  function back(id, seat) {
    const p = peer(id, seat);
    if (p.away) {
      p.away = 0;
      // Their device may have slept, which stops its clock. Measure the gap between the clocks again.
      p.poses = p.poses.slice(-1);
      p.offset = Infinity;
      retag(p);
    }
  }

  function peer(id, seat) {
    let p = peers.get(id);
    if (!p) {
      p = {
        id,
        seat: 0,
        poses: [],
        offset: Infinity,
        vehicle: null,
        model: null,
        proxy: null,
        winch: null,
        pull: 0,
      };
      peers.set(id, p);
    }
    if (seat !== undefined) p.seat = seat;
    return p;
  }
  const label = (p) =>
    local ? `Mate’s ${NAMES[p.vehicle] ?? 'truck'}` : `Driver ${p.seat + 1}’s ${NAMES[p.vehicle] ?? 'truck'}`;

  function receive(m) {
    if (!Object.hasOwn(vehicles, m.v)) return;
    const tuning = m.v === 'willys' ? willysFor(m.top) : vehicles[m.v].tuning;
    let p = peer(m.from);
    const colour = paintFor(m.v, m.c)?.hex;
    // A driver can reopen the same room and seat with a different top or colour.
    // Replace both their drawn body and the shape other trucks can hit.
    if (p.tuning && (p.tuning !== tuning || p.colour !== colour)) {
      drop(p.id);
      p = peer(m.from, p.seat);
    }
    p.tuning = tuning;
    p.colour = colour;
    // Their page reloaded: its clock started again.
    if (p.poses.length && m.t < p.poses[p.poses.length - 1].t) {
      p.poses = [];
      p.offset = Infinity;
    }
    // Keep the fastest delivery seen as the gap between their clock and ours.
    p.offset = Math.min(p.offset, time() - m.t);
    p.poses.push(m);
    if (p.poses.length > 40) p.poses.shift();
    p.winch = m.w ?? null;
    p.heard = time();
    p.flats = typeof m.f === 'string' ? m.f : '';
    if (Array.isArray(m.dents)) {
      p.dents = m.dents
        .slice(0, wearTuning.maxDents)
        .filter((row) => Array.isArray(row) && row.length === 8 && row.every(Number.isFinite))
        .map(([x, y, z, nx, ny, nz, depth, radius]) => ({ x, y, z, nx, ny, nz, depth, radius }))
        .filter(
          (d) =>
            d.depth >= 0 &&
            d.depth <= wearTuning.dentMaxDepth &&
            d.radius > 0 &&
            d.radius < 1.1 &&
            Math.abs(Math.hypot(d.nx, d.ny, d.nz) - 1) < 0.01,
        );
      p.model?.applyBodyDamage(p.dents);
      if (c && p.proxy?.world === c.physics.world) p.proxy.corners.match(p.dents);
    }
    if (recoveryTools) {
      p.complete = !!m.done;
      p.gear = Array.isArray(m.boards) ? m.boards.slice(0, 4) : [];
      if (c && p.boards) p.boards.receive(c.physics, p.gear);
    }
    if (Array.isArray(m.lap) && m.lap.length === 2 && m.lap.every(Number.isFinite)) p.lap = m.lap;
    if (!p.vehicle) build(p, m.v);
  }

  function build(p, id) {
    p.vehicle = id;
    if (local?.unseen) {
      if (c) addProxy(p);
      return;
    }
    const model = new VehicleModel(p.tuning, false, p.colour);
    model.root.traverse((m) => {
      if (m.isMesh) m.castShadow = false;
    });
    model.root.visible = false;
    mistOver(model.root, scene.userData.weather);
    scene.add(model.root);
    p.model = model;
    if (p.dents) model.applyBodyDamage(p.dents);
    if (recoveryTools) p.boards = boards(scene, id);
    p.tag = tag(label(p) + (p.away ? ' · away' : ''));
    scene.add(p.tag);
    p.cable = ropeView(scene);
    if (c) addProxy(p);
    show();
  }

  function drop(id) {
    const p = peers.get(id);
    if (!p) return;
    removeProxy(p);
    if (p.boards && c) p.boards.remove(c.physics);
    for (const o of [p.model?.root, p.tag]) if (o) scene.remove(o);
    p.model?.dispose();
    p.tag?.material.map.dispose();
    p.tag?.material.dispose();
    p.cable?.dispose();
    peers.delete(id);
    show();
  }

  /** Their pose at our time `t`, blended between the two messages either side. */
  const qa = new T.Quaternion(),
    qb = new T.Quaternion();
  function sample(p, t) {
    const list = p.poses;
    if (!list.length) return null;
    const at = t - p.offset;
    let i = list.length - 1;
    while (i > 0 && list[i].t > at) i--;
    const a = list[i],
      b = list[Math.min(i + 1, list.length - 1)];
    const far = Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1], b.p[2] - a.p[2]);
    // A retry puts them somewhere else at once. Don't draw them racing there.
    const jumped = far > 2 + (FASTEST * (b.t - a.t)) / 1000;
    const k = b === a || jumped ? 0 : Math.min(1, Math.max(0, (at - a.t) / (b.t - a.t)));
    const mix = (x, y) => x.map((n, j) => n + (y[j] - n) * k);
    qa.fromArray(a.q).slerp(qb.fromArray(b.q), k);
    return { p: mix(a.p, b.p), q: qa.toArray(), s: mix(a.s, b.s), st: mix(a.st, b.st), r: mix(a.r, b.r) };
  }

  function addProxy(p) {
    if (!c || !p.vehicle) return;
    const { R, world } = c.physics;
    const t = p.tuning;
    const s = sample(p, clock);
    const body = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(...(s ? s.p : [0, -500, 0]))
        .setRotation(s ? { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] } : { x: 0, y: 0, z: 0, w: 1 }),
    );
    const solid = (desc) => {
      const col = world.createCollider(desc.setFriction(0.6).setCollisionGroups(SOLID), body);
      c.physics.colliderSurface.set(col.handle, SurfaceId.Rock);
      return col;
    };
    const boxes = t.bodyBoxes.map((b) =>
      solid(R.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.cx, b.cy, b.cz)),
    );
    const corners = new DentedCorners(R, t, boxes);
    if (p.dents) corners.match(p.dents);
    const hub = t.suspensionRestLength - t.suspensionTravel * 0.5;
    for (const w of t.wheels)
      solid(R.ColliderDesc.ball(t.wheelRadius * 0.9).setTranslation(w.x, w.y - hub, w.z));
    // Its rear recovery point and the front of its bar: what this truck's winch can hook.
    const anchors = [
      ['tow', t.towPoint, 'rear'],
      ['front', t.winchMount, 'front'],
    ].map(([at, local, side]) => ({
      kind: 'vehicle',
      id: `${p.id}:${at}`,
      label: `${label(p)} ${side}`,
      radius: 0.1,
      body,
      local: { ...local },
      point: { x: 0, y: -500, z: 0 },
      peer: p.id,
      at,
    }));
    for (const a of anchors) anchorPoint(a, a.point);
    c.anchors.push(...anchors);
    // Its contacts are bumps, not crashes (src/sim/vehicle/vehicle.ts softenPeerPush).
    c.vehicle.softBodies.add(body.handle);
    // It folds the tyres beside a race circuit too (crossing/trackTyres.js).
    (c.otherTrucks ??= new Map()).set(body.handle, { body, tuning: t });
    p.proxy = { world, body, anchors, corners };
  }

  function removeProxy(p) {
    if (!p.proxy) return;
    if (c && p.proxy.world === c.physics.world) {
      if (p.proxy.anchors.includes(c.winch.anchor)) c.winch.detach();
      c.anchors = c.anchors.filter((a) => !p.proxy.anchors.includes(a));
      c.vehicle.softBodies.delete(p.proxy.body.handle);
      c.otherTrucks.delete(p.proxy.body.handle);
      c.physics.world.removeRigidBody(p.proxy.body);
    }
    p.proxy = null;
  }

  const hook = { x: 0, y: 0, z: 0 };
  function hookPoint(at) {
    const t = c.vehicle.tuning,
      local = at === 'tow' ? t.towPoint : t.winchMount;
    return c.vehicle.localToWorld(local.x, local.y, local.z, hook);
  }

  function state(now) {
    const v = c.vehicle,
      p = v.position,
      q = v.rotation,
      w = c.winch;
    const m = {
      k: 's',
      t: Math.round(now),
      v: vehicle,
      p: [r3(p.x), r3(p.y), r3(p.z)],
      q: [r3(q.x), r3(q.y), r3(q.z), r3(q.w)],
      s: v.wheels.map((x) => r3(x.drawn)),
      st: v.wheels.map((x) => r3(x.steer)),
      r: v.wheels.map((x) => r3(x.rotation)),
    };
    // Flat tyres, loose ones and bare rims: a letter for each wheel.
    const { tyreFault, tyres } = v.condition;
    if (tyres.some((air) => air < 0.5))
      m.f = tyres
        .map((air, i) => (air >= 0.5 ? '-' : ({ rim: 'r', gone: 'g' }[tyreFault[i]] ?? 'f')))
        .join('');
    if (paint) m.c = paint;
    if (v.tuning.willysStyle) m.top = v.tuning.willysStyle;
    const dents = v.condition.dents;
    if (!sentDents || sentDents.length !== dents.length || sentDents.some((d, i) => d !== dents[i])) {
      sentDents = dents.slice();
      m.dents = dents.map((d) => [d.x, d.y, d.z, d.nx, d.ny, d.nz, d.depth, d.radius].map(r3));
    }
    if (recoveryTools || trip) {
      m.done = glass && !trip ? c.lookout : c.phase === 'finished';
      if (c.tools.planks.placed.length) m.boards = pack(c.tools.planks);
    }
    // Laps driven and the last lap's time on the race circuit.
    if (c.race?.laps) m.lap = [c.race.laps, r3(c.race.last)];
    if (w.attached)
      m.w = {
        m: [r3(w.mount.x), r3(w.mount.y), r3(w.mount.z)],
        a: [r3(w.anchorPos.x), r3(w.anchorPos.y), r3(w.anchorPos.z)],
        ...(w.bends.length && { b: w.bends.map((p) => [r3(p.x), r3(p.y), r3(p.z)]) }),
        T: Math.round(w.tension),
        L: r3(lastRun(w)),
        to: w.anchor.peer ?? null,
        at: w.anchor.at ?? null,
      };
    return m;
  }

  /** Rope left for the run that reaches the anchor, once the bends before it have had theirs (m). */
  function lastRun(w) {
    const nodes = [w.mount, ...w.bends];
    let used = 0;
    for (let i = 1; i < nodes.length; i++)
      used += Math.hypot(
        nodes[i].x - nodes[i - 1].x,
        nodes[i].y - nodes[i - 1].y,
        nodes[i].z - nodes[i - 1].z,
      );
    return Math.max(0, w.length - used);
  }

  const ends = [new T.Vector3(), new T.Vector3()];

  const api = {
    /** Which driver this is in the room (0 for the first): later drivers start further up the track. */
    get seat() {
      return seat;
    },
    ready,
    /** Where this tab's truck had safely got to before a reload ({ s, side }), or null. */
    resumeAt: resume,
    /** For checks/online.mjs: drop the line as a phone going into the background would. */
    dropForTest() {
      ws?.close();
    },
    /** A new run (start, restart, retry) has a new physics world: put the other trucks in it. */
    attach(next, spot = null) {
      c = next;
      // A second reload before the first pedal press must keep the previous safe spot.
      safeAt = spot && { ...spot, retryAt: next.retryAt };
      remember({ at: spot?.s ?? null, side: spot?.side ?? 0, retryAt: spot ? next.retryAt : null });
      c.vehicle.softBodies.clear();
      for (const p of peers.values()) {
        p.proxy = null;
        addProxy(p);
      }
    },
    /** Before each physics step: move the other trucks along their path; feel their winch lines. */
    beforeStep(next, dt) {
      c = next;
      // The other truck here has only driven as far as the last step.
      clock = local ? time() - dt * 1000 : clock + dt * 1000;
      c.towed = false;
      for (const p of peers.values()) {
        if (!p.proxy) continue;
        const s = sample(p, clock);
        if (s) {
          const body = p.proxy.body,
            at = { x: s.p[0], y: s.p[1], z: s.p[2] },
            q = { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] };
          // Until this truck moves off, its world doesn't step: place the others outright. The same goes
          // for a jump, after a retry or a gap in the line. Moved there, it would hit like a bullet.
          const was = body.translation(),
            r = body.rotation();
          const far = Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z);
          // Retrying takes them off this truck's winch.
          if (far > 4 && p.proxy.anchors.includes(c.winch.anchor)) c.winch.detach();
          const jump = far > FASTEST * dt || Math.abs(r.x * q.x + r.y * q.y + r.z * q.z + r.w * q.w) < 0.97;
          if (c.phase === 'driving' && !jump) {
            body.setNextKinematicTranslation(at);
            body.setNextKinematicRotation(q);
          } else {
            body.setTranslation(at, true);
            body.setRotation(q, true);
          }
        }
        for (const a of p.proxy.anchors) anchorPoint(a, a.point);
        const w = p.winch;
        if (w?.to === me && c.phase === 'driving') {
          // Their winch is hooked to this truck: pull it along the last run of their rope.
          const h = hookPoint(w.at);
          // From their winch as it is drawn, which moves smoothly, or the last bend in the rope.
          const from = w.b?.length ? new T.Vector3().fromArray(w.b.at(-1)) : p.proxy.anchors[1].point;
          const dx = from.x - h.x,
            dy = from.y - h.y,
            dz = from.z - h.z;
          const d = Math.hypot(dx, dy, dz);
          if (time() - p.heard > ROPE_FOR) {
            // They have left the game or lost the line for good.
            p.winch = p.rope = null;
            p.pull = 0;
            continue;
          }
          if (Number.isFinite(w.L)) {
            // Stretch the rope here, against this truck as it is now. Their own figure for the pull is
            // a fifth of a second old by the time it arrives, which flung the truck along in jerks.
            const rope = (p.rope ??= { length: w.L, was: d });
            rope.length += (w.L - rope.length) * Math.min(1, dt * 10);
            const { stiffness, damping, maxForceFactor } = winchTuning;
            const stretch = d - rope.length;
            const most = maxForceFactor * p.tuning.mass * 9.81;
            p.pull =
              stretch > 0
                ? Math.max(0, Math.min(most, stiffness * stretch + (damping * (d - rope.was)) / dt))
                : 0;
            rope.was = d;
            if (stretch > -0.1) c.towed = true;
          } else {
            // An older copy of the game sends only the pull.
            p.pull += (w.T - p.pull) * Math.min(1, dt * 10);
            if (w.T > 0) c.towed = true;
          }
          if (d > 0.3) {
            const j = (p.pull * dt) / d;
            c.vehicle.body.applyImpulseAtPoint({ x: dx * j, y: dy * j, z: dz * j }, h, true);
          }
        } else {
          p.pull = 0;
          p.rope = null;
        }
      }
    },
    /** Every frame, paused or not: send this truck, draw the others. */
    frame(next, now) {
      c = next;
      if (local) return;
      const target = now - DELAY;
      clock = Math.abs(target - clock) > 400 ? target : clock + (target - clock) * 0.05;
      if (me && ws.readyState === WebSocket.OPEN && now - lastSend >= SEND_EVERY) {
        lastSend = now;
        ws.send(JSON.stringify(state(now)));
      }
      // The last place this truck sat level, dry and on the track: where a reload starts.
      if (
        c?.phase === 'driving' &&
        c.vehicle.up().y > 0.96 &&
        c.depth < 0.02 &&
        // A reload starts on the ground, so a place up on the old railway bridge won't do.
        !(country && c.vehicle.position.y - ground(c.x, c.s) > 2.5) &&
        // On Cypress Creek the truck is on the logs but a reload starts on the bed.
        !(expedition?.bridge && c.s > expedition.bridge.from - 4 && c.s < expedition.bridge.to + 4) &&
        (country || Math.abs(glass ? offset(c.x, c.s) : c.x - road(c.s)) < 3)
      )
        safeAt = { s: c.s, side: c.x - road(c.s), retryAt: c.retryAt };
      if (now - lastSaved > 2000 && c) {
        lastSaved = now;
        const spot = c.phase === 'finished' ? null : safeAt;
        remember({
          at: spot?.s ?? null,
          retryAt: spot?.retryAt ?? null,
          side: spot?.side ?? 0,
          found: c.found ?? 0,
        });
      }
      this.draw(now, clock);
    },
    /** After each physics step with a computer mate: tell the other end where this truck is. */
    tell(next) {
      c = next;
      local.send({ ...state(time()), from: me });
    },
    /** Draw the others as they were at `at`, on the same clock as their messages. */
    draw(now, at) {
      for (const p of peers.values()) {
        // Away this long: they are not coming back.
        if (p.away && now - p.away > AWAY_FOR) {
          drop(p.id);
          continue;
        }
        if (!p.model) continue;
        const s = sample(p, at);
        const root = p.model.root;
        root.visible = !!s;
        // No name over a mate in the look around before the track.
        p.tag.visible = !!s && !document.body.classList.contains('arriving');
        if (!s) continue;
        root.position.fromArray(s.p);
        root.quaternion.fromArray(s.q);
        const t = p.tuning;
        p.model.poseWheels(
          t.wheels.map((w, i) => w.y - s.s[i]),
          s.st,
        );
        const elapsed = (now - (p.lastWheelFrame ?? now)) / 1000;
        s.r.forEach((r, i) => {
          const change = r + p.model.wheels[i].spin.rotation.x;
          const turnRate = elapsed > 0 && elapsed < 0.2 ? change / elapsed : 0;
          p.model.turnWheel(i, r, turnRate);
          const fault = { f: 'puncture', r: 'rim', g: 'gone' }[p.flats?.[i]] ?? 'none';
          const flat = fault !== 'none';
          p.model.poseTyre(
            i,
            { fault, air: flat ? 0 : 1, drop: flat ? damageTuning.tyre.flatDrop : 0, loose: 0.5, turnRate },
            Math.min(elapsed, 0.1),
          );
        });
        p.lastWheelFrame = now;
        if (recoveryTools) p.model.setPlanksOnRack(4 - (p.gear?.length || 0));
        p.tag.position.copy(root.position).y += 2.7;
        const w = p.winch;
        if (!w) p.cable.show(null);
        else {
          const m = t.winchMount;
          ends[0].set(m.x, m.y, m.z).applyQuaternion(root.quaternion).add(root.position);
          if (w.to === me) {
            const h = hookPoint(w.at);
            ends[1].set(h.x, h.y, h.z);
          } else ends[1].fromArray(w.a);
          const bends = (w.b ?? []).map((at) => new T.Vector3().fromArray(at));
          p.cable.show([ends[0], ...bends, ends[1]]);
        }
      }
    },
    /** The other drivers as this game sees them (for checks/online.mjs). */
    convoy() {
      const active = [...peers.values()].filter((p) => !p.away);
      return [active.filter((p) => p.complete).length + Number(c.lookout), active.length + 1];
    },
    peers() {
      return [...peers.values()].map((p) => ({
        id: p.id,
        seat: p.seat,
        name: p.vehicle ? label(p) : '',
        lap: p.lap,
        vehicle: p.vehicle,
        top: p.tuning?.willysStyle,
        colour: p.colour,
        at: p.model?.root.position.toArray(),
        pull: p.pull,
        winch: p.winch,
        away: !!p.away,
        boards: p.gear?.length ?? 0,
        dents: p.dents?.length ?? 0,
      }));
    },
    retrySpot(stop) {
      const occupied = [...peers.values()].map((p) => ({
        seat: p.seat,
        away: p.away,
        s: -p.poses.at(-1)?.p[2],
        x: p.poses.at(-1)?.p[0],
      }));
      if (queued(stop, trip)) {
        const s = retrySpot(stop, seat, occupied, drySpot);
        return s == null ? null : [s, 0];
      }
      const free = (spot) =>
        spot &&
        !occupied.some(
          (p) =>
            (country && country.sideBySide(stop, spot, p)) ||
            (!country &&
              Math.abs(spot[0] - p.s) < 6.5 &&
              Math.abs(road(spot[0]) + spot[1] - p.x) <
                (trip && coffs && stop === trip.origin ? 2.35 : 2.65)),
        );
      return reservePlace(places(stop, trip), seat, occupied, free);
    },
    /** Another truck close enough to show the winch prompt. */
    inReach() {
      if (!c) return false;
      const v = c.vehicle.position;
      return [...peers.values()].some(
        (p) => p.proxy && Math.hypot(p.proxy.anchors[0].point.x - v.x, p.proxy.anchors[0].point.z - v.z) < 30,
      );
    },
  };
  return api;
}

function tag(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const g = canvas.getContext('2d');
  g.font = '600 52px system-ui, sans-serif';
  const w = Math.min(500, g.measureText(text).width + 48);
  g.fillStyle = '#121e1cc8';
  g.beginPath();
  g.roundRect((512 - w) / 2, 8, w, 80, 40);
  g.fill();
  g.fillStyle = '#f3ead2';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 50);
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(canvas),
      depthTest: false,
      transparent: true,
      // The same size on screen near or far, so a truck alongside isn't hidden behind its name.
      sizeAttenuation: false,
    }),
  );
  sprite.scale.set(0.31, 0.058, 1);
  sprite.renderOrder = 10;
  return sprite;
}
