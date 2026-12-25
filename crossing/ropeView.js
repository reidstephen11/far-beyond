import * as T from 'three';

const MOST = 32;
const RADIUS = 0.018;
const up = new T.Vector3(0, 1, 0);

/** A winch rope drawn through any number of points, in one draw call. */
export function ropeView(scene) {
  const mesh = new T.InstancedMesh(
    new T.CylinderGeometry(RADIUS, RADIUS, 1, 7),
    new T.MeshBasicMaterial({ color: 0xf0b756 }),
    MOST,
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  scene.add(mesh);
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    mid = new T.Vector3(),
    dir = new T.Vector3(),
    size = new T.Vector3(1, 1, 1);
  return {
    mesh,
    /** Draw the rope through `points`, or hide it. */
    show(points) {
      mesh.visible = !!points;
      if (!points) return;
      mesh.count = Math.min(MOST, points.length - 1);
      for (let i = 0; i < mesh.count; i++) {
        const a = points[i],
          b = points[i + 1];
        dir.subVectors(b, a);
        // Lap the runs a little, so a bend shows no gap.
        size.y = dir.length() + (mesh.count > 1 ? RADIUS : 0);
        q.setFromUnitVectors(up, dir.normalize());
        mesh.setMatrixAt(i, m.compose(mid.lerpVectors(a, b, 0.5), q, size));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    },
  };
}
