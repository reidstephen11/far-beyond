import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import { line, section } from './route.js';

const { sin, cos, abs, PI } = Math;
const ground = (a, s) => section(s)(a).y;

// Mountain ash that came down across the track. Station at the middle of the
// road, skew, radius, how much of the log is buried, and its two ends in metres
// left and right of the centre line. Thin poles are packed against the big ones.
export const fallen = [
  { s: 141, skew: 0.2, r: 0.24, bury: 0.42, from: -5.5, to: 6 },
  { s: 146.6, skew: -0.3, r: 0.33, bury: 0.42, from: -7, to: 5 },
  { s: 152.6, skew: 0.14, r: 0.42, bury: 0.4, from: -8, to: 9, root: 1 },
  { s: 151.75, skew: 0.12, r: 0.17, bury: 0.3, from: -2.1, to: 0.4 },
  { s: 153.5, skew: 0.16, r: 0.18, bury: 0.3, from: -0.5, to: 2.3 },
  // The last one is sawn through on the right. The butt still pinches the gap.
  { s: 158.7, skew: -0.24, r: 0.47, bury: 0.38, from: -8.5, to: 0.75, root: -1 },
  { s: 159.6, skew: -0.2, r: 0.2, bury: 0.34, from: 0.7, to: 4.4 },
  { s: 164.3, skew: 0.32, r: 0.28, bury: 0.42, from: -5, to: 6 },
];

export function timber() {
  return fallen.map((log) => {
    const c = line(log.s);
    // Follow the ground under the wheels. The ends run into the banks.
    const mid = Math.max(-1.2, Math.min(1.2, (log.from + log.to) / 2));
    const y0 = ground(mid, log.s + log.skew * mid) + log.r * (1 - 2 * log.bury);
    const dip =
      (ground(mid + 1, log.s + log.skew * (mid + 1)) - ground(mid - 1, log.s + log.skew * (mid - 1))) / 2;
    const end = (a) => new T.Vector3(c + a, y0 + 0.6 * dip * (a - mid), -(log.s + log.skew * a));
    return { ...log, a: end(log.from), b: end(log.to) };
  });
}

/** Two square beams turned an eighth of a turn apart make an eight-sided log for the tyres. */
export function solids(logs) {
  const out = [];
  for (const { a, b, r } of logs) {
    const along = b.clone().sub(a),
      mid = a.clone().add(b).multiplyScalar(0.5);
    const base = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), along.clone().normalize());
    for (const roll of [0, PI / 4]) {
      const q = base.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), roll));
      out.push({
        wood: true,
        x: mid.x,
        y: mid.y,
        s: -mid.z,
        w: r * 1.8,
        h: r * 1.8,
        d: along.length(),
        turn: { x: q.x, y: q.y, z: q.z, w: q.w },
      });
    }
  }
  return out;
}

export function drawLogs(scene, obstacles, map) {
  const logs = timber(),
    rnd = stream(277),
    parts = [];
  const bark = new T.Color(0x7d6a55),
    grey = new T.Color(0xb39c7c),
    moss = new T.Color(0x86a043),
    cut = new T.Color(0xd8ae74),
    worn = new T.Color(0xc79a68),
    c = new T.Color();
  function trunk(a, b, r0, r1, sawn = true) {
    const length = a.distanceTo(b),
      g = new T.CylinderGeometry(r1, r0, length, 18, Math.ceil(length / 0.35), false);
    const p = g.attributes.position,
      n = g.attributes.normal,
      rgb = [];
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    const mid = a.clone().lerp(b, 0.5),
      phase = rnd() * 9,
      v = new T.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const cap = abs(n.getY(i)) > 0.9;
      const angle = Math.atan2(v.z, v.x);
      const strip = sin(angle * 5 + phase + 0.5 * v.y) * 0.5 + 0.5 * sin(angle * 11 + 1.3 * v.y);
      if (!cap) {
        const k = 1 + 0.035 * strip + 0.03 * sin(1.7 * v.y + phase);
        v.x *= k;
        v.z *= k;
      }
      v.applyQuaternion(q);
      const up = cap ? 0 : v.y / r0;
      v.add(mid);
      p.setXYZ(i, v.x, v.y, v.z);
      if (cap && sawn) c.copy(cut).multiplyScalar(0.85 + 0.2 * sin(9 * angle));
      else {
        const d = abs(v.x - line(-v.z));
        c.copy(bark)
          .lerp(grey, 0.4 + 0.4 * strip)
          .lerp(moss, 0.75 * Math.max(0, up) * Math.min(1, Math.max(0, (d - 1.9) / 1.4)));
        // Tyres have scuffed the bark off two bands of the big logs.
        const scuff = Math.exp(-(((d - 0.8) / 0.4) ** 2)) * Math.max(0, up);
        c.lerp(worn, 0.8 * scuff).multiplyScalar(0.86 + 0.16 * strip);
      }
      rgb.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.computeVertexNormals();
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), (uv.getY(i) * length) / 2.4);
    parts.push(g);
  }
  for (const { a, b, r, root } of logs) {
    trunk(a, b, r, r);
    if (!root) continue;
    // Torn roots stand up at one end, out in the ferns.
    const [end, inside] = root > 0 ? [b, a] : [a, b];
    const dir = end.clone().sub(inside).normalize();
    for (let i = 0; i < 13; i++) {
      const t = (i / 13) * 2 * PI + rnd() * 0.4,
        reach = 0.8 + 0.8 * rnd();
      const side = new T.Vector3(0, 1, 0).cross(dir).normalize();
      const tip = end
        .clone()
        .addScaledVector(dir, 0.1 + 0.6 * rnd())
        .addScaledVector(side, cos(t) * reach)
        .add(new T.Vector3(0, sin(t) * reach, 0));
      trunk(end.clone().addScaledVector(dir, -0.25), tip, 0.17, 0.035, false);
    }
  }
  const mesh = new T.Mesh(mergeGeometries(parts), new T.MeshLambertMaterial({ vertexColors: true, map }));
  mesh.name = 'fallen logs';
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  obstacles.push(...solids(logs));
}
