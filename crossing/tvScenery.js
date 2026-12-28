import * as T from 'three';

// Static plant batches span the whole route. Give each patch its own bounds so
// Three can reject it independently for the driver's camera and the sun camera.
// Keep the transforms and materials. Only distant trees use simpler shapes,
// from a distance the caller sets.
export function tvScenery(scene, landscape = [...scene.children]) {
  const patches = [];
  const distantWood = new T.CylinderGeometry(0.62, 1, 1, 5, 1, true);
  const distantLeaves = new T.PlaneGeometry();
  for (const mesh of landscape) {
    if (
      mesh.name.startsWith('sandstone approach') ||
      mesh.name === 'forest floor' ||
      mesh.name === 'loose chips' ||
      mesh.material?.name === 'bank leaves' ||
      mesh.material?.name === 'roots'
    ) {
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
          : (mesh.geometry.userData.simple ?? null);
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
        // Blades of grass are too thin to tell apart well before the trees are.
        limit: mesh.geometry.userData.simple ? (mesh.geometry.userData.from ?? 16) : Infinity,
        range: tile.boundingSphere.radius + (forest ? 190 : 72),
      });
    }
    scene.remove(mesh);
    mesh.dispose();
  }
  const updateRoad = roadBands(scene);
  // `reduced` hides what is far away. `near` is how far full detail reaches, in metres.
  return (camera, reduced = true, near = reduced ? 44 : Infinity) => {
    updateRoad(camera.position.z, reduced, near + 2);
    for (const { tile, detail, distant, limit, range, hides, sphere } of patches) {
      const bounds = sphere ?? tile.boundingSphere;
      const distance = bounds.center.distanceTo(camera.position);
      if (distant) tile.geometry = distance > bounds.radius + Math.min(near, limit) ? distant : detail;
      tile.visible = (!reduced && !(hides && near < Infinity)) || distance < range;
    }
  };
}

// Keep all columns across the ruts. Beyond the close view, connect every
// fourth row. Both resolutions meet on exactly the same line of vertices.
// The original triangles remain in use for tyres, rocks and recovery gear.
// The road is drawn in short lengths, so those behind the camera are skipped.
const STEP = 4,
  LENGTH = 16, // Lengths of road, in groups of four rows. Half as long on fine ground.
  CLOSE = 16; // On fine ground, how far every triangle is drawn, in metres.
function roadBands(scene) {
  const road = scene.getObjectByName('ford terrain');
  const source = road.geometry;
  const { widthSegments: cols, heightSegments: rows } = source.parameters;
  const stride = cols + 1;
  const strips = Math.ceil(rows / STEP);
  const indices = new Uint32Array(strips * cols * 6);
  let k = 0;
  for (let j = 0; j < rows; j += STEP) {
    const next = Math.min(j + STEP, rows);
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
  const position = source.attributes.position;
  const size = cols * 6;
  const vertex = new T.Vector3();
  const lengths = [];
  const long = road.userData.fine ? LENGTH / 2 : LENGTH,
    close = Math.max(CLOSE, road.userData.close ?? 0);
  for (let first = 0; first < strips; first += long) {
    const last = Math.min(first + long, strips),
      from = first * STEP,
      to = Math.min(last * STEP, rows);
    const box = new T.Box3();
    for (let i = from * stride; i < (to + 1) * stride; i++)
      box.expandByPoint(vertex.fromBufferAttribute(position, i));
    const bounds = box.getBoundingSphere(new T.Sphere());
    const shape = (index, start = 0, end = index.count / size) => {
      const g = new T.BufferGeometry();
      for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
      g.setIndex(index);
      g.setDrawRange(start * size, (end - start) * size);
      g.boundingSphere = bounds;
      return g;
    };
    // Each length sends its own part of the ground's triangles, so a new wheel track updates little.
    const order = new T.BufferAttribute(source.index.array.subarray(from * size, to * size), 1);
    const full = shape(order),
      thin = road.userData.fine
        ? shape(joined(position, cols, from, to, STEP, road.userData.fine))
        : shape(sparse, first, last),
      middle = road.userData.fine
        ? shape(joined(position, cols, from, to, STEP / 2, road.userData.fine))
        : full;
    const mesh = new T.Mesh(full, road.material);
    mesh.receiveShadow = road.receiveShadow;
    mesh.castShadow = road.castShadow;
    mesh.renderOrder = road.renderOrder;
    scene.add(mesh);
    lengths.push({ mesh, full, middle, thin, first, last, from: from * size, to: to * size });
  }
  // Tyres sink into the full shape only. A length with their hollows in it keeps that shape all the way to `near`.
  road.userData.dig = (triangle, hollow) => {
    const length = lengths[Math.floor(triangle / (2 * cols * STEP * long))],
      { index } = length.full;
    index.addUpdateRange(3 * triangle - length.from, 3);
    index.needsUpdate = true;
    if (hollow) length.dug = true;
  };
  road.visible = false;
  // Both tracks store rows in increasing world Z. Find the closest shared
  // boundary without assuming constant spacing at either end of the course.
  function row(z) {
    let lo = 0,
      hi = strips;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (position.getZ(mid * STEP * stride) < z) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return (z, reduced, near) => {
    const a = row(z - near) - 1,
      b = row(z + near),
      closeA = row(z - close) - 1,
      closeB = row(z + close),
      far = row(z - 175),
      end = row(z + 175);
    // In the full picture, cover the same stretch of road that the track itself asks for.
    const { start, count } = source.drawRange;
    for (const { mesh, full, middle, thin, first, last, from, to, dug } of lengths) {
      if (last <= a || first >= b) mesh.geometry = thin;
      else mesh.geometry = near === Infinity || dug || (last > closeA && first < closeB) ? full : middle;
      // Nearest first, so the ground behind a rise is never painted.
      mesh.renderOrder = road.renderOrder - 1 / (2 + Math.abs(full.boundingSphere.center.z - z));
      mesh.visible = reduced ? last > far && first < end : to > start && from < start + count;
    }
  };
}

// The sandstone's rows and columns are 7 cm apart, a dot or less on the screen from a distance.
// Skip rows, and every second column between the `fine` pair, but keep them all along both ends
// of the length so that it meets its neighbours exactly. Columns that are far apart, as they are out
// in the bush, all stay too: without them the top of a ridge changes shape as the truck gets near.
const APART = 1; // The widest pair of columns that may become one, in metres.
function joined(position, cols, from, to, step, [left, right]) {
  const indices = [],
    stride = cols + 1;
  const pairs = new Set();
  for (let i = left; i < right && i + 2 <= cols; i += 2) {
    let wide = false;
    for (let j = from; j <= to && !wide; j++)
      wide = position.getX(i + 2 + j * stride) - position.getX(i + j * stride) > APART;
    if (!wide) pairs.add(i);
  }
  for (let j = from; j < to; j += step) {
    const next = Math.min(j + step, to);
    for (let i = 0; i < cols;) {
      const end = pairs.has(i) ? i + 2 : i + 1;
      const edge = (row) => (row === from || row === to ? 1 : end - i);
      let a = i,
        b = i;
      while (a < end || b < end) {
        const corner = a + j * stride,
          below = b + next * stride;
        if (b < end && b <= a) {
          b += edge(next);
          indices.push(corner, below, b + next * stride);
        } else {
          a += edge(j);
          indices.push(corner, below, a + j * stride);
        }
      }
      i = end;
    }
  }
  return new T.Uint32BufferAttribute(indices, 1);
}

// The stone, leaf litter and bank leaves are single meshes. Group complete
// triangles so the camera can skip whole sections without cutting a rock face.
function splitSurface(scene, mesh, patches) {
  const source = mesh.geometry;
  const p = source.attributes.position,
    order = source.index,
    // A mesh can set the length of its sections and how far they show, and list fewer triangles for a distance.
    // `hides` keeps to its reach in the full picture too.
    { section = 36, reach = mesh.castShadow ? 175 : 90, simple, from = 16, hides } = mesh.userData;
  const grouped = (count, corner) => {
    const cells = new Map();
    for (let i = 0; i < count; i += 3) {
      const a = corner(i);
      const key = Math.floor(p.getZ(a) / section);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(a, corner(i + 1), corner(i + 2));
    }
    return cells;
  };
  const shape = (indices) => {
    const g = new T.BufferGeometry();
    for (const [name, attr] of Object.entries(source.attributes)) g.setAttribute(name, attr);
    g.setIndex(indices);
    return g;
  };
  const cells = grouped((order ?? p).count, (i) => (order ? order.getX(i) : i)),
    plain = simple && grouped(simple.length, (i) => simple[i]);
  for (const [key, indices] of cells) {
    const g = shape(indices);
    const box = new T.Box3(),
      vertex = new T.Vector3();
    for (const i of indices) box.expandByPoint(vertex.fromBufferAttribute(p, i));
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const tile = new T.Mesh(g, mesh.material);
    tile.castShadow = mesh.castShadow;
    tile.receiveShadow = mesh.receiveShadow;
    scene.add(tile);
    const distant = plain?.has(key) ? shape(plain.get(key)) : null;
    if (distant) distant.boundingSphere = g.boundingSphere;
    patches.push({
      tile,
      detail: g,
      distant,
      limit: from,
      hides,
      sphere: g.boundingSphere,
      range: g.boundingSphere.radius + reach,
    });
  }
  scene.remove(mesh);
}
