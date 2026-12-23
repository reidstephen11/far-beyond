import { Uint16BufferAttribute } from 'three';
import { tvScenery } from './tvScenery.js';

// Tasmania and Fraser Island share these plants. Retain every plant, including
// its wind and wheel movement. Draw fewer blades per tuft and bends per frond.
function foliage(scene) {
  const tufts = new Set();
  const fronds = new Map();
  scene.traverse((mesh) => {
    if (!mesh.isInstancedMesh) return;
    const g = mesh.geometry;
    if (mesh.material.name === 'sedge') tufts.add(g);
    if (mesh.material.name !== 'fern' || fronds.has(g)) return;
    const { widthSegments: width, heightSegments: height } = g.parameters;
    const indices = [];
    for (let row = 0; row < height; row += 2) {
      for (let col = 0; col < width; col++) {
        const a = row * (width + 1) + col;
        const b = Math.min(height, row + 2) * (width + 1) + col;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    fronds.set(g, [g.index, new Uint16BufferAttribute(indices, 1)]);
  });
  return (low) => {
    for (const g of tufts) g.setDrawRange(0, low ? 14 * 3 : Infinity);
    for (const [g, [full, sparse]] of fronds) g.setIndex(low ? sparse : full);
  };
}

// In the full picture, trunks, leaves and road beyond this many metres use simpler shapes. They are
// too small on the screen there to tell apart.
const FAR = 120;

// Capture just the landscape, before any trucks, boards or other drivers are added.
// On the long forest tracks, phones also limit distant detail in Auto. Keep
// the normal shadow resolution and the original road under the wheels.
// `divide` splits it in the full picture too, which skips whatever the camera can't see.
export function sceneryQuality(scene, renderer, continuous, limitDistance = false, divide = false) {
  const shadow = scene.children.find((o) => o.isDirectionalLight).shadow;
  const original = shadow.mapSize.clone();
  const fixedSun = continuous && !scene.getObjectByName('ford terrain').userData.wide;
  const plants = continuous ? null : foliage(scene);
  const water = scene.getObjectByName('Blackwater');
  let landscape = continuous ? scene.children.slice() : null;
  let patches = null;
  let low = false;
  return {
    set(value, slow = false) {
      // The islands already draw the forest in sections. Ease the work on
      // fronds and reflections without reallocating shadows during a drive.
      plants?.(value || slow);
      if (water) water.userData.lowDetail = value || slow;
      if (value === low) return;
      low = value;
      shadow.mapSize.copy(original);
      if (low) shadow.mapSize.setScalar(Math.min(1024, original.x, original.y));
      // A cached shadow keeps its original allocation until the target is released.
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
    },
    update(camera) {
      // Wait for the loading-time reflection and vehicle shadow setup to
      // finish with the original meshes. Split the saved landscape only once.
      const reduced = limitDistance || low;
      if ((reduced || divide) && landscape) {
        patches = tvScenery(scene, landscape);
        landscape = null;
      }
      // Wire Ridge bakes shadows once for the whole course, including distant trees.
      const baking = fixedSun && renderer.shadowMap.needsUpdate;
      if (baking) patches?.(camera, false);
      else if (reduced) patches?.(camera);
      else patches?.(camera, false, divide ? FAR : undefined);
    },
  };
}
