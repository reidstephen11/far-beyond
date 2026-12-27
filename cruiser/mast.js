import * as T from 'three';
import { joinery, waymarks } from '../smoko/tower.js';
import * as route from './route.js';

const { cos, sin, PI } = Math;
const { end, line } = route;
const V = (x, y, z) => new T.Vector3(x, y, z);

// The old radio mast that gave the hill its name: a square lattice tower, two dishes and a tin hut.
function mast(scene, obstacles, height) {
  const s = end + 10,
    x = line(end) - 8.2,
    kit = joinery(),
    y = height(x, s),
    tall = 21,
    steel = 0xb9bec0,
    red = 0xb8452f;
  const leg = (i, h) => {
    const w = 1.25 - 0.9 * (h / tall);
    return V(x + (i === 1 || i === 2 ? w : -w), y + h, -s + (i > 1 ? w : -w));
  };
  const levels = Array.from({ length: 13 }, (_, i) => 0.3 + ((tall - 0.3) * i) / 12);
  for (let i = 0; i < 4; i++) {
    const foot = leg(i, 0);
    foot.y = height(foot.x, -foot.z) - 0.4;
    kit.box(foot.x, foot.y + 0.42, foot.z, 0.6, 0.6, 0.6, 0xa9a69c);
    kit.pole(foot, leg(i, levels[1]), 0.055, steel);
    // Every third bay is painted, so aircraft see it.
    for (let k = 1; k < 12; k++)
      kit.pole(leg(i, levels[k]), leg(i, levels[k + 1]), 0.045, k % 6 > 2 ? red : steel, 0.045, 5);
    for (let k = 0; k < 12; k++) {
      const j = (i + 1) % 4,
        tone = k % 6 > 2 ? red : steel;
      kit.pole(leg(i, levels[k]), leg(j, levels[k + 1]), 0.022, tone, 0.022, 4);
      kit.pole(leg(i, levels[k + 1]), leg(j, levels[k + 1]), 0.022, tone, 0.022, 4);
    }
    obstacles.push({
      tree: true,
      x: foot.x,
      s: -foot.z,
      r: 0.12,
      foot,
      knee: leg(i, 3),
      fork: leg(i, tall),
      tie: leg(i, 1),
    });
  }
  kit.pole(V(x, y + tall, -s), V(x, y + tall + 3.4, -s), 0.03, steel);
  for (const [h, a] of [
    [16.4, 0.6],
    [13.2, 2.5],
  ]) {
    const at = V(x + 0.95 * sin(a), y + h, -s + 0.95 * cos(a));
    kit.pole(V(x, y + h, -s), at, 0.05, steel);
    kit.add(
      new T.CylinderGeometry(0.85, 0.7, 0.4, 18)
        .rotateX(PI / 2)
        .rotateY(a)
        .translate(at.x, at.y, at.z),
      0xe9e7df,
      0.05,
    );
  }
  // The equipment hut, with a tin roof and a green door.
  const hx = x + 0.2,
    hs = s + 5.4,
    hy = height(hx, hs);
  kit.box(hx, hy + 0.1, -hs, 3.3, 0.6, 2.7, 0xa9a69c);
  kit.box(hx, hy + 1.45, -hs, 3, 2.2, 2.4, 0xcdc6b1);
  for (let k = -2; k <= 2; k++) kit.box(hx + k * 0.6, hy + 1.45, -hs + 1.21, 0.035, 2.2, 0.03, 0xb1aa96);
  kit.box(hx + 0.7, hy + 1.25, -hs + 1.23, 0.85, 1.8, 0.05, 0x4d6a52);
  kit.add(new T.BoxGeometry(3.6, 0.09, 3).rotateX(0.08).translate(hx, hy + 2.66, -hs), 0x9a5a42, 0.15);
  scene.add(kit.mesh('radio mast'));
  obstacles.push({ wood: true, x: hx, y: hy + 1.3, s: hs, w: 3.3, h: 2.8, d: 2.7 });
}

// An old orange phone box, still standing where the reception is best.
function phoneBox(scene, obstacles, height) {
  const s = end + 8.4,
    x = line(end) + 4.4,
    y = height(x, s),
    kit = joinery(),
    turn = -0.35,
    at = (a, b) => [x + a * cos(turn) + b * sin(turn), -s - a * sin(turn) + b * cos(turn)];
  const box = (a, h, b, w, t, d, colour) => {
    const [px, pz] = at(a, b);
    kit.box(px, y + h, pz, w, t, d, colour, turn, 0.06);
  };
  const orange = 0xd9682a;
  box(0, 0.02, 0, 1.15, 0.24, 1.15, 0xa9a69c);
  for (const a of [-0.45, 0.45]) for (const b of [-0.45, 0.45]) box(a, 1.2, b, 0.08, 2.2, 0.08, 0xd8d6cf);
  box(0, 2.42, 0, 1.08, 0.34, 1.08, orange);
  box(0, 0.42, -0.46, 0.9, 0.62, 0.05, orange);
  for (const a of [-0.46, 0.46]) box(a, 0.42, 0, 0.05, 0.62, 0.9, orange);
  box(0, 1.35, -0.4, 0.4, 0.55, 0.14, 0x55585a);
  box(-0.12, 1.38, -0.31, 0.08, 0.28, 0.07, 0x1e1e1e);
  box(0, 0.98, -0.32, 0.74, 0.05, 0.3, 0x8d8f90);
  scene.add(kit.mesh('phone box'));
  const glass = new T.Mesh(
    new T.BoxGeometry(0.94, 1.45, 0.94).rotateY(turn).translate(x, y + 1.5, -s),
    new T.MeshLambertMaterial({ color: 0xcfe2e6, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  scene.add(glass);
  obstacles.push({
    wood: true,
    x,
    y: y + 1.3,
    s,
    w: 1.1,
    h: 2.6,
    d: 1.1,
    turn: new T.Quaternion().setFromAxisAngle(V(0, 1, 0), turn),
  });
}

export function landmarks(scene, obstacles, height) {
  mast(scene, obstacles, height);
  phoneBox(scene, obstacles, height);
  const posts = waymarks(scene, obstacles, height, route, {
    arrival: ['Telecom Hill', 'One bar of reception'],
    poles: [
      [428, 3.1],
      [441, -3],
      [455, 3.1],
      [471, -3],
      [505, 3],
      [519, 3.1],
      [533, 3.1],
      [562, 6],
      [562, -6],
      [648, 6],
      [648, -6],
    ],
    // Signs stand on the uphill side.
    side: (i, reverse) => (i === 5 || (i === 6 && reverse) ? -1 : 1),
  });
  return (_, c) => posts(c.s);
}
