import * as T from 'three';
import { groundTiles } from '../flinders/tiles.js';
import { daylight } from '../flinders/daylight.js';
import { pictures } from '../flinders/pictures.js';
import { axle } from '../flinders/ground.js';
import { breeze } from '../flinders/trees.js';
import { ground } from './grid.js';
import { waterAt, out } from './terrain.js';
import { dig, soilMaterial } from './ground.js';
import { sky, sunward, haze } from './sky.js';
import { trees } from './trees.js';
import { plants } from './plants.js';
import { water } from './water.js';
import { outpost } from './outpost.js';

const { sin, cos } = Math;
export function landscape(scene, sun) {
  const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  const g = ground(),
    height = g.height;
  const obstacles = [{ terrain: true, points: g.position, indices: g.index }];
  // How far under water each point lies, for the dark line along the banks.
  const under = new Float32Array(g.count);
  for (let i = 0; i < g.count; i++) {
    const level = waterAt(g.position[3 * i], -g.position[3 * i + 2]);
    under[i] = level === null ? -2 : level - g.position[3 * i + 1];
  }
  const light = daylight(g, { distance: out, edge: 322, toSun: sunward });
  const tiles = groundTiles(scene, g, light, soilMaterial(), { under: new T.BufferAttribute(under, 1) });

  const plain = !scene.userData.weather;
  scene.fog = new T.FogExp2(haze.getHex(), 0.00095);
  scene.background.copy(haze);
  const dome = plain ? sky(scene) : null;
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.intensity = 1.75;
  hemi.color.setHex(0xb4c6ea);
  hemi.groundColor.setHex(0xcfa98c);
  sun.color.setHex(0xffcf98);
  sun.intensity = 4.6;
  // One shadow for the whole place, drawn once.
  sun.target.position.set(0, 0, 0);
  sun.position.copy(sunward).multiplyScalar(620).add(sun.target.position);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const lens = sun.shadow.camera;
  lens.position.copy(sun.position);
  lens.lookAt(sun.target.position);
  lens.updateMatrixWorld();
  const view = new T.Box3(),
    edge = new T.Vector3();
  for (let a = 0; a < 6.283; a += 0.06) {
    let r = 250;
    while (out(r * sin(a), r * cos(a)) < 342) r += 2;
    edge.set(r * sin(a), height(r * sin(a), r * cos(a)), -r * cos(a));
    view.expandByPoint(lens.worldToLocal(edge));
  }
  Object.assign(lens, {
    left: view.min.x - 4,
    right: view.max.x + 4,
    bottom: view.min.y - 4,
    top: view.max.y + 12,
    near: 10,
    far: 1240,
  });
  lens.updateProjectionMatrix();
  sun.shadow.mapSize.set(phone ? 3072 : 6144, phone ? 1536 : 3072);
  sun.shadow.normalBias = 0.12;
  sun.shadow.bias = -0.0002;

  const world = { height, upright: g.upright };
  const { updates } = trees(scene, obstacles, world, phone);
  const cover = plants(scene, world, phone);
  const settle = outpost(scene, obstacles, world);
  const sheets = water(scene, world, sun);

  let reach = 1, // how much of the normal plant distance is drawn
    detail = 1; // and of the distance at which shapes get simpler
  return {
    obstacles,
    ready: pictures(),
    quality: {
      set(less, slow = false) {
        reach = less ? (slow ? 0.5 : 0.7) : slow ? 0.75 : 1;
        detail = less ? (slow ? 0.55 : 0.75) : slow ? 0.75 : 1;
        if (less && !sun.shadow.map) sun.shadow.mapSize.set(4096, 2048);
      },
      update(camera) {
        tiles(camera, detail);
        cover(camera.position, reach);
        for (const update of updates) update(camera, detail);
      },
    },
    shadeRock(c) {
      axle.value.set(c.x, c.s, sin(c.yaw), cos(c.yaw));
      dig(c);
    },
    water(time, c) {
      breeze.value = time;
      settle(time, c);
      sheets.update(time, c);
      if (dome) dome.position.set(c.x, 0, -c.s);
    },
  };
}
