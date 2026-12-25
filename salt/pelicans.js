// Pelicans on the island and out on the open water. They leave when a truck comes close.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream as seeded } from '../crossing/fracture.js';

const { PI, atan2, cos, hypot, max, min, sin } = Math;
const paint = (g, hex) => {
  g = g.index ? g.toNonIndexed() : g;
  g.deleteAttribute('uv');
  const c = new T.Color(hex),
    n = g.attributes.position.count,
    list = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) c.toArray(list, 3 * i);
  g.setAttribute('color', new T.BufferAttribute(list, 3));
  return g;
};
/** One bird facing -z, feet at zero. */
function shapes() {
  const white = 0xf3efe8,
    pink = 0xe9a58a,
    black = 0x1f1c1c;
  const neck = new T.TubeGeometry(
    new T.CatmullRomCurve3([
      new T.Vector3(0, 0.52, -0.32),
      new T.Vector3(0, 0.66, -0.52),
      new T.Vector3(0, 0.88, -0.45),
      new T.Vector3(0, 1.06, -0.5),
    ]),
    10,
    0.062,
    7,
  );
  const body = mergeGeometries([
    paint(new T.SphereGeometry(0.3, 14, 10).scale(0.82, 0.72, 1.5).translate(0, 0.48, 0), white),
    paint(
      new T.ConeGeometry(0.15, 0.32, 8)
        .rotateX(PI / 2)
        .scale(1.2, 0.5, 1)
        .translate(0, 0.5, 0.52),
      black,
    ),
    // Folded wings lie along the back, black where they cross over the tail.
    ...[-1, 1].flatMap((side) => [
      paint(
        new T.SphereGeometry(0.24, 10, 8).scale(0.32, 0.6, 1.35).translate(side * 0.19, 0.54, 0.1),
        0xe6e1d8,
      ),
      paint(
        new T.SphereGeometry(0.17, 10, 8).scale(0.34, 0.5, 1.6).translate(side * 0.15, 0.55, 0.34),
        black,
      ),
    ]),
    paint(neck, white),
    paint(new T.SphereGeometry(0.1, 10, 8).scale(0.85, 0.9, 1.2).translate(0, 1.08, -0.54), white),
    paint(
      new T.ConeGeometry(0.075, 0.5, 8)
        .rotateX(-PI / 2)
        .scale(0.75, 1, 1)
        .translate(0, 1.02, -0.86),
      pink,
    ),
    paint(new T.CylinderGeometry(0.022, 0.026, 0.3, 5).translate(-0.1, 0.14, 0.02), 0x5c5a5e),
    paint(new T.CylinderGeometry(0.022, 0.026, 0.3, 5).translate(0.1, 0.14, 0.02), 0x5c5a5e),
  ]);
  // One open wing, hinged at the shoulder. It only shows in flight.
  const wing = mergeGeometries([
    paint(new T.BoxGeometry(0.7, 0.035, 0.42, 3, 1, 1).translate(0.35, 0, 0), white),
    paint(new T.BoxGeometry(0.62, 0.03, 0.36, 3, 1, 1).translate(1, 0, 0.05), black),
  ]);
  return { body, wing };
}

export function flock(scene, land, waterAt) {
  const rnd = seeded(818),
    birds = [];
  const add = (x, s) => {
    const y = land.height(x, s),
      level = waterAt(x, s),
      afloat = level !== null && level - y > 0.12;
    if (!afloat && level !== null && level > y - 0.03) return;
    birds.push({
      x,
      s,
      y: afloat ? level - 0.29 : y,
      afloat,
      yaw: rnd() * 6.283,
      size: 0.92 + 0.2 * rnd(),
      up: 0,
      phase: rnd() * 6,
    });
  };
  for (let i = 0; i < 40 && birds.length < 13; i++) {
    const a = rnd() * 6.283,
      d = rnd() ** 0.5;
    const x = -160 + 12 * d * cos(a),
      s = 77 + 8 * d * sin(a);
    if (hypot(x + 158, s - 73) > 4.2 && birds.every((b) => hypot(b.x - x, b.s - s) > 1.3)) add(x, s);
  }
  const ashore = birds.length;
  for (let i = 0; i < 400 && birds.length < ashore + 24; i++) {
    const x = -196 - 90 * rnd() ** 1.5,
      s = 40 + 90 * rnd();
    if (land.height(x, s) < -0.12 && birds.every((b) => hypot(b.x - x, b.s - s) > 2)) add(x, s);
  }
  const { body, wing } = shapes(),
    skin = new T.MeshLambertMaterial({ vertexColors: true });
  const bodies = new T.InstancedMesh(body, skin, birds.length),
    wings = new T.InstancedMesh(wing, skin, birds.length * 2);
  for (const mesh of [bodies, wings]) {
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
  const m = new T.Matrix4(),
    part = new T.Matrix4(),
    q = new T.Quaternion(),
    e = new T.Euler();
  let last = 0,
    drawn = false;
  return (time, c) => {
    const dt = min(0.1, max(0, time - last));
    last = time;
    // They are too small to see from the rest of the map.
    const seen = hypot(c.x + 180, c.s - 75) < 230;
    bodies.visible = wings.visible = seen;
    if (!seen && drawn) return;
    drawn = true;
    birds.forEach((b, i) => {
      if (!b.up && hypot(c.x - b.x, c.s - b.s) < 19 + 5 * sin(b.phase)) {
        // Away from the truck, and out over the water.
        const a = atan2(b.x - c.x - 25, b.s - c.s);
        b.up = 0.001;
        b.yaw = a;
      }
      if (b.up) b.up += dt;
      const gone = b.up,
        fast = min(1, gone / 2.2);
      const far = 11 * max(0, gone - 0.4) * fast,
        flap = gone ? sin(gone * 9 + b.phase) * (gone > 6 ? 0.25 : 0.7) : 0;
      const size = gone > 34 ? 0 : b.size;
      const sway = b.afloat && !gone ? 0.02 * sin(time * 1.3 + b.phase) : 0;
      e.set(gone ? -0.12 * fast : 0, -b.yaw + (gone ? 0 : 0.25 * sin(time * 0.23 + b.phase)), 0, 'YXZ');
      m.compose(
        new T.Vector3(
          b.x + far * sin(b.yaw),
          b.y + sway + 1.35 * max(0, gone - 0.25) * fast,
          -(b.s + far * cos(b.yaw)),
        ),
        q.setFromEuler(e),
        new T.Vector3(size, size, size),
      );
      bodies.setMatrixAt(i, m);
      for (const side of [0, 1]) {
        const open = fast;
        e.set(0, side ? PI : 0, 0.1 + flap * open, 'YXZ');
        part.compose(
          new T.Vector3((side ? -1 : 1) * 0.2, 0.6, -0.12),
          q.setFromEuler(e),
          new T.Vector3(open, open, open),
        );
        wings.setMatrixAt(2 * i + side, part.premultiply(m));
      }
    });
    bodies.instanceMatrix.needsUpdate = wings.instanceMatrix.needsUpdate = true;
  };
}
