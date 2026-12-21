import { expedition } from '../expeditions/route.js';
import { coffs } from '../coffs/route.js';
import * as island from '../fraser/route.js';
const { fraser } = island;
import { spray } from '../tasmania/spray.js';
import { tas } from '../tasmania/route.js';
import { glass, bog, line } from '../glasshouse/route.js';
import { ridge, wet } from '../ridge/route.js';
import { training, clay, peat, waterline } from '../training/route.js';
import * as T from 'three';
import { ground, clamp, recoveryTools, softness } from './drive.js';

// The newest tracks replace the oldest. Spray and dust share a small fixed pool.
export function trail(scene) {
  const prints = scene.getObjectByName('ford terrain')?.userData.prints;
  const pools = !!scene.getObjectByName('mud pools');
  const max = 1300,
    marks = new T.InstancedMesh(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -1,
      }),
      max,
    );
  // Keep the trailer marks independent of the four tyres used by the driving controls.
  const patches = [{}, {}];
  const splash =
    tas || fraser || expedition?.creeks || scene.getObjectByName('flowing creek') ? spray(scene, tas) : null;
  const n = 320,
    particles = [];
  const clouds = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.48, depthWrite: false }),
    n,
  );
  const matrix = new T.Object3D(),
    colour = new T.Color();
  for (const m of [marks, clouds]) {
    m.frustumCulled = false;
    m.count = 0;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(m);
  }
  clouds.renderOrder = 3;
  let index = 0,
    last = [],
    player;
  const emit = new Float64Array(6);
  return (c, dt) => {
    if (player !== c) {
      // Keep the old tyre marks at a checkpoint. Never draw a line from
      // the last contact patch to the newly spawned truck.
      const churn = c.vehicle.env?.churn;
      if (!churn || churn !== player?.vehicle.env?.churn) marks.count = index = 0;
      player = c;
      particles.length = 0;
      last = [];
      emit.fill(0);
    }
    const mud =
      expedition || coffs
        ? c.tyres.some((t) => t.soft > 0.38)
        : fraser
          ? false
          : glass
            ? bog(c.x - line(c.s), c.s) > 0.15
            : ridge
              ? wet(c.s) > 0.21
              : training
                ? Math.max(peat(c.s), clay(c.s)) > 0.2
                : pools;
    const speed = Math.abs(c.v),
      sn = Math.sin(c.yaw),
      cs = Math.cos(c.yaw);
    prints?.(c);

    const tyreCount = c.trailer ? 6 : 4;
    if (c.trailer) {
      for (let i = 0; i < 2; i++) {
        const wheel = c.trailer.wheels[i],
          w = patches[i];
        w.contact = wheel.contact;
        w.x = wheel.contactPoint.x;
        w.s = -wheel.contactPoint.z;
        w.h = wheel.contactPoint.y;
        w.depth = Math.max(0, (c.physics.ground.waterSurfaceAt(w.x, -w.s) ?? w.h) - w.h);
        w.soft = softness(w.x, w.s);
      }
    }
    if (!prints)
      for (let i = 0; i < tyreCount; i++) {
        const w = i < 4 ? c.tyres[i] : patches[i - 4],
          x = w.x,
          s = w.s;
        if (!w.contact) {
          last[i] = null;
          continue;
        }
        const prev = last[i];
        if (prev && Math.hypot(x - prev.x, s - prev.s) < 0.175) continue;
        last[i] = { x, s };
        if (!prev || w.depth > 0.05 || (!recoveryTools && s > 51 && s < 61) || w.h - ground(x, s) > 0.09)
          continue;
        const u = (x + prev.x) / 2,
          v = (s + prev.s) / 2;
        matrix.position.set(u, ground(u, v) + 0.027, -v);
        matrix.rotation.set(
          Math.atan((ground(u, v + 0.13) - ground(u, v - 0.13)) / 0.26),
          0,
          Math.atan((ground(u + 0.13, v) - ground(u - 0.13, v)) / 0.26),
        );
        // Follow the path of the contact patch. A sliding tyre sweeps a wider
        // strip across the ground than one rolling in the direction it points.
        const path = Math.atan2(x - prev.x, s - prev.s);
        const wheel = c.vehicle.wheels[i];
        const scrub = wheel ? Math.abs(Math.sin(path - c.yaw - wheel.steer)) : 0;
        matrix.rotateY(-path);
        matrix.scale.set(0.22 + 0.2 * scrub, 1, Math.hypot(x - prev.x, s - prev.s) + 0.035);
        matrix.updateMatrix();
        marks.setMatrixAt(index, matrix.matrix);
        marks.setColorAt(
          index,
          colour
            .set(fraser ? 0x79583a : tas ? 0x281b12 : w.soft > 0.3 ? 0x382b20 : 0x744427)
            .multiplyScalar(1 - 0.35 * (wheel?.spin ?? 0)),
        );
        marks.count = Math.min(marks.count + 1, max);
        index = (index + 1) % max;
        marks.instanceMatrix.needsUpdate = true;
        marks.instanceColor.needsUpdate = true;
      }
    splash?.(c, dt, speed, sn, cs);
    if (tas) return; // Blackwater's spray also throws peat on dry ground.
    for (let i = 0; i < tyreCount; i++) {
      const w = i < 4 ? c.tyres[i] : patches[i - 4];
      const wet = w.depth > 0.015;
      // Water fans already handle the truck. Trailer wheels only roll.
      if ((splash && i < 4 && wet) || (!wet && !w.contact)) continue;
      const level = expedition
        ? (expedition.waterAt(w.x, w.s) ?? w.h)
        : fraser
          ? (island.waterAt(w.x, w.s) ?? w.h)
          : training
            ? waterline(w.x, w.s)
            : 0;
      const clod = mud && w.soft > 0.35;
      // Wet hard ground throws no dry dust. Keep mud clods and creek spray.
      if (c.weather?.rain && !wet && !clod) continue;
      const wheel = c.vehicle.wheels[i];
      const slip = wheel?.treadSlip ?? 0;
      const churn = Math.min(14, Math.abs(slip));
      if (!wet && speed < (prints ? 1.05 : 2.3) && churn < 0.15) continue;
      // Separate budgets prevent a spinning tyre spraying from an idle one.
      emit[i] += (dt * (speed + churn) * (wet ? 53 : clod ? 27 : prints ? 10 : 5)) / tyreCount;
      const count = Math.min(Math.floor(emit[i]), n - particles.length);
      emit[i] %= 1;
      const dir = Math.sign(churn > 0.15 ? slip : c.v);
      const angle = c.yaw + (wheel?.steer ?? 0);
      const sx = Math.sin(angle),
        cx = Math.cos(angle);
      for (let k = 0; k < count; k++) {
        const sideways = (i % 2 ? 1 : -1) * (0.5 + Math.random() * 1.4),
          back = dir * (Math.random() * (clod ? 1.5 : 1) + churn * (0.25 + 0.45 * Math.random()));
        particles.push({
          x: w.x,
          y: wet ? level + 0.03 : w.h + 0.14,
          s: w.s,
          vx: cx * sideways - sx * back,
          vs: -sx * sideways - cx * back,
          clod,
          floor: wet ? level : w.h - 0.05,
          tint: fraser
            ? 0xffe3b9
            : clod
              ? Math.random() < 0.55
                ? 0x462315
                : 0x74432c
              : prints && w.soft > 0.35
                ? 0xe2bc83
                : 0xc99562,
          vy: clod
            ? 0.73 + Math.random() * (1.48 + 0.32 * churn)
            : wet
              ? 0.8 + Math.random() * clamp(speed * 0.63, 0.4, 3.2)
              : 0.45 + Math.random() * (0.76 + 0.16 * churn),
          wet,
          t: 0,
          r: clod
            ? 0.012 + 0.039 * Math.random()
            : wet
              ? 0.006 + Math.random() ** 2 * 0.025
              : 0.026 + Math.random() * 0.047,
        });
      }
    }
    let j = 0;
    matrix.rotation.set(0, 0, 0);
    for (let i = particles.length - 1; i >= 0; i--) {
      const a = particles[i];
      a.t += dt;
      a.x += dt * a.vx;
      a.s += dt * a.vs;
      a.y += a.vy * dt;
      if (a.wet || a.clod) a.vy -= dt * 9.81;
      if ((a.clod && a.y < a.floor) || a.t > 0.73 || (a.wet && a.y < a.floor)) {
        particles.splice(i, 1);
        continue;
      }
      const r = a.clod ? a.r : a.wet ? a.r * (1 - 0.65 * a.t) : (a.r + a.t * 0.27) * (1 - a.t / 0.73);
      matrix.position.set(a.x, a.y, -a.s);
      matrix.scale.set(r, a.wet ? 1.6 * r : r, r);
      matrix.updateMatrix();
      clouds.setMatrixAt(j, matrix.matrix);
      clouds.setColorAt(j++, colour.set(a.wet ? 0xdaf4ea : a.tint));
    }
    clouds.count = j;
    if (j) {
      clouds.instanceMatrix.needsUpdate = true;
      clouds.instanceColor.needsUpdate = true;
    }
  };
}
