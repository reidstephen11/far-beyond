import * as T from 'three';
import { ground as trackGround } from './drive.js';
import { stream } from './fracture.js';

/**
 * The flared foot of each tree and the roots that run out from it, as smooth meshes.
 * `trees` need x, s, foot, knee and girth (the trunk's radius at its foot). `clear(x, s)` is false
 * on the track itself, where a root has to stop. `strands` are loose roots: a list of points and a radius.
 * `ground` is the height of the ground as drawn, where that differs from the height the wheels feel.
 */
export function treeRoots(trees, bark, clear, strands = [], ground = trackGround) {
  const material = new T.MeshLambertMaterial({ name: 'roots', map: bark, vertexColors: true });
  const meshes = [],
    lengths = new Map();
  // One mesh for each length of the track, so the camera can skip those behind it.
  const at = (s) => {
    const key = Math.floor(s / 45);
    if (!lengths.has(key)) lengths.set(key, [[], []]);
    return lengths.get(key);
  };
  for (const tree of trees) at(tree.s)[0].push(tree);
  for (const strand of strands) at(-strand.points[0].z)[1].push(strand);
  for (const [key, [near, loose]] of lengths)
    meshes.push(rootMesh(near, material, clear, loose, 9043 + key, ground));
  return meshes;
}
/** The feet and roots of one group of trees. See treeRoots. */
export function rootMesh(trees, material, clear, strands = [], seed = 1, ground = trackGround) {
  const light = globalThis.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches;
  const rand = stream(seed),
    sides = light ? 5 : 7;
  const position = [],
    colour = [],
    uv = [],
    index = [],
    // Every second ring, with fewer sides, for roots a few dots thick on a computer (crossing/tvScenery.js).
    simple = light ? null : [];
  const normal = new T.Vector3(),
    across = new T.Vector3(),
    along = new T.Vector3(),
    up = new T.Vector3(0, 1, 0);
  const vertex = (x, y, z, u, v, shade) => {
    position.push(x, y, z);
    uv.push(u, v);
    colour.push(shade.r, shade.g, shade.b);
  };
  // Join two neighbouring rings of `n` sides.
  const join = (first, n) => {
    for (let i = 0; i < n; i++) {
      const a = first + i,
        b = a + n + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  };
  // The same surface with every second ring and side. `row` counts rings from 0 to `last`.
  const thin = (first, n, row, last) => {
    if (!simple || row % 2) return;
    const down = Math.min(2, last - row) * (n + 1);
    for (let i = 0; i < n; i += 2) {
      const a = first + i,
        next = Math.min(2, n - i);
      simple.push(a, a + next, a + down, a + down, a + next, a + down + next);
    }
  };
  const shade = new T.Color();
  function tube(points, radius, tint, steps) {
    const curve = new T.CatmullRomCurve3(points);
    const long = curve.getLength(),
      start = rand();
    for (let j = 0; j <= steps; j++) {
      const t = j / steps,
        p = curve.getPoint(t);
      curve.getTangent(t, along);
      across.crossVectors(up, along).normalize();
      normal.crossVectors(along, across);
      const r = radius(t);
      if (j < steps) {
        join(position.length / 3, sides);
        thin(position.length / 3, sides, j, steps);
      }
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * 2 * Math.PI,
          // Taller than wide, like a root that has grown down under load.
          x = Math.cos(a) * r * 0.86,
          y = Math.sin(a) * r * 1.12;
        // Soil and shade darken the lower side.
        shade.copy(tint).multiplyScalar(0.62 + 0.38 * Math.max(0, Math.sin(a)));
        vertex(
          p.x + across.x * x + normal.x * y,
          p.y + normal.y * y,
          p.z + across.z * x + normal.z * y,
          i / sides,
          start + t * long * 0.62,
          shade,
        );
      }
    }
  }
  for (const tree of trees) {
    const { x, s, foot, knee, girth } = tree;
    const tint = (tree.bark ?? new T.Color(0xa08a70)).clone();
    const count = 4 + Math.floor(rand() * 3),
      turn = rand() * 6;
    const arms = [];
    for (let j = 0; j < count; j++) {
      const a = turn + ((j + 0.55 * (rand() - 0.5)) / count) * 2 * Math.PI;
      let long = girth * (3.2 + 4.6 * rand());
      // Stop at the track, and never climb a bank.
      const stops = (u, v) => !clear(u, v) || ground(u, v) - ground(x, s) > 0.4 * long;
      while (long > 0 && stops(x + Math.cos(a) * long, s + Math.sin(a) * long)) long -= 0.15;
      arms.push({ a, long, thick: 0.8 + 0.4 * rand() });
    }
    // The foot swells towards each root, then draws in to the trunk.
    const around = light ? 10 : 18,
      rings = light ? 3 : 6,
      high = girth * 4.2;
    const base = ground(x, s);
    for (let j = 0; j <= rings; j++) {
      const t = j / rings,
        level = base + high * t;
      const up = T.MathUtils.clamp((level - foot.y) / (knee.y - foot.y), 0, 1);
      const cx = foot.x + (knee.x - foot.x) * up,
        cz = foot.z + (knee.z - foot.z) * up;
      // Slightly inside the trunk at the top, so the two run together.
      const trunk = girth * (1.1 - 0.38 * up) * (1.04 - 0.16 * t * t);
      if (j < rings) {
        join(position.length / 3, around);
        thin(position.length / 3, around, j, rings);
      }
      for (let i = 0; i <= around; i++) {
        const a = -((i % around) / around) * 2 * Math.PI;
        let swell = 0;
        for (const arm of arms)
          if (arm.long > girth) swell = Math.max(swell, Math.max(0, Math.cos(a + arm.a)) ** 5 * arm.thick);
        const r = trunk + girth * (0.2 + 0.85 * swell) * (1 - t) ** 2.4;
        shade.copy(tint).multiplyScalar(0.6 + 0.4 * Math.min(1, t * 1.6) + 0.1 * swell);
        // A distance along z runs the opposite way to s.
        const vx = cx + Math.cos(a) * r,
          vz = cz + Math.sin(a) * r;
        // On a bank the lower side reaches further down.
        const y = level - (0.2 + Math.max(0, base - ground(vx, -vz))) * (1 - t) ** 2;
        vertex(vx, y, vz, (i / around) * 3, y * 0.62 + x, shade);
      }
    }
    for (const { a, long, thick } of arms) {
      if (long < girth * 1.6) continue;
      const wide = girth * 0.46 * thick,
        bend = 0.5 * (rand() - 0.5),
        points = [];
      for (let j = 0; j <= 5; j++) {
        const t = j / 5,
          b = a + bend * t + 0.16 * Math.sin(j * 1.9 + s),
          d = girth * 0.5 + (long - girth * 0.5) * t;
        const u = x + Math.cos(b) * d,
          v = s + Math.sin(b) * d;
        // Leaves the trunk above the ground, lies half buried, then goes under.
        const lift = girth * 0.75 * (1 - t) ** 3 + wide * (0.18 - 0.9 * t * t) + 0.05 * Math.sin(j * 2.3 + x);
        points.push(new T.Vector3(u, ground(u, v) + lift, -v));
      }
      tube(points, (t) => wide * (1 - 0.8 * t) + 0.012, tint, light ? 5 : 11);
    }
  }
  for (const { points, r, tint } of strands)
    tube(points, (t) => r * (1 - 0.82 * t) + 0.006, tint, light ? 6 : 12);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, material);
  mesh.castShadow = mesh.receiveShadow = true;
  if (simple) Object.assign(mesh.userData, { simple, from: 40, section: 18 });
  return mesh;
}
