// Run via vite-node. Wheels must go down into soft ground and stay on top of firm ground, and the ground
// must keep the tracks. Says nothing about how hard it is to get out.
import assert from 'node:assert/strict';
import * as T from 'three';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { loadRapier, Physics } from '../src/sim/physics.ts';
import { emptyInput } from '../src/sim/input/vehicleInput.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';
import { RutField } from '../src/sim/world/ruts.ts';
import { rutMesh } from '../crossing/rutMesh.js';

const R = await loadRapier(),
  dt = 1 / 60;
function bench(id, surface, wetness = 0.9) {
  const physics = new Physics(R, { surfaceAt: () => surface, waterSurfaceAt: () => null, heightAt: () => 0 });
  physics.addStaticBox({ x: 0, y: -1, z: 0, hx: 300, hy: 1, hz: 300, yaw: 0 }, surface);
  const soil = new RutField();
  const v = new Vehicle(
    'ruts',
    physics,
    vehicles[id].tuning,
    { x: 0, y: 0.74, z: 0, headingDeg: 0 },
    { wetness, waterLevelOffset: 0, churn: new ChurnMap(), soil },
  );
  const go = (seconds, input) => {
    for (let i = 0; i < seconds * 60; i++) {
      v.step({ ...emptyInput(), ...input }, dt);
      physics.step();
      v.postStep(dt);
    }
    return v.position.y;
  };
  return { v, soil, go };
}
for (const id of Object.keys(vehicles)) {
  const firm = bench(id, S.Rock);
  const level = firm.go(3, { handbrake: true });
  assert.equal(firm.soil.size, 0, id + ' marks rock');
  for (const surface of [S.Mud, S.BlackSoil, S.Sand]) {
    const { v, soil, go } = bench(id, surface);
    const parked = go(3, { handbrake: true });
    assert.ok(
      parked < level - 0.02 && parked > level - 0.13,
      id + ' parks at ' + (parked - level).toFixed(3),
    );
    // Held where it is, spinning its wheels.
    v.body.setEnabledTranslations(false, true, false, true);
    v.body.lockRotations(true, true);
    v.toggleRange();
    v.differentials.front = v.differentials.rear = true;
    const bogged = go(6, { throttle: 1 });
    const down = level - bogged;
    assert.ok(down > 0.12 && down < 0.33, id + ' is down ' + down.toFixed(3) + ' on ' + surface);
    for (const w of v.wheels) {
      const under = soil.depthAt(w.contactPoint.x, w.contactPoint.z);
      // The drawn ground is where the bottom of the tyre is.
      assert.ok(
        Math.abs(under - w.dug) < 0.03,
        id + ' tyre ' + w.dug.toFixed(3) + ', hole ' + under.toFixed(3),
      );
    }
  }
}

// Packed dirt is firm while dry. Wet, a spinning wheel digs in, and leaves a trench as it creeps forward.
for (const id of ['f150', 'shortie', 'prado']) {
  for (const [wetness, least, most] of [
    [0.05, 0, 0.001],
    [0.25, 0, 0.001],
    [0.34, 0.03, 0.12],
    [0.68, 0.08, 0.2],
    [0.96, 0.12, 0.26],
  ])
    for (const creep of [0, 0.7]) {
      const { v, soil, go } = bench(id, S.Dirt, wetness);
      go(2, { handbrake: true });
      v.toggleRange();
      v.differentials.front = v.differentials.rear = true;
      for (let i = 0; i < 300; i++) {
        v.body.setLinvel({ x: 0, y: v.body.linvel().y, z: -creep }, true);
        go(1 / 60, { throttle: 1 });
      }
      const share = creep ? 0.45 : 1;
      for (const w of v.wheels) {
        const deep = soil.depthAt(w.contactPoint.x, w.contactPoint.z);
        assert.ok(
          deep >= least * share && deep <= most,
          `${id} is ${deep.toFixed(3)} down in dirt ${wetness} wet at ${creep} m/s`,
        );
      }
    }
}

// Tracks stay behind a truck that drives off, and come back the same from a save.
const { v, soil, go } = bench('prado', S.Sand, 0.1);
go(2, { handbrake: true });
go(5, { throttle: 0.6 });
const far = -v.position.z;
assert.ok(far > 8);
const t = v.tuning.wheels[0].x;
for (let z = 4; z < far - 4; z += 0.5) {
  assert.ok(soil.depthAt(t, -z) > 0.02, 'No track ' + z + ' m along');
  assert.ok(Math.abs(soil.depthAt(0, -z)) < 0.001, 'Ground moved between the wheels');
}
const saved = JSON.parse(JSON.stringify(soil.snapshot())),
  again = new RutField();
again.restore(saved);
for (let z = 2; z < far; z += 0.37)
  assert.ok(Math.abs(again.depthAt(t, -z) - soil.depthAt(t, -z)) < 0.02, 'Saved track differs at ' + z);
for (const junk of [undefined, null, 'x', [1, 2], [0, 0, 0, NaN, 1, 1], [9e9, 0, 0, 100, 400, 100]]) {
  const field = new RutField();
  field.restore(junk);
  assert.equal(field.size, 0);
}

// The drawn ground: hollow under the tyres, unmoved elsewhere, and whole again after a fresh start.
const scene = new T.Scene();
const land = new T.Mesh(
  new T.PlaneGeometry(40, 80, 160, 100).rotateX(-Math.PI / 2),
  new T.MeshLambertMaterial(),
);
land.name = 'ford terrain';
scene.add(land);
const untouched = land.geometry.index.array.slice();
const draw = rutMesh(scene);
for (let i = 0; i < 400; i++) draw(soil, 0.05);
const tracks = scene.children.filter((o) => o.name === 'wheel tracks');
assert.ok(tracks.length > 1);
scene.updateMatrixWorld(true);
const ray = new T.Raycaster();
for (let z = 4; z < Math.min(38, far - 4); z += 0.31)
  for (const x of [t, 0, t + 1.5]) {
    ray.set(new T.Vector3(x + 0.011, 5, -z), new T.Vector3(0, -1, 0));
    const y = ray.intersectObjects([land, ...tracks], false)[0]?.point.y;
    assert.ok(
      Math.abs(y + soil.depthAt(x + 0.011, -z)) < 0.015,
      'Ground drawn at ' + y + ' at ' + x + ', ' + z,
    );
  }
draw(new RutField(), 0.05);
assert.ok(!scene.children.some((o) => o.name === 'wheel tracks'));
assert.deepEqual(land.geometry.index.array, untouched);
console.log('Sunken wheel tracks passed for', Object.keys(vehicles).length, 'vehicles');
