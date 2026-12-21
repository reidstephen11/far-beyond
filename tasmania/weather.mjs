// Run with node_modules/.bin/vite-node tasmania/weather.mjs.
import assert from 'node:assert/strict';
import * as T from 'three';
import { at } from './route.js';
import { weathering } from './panels.js';
import { wheelMarks } from './vegetation.js';
import { storm } from './storm.js';
import { spray } from './spray.js';
import { atmosphere } from './air.js';

const run = {
  s: at(28),
  x: 0,
  y: 1,
  time: 0,
  v: 5,
  spin: 0,
  yaw: 0,
  phase: 'driving',
  tyres: Array.from({ length: 4 }, (_, i) => ({
    x: i % 2 ? 1 : -1,
    h: 0,
    s: i < 2 ? 5 : 3,
    soft: 0.96,
    contact: true,
    depth: i % 2 ? 0.09 : 0.48,
  })),
  vehicle: { wheels: Array.from({ length: 4 }, () => ({ spin: 0 })) },
};
const mud = weathering(),
  dt = 1 / 60;
for (let i = 0; i < 200; i++) mud.update(run, dt);
assert.ok(mud.coat.x > 0.7 && mud.coat.x > mud.coat.y);
const dirty = mud.coat.x;
run.s = at(321);
for (let i = 0; i < 180; i++) mud.update(run, dt);
assert.ok(mud.coat.x < dirty * 0.15 && mud.rinse.x > mud.rinse.y);
mud.update({ ...run }, 0);
assert.equal(mud.coat.length(), 0);

const grass = wheelMarks(),
  tufts = new T.InstancedMesh(new T.PlaneGeometry(), new T.MeshBasicMaterial(), 2);
tufts.setMatrixAt(0, new T.Matrix4().makeTranslation(-1, 0, -5));
tufts.setMatrixAt(1, new T.Matrix4().makeTranslation(4, 0, -5));
grass.add(tufts);
const pressed = tufts.geometry.attributes.pressed;
grass.press(10, run);
assert.ok(pressed.getX(0) > 10 && pressed.getZ(0) < 0);
assert.equal(pressed.getX(1), 0);
grass.press(11, { ...run, tyres: [] });
assert.equal(pressed.getX(0), 0);

const effects = new T.Scene(),
  splash = spray(effects);
const [sheet, drops] = effects.children;
for (let i = 0; i < 90; i++) splash(run, dt, run.v, 0, 1);
const hubs = sheet.geometry.attributes.hub;
assert.ok(sheet.visible && Math.abs(hubs.getW(0)) > Math.abs(hubs.getW(2)));
assert.ok(hubs.getW(0) < 0 && hubs.getW(1) > 0);
assert.ok(drops.geometry.drawRange.count > 20);
assert.ok(drops.geometry.attributes.position.array.every(Number.isFinite));
run.v = -4;
splash(run, dt, 4, 0, 1);
assert.ok(Math.abs(hubs.getW(0)) < Math.abs(hubs.getW(2)));
// Both the direction of travel and the fan's side reverse, so spray
// still leaves the outside of each tyre.
assert.ok(hubs.getW(2) > 0 && hubs.getW(3) < 0);
run.v = 0;
for (let i = 0; i < 60; i++) splash(run, dt, 0, 0, 1);
assert.ok(!sheet.visible);
assert.equal(drops.geometry.drawRange.count, 0);

// Clear creek spray leaves dry wheels to the track's usual dust effect.
const creek = new T.Scene();
const clearSpray = spray(creek, false);
const [fan, sprayDrops] = creek.children;
const crossing = { ...run, v: 4, tyres: run.tyres.map((w) => ({ ...w, depth: 0 })) };
for (let i = 0; i < 30; i++) clearSpray(crossing, dt, 4, 0, 1);
assert.equal(fan.visible, false);
assert.equal(sprayDrops.geometry.drawRange.count, 0);
crossing.tyres[0].depth = 0.36;
for (let i = 0; i < 30; i++) clearSpray(crossing, dt, 4, 0, 1);
assert.ok(fan.visible && sprayDrops.geometry.drawRange.count > 0);
assert.equal(fan.geometry.attributes.hub.getW(1), 0);

const scene = new T.Scene(),
  sun = new T.DirectionalLight(),
  sky = new T.HemisphereLight();
scene.fog = new T.FogExp2(0xa4b4b6, 0.03);
scene.background = new T.Color();
const rain = atmosphere(scene, sun, sky);
let thunder = 0;
const sound = {
  playAmbience() {
    thunder++;
    return true;
  },
};
const mix = (enabled) => storm(run, { ambience: {} }, sound, enabled);
mix(true);
rain(0, run);
const normal = sun.intensity;
run.time = run.thunder - 1.12;
rain(run.time, run);
assert.ok(sun.intensity > normal && thunder === 0);
run.time += 1.13;
mix(true);
assert.equal(thunder, 1);
assert.ok(run.thunder > run.time + 15);
run.time = run.thunder + 0.1;
mix(false);
assert.ok(run.thunder > run.time && thunder === 1);
console.log('Wheel spray, mud, creek rinse, crushed grass, retry and lightning checks passed.');
