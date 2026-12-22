import * as T from 'three';

/** Room left around the bodywork for flares, mirrors and racks, in metres. */
const PAD = 0.06;

// One box around the bodywork, in the truck's own frame. The tyres reach below it, and the space
// over a bonnet or an open tray counts as inside.
export const shellUniforms = {
  truckSpace: { value: new T.Matrix4() },
  truckMiddle: { value: new T.Vector3() },
  truckHalf: { value: new T.Vector3() },
};

/** GLSL: 0 inside the truck, rising to 1 just outside it. Takes a point in the world. */
export const outsideTruck = `
  uniform mat4 truckSpace;
  uniform vec3 truckMiddle, truckHalf;
  float outsideTruck(vec3 point) {
    if (truckHalf.x <= 0.) return 1.;
    vec3 gap = abs((truckSpace * vec4(point, 1.)).xyz - truckMiddle) - truckHalf;
    return smoothstep(0., .08, max(gap.x, max(gap.y, gap.z)));
  }
`;

const place = new T.Matrix4(),
  turn = new T.Quaternion(),
  one = new T.Vector3(1, 1, 1),
  low = new T.Vector3(),
  high = new T.Vector3(),
  point = new T.Vector3(),
  speed = new T.Vector3();

/** Follow the truck. Call once a frame, before any dirt is thrown. */
export function followTruck(c) {
  const v = c.vehicle,
    boxes = v.tuning?.bodyBoxes;
  const { truckSpace, truckMiddle, truckHalf } = shellUniforms;
  if (!boxes || !v.position) {
    truckHalf.value.set(0, 0, 0);
    return;
  }
  low.setScalar(Infinity);
  high.setScalar(-Infinity);
  for (const b of boxes) {
    low.min(point.set(b.cx - b.hx, b.cy - b.hy, b.cz - b.hz));
    high.max(point.set(b.cx + b.hx, b.cy + b.hy, b.cz + b.hz));
  }
  truckMiddle.value.addVectors(low, high).multiplyScalar(0.5);
  truckHalf.value.subVectors(high, low).multiplyScalar(0.5).addScalar(PAD);
  truckSpace.value.copy(place.compose(point.copy(v.position), turn.copy(v.rotation), one)).invert();
  const moving = v.body?.linvel?.();
  speed.set(moving?.x ?? 0, moving?.y ?? 0, moving?.z ?? 0);
}

/**
 * When something thrown from (x, y, z) would hit the bodywork, in seconds, or Infinity if it flies
 * clear. The truck is taken to carry on at its present speed.
 */
export function hitsTruck(x, y, z, vx, vy, vz, air, gravity) {
  const { truckSpace, truckMiddle, truckHalf } = shellUniforms;
  if (truckHalf.value.x <= 0) return Infinity;
  const steps = 14,
    last = Math.min(air, 1.1);
  for (let i = 0; i <= steps; i++) {
    const t = (last * i) / steps;
    point
      .set(x + (vx - speed.x) * t, y + (vy - speed.y) * t - (gravity / 2) * t * t, z + (vz - speed.z) * t)
      .applyMatrix4(truckSpace.value)
      .sub(truckMiddle.value);
    const h = truckHalf.value;
    if (Math.abs(point.x) < h.x && Math.abs(point.y) < h.y && Math.abs(point.z) < h.z) return t;
  }
  return Infinity;
}
