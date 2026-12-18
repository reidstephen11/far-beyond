import * as T from 'three';

// Draw the landscape first, then mark only the visible pixels of our own
// truck and trailer. The depth test keeps the mark off intervening rocks.
// Draw plants last, skipping the marked pixels. No radius around the camera,
// no extra scene pass, and no holes through the gaps between the wheels.
export function markVehicle(root) {
  root.traverse((part) => {
    if (!part.isMesh) return;
    part.renderOrder = 1;
    for (const material of [part.material].flat()) {
      if (material.transparent || !material.depthWrite) continue;
      material.stencilWrite = true;
      material.stencilRef = 1;
      material.stencilZPass = T.ReplaceStencilOp;
    }
  });
}

export function tyreView(scene) {
  const plants = new Set(['bark', 'canopy', 'bank leaves', 'grass', 'fern', 'sedge']);
  const materials = new Set();
  scene.traverse((mesh) => {
    if (!plants.has(mesh.material?.name)) return;
    mesh.renderOrder = 2;
    materials.add(mesh.material);
  });
  for (const material of materials) {
    material.stencilFunc = T.NotEqualStencilFunc;
    material.stencilRef = 1;
    // All three stencil operations stay Keep. Plants never mark other plants.
  }
  return (c, preset) => {
    const outside = preset !== 'cockpit' && c.phase !== 'finished';
    for (const material of materials) material.stencilWrite = outside;
  };
}
