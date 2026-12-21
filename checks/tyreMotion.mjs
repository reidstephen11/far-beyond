// Run against the development server. Compare the same tyre at rest and at speed.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
try {
  const errors = [];
  const p = await browser.newPage({ viewport: { width: 960, height: 540 } });
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 800));
  });
  for (const id of ['jeep', 'shortie']) {
    await p.goto(base + '?track=coffs&vehicle=' + id);
    await p.waitForFunction(() => window.farBeyondView && document.querySelector('#load').hidden);
    await p.keyboard.press('q');
    const result = await p.evaluate(async () => {
      const { T } = window.farBeyondView();
      const v = window.farBeyondRun().vehicle;
      const { VehicleModel } = await import('./src/render/vehicleModel.ts');
      const model = new VehicleModel(v.tuning);
      model.useDirtShader();
      const test = new T.Scene();
      const root = model.wheels[1].spin;
      const sun = new T.DirectionalLight(0xffffff, 5);
      sun.position.set(1, 2, 1);
      test.add(root, sun, new T.HemisphereLight(0xffffff, 0xffffff, 1));
      const camera = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 4);
      camera.position.x = 2;
      camera.lookAt(0, 0, 0);
      const draw = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      draw.setSize(300, 300);
      const gl = draw.getContext();
      function frame(rate, angle = 0) {
        model.turnWheel(1, angle, rate);
        draw.render(test, camera);
        const pixels = new Uint8Array(300 * 300 * 4);
        gl.readPixels(0, 0, 300, 300, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return { pixels };
      }
      const still = frame(0),
        moving = frame(14.3),
        stopped = frame(0);
      // Inspect the band halfway between bead and tread for bright paint.
      const bead = model.wheels[1].mesh.geometry.userData.wheelFit.bead;
      const radius = 300 * (bead + v.tuning.wheelRadius) / 2;
      let brightest = 0;
      for (let i = 0; i < 360; i++) {
        const a = i * Math.PI / 180;
        const x = Math.floor(150 + radius * Math.cos(a));
        const y = Math.floor(150 + radius * Math.sin(a));
        const red = 4 * (x + 300 * y);
        brightest = Math.max(brightest, still.pixels[red], moving.pixels[red]);
      }
      const changes = moving.pixels.filter((x, i) => Math.abs(still.pixels[i] - x) > 8).length;
      // Turn by half a tread block between two frames. At rest the blocks visibly
      // move; spinning fast, the sleeve covers them, so the tread reads as a smear.
      const shift = (rate) => {
        const a = frame(rate, 0).pixels,
          b = frame(rate, 0.1).pixels;
        // Count only the tread band, not the rim.
        const bead = model.wheels[1].mesh.geometry.userData.wheelFit.bead;
        const inner = 300 * (bead + 0.55 * (v.tuning.wheelRadius - bead));
        return a.filter((x, i) => {
          const px = (i >> 2) % 300 - 150,
            py = Math.floor(i / 1200) - 150;
          return Math.hypot(px, py) > inner && Math.abs(b[i] - x) > 12;
        }).length;
      };
      const crawlStill = shift(0),
        crawlFast = shift(14.3);
      const sleeve = model.tyreBlurs[1].mesh;
      // Outward faces: the sleeve's normal at the top of the tread points up.
      const normals = sleeve.geometry.getAttribute('normal'),
        positions = sleeve.geometry.getAttribute('position');
      let top = 0;
      for (let i = 1; i < positions.count; i++) if (positions.getY(i) > positions.getY(top)) top = i;
      const outward = normals.getY(top) > 0.5;
      frame(1);
      const slowHidden = !sleeve.visible;
      const shot = (rate, angle) => {
        frame(rate, angle);
        return draw.domElement.toDataURL();
      };
      window.tyreShots = [shot(0, 0), shot(0, 0.1), shot(14.3, 0), shot(14.3, 0.1)];
      const rest = frame(0).pixels;
      const restored = still.pixels.every((x, i) => rest[i] === x) && !sleeve.visible;
      draw.dispose();
      return { changes, restored, brightest, crawlStill, crawlFast, outward, slowHidden };
    });
    console.log(id, result, errors);
    if (process.env.SHOTS) {
      const shots = await p.evaluate(() => window.tyreShots);
      const fs = await import('node:fs');
      shots.forEach((d, i) => fs.writeFileSync(`${process.env.SHOTS}/${id}-${i}.png`, Buffer.from(d.split(',')[1], 'base64')));
    }
    assert.deepEqual(errors, []);
    assert.ok(result.brightest < 120, id + ' has bright sidewall markings');
    assert.ok(result.changes > 100 && result.restored);
    assert.ok(result.outward && result.slowHidden, id + ' sleeve faces outward and hides at walking pace');
    assert.ok(result.crawlFast < result.crawlStill * 0.35, id + ' tread still crawls when spinning fast');
  }
} finally {
  await browser.close();
}
