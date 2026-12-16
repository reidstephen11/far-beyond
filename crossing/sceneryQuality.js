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

// Capture just the landscape, before any trucks, boards or other drivers are added.
// Wire Ridge, Glasshouse and Coffs Harbour have the continuous road grid used by tvScenery.
export function sceneryQuality(scene, renderer, continuous) {
  const shadow = scene.children.find((o) => o.isDirectionalLight).shadow;
  const original = shadow.mapSize.clone();
  const fixedSun = continuous && !scene.getObjectByName('ford terrain').userData.wide;
  const plants = continuous ? null : foliage(scene);
  const water = scene.getObjectByName('Blackwater');
  let landscape = continuous ? scene.children.slice() : null;
  let patches = null;
  let low = false;
  return {
    set(value) {
      if (value === low) return;
      low = value;
      plants?.(low);
      if (water) water.userData.lowDetail = low;
      if (low && landscape) {
        patches = tvScenery(scene, landscape);
        landscape = null;
      }
      shadow.mapSize.copy(original);
      if (low) shadow.mapSize.setScalar(Math.min(1024, original.x, original.y));
      // A cached shadow keeps its original allocation until the target is released.
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
    },
    update(camera) {
      // Wire Ridge bakes shadows once for the whole course, including distant trees.
      const baking = fixedSun && renderer.shadowMap.needsUpdate;
      patches?.(camera, low && !baking);
    },
  };
}
