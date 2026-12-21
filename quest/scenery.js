import * as T from 'three';

// A forest can run the length of the course in a single draw. Group its
// branches into small patches once, then submit only the visible patches
// together. Turning your head must never cost a draw call per patch.
function forest(mesh) {
  const cells = new Map();
  const matrix = new T.Matrix4(),
    sphere = new T.Sphere(),
    bounds = new T.Box3();
  const { geometry, instanceMatrix, instanceColor } = mesh;
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    sphere.copy(geometry.boundingSphere).applyMatrix4(matrix);
    const key = Math.floor(sphere.center.x / 16) + ',' + Math.floor(sphere.center.z / 16);
    if (!cells.has(key)) cells.set(key, { indices: [], box: new T.Box3() });
    const cell = cells.get(key);
    cell.box.union(sphere.getBoundingBox(bounds));
    cell.indices.push(i);
  }
  function copy(attribute, indices) {
    const n = attribute.itemSize;
    const data = new Float32Array(n * indices.length);
    indices.forEach((index, i) => data.set(attribute.array.subarray(n * index, n * (index + 1)), n * i));
    return data;
  }
  const patches = Array.from(cells.values(), ({ indices, box }) => ({
    box,
    visible: true,
    matrices: copy(instanceMatrix, indices),
    colours: copy(instanceColor, indices),
  }));
  instanceMatrix.setUsage(T.DynamicDrawUsage);
  instanceColor.setUsage(T.DynamicDrawUsage);
  return (view, bake) => {
    let changed = false;
    for (const patch of patches) {
      const visible = bake || view.intersectsBox(patch.box);
      if (visible !== patch.visible) changed = true;
      patch.visible = visible;
    }
    if (!changed) return;
    let count = 0;
    for (const patch of patches)
      if (patch.visible) {
        instanceMatrix.array.set(patch.matrices, count * 16);
        instanceColor.array.set(patch.colours, count * 3);
        count += patch.colours.length / 3;
      }
    mesh.count = count;
    for (const attr of [instanceMatrix, instanceColor]) {
      attr.clearUpdateRanges();
      if (!count) continue;
      attr.addUpdateRange(0, count * attr.itemSize);
      attr.needsUpdate = true;
    }
  };
}

// Keep the course's own draw range (Glasshouse moves it as you drive).
// The visual copy shares the physics mesh's original vertices and indices.
function terrain(road) {
  const source = road.geometry,
    g = new T.BufferGeometry();
  for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
  g.setIndex(source.index);
  road.geometry = g;
  const { widthSegments: cols, heightSegments: rows } = source.parameters;
  const bands = [],
    point = new T.Vector3();
  for (let j = 0; j < rows; j += 48) {
    const end = Math.min(rows, j + 48);
    const box = new T.Box3();
    for (let i = j * (cols + 1); i < (end + 1) * (cols + 1); i++)
      box.expandByPoint(point.fromBufferAttribute(source.attributes.position, i));
    bands.push({ box, start: j * cols * 6, end: end * cols * 6 });
  }
  return (view) => {
    const { start, count } = source.drawRange;
    let first = Infinity,
      last = 0;
    for (const band of bands)
      if (view.intersectsBox(band.box)) {
        first = Math.min(first, band.start);
        last = band.end;
      }
    if (first >= last) return g.setDrawRange(0, 0);
    first = Math.max(first, start);
    g.setDrawRange(first, Math.max(0, Math.min(last, start + count) - first));
  };
}

export function divideScenery(scene, landscape) {
  const plants = landscape
    .filter((m) => m.isInstancedMesh && m.instanceColor && m.count > 500 && !m.frustumCulled)
    .map(forest);
  const clip = terrain(scene.getObjectByName('ford terrain'));
  const view = new T.Frustum(),
    projection = new T.Matrix4();
  // Three supplies the combined view of both eyes before building its draw
  // list. Restore every tree when baking the landscape's cached sun shadow.
  scene.onBeforeRender = (draw, scene, camera) => {
    view.setFromProjectionMatrix(
      projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    clip(view);
    for (const update of plants) update(view, draw.shadowMap.needsUpdate);
  };
}
