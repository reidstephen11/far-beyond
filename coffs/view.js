import * as T from 'three';

// Make a soft opening through foreground vegetation. Measure each camera ray
// against the two axles and the next patch of ground, including when the
// camera orbits to the side or looks back down the hill.
const visibility = `
uniform vec4 rearAxleView;
uniform vec4 frontAxleView;
uniform vec4 approachView;
float tyreOpening(vec3 ray, float depth, vec4 focus) {
  float along = dot(focus.xyz, ray);
  float gap = length(focus.xyz - along * ray);
  float cover = 1.0 - smoothstep(focus.w, focus.w + 0.72, gap);
  return cover * smoothstep(-0.08, 0.45, along - depth);
}
`;
const cutaway = `
if (rearAxleView.w > 0.0) {
  float depth = length(vViewPosition);
  vec3 ray = -vViewPosition / max(depth, 0.001);
  float opening = max(tyreOpening(ray, depth, rearAxleView),
                      tyreOpening(ray, depth, frontAxleView));
  opening = max(opening, tyreOpening(ray, depth, approachView));
  opening = max(opening, 1.0 - smoothstep(0.65, 1.55, depth));
  // A fixed screen pattern fades the edge without translucent draw ordering.
  float threshold = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.005837))));
  if (opening > threshold) discard;
}
`;

export function tyreView(scene) {
  const rear = new T.Vector4(0, 0, 0, 0),
    front = new T.Vector4(),
    ahead = new T.Vector4();
  const materials = new Set();
  for (const mesh of scene.children) {
    if (!mesh.isInstancedMesh) continue;
    if (
      mesh.geometry.type === 'CylinderGeometry' ||
      mesh.geometry.type === 'PlaneGeometry' ||
      mesh.material.name === 'sedge'
    )
      materials.add(mesh.material);
  }
  // Only the colour pass changes. Low picture mode reuses these materials
  // when it splits the tree batches. The tree shapes and winch ties stay put.
  for (const material of materials) {
    const original = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '-coffs-tyres';
    material.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      shader.uniforms.rearAxleView = { value: rear };
      shader.uniforms.frontAxleView = { value: front };
      shader.uniforms.approachView = { value: ahead };
      shader.fragmentShader =
        visibility +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\n' + cutaway,
        );
    };
  }
  const nose = new T.Vector3(),
    tail = new T.Vector3(),
    next = new T.Vector3();
  function axle(point, a, b) {
    point.set((a.x + b.x) * 0.5, (a.h + b.h) * 0.5 + 0.55, -(a.s + b.s) * 0.5);
  }
  return (camera, c, preset) => {
    if (preset === 'cockpit' || c.phase === 'finished') {
      rear.w = 0;
      return;
    }
    const wheels = c.tyres;
    axle(nose, wheels[0], wheels[1]);
    axle(tail, wheels[2], wheels[3]);
    next.subVectors(nose, tail).setLength(2.35).add(nose);
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse;
    rear.copy(tail.applyMatrix4(view)).w = 1.86;
    front.copy(nose.applyMatrix4(view)).w = 2.04;
    ahead.copy(next.applyMatrix4(view)).w = 1.86;
  };
}
