import assert from 'node:assert/strict';
import * as T from 'three';
import { tvScenery } from '../crossing/tvScenery.js';
import { farLand } from '../crossing/farLand.js';
import { branchShape, leafSpray } from '../crossing/treeShapes.js';

/** Whether a length of road draws the triangles that the tyres roll on. */
const whole = (g, road) => g.index.array.buffer === road.geometry.index.array.buffer;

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
        assert.ok(whole(g, road) || to <= z - near + 1e-3 || from >= z + near - 1e-3);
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
  // Columns 8 cm apart, and a metre apart past the 120th.
  const across = (i) => Math.min(i, 120) * 0.08 + Math.max(0, i - 120),
    width = across(cols);
  for (let i = 0; i < road.geometry.attributes.position.count; i++)
    road.geometry.attributes.position.setX(i, across(i % (cols + 1)));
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
      if (g.boundingSphere.center.distanceTo(camera.position) < 10) assert.ok(whole(g, road));
    }
    assert.ok(Math.abs(area - width * rows * 0.08) < 0.01);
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
  // Every second narrow column goes at a distance. The wide ones all stay, so far ridges keep their shape.
  camera.position.z = -60;
  update(camera);
  for (const { geometry: g } of lengths) {
    if (whole(g, road)) continue;
    const inner = new Set();
    for (const i of g.index.array) {
      const row = Math.floor(i / (cols + 1));
      if (row === Math.floor(g.index.getX(0) / (cols + 1)) + 4) inner.add(i % (cols + 1));
    }
    assert.ok(!inner.has(41) && inner.has(121) && inner.has(141));
  }
  console.log('Sandstone lengths meet without gaps at all three levels of detail.');
}

// On fine ground the middle distance is simpler too, except where tyres have dug into it.
{
  const scene = new T.Scene();
  const road = new T.Mesh(new T.PlaneGeometry(1.5, 200, 6, 1000).rotateX(-Math.PI / 2));
  road.name = 'ford terrain';
  road.userData.fine = [0, 6];
  scene.add(road);
  const update = tvScenery(scene),
    camera = new T.PerspectiveCamera(),
    lengths = scene.children.filter((m) => m !== road);
  const at = (z) => lengths.find((m) => Math.abs(m.geometry.boundingSphere.center.z - z) <= 3.2),
    full = (z) => whole(at(z).geometry, road);
  update(camera);
  assert.ok(full(0) && full(-14) && !full(-30) && !full(30));
  // Row 350 of 1000 is 30 m behind.
  const part = at(-30),
    triangle = 350 * 6 * 2;
  road.userData.dig(triangle, true);
  update(camera);
  assert.ok(full(-30) && !full(30));
  // Only that triangle goes to the graphics chip again.
  const { index } = part.geometry,
    [range] = index.updateRanges;
  assert.ok(index.version === 1 && index.updateRanges.length === 1 && range.count === 3);
  assert.deepEqual(
    [...index.array.slice(range.start, range.start + 3)],
    [...road.geometry.index.array.slice(3 * triangle, 3 * triangle + 3)],
  );
  camera.position.z = 60;
  update(camera);
  assert.ok(!full(-30));
}

// Far land splits without a gap, in every second point for the TV, and stays whole on phones.
{
  const land = new T.Mesh(new T.PlaneGeometry(30, 20, 31, 21));
  globalThis.matchMedia = () => ({ matches: true });
  assert.deepEqual(farLand(land, 4, 3), [land]);
  delete globalThis.matchMedia;
  const p = land.geometry.attributes.position,
    [a, b, c] = [0, 0, 0].map(() => new T.Vector3());
  for (const tv of [undefined, {}]) {
    globalThis.tvConvoy = tv;
    const parts = farLand(land, 4, 3);
    let area = 0;
    for (const { geometry: g } of parts)
      for (let i = 0; i < g.index.count; i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(p, g.index.getX(i + k)));
        area += b.sub(a).cross(c.sub(a)).z / 2;
        assert.ok(g.boundingSphere.distanceToPoint(a) < 1e-4);
      }
    assert.ok(parts.length > 6 && Math.abs(area - 600) < 1e-3);
  }
  delete globalThis.tvConvoy;
  console.log('Fine ground, tyre hollows and far land checked.');
}
