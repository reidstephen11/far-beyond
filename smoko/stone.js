import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { chunk, stream } from '../crossing/fracture.js';
import { ledges, line, section, holes } from './route.js';

const { sin, cos, abs, min, max, sign, PI, atan2 } = Math;
const across = (s) => Math.sqrt(1 + (line(s + 0.5) - line(s - 0.5)) ** 2);
const ground = (x, s) => section(s)(x - line(s)).y;
const at = (u, s) => [line(s) + u * across(s), s];

// Slabs of the same tilted beds, standing on edge across the crest. Each runs
// away on a long diagonal, so a tyre meets it one side at a time.
function vertebrae(rnd) {
  const out = [];
  const slab = (s, lo, hi, skew, thick, rise, tilt, anchor = false) => {
    const point = (u, t) => at(u, s + skew * u + t);
    const mid = (lo + hi) / 2,
      centre = s + skew * mid;
    const [cx] = at(mid, centre);
    const top = ground(cx, centre) + rise;
    const n = 4,
      outline = [];
    for (let i = 0; i <= n; i++)
      outline.push(point(lo + ((hi - lo) * i) / n, -thick * (0.42 + 0.2 * rnd()) * (i % n ? 1 : 0.4)));
    for (let i = n; i >= 0; i--)
      outline.push(point(lo + ((hi - lo) * i) / n, thick * (0.4 + 0.2 * rnd()) * (i % n ? 1 : 0.4)));
    const dir = skew * 0.4;
    out.push(
      chunk(
        'spine-' + out.length,
        outline,
        (x, t) => top + tilt * (x - cx) + 0.36 * (t - centre - dir * (x - cx)),
        rnd,
        { tone: Math.floor(rnd() * 8), anchor },
      ),
    );
  };
  let side = 1;
  for (let s = 331.5; s < 379; s += 2.75 + 0.9 * rnd()) {
    const skew = side * (0.62 + 0.3 * rnd()),
      h = 0.25 + 0.2 * rnd();
    // The high end alternates, with a worn saddle where most tyres have been.
    slab(s, -0.35 + 0.3 * rnd(), 2.25 * 1, skew, 0.62, side > 0 ? h : h * 0.62, side * 0.07);
    slab(s + 0.12, -2.25, -0.55 + 0.25 * rnd(), skew, 0.58, side > 0 ? h * 0.62 : h, side * 0.07);
    // Broken plates left standing at the edge give the winch something to hold.
    if (rnd() < 0.62) {
      const e = rnd() < 0.5 ? -1 : 1,
        a = 2.35 + 0.35 * rnd(),
        b = a + 1.3 + rnd();
      slab(
        s + rnd() - e * skew * 2,
        e > 0 ? a : -b,
        e > 0 ? b : -a,
        skew,
        0.7,
        0.6 + 0.6 * rnd(),
        -e * 0.2,
        true,
      );
    }
    if (rnd() < 0.72) side = -side;
  }
  return out;
}

// Square-edged blocks on each granite ledge, and a broken step in the shale.
function steps(rnd) {
  const out = [];
  const block = (s, skew, lo, hi, depth, rise, dip, anchor = false) => {
    const mid = (lo + hi) / 2,
      centre = s + skew * mid;
    const [cx] = at(mid, centre);
    const top = ground(at(sign(mid) * min(abs(mid), 1.9), centre)[0], centre) + rise;
    const b = (hi - lo) * 0.2;
    const poly = [
      [lo, -0.22],
      [lo + b * rnd(), -0.46],
      [hi - b * rnd(), -0.45],
      [hi, -0.2],
      [hi - b * rnd(), 0.4],
      [hi - b * 1.5, 0.6],
      [lo + b * rnd(), 0.42],
    ].map(([u, t]) => at(u, s + skew * u + t * depth));
    out.push(
      chunk('step-' + out.length, poly, (x, t) => top + 0.1 * (t - centre) + dip * (x - cx), rnd, {
        tone: Math.floor(rnd() * 8),
        anchor,
      }),
    );
  };
  for (const [s, skew, high, h, len] of ledges) {
    const part = (a, b, ...rest) =>
      block(rest[0], skew, high > 0 ? a : -b, high > 0 ? b : -a, ...rest.slice(1));
    part(0.15 + 0.2 * rnd(), 1.45, s + 0.5, 1.35, 0.1 + 0.08 * rnd(), 0.05 * high);
    part(1.35, 2.7, s + 0.62, 1.7, 0.24 + 0.16 * rnd(), 0.14 * high);
    part(-1.35, -0.05, s + 0.62, 1.2, 0.03, 0.04 * high);
    part(-2.7, -1.45, s + 0.7, 1.6, 0.13 + 0.1 * rnd(), -0.1 * high);
    if (h > 0.45) part(-0.75, 0.55, s + len * 0.62, 1.1, 0.06, 0);
    part(2.5, 4, s + 0.3 + rnd(), 2, 0.55 + 0.4 * rnd(), 0.25 * high, true);
  }
  for (const [lo, hi, r] of [
    [-2.3, -1.05, 0.12],
    [-1, 0.2, 0.05],
    [0.3, 1.3, 0.07],
    [1.35, 2.5, 0.16],
  ])
    block(414.6, 0.42, lo, hi, 1.25, r, 0.03);
  // Rocks that came down with the hillside at The Slip.
  for (const [u, s, size, rise] of [
    [-0.35, 273.6, 0.62, 0.3],
    [0.95, 276.4, 0.5, 0.24],
    [-1.5, 285.2, 0.7, 0.42],
    [0.2, 287.3, 0.55, 0.27],
    [1.2, 295.8, 0.52, 0.26],
    [-0.75, 297, 0.45, 0.24],
  ])
    block(s, 0.3, u - size, u + size, size * 1.5, rise, 0.12);
  return out;
}

// Weathered granite. Each boulder is one rounded shape, used both for the
// picture and for the tyres and panels that touch it.
const ball = mergeVertices(new T.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv'));
export function boulder(x, s, rx, ry, rz, sink, turn, seed, land = ground) {
  const g = ball.clone(),
    p = g.attributes.position,
    v = new T.Vector3();
  // On a slope, bed the rock into the low side as well.
  let low = land(x, s);
  for (const [dx, ds] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    low = min(low, land(x + 0.6 * rx * dx, s + 0.6 * rz * ds) + 0.25 * ry);
  const y = low + ry * (1 - 2 * sink);
  const c = cos(turn),
    k = sin(turn);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const lump =
      1 +
      0.15 * sin(1.9 * v.x + seed) * cos(1.6 * v.z - seed) +
      0.1 * sin(2.4 * v.y + 1.3 * v.z + 3 * seed) +
      0.06 * sin(3.4 * v.y + 1.7 * v.x + seed * 2) +
      0.03 * cos(6 * v.z + 5 * v.x) -
      0.1 * Math.exp(-(((v.y - 0.25 * v.x - 0.2 * sin(seed)) / 0.07) ** 2)) -
      0.07 * Math.exp(-(((v.x + 0.4 * v.z - 0.3 * cos(seed)) / 0.06) ** 2));
    // Flatten the sides slightly, as joints in the granite do.
    const q = Math.max(abs(v.x), abs(v.y), abs(v.z)) ** 0.36;
    const X = (v.x * lump * rx) / q,
      Y = (v.y * lump * ry) / q,
      Z = (v.z * lump * rz) / q;
    p.setXYZ(i, x + X * c - Z * k, y + Y, -s + X * k + Z * c);
  }
  g.computeVertexNormals();
  return { x, s, r: max(rx, rz), ry, topY: y + ry * 0.95, geometry: g.toNonIndexed() };
}
const palest = [0xdad3c6, 0xc9c5bb, 0xe3d6c1, 0xbdbbb4].map((n) => new T.Color(n));
const lichen = new T.Color(0x8b9a62),
  rust = new T.Color(0xc98d55),
  dark = new T.Color(0x4a4640),
  river = new T.Color(0x727a6c);

export function tors() {
  const rnd = stream(9127),
    list = [];
  // `face` is how close the rock comes to the middle of the track at bumper
  // height. Without one it only has to keep out of the wheel tracks.
  const add = (u, s, rx, ry, rz, sink = 0.22, anchor = false, face = 0) => {
    const b = boulder(at(u, s)[0], s, rx, ry, rz, sink, rnd() * 6, rnd() * 9),
      p = b.geometry.attributes.position,
      side = sign(u);
    let inner = Infinity;
    for (let i = 0; i < p.count; i++) {
      const t = -p.getZ(i),
        rise = p.getY(i) - ground(line(t), t);
      if (rise > 0.25 && rise < 2.1 && (!face || abs(t - s) < 1.3))
        inner = min(inner, side * (p.getX(i) - line(t)));
    }
    const shift = inner < Infinity && (face || inner < 2.5) ? side * ((face || 2.5) - inner) : 0;
    b.geometry.translate(shift, 0, 0);
    b.x += shift;
    list.push({ ...b, anchor });
  };
  // The split: two halves of one great tor, with smaller rocks jammed behind.
  add(-4.45, 486, 2.7, 4.6, 3.6, 0.2, true, 1.18);
  add(4.5, 485.4, 2.75, 5.3, 3.8, 0.2, true, 1.5);
  add(-4.9, 480.2, 2.3, 2.6, 2.4, 0.25, true, 1.95);
  add(4.9, 479.6, 2.4, 2.9, 2.3, 0.25, false, 2.05);
  add(-4.7, 492, 2.3, 3.1, 2.5, 0.24, false, 1.9);
  add(4.75, 491.6, 2.3, 2.7, 2.6, 0.24, true, 1.75);
  add(6.8, 487, 3.4, 7.2, 3.6, 0.2);
  add(-7.4, 484, 3.6, 6.2, 4, 0.2);
  for (const [s, side, r] of [
    [457, 1, 1.5],
    [462, -1, 1.7],
    [468.5, 1, 1.6],
    [471, -1, 1.9],
    [475.5, 1, 1.7],
    [497, -1, 1.7],
    [500.5, 1, 1.2],
    [506, -1, 1.4],
    [511, 1, 1.1],
  ])
    add(side * (2.7 + r), s, r, r * (0.8 + 0.5 * rnd()), r * 1.1, 0.3, r > 1.45);
  // Tors scattered over the snow grass, well clear of the wheels.
  for (let i = 0; i < 95; i++) {
    const s = 306 + 236 * rnd(),
      side = rnd() < 0.5 ? -1 : 1,
      r = 0.5 + 1.5 * rnd() ** 2;
    const u = side * (3.6 + r + 15 * rnd() ** 1.4);
    if (s > 508 && u > -9 && u < 14) continue;
    add(u, s, r, r * (0.6 + 0.6 * rnd()), r * (0.8 + 0.5 * rnd()), 0.34);
  }
  // River boulders guard the deep holes and line both banks.
  for (const [s, u] of holes) {
    add(u * 1.62, s - 3.4, 1.05, 0.95, 0.9, 0.24, true);
    add(u * 1.95, s + 2.7, 1.3, 1.1, 1.2, 0.26);
  }
  for (const [u, s, r] of [
    [-3.3, 50.5, 0.75],
    [2.9, 63.4, 0.6],
    [-3.6, 78, 0.9],
    [-2.9, 87, 0.65],
    [3.1, 99, 0.8],
  ])
    add(u, s, r, r * 0.9, r * 1.1, 0.28);
  for (let i = 0; i < 80; i++) {
    const s = -28 + 165 * rnd(),
      u = (rnd() - 0.5) * 74,
      { bed } = section(s)(u),
      r = 0.3 + 0.95 * rnd() ** 2;
    if (bed > 9.5 || abs(u) < 4.4 + r || (s < 28 && s > -6 && u > -7)) continue;
    add(u, s, r, r * 0.8, r * 1.1, 0.3);
  }
  return list;
}

// The grain repeats every couple of metres, which shows as a grid from a distance. Blend into a larger copy.
function farGrain(material) {
  material.customProgramCacheKey = () => 'far-grain';
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `float farRock=smoothstep(8.,32.,length(vViewPosition));
      diffuseColor*=mix(texture2D(map,vMapUv),texture2D(map,mat2(.13,.05,-.05,.13)*vMapUv),.25+.75*farRock);`,
    );
  };
  return material;
}

/**
 * Draw the rounded rocks as one mesh and add the ones a truck can reach to the solid ground.
 * `middle` is the centre of the track and `wetTo` how far along it the rocks stand in water.
 */
export function drawBoulders(
  scene,
  obstacles,
  material,
  { list = tors(), middle = line, wetTo = 130, tones = palest, stain = 0.35 } = {},
) {
  const c = new T.Color(),
    parts = [];
  for (const [n, b] of list.entries()) {
    const g = b.geometry,
      p = g.attributes.position,
      normal = g.attributes.normal,
      rgb = [],
      uv = [];
    const base = b.tone ?? tones[n % tones.length],
      wetRock = b.s < wetTo;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        up = normal.getY(i);
      const spot = sin(x * 2.3 + z * 1.7) * cos(z * 2.9 - y * 1.9) + 0.5 * sin(x * 5.1 - z * 4.3 + y * 3);
      const low = b.topY - y;
      c.copy(base)
        .lerp(rust, 0.34 * max(0, spot) * (wetRock ? 0.2 : 1))
        .lerp(lichen, (wetRock ? 0.5 : 0.34) * max(0, up) * max(0, 0.35 - spot))
        .lerp(
          dark,
          0.42 * max(0, 0.25 - up) + 0.16 * max(0, sin(7 * atan2(z + b.s, x - b.x) + 3 * spot) - 0.6),
        );
      if (wetRock) c.lerp(river, stain).multiplyScalar(y < 0.16 ? 0.5 : 0.92);
      c.multiplyScalar(0.98 - 0.2 * min(1, low / (2.4 * b.ry)));
      rgb.push(c.r, c.g, c.b);
    }
    // Lay the grain flat on each face, so it never stretches down a side.
    for (let i = 0; i < p.count; i += 3) {
      const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(abs);
      for (let k = i; k < i + 3; k++) {
        const x = p.getX(k),
          y = p.getY(k),
          z = p.getZ(k);
        uv.push(...(ny > nx && ny > nz ? [x, z] : nx > nz ? [z, y] : [x, y]).map((q) => q * 0.55));
      }
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    parts.push(g);
    if (abs(b.x - middle(b.s)) > 13) continue;
    // A few hundred points are plenty for a small rock. The big ones match the picture closely.
    const every = b.r > 2 ? 1 : 3;
    const vertices = [],
      seen = new Set();
    for (let i = 0; i < p.count; i++) {
      const key = [p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join();
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size % every === 0) vertices.push(p.getX(i), p.getY(i), p.getZ(i));
    }
    obstacles.push({
      rock: true,
      anchor: b.anchor,
      x: b.x,
      s: b.s,
      r: b.r,
      topY: b.topY,
      vertices: new Float32Array(vertices),
    });
  }
  const mesh = new T.Mesh(mergeGeometries(parts), farGrain(material));
  mesh.name = 'sandstone approach granite';
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// Smooth river stones along the gravel bars. They are small enough to drive over.
export function riverStones(scene) {
  const rnd = stream(3307),
    count = 900,
    shape = mergeVertices(new T.IcosahedronGeometry(1, 1).deleteAttribute('normal').deleteAttribute('uv'));
  shape.computeVertexNormals();
  const mesh = new T.InstancedMesh(shape, new T.MeshLambertMaterial(), count),
    o = new T.Object3D(),
    c = new T.Color();
  mesh.count = 0;
  for (let i = 0; i < 4000 && mesh.count < count; i++) {
    const s = -25 + 140 * rnd(),
      u = (rnd() - 0.5) * 34,
      { bed, y } = section(s)(u);
    if (bed < 4.2 || bed > 9.6 || y < -0.35) continue;
    const r = 0.05 + 0.2 * rnd() ** 2.4;
    o.position.set(line(s) + u, y - 0.1 * r, -s);
    o.scale.set(r * (1 + 0.5 * rnd()), r * 0.62, r);
    o.rotation.y = rnd() * 6;
    o.updateMatrix();
    mesh.setMatrixAt(mesh.count, o.matrix);
    c.setHex([0xb9b3a0, 0x8d8b80, 0xd8d0ba, 0x7c7468, 0xa58f78][Math.floor(rnd() * 5)]);
    mesh.setColorAt(mesh.count++, c.multiplyScalar(y < 0.05 ? 0.6 : 0.95));
  }
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

export function slabs() {
  const rnd = stream(6043);
  return [...vertebrae(rnd), ...steps(rnd)];
}
// Loose stone: shale on the descent, chips on the crest and grus under the ledges.
export function chips() {
  const rnd = stream(733),
    out = [];
  const scatter = (count, from, to, reach, size) => {
    for (let i = 0; i < count; i++) {
      const s = from + (to - from) * rnd(),
        u = (rnd() + rnd() - 1) * reach;
      out.push({
        x: at(u, s)[0],
        z: -s,
        r: 0.02 + size * rnd() ** 2.6,
        angle: 0.6 + 1.4 * (rnd() - 0.5),
        tone: Math.floor(rnd() * 8),
      });
    }
  };
  scatter(720, 401, 434, 3.6, 0.13);
  scatter(420, 329, 383, 2.8, 0.1);
  scatter(260, 454, 514, 3, 0.1);
  scatter(200, 264, 303, 3, 0.12);
  return out;
}
