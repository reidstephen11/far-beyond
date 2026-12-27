// The front of the Holden Rodeo: node_modules/.bin/vite-node checks/rodeo.mjs
import assert from 'node:assert/strict';
import { DoubleSide, Raycaster, Vector3 } from 'three';
import { vehicles } from '../src/data/vehicles.ts';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { vehicleLooks } from '../src/render/vehicleLooks.ts';

// The door and lamp artwork is drawn on a canvas, which Node doesn't have.
const pen = new Proxy(
  {},
  {
    get: (_, key) =>
      key === 'measureText'
        ? () => ({ width: 100, actualBoundingBoxAscent: 70 })
        : () => ({ addColorStop() {} }),
    set: () => true,
  },
);
globalThis.document ??= { createElement: () => ({ getContext: () => pen }) };
globalThis.Path2D ??= class {};

const model = new VehicleModel(vehicles.rodeo.tuning, true);
for (const attr of Object.values(model.body.geometry.attributes))
  assert.ok(attr.array.every(Number.isFinite));
const first = (origin, direction) =>
  new Raycaster(origin, direction.normalize()).intersectObject(model.body)[0];

// The headlight beams start at the headlamp glass.
for (const { x, y, z } of vehicleLooks.rodeo.lamps.head) {
  const hit = first(new Vector3(x, y, -2.36), new Vector3(0, 0, 1));
  assert.equal(hit.face.materialIndex, M.Headlamp);
  assert.ok(Math.abs(hit.point.z - z) < 0.03, `lamp at ${hit.point.z}`);
}
// The nose is the same on both sides.
for (let x = 0.05; x < 0.84; x += 0.1)
  for (let y = 0.31; y < 0.66; y += 0.06) {
    const [l, r] = [-1, 1].map((s) => first(new Vector3(s * x, y, -2.36), new Vector3(0, 0, 1))?.point.z);
    assert.ok(l === r || Math.abs(l - r) < 0.02, `uneven at ${x.toFixed(2)}, ${y.toFixed(2)}: ${l} ${r}`);
  }

// Panels are drawn from one side only, so none of the front may show its back.
const materials = [model.body.material].flat();
const oneSided = materials.map((m) => m.side !== DoubleSide);
materials.forEach((m) => (m.side = DoubleSide));
let looks = 0;
const backs = [];
for (const height of [0.1, 0.6, 1.8])
  for (let turn = -110; turn <= 110; turn += 22) {
    const a = (turn * Math.PI) / 180,
      from = new Vector3(5 * Math.sin(a), height, -1.8 - 5 * Math.cos(a));
    for (let x = -0.84; x <= 0.85; x += 0.14)
      for (let y = 0.3; y < 0.72; y += 0.08)
        for (const z of [-2.25, -1.9]) {
          const way = new Vector3(x, y, z).sub(from).normalize();
          const hit = first(from, way);
          looks++;
          if (hit && oneSided[hit.face.materialIndex] && hit.face.normal.dot(way) > 0.02)
            backs.push(hit.point.toArray().map((v) => v.toFixed(2)) + ' ' + hit.face.materialIndex);
        }
  }
assert.ok(
  backs.length / looks < 0.002,
  `${backs.length} of ${looks} looks land on the back of a panel, such as ${backs.slice(0, 12).join(' / ')}`,
);
const triangles = model.body.geometry.index.count / 3;
model.dispose();
console.log(`The Rodeo's lamps, panels and symmetry passed (${triangles} triangles).`);
