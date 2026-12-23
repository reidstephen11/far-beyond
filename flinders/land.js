import * as T from 'three';
import { ground } from './grid.js';
import { shape } from './terrain.js';
import { pictures } from './pictures.js';
import { soilMaterial, axle } from './ground.js';
import { daylight } from './daylight.js';
import { rocks } from './rocks.js';
import { trees, breeze } from './trees.js';
import { plants } from './plants.js';
import { water } from './water.js';
import { station } from './station.js';
import { sky, sunward, haze } from './sky.js';
import { out as distance } from './circuit.js';

const { sin, cos } = Math;
export function landscape(scene, sun) {
  const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches;
  const g = ground(),
    height = g.height;
  const obstacles = [{ terrain: true, points: g.position, indices: g.index }];

  // One set of points, drawn in square tiles so only those in view are sent.
  const attributes = {
    position: new T.BufferAttribute(g.position, 3),
    normal: new T.BufferAttribute(g.normal, 3),
    blend: new T.BufferAttribute(g.blend, 4, true),
    marks: new T.BufferAttribute(g.marks, 4, true),
    light: new T.BufferAttribute(daylight(g), 2, true),
  };
  const material = soilMaterial(),
    index = new T.BufferAttribute(g.index, 1);
  let land;
  const tiles = [];
  for (const { start, count } of g.parts) {
    const tile = new T.BufferGeometry();
    for (const [name, a] of Object.entries(attributes)) tile.setAttribute(name, a);
    tile.setIndex(index);
    tile.setDrawRange(start, count);
    const box = new T.Box3(),
      p = new T.Vector3();
    for (let i = start; i < start + count; i++) box.expandByPoint(p.fromArray(g.position, 3 * g.index[i]));
    tile.boundingBox = box;
    tile.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const mesh = new T.Mesh(tile, material);
    mesh.receiveShadow = true;
    mesh.castShadow = tile.boundingSphere.center.length() < 330;
    // The rest of the game finds the ground by the name of one mesh. The others hang off it.
    if (land) land.add(mesh);
    else {
      land = mesh;
      land.name = 'ford terrain';
      land.userData.wide = true;
      scene.add(land);
    }
    tiles.push(mesh);
  }

  const air = !scene.userData.weather;
  scene.fog = new T.FogExp2(haze.getHex(), 0.00165);
  scene.background.copy(haze);
  const dome = air ? sky(scene) : null;
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.intensity = 1.75;
  hemi.color.setHex(0xbcd3f5);
  hemi.groundColor.setHex(0xb98d6c);
  sun.color.setHex(0xffe2bd);
  sun.intensity = 4.5;
  // One shadow for the whole station, drawn once. The low sun flattens its shape across the light.
  sun.target.position.set(-10, 4, 50);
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
    let r = 150;
    while (distance(r * sin(a), r * cos(a)) < 200) r += 2;
    edge.set(r * sin(a), height(r * sin(a), r * cos(a)), -r * cos(a));
    view.expandByPoint(lens.worldToLocal(edge));
  }
  Object.assign(lens, {
    left: view.min.x - 4,
    right: view.max.x + 4,
    bottom: view.min.y - 4,
    top: view.max.y + 12,
    near: 10,
    far: 830,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(phone ? 3072 : 4096, phone ? 2048 : 4096);
  sun.shadow.normalBias = 0.09;
  sun.shadow.bias = -0.0002;

  const world = { height, upright: g.upright, core: (x, s) => shape(x, s).core > 0.35 };
  const { list } = rocks(scene, obstacles, world, phone);
  const grove = trees(scene, obstacles, world, list, phone);
  const settle = station(scene, obstacles, world, grove);
  const ripple = water(scene, world, sun);
  const cover = plants(scene, world, list, phone);

  let reach = 1; // how much of the normal plant distance is drawn

  return {
    obstacles,
    ready: pictures(),
    quality: {
      set(low, slow = false) {
        reach = low ? 0.55 : slow ? 0.75 : 1;
        // The shadow is drawn once, so its size is settled before the first picture.
        if (low && !sun.shadow.map) sun.shadow.mapSize.setScalar(2048);
      },
      update(camera) {
        cover(camera.position, reach);
      },
    },
    shadeRock(c) {
      axle.value.set(c.x, c.s, sin(c.yaw), cos(c.yaw));
    },
    water(time, c) {
      breeze.value = time;
      settle(time, c);
      ripple(time, c);
      if (dome) dome.position.set(c.x, 0, -c.s);
    },
  };
}
