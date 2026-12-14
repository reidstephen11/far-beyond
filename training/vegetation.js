import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { centre, height, distance, ford, stations } from './route.js';
const { sin, cos, PI, pow, abs } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
const C = (n) => new T.Color(n);
const point = (x, s, h = 0) => V(x, height(x, s) + h, -s);

// Build the fronds and folded leaves in one batch. Trunks and roadside posts
// use a second, instanced batch. The silhouettes remain legible close to the seat.
export function vegetation(scene, obstacles, shore) {
  const rnd = stream(44117),
    vs = [],
    col = [],
    idx = [];
  const trunks = new T.InstancedMesh(
    new T.CylinderGeometry(0.88, 1, 1, 9),
    new T.MeshLambertMaterial(),
    5600,
  );
  trunks.count = 0;
  const dummy = new T.Object3D(),
    up = V(0, 1, 0);
  function stick(from, to, r, color) {
    dummy.position.lerpVectors(from, to, 0.5);
    dummy.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize());
    dummy.scale.set(r, from.distanceTo(to) + 0.016, r);
    dummy.updateMatrix();
    trunks.setMatrixAt(trunks.count, dummy.matrix);
    trunks.setColorAt(trunks.count++, C(color));
  }
  function vertex(p, c, f) {
    col.push(c.r * f, c.g * f, c.b * f);
    return vs.push(p.x, p.y, p.z) / 3 - 1;
  }
  function palm(x, s, h, lean) {
    const foot = point(x, s, -0.25),
      knee = foot.clone().add(V(0.35 * lean, h * 0.47, 0.17)),
      fork = foot.clone().add(V(lean, h, 0.57 * sin(x)));
    for (const [a, b] of [
      [foot, knee],
      [knee, fork],
    ])
      for (let k = 0; k < 9; k++) {
        const t = a.clone().lerp(b, k / 9),
          u = a.clone().lerp(b, (k + 1) / 9);
        stick(t, u, 0.047 + h * 0.014 + (k % 2) * 0.012, k % 3 === 0 ? 0x81644b : 0x96765a);
      }
    obstacles.push({
      x,
      s,
      tree: true,
      r: 0.05 + 0.014 * h,
      tie: foot.clone().lerp(knee, 0.31),
      foot,
      knee,
      fork,
    });
    for (let j = 0; j < 15; j++) {
      const a = j * 2.399 + x,
        age = j / 15,
        L = (0.38 + rnd() * 0.16) * h;
      const leaf = C(j >= 13 ? 0x9b7635 : [0x5d9031, 0x95ac34, 0x447334, 0x2e612d][j % 4]);
      const blade = (t) =>
        fork
          .clone()
          .add(
            V(L * cos(a) * t, L * (t * (0.93 - age * 0.32) - t * t * (0.38 + age * 0.89)), L * sin(a) * t),
          );
      for (let k = 0; k < 17; k++) {
        const t = k / 17,
          A = blade(t),
          B = blade((k + 1) / 17);
        const width = (0.031 + 0.143 * pow(sin(PI * t), 0.72)) * L;
        const i = vertex(A, leaf, 0.6 + t * 0.35);
        vertex(B, leaf, 1.06);
        for (const sign of [-1, 1]) {
          const u = V(-sin(a) * sign, -0.42 - rnd() * 0.37, cos(a) * sign).multiplyScalar(width);
          const e = vertex(blade(t + 0.064).add(u), leaf, 0.65 + rnd() * 0.38);
          vertex(blade(t + 0.119).addScaledVector(u, 1 - 0.32 * rnd()), leaf, 0.69 + 0.32 * rnd());
          idx.push(i, i + 1, e, i + 1, e + 1, e);
        }
      }
    }
  }
  function broad(x, s, h) {
    const base = point(x, s, -0.065);
    for (let j = 0; j < 9; j++) {
      const a = rnd() * 6.28,
        bend = 0.62 + rnd() * 0.47,
        L = h * (0.57 + 0.47 * rnd());
      const leaf = C([0x316a31, 0x40742f, 0x65913d, 0x7da73b, 0x386d39][j % 5]);
      for (let k = 0; k <= 7; k++) {
        const t = k / 7,
          f = 0.25 + 0.83 * t;
        const w = 0.15 * L * pow(sin(PI * t), 0.78);
        const spine = base
          .clone()
          .add(V(cos(a) * L * t * bend, L * (1.63 * t - t * t * bend), sin(a) * L * t * bend));
        const i = vertex(spine, leaf, f * 1.2);
        for (const sign of [-1, 1]) {
          const e = vertex(
            spine.clone().add(V(-sign * sin(a) * w, -0.3 * w, sign * cos(a) * w)),
            leaf,
            f * (sign < 0 ? 0.69 : 0.92),
          );
          if (k) idx.push(i - 3, i, e - 3, e - 3, i, e);
        }
      }
    }
  }
  for (const [x, s, h, b] of [
    [6, 8, 8, -2.1],
    [6.8, 14.5, 7, -2],
    [8.7, 16, 5.9, -0.65],
    [7.6, 25, 9.2, -2.5],
    [5.9, 29.4, 6.1, -1.25],
    [-3.63, 32, 7.1, -2],
    [-5, 35, 8.5, 0.64],
    [7.4, 39, 8, -1.3],
    [1.1, 43, 6, -2],
    [11.6, 50, 8, 1.7],
  ])
    palm(x, s, h, b);
  for (let i = 0; i < 37; i++) {
    const s = 62 + rnd() * 213,
      x = centre(s) + (i % 2 ? 1 : -1) * (4.4 + rnd() * 6);
    if (distance(x, s) > 3 && abs(ford(x, s)) > 11) palm(x, s, 4 + rnd() * 6, (rnd() - 0.5) * 2.61);
  }
  for (let i = 0; i < 640; i++) {
    const s = 1 + 279 * rnd(),
      side = s < 32 ? 1 : i % 2 ? -1 : 1,
      x = centre(s) + side * (2.8 + 5.7 * rnd());
    if (distance(x, s) < 2.72 || abs(ford(x, s)) < 9.45 || (s < 45 && x < shore(s) + 1.5)) continue;
    broad(x, s, (0.76 + 1.47 * rnd()) * (s < 38 ? 0.64 : 1));
  }
  for (let i = 0; i < 180; i++) {
    const s = 3 + 35 * rnd(),
      x = shore(s) + 1.24 + rnd() * 1.26;
    const len = 0.04 + 0.52 * rnd() ** 4;
    stick(
      point(x, s, 0.013),
      point(x + len * 0.49, s + len, 0.02),
      0.009 + 0.022 * rnd(),
      i % 3 ? 0x976c45 : 0xe3c494,
    );
  }
  for (const station of stations.slice(1)) {
    const s = station.s,
      x = centre(s) - 2.12,
      y = height(x, s),
      root = V(x, y - 0.1, -s);
    stick(root, V(x, y + 1.29, -s), 0.071, 0x7f5b39);
    stick(V(x, y + 0.84, -s), V(x, y + 1.25, -s), 0.082, 0xe88427);
    stick(V(x, y + 1.02, -s), V(x, y + 1.16, -s), 0.085, 0xffefc5);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vs, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const leaves = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  leaves.castShadow = leaves.receiveShadow = trunks.castShadow = trunks.receiveShadow = true;
  scene.add(leaves, trunks);
  // Canvas ridge tent beyond the flags, tucked into the level end of the spur.
  const tx = centre(274) + 1.13,
    ty = height(tx, 274);
  const camp = new T.Group();
  camp.position.set(tx, ty, -274.7);
  camp.rotation.y = -0.48;
  scene.add(camp);
  const local = (x, y, z) => V(x, y, z).applyQuaternion(camp.quaternion).add(camp.position);
  const canvas = new T.MeshLambertMaterial({ color: 0xf1a334, side: T.DoubleSide });
  for (const side of [-1, 1]) {
    const sheet = new T.Mesh(new T.PlaneGeometry(2.68, 3), canvas);
    sheet.position.set(0.91 * side, 0.86, 0);
    sheet.quaternion
      .setFromAxisAngle(V(0, 0, 1), -side * 0.81)
      .multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), -PI / 2));
    sheet.castShadow = sheet.receiveShadow = true;
    camp.add(sheet);
    stick(local(0, 1.83, 1.53), local(side * 1.83, -0.06, 1.53), 0.045, 0x45371c);
    stick(local(0, 1.83, 1.53), local(side * 2.04, 0, 2.3), 0.016, 0xf1dbab);
    const flap = new T.BufferGeometry();
    flap.setAttribute(
      'position',
      new T.Float32BufferAttribute([0, 1.81, 1.51, side * 1.82, 0, 1.51, side * 0.71, 0, 1.51], 3),
    );
    flap.computeVertexNormals();
    camp.add(new T.Mesh(flap, canvas));
  }
  const panel = new T.BufferGeometry();
  panel.setAttribute('position', new T.Float32BufferAttribute([-1.84, 0, 0, 1.84, 0, 0, 0, 1.87, 0], 3));
  const inside = new T.Mesh(panel, new T.MeshBasicMaterial({ color: 0x392e1d, side: T.DoubleSide }));
  inside.position.set(0, 0, 1.48);
  camp.add(inside);
}
