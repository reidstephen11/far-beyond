import { EqualDepth, InstancedMesh } from 'three';

// Leaves overlap many times over in a forest, and lighting each one is slow on the TV. Draw their
// depth first without any lighting. The lit pass then keeps only the leaf in front at each point,
// so the picture stays the same. Call this after everything else that changes the materials.
export function depthFirst(scene, names) {
  const depths = new Map();
  function depthOf(material) {
    if (depths.has(material)) return depths.get(material);
    const depth = material.clone();
    const compile = material.onBeforeCompile,
      key = material.customProgramCacheKey();
    // Both passes have to put every corner in exactly the same place.
    const fixed = (shader) => (shader.vertexShader = 'invariant gl_Position;\n' + shader.vertexShader);
    depth.customProgramCacheKey = () => key + '-depth';
    depth.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      fixed(shader);
      // Leave as soon as the gaps between the leaves are cut out.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        '#include <alphatest_fragment>\ngl_FragColor = vec4(0.0, 0.0, 0.0, diffuseColor.a);\nreturn;',
      );
    };
    depth.colorWrite = false;
    // The view from the cab turns the stencil off (tyreView.js). Follow it.
    Object.defineProperty(depth, 'stencilWrite', { get: () => material.stencilWrite });
    material.customProgramCacheKey = () => key + '-front';
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      fixed(shader);
      // The gaps are already cut out. A shader that never discards lets the chip skip hidden leaves early.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <alphatest_fragment>', '')
        .replace(/\bdiscard;/g, '{}');
    };
    // Soft edges are cut into the depth too. The lit pass fills whatever is left.
    material.alphaToCoverage = false;
    material.depthFunc = EqualDepth;
    material.depthWrite = false;
    material.needsUpdate = true;
    depths.set(material, depth);
    return depth;
  }
  const leaves = [];
  scene.traverse((mesh) => {
    if (mesh.isInstancedMesh && names.includes(mesh.material.name)) leaves.push(mesh);
  });
  for (const mesh of leaves) {
    const first = new InstancedMesh(mesh.geometry, depthOf(mesh.material), 0);
    first.instanceMatrix = mesh.instanceMatrix;
    first.count = mesh.count;
    first.receiveShadow = mesh.receiveShadow;
    if (!mesh.boundingSphere) mesh.computeBoundingSphere();
    first.boundingSphere = mesh.boundingSphere;
    first.frustumCulled = mesh.frustumCulled;
    // After the vehicle has marked its pixels, before anything lit.
    first.renderOrder = mesh.renderOrder - 0.5;
    // Distant plants change shape. Follow the lit mesh.
    Object.defineProperty(first, 'geometry', { get: () => mesh.geometry });
    // Sections out of reach are hidden while driving.
    Object.defineProperty(first, 'visible', { get: () => mesh.visible, set() {} });
    mesh.parent.add(first);
  }
}
