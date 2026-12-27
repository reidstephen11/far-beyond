import * as T from 'three';
import { stream } from './fracture.js';

// The base is buried in the ground or the previous limb. Close the tip
// with the existing rim so we can spend the saved detail on the leaves.
// `straight` keeps the tip centred, for trunks built from several lengths end to end.
export function branchShape(taper, straight = false) {
  const wood = new T.CylinderGeometry(taper, 1, 1, 8, 1, true);
  const faces = [...wood.index.array];
  for (let i = 1; i < 7; i++) faces.push(0, i, i + 1);
  wood.setIndex(faces);
  // Slightly uneven girth and an off-centre tip soften the straight poles.
  const p = wood.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const r = 1 + 0.08 * Math.sin(3 * Math.atan2(x, z));
    const tip = p.getY(i) > 0;
    if (tip && !straight) p.setY(i, 0.5 + 0.027 * z + 0.014 * Math.cos(i * Math.PI * 0.75));
    p.setX(i, x * r + (tip && !straight ? 0.12 : 0));
    p.setZ(i, z * r - (tip && !straight ? 0.08 : 0));
  }
  return wood;
}

// A spray of leaves rises along its spine and bends down at the tips. Unequal
// depths keep its edge from reading as a straight cut from below or beside it.
export function leafSpray() {
  const shape = new T.BufferGeometry();
  const positions = [
    [0, 0, 0],
    [-0.52, 0.26, -0.18],
    [-0.1, 0.54, 0.07],
    [0.49, 0.4, -0.12],
    [0.52, -0.31, -0.26],
    [0.08, -0.54, -0.07],
    [-0.48, -0.39, -0.22],
  ];
  shape.setAttribute('position', new T.Float32BufferAttribute(positions.flat(), 3));
  shape.setAttribute(
    'uv',
    new T.Float32BufferAttribute([0.5, 0.5, 0, 0.84, 0.44, 1, 1, 0.86, 1, 0.14, 0.55, 0, 0, 0.14], 2),
  );
  shape.setIndex([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 5, 4, 0, 6, 5, 0, 1, 6]);
  shape.computeVertexNormals();
  return shape;
}

/** A clump of fine grass. Each blade rises, then bends over. Phones and the TV get fewer, straighter blades. */
export function grassTuft(
  light = globalThis.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches,
) {
  const rand = stream(2291),
    position = [],
    normal = [],
    colour = [],
    index = [];
  const point = (x, y, z, out, tone) => {
    position.push(x, y, z);
    // Lit from above like the ground it grows from, so a clump doesn't flicker between light and dark blades.
    const n = new T.Vector3(out[0] * 0.45, 1, out[1] * 0.45).normalize();
    normal.push(n.x, n.y, n.z);
    colour.push(...tone);
  };
  const FOOT = [0.3, 0.29, 0.17],
    MIDDLE = [0.72, 0.74, 0.55],
    TIP = [1.12, 1.06, 0.84];
  for (let i = 0; i < (light ? 15 : 22); i++) {
    const a = rand() * 2 * Math.PI,
      r = 0.2 * Math.sqrt(rand()),
      out = [Math.cos(a), Math.sin(a)],
      high = 0.3 + 0.48 * rand(),
      lean = 0.1 + 0.3 * rand(),
      w = (light ? 0.015 : 0.009) + 0.007 * rand();
    const turn = a + 1.5 * (rand() - 0.5),
      wide = [-Math.sin(turn) * w, Math.cos(turn) * w];
    const at = (t) => [
      out[0] * (r + lean * t * t),
      high * (t - 0.22 * t * t * t),
      out[1] * (r + lean * t * t),
    ];
    const foot = at(0),
      bend = at(0.55),
      tip = at(1);
    const edge = (p, k, y = 0) => [p[0] + wide[0] * k, p[1] + y, p[2] + wide[1] * k];
    const first = position.length / 3;
    point(...edge(foot, -1), out, FOOT);
    point(...edge(foot, 1), out, FOOT);
    if (light) {
      point(...tip, out, TIP);
      index.push(first, first + 1, first + 2);
    } else {
      point(...edge(bend, 0.8), out, MIDDLE);
      point(...edge(bend, -0.8), out, MIDDLE);
      point(...tip, out, TIP);
      for (const k of [0, 1, 2, 0, 2, 3, 3, 2, 4]) index.push(first + k);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  // Single-triangle blades stand in for the curved ones further off (tvScenery.js).
  if (!light) g.userData.simple = grassTuft(true);
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
  return g;
}

/** A rounded bush of small sprays, lit as one solid shape. About one metre across. */
export function bushClump(
  count = globalThis.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches ? 15 : 28,
) {
  const rand = stream(3307);
  const position = [],
    normal = [],
    uv = [],
    colour = [],
    index = [];
  for (let i = 0; i < count; i++) {
    // Spread evenly over the top of a dome.
    const a = i * 2.39996 + rand() * 0.4,
      high = 0.98 - (1.15 * (i + 0.5)) / count,
      flat = Math.sqrt(Math.max(0, 1 - high * high));
    const out = new T.Vector3(Math.cos(a) * flat, high, Math.sin(a) * flat);
    const middle = out.clone().multiplyScalar(0.48 - 0.8 / Math.sqrt(count) + 0.06 * rand());
    // Each spray leans back against the dome, with its tips hanging a little.
    const across = new T.Vector3(-Math.sin(a), 0.5 * (rand() - 0.5), Math.cos(a)).normalize();
    const face = out
      .clone()
      .add(new T.Vector3(rand() - 0.5, 0.5 * rand(), rand() - 0.5))
      .normalize();
    const rise = face.cross(across).normalize();
    const size = (0.8 + 0.24 * rand()) / Math.sqrt(count),
      first = position.length / 3;
    for (const [u, v] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const p = middle
        .clone()
        .addScaledVector(across, u * size)
        .addScaledVector(rise, v * size);
      position.push(...p);
      const n = p
        .clone()
        .multiplyScalar(1.6)
        .add(out)
        .add(new T.Vector3(0, 0.35, 0))
        .normalize();
      normal.push(...n);
      uv.push((u + 1) / 2, (v + 1) / 2);
      // Shade gathers low down and between the sprays.
      const shade = 0.5 + 0.62 * Math.min(1, Math.max(0, 0.45 + p.y * 1.5)) + 0.16 * (rand() - 0.5);
      colour.push(shade, shade, shade * 0.96);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3));
  g.setIndex(index);
  return g;
}
