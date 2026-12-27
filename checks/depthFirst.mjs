import assert from 'node:assert/strict';
import * as T from 'three';
import { depthFirst } from '../crossing/depthFirst.js';

// The TV draws the depth of Fraser Island's leaves before lighting them. The depth pass must
// always match the lit one: the same plants, shapes, cut-outs and view from the cab.
const scene = new T.Scene();
const group = new T.Group();
scene.add(group);
const material = new T.MeshLambertMaterial({
  name: 'canopy',
  alphaTest: 0.32,
  side: T.DoubleSide,
  alphaToCoverage: true,
});
material.onBeforeCompile = (shader) => {
  shader.uniforms.shared = { value: 7 };
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <clipping_planes_fragment>',
    '#include <clipping_planes_fragment>\nif (gl_FragCoord.x > 5.0) discard;',
  );
};
const near = new T.PlaneGeometry(),
  far = new T.PlaneGeometry(2, 2);
const batches = [0, 1].map((i) => {
  const mesh = new T.InstancedMesh(near, material, 4);
  mesh.count = 3;
  mesh.renderOrder = 2;
  mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(i * 50, 0, 0));
  group.add(mesh);
  return mesh;
});
const bark = new T.InstancedMesh(near, new T.MeshLambertMaterial({ name: 'bark' }), 1);
group.add(bark);
depthFirst(scene, ['canopy', 'fern']);

const added = group.children.filter((m) => m !== bark && !batches.includes(m));
assert.equal(added.length, 2);
assert.equal(bark.material.depthFunc, T.LessEqualDepth);
const depth = added[0].material;
assert.equal(added[1].material, depth);
assert.deepEqual([depth.colorWrite, depth.depthWrite, depth.alphaTest], [false, true, 0.32]);
assert.deepEqual([material.depthFunc, material.depthWrite], [T.EqualDepth, false]);
added.forEach((mesh, i) => {
  assert.equal(mesh.instanceMatrix, batches[i].instanceMatrix);
  assert.equal(mesh.count, 3);
  assert.equal(mesh.castShadow, false);
  assert.ok(mesh.renderOrder > 1 && mesh.renderOrder < 2);
  batches[i].geometry = far;
  assert.equal(mesh.geometry, far);
});
for (const outside of [true, false]) {
  material.stencilWrite = outside;
  assert.equal(depth.stencilWrite, outside);
}
// Computers soften the leaf edges. The depth pass keeps that, and the lit pass fills what is left.
assert.deepEqual([depth.alphaToCoverage, material.alphaToCoverage], [true, false]);
const build = (m) => {
  const { vertexShader, fragmentShader } = T.ShaderLib.lambert;
  const shader = { uniforms: {}, vertexShader, fragmentShader };
  m.onBeforeCompile(shader, null);
  assert.equal(shader.uniforms.shared.value, 7);
  assert.ok(shader.vertexShader.startsWith('invariant gl_Position;'));
  return shader;
};
const first = build(depth),
  lit = build(material);
assert.equal(first.vertexShader, lit.vertexShader);
assert.ok(first.fragmentShader.includes('discard;') && first.fragmentShader.includes('return;'));
assert.ok(first.fragmentShader.includes('diffuseColor.a);\nreturn;'));
assert.ok(!/discard|alphatest_fragment/.test(lit.fragmentShader));
assert.notEqual(depth.customProgramCacheKey(), material.customProgramCacheKey());
console.log('Leaves draw depth first, then light only what shows.');
