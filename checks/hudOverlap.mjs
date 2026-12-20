// Phone HUD crowding: a Clean sheet run with the truck rolled on its side, so the run clock,
// the tilt gauges, the recovery prompts, the 4WD lamps and the manual gearbox all show at once.
// Held upright and sideways, stick on either side. Fails if any two of them overlap.
// Needs the dev server (window.farBeyondRun). OUT=folder saves screenshots.
import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';

const base = process.env.URL || 'http://127.0.0.1:5173/far-beyond/';
const out = process.env.OUT;
const only = process.env.ONLY;
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--mute-audio', '--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'],
});
// Steve's Android phone (about 692 × 290 sideways in the browser), an iPhone, both upright.
const sizes = [
  ['landscape', 692, 290],
  ['landscape-wide', 844, 390],
  ['portrait', 329, 673],
  ['portrait-tall', 390, 844],
];
const groups = {
  run: '.crawl-run',
  prompts: '.prompts .prompt',
  gauges: '.crawl-gauges',
  dials: '.inst-cluster',
  compass: '.inst-compass',
  lamps: '.inst-lamps .lamp',
  stack: '.hud-stack > .paper:not(.hidden), .alert-rail .alerts > *',
  notices: '.notices .toasts > *, .notices .discovery > *',
  buttons: '.touch-controls .touch-btn, .touch-stick-base, .touch-shifter, .camera-help button',
};
const failures = [];
try {
  for (const swap of [false, true])
    for (const [name, width, height] of sizes) {
      const label = `${swap ? 'stick right' : 'stick left'} ${name}`;
      if (only && !label.includes(only)) continue;
      const p = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true });
      p.on('pageerror', (e) => failures.push(`${label}: ${e.message}`));
      await p.addInitScript((right) => {
        localStorage.setItem('far-beyond-settings', JSON.stringify({ gearbox: 'manual' }));
        localStorage.setItem('far-beyond-right', String(right));
      }, swap);
      await p.goto(base + '?track=coffs&challenge=clean');
      await p.waitForSelector('#start-drive');
      await p.tap('#start-drive');
      await p.waitForSelector('#load', { state: 'hidden', timeout: 90000 });
      await p.waitForSelector('.touch-shifter:not([hidden])');
      assert.equal(await p.evaluate(() => document.body.classList.contains('touch-swap')), swap);
      // Set off (the clock runs), then tip the truck onto its side.
      await p.evaluate(() => {
        const c = window.farBeyondRun();
        c.phase = 'driving';
        const v = c.vehicle;
        const q = v.body.rotation();
        const t = v.body.translation();
        const a = (80 * Math.PI) / 360;
        const r = { x: 0, y: 0, z: Math.sin(a), w: Math.cos(a) };
        v.body.setTranslation({ x: t.x, y: t.y + 1, z: t.z }, true);
        v.body.setRotation(
          {
            w: q.w * r.w - q.z * r.z,
            x: q.x * r.w + q.y * r.z,
            y: q.y * r.w - q.x * r.z,
            z: q.w * r.z + q.z * r.w,
          },
          true,
        );
      });
      await p.waitForTimeout(3000);
      // Freeze the frame, with a full row of lamps like a locked, aired-down, damaged truck.
      await p.evaluate(() => {
        window.requestAnimationFrame = () => 0;
      });
      await p.waitForTimeout(200);
      await p.evaluate(() => {
        document.querySelector('.inst-lamps').innerHTML = [
          'C LOCK',
          'LOW',
          'F LOCK',
          'R LOCK',
          'HIGH BEAM',
          '18 psi',
          'ENGINE 60%',
        ]
          .map((t) => `<span class="lamp amber">${t}</span>`)
          .join('');
      });
      await p.waitForTimeout(100);
      if (out) await p.screenshot({ path: `${out}/${label.replace(/ /g, '-')}.png` });
      const state = await p.evaluate(() => ({
        run: document.querySelector('.crawl-run').innerText.replace(/\s+/g, ' '),
        prompts: document.querySelectorAll('.prompts .prompt').length,
        gauges: !document.querySelector('.crawl-gauges').closest('.hidden,[hidden]'),
      }));
      assert.match(state.run, /Clean sheet/, `${label}: no run clock`);
      assert.ok(state.prompts >= 1, `${label}: no recovery prompt`);
      assert.ok(state.gauges, `${label}: no tilt gauges`);
      const boxes = await p.evaluate((groups) => {
        const list = [];
        const vw = innerWidth;
        for (const [group, sel] of Object.entries(groups))
          document.querySelectorAll(sel).forEach((el, i) => {
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0) return;
            if (el.closest('.hidden,[hidden]')) return;
            const id = `${group}[${i}] "${(el.innerText || el.className).replace(/\s+/g, ' ').trim().slice(0, 24)}"`;
            if (r.left < -1 || r.right > vw + 1) list.push({ offscreen: id });
            list.push({ group, id, x: r.left, y: r.top, r: r.right, b: r.bottom });
          });
        return list;
      }, groups);
      const hits = boxes.filter((b) => b.offscreen).map((b) => `${b.offscreen} runs off the screen`);
      const solid = boxes.filter((b) => !b.offscreen);
      for (let i = 0; i < solid.length; i++)
        for (let j = i + 1; j < solid.length; j++) {
          const a = solid[i];
          const c = solid[j];
          if (a.group === c.group) continue;
          const w = Math.min(a.r, c.r) - Math.max(a.x, c.x);
          const h = Math.min(a.b, c.b) - Math.max(a.y, c.y);
          if (w > 2 && h > 2) hits.push(`${a.id} × ${c.id}`);
        }
      if (hits.length) failures.push(`${label}:\n  ` + hits.join('\n  '));
      await p.close();
    }
} finally {
  await browser.close();
}
if (failures.length) console.log(failures.join('\n'));
assert.equal(failures.length, 0, 'HUD pieces overlap on a phone');
console.log('hudOverlap ok');
