import assert from 'node:assert/strict';
import * as T from 'three';
import { tvScenery } from '../crossing/tvScenery.js';
import { branchShape, leafSpray } from '../crossing/treeShapes.js';

// Neither course has a whole number of four-row strips. Walk both ends and
// every transition, checking that the near road stays on the physics mesh.
for (const rows of [2170, 2750]) {
  const scene = new T.Scene();
  const road = new T.Mesh(new T.PlaneGeometry(20, rows / 5, 3, rows).rotateX(-Math.PI / 2));
  road.name = 'ford terrain';
  scene.add(road);
  const tree = new T.InstancedMesh(branchShape(0.62), new T.MeshLambertMaterial(), 2);
  const leaves = new T.InstancedMesh(leafSpray(), new T.MeshLambertMaterial({ name: 'canopy' }), 2);
  for (const mesh of [tree, leaves]) {
    mesh.castShadow = true;
    for (let i = 0; i < 2; i++) {
      mesh.setMatrixAt(i, new T.Matrix4().makeTranslation(0, 0, i * 240));
      mesh.setColorAt(i, new T.Color(0xabcdef));
    }
    scene.add(mesh);
  }
  const update = tvScenery(scene);
  const tiles = scene.children.filter((m) => m.isInstancedMesh);
  assert.equal(tiles.length, 4);
  const lengths = scene.children.filter((m) => m !== road && m.material === road.material);
  assert.ok(lengths.length > 20);
  const position = road.geometry.attributes.position;
  const camera = new T.PerspectiveCamera();
  // `limited` is Low and TV. The full picture keeps the whole road, simpler beyond 120 m.
  for (const limited of [true, false])
    for (let j = 0; j <= rows; j += 3) {
      const z = position.getZ(j * 4);
      camera.position.z = z;
      if (limited) update(camera);
      else update(camera, false, 120);
      const near = limited ? 46 : 122;
      let last;
      for (const { geometry: g, visible } of lengths) {
        if (!visible) {
          assert.ok(limited);
          continue;
        }
        assert.equal(g.attributes.position, position);
        const { start, count } = g.drawRange;
        assert.ok(start >= 0 && count > 0 && start + count <= g.index.count);
        const first = g.index.getX(start);
        if (last !== undefined) assert.equal(first, last - 3);
        last = g.index.getX(start + count - 2);
        // Anything close by keeps the triangles that the tyres roll on.
        const from = position.getZ(first),
          to = position.getZ(last);
        assert.ok(g.index === road.geometry.index || to <= z - near + 1e-3 || from >= z + near - 1e-3);
        assert.ok(g.boundingSphere.containsPoint(new T.Vector3().fromBufferAttribute(position, first)));
        assert.ok(g.boundingSphere.containsPoint(new T.Vector3().fromBufferAttribute(position, last)));
      }
      const shown = lengths.filter((m) => m.visible).map((m) => m.geometry);
      const start = shown[0].index.getX(shown[0].drawRange.start);
      assert.ok(start === 0 || position.getZ(start) <= z - (limited ? 174 : Infinity));
      assert.ok(last === position.count - 1 || position.getZ(last) >= z + (limited ? 174 : Infinity));
    }
  // The track's own limit on the road still applies in the full picture.
  road.geometry.setDrawRange(18 * 640, 18 * 640);
  update(camera, false);
  assert.ok(lengths.every((m, i) => m.visible === (i >= 10 && i < 20)));
  for (const i of [0, 1, 0]) {
    camera.position.z = i * 240;
    update(camera);
    assert.equal(tiles[i].visible, true);
    assert.equal(tiles[i].geometry, tree.geometry);
    assert.equal(tiles[1 - i].visible, false);
    assert.equal(tiles[2 + i].geometry, leaves.geometry);
    assert.equal(tiles[3 - i].geometry.index.count, 6);
    update(camera, false);
    assert.equal(tiles[3 - i].geometry, leaves.geometry);
    assert.equal(tiles[1 - i].geometry, tree.geometry);
  }
  console.log(rows, 'rows checked, shared edges intact, trees restored on return.');
}

// Hell's Gate and The Escalator skip columns as well as rows. Every length must still meet its
// neighbours, whichever detail each one uses, and cover the same ground.
{
  const scene = new T.Scene();
  const cols = 184,
    rows = 1500;
  const road = new T.Mesh(new T.PlaneGeometry(cols, rows * 0.08, cols, rows).rotateX(-Math.PI / 2));
  road.name = 'ford terrain';
  road.userData.fine = [34, 150];
  scene.add(road);
  const update = tvScenery(scene);
  const lengths = scene.children.filter((m) => m !== road && m.material === road.material);
  const camera = new T.PerspectiveCamera();
  const p = road.geometry.attributes.position;
  const counts = new Set();
  for (const z of [-60, -20, 0, 33, 60]) {
    camera.position.z = z;
    update(camera);
    const edges = new Map();
    let area = 0;
    for (const { geometry: g, visible } of lengths) {
      if (!visible) continue;
      const { start, count } = g.drawRange;
      const last = Math.min(g.index.count, start + count);
      counts.add(last - start);
      for (let i = start; i < last; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => g.index.getX(i + k));
        const up =
          (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) -
          (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a));
        assert.ok(up > 0, 'Every triangle faces up');
        area += up / 2;
        for (const [u, v] of [
          [a, b],
          [b, c],
          [c, a],
        ])
          edges.set(u + ',' + v, true);
      }
      if (g.boundingSphere.center.distanceTo(camera.position) < 10)
        assert.equal(g.index, road.geometry.index);
    }
    assert.ok(Math.abs(area - cols * rows * 0.08) < 0.01);
    for (const key of edges.keys()) {
      const [u, v] = key.split(',').map(Number);
      if (edges.has(v + ',' + u)) continue;
      const outside =
        [u, v].every((i) => i % (cols + 1) === 0) ||
        [u, v].every((i) => i % (cols + 1) === cols) ||
        [u, v].every((i) => i <= cols) ||
        [u, v].every((i) => i >= rows * (cols + 1));
      assert.ok(outside, 'No gaps between lengths');
    }
  }
  assert.ok(counts.size >= 3);
  console.log('Sandstone lengths meet without gaps at all three levels of detail.');
}
