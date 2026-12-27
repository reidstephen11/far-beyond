// Draw many copies of a few shapes, choosing the copies in view and a simpler shape far away.
import * as T from 'three';

const sphere = new T.Sphere(),
  frustum = new T.Frustum(),
  clip = new T.Matrix4();

/**
 * Take a full batch and share its copies between shapes: [[geometry, up to this distance], ...],
 * nearest first. Distances are for a copy one metre in radius and grow with its size.
 * Until the first call every copy is drawn in full, so loading-time shadows are complete.
 */
export function crowd(mesh, shapes) {
  const total = mesh.count;
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  const matrices = mesh.instanceMatrix.array.slice(),
    colours = mesh.instanceColor?.array.slice(),
    m = new T.Matrix4();
  const middles = new Float32Array(total * 4);
  for (let i = 0; i < total; i++) {
    sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(m.fromArray(matrices, 16 * i));
    sphere.center.toArray(middles, 4 * i);
    middles[4 * i + 3] = sphere.radius;
  }
  const batches = shapes.map(([geometry, limit], k) => {
    let batch = mesh;
    if (k) {
      batch = new T.InstancedMesh(geometry, mesh.material, total);
      if (colours) batch.instanceColor = new T.InstancedBufferAttribute(new Float32Array(colours.length), 3);
      batch.name = mesh.name;
      batch.receiveShadow = mesh.receiveShadow;
      batch.count = 0;
      mesh.parent.add(batch);
    }
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
    batch.instanceColor?.setUsage(T.DynamicDrawUsage);
    // Each copy is checked below instead.
    batch.frustumCulled = false;
    batch.matrixAutoUpdate = false;
    return { batch, limit, last: [], next: [] };
  });
  let changed = false;
  /** `scale` shortens the distances on slower devices. */
  const update = (camera, scale = 1) => {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const eye = camera.position;
    for (const b of batches) b.next.length = 0;
    for (let i = 0; i < total; i++) {
      sphere.center.fromArray(middles, 4 * i);
      sphere.radius = middles[4 * i + 3];
      if (!frustum.intersectsSphere(sphere)) continue;
      const away = (sphere.center.distanceTo(eye) - sphere.radius) / (sphere.radius * scale);
      let k = 0;
      while (k < batches.length - 1 && away > batches[k].limit) k++;
      batches[k].next.push(i);
    }
    for (const b of batches) {
      const { batch, last, next } = b;
      batch.visible = next.length > 0;
      if (!changed && next.length === last.length && next.every((i, j) => i === last[j])) continue;
      const to = batch.instanceMatrix,
        paint = batch.instanceColor;
      next.forEach((i, j) => {
        for (let e = 0; e < 16; e++) to.array[16 * j + e] = matrices[16 * i + e];
        if (paint) for (let e = 0; e < 3; e++) paint.array[3 * j + e] = colours[3 * i + e];
      });
      batch.count = next.length;
      for (const [a, size] of [
        [to, 16],
        [paint, 3],
      ]) {
        if (!a) continue;
        a.clearUpdateRanges();
        a.addUpdateRange(0, size * next.length);
        a.needsUpdate = true;
      }
      b.last = next;
      b.next = last;
    }
    changed = false;
  };
  /** Put copy `i` somewhere else. Shown from the next call on. */
  update.move = (i, matrix) => {
    matrix.toArray(matrices, 16 * i);
    sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);
    sphere.center.toArray(middles, 4 * i);
    middles[4 * i + 3] = sphere.radius;
    changed = true;
  };
  return update;
}
