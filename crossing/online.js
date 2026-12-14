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
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { loadFj40Glb } from '../src/render/fj40Glb.ts';
import { Groups, groups } from '../src/sim/physics.ts';
import { SurfaceId } from '../src/data/surfaces.ts';
import { anchorPoint } from '../src/sim/tools/anchors.ts';

const NAMES = { shortie: 'FJ40', perentie: 'Perentie', ranger: 'Ranger', rodeo: 'Rodeo', triton: 'Triton' };
const CLOUD_RELAY = 'wss://far-beyond-relay.reid-stephen11.workers.dev';
const SEND_EVERY = 1000 / 15;
/** How far behind the newest message the other trucks are drawn (ms). */
const DELAY = 140;
const SOLID = groups(Groups.DYNAMIC, 0xffff);
const r3 = (n) => Math.round(n * 1000) / 1000;

export function online({ room, vehicle, scene, server }) {
  // The published game uses the Cloudflare relay (cloud/relay.js); a local server has its own.
  const origin = server
    ? server.replace(/\/$/, '')
    : location.hostname.endsWith('github.io')
      ? CLOUD_RELAY
      : `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
  const url = `${origin}${import.meta.env.BASE_URL}net?room=${encodeURIComponent(room)}`;
  const peers = new Map();
  let me = null,
    seat = 0,
    c = null,
    status = 'Connecting…',
    lastSend = 0,
    clock = performance.now() - DELAY;

  const chip = document.createElement('div');
  chip.id = 'online';
  Object.assign(chip.style, {
    position: 'fixed',
    top: '8px',
    left: '50%',
    transform: 'translateX(-50%)',
    padding: '4px 12px',
    borderRadius: '12px',
    background: '#121e1cd0',
    color: '#f3ead2',
    font: '600 12px system-ui, sans-serif',
    zIndex: 40,
    pointerEvents: 'none',
  });
  document.body.append(chip);
  const show = () => {
    const drivers = 1 + [...peers.values()].filter((p) => p.vehicle).length;
    chip.textContent = me
      ? `Online · ${room} · you are Driver ${seat + 1} · ${drivers} driving`
      : `Online · ${room} · ${status}`;
  };
  show();

  const ws = new WebSocket(url);
  const ready = new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 4000);
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.k === 'welcome') {
        me = m.id;
        seat = m.seat;
        for (const p of m.peers) peer(p.id, p.seat);
        clearTimeout(timer);
        resolve(true);
      } else if (m.k === 'full') status = 'Room full';
      else if (m.k === 'join') peer(m.id, m.seat);
      else if (m.k === 'leave') drop(m.id);
      else if (m.k === 's') receive(m);
      show();
    });
    ws.addEventListener('close', () => {
      clearTimeout(timer);
      resolve(false);
      if (me) status = 'Disconnected';
      else if (status === 'Connecting…') status = 'No relay at ' + origin;
      me = null;
      for (const id of [...peers.keys()]) drop(id);
      show();
    });
  });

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
  const label = (p) => `Driver ${p.seat + 1}’s ${NAMES[p.vehicle] ?? 'truck'}`;

  function receive(m) {
    const p = peer(m.from);
    if (!vehicles[m.v]) return;
    // Keep the fastest delivery seen as the gap between their clock and ours.
    p.offset = Math.min(p.offset, performance.now() - m.t);
    p.poses.push(m);
    if (p.poses.length > 40) p.poses.shift();
    p.winch = m.w ?? null;
    if (!p.vehicle) build(p, m.v);
  }

  async function build(p, id) {
    p.vehicle = id;
    if (id === 'shortie') await loadFj40Glb();
    if (!peers.has(p.id)) return;
    const model = new VehicleModel(vehicles[id].tuning);
    model.root.traverse((m) => {
      if (m.isMesh) m.castShadow = false;
    });
    model.root.visible = false;
    scene.add(model.root);
    p.model = model;
    p.tag = tag(label(p));
    scene.add(p.tag);
    p.cable = new T.Mesh(
      new T.CylinderGeometry(0.018, 0.018, 1, 7),
      new T.MeshBasicMaterial({ color: 0xf0b756 }),
    );
    p.cable.visible = false;
    scene.add(p.cable);
    if (c) addProxy(p);
    show();
  }

  function drop(id) {
    const p = peers.get(id);
    if (!p) return;
    removeProxy(p);
    for (const o of [p.model?.root, p.tag, p.cable]) if (o) scene.remove(o);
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
    const k = b === a ? 0 : Math.min(1, Math.max(0, (at - a.t) / (b.t - a.t)));
    const mix = (x, y) => x.map((n, j) => n + (y[j] - n) * k);
    qa.fromArray(a.q).slerp(qb.fromArray(b.q), k);
    return { p: mix(a.p, b.p), q: qa.toArray(), s: mix(a.s, b.s), st: mix(a.st, b.st), r: mix(a.r, b.r) };
  }

  function addProxy(p) {
    if (!c || !p.vehicle) return;
    const { R, world } = c.physics;
    const t = vehicles[p.vehicle].tuning;
    const s = sample(p, clock);
    const body = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(...(s ? s.p : [0, -500, 0]))
        .setRotation(s ? { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] } : { x: 0, y: 0, z: 0, w: 1 }),
    );
    const solid = (desc) => {
      const col = world.createCollider(desc.setFriction(0.6).setCollisionGroups(SOLID), body);
      c.physics.colliderSurface.set(col.handle, SurfaceId.Rock);
    };
    for (const b of t.bodyBoxes)
      solid(R.ColliderDesc.cuboid(b.hx, b.hy, b.hz).setTranslation(b.cx, b.cy, b.cz));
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
    p.proxy = { world, body, anchors };
  }

  function removeProxy(p) {
    if (!p.proxy) return;
    if (c && p.proxy.world === c.physics.world) {
      if (p.proxy.anchors.includes(c.winch.anchor)) c.winch.detach();
      c.anchors = c.anchors.filter((a) => !p.proxy.anchors.includes(a));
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
      s: v.wheels.map((x) => r3(x.suspension)),
      st: v.wheels.map((x) => r3(x.steer)),
      r: v.wheels.map((x) => r3(x.rotation)),
    };
    if (w.attached)
      m.w = {
        m: [r3(w.mount.x), r3(w.mount.y), r3(w.mount.z)],
        a: [r3(w.anchorPos.x), r3(w.anchorPos.y), r3(w.anchorPos.z)],
        T: Math.round(w.tension),
        to: w.anchor.peer ?? null,
        at: w.anchor.at ?? null,
      };
    return m;
  }

  const ends = [new T.Vector3(), new T.Vector3()],
    up = new T.Vector3(0, 1, 0);

  const api = {
    /** Which driver this is in the room (0 for the first): later drivers start further up the track. */
    get seat() {
      return seat;
    },
    ready,
    /** A new run (start, restart, retry) has a new physics world: put the other trucks in it. */
    attach(next) {
      c = next;
      for (const p of peers.values()) {
        p.proxy = null;
        addProxy(p);
      }
    },
    /** Before each physics step: move the other trucks along their path; feel their winch lines. */
    beforeStep(next, dt) {
      c = next;
      clock += dt * 1000;
      c.towed = false;
      for (const p of peers.values()) {
        if (!p.proxy) continue;
        const s = sample(p, clock);
        if (s) {
          const body = p.proxy.body,
            at = { x: s.p[0], y: s.p[1], z: s.p[2] },
            q = { x: s.q[0], y: s.q[1], z: s.q[2], w: s.q[3] };
          // Until this truck moves off, its world doesn't step: place the others outright.
          if (c.phase === 'driving') {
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
          // Their winch is hooked to this truck: pull it towards their winch.
          p.pull += (w.T - p.pull) * Math.min(1, dt * 10);
          const h = hookPoint(w.at);
          const dx = w.m[0] - h.x,
            dy = w.m[1] - h.y,
            dz = w.m[2] - h.z;
          const d = Math.hypot(dx, dy, dz);
          if (w.T > 0) c.towed = true;
          if (d > 0.3) {
            const j = (p.pull * dt) / d;
            c.vehicle.body.applyImpulseAtPoint({ x: dx * j, y: dy * j, z: dz * j }, h, true);
          }
        } else p.pull = 0;
      }
    },
    /** Every frame, paused or not: send this truck, draw the others. */
    frame(next, now) {
      c = next;
      const target = now - DELAY;
      clock = Math.abs(target - clock) > 400 ? target : clock + (target - clock) * 0.05;
      if (me && ws.readyState === WebSocket.OPEN && now - lastSend >= SEND_EVERY) {
        lastSend = now;
        ws.send(JSON.stringify(state(now)));
      }
      for (const p of peers.values()) {
        if (!p.model) continue;
        const s = sample(p, clock);
        const root = p.model.root;
        root.visible = p.tag.visible = !!s;
        if (!s) continue;
        root.position.fromArray(s.p);
        root.quaternion.fromArray(s.q);
        const t = vehicles[p.vehicle].tuning;
        p.model.poseWheels(
          t.wheels.map((w, i) => w.y - s.s[i]),
          s.st,
        );
        s.r.forEach((r, i) => (p.model.wheels[i].spin.rotation.x = -r));
        p.tag.position.copy(root.position).y += 2.7;
        const w = p.winch;
        p.cable.visible = !!w;
        if (w) {
          const m = t.winchMount;
          ends[0].set(m.x, m.y, m.z).applyQuaternion(root.quaternion).add(root.position);
          if (w.to === me) {
            const h = hookPoint(w.at);
            ends[1].set(h.x, h.y, h.z);
          } else ends[1].fromArray(w.a);
          p.cable.position.lerpVectors(ends[0], ends[1], 0.5);
          p.cable.scale.y = ends[0].distanceTo(ends[1]);
          p.cable.quaternion.setFromUnitVectors(up, ends[1].sub(ends[0]).normalize());
        }
      }
    },
    /** The other drivers as this game sees them (for checks/online.mjs). */
    peers() {
      return [...peers.values()].map((p) => ({
        id: p.id,
        seat: p.seat,
        vehicle: p.vehicle,
        at: p.model?.root.position.toArray(),
        pull: p.pull,
        winch: p.winch,
      }));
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
    new T.SpriteMaterial({ map: new T.CanvasTexture(canvas), depthTest: false, transparent: true }),
  );
  sprite.scale.set(2.6, 0.49, 1);
  sprite.renderOrder = 10;
  return sprite;
}
