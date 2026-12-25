// The country upside down in the water. One extra picture, drawn from below the water's level, shared by
// every stretch of water near that level. Everything else falls back to the still picture of the sky.
import * as T from 'three';

export function mirror(scene, hidden) {
  const target = new T.WebGLRenderTarget(960, 540, {
    type: T.HalfFloatType,
    // Softer copies stop the ripples from breaking the far reflections into specks.
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const eye = new T.PerspectiveCamera(),
    place = new T.Vector3(),
    look = new T.Vector3(),
    turn = new T.Matrix4(),
    plane = new T.Plane(),
    clip = new T.Vector4(),
    q = new T.Vector4();
  const uniforms = {
    mirrorMap: { value: target.texture },
    mirrorMatrix: { value: new T.Matrix4() },
    mirrorLevel: { value: 0 },
    mirrorOn: { value: 0 },
  };
  let last = -1e9,
    frame = -1,
    busy = false,
    drawnAt = null;
  const state = {
    uniforms,
    on: true,
    /** Milliseconds between pictures. The one before is moved to fit the new view meanwhile. */
    gap: 0,
    draw(renderer, camera) {
      // Leave it out of the picture of the surroundings taken while loading, and out of itself.
      if (busy || renderer.getRenderTarget()) return;
      if (!state.on) {
        uniforms.mirrorOn.value = 0;
        return;
      }
      // Every stretch of water asks. One picture does for all of them until the next frame.
      if (renderer.info.render.frame === frame) return;
      const now = performance.now(),
        level = uniforms.mirrorLevel.value;
      if (level === drawnAt && now - last < state.gap) return;
      place.setFromMatrixPosition(camera.matrixWorld);
      // From under the surface there is nothing to reflect.
      if (place.y < level + 0.05) {
        uniforms.mirrorOn.value = 0;
        return;
      }
      busy = true;
      last = now;
      drawnAt = level;
      turn.extractRotation(camera.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(turn).add(place);
      eye.position.set(place.x, 2 * level - place.y, place.z);
      eye.up.set(0, 1, 0).applyMatrix4(turn);
      eye.up.y *= -1;
      eye.lookAt(look.x, 2 * level - look.y, look.z);
      eye.near = camera.near;
      eye.far = camera.far;
      eye.updateMatrixWorld();
      eye.projectionMatrix.copy(camera.projectionMatrix);
      uniforms.mirrorMatrix.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
        .multiply(eye.projectionMatrix)
        .multiply(eye.matrixWorldInverse);
      // Cut away everything below the water by tilting the near plane onto it.
      plane.set(look.set(0, 1, 0), -(level - 0.04)).applyMatrix4(eye.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = eye.projectionMatrix;
      q.x = (Math.sign(clip.x) + p.elements[8]) / p.elements[0];
      q.y = (Math.sign(clip.y) + p.elements[9]) / p.elements[5];
      q.z = -1;
      q.w = (1 + p.elements[10]) / p.elements[14];
      clip.multiplyScalar(2 / clip.dot(q));
      p.elements[2] = clip.x;
      p.elements[6] = clip.y;
      p.elements[10] = clip.z + 1;
      p.elements[14] = clip.w;
      eye.projectionMatrixInverse.copy(p).invert();
      const shown = hidden().filter((o) => o.visible),
        shadows = renderer.shadowMap.needsUpdate;
      for (const o of shown) o.visible = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      renderer.shadowMap.needsUpdate = shadows;
      for (const o of shown) o.visible = true;
      uniforms.mirrorOn.value = 1;
      frame = renderer.info.render.frame;
      busy = false;
    },
  };
  return state;
}
