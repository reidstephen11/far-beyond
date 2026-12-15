// Run with node_modules/.bin/vite-node tasmania/phone.mjs.
import assert from 'node:assert/strict';
import * as T from 'three';
import { phoneFrames } from './pacing.js';
import { roadView } from './land.js';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { createCondition } from '../src/sim/vehicle/condition.ts';

// A faster display should still draw 60 frames a second.
// At 60 Hz, an occasional late callback must not cost a second refresh.
for (const rate of [60, 90, 120, 144, 165]) {
  const draw = phoneFrames();
  const frames = [];
  for (let i = 0; i < rate * 10; i++) {
    const now = (i * 1000) / rate + (rate === 60 && i % 17 === 5 ? 7 : 0);
    if (draw(now)) frames.push(now);
  }
  assert.ok(Math.abs(frames.length - 600) <= 1, rate + ' Hz gave ' + frames.length + ' frames');
  assert.ok(frames.every((t, i) => !i || t - frames[i - 1] < 25));
  assert.ok(draw(25000));
  assert.ok(!draw(25001));
}

// Look both ways and across a flat road. Every visible vertex must still
// belong to the draw range, even within a partially visible end strip.
const road = new T.Mesh(new T.PlaneGeometry(20, 240, 10, 1200).rotateX(-Math.PI / 2));
const around = roadView(road);
const camera = new T.PerspectiveCamera(54, 2.16, 0.04, 440);
const point = new T.Vector3();
for (const row of [0, 45, 485, 677, 1199]) {
  around(row);
  for (const angle of [0, 1.3, 2.2, Math.PI]) {
    camera.position.set(0, 2, row / 5 - 120);
    camera.lookAt(5 * Math.sin(angle), 1, camera.position.z - 5 * Math.cos(angle));
    camera.updateMatrixWorld();
    road.onBeforeRender(null, null, camera);
    const g = road.geometry;
    const { start, count } = g.drawRange;
    assert.ok(start >= 0 && count >= 0 && start + count <= g.index.count);
    for (let i = Math.max(0, row - 530); i <= Math.min(row + 530, 1200); i++) {
      for (let k = 0; k <= 10; k++) {
        point.fromBufferAttribute(g.attributes.position, i * 11 + k).project(camera);
        if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1)
          assert.ok(i * 60 >= start && i * 60 <= start + count);
      }
    }
  }
}

// Compare the original colour blend with the weights sent to the phone.
// Include the glass, roof, trim, wheel rims and a complete rinse.
function model() {
  const part = () => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(18), 3));
    g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(18).fill(0.56), 3));
    g.setAttribute('tag', new T.Float32BufferAttribute([0, 1, 2, 3, 4, 5], 1));
    return new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true }));
  };
  const body = part(),
    mesh = part();
  return Object.assign(Object.create(VehicleModel.prototype), {
    body,
    wheels: [{ mesh }],
    wheelGeo: mesh.geometry,
    baseCol: body.geometry.attributes.color.array.slice(),
    wheelBaseCol: mesh.geometry.attributes.color.array.slice(),
    dirtWeight: new Float32Array([1, 0.7, 0.9, 0.14, 0.42, 0.28]),
    glass: {},
    damage: { apply() {}, cockpit: { value: false } },
  });
}
const cpu = model(),
  phone = model();
phone.useDirtShader();
const c = createCondition();
for (const amount of [1, 0.35, 0]) {
  c.dirt = { front: amount, sides: amount * 0.55, rear: amount * 0.8, wheels: amount };
  c.mudShare = amount;
  cpu.applyCondition(c);
  phone.applyCondition(c);
  for (const key of ['body', 'wheelGeo']) {
    const get = (car) => (key === 'body' ? car.body.geometry : car.wheelGeo).attributes;
    const { color, soilPickup } = get(phone);
    const { levels, colour } = phone.dirtShader;
    assert.equal(color.version, 0);
    for (let i = 0; i < color.count; i++) {
      const k = Math.min(0.85, levels[soilPickup.getX(i)] * soilPickup.getY(i));
      const blended = new T.Color().fromBufferAttribute(color, i).lerp(colour, k).toArray();
      blended.forEach((v, j) => assert.ok(Math.abs(v - get(cpu).color.array[i * 3 + j]) < 1e-6));
    }
  }
}
console.log('Phone timing, visible road rows, mud colours and rinse passed.');
