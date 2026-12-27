// What people left out here, from the camps and the old railway to a yacht club with no water.
// Nothing on or beside the salt will hold a winch. Posts there only stop a truck.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { stream as seeded } from '../crossing/fracture.js';
import { carpentry, rough, yaw } from '../flinders/carpentry.js';
import { boulder } from '../flinders/boulders.js';
import { rockMaterial } from '../flinders/ground.js';
import { areas, bars, camp, finds, range } from './plan.js';
import { shore, waterAt } from './terrain.js';
import { flock } from './pelicans.js';

const { PI, atan2, cos, hypot, max, min, sin } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
const find = (id) => finds.find((a) => a.id === id);
/** Closer to the salt than this, a post is plain timber. A winch rope is 30 m long. */
const SAFE = 36;

export function outpost(scene, obstacles, land) {
  const rnd = seeded(3307);
  const yard = {
    push(o) {
      if (!o.tree || shore(o.x, o.s) > SAFE) return obstacles.push(o);
      return obstacles.push({
        wood: true,
        x: o.x,
        s: o.s,
        y: (o.foot.y + o.fork.y) / 2,
        w: 2 * o.r,
        h: o.fork.y - o.foot.y,
        d: 2 * o.r,
        turn: { x: 0, y: 0, z: 0, w: 1 },
      });
    },
  };
  const { timber, iron, rust, piece, bar, post, sign, finish } = carpentry(scene, yard, land);
  const on = (x, s, lift = 0) => V(x, land.height(x, s) + lift, -s);
  const paint = (color, side = T.FrontSide) => new T.MeshLambertMaterial({ color, side });
  const white = paint(0xd9d3c6),
    red = paint(0xa83a26),
    ash = paint(0x5a514b),
    canvas = paint(0x7d7a55),
    faded = paint(0x8fa3a4),
    tyre = paint(0x2b2927),
    dark = paint(0x1d1b1a);

  sign(camp.x - 7, camp.s + 9, -0.32, 'River Camp', 'Far Camp is over the river and the salt');
  sign(range.x - 6, range.s + 5, 0.12, 'Far Camp', 'You made it');
  sign(56.5, -240, 0.2, 'Floodway', 'Fast water · Hold your line');
  sign(66, -48, 0.12, 'Soft salt', 'Keep moving or you will sink');
  sign(-127, -47, 0.2, 'Soft salt', 'Keep moving or you will sink');
  sign(277, -68, -0.1, 'Soft salt', 'Keep moving or you will sink');

  // Depth posts along both edges of the old road crossing.
  const flat = new T.Quaternion(),
    depthBand = new T.CylinderGeometry(0.055, 0.055, 0.47, 8);
  {
    const line = bars[0].at;
    for (let k = 0; k < 7; k++) {
      const t = 0.1 + (k / 6) * 2.75,
        i = min(line.length - 2, Math.floor(t)),
        f = t - i,
        [ax, as] = line[i],
        [bx, bs] = line[i + 1],
        l = hypot(bx - ax, bs - as);
      for (const side of [-1, 1]) {
        if ((k === 2 && side < 0) || (k === 5 && side > 0)) continue;
        const x = ax + (bx - ax) * f + (side * 5.6 * (bs - as)) / l,
          s = as + (bs - as) * f - (side * 5.6 * (bx - ax)) / l;
        const lean = 0.1 * (rnd() - 0.2);
        const foot = on(x, s, -0.3),
          at = (h) => foot.clone().add(V(-lean * h, h, lean * 0.4 * h));
        // Thin enough to go down at a touch (crossing/markerPosts.js).
        const parts = [];
        for (let b = 0; b < 5; b++) {
          const band = new T.Mesh(depthBand, b % 2 ? red : white);
          band.position.copy(at((b + 0.5) * 0.46));
          band.quaternion.setFromUnitVectors(V(0, 1, 0), at(1).sub(foot).normalize());
          band.castShadow = band.receiveShadow = true;
          scene.add(band);
          parts.push(band);
        }
        obstacles.push({ x, s, r: 0.055, marker: { stake: true, y: foot.y + 0.3, high: 2, parts } });
      }
    }
  }

  // A fire ring, two swags and a billy at each camp.
  for (const [cx, cs, turn] of [
    [camp.x + 9.5, camp.s + 9, 0.4],
    [range.x - 13.5, range.s - 1, 1.9],
  ]) {
    piece(ash, new T.CylinderGeometry(0.62, 0.7, 0.06, 14), on(cx, cs, 0.02));
    for (let i = 0; i < 10; i++) {
      const a = (i * 2 * PI) / 10;
      piece(
        ash,
        new T.DodecahedronGeometry(0.13 + 0.05 * rnd()),
        on(cx + 0.82 * cos(a), cs + 0.82 * sin(a), 0.05),
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + turn;
      bar(
        timber,
        on(cx + 0.5 * cos(a), cs + 0.5 * sin(a), 0.06),
        on(cx - 0.3 * cos(a), cs - 0.3 * sin(a), 0.26),
        0.05,
      );
    }
    for (const k of [0, 1]) {
      const a = turn + 1.5 + k * 1.1;
      // A rolled-out swag: a flat bed with the flap turned back.
      const middle = on(cx + 2.7 * cos(a), cs + 2.7 * sin(a)),
        turn2 = yaw(a);
      const lay = (material, w, h, d, y, z) =>
        piece(
          material,
          new RoundedBoxGeometry(w, h, d, 2, h * 0.42),
          V(0, y, z).applyQuaternion(turn2).add(middle),
          turn2,
        );
      lay(canvas, 0.92, 0.2, 2.05, 0.1, 0);
      lay(faded, 0.86, 0.07, 1.25, 0.22, 0.34);
      lay(white, 0.6, 0.13, 0.36, 0.25, -0.76);
    }
    piece(iron, new T.CylinderGeometry(0.11, 0.11, 0.2, 12), on(cx + 0.95, cs - 0.5, 0.1));
  }

  // The Siding: a length of the old line, what is left of its platform, and a water tank.
  {
    const from = [-34, -134],
      to = [54, -137.5],
      long = hypot(to[0] - from[0], to[1] - from[1]),
      heading = atan2(to[0] - from[0], to[1] - from[1]),
      turn = yaw(heading);
    const at = (t, side) => [
      from[0] + (to[0] - from[0]) * (t / long) + side * cos(heading),
      from[1] + (to[1] - from[1]) * (t / long) - side * sin(heading),
    ];
    for (let t = 0; t < long; t += 0.72) {
      if (rnd() < 0.09) continue;
      const p = on(...at(t, 0.06 * (rnd() - 0.5)), 0.015);
      piece(timber, rough(2.1 + 0.2 * rnd(), 0.13, 0.23), p, yaw(heading + 0.07 * (rnd() - 0.5)));
    }
    for (const side of [-0.55, 0.55])
      for (let t = side < 0 ? 0 : 7; t < long - (side < 0 ? 9 : 0); t += 2) {
        const a = on(...at(t, side), 0.12),
          b = on(...at(t + 2, side), 0.12);
        bar(rust, a, b, 0.035, 4);
      }
    // The platform, with its boards gone in places.
    for (let i = 0; i < 26; i++) {
      if ([4, 5, 11, 17, 18, 19].includes(i)) continue;
      const [x, s] = at(30 + 0.36 * i, 2.9);
      const p = on(x, s, 0.62);
      piece(timber, rough(2.4, 0.06, 0.3), p, turn);
    }
    for (const t of [30, 34.4, 38.9])
      for (const side of [1.85, 3.95]) {
        const [x, s] = at(t, side);
        bar(timber, on(x, s, -0.2), on(x, s, 0.6), 0.09, 6);
      }
    const [mx, ms] = at(34.4, 2.9);
    obstacles.push({
      wood: true,
      x: mx,
      s: ms,
      y: land.height(mx, ms) + 0.34,
      w: 2.4,
      h: 0.66,
      d: 9.6,
      turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
    });
    const [tx, ts] = at(48, 5.2),
      y = land.height(tx, ts);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      post(tx + 1.15 * a, ts + 1.15 * b, 3.1, 0.12);
    for (const k of [-1, 0, 1]) piece(timber, rough(0.24, 0.2, 3), V(tx + 1.1 * k, y + 3.15, -ts), turn);
    piece(rust, new T.CylinderGeometry(1.45, 1.45, 1.9, 22), V(tx, y + 4.2, -ts));
    piece(rust, new T.ConeGeometry(1.5, 0.34, 22), V(tx, y + 5.32, -ts));
    for (const h of [0.55, 0.05, -0.5])
      piece(iron, new T.TorusGeometry(1.46, 0.025, 5, 26).rotateX(PI / 2), V(tx, y + 4.2 + h, -ts));
    bar(rust, V(tx + 1.4, y + 3.5, -ts), V(tx + 2.5, y + 3.4, -ts), 0.07, 8);
    bar(rust, V(tx + 2.5, y + 3.42, -ts), V(tx + 2.5, y + 2.5, -ts), 0.07, 8);
    sign(
      find('the-siding').x - 8,
      find('the-siding').s + 4.6,
      2.9,
      'Reckoning Siding',
      'No trains since 1980',
    );
  }

  // Fence posts march out from the shore. Somebody once ran cattle on the lake bed.
  for (let i = 0; i < 19; i++) {
    if ([5, 9, 10, 14, 17].includes(i)) continue;
    const x = -36 + 1.4 * i,
      s = -50 + 5.2 * i,
      h = 1.25 + 0.25 * rnd() - 0.028 * i;
    const foot = on(x, s, -0.3),
      top = foot.clone().add(V(0.22 * (rnd() - 0.5), h + 0.3, 0.22 * (rnd() - 0.5)));
    bar(timber, foot, top, 0.07 - 0.0015 * i, 6);
    obstacles.push({ wood: true, x, s, y: foot.y + (h + 0.3) / 2, w: 0.13, h: h + 0.3, d: 0.13, turn: flat });
  }

  truck();
  club();
  works();
  cairn();
  // The last things to go into the merged batches.
  finish();

  /** A 1940s lorry that broke through and never came out. */
  function truck() {
    const base = V(178.5, land.height(178.5, 108) - 0.5, -108);
    const turn = yaw(0.7).multiply(new T.Quaternion().setFromEuler(new T.Euler(0.1, 0, -0.13)));
    const put = (material, g, x, y, z, tilt) =>
      piece(
        material,
        g,
        V(x, y, z).applyQuaternion(turn).add(base),
        tilt ? turn.clone().multiply(tilt) : turn.clone(),
      );
    const roll = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), PI / 2);
    // Ladder frame, bonnet, cab with its glass gone, and a timber tray.
    for (const x of [-0.42, 0.42]) put(rust, new T.BoxGeometry(0.09, 0.16, 5.2), x, 0.62, 0.2);
    const bonnet = new T.CylinderGeometry(0.5, 0.56, 1.35, 14, 1, false, -PI / 2, PI).rotateX(PI / 2);
    put(rust, bonnet, 0, 0.98, -1.65);
    put(rust, new T.BoxGeometry(1.06, 0.42, 1.35), 0, 0.82, -1.65);
    put(iron, new T.BoxGeometry(0.82, 0.78, 0.07), 0, 1.03, -2.36);
    for (let i = 0; i < 7; i++) put(dark, new T.BoxGeometry(0.045, 0.62, 0.03), -0.3 + 0.1 * i, 1.03, -2.41);
    for (const x of [-1, 1]) {
      const guard = new T.TorusGeometry(0.5, 0.17, 6, 12, PI).scale(1, 1, 1.25).rotateY(PI / 2);
      put(rust, guard, 0.78 * x, 0.6, -1.72);
      put(iron, new T.SphereGeometry(0.13, 12, 8), 0.56 * x, 1.2, -2.32);
      put(rust, new T.BoxGeometry(0.05, 0.78, 1.15), 0.77 * x, 1.05, -0.38);
      for (const z of [-0.93, 0.17]) put(rust, new T.BoxGeometry(0.07, 0.72, 0.07), 0.74 * x, 1.78, z);
    }
    put(rust, new T.BoxGeometry(1.5, 0.8, 0.05), 0, 1.05, -0.95);
    put(rust, new T.BoxGeometry(1.5, 1.45, 0.05), 0, 1.4, 0.2);
    put(dark, new T.BoxGeometry(1.4, 0.35, 0.45), 0, 0.95, -0.05);
    put(rust, new T.BoxGeometry(1.62, 0.06, 1.35).translate(0, 0, 0), 0, 2.15, -0.38);
    put(
      iron,
      new T.TorusGeometry(0.21, 0.018, 6, 18),
      -0.34,
      1.42,
      -0.62,
      new T.Quaternion().setFromEuler(new T.Euler(-0.7, 0, 0)),
    );
    for (let i = 0; i < 9; i++)
      if (i !== 3 && i !== 6) put(timber, rough(0.2, 0.05, 2.7), -0.88 + 0.22 * i, 0.86, 1.68);
    for (const x of [-1, 1]) put(timber, rough(0.05, 0.3, 2.7), 0.98 * x, 1.12, 1.68);
    for (const [x, z] of [
      [-0.76, -1.72],
      [0.76, -1.72],
      [-0.78, 1.9],
      [0.78, 1.9],
    ]) {
      put(tyre, new T.TorusGeometry(0.34, 0.1, 8, 20).rotateY(PI / 2), x, 0.5, z);
      put(rust, new T.CylinderGeometry(0.27, 0.27, 0.12, 14), x, 0.5, z, roll);
    }
    for (const [y, z, w, h, d] of [
      [0.95, -1.7, 1.7, 0.9, 1.5],
      [1.3, -0.38, 1.6, 1.7, 1.2],
      [0.9, 1.68, 2, 0.5, 2.7],
    ]) {
      const p = V(0, y, z).applyQuaternion(turn).add(base);
      obstacles.push({
        wood: true,
        x: p.x,
        y: p.y,
        s: -p.z,
        w,
        h,
        d,
        turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
      });
    }
  }

  /** A jetty out over dry salt, a shed, and one boat waiting for the lake to fill. */
  function club() {
    const p = find('yacht-club');
    const X = 246,
      S = 45,
      dir = -0.55,
      turn = yaw(dir),
      at = (t, side = 0) => [X + t * sin(dir) + side * cos(dir), S + t * cos(dir) - side * sin(dir)];
    const deck = max(land.height(X, S), land.height(...at(4))) + 0.62;
    for (let i = 0; i < 46; i++) {
      if ([13, 14, 25, 33, 34, 35, 41].includes(i)) continue;
      const [x, s] = at(i * 0.34);
      piece(
        timber,
        rough(1.7, 0.055, 0.29),
        V(x, deck + 0.02 * (rnd() - 0.5), -s),
        yaw(dir + 0.05 * (rnd() - 0.5)),
      );
    }
    for (let t = 0; t < 16; t += 3)
      for (const side of [-0.78, 0.78]) {
        const [x, s] = at(t, side),
          foot = on(x, s, -0.3);
        bar(timber, foot, V(x, deck + (t % 6 ? 0.02 : 0.75), -s), 0.08, 7);
      }
    {
      const [x, s] = at(7.6),
        low = land.height(x, s);
      obstacles.push({
        wood: true,
        x,
        s,
        y: (low + deck) / 2,
        w: 1.7,
        h: deck - low + 0.06,
        d: 15.7,
        turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
      });
    }
    // The shed.
    const hx = 274,
      hs = 44,
      hy = land.height(hx, hs) - 0.1,
      out = yaw(0.45);
    const wall = (g, x, y, z, m = faded) =>
      piece(
        m,
        g,
        V(x, y, z)
          .applyQuaternion(out)
          .add(V(hx, hy, -hs)),
        out.clone(),
      );
    wall(new T.BoxGeometry(3.6, 2.3, 0.06), 0, 1.15, -1.4);
    wall(new T.BoxGeometry(0.06, 2.3, 2.8), -1.8, 1.15, 0);
    wall(new T.BoxGeometry(0.06, 2.3, 2.8), 1.8, 1.15, 0);
    wall(new T.BoxGeometry(1.2, 2.3, 0.06), -1.2, 1.15, 1.4);
    wall(new T.BoxGeometry(1.4, 2.3, 0.06), 1.1, 1.15, 1.4);
    wall(new T.BoxGeometry(1, 0.35, 0.06), -0.1, 2.12, 1.4);
    // Ribs in the sheeting.
    for (let i = 0; i < 13; i++)
      for (const z of [-1.44, 1.44])
        if (z < 0 || i < 5 || i > 7) wall(new T.BoxGeometry(0.05, 2.3, 0.03), -1.75 + i * 0.292, 1.15, z);
    for (let i = 0; i < 10; i++)
      for (const x of [-1.84, 1.84]) wall(new T.BoxGeometry(0.03, 2.3, 0.05), x, 1.15, -1.3 + i * 0.29);
    for (const side of [-1, 1]) {
      const g = new T.BoxGeometry(2.05, 0.05, 3.2).rotateZ(-side * 0.3);
      wall(g, side * 0.96, 2.56, 0, rust);
    }
    for (const z of [-1.4, 1.4]) {
      const gable = new T.BufferGeometry().setFromPoints([
        V(-1.8, 2.3, z),
        V(1.8, 2.3, z),
        V(0, 2.86, z),
        V(1.8, 2.3, z),
        V(-1.8, 2.3, z),
        V(0, 2.86, z),
      ]);
      gable.computeVertexNormals();
      gable.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(12), 2));
      wall(gable, 0, 0, 0);
    }
    obstacles.push({
      wood: true,
      x: hx,
      s: hs,
      y: hy + 1.3,
      w: 3.7,
      h: 2.6,
      d: 2.9,
      turn: { x: out.x, y: out.y, z: out.z, w: out.w },
    });
    sign(p.x + 1, p.s + 14.5, 0.6, 'Yacht Club', 'Next race: when it rains');

    // The boat lies over on its bilge.
    const [bx, bs] = at(10, 3.6);
    const lie = yaw(dir + 0.25).multiply(new T.Quaternion().setFromEuler(new T.Euler(0.03, 0, 0.33)));
    const hull = [],
      face = [],
      N = 14,
      M = 8,
      LONG = 5.2;
    for (let i = 0; i <= N; i++)
      for (let k = 0; k <= M; k++) {
        const t = i / N,
          a = (k / M - 0.5) * PI,
          beam = 0.92 * sin(PI * (0.17 + 0.83 * t)) ** 0.75 * (t < 0.98 ? 1 : 0.06),
          sheer = 0.62 + 0.24 * (2 * t - 0.8) ** 2;
        const u = sin(a);
        hull.push(beam * u, sheer - sheer * cos(a) ** 0.72 * (1 - 0.35 * t * t), LONG * (0.5 - t));
      }
    for (let i = 0; i < N; i++)
      for (let k = 0; k < M; k++) {
        const a = i * (M + 1) + k,
          b = a + M + 1;
        face.push(a, a + 1, b, a + 1, b + 1, b);
      }
    for (let k = 1; k < M; k++) face.push(0, k + 1, k);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(hull, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array((hull.length / 3) * 2), 2));
    g.setIndex(face);
    g.computeVertexNormals();
    const boat = V(bx, land.height(bx, bs) + 0.2, -bs);
    const put = (m, shape, x, y, z) =>
      piece(m, shape, V(x, y, z).applyQuaternion(lie).add(boat), lie.clone());
    put(paint(0x3f7f8c, T.DoubleSide), g, 0, 0, 0);
    for (const z of [-0.7, 0.55, 1.6]) put(timber, rough(1.55, 0.04, 0.24), 0, 0.5, z);
    put(timber, new T.CylinderGeometry(0.035, 0.05, 5.6, 8), 0, 3.1, -0.8);
    put(timber, new T.CylinderGeometry(0.03, 0.03, 2.5, 8).rotateX(PI / 2), 0, 1.1, 0.45);
    put(canvas, new T.CapsuleGeometry(0.1, 2.1, 4, 8).rotateX(PI / 2), 0, 1.22, 0.45);
    const middle = V(0, 0.4, 0).applyQuaternion(lie).add(boat);
    obstacles.push({
      wood: true,
      x: middle.x,
      y: middle.y,
      s: -middle.z,
      w: 1.7,
      h: 0.8,
      d: 4.8,
      turn: { x: lie.x, y: lie.y, z: lie.z, w: lie.w },
    });
  }

  /** A loader that carried salt to the heaps, and a dray with a wheel gone. */
  function works() {
    const foot = on(243.5, 224.5),
      high = V(249, land.height(250, 222) + 1.7, -222.3);
    const side = high.clone().sub(foot).setY(0).normalize(),
      off = V(-side.z, 0, side.x).multiplyScalar(0.42);
    for (const k of [-1, 1]) {
      const a = foot
          .clone()
          .addScaledVector(off, k)
          .add(V(0, 0.45, 0)),
        b = high.clone().addScaledVector(off, k);
      bar(rust, a, b, 0.05, 4);
      bar(rust, a.clone().add(V(0, 0.4, 0)), b.clone().add(V(0, 0.4, 0)), 0.04, 4);
      for (let i = 0; i <= 6; i++) {
        const p = a.clone().lerp(b, i / 6);
        bar(rust, p, p.clone().add(V(0, 0.4, 0)), 0.025, 4);
      }
      for (const t of [0.05, 0.55]) {
        const p = a.clone().lerp(b, t);
        bar(rust, p, V(p.x, land.height(p.x, -p.z) - 0.2, p.z), 0.05, 4);
      }
    }
    for (let i = 0; i < 13; i++) {
      const p = foot
        .clone()
        .add(V(0, 0.52, 0))
        .lerp(high.clone().add(V(0, 0.07, 0)), i / 12);
      bar(iron, p.clone().sub(off), p.clone().add(off), 0.045, 7);
    }
    const mid = foot.clone().lerp(high, 0.42);
    const turn = yaw(atan2(side.x, -side.z));
    obstacles.push({
      wood: true,
      x: mid.x,
      s: -mid.z,
      y: mid.y,
      w: 1,
      h: 1.6,
      d: 4,
      turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
    });
    const dx = 229,
      ds = 243,
      y = land.height(dx, ds),
      lean = yaw(1.1).multiply(new T.Quaternion().setFromEuler(new T.Euler(0, 0, 0.2)));
    const put = (m, g, a, b, c) =>
      piece(
        m,
        g,
        V(a, b, c)
          .applyQuaternion(lean)
          .add(V(dx, y, -ds)),
        lean.clone(),
      );
    for (let i = 0; i < 6; i++) put(timber, rough(0.27, 0.06, 2.6), -0.7 + 0.28 * i, 0.72, 0);
    for (const x of [-0.85, 0.85]) put(timber, rough(0.05, 0.35, 2.6), x, 0.95, 0);
    for (const x of [-0.5, 0.5]) put(timber, rough(0.09, 0.09, 2.4), x, 0.66, -2.3);
    for (const [x, tall] of [
      [-1, 0.62],
      [1, 0.62],
    ]) {
      if (x > 0) continue;
      put(rust, new T.TorusGeometry(tall, 0.035, 5, 24).rotateY(PI / 2), x, 0.62, 0.1);
      for (let k = 0; k < 5; k++)
        put(timber, new T.CylinderGeometry(0.03, 0.03, 2 * tall, 5).rotateX((k * PI) / 5), x, 0.62, 0.1);
    }
    obstacles.push({
      wood: true,
      x: dx,
      s: ds,
      y: y + 0.6,
      w: 1.9,
      h: 1,
      d: 2.7,
      turn: { x: lean.x, y: lean.y, z: lean.z, w: lean.w },
    });
  }

  /** Stones carried out here one at a time. */
  function cairn() {
    const [fx, fs] = find('the-cairn').flag;
    const cx = fx - 2.2,
      cs = fs + 1.4,
      y = land.height(cx, cs);
    const kinds = [0, 1, 2, 3].map((k) => boulder(k, 3)),
      lists = kinds.map(() => []),
      q = new T.Quaternion();
    const lay = (px, py, ps, r) => {
      const k = Math.floor(rnd() * 4);
      q.setFromEuler(new T.Euler(0.5 * (rnd() - 0.5), rnd() * 6.283, 0.5 * (rnd() - 0.5)));
      const m = new T.Matrix4().compose(V(px, py, -ps), q, V(r * 1.15, r * 0.72, r));
      lists[k].push(m);
    };
    for (let ring = 0; ring < 6; ring++) {
      const far = 1.15 - 0.2 * ring,
        n = [13, 11, 8, 6, 4, 1][ring];
      for (let i = 0; i < n; i++) {
        const a = (i * 6.283) / n + ring;
        lay(
          cx + (ring === 5 ? 0 : far * cos(a)),
          y + 0.12 + 0.31 * ring,
          cs + (ring === 5 ? 0 : far * sin(a)),
          0.33 - 0.02 * ring + 0.06 * rnd(),
        );
      }
      if (ring && ring < 5) lay(cx, y + 0.12 + 0.31 * ring, cs, far * 0.75);
    }
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.283,
        d = 1.9 + 2.2 * rnd(),
        x = cx + d * cos(a),
        s = cs + d * sin(a);
      lay(x, land.height(x, s) + 0.03, s, 0.12 + 0.13 * rnd());
    }
    obstacles.push({ wood: true, x: cx, s: cs, y: y + 0.35, w: 2.2, h: 0.8, d: 2.2, turn: flat });
    obstacles.push({ wood: true, x: cx, s: cs, y: y + 1.2, w: 1.2, h: 1.3, d: 1.2, turn: flat });
    const material = rockMaterial(),
      colour = new T.Color();
    lists.forEach((list, k) => {
      if (!list.length) return;
      const mesh = new T.InstancedMesh(kinds[k], material, list.length);
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(
          i,
          colour.setHex([0xc79a80, 0xa87e6c, 0xd8b49a][i % 3]).multiplyScalar(0.85 + 0.3 * rnd()),
        );
      });
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
    });
  }

  // Bits of cloth tied to a stake mark each find.
  const stakes = [];
  const cloth = (color) =>
    new T.MeshLambertMaterial({ color, side: T.DoubleSide, emissive: color, emissiveIntensity: 0.2 });
  const waiting = cloth(0xf2701c),
    got = cloth(0x37b98d);
  const stake = new T.CylinderGeometry(0.035, 0.05, 2.1, 6).translate(0, 0.85, 0),
    ribbon = new T.PlaneGeometry(0.62, 0.2, 8, 1).translate(0.31, 0, 0),
    rp = ribbon.attributes.position;
  for (let i = 0; i < rp.count; i++) rp.setZ(i, 0.07 * sin(rp.getX(i) * 10));
  ribbon.computeVertexNormals();
  for (const a of areas) {
    const [x, s] = a === range ? [range.flag[0] + 5, range.flag[1] + 1] : [a.flag[0] + 2, a.flag[1] + 1];
    const pole = new T.Mesh(stake, timber),
      tie = new T.Mesh(ribbon, waiting);
    pole.position.copy(on(x, s));
    tie.position.y = 1.78;
    pole.castShadow = true;
    pole.add(tie);
    scene.add(pole);
    obstacles.push({
      x,
      s,
      r: 0.045,
      marker: { stake: true, y: pole.position.y, high: 1.9, parts: [pole] },
    });
    stakes.push(tie);
  }

  const birds = flock(scene, land, waterAt);
  let shown = -1;
  return (t, c) => {
    stakes.forEach((f, i) => (f.rotation.y = 0.6 + 0.35 * sin(t * 1.7 + i * 2)));
    if (shown !== (c.found ?? 0)) {
      shown = c.found ?? 0;
      stakes.forEach((f, i) => (f.material = shown & (1 << i) ? got : waiting));
    }
    birds(t, c);
  };
}
