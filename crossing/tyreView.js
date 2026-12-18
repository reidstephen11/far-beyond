import * as T from 'three';

// Outside views keep the driving line readable through vegetation.
// 1. Plants between the lens and the truck, trailer or the next few metres of
//    ground dissolve inside a sightline around each of them, so the tyres and
//    the ground they sit on stay visible. Plants beyond those points stay.
// 2. Plants hard against the lens dissolve, so a bush the camera backs into
//    never fills half the screen.
// 3. As a final guarantee, plants never draw over the truck's own pixels
//    (stencil mark below), even outside the sightlines.
const visibility = `
uniform vec4 rearAxleView;
uniform vec4 frontAxleView;
uniform vec4 approachView;
uniform vec4 trailerView;
uniform vec4 drivingEye;
float tyreOpening(vec3 ray, float depth, vec4 focus) {
  float along = dot(focus.xyz, ray);
  float gap = length(focus.xyz - along * ray);
  float cover = 1.0 - smoothstep(focus.w, focus.w + 1.2, gap);
  return cover * smoothstep(-0.3, 0.6, along - depth);
}
`;
const cutaway = `
// Only the driving camera, and only plants nearer than the furthest focus.
if (vViewPosition.z < drivingEye.w && distance(cameraPosition, drivingEye.xyz) < 0.001) {
  float depth = length(vViewPosition);
  vec3 ray = -vViewPosition / max(depth, 0.001);
  float opening = max(tyreOpening(ray, depth, rearAxleView),
                      tyreOpening(ray, depth, frontAxleView));
  opening = max(opening, tyreOpening(ray, depth, approachView));
  if (trailerView.w > 0.0) opening = max(opening, tyreOpening(ray, depth, trailerView));
  opening = max(opening, 1.0 - smoothstep(2.2, 3.6, depth));
  // A fixed screen pattern fades the edge without translucent draw ordering.
  float threshold = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.005837))));
  if (opening > threshold) discard;
}
`;

// Mark the visible pixels of our own truck and trailer after the landscape.
// The depth test keeps the mark off intervening rocks.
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
  const rear = new T.Vector4(),
    front = new T.Vector4(),
    ahead = new T.Vector4(),
    trailer = new T.Vector4(),
    eye = new T.Vector4(0, 0, 0, 0);
  // Wire Ridge bank leaves are one mesh. Island forests are nested in
  // sections, often with one material shared by dozens of different patches.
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
    // Only the colour pass changes. Low picture mode reuses these materials
    // when it splits the tree batches. The tree shapes and winch ties stay put.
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
  // Aim at the ground under each axle rather than the hubs, so the opening
  // reaches down to where the tyres meet the track.
  function axle(point, a, b) {
    point.set((a.x + b.x) * 0.5, (a.h + b.h) * 0.5 + 0.2, -(a.s + b.s) * 0.5);
  }
  return (camera, c, preset) => {
    const outside = preset !== 'cockpit' && c.phase !== 'finished';
    for (const material of materials) material.stencilWrite = outside;
    if (!outside) {
      eye.w = 0;
      return;
    }
    const wheels = c.tyres;
    axle(nose, wheels[0], wheels[1]);
    axle(tail, wheels[2], wheels[3]);
    next.subVectors(nose, tail).setLength(4.5).add(nose);
    camera.updateMatrixWorld();
    const view = camera.matrixWorldInverse;
    // Clear about three metres around each point so a side view also shows
    // the shoulder and the next line through the rocks.
    rear.copy(tail.applyMatrix4(view)).w = 3.0;
    front.copy(nose.applyMatrix4(view)).w = 3.25;
    ahead.copy(next.applyMatrix4(view)).w = 3.25;
    if (c.trailer) {
      c.trailer.localToWorld(0, 0.3, 0, next);
      trailer.copy(next.applyMatrix4(view)).w = 3.1;
    } else trailer.set(0, 0, 0, 0);
    eye.copy(camera.position).w = 1 + Math.max(-rear.z, -front.z, -ahead.z, -trailer.z);
  };
}
