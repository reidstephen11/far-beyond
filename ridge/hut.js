import { weathered } from '../crossing/weathered.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { road, ground } from '../crossing/drive.js';
import { end, hutSite, profile } from './route.js';
import { stream } from '../crossing/fracture.js';
export function hut(scene, obstacles) {
  const rnd = stream(417),
    parts = [],
    u = new T.Vector3(0, 1, 0),
    v = (...a) => new T.Vector3(...a);
  // `shape` is the piece before it is turned and moved into place.
  function add(g, c, shape) {
    const boards = [],
      size = new T.Box3().setFromBufferAttribute(shape).getSize(new T.Vector3()),
      corners = Array.from({ length: shape.count }, (_, i) => new T.Vector3().fromBufferAttribute(shape, i));
    const col = new T.Color(c).multiplyScalar(0.77 + 0.4 * rnd()),
      a = [];
    for (let i = 0; i < g.attributes.position.count; i++) a.push(col.r, col.g, col.b);
    g.setAttribute('color', new T.Float32BufferAttribute(a, 3));
    g.deleteAttribute('uv');
    // The grain runs along the longest side.
    const { x: w, y: h, z: d } = size,
      along = h >= w && h >= d ? 'y' : w > d ? 'x' : 'z',
      other = along === 'y' ? 'x' : 'y',
      third = along === 'z' ? 'x' : 'z',
      start = parts.length * 0.61;
    for (const corner of corners) boards.push(corner[other] + start, corner[along] + start, corner[third]);
    g.setAttribute('board', new T.Float32BufferAttribute(boards, 3));
    parts.push(g);
  }
  function beam(x, y, z, w, h, d, c, roll = 0) {
    const g = new T.BoxGeometry(w, h, d),
      shape = g.attributes.position.clone();
    add(g.rotateZ(roll).translate(x, y, z), c, shape);
  }
  function rod(a, b, r, c) {
    const g = new T.CylinderGeometry(r * 0.95, r, a.distanceTo(b), 12);
    const shape = g.attributes.position.clone();
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(u, b.clone().sub(a).normalize()));
    add(g.translate(...a.clone().lerp(b, 0.5).toArray()), c, shape);
  }
  const timber = 0x8a6248,
    iron = 0x99472c;
  for (const [s, off, h] of [
    [19, -3.18, 5.3],
    [81, 3.23, 5.1],
    [112, -3.35, 4.8],
    [183, -3.58, 5.22],
    [240, -3.54, 4.89],
    [296, -3.3, 5.4],
    [343, -3.46, 5.65],
    [402, -3.4, 5.65],
    [425, -2.6, 6],
  ]) {
    const x = road(s) + off,
      y = ground(x, s) + h;
    rod(v(x, y - h - 0.3, -s), v(x, y, -s), 0.124, timber);
    obstacles.push({ wood: true, x, s, y: y - h / 2, w: 0.22, h, d: 0.22 });
    beam(x, y - 0.31, -s, 2.12, 0.13, 0.12, timber);
    for (const dx of [-0.92, -0.52, 0.52, 0.92]) {
      rod(v(x + dx, y - 0.3, -s), v(x + dx, y - 0.06, -s), 0.026, 0x503933);
      rod(v(x + dx, y - 0.21, -s), v(x + dx, y - 0.075, -s), 0.072, 0x91a993);
      rod(v(x, y - 1, -s), v(x + dx, y - 0.34, -s), 0.016, 0x39291b);
    }
  }
  const x = road(hutSite.s) + hutSite.offset,
    y = profile(end),
    z = -hutSite.s;
  obstacles.push({ wood: true, x, y: y + 1.31, s: -z, w: 3.78, d: 4.88, h: 2.88 });
  for (let i = -9; i <= 9; i++) {
    beam(x + 0.202 * i, y + 0.34, z, 0.198, 0.15, 4.91, timber);
    beam(x + 0.202 * i, y + 1.58, z - 2.13, 0.197, 2.45, 0.09, 0x73432a);
    if (i < -3 || i > 2) beam(x + 0.202 * i, y + 1.54, z + 0.69, 0.199, 2.42, 0.09, 0xb16e3d);
  }
  for (const k of [-1, 1]) {
    for (let i = 0; i < 14; i++) beam(x + k * 1.83, y + 1.55, z - 2.05 + i * 0.2, 0.1, 2.48, 0.196, 0x905730);
    for (const j of [-2.1, 0.74, 2.36]) beam(x + k * 1.8, y + 1.29, z + j, 0.136, 2.98, 0.16, timber);
    for (let i = 0; i < 29; i++) {
      const f = (i + 0.5) / 29;
      beam(
        x + k * f * 2.22,
        y + 3.58 - f * 0.98,
        z,
        0.107,
        0.058 + 0.034 * (i % 2),
        5.52,
        i % 7 === 4 ? 0xb76039 : iron,
        -k * 0.416,
      );
    }
    beam(x + k * 1.11, y + 3.03, z + 2.77, 2.46, 0.111, 0.106, timber, -k * 0.416);
    beam(x + k * 0.87, y + 2.88, z + 0.71, 1.9, 0.36, 0.09, timber, -k * 0.416);
  }
  beam(x, y + 2.62, z + 2.32, 3.8, 0.16, 0.16, timber);
  beam(x, y + 2.47, z + 0.77, 3.75, 0.42, 0.18, timber);
  beam(x, y + 0.11, z + 2.62, 1.69, 0.32, 0.51, 0x74523a);
  // A split timber bench, patched boards and a zinc cap on the ridge.
  beam(x, y + 3.591, z, 0.168, 0.087, 5.62, 0x8c6751);
  beam(x - 1.19, y + 0.87, z + 1.26, 1.1, 0.066, 0.42, 0x836340);
  for (const j of [-1.59, -0.79]) beam(x + j, y + 0.63, z + 1.26, 0.075, 0.49, 0.38, 0x543d2d);
  for (const j of [-0.72, 0.51]) beam(x + j, y + 1.42, z + 0.79, 0.09, 2.1, 0.11, 0x79492e);
  for (let i = 0; i < 27; i++) {
    const j = (i % 2 ? 1 : -1) * (0.87 + 0.86 * rnd());
    beam(
      x + j,
      y + 0.59 + 1.34 * rnd(),
      z + 0.739,
      0.006 + rnd() * 0.017,
      0.15 + rnd() * 0.38,
      0.006,
      0x74452d,
    );
  }
  // The black billy from the last page, hanging from a nail on the verandah.
  const bx = x + 1.22,
    bz = z + 2.43;
  rod(v(bx, y + 2.61, bz), v(bx, y + 1.83, bz), 0.011, 0x191810);
  rod(v(bx, y + 1.54, bz), v(bx, y + 1.82, bz), 0.164, 0x282823);
  rod(v(bx, y + 1.81, bz), v(bx, y + 1.84, bz), 0.172, 0x6d756c);
  for (const k of [-1, 1]) rod(v(bx + k * 0.16, y + 1.76, bz), v(bx, y + 2, bz), 0.01, 0x1f201d);
  // Set the lower sleeper into the soil and leave a small lip under the deck.
  beam(x, y, z, 3.63, 0.28, 4.75, 0x51341f);
  beam(x, y + 0.2, z, 3.67, 0.14, 4.79, 0x69432a);
  const hut = new T.Mesh(
    mergeGeometries(parts),
    weathered(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 }), 0.9, true),
  );
  hut.name = 'Wire Ridge hut';
  hut.castShadow = hut.receiveShadow = true;
  scene.add(hut);
  for (const g of parts) g.dispose();
}
