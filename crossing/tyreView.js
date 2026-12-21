import * as T from 'three';

// Outside views keep the truck readable through vegetation, and nothing else.
// A spray, frond or tuft of leaves hanging in front of the truck or trailer
// clears as a whole. Cutting it along the panels leaves its ends sticking out
// as if they grew from under the truck. Leaves beside the truck stay.
// The pixels marked by markVehicle catch the few leaves that brush the panels.
// Only bark uses a padded box so nearby trunks remain partly visible.
// Plants touching the camera lens clear independently of vehicle position.
const PAD = 1.0;
const FADE = 0.5; // Then dissolve back to solid over this distance.
const GROUND = 0.3; // Reach below the tyres to the ground they sit on.
// A spray dissolves over this distance just outside the body. Keep it short: a
// parked camera holds any spray caught halfway, and its dots show on a phone.
const SPRAY = 0.12;
const boxes = `
uniform vec3 truckCentre;
uniform mat3 truckAxes;
uniform vec3 truckSize;
uniform vec3 trailerCentre;
uniform mat3 trailerAxes;
uniform vec3 trailerSize;
uniform vec4 drivingEye;
`;
// Work out once per spray how fully it hides a vehicle, so every leaf on it
// clears together. Batches carry a spray in each instance. Plants merged into
// one mesh carry the middle of each spray and half its size in attributes.
const sprays = `
varying float sprayOpening;
#ifdef USE_INSTANCING
uniform vec3 sprayMiddle;
uniform vec3 sprayHalf;
#else
attribute vec3 sprayMiddle;
attribute vec3 sprayHalf;
#endif
float hides(vec3 spray, mat3 reach, vec3 centre, mat3 axes, vec3 size) {
  if (size.x <= 0.0) return 0.0;
  // Take the padding meant for trunks back off the box.
  vec3 body = size - vec3(${PAD.toFixed(2)}, ${(PAD + GROUND / 2).toFixed(2)}, ${PAD.toFixed(2)});
  vec3 origin = -(centre + axes[1] * ${(GROUND / 2).toFixed(2)}) * axes;
  float depth = max(length(spray), 0.001);
  vec3 dir = spray * axes / depth;
  // Leaves thin out before the edges of their bounds. Seen from the lens
  // they cover a wider area the further the truck stands behind them.
  vec3 u = reach[0] * axes, v = reach[1] * axes, w = reach[2] * axes;
  vec3 spread = 0.8 * sqrt(u * u + v * v + w * w) / depth;
  vec3 edge = body + ${SPRAY.toFixed(2)};
  // Find the stretch along this sightline where the two overlap.
  float away = length(centre), round = length(edge);
  float enter = max(0.0, away - round), leave = away + round;
  vec3 a = dir - spread, b = -dir - spread;
  a = mix(a, vec3(1e-4), lessThan(abs(a), vec3(1e-4)));
  b = mix(b, vec3(1e-4), lessThan(abs(b), vec3(1e-4)));
  vec3 s = (edge - origin) / a, t = (edge + origin) / b;
  for (int i = 0; i < 3; i++) {
    if (a[i] > 0.0) leave = min(leave, s[i]); else enter = max(enter, s[i]);
    if (b[i] > 0.0) leave = min(leave, t[i]); else enter = max(enter, t[i]);
  }
  if (leave <= enter) return 0.0;
  float middle = 0.5 * (enter + leave);
  vec3 gap = abs(origin + dir * middle) - body - spread * middle;
  float cover = 1.0 - smoothstep(0.0, ${SPRAY.toFixed(2)}, max(max(gap.x, gap.y), gap.z));
  return cover * (1.0 - smoothstep(middle - ${SPRAY.toFixed(2)}, middle, depth));
}
`;
const spray = `
sprayOpening = 0.0;
if (distance(cameraPosition, drivingEye.xyz) < 0.001) {
  #ifdef USE_INSTANCING
  mat4 placed = instanceMatrix;
  #else
  mat4 placed = mat4(1.0);
  #endif
  // Most of the forest stops here, beyond the truck.
  vec3 middle = (modelViewMatrix * (placed * vec4(sprayMiddle, 1.0))).xyz;
  if (-middle.z < drivingEye.w && dot(sprayHalf, sprayHalf) > 0.0) {
    mat3 turn = mat3(modelViewMatrix);
    mat3 reach = mat3(
      turn * placed[0].xyz * sprayHalf.x,
      turn * placed[1].xyz * sprayHalf.y,
      turn * placed[2].xyz * sprayHalf.z
    );
    sprayOpening = max(
      hides(middle, reach, truckCentre, truckAxes, truckSize),
      hides(middle, reach, trailerCentre, trailerAxes, trailerSize)
    );
  }
}
`;
const visibility = `${boxes}
#ifndef TREE_BARK
varying float sprayOpening;
#else
// Looking along a trailer, the same tree can be close to one vehicle but
// well in front of the other. Neither sightline may erase that obstacle.
float trunkLimit = 1.0;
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
}
#endif
`;
const cutaway = `
// Only the driving camera, and only plants nearer than the far side of the box.
if (vViewPosition.z < drivingEye.w && distance(cameraPosition, drivingEye.xyz) < 0.001) {
  float depth = length(vViewPosition);
  float opening = 1.0 - smoothstep(0.9, 1.6, depth);
  #ifdef TREE_BARK
  vec3 ray = -vViewPosition / max(depth, 0.001);
  float bark = sightline(ray, depth, truckCentre, truckAxes, truckSize);
  bark = max(bark, sightline(ray, depth, trailerCentre, trailerAxes, trailerSize));
  opening = max(opening, min(bark, trunkLimit));
  if (opening >= 1.0) discard;
  diffuseColor.a *= 1.0 - opening;
  #else
  opening = max(opening, sprayOpening);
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
  const solids = [0, 1].map(() => ({
    centre: new T.Vector3(),
    axes: new T.Matrix3(),
    size: new T.Vector3(),
  }));
  const [truck, trailer] = solids;
  const eye = new T.Vector4(0, 0, 0, 0);
  // Wire Ridge bank leaves are one mesh. Island forests are nested in
  // sections, often with one material shared by dozens of different patches.
  const plants = new Set(['bark', 'canopy', 'bank leaves', 'grass', 'fern', 'sedge', 'grass-tree-crown']);
  // Each material with the bounds of the single spray its batches repeat.
  const materials = new Map();
  scene.traverse((mesh) => {
    if (!plants.has(mesh.material?.name)) return;
    mesh.renderOrder = 2;
    if (!materials.has(mesh.material)) materials.set(mesh.material, new T.Box3());
    if (!mesh.isInstancedMesh) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    materials.get(mesh.material).union(mesh.geometry.boundingBox);
  });
  for (const [material, bounds] of materials) {
    const middle = bounds.getCenter(new T.Vector3()),
      half = bounds.getSize(new T.Vector3()).multiplyScalar(0.5);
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
      if (material.name !== 'bark') {
        shader.uniforms.sprayMiddle = { value: middle };
        shader.uniforms.sprayHalf = { value: half };
        shader.vertexShader =
          boxes +
          sprays +
          shader.vertexShader.replace(
            '#include <clipping_planes_vertex>',
            '#include <clipping_planes_vertex>\n' + spray,
          );
      }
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
    for (const material of materials.keys()) material.stencilWrite = outside && material.name !== 'bark';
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
      if (top !== scene || !root.visible || used === solids.length) continue;
      if (place(root, solids[used])) used++;
    }
    for (let i = used; i < solids.length; i++) solids[i].size.set(0, 0, 0);
  };
}
