import * as T from 'three';

// The base is buried in the ground or the previous limb. Close the tip
// with the existing rim so we can spend the saved detail on the leaves.
export function branchShape(taper) {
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
    if (tip) p.setY(i, 0.5 + 0.027 * z + 0.014 * Math.cos(i * Math.PI * 0.75));
    p.setX(i, x * r + (tip ? 0.12 : 0));
    p.setZ(i, z * r - (tip ? 0.08 : 0));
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
