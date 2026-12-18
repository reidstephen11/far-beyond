// Run with vite-node. Look at the right bank from Stone Bend, near 75 m.
import assert from 'node:assert/strict';
import * as T from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { outcrop } from '../crossing/rockForms.js';

globalThis.location = { pathname: '/', search: '?track=glasshouse' };
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const { world } = await import('../crossing/world.js');
const { ground, road } = await import('../crossing/drive.js');
const { obstacles } = world(new T.Scene());
const ledge = obstacles.find((o) => o.id === 'cut-0' && Math.abs(o.s - 77.6) < 3);
assert.ok(ledge);
const original = ledge.vertices.slice();
const points = [];
for (let i = 0; i < original.length; i += 3) points.push(new T.Vector3().fromArray(original, i));
const solid = new T.Mesh(new ConvexGeometry(points));
const visible = new T.Mesh(outcrop(ledge));
assert.deepEqual(ledge.vertices, original);
assert.deepEqual(visible.geometry.attributes.position.array, outcrop(ledge).attributes.position.array);

const camera = new T.PerspectiveCamera(54, 16 / 9, 0.046, 440);
const x = road(74.7) - 1;
camera.position.set(x, ground(x, 74.7) + 1.2, -74.7);
camera.lookAt(road(78.4) + 2.7, ground(road(78.4), 78.4) + 0.78, -78.4);
camera.updateMatrixWorld();
function hits(mesh, x, y) {
  const ray = new T.Raycaster();
  ray.setFromCamera(new T.Vector2(x / 480 - 1, 1 - y / 270), camera);
  return ray.intersectObject(mesh).length > 0;
}
// The square tip below the tree is worn away. The ledge below is intact.
assert.ok(hits(solid, 702, 214));
assert.ok(!hits(visible, 702, 214));
assert.ok(hits(visible, 650, 270));
console.log('Stone Bend: rounded tip, ledge intact, source points unchanged.');
