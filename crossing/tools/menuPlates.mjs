// Takes the menu backgrounds in public/garage/places: each track with no vehicle in it, seen by the
// camera that paintPreview.js uses, so a repainted vehicle can be drawn standing there.
//
//   npm run dev
//   node crossing/tools/menuPlates.mjs smoko out/smoko 612,0,205 [more spots]
//
// A spot is metres up the track, metres right of its centre line, and the vehicle's heading in
// degrees (0 faces up the track). Each writes out/smoko-0.png and prints its line for menuPlaces.js.
// Choose fairly level ground with nothing between the camera and the vehicle.
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [track, out, ...spots] = process.argv.slice(2);
const width = Number(process.env.WIDTH || 2048);
const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.on('pageerror', (e) => console.error(e.message));
  await page.addInitScript(() => {
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => (window.held ? 0 : next(f));
  });
  const start = process.env.START ? '&start=' + process.env.START : '';
  await page.goto(`${base}?intro=off&track=${track}&vehicle=jeep${start}`);
  await page.waitForFunction(() => window.farBeyondView && window.farBeyondRun?.(), null, {
    timeout: 240000,
    polling: 300,
  });
  await page.waitForTimeout(3000);
  // Move the parked vehicle out of the way, with its shadow and the dark patch under it.
  await page.evaluate(async () => {
    const { step } = await import('/far-beyond/crossing/simulation.js');
    const c = window.farBeyondRun();
    c.phase = 'driving';
    c.vehicle.teleport({ x: c.x, y: c.y + 200, z: -c.s - 340, headingDeg: 0 });
    for (let i = 0; i < 5; i++) step(c, { drive: 0, axis: 0, handbrake: true });
  });
  // The shadow follows in the next frames.
  await page.waitForTimeout(2500);
  await page.evaluate(() => (window.held = true));
  await page.waitForTimeout(800);
  for (const [i, spot] of spots.entries()) {
    const [picture, line, rough] = await page.evaluate(
      async ([spot, width]) => {
        const { T, scene, cam, draw, updateScenery, surroundings } = window.farBeyondView();
        const { road, ground } = await import('/far-beyond/crossing/drive.js');
        const { view } = await import('/far-beyond/crossing/menuPlaces.js');
        const [s, u, heading] = spot.split(',').map(Number);
        const x = road(s) + u;
        const turn = new T.Matrix4().makeRotationY((-heading * Math.PI) / 180);
        // Rest the vehicle's level floor on the four wheels' average height.
        const wheels = [-0.75, 0.75].flatMap((a) =>
          [-1.35, 1.35].map((b) => {
            const w = new T.Vector3(a, 0, b).applyMatrix4(turn);
            return ground(x + w.x, s - w.z);
          }),
        );
        const floor = wheels.reduce((a, b) => a + b) / 4;
        const c = window.farBeyondRun();
        surroundings(2, c);
        const at = Object.create(c, Object.getOwnPropertyDescriptors({ x, s, y: floor + 1, trailer: null }));
        surroundings(2, at);
        const lens = view(new T.PerspectiveCamera());
        cam.position
          .copy(lens.position)
          .applyMatrix4(turn)
          .add(new T.Vector3(x, floor, -s));
        cam.lookAt(new T.Vector3(0, lens.userData.aim, 0).add(new T.Vector3(x, floor, -s)));
        cam.clearViewOffset();
        cam.near = 0.1;
        cam.projectionMatrix.copy(lens.projectionMatrix);
        cam.projectionMatrixInverse.copy(lens.projectionMatrixInverse);
        cam.updateMatrixWorld();
        const keep = cam.updateProjectionMatrix;
        cam.updateProjectionMatrix = () => {};
        updateScenery(cam);
        const sun = scene.children.find((o) => o.isDirectionalLight);
        const sky = scene.children.find((o) => o.isHemisphereLight);
        const toSun = sun.position.clone().sub(sun.target.position).normalize();
        sun.target.position.set(x, floor, -s);
        sun.position.copy(sun.target.position).addScaledVector(toSun, 40);
        sun.target.updateMatrixWorld();
        sun.shadow.needsUpdate = true;
        draw.shadowMap.needsUpdate = true;
        draw.setPixelRatio(1);
        draw.setSize(width, Math.round(width / lens.userData.shape), false);
        draw.render(scene, cam);
        cam.updateProjectionMatrix = keep;
        toSun.applyMatrix4(turn.invert());
        const hex = (colour) => '0x' + colour.getHexString();
        const n = (v) => Number(v.toFixed(2));
        return [
          draw.domElement.toDataURL('image/png'),
          `{ sun: [${toSun.toArray().map(n).join(', ')}], light: [${hex(sun.color)}, ${n(sun.intensity)}], ` +
            `sky: [${hex(sky.color)}, ${hex(sky.groundColor)}, ${n(sky.intensity)}] }, // ${spot}`,
          wheels.map((w) => n(w - floor)),
        ];
      },
      [spot, width],
    );
    writeFileSync(`${out}-${i}.png`, Buffer.from(picture.split(',')[1], 'base64'));
    console.log(line, 'wheels', rough.join(' '));
  }
} finally {
  await browser.close();
}
