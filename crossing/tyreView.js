import * as T from 'three';

// Make a soft opening through foreground vegetation. Measure each camera ray
// against the two axles and the next patch of ground, including when the
// camera orbits to the side or looks back down the hill.
const visibility = `
uniform vec4 rearAxleView;
uniform vec4 frontAxleView;
uniform vec4 approachView;
uniform vec4 trailerView;
uniform vec4 drivingEye;
float tyreOpening(vec3 ray, float depth, vec4 focus) {
  float along = dot(focus.xyz, ray);
  float gap = length(focus.xyz - along * ray);
  float cover = 1.0 - smoothstep(focus.w, focus.w + 1.0, gap);
  return cover * smoothstep(-0.08, 0.45, along - depth);
}
`;
const cutaway = `
// Skip distant plants and other cameras (water reflections and winch selection).
if (vViewPosition.z < drivingEye.w && distance(cameraPosition, drivingEye.xyz) < 0.001) {
  float depth = length(vViewPosition);
  vec3 ray = -vViewPosition / max(depth, 0.001);
  float opening = max(tyreOpening(ray, depth, rearAxleView),
                      tyreOpening(ray, depth, frontAxleView));
  opening = max(opening, tyreOpening(ray, depth, approachView));
  if (trailerView.w > 0.0) opening = max(opening, tyreOpening(ray, depth, trailerView));
  opening = max(opening, 1.0 - smoothstep(1.7, 3.0, depth));
  // A fixed screen pattern fades the edge without translucent draw ordering.
  float threshold = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.005837))));
  if (opening > threshold) discard;
}
`;

export function tyreView(scene) {
  const rear = new T.Vector4(),
    front = new T.Vector4(),
    ahead = new T.Vector4(),
    trailer = new T.Vector4(),
    eye = new T.Vector4(0, 0, 0, 0);
  // Wire Ridge bank leaves are one mesh. Island forests are nested in
  // sections, often with one material shared by dozens of different patches.
  const plants = new Set(['bark', 'canopy', 'bank leaves', 'grass', 'fern', 'sedge']);
  const materials = new Set();
  scene.traverse(({ material }) => {
    if (plants.has(material?.name)) materials.add(material);
  });
  // Only the colour pass changes. Low picture mode reuses these materials
  // when it splits the tree batches. The tree shapes and winch ties stay put.
  for (const material of materials) {
    const original = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '-tyre-view';
    material.onBeforeCompile = function (shader, renderer) {
      original.call(this, shader, renderer);
      shader.uniforms.rearAxleView = { value: rear };
      shader.uniforms.frontAxleView = { value: front };
      shader.uniforms.approachView = { value: ahead };
      shader.uniforms.trailerView = { value: trailer };
      shader.uniforms.drivingEye = { value: eye };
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
      eye.w = 0;
      return;
    }
    const wheels = c.tyres;
    axle(nose, wheels[0], wheels[1]);
    axle(tail, wheels[2], wheels[3]);
    next.subVectors(nose, tail).setLength(3.5).add(nose);
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse;
    // Clear roughly two metres beyond each tyre so a side view also
    // shows the shoulder and the next line through the rocks.
    rear.copy(tail.applyMatrix4(view)).w = 3.0;
    front.copy(nose.applyMatrix4(view)).w = 3.25;
    ahead.copy(next.applyMatrix4(view)).w = 3.0;
    if (c.trailer) {
      c.trailer.localToWorld(0, 0.48, 0, next);
      trailer.copy(next.applyMatrix4(view)).w = 3.1;
    } else trailer.set(0, 0, 0, 0);
    eye.copy(camera.position).w = 1 + Math.max(-rear.z, -front.z, -ahead.z, -trailer.z);
  };
}
