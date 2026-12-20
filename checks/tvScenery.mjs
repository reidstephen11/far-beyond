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
  const [before, near, after] = scene.children
    .filter((m) => m.visible && m.material === road.material)
    .map((m) => m.geometry);
  assert.equal(near.index, road.geometry.index);
  const camera = new T.PerspectiveCamera();
  for (let j = 0; j <= rows; j++) {
    const z = road.geometry.attributes.position.getZ(j * 4);
    camera.position.z = z;
    update(camera);
    let last;
    for (const g of [before, near, after]) {
      assert.equal(g.attributes.position, road.geometry.attributes.position);
      const { start, count } = g.drawRange;
      assert.ok(start >= 0 && count >= 0 && start + count <= g.index.count);
      if (!count) continue;
      const first = g.index.getX(start);
      if (last !== undefined) assert.equal(first, last - 3);
      last = g.index.getX(start + count - 2);
      if (g === near) {
        assert.ok(first === 0 || g.attributes.position.getZ(first) <= z - 46 + 1e-4);
        assert.ok(
          last === g.attributes.position.count - 1 || g.attributes.position.getZ(last) >= z + 46 - 1e-4,
        );
      }
    }
  }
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
