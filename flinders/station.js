// What people left behind: a ruined homestead, a windmill, fences, a railway bridge and a mine.
import * as T from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import { rockMaterial } from './ground.js';
import { frame, ghan, roadAt } from './terrain.js';
import { camp, areas } from './plan.js';
import { raceway } from './raceway.js';

const { sin, cos, PI, hypot, max, min, atan2, floor } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
const yaw = (h) => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -h);

function rough(w, h, d) {
  const g = new T.BoxGeometry(w, h, d, max(1, Math.round(w / 0.5)), 1, max(1, Math.round(d / 0.5)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = 13 * p.getX(i) + 7 * p.getZ(i) + 19 * p.getY(i);
    p.setXYZ(
      i,
      p.getX(i) + 0.012 * sin(a),
      p.getY(i) + 0.01 * sin(a * 1.7),
      p.getZ(i) + 0.012 * sin(a * 2.3),
    );
  }
  g.computeVertexNormals();
  return g;
}
/** A flat sign with its own front. The plain sides are drawn in one go. */
function plate(w, h, d, face, plain) {
  const g = new T.BoxGeometry(w, h, d);
  g.clearGroups();
  g.addGroup(0, 24, 0);
  g.addGroup(24, 6, 1);
  g.addGroup(30, 6, 0);
  return new T.Mesh(g, [plain, face]);
}
function woodPicture() {
  const rnd = stream(207),
    a = document.createElement('canvas');
  a.width = 128;
  a.height = 512;
  const g = a.getContext('2d');
  g.fillStyle = '#c2b8aa';
  g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = ['#7d706355', '#efe6d655', '#5c504766', '#a4968555'][i % 4];
    g.fillRect(rnd() * 128, rnd() * 512, 0.6 + 2.2 * rnd(), 30 + 240 * rnd());
  }
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function board(name, detail) {
  const a = document.createElement('canvas');
  a.width = 768;
  a.height = 224;
  const g = a.getContext('2d');
  g.fillStyle = '#5b2d20';
  g.fillRect(0, 0, 768, 224);
  g.strokeStyle = '#f0dcb4';
  g.lineWidth = 5;
  g.strokeRect(11, 11, 746, 202);
  g.textAlign = 'center';
  g.fillStyle = '#fff1d2';
  g.font = 'bold 82px "Barlow Condensed", sans-serif';
  g.fillText(name.toUpperCase(), 384, 112, 700);
  g.fillStyle = '#ffc773';
  g.font = 'bold 44px "Barlow Condensed", sans-serif';
  g.fillText(detail, 384, 180, 700);
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function station(scene, obstacles, land, trees) {
  const rnd = stream(4100);
  const grain = woodPicture();
  const timber = new T.MeshLambertMaterial({ map: grain, color: 0xb09a86 });
  const iron = new T.MeshStandardMaterial({ color: 0x9d9c98, roughness: 0.62, metalness: 0.55 });
  const rust = new T.MeshStandardMaterial({ color: 0x8a5238, roughness: 0.86, metalness: 0.25 });
  const parts = new Map();
  /** A plank, post or bar. Merged by material at the end. `solid` also stops a truck. */
  function piece(material, geometry, position, turn, solid) {
    geometry.applyQuaternion(turn ?? new T.Quaternion()).translate(position.x, position.y, position.z);
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry);
    if (solid)
      obstacles.push({
        wood: true,
        x: position.x,
        y: position.y,
        s: -position.z,
        w: solid[0],
        h: solid[1],
        d: solid[2],
        turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
      });
  }
  const bar = (material, a, b, r, sides = 6) => {
    const d = b.clone().sub(a),
      g = new T.CylinderGeometry(r, r, d.length(), sides, 1);
    piece(
      material,
      g,
      a.clone().add(b).multiplyScalar(0.5),
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()),
    );
  };
  const post = (x, s, h, r, y = land.height(x, s)) => {
    const at = (t) => V(x, y + t, -s);
    bar(timber, at(-0.4), at(h), r, 7);
    obstacles.push({
      tree: true,
      post: true,
      x,
      s,
      r,
      foot: at(-0.3),
      knee: at(h * 0.6),
      fork: at(h),
      tie: at(min(0.8, h * 0.6)),
    });
  };

  // The homestead: walls laid stone by stone, broken down at the corners and doorways.
  const stones = [],
    q = new T.Quaternion(),
    m = new T.Matrix4();
  const HX = 23,
    HS = 25,
    HT = -0.35;
  const house = (u, v) => [HX + u * cos(HT) + v * sin(HT), HS + v * cos(HT) - u * sin(HT)];
  function wall(u0, v0, u1, v1, top, gaps = []) {
    const length = hypot(u1 - u0, v1 - v0),
      dir = atan2(house(u1, v1)[0] - house(u0, v0)[0], house(u1, v1)[1] - house(u0, v0)[1]);
    const point = (t) => house(u0 + ((u1 - u0) * t) / length, v0 + ((v1 - v0) * t) / length);
    const turn = yaw(dir);
    const floorY = min(...[0, 0.5, 1].map((t) => land.height(...point(t * length))));
    const high = (t) => top(t / length) + 0.16 * sin(t * 5.1) + 0.1 * sin(t * 11.7);
    const open = (t, y) => gaps.some(([a, b, lo, hi]) => t > a && t < b && y > lo && y < hi);
    let row = 0;
    for (let y = -0.2; y < 3.4; y += 0.215, row++) {
      let t = row % 2 ? -0.05 : 0.12;
      while (t < length) {
        const w = 0.26 + 0.34 * rnd();
        const mid = t + w / 2;
        if (mid < length + 0.1 && y < high(mid) && !open(mid, y)) {
          const [x, s] = point(mid);
          q.setFromEuler(new T.Euler((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.06)).premultiply(turn);
          stones.push([
            m
              .clone()
              .compose(V(x, floorY + y + 0.1, -s), q, V(0.46 + 0.07 * rnd(), 0.2 + 0.03 * rnd(), w * 0.97)),
            rnd(),
          ]);
        }
        t += w;
      }
    }
    // The solid part follows the same steps, one block between openings.
    for (let t = 0; t < length; t += 0.7) {
      const mid = min(length, t + 0.35);
      if (open(mid, 0.5) || high(mid) < 0.3) continue;
      const [x, s] = point(mid),
        h = high(mid) + 0.2;
      obstacles.push({
        wood: true,
        x,
        s,
        y: floorY - 0.2 + h / 2,
        w: 0.48,
        h,
        d: 0.72,
        turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
      });
    }
  }
  const gone = (a, b) => (t) => a + (b - a) * t;
  wall(-5, -3, 5, -3, (t) => 2.6 - 1.9 * max(0, t - 0.55) * 2, [
    [2, 3.1, -1, 2.05],
    [5.4, 6.4, 0.85, 1.9],
  ]);
  wall(-5, 3, 5, 3, (t) => 2.5 - 1.5 * max(0, 0.4 - t) * 2, [
    [3, 4, 0.85, 1.9],
    [6.3, 7.3, 0.85, 1.9],
  ]);
  wall(-5, -3, -5, 3, (t) => 2.6 + 1.1 * (1 - Math.abs(2 * t - 1)));
  wall(5, -3, 5, 3, gone(0.7, 2.3), [[2.4, 3.4, 0.85, 3]]);
  wall(0.6, -3, 0.6, 3, gone(1.9, 2.4), [[2.5, 3.5, -1, 2]]);
  wall(-5.6, -0.9, -5.6, 0.9, () => 3.6);
  const block = toCreasedNormals(rough(1, 1, 1), 0.8);
  const masonry = rockMaterial();
  const walls = new T.InstancedMesh(block, masonry, stones.length),
    colour = new T.Color();
  stones.forEach(([matrix, tone], i) => {
    walls.setMatrixAt(i, matrix);
    walls.setColorAt(
      i,
      colour
        .setHex([0xe2cbb8, 0xd6b8a2, 0xcbb09f, 0xe9dac9, 0xc2a898][floor(tone * 5)])
        .multiplyScalar(0.9 + 0.16 * ((tone * 31) % 1)),
    );
  });
  walls.castShadow = walls.receiveShadow = true;
  walls.computeBoundingSphere();
  scene.add(walls);
  // Two roof beams still bridge the walls.
  for (const u of [-3.4, -1.4]) {
    const [ax, as] = house(u, -3.3),
      [bx, bs] = house(u + 0.3, 3.3),
      y = land.height(HX, HS) + 2.5;
    bar(timber, V(ax, y, -as), V(bx, y + 0.1, -bs), 0.09);
  }

  // Windmill, tank and trough.
  const WX = -13,
    WS = 24,
    wy = land.height(WX, WS);
  const leg = (i, t) => {
    const a = (i * PI) / 2 + PI / 4,
      r = 1.25 * (1 - t) + 0.14 * t;
    return V(WX + r * cos(a), wy - 0.2 + 8.6 * t, -WS + r * sin(a));
  };
  for (let i = 0; i < 4; i++) {
    bar(iron, leg(i, 0), leg(i, 1), 0.045);
    for (let k = 0; k < 5; k++) {
      const a = k / 5,
        b = (k + 1) / 5;
      bar(iron, leg(i, b), leg(i + 1, b), 0.022, 4);
      bar(iron, leg(i, a), leg(i + 1, b), 0.014, 4);
      bar(iron, leg(i + 1, a), leg(i, b), 0.014, 4);
    }
    const foot = leg(i, 0);
    obstacles.push({ wood: true, x: foot.x, s: -foot.z, y: foot.y + 1.2, w: 0.12, h: 2.6, d: 0.12 });
  }
  bar(iron, V(WX, wy, -WS), V(WX, wy + 8.6, -WS), 0.03, 5);
  const head = new T.Group();
  head.position.set(WX, wy + 8.75, -WS);
  head.rotation.y = 0.75;
  const blades = [];
  for (let i = 0; i < 18; i++) {
    const g = new T.PlaneGeometry(0.34, 1.02, 1, 3),
      p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setX(k, p.getX(k) * (0.62 + 0.4 * (p.getY(k) + 0.5)));
    g.rotateY(0.55)
      .translate(0, 0.98, 0)
      .rotateZ((i * 2 * PI) / 18);
    blades.push(g);
  }
  blades.push(
    new T.TorusGeometry(1.24, 0.018, 4, 40).toNonIndexed(),
    new T.TorusGeometry(0.55, 0.018, 4, 28).toNonIndexed(),
  );
  const fan = new T.Mesh(
    mergeGeometries(blades.map((g) => (g.index ? g.toNonIndexed() : g))),
    new T.MeshStandardMaterial({ color: 0xbdbbb5, roughness: 0.5, metalness: 0.6, side: T.DoubleSide }),
  );
  fan.position.z = 0.42;
  const tail = new T.Mesh(new T.PlaneGeometry(1.5, 0.75).rotateY(PI / 2).translate(0, 0, -1.9), fan.material);
  const shaft = new T.Mesh(
    new T.CylinderGeometry(0.05, 0.05, 2.2, 6).rotateX(PI / 2).translate(0, 0, -0.65),
    iron,
  );
  head.add(fan, tail, shaft);
  scene.add(head);
  const TX = -17.5,
    TS = 20.5,
    ty = land.height(TX, TS);
  const rings = [];
  for (let i = 0; i <= 26; i++) rings.push(new T.Vector2(1.75 + 0.022 * cos(i * PI), (i / 26) * 1.9));
  rings.push(new T.Vector2(1.68, 1.9), new T.Vector2(1.66, 1.5), new T.Vector2(0.01, 1.5));
  piece(iron, toCreasedNormals(new T.LatheGeometry(rings, 36), 0.9), V(TX, ty - 0.12, -TS));
  const drum = [];
  for (let i = 0; i < 14; i++)
    for (const y of [-0.3, 1.8])
      drum.push(TX + 1.77 * cos((i * PI) / 7), ty + y, -TS + 1.77 * sin((i * PI) / 7));
  obstacles.push({ rock: true, vertices: new Float32Array(drum), x: TX, s: TS, r: 1.8, topY: ty + 1.8 });

  // Fences have fallen in places. The gaps are wide enough for two trucks.
  const wires = [];
  for (const line of [
    [
      [32, 14],
      [47, 18],
    ],
    [
      [-26, 20],
      [-62, 38],
      [-90, 45],
    ],
    [
      [17, -66],
      [52, -86],
    ],
    [
      [74, 22],
      [96, 60],
    ],
    [
      [-28, -12],
      [-62, -2],
      [-96, 6],
    ],
    [
      [108, -20],
      [150, -34],
      [176, -44],
    ],
  ])
    for (let k = 0; k + 1 < line.length; k++) {
      const [a, b] = [line[k], line[k + 1]],
        length = hypot(b[0] - a[0], b[1] - a[1]);
      let last = null;
      for (let t = 0; t < length; t += 4.2) {
        const x = a[0] + ((b[0] - a[0]) * t) / length + (rnd() - 0.5) * 0.3,
          s = a[1] + ((b[1] - a[1]) * t) / length + (rnd() - 0.5) * 0.3;
        const near =
          (roadAt(x, s)?.d ?? 9) < 4.4 ||
          land.core(x, s) ||
          trees.some((o) => hypot(o.x - x, o.s - s) < 1.4) ||
          rnd() < 0.1;
        if (near) {
          last = null;
          continue;
        }
        const h = 1.12 + 0.16 * rnd();
        post(x, s, h, 0.062 + 0.02 * rnd());
        const here = V(x, land.height(x, s), -s);
        if (last)
          for (const y of [0.35, 0.68, 1.02])
            wires.push(last.x, last.y + y, last.z, here.x, here.y + y, here.z);
        last = here;
      }
    }
  const wire = new T.LineSegments(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(wires, 3)),
    new T.LineBasicMaterial({ color: 0x75685d }),
  );
  scene.add(wire);

  // Old Ghan bridge. The rails are gone. Some sleepers have broken off on one side or both.
  {
    const f = ghan.frame,
      turn = yaw(f.heading),
      top = ghan.top + 0.05;
    const put = (u, v, y, w, h, d, solid = true) => {
      const [x, s] = f.at(u, v);
      piece(timber, rough(w, h, d), V(x, y, -s), turn, solid && [w, h, d]);
    };
    const n = floor((ghan.to - ghan.from + 1.6) / 0.44);
    for (let i = 0; i <= n; i++) {
      const u = ghan.from - 0.8 + i * 0.44;
      // Left side, right side. Gaps come sooner and wider towards the far end.
      const left = ![9, 10, 19, 20, 27, 28, 29, 36, 37, 43].includes(i),
        right = ![5, 14, 15, 24, 25, 32, 33, 34, 40, 41].includes(i);
      if (left && right) put(u, 0.05 * sin(i * 3), top - 0.09, 2.95 + 0.14 * sin(i * 5), 0.18, 0.25);
      else if (left) put(u, -0.78, top - 0.09, 1.32, 0.18, 0.25);
      else if (right) put(u, 0.78, top - 0.09, 1.32, 0.18, 0.25);
    }
    const mid = (ghan.from + ghan.to) / 2,
      span = ghan.to - ghan.from;
    for (const v of [-0.3, 0.3]) put(mid, v, top - 0.37, 0.24, 0.36, span + 1.2);
    for (let k = 0; k <= 4; k++) {
      const u = ghan.from + 0.9 + (k * (span - 1.8)) / 4;
      put(u, 0, top - 0.7, 2.7, 0.3, 0.3);
      const [lx, ls] = f.at(u, -1.7),
        [rx, rs] = f.at(u, 1.7);
      for (const [x, s, v] of [
        [lx, ls, -1],
        [rx, rs, 1],
      ]) {
        const [hx, hs] = f.at(u, v * 0.95);
        const base = land.height(x, s) - 0.5;
        if (top - base < 1.1) continue;
        const a = V(x, base, -s),
          b = V(hx, top - 0.82, -hs);
        bar(timber, a, b, 0.14, 7);
        obstacles.push({
          tree: true,
          post: true,
          x,
          s,
          r: 0.14,
          foot: a,
          knee: a.clone().lerp(b, 0.6),
          fork: b,
          tie: a.clone().lerp(b, 0.5),
        });
      }
      const low = max(land.height(lx, ls), land.height(rx, rs));
      if (top - low > 1.8)
        bar(timber, V(lx, low + 0.3, -ls), V(...(([x, s]) => [x, top - 0.9, -s])(f.at(u, 1))), 0.07);
    }
  }

  // Headframe and ore bins above the diggings.
  {
    const f = frame('the-diggings');
    const base = (u, v) => {
      const [x, s] = f.at(u, v);
      return V(x, land.height(x, s) - 0.3, -s);
    };
    const topAt = (u, v) => {
      const p = base(u, v),
        c = base(73, -1);
      return V(p.x, c.y + 8.2, p.z);
    };
    const feet = [
        [71, -3],
        [71, 1],
        [75.5, -3],
        [75.5, 1],
      ],
      heads = [
        [72.6, -1.7],
        [72.6, -0.3],
        [73.6, -1.7],
        [73.6, -0.3],
      ];
    feet.forEach(([u, v], i) => {
      const a = base(u, v),
        b = topAt(...heads[i]);
      bar(timber, a, b, 0.13, 7);
      const [x, s] = f.at(u, v);
      obstacles.push({
        tree: true,
        post: true,
        x,
        s,
        r: 0.14,
        foot: a,
        knee: a.clone().lerp(b, 0.4),
        fork: a.clone().lerp(b, 0.8),
        tie: a.clone().lerp(b, 0.13),
      });
    });
    for (const t of [0.28, 0.55, 0.82])
      for (const [i, j] of [
        [0, 1],
        [1, 3],
        [3, 2],
        [2, 0],
      ])
        bar(
          timber,
          base(...feet[i]).lerp(topAt(...heads[i]), t),
          base(...feet[j]).lerp(topAt(...heads[j]), t),
          0.07,
          5,
        );
    const wheel = topAt(73.1, -1);
    const g = new T.TorusGeometry(0.75, 0.05, 6, 26).toNonIndexed();
    piece(rust, g, wheel, yaw(f.heading));
    for (let i = 0; i < 3; i++) {
      const spoke = new T.CylinderGeometry(0.025, 0.025, 1.5, 5).rotateZ((i * PI) / 3);
      piece(rust, spoke, wheel, yaw(f.heading));
    }
  }

  // A name board at each start, and a pennant beyond each obstacle.
  const flags = [];
  const cloth = (colour) =>
    new T.MeshLambertMaterial({
      color: colour,
      side: T.DoubleSide,
      emissive: colour,
      emissiveIntensity: 0.16,
    });
  const waiting = cloth(0xff7a18),
    reached = cloth(0x37b98d);
  const shape = new T.PlaneGeometry(1.75, 0.95, 14, 5);
  {
    const p = shape.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getX(i) + 0.875) / 1.75;
      p.setXYZ(i, t * 1.75, p.getY(i) * (1 - 0.86 * t) - 0.1 * t, 0.13 * t * sin(7 * t + 0.6));
    }
    shape.computeVertexNormals();
  }
  /** Trucks hit a sign's board instead of passing through it. */
  const stop = (b, w, h) => {
    const { x, y, z, w: turn } = b.quaternion;
    obstacles.push({
      wood: true,
      x: b.position.x,
      y: b.position.y,
      s: -b.position.z,
      w,
      h,
      d: 0.12,
      turn: { x, y, z, w: turn },
    });
  };
  // Signs are painted on the front only.
  const sign = (x, s, heading, name, detail) => {
    const y = land.height(x, s);
    post(x, s, 2.1, 0.075, y);
    const face = new T.MeshLambertMaterial({ map: board(name, detail) });
    const b = plate(2.3, 0.67, 0.07, face, timber);
    b.quaternion.copy(yaw(heading));
    b.position.set(x, y + 1.62, -s).add(V(0, 0, 0.1).applyQuaternion(b.quaternion));
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
    stop(b, 2.3, 0.67);
  };
  for (const a of areas) {
    const f = frame(a.id);
    const narrow = a.id === 'gum-creek' || a.id === 'the-narrows';
    sign(
      // Clear of the way ahead for the truck on the left.
      ...f.at(narrow ? 6 : 8.4, narrow ? -5.6 : -7.4),
      f.heading - 0.3,
      a.name,
      Math.round(hypot(a.flag[0] - a.x, a.flag[1] - a.s)) + ' m to the flag',
    );
    // Stand the pole to one side so a truck can stop right at it.
    const h = atan2(a.flag[0] - a.x, a.flag[1] - a.s),
      x = a.flag[0] + 2.4 * cos(h),
      s = a.flag[1] - 2.4 * sin(h),
      y = land.height(x, s);
    post(x, s, 4.4, 0.065, y);
    const flag = new T.Mesh(shape, waiting);
    flag.position.set(x, y + 3.85, -s);
    flag.rotation.y = 0.5;
    flag.castShadow = true;
    scene.add(flag);
    flags.push(flag);
  }
  sign(camp.x + 7.4, camp.s + 9.5, 0.3, 'Quandong Station', 'Ten areas  ·  any order');
  sign(-1, -120, 3.3, 'Claypan Circuit', 'Give way to racing trucks');
  const updates = raceway({
    plate,
    scene,
    obstacles,
    land,
    piece,
    bar,
    post,
    sign,
    stop,
    timber,
    iron,
    yaw,
    cloth,
  });

  for (const [material, list] of parts) {
    const mesh = new T.Mesh(
      mergeGeometries(
        list.map((g) => {
          for (const name of Object.keys(g.attributes))
            if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
          return g;
        }),
      ),
      material,
    );
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  let shown = -1;
  const settle = (time, c) => {
    fan.rotation.z = -time * 0.9;
    head.rotation.y = 0.75 + 0.12 * sin(time * 0.21);
    flags.forEach((f, i) => (f.rotation.y = 0.5 + 0.16 * sin(time * 1.9 + i)));
    if (shown !== (c.found ?? 0)) {
      shown = c.found ?? 0;
      flags.forEach((f, i) => (f.material = shown & (1 << i) ? reached : waiting));
    }
  };
  return { settle, updates };
}
