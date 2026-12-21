import * as T from 'three';

// Outside views keep the truck readable through vegetation, and nothing else.
// 1. A plant clears only where it stands between the lens and the truck or
//    trailer: the parts that cover a box fitted to the vehicle, a little wider
//    than its body and reaching down to the ground under the tyres. A tree
//    beside the truck, behind it or ahead of it stays whole.
// 2. Plants practically touching the lens dissolve, so a bush the camera backs
//    into never fills the screen.
// 3. Leaves clear the vehicle completely. Nearby trunks stay 35% visible
//    over it and become solid near the ground so the driver can judge gaps.
const PAD = 1.0; // Clear foreground foliage this far beyond the body.
const FADE = 0.5; // Then dissolve back to solid over this distance.
const GROUND = 0.3; // Reach below the tyres to the ground they sit on.
const visibility = `
uniform vec3 truckCentre;
uniform mat3 truckAxes;
uniform vec3 truckSize;
uniform vec3 trailerCentre;
uniform mat3 trailerAxes;
uniform vec3 trailerSize;
uniform vec4 drivingEye;
#ifdef TREE_BARK
// Looking along a trailer, the same tree can be close to one vehicle but
// well in front of the other. Neither sightline may erase that obstacle.
float trunkLimit = 1.0;
#endif
// How fully a plant at this depth along this ray hides the box. Zero for a
// plant beside the box or beyond it.
float sightline(vec3 ray, float depth, vec3 centre, mat3 axes, vec3 size) {
  if (size.x <= 0.0) return 0.0;
  // The lens is the view origin. Work in the box's own frame.
  vec3 origin = -centre * axes;
  vec3 dir = ray * axes;
  dir = mix(dir, vec3(1e-5), lessThan(abs(dir), vec3(1e-5)));
  vec3 edge = size + ${FADE.toFixed(2)};
  vec3 a = (-edge - origin) / dir, b = (edge - origin) / dir;
  vec3 lo = min(a, b), hi = max(a, b);
  float enter = max(max(lo.x, lo.y), lo.z);
  float leave = min(min(hi.x, hi.y), hi.z);
  if (leave <= max(enter, 0.0)) return 0.0;
  // Rays that only graze the outer shell dissolve partly.
  float middle = 0.5 * (max(enter, 0.0) + leave);
  vec3 mid = origin + dir * middle;
  vec3 beyond = abs(mid) - size;
  float cover = 1.0 - smoothstep(0.0, ${FADE.toFixed(2)}, max(max(beyond.x, beyond.y), beyond.z));
  #ifdef TREE_BARK
  // Keep the foot solid. Let the driver see both the trunk and the panels
  // behind it, including where the trunk crosses a window or the bonnet.
  vec3 here = origin + dir * depth;
  vec3 body = size - ${PAD.toFixed(2)};
  // Look down the trunk, so an overhead camera also sees the part above the bonnet.
  vec3 up = viewMatrix[1].xyz * axes;
  vec3 base = here - up * dot(here, up);
  vec2 gap = abs(base.xz) - body.xz;
  float nearBody = 1.0 - smoothstep(0.55, 1.5, max(gap.x, gap.y));
  float height = here.y + body.y - ${GROUND.toFixed(2)};
  float fade = 0.65 * smoothstep(0.20, 0.78, height);
  float front = 1.0 - smoothstep(middle - 0.3, middle, depth);
  trunkLimit = min(trunkLimit, mix(1.0, fade, nearBody));
  return cover * front;
  #else
  // Leaves inside the padded box can cover the tyre's contact patch even
  // when they are level with the body. Fade through the box to its far edge.
  if (depth <= middle) return cover;
  vec3 gap = abs(origin + dir * depth) - size;
  return 1.0 - smoothstep(0.0, ${FADE.toFixed(2)}, max(max(gap.x, gap.y), gap.z));
  #endif
}
`;
const cutaway = `
// Only the driving camera, and only plants nearer than the far side of the box.
if (vViewPosition.z < drivingEye.w && distance(cameraPosition, drivingEye.xyz) < 0.001) {
  float depth = length(vViewPosition);
  vec3 ray = -vViewPosition / max(depth, 0.001);
  float opening = sightline(ray, depth, truckCentre, truckAxes, truckSize);
  opening = max(opening, sightline(ray, depth, trailerCentre, trailerAxes, trailerSize));
  #ifdef TREE_BARK
  opening = min(opening, trunkLimit);
  #endif
  opening = max(opening, 1.0 - smoothstep(0.9, 1.6, depth));
  #ifdef TREE_BARK
  if (opening >= 1.0) discard;
  diffuseColor.a *= 1.0 - opening;
  #else
  // A fixed screen pattern fades the edge without translucent draw ordering.
  float threshold = fract(52.982 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711, 0.005837))));
  if (opening > threshold) discard;
  #endif
}
`;

const marked = new Set();

// Mark the visible pixels of our own truck and trailer after the landscape.
// The depth test keeps the mark off intervening rocks.
export function markVehicle(root) {
  marked.add(root);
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

// The vehicle's solid parts, in its own frame. Lights, glass and dust are left
// out so a beam or cloud never widens the box.
const local = new T.Box3(),
  part = new T.Box3(),
  relative = new T.Matrix4(),
  inverse = new T.Matrix4();
function fit(root, box) {
  root.updateMatrixWorld(true);
  inverse.copy(root.matrixWorld).invert();
  local.makeEmpty();
  root.traverseVisible((mesh) => {
    if (!mesh.isMesh || mesh.isInstancedMesh) return;
    if ([mesh.material].flat().every((m) => m.transparent || !m.depthWrite)) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    part.copy(geometry.boundingBox).applyMatrix4(relative.multiplyMatrices(inverse, mesh.matrixWorld));
    local.union(part);
  });
  if (local.isEmpty()) return false;
  local.min.y -= GROUND;
  local.getCenter(box.centre);
  local.getSize(box.size).multiplyScalar(0.5).addScalar(PAD);
  return true;
}

export function tyreView(scene) {
  const boxes = [0, 1].map(() => ({
    centre: new T.Vector3(),
    axes: new T.Matrix3(),
    size: new T.Vector3(),
  }));
  const [truck, trailer] = boxes;
  const eye = new T.Vector4(0, 0, 0, 0);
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
    if (material.name === 'bark') {
      // Blend after the body without sorting whole forest batches as glass.
      // Keep depth testing and writing so trees behind the truck stay behind it.
      material.defines = { ...material.defines, TREE_BARK: 1 };
      material.blending = T.CustomBlending;
      material.blendSrcAlpha = T.OneFactor;
    }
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
      shader.uniforms.truckCentre = { value: truck.centre };
      shader.uniforms.truckAxes = { value: truck.axes };
      shader.uniforms.truckSize = { value: truck.size };
      shader.uniforms.trailerCentre = { value: trailer.centre };
      shader.uniforms.trailerAxes = { value: trailer.axes };
      shader.uniforms.trailerSize = { value: trailer.size };
      shader.uniforms.drivingEye = { value: eye };
      shader.fragmentShader =
        visibility +
        shader.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\n' + cutaway,
        );
    };
  }

  // Fitted boxes are refreshed now and then: the suspension moves and some
  // models finish loading after the first frame.
  const fitted = new Map();
  let frame = 0;
  const pose = new T.Matrix4(),
    toView = new T.Matrix4(),
    corner = new T.Vector3(),
    axis = new T.Vector3();
  function place(root, box) {
    let shape = fitted.get(root);
    if (!shape || frame % 30 === 0) {
      shape ??= { centre: new T.Vector3(), size: new T.Vector3() };
      if (!fit(root, shape)) return false;
      fitted.set(root, shape);
    }
    // Both roots sit directly in the scene.
    toView.multiplyMatrices(view, pose.compose(root.position, root.quaternion, root.scale));
    box.centre.copy(shape.centre).applyMatrix4(toView);
    box.size.copy(shape.size);
    const e = toView.elements;
    const columns = [];
    for (let i = 0; i < 3; i++) {
      axis.set(e[i * 4], e[i * 4 + 1], e[i * 4 + 2]);
      const scale = axis.length();
      box.size.setComponent(i, box.size.getComponent(i) * scale);
      columns.push(axis.clone().divideScalar(scale));
    }
    box.axes.set(
      columns[0].x, columns[1].x, columns[2].x,
      columns[0].y, columns[1].y, columns[2].y,
      columns[0].z, columns[1].z, columns[2].z,
    );
    // Furthest corner from the lens, along the view direction.
    for (let i = 0; i < 8; i++) {
      corner.copy(box.centre);
      for (let j = 0; j < 3; j++)
        corner.addScaledVector(columns[j], (i >> j) & 1 ? box.size.getComponent(j) : -box.size.getComponent(j));
      eye.w = Math.max(eye.w, -corner.z + FADE + 1);
    }
    return true;
  }
  let view;
  return (camera, c, preset) => {
    const outside = preset !== 'cockpit' && c.phase !== 'finished';
    for (const material of materials) material.stencilWrite = outside && material.name !== 'bark';
    eye.w = 0;
    if (!outside) return;
    frame++;
    camera.updateMatrixWorld();
    view = camera.matrixWorldInverse;
    // At least the lens zone below.
    eye.copy(camera.position).w = 2;
    let used = 0;
    for (const root of marked) {
      let top = root;
      while (top.parent) top = top.parent;
      if (top.isScene && top !== scene) {
        marked.delete(root);
        fitted.delete(root);
        continue;
      }
      if (top !== scene || !root.visible || used === boxes.length) continue;
      if (place(root, boxes[used])) used++;
    }
    for (let i = used; i < boxes.length; i++) boxes[i].size.set(0, 0, 0);
  };
}
