import * as T from 'three';
import { groundTiles } from '../flinders/tiles.js';
import { daylight } from '../flinders/daylight.js';
import { pictures } from '../flinders/pictures.js';
import { axle } from '../flinders/ground.js';
import { breeze } from '../flinders/trees.js';
import { sky } from '../flinders/sky.js';
import { ground } from './grid.js';
import { out, top } from './terrain.js';
import { soilMaterial } from './ground.js';
import { haze, sunward } from './sky.js';
import { rocks } from './rocks.js';
import { trees } from './trees.js';
import { plants } from './plants.js';
import { outpost } from './outpost.js';
import { flags } from './flags.js';

const { sin, cos } = Math;
export function landscape(scene, sun) {
  const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  const g = ground(),
    height = g.height;
  const obstacles = [{ terrain: true, points: g.position, indices: g.index }];
  const tiles = groundTiles(
    scene,
    g,
    daylight(g, { distance: out, edge: 160, toSun: sunward, south: -170 }),
    soilMaterial(),
  );

  const plain = !scene.userData.weather;
  scene.fog = new T.FogExp2(haze.getHex(), 0.0014);
  scene.background.copy(haze);
  const dome = plain ? sky(scene, sunward) : null;
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.intensity = 1.7;
  hemi.color.setHex(0xbfd4f2);
  hemi.groundColor.setHex(0xb39a72);
  sun.color.setHex(0xffe6c4);
  sun.intensity = 4.2;
  // One shadow for the whole hill, drawn once.
  sun.target.position.set(0, 30, -30);
  sun.position.copy(sunward).multiplyScalar(420).add(sun.target.position);
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const lens = sun.shadow.camera;
  lens.position.copy(sun.position);
  lens.lookAt(sun.target.position);
  lens.updateMatrixWorld();
  const view = new T.Box3(),
    edge = new T.Vector3();
  for (let a = 0; a < 6.283; a += 0.06) {
    let r = 90;
    while (out(r * sin(a), 30 + r * cos(a)) < 172) r += 2;
    edge.set(r * sin(a), height(r * sin(a), 30 + r * cos(a)), -30 - r * cos(a));
    view.expandByPoint(lens.worldToLocal(edge));
  }
  Object.assign(lens, {
    left: view.min.x - 4,
    right: view.max.x + 4,
    bottom: view.min.y - 4,
    top: view.max.y + 14,
    near: 10,
    far: 830,
  });
  lens.updateProjectionMatrix();
  sun.shadow.mapSize.set(phone ? 3072 : 4096, phone ? 3072 : 4096);
  sun.shadow.normalBias = 0.09;
  sun.shadow.bias = -0.0002;

  const world = { height, upright: g.upright, top };
  const { list, updates } = rocks(scene, obstacles, world, phone);
  updates.push(...trees(scene, obstacles, world, list, phone).updates);
  const cover = plants(scene, world, list, phone);
  const wave = outpost(scene, obstacles, world),
    plant = flags(scene, world);

  let reach = 1, // how much of the normal plant distance is drawn
    detail = 1; // and of the distance at which shapes get simpler
  return {
    obstacles,
    ready: pictures(),
    quality: {
      set(low, slow = false) {
        reach = low ? (slow ? 0.5 : 0.7) : slow ? 0.75 : 1;
        detail = low ? (slow ? 0.55 : 0.75) : slow ? 0.75 : 1;
        if (low && !sun.shadow.map) sun.shadow.mapSize.setScalar(2048);
      },
      update(camera) {
        tiles(camera, detail);
        cover(camera.position, reach);
        for (const update of updates) update(camera, detail);
      },
    },
    shadeRock(c) {
      axle.value.set(c.x, c.s, sin(c.yaw), cos(c.yaw));
    },
    water(time, c) {
      breeze.value = time;
      wave(time);
      plant(time, c);
      if (dome) dome.position.set(c.x, 0, -c.s);
    },
  };
}
