// Sharing matching corners must leave every triangle of every truck exactly as it was drawn before,
// clean, repainted, dirty, dented and repaired.
import assert from 'node:assert/strict';
import { BufferGeometry } from 'three';
import { vehicles } from '../src/data/vehicles.ts';

const context = new Proxy(
  { measureText: () => ({ width: 10, actualBoundingBoxAscent: 5, actualBoundingBoxDescent: 1 }) },
  { get: (t, k) => t[k] ?? (() => ({ addColorStop() {}, data: [] })), set: () => true },
);
globalThis.Path2D = function () {
  return context;
};
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const { VehicleModel } = await import('../src/render/vehicleModel.ts');
const { groupVehicleMaterials } = await import('../src/render/vehicleGeometry.ts');
const { cabinLight } = await import('../crossing/fj40Light.js');

/** The plain drawing order, worked out separately from the truck's own. */
function plain({ attributes, groups }) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('materialSlot', attributes.materialSlot);
  groupVehicleMaterials(geometry);
  assert.deepEqual(groups, geometry.groups);
  return geometry.index;
}
function matches(geometry, full, what) {
  const { index } = geometry;
  assert.equal(index.count, full.count);
  for (const [name, { array, itemSize }] of Object.entries(geometry.attributes))
    for (let i = 0; i < full.count; i++) {
      const a = index.getX(i) * itemSize,
        b = full.getX(i) * itemSize;
      if (a === b) continue;
      for (let k = 0; k < itemSize; k++)
        if (array[a + k] !== array[b + k]) assert.fail(`${what}: ${name} differs at corner ${i}`);
    }
}
const used = (index) => new Set(index.array).size;
const clean = { front: 0, sides: 0, rear: 0, wheels: 0 };
const muddy = { front: 0.7, sides: 0.4, rear: 0.9, wheels: 0.8 };
const dent = { x: -0.73, y: 0.7, z: -1.5, nx: 1, ny: 0, nz: 0, depth: 0.2, radius: 0.5 };
for (const [id, { tuning }] of Object.entries(vehicles)) {
  const painted = !['triton'].includes(id);
  const model = new VehicleModel(tuning, false, painted ? null : undefined);
  const body = model.body.geometry,
    wheel = model.wheels[0].mesh.geometry;
  // The game does this to the FJ40 once it's built, moving its cabin trim to another material.
  if (id === 'shortie') cabinLight(model);
  const full = plain(body);
  const check = (state) => {
    matches(body, full, id + ' ' + state);
    matches(wheel, model.wheelOrder, id + ' wheel ' + state);
  };
  check('clean');
  const [from, to] = [used(full), used(body.index)];
  assert.ok(to < from * 0.6, id + ' shares its corners');
  model.repaint('#2f6f4f');
  check('repainted');
  model.applyCondition({ dirt: muddy, mudShare: 0.4, dents: [] });
  check('dirty');
  model.applyCondition({ dirt: muddy, mudShare: 0.4, dents: [dent] });
  check('dented');
  const dented = used(body.index);
  assert.ok(dented < from * 0.8, id + ' still shares the corners a dent leaves alone');
  const scuff = { ...dent, depth: 0, z: 1 };
  const started = performance.now();
  model.applyCondition({ dirt: muddy, mudShare: 0.4, dents: [dent, scuff] });
  const took = performance.now() - started;
  check('scuffed');
  model.repaint('#8a3324');
  check('repainted with a dent');
  model.applyCondition({ dirt: clean, mudShare: 0, dents: [] });
  check('repaired');
  console.log(
    id,
    Math.round(from / 1000) + 'k corners, now',
    Math.round(to / 1000) + 'k, dented',
    Math.round(dented / 1000) + 'k, a hit takes',
    took.toFixed(1),
    'ms',
  );
}
