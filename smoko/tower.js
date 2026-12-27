import { weathered } from '../crossing/weathered.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import * as smoko from './route.js';

const { sin, cos, abs, max, PI } = Math;
const up = new T.Vector3(0, 1, 0);

// Boxes, poles and roofs share one mesh, with the colour kept in the corners.
export function joinery() {
  const parts = [];
  const paint = (g, colour, shade = 0) => {
    const c = new T.Color(colour),
      n = g.attributes.position.count,
      rgb = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      const k = 1 - shade * (0.5 + 0.5 * sin(i * 12.9898));
      rgb.set([c.r * k, c.g * k, c.b * k], 3 * i);
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    g.deleteAttribute('uv');
    parts.push(g.index ? g.toNonIndexed() : g);
    return g;
  };
  return {
    parts,
    box(x, y, z, w, h, d, colour, turn = 0, shade = 0.12) {
      paint(new T.BoxGeometry(w, h, d).rotateY(turn).translate(x, y, z), colour, shade);
    },
    pole(a, b, r, colour, r2 = r, sides = 7) {
      const along = b.clone().sub(a),
        g = new T.CylinderGeometry(r2, r, along.length(), sides);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, along.normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      paint(g, colour, 0.08);
    },
    add: paint,
    mesh(name) {
      const m = new T.Mesh(mergeGeometries(parts), new T.MeshLambertMaterial({ vertexColors: true }));
      m.name = name;
      m.castShadow = m.receiveShadow = true;
      return m;
    },
  };
}

// An old lookout on four braced legs. A lamp has been left on in the cabin.
function fireTower(scene, obstacles, height) {
  const { end, line } = smoko;
  const s = end + 9,
    x = line(end) - 8.5,
    y = height(x, s),
    tall = 10.5,
    kit = joinery(),
    V = (a, b, c) => new T.Vector3(a, b, c);
  const timber = 0x8d7a63,
    grey = 0xa39a8b,
    tin = 0xa54434,
    rust = 0x8a4a32;
  const leg = (i, h) => {
    const w = 2.35 - 0.95 * (h / tall);
    return V(x + (i & 1 ? w : -w), y + h, -s + (i & 2 ? w : -w));
  };
  for (let i = 0; i < 4; i++) {
    const foot = leg(i, 0);
    foot.y = height(foot.x, -foot.z) - 0.3;
    kit.pole(foot, leg(i, tall), 0.17, timber, 0.13, 9);
    kit.box(foot.x, foot.y + 0.35, foot.z, 0.62, 0.55, 0.62, 0xaaa79e);
    obstacles.push({
      tree: true,
      x: foot.x,
      s: -foot.z,
      r: 0.2,
      foot,
      knee: leg(i, 3),
      fork: leg(i, tall),
      tie: leg(i, 1),
    });
  }
  const levels = [0.5, 3.4, 6.2, 8.6, 10.4];
  for (const [n, h] of levels.entries())
    for (const [i, j] of [
      [0, 1],
      [1, 3],
      [3, 2],
      [2, 0],
    ]) {
      if (n) kit.pole(leg(i, h), leg(j, h), 0.075, grey);
      if (n < levels.length - 1) {
        kit.pole(leg(i, h), leg(j, levels[n + 1]), 0.05, rust);
        kit.pole(leg(j, h), leg(i, levels[n + 1]), 0.05, rust);
      }
    }
  const z = -s,
    deck = y + tall;
  kit.box(x, deck, z, 4.9, 0.18, 4.9, timber);
  for (let i = 0; i < 4; i++) {
    const a = (i * PI) / 2,
      dx = cos(a),
      dz = sin(a);
    // Railings around the walkway and walls of upright boards with wide windows.
    for (const h of [0.5, 0.95])
      kit.pole(
        V(x + 2.4 * dx - 2.4 * dz, deck + h, z + 2.4 * dz + 2.4 * dx),
        V(x + 2.4 * dx + 2.4 * dz, deck + h, z + 2.4 * dz - 2.4 * dx),
        0.035,
        grey,
      );
    for (let k = -2; k <= 2; k++) {
      const px = x + 2.4 * dx - 1.2 * k * dz,
        pz = z + 2.4 * dz + 1.2 * k * dx;
      kit.pole(V(px, deck, pz), V(px, deck + 1, pz), 0.04, grey);
    }
    const flat = i % 2 ? [3, 0.1] : [0.1, 3];
    kit.box(x + 1.5 * dx, deck + 0.6, z + 1.5 * dz, flat[0], 1.05, flat[1], 0xc9bda4);
    kit.box(x + 1.5 * dx, deck + 2.28, z + 1.5 * dz, flat[0], 0.2, flat[1], 0xc9bda4);
    for (let k = -1; k <= 1; k++)
      kit.box(
        x + 1.5 * dx - 1.45 * k * dz,
        deck + 1.65,
        z + 1.5 * dz + 1.45 * k * dx,
        0.1,
        1.1,
        0.1,
        0xe5ddc9,
      );
  }
  kit.add(new T.ConeGeometry(2.95, 1.25, 4).rotateY(PI / 4).translate(x, deck + 2.98, z), tin, 0.1);
  kit.pole(V(x, deck + 3.4, z), V(x, deck + 6, z), 0.03, 0xdad8d2);
  // Ladder up the side that faces the track.
  const top = V(x + 1.6, deck, z + 0.9),
    foot = V(x + 3.3, height(x + 3.3, -(z + 0.9)), z + 0.9);
  for (const d of [-0.22, 0.22])
    kit.pole(foot.clone().add(V(0, 0, d)), top.clone().add(V(0, 0.9, d)), 0.035, grey);
  for (let i = 1; i < 30; i++) {
    const p = foot.clone().lerp(top, i / 30);
    kit.pole(p.clone().add(V(0, 0, -0.22)), p.clone().add(V(0, 0, 0.22)), 0.02, grey, 0.02, 5);
  }
  scene.add(kit.mesh('fire tower'));
  const glass = new T.Mesh(
    new T.BoxGeometry(2.9, 1.1, 2.9).translate(x, deck + 1.65, z),
    new T.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.62, depthWrite: false }),
  );
  scene.add(glass);
}

// Someone has already lit the morning fire and put the billy on.
function camp(scene, obstacles, height) {
  const { end, line } = smoko;
  const s = end + 8.6,
    x = line(end) + 3.6,
    y = height(x, s),
    kit = joinery(),
    rnd = stream(58),
    V = (a, b, c) => new T.Vector3(x + a, y + b, -s + c);
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * 2 * PI,
      r = 0.13 + 0.06 * rnd();
    kit.add(
      new T.IcosahedronGeometry(r, 1)
        .scale(1.2, 0.8, 1)
        .translate(x + 0.62 * cos(a), y + 0.07, -s + 0.62 * sin(a)),
      0x9a948a,
      0.2,
    );
  }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    kit.pole(V(0.45 * cos(a), 0.06, 0.45 * sin(a)), V(-0.05 * cos(a), 0.34, -0.05 * sin(a)), 0.045, 0x3a2c24);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4;
    kit.pole(V(0.75 * cos(a), 0, 0.75 * sin(a)), V(-0.04 * cos(a), 1.4, -0.04 * sin(a)), 0.025, 0x5c4c3c);
  }
  kit.pole(V(0, 1.35, 0), V(0, 0.82, 0), 0.008, 0x55504b);
  kit.pole(V(0, 0.52, 0), V(0, 0.8, 0), 0.115, 0x5b5a5a, 0.115, 12);
  // Two split logs to sit on.
  for (const [a, b, turn] of [
    [1.75, 0.2, 1.45],
    [-0.3, -1.8, 0.15],
  ]) {
    kit.box(x + a, y + 0.42, -s + b, 1.7, 0.1, 0.36, 0xa88962, turn);
    for (const k of [-0.6, 0.6])
      kit.box(x + a + k * cos(turn), y + 0.18, -s + b - k * sin(turn), 0.24, 0.46, 0.3, 0x7c644c, turn);
  }
  scene.add(kit.mesh('morning fire'));
  obstacles.push({ x, s, r: 0.45 });
  const flames = new T.BufferGeometry(),
    v = [];
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7,
      r = 0.11 + 0.11 * rnd(),
      h = 0.26 + 0.28 * rnd();
    v.push(-r * cos(a), 0.1, -r * sin(a), r * cos(a), 0.1, r * sin(a), 0.05 * sin(i), h, 0.05 * cos(i));
  }
  flames.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  const blaze = new T.Mesh(
    flames,
    new T.MeshBasicMaterial({
      color: 0xff8c2e,
      transparent: true,
      opacity: 0.85,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  blaze.position.set(x, y, -s);
  scene.add(blaze);
  return (t) => blaze.scale.set(1, 0.85 + 0.2 * sin(11 * t) + 0.12 * sin(17.3 * t + 1), 1);
}

function face(name, detail) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 224;
  const g = canvas.getContext('2d'),
    rnd = stream(91);
  g.fillStyle = '#4b3a2b';
  g.fillRect(0, 0, 768, 224);
  // Routed letters on dark boards.
  for (let i = 0; i < 150; i++) {
    g.fillStyle = i % 2 ? '#2c201855' : '#8a6d4c44';
    g.fillRect(-60 + 768 * rnd(), 224 * rnd(), 90 + 420 * rnd(), 1 + 2 * rnd());
  }
  g.fillStyle = '#1e1611aa';
  for (const y of [74, 149]) g.fillRect(0, y, 768, 3);
  g.textAlign = 'center';
  g.fillStyle = '#ffeec3';
  g.font = 'bold 84px Georgia, serif';
  g.fillText(name, 384, 116, 700);
  g.fillStyle = '#f2c063';
  g.font = '600 40px sans-serif';
  g.fillText(detail, 384, 187, 690);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return new T.MeshLambertMaterial({ map });
}

// Snow poles keep a driver on the crest when the cloud comes over.
const snowPoles = [
  [262, 3],
  [274, 3.1],
  [287, 3.1],
  [300, 3],
  [327, 3.1],
  [340, -2.9],
  [353, 2.9],
  [366, -2.9],
  [380, 3],
  [401, 3.2],
  [434, -3.2],
  [454, 3.1],
  [515, -3.6],
];

/**
 * Signs, start posts and finish flags, facing whichever way the track is being driven.
 * `poles` are [station, metres right]. `arrival` is the sign at the finish.
 */
export function waymarks(
  scene,
  obstacles,
  height,
  { destination, end, line, name: track, rise, stages } = smoko,
  {
    poles = snowPoles,
    arrival = [destination, 'Kettle’s on'],
    side = (i, reverse) => (i === 0 ? (reverse ? -1 : 1) : i === 6 && reverse ? 1 : -1),
  } = {},
) {
  const reverse = new URLSearchParams(location.search).get('direction') === 'reverse',
    dir = reverse ? -1 : 1,
    groups = [];
  const wood = weathered(new T.MeshLambertMaterial({ color: 0x826c55 })),
    white = weathered(new T.MeshLambertMaterial({ color: 0xfff2d8 }), 0.45),
    orange = new T.MeshLambertMaterial({ color: 0xf0761f });
  const place = (s, a) => {
    const x = line(s) + a,
      g = new T.Group();
    g.position.set(x, height(x, s), -s);
    groups.push({ s, g });
    scene.add(g);
    return g;
  };
  function post(g, tall, tip = true, dx = 0) {
    const { x, y, z } = g.position,
      a = g.rotation.y,
      px = x + dx * cos(a),
      pz = z - dx * sin(a),
      pt = (h) => new T.Vector3(px, y + h, pz);
    obstacles.push({
      tree: true,
      post: true,
      // A sign's legs stay put. The rest can be pushed over.
      ...(tip ? { marker: { y, high: tall, parts: [g] } } : {}),
      x: px,
      s: -pz,
      r: 0.084,
      foot: pt(-0.22),
      knee: pt(1),
      fork: pt(tall),
      tie: pt(0.8),
    });
    const bands = tip
      ? [
          [-0.6, tall - 0.36, wood],
          [tall - 0.36, tall - 0.19, white],
          [tall - 0.19, tall, orange],
        ]
      : [[-0.6, tall, wood]];
    for (const [from, to, mat] of bands) {
      const m = new T.Mesh(new T.CylinderGeometry(0.08, 0.09, to - from, 8), mat);
      m.position.set(dx, (from + to) / 2, 0);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
  }
  function sign(s, a, name, detail) {
    const g = place(s, a);
    // Lift the board into view where the ground falls away beside the track.
    const lift = max(1.45, rise(s) + 1.35 - g.position.y);
    g.rotation.y = (reverse ? PI : 0) - Math.sign(a) * dir * 0.3;
    for (const dx of [-0.82, 0.82]) post(g, lift + 0.44, false, dx);
    const board = new T.Mesh(new T.BoxGeometry(2.36, 0.69, 0.09), [
      wood,
      wood,
      wood,
      wood,
      face(name, detail),
      wood,
    ]);
    board.position.set(0, lift, 0.12);
    board.castShadow = true;
    g.add(board);
    g.updateMatrixWorld(true);
    const p = board.getWorldPosition(new T.Vector3()),
      q = board.getWorldQuaternion(new T.Quaternion());
    obstacles.push({
      wood: true,
      x: p.x,
      y: p.y,
      s: -p.z,
      w: 2.36,
      h: 0.69,
      d: 0.09,
      turn: { x: q.x, y: q.y, z: q.z, w: q.w },
    });
  }
  for (const [i, h] of stages.entries()) {
    const from = reverse ? (stages[i + 1]?.stop ?? end) : h.stop;
    // Signs stand on the uphill side, well past the front of the start grid.
    sign(from + dir * 12, side(i, reverse) * 5.1, h.name, track);
  }
  const finish = reverse ? 10 : end,
    start = reverse ? end : 10;
  if (!reverse) sign(end + 5.5, -3.2, ...arrival);
  for (const d of [-1, 1]) {
    post(place(start, d * 5.4), 2.1);
    const g = place(finish, d * 4.6);
    post(g, 3.3);
    const flag = new T.PlaneGeometry(1.6, 0.9, 12, 6),
      p = flag.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) + 0.8;
      p.setXYZ(i, d * t, 2.74 + p.getY(i) - 0.09 * t, 0.17 * t * sin(5.3 * t + d));
    }
    flag.computeVertexNormals();
    const panels = flag.toNonIndexed(),
      rgb = [],
      checks = [new T.Color(0x24231f), new T.Color(0xfff0d0)];
    for (let i = 0; i < 72; i++) {
      const c = checks[(Math.floor(i / 24) + Math.floor((i % 12) / 2)) % 2];
      for (let j = 0; j < 6; j++) rgb.push(c.r, c.g, c.b);
    }
    panels.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.add(new T.Mesh(panels, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })));
  }
  for (const [s, a] of poles) post(place(s, a), 2.3);
  return (s) => {
    for (const { s: at, g } of groups) g.visible = abs(at - s) < 110;
  };
}

export function landmarks(scene, obstacles, height) {
  fireTower(scene, obstacles, height);
  const fire = camp(scene, obstacles, height),
    posts = waymarks(scene, obstacles, height);
  return (t, c) => {
    posts(c.s);
    fire(t);
  };
}
