// Sandstone blocks below the walls, river stones on the bars, and termite mounds out on the flats.
import * as T from 'three';
import { stream as seeded } from '../crossing/fracture.js';
import { SHAPES } from '../flinders/boulders.js';
import { boulders } from '../flinders/rocks.js';
import { noise } from '../flinders/noise.js';
import { bars, places } from './plan.js';
import { curve } from '../flinders/curve.js';
import { creekLine, nearCreek, nearRoad, nearTerrace, out, waterAt, waterEdge } from './terrain.js';
import { sandstone } from './ground.js';

const { hypot, sin, cos, sqrt, floor, max, PI } = Math;
export function rocks(scene, obstacles, land, phone) {
  const rnd = seeded(5150),
    list = [];
  const add = (x, s, r, show = 0.5, options = {}) =>
    list.push({
      x,
      s,
      r,
      shape: floor(rnd() * SHAPES),
      sx: r * (0.88 + 0.42 * rnd()),
      sy: r * (0.62 + 0.3 * rnd()) * (options.flat ?? 1),
      sz: r * (0.86 + 0.34 * rnd()),
      yaw: rnd() * 2 * PI,
      tip: (rnd() - 0.5) * 0.45,
      lean: (rnd() - 0.5) * 0.45,
      show,
      tone: rnd(),
      ...options,
    });
  const free = (x, s, r, gap) => list.every((b) => hypot(b.x - x, b.s - s) > (b.r + r) * gap);
  const clear = (x, s, r) =>
    places.every(
      (p) => hypot(p.x - x, p.s - s) > r && (!p.flag || hypot(p.flag[0] - x, p.flag[1] - s) > 5 + r / 3),
    );

  // Cobble Bar: rounded stones up to knee height, thickest on its upstream side.
  for (const [b, count, big] of [
    [bars.find((o) => o.of === 'cobble'), 190, 0.5],
    [bars.at(-1), 60, 0.36],
  ]) {
    const line = curve(b.at);
    for (let i = 0; i < count; i++) {
      const p = line[floor(rnd() * line.length)],
        a = rnd() * 2 * PI,
        d = (b.half + 3) * sqrt(rnd()),
        x = p.x + d * cos(a),
        s = p.s + d * sin(a) - 1.6;
      const r = 0.13 + big * rnd() ** 2.3;
      if (free(x, s, r, 1.22)) add(x, s, r, 0.44 + 0.2 * rnd(), { flat: 0.82, river: true });
    }
  }
  // Boulders in and beside Palm Creek. Some have to be driven over or round.
  for (let i = 0; i < 420; i++) {
    const p = creekLine[floor(rnd() * creekLine.length)],
      a = rnd() * 2 * PI,
      d = 11 * sqrt(rnd()),
      x = p.x + d * cos(a),
      s = p.s + d * sin(a),
      hit = nearCreek(x, s);
    if (!hit || hit.l > 104 || hit.l < 10) continue;
    const edge = hit.d > 5.4;
    const r = edge ? 0.35 + 1.35 * rnd() ** 2 : 0.16 + 0.42 * rnd() ** 2;
    if (!clear(x, s, 7.5) || hit.d > 9 || !free(x, s, r, edge ? 0.95 : 1.9) || land.upright(x, s) < 0.62)
      continue;
    add(x, s, r, 0.45 + 0.2 * rnd(), { anchor: r > 0.8 });
  }
  // Blocks shed by Red Dome and the walls, and scattered outcrops.
  for (let i = 0; i < 2600; i++) {
    const a = rnd() * 2 * PI,
      d = 20 + 260 * sqrt(rnd()),
      x = d * sin(a),
      s = d * cos(a);
    const r0 = out(x, s),
      scree = r0 > 186 || (x * 0.62 + s * 0.79 > 138 && x > 66),
      nearDome = hypot((x + 68) / 1.2, s + 36) < 34;
    if (!scree && rnd() < (nearDome ? 0.3 : 0.9)) continue;
    const r = scree ? 0.5 + 2.5 * rnd() ** 2.8 : 0.28 + 0.95 * rnd() ** 2.4;
    if (!clear(x, s, 14) || (nearRoad(x, s)?.d ?? 9) < 3.6 + r || waterEdge(x, s) < 1.5 + r) continue;
    if ((nearTerrace(x, s)?.d ?? 99) < 16 || land.core(x, s) || !free(x, s, r, 1.05)) continue;
    if (land.upright(x, s) < 0.6) continue;
    add(x, s, r, 0.46 + 0.2 * rnd());
  }
  const tones = [0xf0c09c, 0xe0a07c, 0xf2d0ae, 0xcf8f70, 0xe9b48c, 0xc58468].map((c) => new T.Color(c));
  const { updates } = boulders(scene, obstacles, land, phone, list, {
    tones,
    material: sandstone(),
    solidAt: (x, s) => out(x, s) < 208,
  });

  // Termite mounds: hard red clay, taller than they look from the driver's seat.
  const profile = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    profile.push(new T.Vector2(max(0.001, 0.46 * (1 - t ** 2.1) * (1 + 0.12 * sin(t * 17))), t));
  }
  const mound = new T.LatheGeometry(profile, 12),
    p = mound.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)],
      a = Math.atan2(z, x),
      k = 1 + 0.2 * sin(3 * a + 5 * y) + 0.1 * sin(7 * a - 9 * y);
    p.setXYZ(i, x * k + 0.05 * sin(6 * y), y, z * k);
  }
  mound.computeVertexNormals();
  const mounds = [];
  for (let i = 0; i < 1500 && mounds.length < 74; i++) {
    const x = (rnd() * 2 - 1) * 190,
      s = (rnd() * 2 - 1) * 190,
      h = 0.7 + 1.7 * rnd() ** 1.6;
    if (out(x, s) > 192 || waterEdge(x, s) < 12 || noise(x / 30 + 2, s / 30 + 8) < 0.04) continue;
    if (!clear(x, s, 13) || (nearRoad(x, s)?.d ?? 9) < 3.8 || land.core(x, s) || !free(x, s, h * 0.5, 1.4))
      continue;
    if (land.upright(x, s) < 0.94 || waterAt(x, s) !== null) continue;
    mounds.push({ x, s, h });
    list.push({ x, s, r: h * 0.5 });
  }
  const clay = new T.MeshLambertMaterial({ color: 0xb5603a }),
    mesh = new T.InstancedMesh(mound, clay, mounds.length),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    colour = new T.Color();
  mounds.forEach(({ x, s, h }, i) => {
    const y = land.height(x, s) - 0.1;
    m.compose(
      new T.Vector3(x, y, -s),
      q.setFromAxisAngle(up, rnd() * 6.28),
      new T.Vector3(h * 0.85, h, h * 0.85),
    );
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, colour.setScalar(0.85 + 0.3 * rnd()));
    const points = [];
    for (const [t, r] of [
      [-0.1, 0.44],
      [0.5, 0.36],
      [0.93, 0.12],
    ])
      for (let k = 0; k < 7; k++)
        points.push(
          x + r * h * 0.85 * cos((k * 2 * PI) / 7),
          y + t * h,
          -s + r * h * 0.85 * sin((k * 2 * PI) / 7),
        );
    obstacles.push({
      rock: true,
      vertices: new Float32Array(points),
      x,
      s,
      r: h * 0.4,
      topY: y + h,
      anchor: false,
    });
  });
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return { list, updates };
}
