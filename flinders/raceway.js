// The start gantry, tyre walls, corner boards and shelter around the Claypan Circuit.
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { crowd } from './crowd.js';
import { tuning } from '../crossing/trackTyres.js';
import { place, HALF, length, lapAt, jump, hairpin, bumps, splash } from './circuit.js';

const { sin, PI, max, round } = Math;
const along = (x, s) => lapAt(x, s).l;
const V = (x, y, z) => new T.Vector3(x, y, z);

function banner() {
  const a = document.createElement('canvas');
  a.width = 1024;
  a.height = 96;
  const g = a.getContext('2d');
  g.fillStyle = '#efe5cf';
  g.fillRect(0, 0, 1024, 96);
  g.fillStyle = '#1d1a18';
  for (const x0 of [0, 832])
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(x0 + i * 24, j * 24, 24, 24);
  g.textAlign = 'center';
  g.fillStyle = '#7a2a18';
  g.font = 'bold 74px "Barlow Condensed", sans-serif';
  g.fillText('CLAYPAN CIRCUIT', 512, 73, 600);
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** White chevrons on red, pointing the way round. */
function arrows() {
  const a = document.createElement('canvas');
  a.width = 512;
  a.height = 128;
  const g = a.getContext('2d');
  g.fillStyle = '#a8321c';
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#f7ecd6';
  g.lineWidth = 30;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    g.moveTo(100 + i * 120, 8);
    g.lineTo(44 + i * 120, 64);
    g.lineTo(100 + i * 120, 120);
    g.stroke();
  }
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function raceway({
  plate,
  scene,
  obstacles,
  land,
  piece,
  bar,
  post,
  marker,
  sign,
  stop,
  timber,
  iron,
  yaw,
  cloth,
}) {
  const rnd = stream(8801);
  const rad = (p) => (p.heading * PI) / 180;
  // Start gantry across the line.
  {
    const l = place(0, -HALF - 2.4),
      r = place(0, HALF + 2.4),
      y = max(land.height(l.x, l.s), land.height(r.x, r.s));
    for (const p of [l, r]) post(p.x, p.s, 6.1 + y - land.height(p.x, p.s), 0.13);
    for (const t of [6, 4.85]) bar(timber, V(l.x, y + t, -l.s), V(r.x, y + t, -r.s), 0.07);
    const face = new T.MeshLambertMaterial({ map: banner() }),
      side = new T.MeshLambertMaterial({ color: 0x8b7f70 });
    const b = plate(12, 1.12, 0.05, face, side);
    b.position.set((l.x + r.x) / 2, y + 5.42, -(l.s + r.s) / 2);
    b.quaternion.copy(yaw(rad(place(0))));
    b.castShadow = true;
    scene.add(b);
  }
  // Stacks of old tyres. Every third one is painted.
  const stacks = [];
  const wall = (from, to, side, gap = 0.92) => {
    const run = (to - from + length) % length,
      n = round(run / gap);
    for (let i = 0; i <= n; i++) {
      const p = place(from + (run * i) / n, side + 0.12 * (rnd() - 0.5));
      stacks.push({ ...p, high: 3, paint: i % 3 === 0 });
    }
  };
  wall(hairpin - 9, hairpin + 9, HALF + 2.5, 0.72);
  for (const at of [hairpin, hairpin - 4.6, hairpin + 4.6])
    stacks.push({ ...place(at, -HALF - 0.9), high: 2, paint: true });
  wall(length * 0.155, length * 0.2, -HALF - 1, 3.4);
  wall(along(-107, -205) - 7, along(-107, -205) + 7, -HALF - 2.5, 0.8);
  wall(along(-107, -205) - 4, along(-107, -205) + 4, HALF + 0.9, 3.4);
  wall(along(15, -195) - 5, along(15, -195) + 5, -HALF - 1, 3.4);
  const ring = new T.TorusGeometry(0.29, 0.125, 9, 20).rotateX(PI / 2);
  const total = stacks.reduce((n, s) => n + s.high, 0);
  const tyres = new T.InstancedMesh(ring, new T.MeshLambertMaterial(), total);
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    colour = new T.Color();
  let k = 0;
  for (const [stack, s] of stacks.entries()) {
    const y = land.height(s.x, s.s);
    for (let j = 0; j < s.high; j++) {
      q.setFromEuler(new T.Euler(0.05 * (rnd() - 0.5), rnd() * 6, 0.05 * (rnd() - 0.5)));
      m.compose(
        V(s.x + 0.05 * (rnd() - 0.5), y + 0.1 + 0.235 * j, -s.s + 0.05 * (rnd() - 0.5)),
        q,
        V(1, 0.95, 1),
      );
      tyres.setMatrixAt(k, m);
      const at = V().setFromMatrixPosition(m);
      obstacles.push({
        rubber: 'loose',
        stack,
        x: at.x,
        y: at.y,
        s: -at.z,
        turn: { x: q.x, y: q.y, z: q.z, w: q.w },
      });
      const shade = 0.8 + 0.4 * rnd();
      tyres.setColorAt(
        k++,
        colour.setHex(s.paint ? (j % 2 ? 0xa8371f : 0xd9cfbd) : 0x2d2927).multiplyScalar(shade),
      );
    }
  }
  tyres.castShadow = tyres.receiveShadow = true;
  scene.add(tyres);
  const stacked = crowd(tyres, [
    [ring, 40],
    [new T.TorusGeometry(0.29, 0.125, 5, 10).rotateX(PI / 2), Infinity],
  ]);

  // Half-buried tyres mark both edges, white and red by turns.
  let edging;
  const markers = [];
  {
    const n = 2 * round(length / 13);
    for (let i = 0; i < n; i++)
      for (const side of [-HALF - 1.15, HALF + 1.15]) {
        const p = place((i * length) / n, side);
        if (stacks.some((t) => Math.hypot(t.x - p.x, t.s - p.s) < 1.3)) continue;
        markers.push([p, i % 2]);
      }
    const upright = new T.TorusGeometry(0.3, 0.125, 9, 20).rotateY(PI / 2);
    const mesh = new T.InstancedMesh(upright, new T.MeshLambertMaterial(), markers.length);
    markers.forEach(([p, red], i) => {
      const y = land.height(p.x, p.s),
        turn = yaw(rad(p));
      mesh.setMatrixAt(i, m.compose(V(p.x, y + 0.04, -p.s), turn, V(1, 1, 1)));
      mesh.setColorAt(i, colour.setHex(red ? 0xb23a20 : 0xe2d8c6).multiplyScalar(0.85 + 0.25 * rnd()));
      obstacles.push({ rubber: 'buried', x: p.x, s: p.s, y, turn });
    });
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    edging = crowd(mesh, [
      [upright, 40],
      [new T.TorusGeometry(0.3, 0.125, 5, 10).rotateY(PI / 2), Infinity],
    ]);
  }
  // Striped posts show where the jump's lip is.
  for (const side of [-HALF - 2, HALF + 2]) {
    const p = place(jump, side),
      y = land.height(p.x, p.s);
    const cap = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.5, 8), cloth(0xff7a18));
    cap.position.set(p.x, y + 2.1, -p.s);
    scene.add(cap);
    marker(p.x, p.s, 2.4, 0.07, y, [cap]);
  }

  // Chevron boards on the outside of the turns.
  const chevrons = new T.MeshLambertMaterial({ map: arrows() }),
    back = new T.MeshLambertMaterial({ color: 0x7c7064 });
  // `mirror` turns the arrows for a right-hand bend.
  const chevron = (l, side, right = false) => {
    const p = place(l, side),
      y = land.height(p.x, p.s);
    // Face the trucks as they arrive.
    const h = rad(p) + (right ? -0.6 : 0.6);
    const turn = yaw(h);
    for (const u of [-1.05, 1.05]) {
      const at = V(u, 0, 0).applyQuaternion(turn);
      bar(timber, V(p.x + at.x, y - 0.4, -p.s + at.z), V(p.x + at.x, y + 1.72, -p.s + at.z), 0.055, 6);
    }
    const b = plate(2.6, 0.66, 0.05, chevrons, back);
    if (right) {
      const uv = b.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
    }
    b.quaternion.copy(turn);
    b.position.set(p.x, y + 1.42, -p.s).add(V(0, 0, 0.09).applyQuaternion(turn));
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
    stop(b, 2.6, 0.66);
  };
  const west = along(-157, -193),
    north = along(-101, -219),
    east = along(4, -210);
  for (const d of [-16, -6, 5]) chevron(west + d, HALF + 5.4);
  for (const d of [-9, -2.5, 4]) chevron(hairpin + d, HALF + 6);
  for (const d of [0, 8]) chevron(north + d, -HALF - 5.8, true);
  for (const d of [0, 8, 16]) chevron(east + d, HALF + 5.4);
  const warn = (l, name, detail) => {
    const p = place(l, HALF + 3.4);
    sign(p.x, p.s, rad(p) + 0.25, name, detail);
  };
  warn(jump - 34, 'Jump', 'Square up first');
  warn(bumps[0] - 9, 'Bumps', 'Left and right out of step');
  warn(splash - 27, 'Water', 'Muddy on the right after it');

  // A tin shelter and strings of flags beside the grid.
  {
    const p = place(length - 34, HALF + 11),
      turn = yaw(rad(p)),
      y = land.height(p.x, p.s);
    const at = (u, h, v) =>
      V(u, h, v)
        .applyQuaternion(turn)
        .add(V(p.x, y, -p.s));
    for (const v of [-4, 0, 4])
      for (const u of [-1.7, 1.7]) {
        const a = at(u, -0.4, v),
          b = at(u, u < 0 ? 2.9 : 2.35, v);
        bar(timber, a, b, 0.09, 7);
        obstacles.push({ wood: true, x: a.x, s: -a.z, y: y + 1.2, w: 0.2, h: 2.8, d: 0.2 });
      }
    const roof = new T.PlaneGeometry(4.6, 9.4, 46, 1),
      r = roof.attributes.position;
    for (let i = 0; i < r.count; i++) r.setZ(i, 0.035 * sin(r.getX(i) * 30));
    roof.rotateX(-PI / 2).rotateY(PI / 2);
    // Ribs run down the slope.
    roof.rotateY(PI / 2).rotateZ(-0.16);
    roof.computeVertexNormals();
    const tin = iron.clone();
    tin.side = T.DoubleSide;
    piece(tin, roof, at(0, 2.72, 0), turn);
    for (const [u, h] of [
      [-0.6, 0.46],
      [0.7, 0.46],
    ])
      piece(timber, new T.BoxGeometry(0.34, 0.06, 7.6), at(u, h, 0), turn);
    for (const u of [-0.6, 0.7])
      for (const v of [-3.2, 0, 3.2]) bar(timber, at(u, -0.2, v), at(u, 0.44, v), 0.06, 6);
  }
  const pennant = new T.Shape([new T.Vector2(-0.16, 0), new T.Vector2(0.16, 0), new T.Vector2(0, -0.42)]);
  const small = new T.ShapeGeometry(pennant);
  const reds = [],
    whites = [];
  for (const side of [HALF + 3.6, -HALF - 3.6]) {
    let last = null;
    for (let i = 0; i <= 6; i++) {
      const p = place(length - 46 + 13.5 * i, side);
      if (Math.abs(i - 46 / 13.5) < 0.3) continue;
      const y = land.height(p.x, p.s);
      post(p.x, p.s, 2.7, 0.05, y);
      const top = V(p.x, y + 2.65, -p.s);
      if (last) {
        const n = 14,
          h = Math.atan2(top.x - last.x, -(top.z - last.z));
        let old = last;
        for (let j = 1; j <= n; j++) {
          const t = j / n,
            a = last.clone().lerp(top, t);
          a.y -= 1.9 * t * (1 - t);
          bar(iron, old, a, 0.008, 3);
          if (j < n) (j % 2 ? reds : whites).push([a, h + PI / 2 + 0.3 * (rnd() - 0.5)]);
          old = a;
        }
      }
      last = top;
    }
  }
  for (const [list, hex] of [
    [reds, 0xd8492a],
    [whites, 0xe9dcc2],
  ]) {
    const mesh = new T.InstancedMesh(small, cloth(hex), list.length);
    list.forEach(([a, h], i) => mesh.setMatrixAt(i, m.compose(a, yaw(h), V(1, 1, 1))));
    mesh.castShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
  // Draw the tyres where the drive has pushed them. A retry stands them all up again.
  const lean = new T.Quaternion(),
    out = V(0, 0, 1),
    to = V(),
    size = V(1, 0.95, 1),
    fold = new T.Matrix4();
  const drawn = markers.map(() => 1),
    strewn = new Set();
  let run;
  const show = (c, alpha = 1) => {
    if (!c?.trackTyres) return;
    const { buried, loose } = c.trackTyres;
    if (run !== c) {
      run = c;
      for (const i of strewn) loose[i].moved = true;
      strewn.clear();
    }
    buried.forEach((t, i) => {
      if (t.stand === drawn[i]) return;
      drawn[i] = t.stand;
      // It leans over, and what is left of its height is squashed.
      const angle = 1.15 * (1 - t.stand) * t.side;
      lean.setFromAxisAngle(out, -angle);
      q.copy(t.turn).multiply(lean);
      m.compose(V(0, 0.04, 0), q, V(1, 1, 1));
      fold.makeScale(1, (tuning.top * t.stand) / (0.165 + 0.3 * Math.cos(angle)), 1);
      edging.move(i, m.premultiply(fold).premultiply(fold.makeTranslation(t.x, t.y, t.z)));
    });
    loose.forEach((t, i) => {
      if (!t.moved) return;
      const { from } = t;
      m.compose(
        V().copy(from.p).lerp(to.copy(t.to.p), alpha),
        q.copy(from.q).slerp(lean.copy(t.to.q), alpha),
        size,
      );
      stacked.move(i, m);
      strewn.add(i);
      if (t.resting) t.moved = false;
    });
  };
  return { updates: [stacked, edging], show };
}
