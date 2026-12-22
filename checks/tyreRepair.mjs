// node_modules/.bin/vite-node checks/tyreRepair.mjs
// Fixes cut tyres on a parked truck. Nothing here drives the track.
import assert from 'node:assert/strict';
import * as T from 'three';
globalThis.location = { pathname: '/ridge.html', search: '' };
globalThis.document = {
  createElement: () => ({
    getContext: () =>
      new Proxy({ createImageData: () => ({ data: { set() {} } }) }, { get: (t, k) => t[k] || (() => {}) }),
  }),
};
const { init, create, operate, step } = await import('../crossing/simulation.js');
const { offer, reportCut, tyreJob, workLabel } = await import('../crossing/tyreWork.js');
const { world } = await import('../crossing/world.js');
const { challenges } = await import('../challenges/challenge.js');
const { damageTuning } = await import('../src/data/damage.ts');

const R = await init();
const { obstacles } = world(new T.Scene());
const dt = 1 / 60;
function parked(trailer = false) {
  const c = create(R, obstacles, 'shortie');
  if (trailer) c.towQuad();
  c.phase = 'driving';
  return c;
}
function cut(c, wheel, fault, air = 0) {
  const k = c.vehicle.condition;
  k.tyreFault[wheel] = fault;
  k.tyreTarget[wheel] = 0;
  k.tyres[wheel] = air;
}
/** Seconds the job takes, checking that a held throttle doesn't move the truck. */
function finish(c) {
  assert.ok(c.tools.repair);
  const from = { ...c.vehicle.body.translation() };
  const began = c.time;
  while (c.tools.repair && c.time - began < 60) step(c, { drive: 1 }, dt);
  const to = c.vehicle.body.translation();
  assert.ok(Math.hypot(to.x - from.x, to.z - from.z) < 0.3, 'the truck stays parked');
  return c.time - began;
}
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.1, a + ' is not ' + b);
const { plugSeconds, spareSeconds } = damageTuning.repair;

{
  const c = parked();
  const k = c.vehicle.condition;
  assert.deepEqual([k.spares, k.plugs], [1, 3]);
  assert.equal(operate(c, 'mend'), 'All tyres are sound');
  assert.equal(offer(c), null);

  cut(c, 0, 'puncture', 0.6);
  assert.equal(workLabel(c), 'Plug front left tyre');
  operate(c, 'mend');
  near(finish(c), plugSeconds);
  assert.deepEqual([k.tyres[0], k.tyreTarget[0], k.tyreFault[0], k.plugs, k.spares], [1, 1, 'none', 2, 1]);
  assert.match(c.tyreNews, /plugged/);

  // The spare goes on the torn tyre, even with a flatter one that a plug can fix.
  cut(c, 3, 'sidewall', 0);
  assert.equal(offer(c).kind, 'spare');
  operate(c, 'mend');
  assert.equal(workLabel(c), 'Stop tyre work');
  near(finish(c), spareSeconds);
  assert.deepEqual([k.tyres[3], k.tyreFault[3], k.plugs, k.spares], [1, 'none', 2, 0]);

  // With no spare left, a punctured tyre is still offered before a torn one.
  cut(c, 1, 'rim', 0);
  assert.match(operate(c, 'mend'), /No spare/);
  assert.equal(offer(c), null);
  cut(c, 2, 'puncture', 0.8);
  assert.deepEqual([tyreJob(c).wheel, tyreJob(c).kind], [2, 'plug']);

  // Stopping early uses nothing.
  operate(c, 'mend');
  step(c, {}, dt);
  assert.equal(operate(c, 'mend'), 'Tyre work stopped');
  assert.equal(c.tools.repair, null);
  assert.equal(k.plugs, 2);

  // Being dragged stops the work.
  operate(c, 'mend');
  c.vehicle.body.setLinvel({ x: 0, y: 0, z: -4 }, true);
  step(c, {}, dt);
  assert.equal(c.tools.repair, null);
  assert.match(c.tyreNews, /moved/);
  c.vehicle.body.setLinvel({ x: 0, y: 0, z: -4 }, true);
  assert.match(operate(c, 'mend'), /Stop/);
  c.vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  c.depth = 1;
  assert.match(operate(c, 'mend'), /deep/);
}
{
  // Out of plugs, the spare fixes a puncture.
  const c = parked();
  c.vehicle.condition.plugs = 0;
  cut(c, 2, 'puncture');
  assert.equal(workLabel(c), 'Fit spare rear left');
}
{
  const c = parked(true);
  c.trailer.tyres[1] = 0;
  assert.equal(workLabel(c), 'Plug trailer tyre');
  operate(c, 'mend');
  finish(c);
  assert.deepEqual([...c.trailer.tyres], [1, 1]);
  assert.equal(c.vehicle.condition.plugs, 2);
  // The truck's spare is no use on the trailer.
  c.vehicle.condition.plugs = 0;
  c.trailer.tyres[0] = 0;
  assert.equal(operate(c, 'mend'), 'No plugs left');
}
{
  const c = parked();
  challenges.leak.prepare(c, 'shortie');
  cut(c, 1, 'puncture');
  assert.match(operate(c, 'mend'), /Slow leak/);
  assert.equal(offer(c), null);
  reportCut(c, { part: 'tyre', wheel: 1, fault: 'puncture' });
  assert.equal(c.tyreNews, 'Front right tyre punctured');
}
console.log('Plugs, spare, trailer tyre, cancelling and refusals passed.');
