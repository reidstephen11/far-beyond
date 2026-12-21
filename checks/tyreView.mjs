// Run against npm run dev. Put a strip of real tree bark in front of the lens.
// Right against the lens it clears everywhere. A little further out it clears
// only where it covers the truck. Right beside the doors it stays 35% visible.
// Check the same effect beside the quad trailer and leave the base solid.
// A spray of leaves across a door and hanging below it clears as a whole. The
// same spray ahead of the bumper stays.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
const errors = [];
let distant = 0,
  beside = 0;
try {
  for (const [track, preset, phone, plants] of [
    ['cape', 'follow', true, ['sedge']],
    ['tasmania', 'rear', false, ['fern', 'sedge']],
    ['fraser', 'frontRight', true, ['fern', 'grass-tree-crown', 'sedge']],
    ['wire', 'frontRight', false, ['bank leaves', 'grass']],
    ['glasshouse', 'follow', true, ['grass']],
    ['moab', 'follow', true, []],
    ['coffs', 'frontLeft', false, ['fern', 'sedge']],
  ]) {
    const page = await browser.newPage({
      viewport: phone ? { width: 844, height: 390 } : { width: 1024, height: 576 },
      isMobile: phone,
      hasTouch: phone,
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    if (phone)
      await page.addInitScript(() =>
        localStorage.setItem('far-beyond-settings', JSON.stringify({ picture: 'low' })),
      );
    const rig = track === 'glasshouse' ? 'gq&trailer=quad' : 'sooty80';
    await page.goto(base + '?vehicle=' + rig + '&track=' + track);
    await page.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden, null, {
      timeout: 60000,
    });
    await page.evaluate((p) => window.farBeyondView().chase.selectPreset(p), preset);
    // The camera eases into the selected angle over several frames.
    await page.waitForTimeout(1100);
    const result = await page.evaluate(() => {
      const { T, scene, cam, draw, clearTyres, chase } = window.farBeyondView();
      const run = window.farBeyondRun();
      // Keep the chosen angle, but put the camera far enough back that the
      // foreground strip is clear of both vehicles even on the closer presets.
      const target = new T.Vector3(run.x, run.y + 0.45, -run.s);
      if (run.trailer) {
        // Look along the tow so the side sample clears the trailer too.
        cam.position.copy(target).add(new T.Vector3(0, 6, 16));
      } else cam.position.sub(target).setLength(12).add(target);
      cam.lookAt(target);
      clearTyres(cam, run, chase.preset);
      const plants = new Map();
      scene.traverse(({ material }) => {
        if (material?.stencilFunc === T.NotEqualStencilFunc) plants.set(material.name, material);
      });
      if (!plants.has('bark')) throw Error('Tree trunks have no view protection');
      const geo = new T.PlaneGeometry(8, 4);
      // Tasmanian bark has a wind effect. Hold the test strip still at the lens.
      geo.setAttribute('groundY', new T.InstancedBufferAttribute(new Float32Array([cam.position.y + 20]), 1));
      const strip = new T.InstancedMesh(geo, plants.get('bark'), 1);
      strip.renderOrder = 2;
      strip.frustumCulled = false;
      strip.setColorAt(0, new T.Color('#ff00ff'));
      strip.setMatrixAt(0, cam.matrixWorld.clone().multiply(new T.Matrix4().makeTranslation(0, 0, -1.7)));
      const gl = draw.getContext(),
        pixel = new Uint8Array(4);
      let baseY;
      function sample(x = 0, y = 0) {
        draw.render(scene, cam);
        function read(x, y = gl.drawingBufferHeight >> 1) {
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          return [...pixel];
        }
        return {
          spot: read(x, y),
          centre: read(gl.drawingBufferWidth >> 1),
          foot: baseY && read(gl.drawingBufferWidth >> 1, baseY),
          side: read(gl.drawingBufferWidth >> 3),
          high: read(gl.drawingBufferWidth >> 3, (gl.drawingBufferHeight * 0.85) | 0),
        };
      }
      const original = sample();
      scene.add(strip);
      function at(distance, scale = 1) {
        const m = new T.Matrix4().makeTranslation(0, 0, -distance).scale(new T.Vector3(scale, scale, 1));
        strip.setMatrixAt(0, cam.matrixWorld.clone().multiply(m));
        strip.instanceMatrix.needsUpdate = true;
        const shown = sample();
        clearTyres(cam, run, 'cockpit');
        const unfiltered = sample();
        clearTyres(cam, run, chase.preset);
        return { shown, unfiltered };
      }
      // Against the lens: clears everywhere.
      const lens = at(0.6);
      // Between the lens and the truck: clears over the truck, stays beside it.
      const near = at(1.7);
      // Level with the truck, and well beyond it: stays beside it.
      const tyre = run.tyres[0];
      const truck = cam.position.distanceTo(new T.Vector3(tyre.x, tyre.h, -tyre.s));
      // Cover the same field of view at both distances.
      const level = at(truck, truck / 2);
      const far = at(truck + 8, (truck + 8) / 2);
      // One spray of leaves, filled in so that every pixel of it counts.
      const leaf = new T.PlaneGeometry();
      leaf.setAttribute('groundY', geo.attributes.groundY);
      const spray = new T.InstancedMesh(leaf, plants.get('canopy'), 1);
      spray.renderOrder = 2;
      spray.frustumCulled = false;
      spray.setColorAt(0, new T.Color('#ff00ff'));
      function leavesAt(centre, size) {
        const alpha = spray.material.alphaTest;
        spray.material.alphaTest = 0;
        strip.visible = false;
        spray.setMatrixAt(
          0,
          new T.Matrix4().compose(centre, cam.quaternion, new T.Vector3(size, size, size)),
        );
        spray.instanceMatrix.needsUpdate = true;
        const spot = centre.clone().project(cam);
        const x = Math.floor(((spot.x + 1) * gl.drawingBufferWidth) / 2),
          y = Math.floor(((spot.y + 1) * gl.drawingBufferHeight) / 2);
        const bare = sample(x, y);
        scene.add(spray);
        const shown = sample(x, y);
        clearTyres(cam, run, 'cockpit');
        const unfiltered = sample(x, y);
        clearTyres(cam, run, 'follow');
        scene.remove(spray);
        spray.material.alphaTest = alpha;
        strip.visible = true;
        return { bare, shown, unfiltered };
      }
      // Park the strip across the door. Use a side camera and compare with
      // the same pixels when the strip is absent and when it is solid.
      // Isolate the vehicles for the low sample. A bank between the camera
      // and the strip can otherwise hide the very bottom of the test trunk.
      for (const obj of scene.children) {
        if (obj.isLight || obj === strip || obj.name === 'Quad Run') continue;
        if (!obj.getObjectByName('body-cabin-and-equipment')) obj.visible = false;
      }
      function besideBody(body) {
        const origin = new T.Vector3().copy(body.translation());
        const right = new T.Vector3(1, 0, 0).applyQuaternion(body.rotation());
        const aim = origin.clone().add(new T.Vector3(0, 0.52, 0));
        cam.position.copy(aim).addScaledVector(right, 6);
        cam.lookAt(aim);
        clearTyres(cam, run, 'follow');
        const foot = aim.clone().addScaledVector(right, 1.32);
        foot.y = run.tyres.reduce((sum, t) => sum + t.h, 0) / 4 + 0.08;
        const foot0 = foot.clone();
        baseY = Math.floor(((foot.project(cam).y + 1) * gl.drawingBufferHeight) / 2);
        strip.visible = false;
        const bare = sample();
        strip.visible = true;
        const tree = at(4.68);
        // From the middle of the door down past the tyres, close to the panels.
        const across = aim.clone().addScaledVector(right, 1.32);
        across.y = (aim.y + foot0.y) / 2;
        const hanging = leavesAt(across, 2.2 * (aim.y - foot0.y));
        // The same distance away, but ahead of the bumper.
        const ahead = new T.Vector3(0, 0, -4.6).applyQuaternion(body.rotation());
        const clear = leavesAt(aim.clone().add(ahead).lerp(cam.position, 0.22), 0.8);
        return { bare, hanging, clear, ...tree };
      }
      const door = besideBody(run.vehicle.body);
      const tow = run.trailer && besideBody(run.trailer.body);
      scene.remove(strip);
      strip.dispose();
      geo.dispose();
      spray.dispose();
      leaf.dispose();
      return { names: [...plants.keys()].sort(), original, lens, near, level, far, door, tow };
    });
    for (const body of track === 'glasshouse' ? ['door', 'tow'] : ['door']) {
      const { bare, shown, unfiltered, hanging } = result[body];
      const at = track + ' ' + body;
      assert.notDeepEqual(hanging.bare.centre, hanging.unfiltered.centre, at + ' missing leaves over panels');
      assert.deepEqual(hanging.bare.centre, hanging.shown.centre, at + ' leaves blocked panels');
      assert.notDeepEqual(hanging.bare.foot, hanging.unfiltered.foot, at + ' missing leaves below panels');
      assert.deepEqual(hanging.bare.foot, hanging.shown.foot, at + ' leaves cut off along the sill');
      if (body === 'door') {
        const { clear } = result[body];
        assert.notDeepEqual(clear.bare.spot, clear.unfiltered.spot, track + ' missing leaves ahead');
        assert.deepEqual(clear.unfiltered.spot, clear.shown.spot, track + ' leaves ahead of truck vanished');
        assert.notDeepEqual(bare.foot, unfiltered.foot, track + ' missing trunk base');
        assert.deepEqual(shown.foot, unfiltered.foot, track + ' faded trunk base');
      }
      const distances = bare.centre.slice(0, 3).map((c, i) => unfiltered.centre[i] - c);
      assert.ok(
        distances.some((d) => Math.abs(d) > 25),
        track + ' missing strip at ' + body,
      );
      distances.forEach((d, i) => {
        const expected = bare.centre[i] + 0.35 * d;
        assert.ok(
          Math.abs(shown.centre[i] - expected) <= 3,
          track + ' ' + body + ' ' + JSON.stringify(result[body]),
        );
      });
    }
    assert.deepEqual(result.names, ['bark', 'canopy', ...plants].sort(), track);
    const { original, lens, near, level, far } = result;
    assert.notDeepEqual(
      original.centre,
      near.unfiltered.centre,
      track + ' test strip must be visible from the cab',
    );
    assert.deepEqual(
      near.shown.centre,
      original.centre,
      track + ' tree between the lens and the truck stayed',
    );
    assert.notDeepEqual(original.side, near.unfiltered.side, track + ' missing side strip');
    assert.deepEqual(
      near.shown.side,
      near.unfiltered.side,
      track + ' tree beside the line of sight disappeared',
    );
    assert.notDeepEqual(original.side, lens.unfiltered.side, track + ' missing lens strip');
    assert.deepEqual(lens.shown.side, original.side, track + ' bush against the lens stayed');
    // Terrain can hide the level and distant strips. Check them wherever they show.
    if (level.unfiltered.side.join() !== original.side.join()) {
      assert.deepEqual(
        level.shown.side,
        level.unfiltered.side,
        track + ' tree level with the truck disappeared',
      );
      beside++;
    }
    if (far.unfiltered.high.join() !== original.high.join()) {
      assert.deepEqual(far.shown.high, far.unfiltered.high, track + ' distant tree disappeared');
      distant++;
    }
    console.log(track, preset, 'clear', result.names);
    await page.close();
  }
  assert.ok(distant > 0, 'no track showed the distant strip');
  assert.ok(beside > 0, 'no track showed the strip level with the truck');
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
