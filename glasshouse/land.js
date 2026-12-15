import { mountains, details } from './scenery.js';
import * as T from 'three';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { line, spur, width, crossing, height, surface, stages, joins } from './route.js';
import { ramp } from '../playground/course.js';

const { sin, cos, abs, max, min } = Math;
const colours = [0xd27945, 0x657036, 0xbd986c, 0xba9270, 0x70402d, 0, 0, 0xb44922, 0x48291f].map(
  (c) => new T.Color(c),
);
const shadow = new T.Color(0x462621);
// Finer cells for the wheel lines, coarser ground under the forest.
const cols = [-100, -66, -46, -33, -26, -22];
for (let i = -60; i <= 60; i++) cols.push(i / 3);
for (let i = 21; i <= 62; i++) cols.push(i);
cols.push(67, 74, 86, 105, 135);
function soil(lo, hi) {
  const rows = [hi];
  for (let s = hi; s > lo;) {
    const fine = [
      [110, 195],
      [293, 383],
      [480, 543],
      [695, 802],
      [888, 1013],
      [1095, 1204],
      [1280, 1468],
    ].some(([l, r]) => s >= l && s <= r);
    s = max(lo, s - (fine ? 0.25 : 0.75));
    rows.push(s);
  }
  const geo = new T.PlaneGeometry(1, 1, cols.length - 1, rows.length - 1);
  const { position: p, uv } = geo.attributes,
    rgb = new Float32Array(3 * p.count),
    c = new T.Color();
  for (let j = 0; j < rows.length; j++) {
    const s = rows[j],
      centre = line(s),
      w = width(s);
    for (let k = 0; k < cols.length; k++) {
      const i = j * cols.length + k,
        a = cols[k],
        x = centre + a,
        y = height(x, s);
      const n =
        0.4 * sin(2.47 * x + 0.8 * s) + 0.29 * cos(4.31 * x - 2.71 * s) + 0.31 * sin(s * 0.32 - x * 0.67);
      const d = abs(a),
        b = abs(a - spur(s)),
        type = surface(x, s);
      c.copy(colours[type]);
      if (type === S.Dirt || type === S.Clay) {
        const rut = abs(abs(a + 0.22 * sin(s * 0.4)) - 0.79);
        c.lerp(colours[S.Grass], 0.56 * ramp(1.9, 4.1, d + n)).lerp(
          shadow,
          0.4 * (1 - ramp(0.06, 0.41, rut)),
        );
      }
      if (type === S.Rock) c.lerp(shadow, 0.27 + 0.19 * cos(24 * y + x + 0.3 * n));
      c.multiplyScalar(
        (0.94 + 0.21 * n + 0.09 * sin(39 * x - 27 * s)) * (1 - 0.27 * ramp(w, w + 6, d) * ramp(3, 8, b)),
      );
      c.toArray(rgb, 3 * i);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, x / 4.2, s / 4.2);
    }
  }
  // Darken the seams and the foot of each rock face.
  for (let i = cols.length; i < p.count - cols.length; i++) {
    const cover = max(
      0,
      p.getY(i - 1) + p.getY(i + 1) - 2 * p.getY(i),
      p.getY(i - cols.length) + p.getY(i + cols.length) - 2 * p.getY(i),
    );
    for (let k = 0; k < 3; k++) rgb[3 * i + k] *= max(0.46, 1 - cover * 0.99);
  }
  geo.setAttribute('color', new T.BufferAttribute(rgb, 3));
  geo.computeVertexNormals();
  return geo;
}

export function forest(lo, hi, gum, rnd) {
  for (let i = 0; i < 265; i++) {
    const s = lo + (hi - lo) * rnd(),
      a = -45 + 135 * rnd();
    if (s > 1496 || abs(a) < width(s) + 1.1 || abs(a - spur(s)) < 5 || (a > 0 && a < spur(s) && crossing(s)))
      continue;
    gum(line(s) + a, s, 8 + rnd() * 15);
  }
  // Regular, reachable recovery points on both banks. Leave the middle of the marsh open.
  for (let s = lo + 3; s < hi; s += 8) {
    const sign = Math.floor((s + 32) / 8) % 2 ? 1 : -1;
    if ((sign === 1 && crossing(s)) || s > 1485) continue;
    gum(line(s) + sign * (width(s) + 0.45), s, 10 + 4 * rnd());
  }
  for (const s of [
    311, 333, 355, 378, 765, 783, 796, 904, 935, 966, 997, 1118, 1141, 1169, 1196, 1326, 1345, 1388, 1402,
    1441, 1465, 1478,
  ]) {
    if (s >= lo && s < hi)
      for (const sign of [-1, 1])
        gum(line(s) + sign * (s < 400 ? 8.3 : s < 810 ? 10.5 : s < 1010 ? 7.25 : 4.25), s, 12);
  }
}

function sign(scene, s, a, title, sub, reverse = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 212;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b352e';
  ctx.fillRect(0, 0, 768, 212);
  ctx.strokeStyle = '#ecd6a7';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 748, 192);
  ctx.fillStyle = '#fff1cd';
  ctx.font = 'bold 75px Helvetica';
  ctx.fillText(title, 32, 100, 700);
  ctx.fillStyle = '#ffbd55';
  ctx.font = 'bold 46px Helvetica';
  ctx.fillText(sub, 35, 166, 690);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const x = line(s) + a,
    y = height(x, s),
    g = new T.Group();
  const face = new T.Mesh(new T.PlaneGeometry(3.64, 1), new T.MeshLambertMaterial({ map }));
  face.position.set(0, 1.85, 0.069);
  g.add(face);
  const timber = new T.MeshLambertMaterial({ color: 0x584333 });
  for (const dx of [-1.31, 1.31, 0]) {
    const post = new T.Mesh(
      dx ? new T.BoxGeometry(0.13, 3.1, 0.13) : new T.BoxGeometry(3.68, 1.04, 0.09),
      timber,
    );
    post.position.set(dx, dx ? 0.73 : 1.85, dx ? -0.09 : 0);
    post.castShadow = true;
    g.add(post);
  }
  g.position.set(x, y, -s);
  g.rotation.y = (reverse ? Math.PI : 0) - Math.sign(a) * 0.28;
  scene.add(g);
}

export function landscape(scene, sun, plants, stoneMap, evening) {
  const obstacles = [],
    tiles = [];
  scene.fog = new T.FogExp2(0xe1c9ad, 0.009);
  scene.children.find((o) => o.isHemisphereLight).intensity = 1.52;
  sun.intensity = 2.65;
  sun.color.setHex(0xffdfa7);
  evening(scene);
  const horizon = mountains(scene),
    scatter = details(),
    map = stoneMap();
  const mat = new T.MeshPhongMaterial({
    vertexColors: true,
    map,
    bumpMap: map,
    bumpScale: 0.034,
    shininess: 8,
    specular: 0x170e09,
  });
  for (let lo = -32; lo < 1520; lo += 96) {
    const hi = lo + 96,
      geo = soil(lo, hi),
      land = new T.Mesh(geo, mat);
    land.receiveShadow = true;
    if (!tiles.length) land.name = 'ford terrain';
    scene.add(land);
    obstacles.push({
      terrain: true,
      lo,
      hi,
      points: geo.attributes.position.array,
      indices: geo.index.array,
    });
    const group = new T.Group();
    plants(group, obstacles, (gum, rnd) => forest(lo, hi, gum, rnd));
    scatter(group, lo);
    scene.add(group);
    tiles.push({ lo, hi, group, land });
  }
  for (const [i, [j, name]] of stages.entries()) {
    const s = j + 11;
    sign(
      scene,
      s,
      -5.8,
      i ? (i === 8 ? 'THE LOOKOUT' : i + '  ' + name.toUpperCase()) : 'GLASSHOUSE',
      i === 8 ? 'PARK ON THE LEFT' : i ? '↑   CHALLENGE LINE' : '↑   THE WASHOUT',
    );
  }
  for (const j of joins) {
    sign(scene, j + 9, 14, 'FORESTRY RD', 'SUPPORT LOOP   →');
    sign(scene, j + 10, spur(j + 10) - 5, '←   MAIN TRAIL', j === 1492 ? 'LOOKOUT' : 'BASE CAMP   ↓');
    if (j > 10) sign(scene, j - 9, spur(j - 9) - 5, 'MAIN TRAIL   →', '↓   LOOKOUT', true);
  }
  const pool = new T.Mesh(
    new T.PlaneGeometry(26, 98, 2, 98).rotateX(-Math.PI / 2),
    new T.MeshPhongMaterial({
      color: 0x69452c,
      specular: 0xeac493,
      shininess: 38,
      transparent: true,
      opacity: 0.77,
    }),
  );
  const p = pool.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + line(337 - p.getZ(i)));
  pool.name = 'Glasshouse swamp';
  const ripple = map.clone();
  ripple.repeat.set(8, 29);
  pool.material.bumpMap = ripple;
  pool.material.bumpScale = 0.045;
  pool.position.set(0, 6.89, -337);
  pool.receiveShadow = true;
  scene.add(pool);
  let last = -Infinity;
  function water(t, c) {
    ripple.offset.set(t * 0.006, t * 0.009);
    horizon(c);
    if (abs(c.s - last) < 14) return;
    last = c.s;
    for (const { lo, hi, group, land } of tiles)
      group.visible = land.visible = c.s > lo - 228 && c.s < hi + 228;
    sun.target.position.set(c.x, c.y, -c.s);
    sun.position.set(c.x + 42, c.y + 56, -c.s - 48);
    sun.shadow.needsUpdate = true;
  }
  water(0, { x: 0, s: 10, y: 22 });
  return { obstacles, water, shadeRock() {} };
}
