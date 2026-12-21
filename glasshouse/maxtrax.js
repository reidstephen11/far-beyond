import * as T from 'three';
import { maxtraxRamp as ramp } from '../src/data/tools.ts';
import { treadSamples } from '../src/sim/vehicle/wheelContacts.ts';

const clamp = T.MathUtils.clamp;
const bite = 0.006; // Bed the underside 6 mm into its supports.
const maxTravel = 0.12;
const maxTilt = 0.09; // radians, about five degrees
const spacing = 0.05;

// Distance along the steered tyre's path, measured from the bottom of the tread.
// Try the normal tuck first. At a high step the tip can butt against the face
// and some of the board can lie under the tyre instead.
export function seatMaxtrax(v, { wheel, yaw }, board, probe) {
  const hp = v.tuning.wheels[wheel];
  const radius = v.controller.wheelRadius(wheel) ?? v.tuning.wheelRadius;
  const hub = v.localToWorld(v.wheelX[wheel], hp.y - v.wheels[wheel].suspension, hp.z);
  const up = v.up();
  const foot = new T.Vector3().copy(hub).addScaledVector(up, -radius);
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  // Use the same round footprint as the suspension. On a cross slope the
  // hub can be well to one side of the tread that reaches the ground.
  const steer = v.wheels[wheel].steer;
  const forward = new T.Vector3(Math.sin(steer), 0, -Math.cos(steer)).applyQuaternion(v.rotation);
  const tread = treadSamples.map((f) =>
    new T.Vector3()
      .copy(hub)
      .addScaledVector(forward, radius * f)
      .addScaledVector(up, -radius * Math.sqrt(1 - f * f)),
  );
  const fit = (offset) =>
    fitBoard(
      foot.clone().addScaledVector(new T.Vector3(dz, 0, -dx), offset),
      tread,
      radius,
      yaw,
      board,
      probe,
    );
  let best = fit(0);
  // A corner on a high rock can hold an end right off the ground. There is
  // room to shift sideways a little while staying under the same tread.
  if (best.cost > 0.16) {
    for (const offset of [-0.08, 0.08]) {
      const other = fit(offset);
      if (other.cost + 0.025 < best.cost) best = other;
    }
  }
  return { ...best.centre, rotation: best.rotation, press: response(best, yaw, probe, board) };
}

function fitBoard(foot, tread, radius, yaw, board, probe) {
  const { length, width, thickness } = board;
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  const ground = (d, u) => probe(foot.x + dx * d + dz * u, foot.z + dz * d - dx * u);
  const half = width / 2;
  const rows = [];
  const back = Math.ceil(length / spacing);
  const ahead = Math.round(0.3 / spacing);
  for (let j = -back; j <= back + ahead; j++) {
    const d = j * spacing;
    rows.push([ground(d, -half), ground(d, 0), ground(d, half)]);
  }
  const samples = tread.map((p) => ({
    d: (p.x - foot.x) * dx + (p.z - foot.z) * dz,
    u: (p.x - foot.x) * dz - (p.z - foot.z) * dx,
    h: p.y,
  }));
  const tuck = Math.sqrt(2 * radius * ramp.height - ramp.height ** 2);
  const candidates = [];
  function score(start, pitch, roll, y, near, far) {
    const cp = Math.cos(pitch),
      sp = Math.sin(pitch),
      cr = Math.cos(roll),
      sr = Math.sin(roll);
    let gap = Infinity;
    for (const { d, u, h } of samples) {
      const along = (d - start) * cp + (h - y) * sp;
      const normal = ((h - y) * cp - (d - start) * sp) * cr - u * sr;
      const edge = Math.min(along, length - along);
      const deck = ramp.height + (thickness - ramp.height) * clamp(edge / ramp.length, 0, 1);
      const dy = normal - deck;
      gap = Math.min(gap, edge >= 0 ? dy : Math.hypot(edge, Math.max(0, dy)));
    }
    // Keep both ends down, especially the one the tyre has to climb.
    // Prefer at least 20 cm out in front. A small overlap lets the tread
    // catch the teeth without jacking the wheel up on placement.
    const air = 1.7 * near + 0.9 * far + 2.5 * Math.max(0, near - 0.05, far - 0.12);
    const position = 0.22 * Math.abs(start - tuck) + Math.max(0, 0.2 - start - length * cp);
    const contact = 2 * Math.max(0, -gap - 0.045) + 1.55 * Math.max(0, gap + 0.012);
    return air + position + contact + 0.45 * Math.max(0, y - foot.y - 0.23);
  }
  // Test inclines against all three strips of ground. For each, find the
  // lowest plane that clears the supports, balancing the two outside edges.
  for (let degrees = -42; degrees <= 42; degrees += 2) {
    const pitch = (degrees * Math.PI) / 180;
    const run = length * Math.cos(pitch),
      slope = Math.tan(pitch);
    const intervals = Math.round(run / spacing);
    for (let j = back + ahead; j >= back - intervals + 1; j--) {
      let left = -Infinity,
        mid = -Infinity,
        right = -Infinity;
      for (let k = 0; k <= intervals; k++) {
        const row = rows[j + k],
          rise = slope * k * spacing;
        left = Math.max(left, row[0] - rise);
        mid = Math.max(mid, row[1] - rise);
        right = Math.max(right, row[2] - rise);
      }
      const cross = clamp((right - left) / 2, -0.45 * half, 0.45 * half);
      const y = Math.max(left + cross, mid, right - cross);
      const support = ([a, b, c]) => Math.max(a + cross, b, c - cross);
      const near = y - support(rows[j]);
      const far = y + intervals * spacing * slope - support(rows[j + intervals]);
      const start = (j - back) * spacing;
      const roll = Math.atan((cross / half) * Math.cos(pitch));
      const cost = score(start, pitch, roll, y, near, far);
      if (!candidates[j] || cost < candidates[j].cost) {
        candidates[j] = { cost, start, pitch, roll };
      }
    }
  }

  // Check the actual corners of the best fits. Even a small roll can put
  // one corner over the lip of a step. Try sliding back if that props it up.
  let best;
  const p = new T.Vector3();
  for (const fit of candidates
    .filter(Boolean)
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 6)) {
    const { start, pitch, roll } = fit;
    const rotation = new T.Quaternion().setFromEuler(new T.Euler(-pitch, yaw, roll, 'YXZ'));
    const axis = new T.Vector3(0, 0, 1).applyQuaternion(rotation);
    const centre = new T.Vector3(0, thickness / 2, 0)
      .applyQuaternion(rotation)
      .addScaledVector(axis, length / 2)
      .add(foot);
    centre.x += start * dx;
    centre.z += start * dz;
    const supports = [];
    let y = -Infinity;
    for (let j = 0; j <= 16; j++) {
      const z = length * (j / 16 - 0.5);
      let h = -Infinity;
      for (const u of [-half, 0, half]) {
        p.set(u, -thickness / 2, z).applyQuaternion(rotation);
        h = Math.max(h, probe(centre.x + p.x, centre.z + p.z) - p.y);
      }
      y = Math.max(y, h);
      supports.push({ z, h });
    }
    const cost = score(start, pitch, roll, y + foot.y - centre.y, y - supports[0].h, y - supports.at(-1).h);
    centre.y = y - bite;
    if (!best || cost < best.cost) best = { cost, centre, axis, pitch, roll, rotation, supports };
    if (best.cost < 0.045) break;
  }
  return best;
}

// Keep the support heights in the original board frame. As the wheel
// crosses a high point it can press the other end down. The deck can slide
// along its own length, but cannot fly free of the rocks.
function response({ centre, axis, pitch, roll, supports }, yaw, probe, board) {
  let travel = 0,
    tilt = 0;
  const target = new T.Vector3(),
    rotation = new T.Quaternion(),
    angles = new T.Euler();
  const half = board.length / 2;
  function rise(angle) {
    let y = -Infinity;
    for (const s of supports) y = Math.max(y, s.h - s.z * angle);
    return y - centre.y - bite;
  }
  return (body, v, i, dt) => {
    const c = v.controller,
      point = c.wheelContactPoint(i);
    const load = c.wheelSuspensionForce(i);
    const spin = v.throttle > 0 ? v.wheels[i].spin : 0;
    const still = v.handbrake && !v.throttle ? 0.45 : 0.06;
    if (!point || load < 100 || (Math.abs(v.speed) < still && spin < 0.08)) return;

    // A rolling tyre nudges the board. A driving tyre claws it back, with
    // more movement under wheelspin. The teeth bite again within 12 cm.
    const drive = clamp((c.wheelForwardImpulse(i) ?? 0) / (dt * load), -1, 1);
    const push = clamp(v.speed, -2, 2) * 0.022 - drive * (0.12 + 0.36 * spin);
    const slide = clamp(travel + axis.dot(v.forward()) * push * dt, -maxTravel, maxTravel);
    if (slide !== travel) {
      // Don't push the end through the face of a step.
      const end = Math.sign(slide - travel) * half + slide;
      target.copy(centre).addScaledVector(axis, end);
      if (probe(target.x, target.z) < target.y + rise(tilt) + end * tilt) travel = slide;
    }

    // Tip only if doing so lowers the loaded part of the board. Allow for
    // some weight in the middle so brushing the edge won't flip it up.
    const at = clamp(target.copy(point).sub(centre).dot(axis), -half, half) * 0.9;
    const next = clamp(tilt - Math.sign(at) * 0.45 * dt * Math.min(1, load / 3000), -maxTilt, maxTilt);
    if (rise(next) + at * next < rise(tilt) + at * tilt - 0.00001) tilt = next;
    target.copy(centre).addScaledVector(axis, travel);
    target.y += rise(tilt) + travel * tilt;
    body.setNextKinematicTranslation(target);
    rotation.setFromEuler(angles.set(-pitch - tilt * Math.cos(pitch), yaw, roll, 'YXZ'));
    body.setNextKinematicRotation(rotation);
  };
}
