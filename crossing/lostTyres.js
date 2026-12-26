import * as T from 'three';
import { Groups, groups } from '../src/sim/physics.ts';

// A tyre that has come right off its wheel. It bounces and rolls away under its own weight, then
// lies where it stops until the drive ends. The truck drives through it, so losing one can never
// jam a wheel.
const SOLID = groups(Groups.DYNAMIC, Groups.TERRAIN | Groups.STATIC | Groups.WALL);
const turn = new T.Quaternion(),
  axle = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2),
  half = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI),
  out = new T.Vector3();

export function shedTyre(c, wheel) {
  const { physics, vehicle: v } = c,
    { R } = physics,
    t = v.tuning,
    w = v.wheels[wheel],
    hub = t.wheels[wheel];
  const side = Math.sign(hub.x),
    round = t.wheelWidth * 0.38;
  turn.copy(v.rotation);
  // The bare wheel has not dropped yet. Start the tyre at its own height, just outside the wheel.
  const at = v.localToWorld(hub.x + side * t.wheelWidth * 0.6, hub.y - w.shown + v.tyreDown[wheel], hub.z);
  const speed = v.body.velocityAtPoint(at);
  out.set(side, 0, 0).applyQuaternion(turn);
  const body = physics.world.createRigidBody(
    R.RigidBodyDesc.dynamic()
      .setTranslation(at.x, at.y, at.z)
      .setRotation(turn)
      .setLinvel(speed.x + out.x * 1.3, speed.y + 0.8, speed.z + out.z * 1.3)
      .setLinearDamping(0.15)
      .setAngularDamping(0.7)
      .setCcdEnabled(true),
  );
  // Rolling the way the truck was going, and tipping outwards a little so it falls over.
  const forward = v.forward();
  const roll = -v.speed / t.wheelRadius;
  body.setAngvel(
    {
      x: roll * -forward.z + forward.x * side * 0.8,
      y: side * -0.6,
      z: roll * forward.x + forward.z * side * 0.8,
    },
    true,
  );
  physics.world.createCollider(
    // Rounded across the tread, so it topples once it slows down.
    R.ColliderDesc.roundCylinder(t.wheelWidth * 0.02, t.wheelRadius * 0.97 - round, round)
      .setRotation(axle)
      .setMass(24)
      .setFriction(0.85)
      .setRestitution(0.35)
      .setCollisionGroups(SOLID),
    body,
  );
  const pose = () => ({ p: { ...body.translation() }, q: { ...body.rotation() } });
  c.lostTyres.push({ wheel, body, from: pose(), to: pose(), pose });
}

export function stepLostTyres(c, dt) {
  for (const tyre of c.lostTyres) {
    tyre.from = tyre.to;
    if (tyre.body.isSleeping()) continue;
    tyre.to = tyre.pose();
    const pace = tyre.body.linvel();
    if (Math.hypot(pace.x, pace.y, pace.z) < 2.2) {
      // Nearly stopped, a real tyre wobbles over. A perfectly round one would stay standing.
      out.set(1, 0, 0).applyQuaternion(turn.copy(tyre.to.q));
      if (Math.abs(out.y) < 0.8) {
        const push = (out.y < 0 ? -1 : 1) * 9 * dt,
          spin = tyre.body.angvel();
        tyre.body.setAngvel({ x: spin.x - out.z * push, y: spin.y, z: spin.z + out.x * push }, true);
      }
    }
    // Water slows it. With no air in it, it sinks.
    const { x, y, z } = tyre.to.p;
    const level = c.physics.ground.waterSurfaceAt(x, z);
    const wet = level != null && level > y;
    if (wet) {
      const v = tyre.body.linvel(),
        k = Math.max(0, 1 - 3 * dt);
      tyre.body.setLinvel({ x: v.x * k, y: v.y * k, z: v.z * k }, false);
    }
  }
}

/** Draws them. Returns the meshes, for their shadows. */
export function lostTyreView(scene, model) {
  let run,
    shown = [];
  const next = new T.Quaternion(),
    to = new T.Vector3();
  return (c, alpha) => {
    if (run !== c) {
      for (const mesh of shown) {
        scene.remove(mesh);
        for (const m of mesh.material) m.dispose();
      }
      shown = [];
      run = c;
    }
    c.lostTyres.forEach((tyre, i) => {
      if (!shown[i]) {
        shown[i] = model.lostTyre(tyre.wheel);
        scene.add(shown[i]);
      }
      const mesh = shown[i];
      mesh.position.copy(tyre.from.p).lerp(to.copy(tyre.to.p), alpha);
      mesh.quaternion.copy(tyre.from.q).slerp(next.copy(tyre.to.q), alpha);
      // Wheels are drawn facing right. The left ones are turned round.
      if (model.wheels[tyre.wheel].turned) mesh.quaternion.multiply(half);
    });
    return shown;
  };
}
