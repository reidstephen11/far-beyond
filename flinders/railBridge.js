// The old Ghan bridge at Quandong Station, after what is left of the narrow-gauge line on Leigh Creek:
// timber frames about 300 mm square on concrete footings, cross-braced, with sleepers still on the bank.
// The rails are gone. The stone ends hold the bank back.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import { ghan } from './terrain.js';
import { yaw } from './carpentry.js';

const { sin, cos, abs, max, min, round, PI, floor } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);

const GAP = 0.44,
  WIDE = 0.25,
  THICK = 0.18,
  HALF = 1.47;
/** Sleepers counted from the camp side. The first and last few lie in the gravel. */
export const FIRST = -1;
export const LAST = floor((ghan.to - ghan.from + 1.6) / GAP) + 1;
export const along = (i) => ghan.from - 0.8 + i * GAP;
/** Broken off on one side. The holes come sooner and wider towards the far end. */
export const missing = {
  left: [9, 10, 19, 20, 27, 28, 29, 36, 37, 43],
  right: [5, 14, 15, 24, 25, 32, 33, 34, 40, 41],
};
/**
 * Long beams bolted together in pairs under the sleepers: the middle and half width of each. In a hole a
 * tyre drops onto them if it is lined up. Wide of them it goes right through.
 */
export const beams = { at: [-0.83, -0.49, 0.49, 0.83], half: 0.17, deep: 0.36 };
const top = ghan.top + 0.05;
const under = top - THICK;
/** How far the worn edge of a sleeper beside a hole has dropped. */
const WEAR = 0.11;

/** The solid deck. A tyre rolls straight over the narrow gaps, so each unbroken run is one piece. */
function deck(obstacles) {
  const f = ghan.frame;
  for (const [side, list] of [
    [-1, missing.left],
    [1, missing.right],
  ])
    for (let i = FIRST; i <= LAST; i++) {
      if (list.includes(i) || (i > FIRST && !list.includes(i - 1))) continue;
      let j = i;
      while (j < LAST && !list.includes(j + 1)) j++;
      const a = along(i) - WIDE / 2,
        b = along(j) + WIDE / 2,
        corners = [];
      for (const [u, y] of [
        [a, under],
        [a, top - WEAR],
        [a + 0.09, top - 0.045],
        [a + 0.2, top],
        [b - 0.2, top],
        [b - 0.09, top - 0.045],
        [b, top - WEAR],
        [b, under],
      ])
        for (const v of [0, HALF * side]) {
          const [x, s] = f.at(u, v);
          corners.push(x, y, -s);
        }
      const [x, s] = f.at((a + b) / 2, (HALF / 2) * side);
      obstacles.push({ wood: true, x, s, y: top - THICK / 2, vertices: new Float32Array(corners) });
    }
}

/** Hand-cut timber: slightly crooked, with rounded corners, the grain running along it and split ends. */
function sawmill(rnd) {
  const list = [],
    shade = new T.Color();
  function beam(
    a,
    b,
    w,
    h,
    { colour = 0xa89a8a, broken = [0, 0], up = V(0, 1, 0), worn, warp = 0.012 } = {},
  ) {
    const run = b.clone().sub(a),
      length = run.length();
    run.normalize();
    const across = V(0, 0, 0).crossVectors(up, run).normalize(),
      lift = V(0, 0, 0).crossVectors(run, across);
    const c = 0.14 * min(w, h);
    // Cut corners catch the light. Two points on each side let the faces dip and crack.
    const ring = [
      [w / 2 - c, h / 2],
      [0, h / 2],
      [c - w / 2, h / 2],
      [-w / 2, h / 2 - c],
      [-w / 2, c - h / 2],
      [c - w / 2, -h / 2],
      [w / 2 - c, -h / 2],
      [w / 2, c - h / 2],
      [w / 2, h / 2 - c],
    ];
    const n = ring.length,
      rows = max(2, round(length / 0.45)),
      // Keep each piece within one length of the picture, which has a seam at its ends.
      grainScale = min(0.42, 0.97 / length),
      shift = rnd() * (0.98 - grainScale * length),
      turn = rnd(),
      p1 = rnd() * 7,
      p2 = rnd() * 7;
    const jag = [0, 1].map((e) =>
      ring.map(() => (broken[e] ? (rnd() - 0.75) * broken[e] : 0.012 * (rnd() - 0.5))),
    );
    const pos = [],
      uv = [],
      rgb = [],
      index = [];
    const put = (q, u, v, k) => {
      pos.push(q.x, q.y, q.z);
      uv.push(u, v);
      shade.setHex(colour).multiplyScalar(k);
      rgb.push(shade.r, shade.g, shade.b);
      return pos.length / 3 - 1;
    };
    const at = (row, j) => {
      const t = row / rows;
      const [cx, cy] = ring[j % n];
      const out = row === 0 ? -jag[0][j % n] : row === rows ? jag[1][j % n] : 0;
      let y = cy + warp * sin(2.1 * t * length + p1) * (worn ? 0 : 1);
      if (cy > 0) y -= 0.006 + 0.006 * sin(9 * t * length + p2 + j);
      if (worn && cy > 0) y -= worn(cx, t);
      return a
        .clone()
        .addScaledVector(run, t * length + out)
        .addScaledVector(across, cx + warp * sin(1.7 * t * length + p2))
        .addScaledVector(lift, y);
    };

    const girth = [0];
    for (let j = 1; j <= n; j++) {
      const [q, r] = [ring[j - 1], ring[j % n]];
      girth.push(girth[j - 1] + Math.hypot(q[0] - r[0], q[1] - r[1]));
    }
    // Each face gets its own corners, so the edges stay crisp.
    for (let j = 0; j < n; j++) {
      const tone = 0.93 + 0.14 * rnd();
      for (let row = 0; row <= rows; row++) {
        const v = shift + (row / rows) * length * grainScale;
        const age = tone * (0.93 + 0.1 * sin(1.3 * row + p1 + j));
        const m = put(at(row, j), turn + girth[j] * 1.5, v, age);
        put(at(row, j + 1), turn + girth[j + 1] * 1.5, v, age);
        if (row) index.push(m - 2, m - 1, m, m - 1, m + 1, m);
      }
    }
    for (const end of [0, 1]) {
      const row = end ? rows : 0,
        fresh = broken[end] ? 0.72 : 0.6;
      const middle = a
        .clone()
        .lerp(b, end)
        .addScaledVector(run, broken[end] ? (end ? -0.3 : 0.3) * broken[end] : 0);
      const hub = put(middle, 0.5, 0.5, fresh * 0.8);
      const rim = ring.map((r, j) => put(at(row, j), 0.5 + r[0], 0.5 + r[1], fresh));
      for (let j = 0; j < n; j++)
        index.push(...(end ? [hub, rim[j], rim[(j + 1) % n]] : [hub, rim[(j + 1) % n], rim[j]]));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    list.push(flat);
  }
  return { beam, list };
}

/** `block` and `masonry` are the homestead's stone. `grain` is the picture on its timber. */
export function railBridge({ scene, obstacles, land, block, masonry, grain }) {
  const f = ghan.frame,
    turn = yaw(f.heading),
    rnd = stream(1929);
  const { beam, list } = sawmill(rnd);
  const at = (u, v, y) => {
    const [x, s] = f.at(u, v);
    return V(x, y, -s);
  };
  const floorAt = (u, v) => land.height(...f.at(u, v));
  const ahead = V(0, 0, -1).applyQuaternion(turn),
    grey = [0xb4a99c, 0xa39584, 0x94877a, 0xbfb3a4, 0x8d7c6b];
  const pick = () => grey[floor(rnd() * grey.length)];

  deck(obstacles);
  // Sleepers. Beside a hole the timber is worn round, just as the solid deck is.
  for (let i = FIRST; i <= LAST; i++) {
    const has = (list, k) => !list.includes(k);
    const left = has(missing.left, i),
      right = has(missing.right, i);
    const skew = 0.016 * (rnd() - 0.5);
    const wear = (list) => {
      const before = !has(list, i - 1),
        after = !has(list, i + 1);
      if (!before && !after) return undefined;
      return (across) => ((across < 0 ? before : after) ? WEAR * min(1, abs(across) / (WIDE / 2)) ** 1.5 : 0);
    };
    const [wl, wr] = [wear(missing.left), wear(missing.right)];
    // Beams run left to right, so "across" points along the track.
    const lay = (v0, v1, worn, broken) =>
      beam(
        at(along(i) - skew, v0, top - THICK / 2),
        at(along(i) + skew, v1, top - THICK / 2),
        WIDE - 0.03 * rnd(),
        THICK,
        {
          colour: pick(),
          broken,
          worn,
          warp: 0.006,
        },
      );
    const l = -HALF - 0.1 * rnd(),
      r = HALF + 0.1 * rnd();
    if (left && right) lay(l, r, (wl || wr) && ((x, t) => (t < 0.5 ? wl : wr)?.(-x) ?? 0), [0, 0]);
    else if (left) lay(l, -0.04 + 0.1 * rnd(), wl && ((x) => wl(-x)), [0, 0.35]);
    else if (right) lay(0.04 - 0.1 * rnd(), r, wr && ((x) => wr(-x)), [0.35, 0]);
  }
  // Long beams, joined over the frames.
  const frames = [1, 2, 3, 4].map((k) => ghan.from + (k * (ghan.to - ghan.from)) / 5);
  const joins = [ghan.from - 0.75, ...frames, ghan.to + 0.75];
  const mid = under - beams.deep / 2;
  for (const v of beams.at) {
    for (let k = 1; k < joins.length; k++) {
      const [a, b] = [joins[k - 1], joins[k]];
      beam(at(a + 0.008, v, mid), at(b - 0.008, v, mid), 2 * beams.half, beams.deep, {
        colour: pick(),
        warp: 0.006,
      });
      const [px, ps] = f.at((a + b) / 2, v);
      obstacles.push({
        wood: true,
        x: px,
        s: ps,
        y: mid,
        w: 2 * beams.half,
        h: beams.deep,
        // Overlapped, so a wheel can never slip through a joint.
        d: b - a + 0.04,
        turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
      });
    }
  }

  // Four cross-braced frames in the creek.
  const stones = [];
  const concrete = [];
  for (const u of frames) {
    const seat = under - beams.deep; // underside of the long beams
    for (const v of beams.at)
      beam(at(u - 0.72, v, seat - 0.13), at(u + 0.72, v, seat - 0.13), 0.26, 0.26, { colour: pick() });
    const cap = seat - 0.26 - 0.15;
    beam(at(u, -1.45, cap), at(u, 1.45, cap), 0.3, 0.3, { colour: pick() });
    const sill = max(...[-1.9, -0.9, 0, 0.9, 1.9].map((v) => floorAt(u, v))) + 0.42;
    beam(at(u, -2.15, sill), at(u, 2.15, sill), 0.3, 0.3, { colour: 0x877868 });
    const legs = [
      [-1.12, -1.78],
      [-0.44, -0.5],
      [0.44, 0.5],
      [1.12, 1.78],
    ];
    for (const [hi, lo] of legs) {
      const a = at(u, lo, sill + 0.13),
        b = at(u, hi, cap - 0.13);
      beam(a, b, 0.28, 0.28, { colour: pick(), up: ahead });
      const [x, s] = f.at(u, lo);
      obstacles.push({
        tree: true,
        post: true,
        x,
        s,
        r: 0.16,
        foot: at(u, lo, floorAt(u, lo) - 0.3),
        knee: a.clone().lerp(b, 0.6),
        fork: b,
        tie: a.clone().lerp(b, 0.3),
      });
    }
    // Braces bolted to both faces, and a level rail halfway up.
    const low = sill + 0.3,
      high = cap - 0.3;
    if (high - low > 0.9) {
      beam(at(u - 0.18, -1.7, low), at(u - 0.18, 1.2, high), 0.24, 0.075, { colour: pick(), up: ahead });
      beam(at(u + 0.18, 1.7, low), at(u + 0.18, -1.2, high), 0.24, 0.075, { colour: pick(), up: ahead });
      const half = (low + high) / 2;
      beam(at(u - 0.2, -1.6, half), at(u - 0.2, 1.6, half), 0.2, 0.07, { colour: pick(), up: ahead });
    }
    for (const [, v] of legs) {
      const base = floorAt(u, v) - 0.5,
        high = sill - 0.14;
      concrete.push([at(u, v, (base + high) / 2), V(0.62, high - base, 0.74)]);
    }
  }

  // Stone ends: a face across the bank with a seat for the long beams, and wings stepping down each side.
  for (const [end, way] of [
    [ghan.from, 1],
    [ghan.to, -1],
  ]) {
    const wall = (u0, v0, u1, v1, high) => {
      const l = Math.hypot(u1 - u0, v1 - v0),
        n = max(1, round(l / 0.5));
      const facing = turn
        .clone()
        .multiply(new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -Math.atan2(v1 - v0, u1 - u0)));
      const base =
        min(...[0, 0.5, 1].map((t) => floorAt(u0 + (u1 - u0) * t + 0.35 * way, v0 + (v1 - v0) * t))) - 0.35;
      for (let row = 0, y = under - beams.deep; y > base; row++, y -= 0.3)
        for (let k = 0; k < n + (row % 2); k++) {
          const t = min(1, max(0, (k + (row % 2 ? 0 : 0.5)) / n));
          if (y - 0.02 > high(t)) continue;
          const cutStone = row % 2 && (k === 0 || k === n) ? 0.5 : 1;
          const tt = cutStone < 1 ? (k ? 1 - 0.25 / n : 0.25 / n) : t;
          stones.push([
            at(u0 + (u1 - u0) * tt, v0 + (v1 - v0) * tt, y - 0.15),
            V(0.56 + 0.06 * rnd(), 0.285, (l / n) * cutStone * 0.975),
            facing,
          ]);
        }
      const [x, s] = f.at((u0 + u1) / 2, (v0 + v1) / 2);
      const crown = min(under - beams.deep, high(0.5));
      if (crown > base)
        obstacles.push({
          wood: true,
          x,
          s,
          y: (crown + base) / 2,
          w: 0.56,
          h: crown - base,
          d: l,
          turn: { x: facing.x, y: facing.y, z: facing.z, w: facing.w },
        });
    };
    const face = end + 0.12 * way;
    wall(face, -2.1, face, 2.1, () => 99);
    for (const v of [-1, 1])
      wall(face - 0.1 * way, 2.1 * v, face - 1.7 * way, 4 * v, (t) => under - beams.deep - 0.1 - 1.35 * t);
  }
  const pieces = [...stones.map((p) => [...p, 0]), ...concrete.map((p) => [...p, turn, 1])];
  const blocks = new T.InstancedMesh(block, masonry, pieces.length),
    m = new T.Matrix4(),
    tint = new T.Color();
  pieces.forEach(([p, size, q, cement], i) => {
    blocks.setMatrixAt(i, m.compose(p, q, size));
    blocks.setColorAt(
      i,
      cement
        ? tint.setHex(0xcdc8c0)
        : tint
            .setHex([0xd9b79d, 0xc9a58c, 0xe2c9b2, 0xbf9a83][floor(rnd() * 4)])
            .multiplyScalar(0.86 + 0.16 * rnd()),
    );
  });
  blocks.name = 'rail bridge stone';
  blocks.castShadow = blocks.receiveShadow = true;
  blocks.computeBoundingSphere();
  scene.add(blocks);

  // Sleepers still bedded in the bank, flush with the ground, and a few that have slid down its sides.
  const bedded = (u, v0, v1, sunk) => {
    const a = at(u, v0, floorAt(u, v0) - sunk),
      b = at(u + 0.1 * (rnd() - 0.5), v1, floorAt(u, v1) - sunk);
    beam(a, b, 0.24, 0.16, { colour: pick(), broken: [0.2 * rnd(), 0.2 * rnd()], warp: 0.004 });
  };
  for (const [a, b] of [
    [18.5, along(FIRST) - 0.5],
    [along(LAST) + 0.5, 63],
  ])
    for (let u = a; u < b; u += 0.66) {
      const lost = rnd();
      if (lost < 0.3) continue;
      const l = lost < 0.42 ? 0.2 : 1.2,
        r = lost > 0.88 ? 0.1 : 1.2;
      bedded(u, -l - 0.12 * rnd(), r + 0.12 * rnd(), 0.055 + 0.03 * rnd());
    }
  for (const [u, v, swing] of [
    [21.2, 3.6, 1.5],
    [25.6, -3.9, 0.8],
    [28.4, 4.1, -0.5],
    [55.8, -3.7, 1.2],
    [58.9, 3.8, -1],
  ]) {
    const du = 0.95 * cos(swing),
      dv = 0.95 * sin(swing);
    beam(
      at(u - du, v - dv, floorAt(u - du, v - dv) + 0.05),
      at(u + du, v + dv, floorAt(u + du, v + dv) + 0.05),
      0.24,
      0.17,
      {
        colour: pick(),
        broken: [0, 0.3],
      },
    );
  }

  const wood = new T.Mesh(
    mergeGeometries(list),
    new T.MeshLambertMaterial({ map: grain, vertexColors: true }),
  );
  wood.name = 'rail bridge timber';
  wood.castShadow = wood.receiveShadow = true;
  scene.add(wood);
}
