import * as T from 'three';

// Static plant batches span the whole route. Give each patch its own bounds so
// Three can reject it independently for the driver's camera and the sun camera.
// Keep the transforms and materials. Only distant trees use simpler shapes.
export function tvScenery(scene, landscape = [...scene.children]) {
  const patches = [];
  const distantWood = new T.CylinderGeometry(0.62, 1, 1, 5, 1, true);
  const distantLeaves = new T.PlaneGeometry();
  for (const mesh of landscape) {
    if (mesh.name.startsWith('sandstone approach') || mesh.name === 'forest floor') {
      splitSurface(scene, mesh, patches);
      continue;
    }
    if (!mesh.isInstancedMesh || !mesh.instanceColor || !mesh.count) continue;
    // The valley crowns remain visible from the Wire Ridge lookout.
    const forest = mesh.castShadow || mesh.geometry.type === 'IcosahedronGeometry';
    const distant =
      mesh.geometry.type === 'CylinderGeometry'
        ? distantWood
        : mesh.material.name === 'canopy'
          ? distantLeaves
          : null;
    const size = forest ? 40 : 24;
    const cells = new Map();
    const m = new T.Matrix4(),
      colour = new T.Color();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const key = Math.floor(m.elements[12] / size) + ',' + Math.floor(m.elements[14] / size);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(i);
    }
    for (const indices of cells.values()) {
      const tile = new T.InstancedMesh(mesh.geometry, mesh.material, indices.length);
      tile.renderOrder = mesh.renderOrder;
      tile.castShadow = mesh.castShadow;
      tile.receiveShadow = mesh.receiveShadow;
      indices.forEach((i, j) => {
        mesh.getMatrixAt(i, m);
        mesh.getColorAt(i, colour);
        tile.setMatrixAt(j, m);
        tile.setColorAt(j, colour);
      });
      tile.computeBoundingSphere();
      scene.add(tile);
      patches.push({
        tile,
        detail: mesh.geometry,
        distant,
        range: tile.boundingSphere.radius + (forest ? 190 : 72),
      });
    }
    scene.remove(mesh);
    mesh.dispose();
  }
  const updateRoad = roadBands(scene);
  return (camera, reduced = true) => {
    updateRoad(camera.position.z, reduced);
    for (const { tile, detail, distant, range, sphere } of patches) {
      const bounds = sphere ?? tile.boundingSphere;
      const distance = bounds.center.distanceTo(camera.position);
      if (distant) tile.geometry = reduced && distance > bounds.radius + 44 ? distant : detail;
      tile.visible = !reduced || distance < range;
    }
  };
}

// Keep all columns across the ruts. Beyond the close view, connect every
// fourth row. Both resolutions meet on exactly the same line of vertices.
// The original triangles remain in use for tyres, rocks and recovery gear.
function roadBands(scene) {
  const road = scene.getObjectByName('ford terrain');
  const source = road.geometry;
  const { widthSegments: cols, heightSegments: rows } = source.parameters;
  const step = 4,
    stride = cols + 1;
  const indices = new Uint32Array(Math.ceil(rows / step) * cols * 6);
  let k = 0;
  for (let j = 0; j < rows; j += step) {
    const next = Math.min(j + step, rows);
    for (let i = 0; i < cols; i++) {
      const a = j * stride + i,
        b = next * stride + i;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = a + 1;
      indices[k++] = b;
      indices[k++] = b + 1;
      indices[k++] = a + 1;
    }
  }
  const sparse = new T.BufferAttribute(indices, 1);
  const bands = [];
  function band(index) {
    const g = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
    g.setIndex(index);
    const mesh = new T.Mesh(g, road.material);
    mesh.receiveShadow = mesh.castShadow = true;
    mesh.frustumCulled = false;
    bands.push(mesh);
    scene.add(mesh);
    return g;
  }
  const before = band(sparse),
    near = band(source.index),
    after = band(sparse);
  road.visible = false;
  // Both tracks store rows in increasing world Z. Find the closest shared
  // boundary without assuming constant spacing at either end of the course.
  function row(z) {
    let lo = 0,
      hi = Math.ceil(rows / step);
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (source.attributes.position.getZ(mid * step * stride) < z) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return (z, reduced) => {
    road.visible = !reduced;
    for (const mesh of bands) mesh.visible = reduced;
    if (!reduced) return;
    const a = Math.max(0, row(z - 46) - 1),
      b = row(z + 46);
    const first = row(z - 175),
      last = row(z + 175);
    const size = cols * 6;
    before.setDrawRange(first * size, (a - first) * size);
    near.setDrawRange(a * step * size, (Math.min(rows, b * step) - a * step) * size);
    after.setDrawRange(b * size, (last - b) * size);
  };
}

// The stone and leaf litter batches are unindexed triangles. Group complete
// triangles so the camera can skip whole sections without cutting a rock face.
function splitSurface(scene, mesh, patches) {
  const source = mesh.geometry;
  if (source.index) return;
  const p = source.attributes.position,
    cells = new Map();
  for (let i = 0; i < p.count; i += 3) {
    const key = Math.floor(p.getZ(i) / 36);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(i, i + 1, i + 2);
  }
  for (const indices of cells.values()) {
    const g = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
    g.setIndex(indices);
    const box = new T.Box3(),
      vertex = new T.Vector3();
    for (const i of indices) box.expandByPoint(vertex.fromBufferAttribute(p, i));
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const tile = new T.Mesh(g, mesh.material);
    tile.castShadow = mesh.castShadow;
    tile.receiveShadow = mesh.receiveShadow;
    scene.add(tile);
    patches.push({
      tile,
      sphere: g.boundingSphere,
      range: g.boundingSphere.radius + (mesh.castShadow ? 175 : 90),
    });
  }
  scene.remove(mesh);
}
