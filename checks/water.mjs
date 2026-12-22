import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { updateWheels, wheelUniforms } from '../crossing/tyreWater.js';

const u = wheelUniforms();
const c = {
  x: 0,
  s: 5,
  v: 2,
  spin: 0,
  yaw: 0,
  tyres: Array.from({ length: 4 }, () => ({ x: 0, s: 5, h: -0.2, depth: 0.2 })),
  trailer: { wheels: [{ contact: true, contactPoint: { x: 1, y: -0.2, z: -3 } }] },
};
updateWheels(u, c, 0);
assert.ok(u.truck.value.z > 0);
assert.equal(u.truck.value.y, -5);
assert.ok(u.hubs.value[0].w > u.hubs.value[2].w);
assert.ok(u.hubs.value[4].w > 0);
c.trailer.body = { linvel: () => ({ x: 1, z: 0 }) };
c.physics = { ground: { waterFlowAt: (x, z, out) => Object.assign(out, { x: -1.2, z: 0.1 }) } };
c.vehicle = { wheels: [{ spin: 0.8 }] };
updateWheels(u, c, 0);
assert.deepEqual(u.towTravel.value.toArray(), [1, 0]);
assert.deepEqual(u.drift.value.toArray(), [-1.2, 0.1]);
assert.deepEqual(u.churn.value.toArray(), [0.8, 0, 0, 0]);
c.v = -2;
updateWheels(u, c, 0);
assert.ok(u.hubs.value[0].w < u.hubs.value[2].w);
assert.equal(u.travel.value.y, 1);
assert.ok(u.truck.value.z > 0);
updateWheels(u, { ...c, v: 0 }, 0);
assert.equal(u.truck.value.z, 0);
updateWheels(u, { ...c, tyres: c.tyres.map((w) => ({ ...w, h: 0.3 })) }, 0);
assert.equal(u.truck.value.z, 0);
assert.ok(u.hubs.value[4].z > 0);
c.trailer = null;
updateWheels(u, c, -1);
assert.ok(u.hubs.value.every((h) => h.z === 0));

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal'],
});
try {
  for (const [track, count] of [
    ['wire', 2],
    ['tasmania', 1],
    ['fraser', 4],
    ['cape', 6],
  ]) {
    const p = await browser.newPage({
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
    });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    await p.goto(base + '?track=' + track + '&vehicle=sooty80&trailer=boat');
    if (await p.locator('#start-drive').isVisible()) await p.tap('#start-drive');
    await p.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden, null, {
      timeout: 60000,
    });
    await p.waitForTimeout(600);
    const results = await p.evaluate(() => {
      const { T, scene, draw } = window.farBeyondView();
      const sun = scene.children.find((o) => o.isDirectionalLight);
      const target = new T.WebGLRenderTarget(128, 128);
      const old = draw.getRenderTarget();
      draw.setRenderTarget(target);
      const results = [];
      scene.traverse((source) => {
        const uniforms = source.material?.uniforms;
        if (!uniforms?.hubs) return;
        // Isolate one water surface, including those outside the current view.
        const mesh = new T.Mesh(source.geometry, source.material);
        mesh.position.copy(source.position);
        mesh.quaternion.copy(source.quaternion);
        mesh.updateMatrixWorld();
        mesh.frustumCulled = false;
        const { start, count } = mesh.geometry.drawRange;
        mesh.geometry.setDrawRange(0, Infinity);
        const { position, depth, deep, depthInCreek } = mesh.geometry.attributes;
        const bed = depth || deep || depthInCreek;
        let index = 0;
        for (let i = 0; i < bed.count; i++) if (bed.getX(i) > bed.getX(index)) index = i;
        const point = new T.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld);
        const cam = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 30);
        cam.position.copy(point);
        cam.position.y += 10;
        cam.lookAt(point);
        if (uniforms.sunDepth) uniforms.sunDepth.value = sun.shadow.map.depthTexture;
        if (uniforms.lightDepth) uniforms.lightDepth.value = sun.shadow.map.depthTexture;
        const { hubs, travel, truck } = uniforms;
        truck.value.set(0, 0, 0, 0);
        travel.value.set(0, -1);
        uniforms.towTravel.value.set(0, -1);
        hubs.value.forEach((h) => h.set(0, 0, 0, 0));
        function sample(i, wet, speed) {
          hubs.value[i].set(point.x, point.z, wet, speed);
          draw.render(mesh, cam);
          const pixels = new Uint8Array(128 * 128 * 4);
          draw.readRenderTargetPixels(target, 0, 0, 128, 128, pixels);
          hubs.value[i].set(0, 0, 0, 0);
          return pixels;
        }
        const dry = sample(0, 0, 0),
          still = sample(0, 1, 0),
          moving = sample(0, 1, 1),
          trailer = sample(4, 1, 0.48);
        uniforms.drift.value.set(1.4, 0);
        const downstream = sample(0, 1, 1);
        uniforms.drift.value.set(0, 0);
        uniforms.churn.value.x = 1;
        const spinning = sample(0, 1, 0);
        uniforms.churn.value.x = 0;
        uniforms.towTravel.value.set(1, 0);
        const turning = sample(4, 1, 0.48);
        // Isolate the continuous bow between the tyres. Put its centre on
        // the deep patch so this works even on narrow, shallow crossings.
        truck.value.set(point.x, point.z + 1.95, 1, 0);
        const bow = sample(0, 0, 0);
        truck.value.set(0, 0, 0, 0);
        const diff = (a, b) => a.filter((v, i) => Math.abs(v - b[i]) > 2).length;
        mesh.geometry.setDrawRange(start, count);
        results.push([
          source.name || 'pool',
          diff(dry, still),
          diff(still, moving),
          diff(dry, trailer),
          diff(moving, downstream),
          diff(still, spinning),
          diff(trailer, turning),
          diff(dry, bow),
        ]);
      });
      draw.setRenderTarget(old);
      target.dispose();
      return results;
    });
    console.log(track, results, errors);
    assert.deepEqual(errors, []);
    assert.equal(results.length, count);
    for (const [name, ...changes] of results)
      assert.ok(
        changes.every((n) => n > 10),
        name,
      );
    await p.close();
  }
} finally {
  await browser.close();
}
