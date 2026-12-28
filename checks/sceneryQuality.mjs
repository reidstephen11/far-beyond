import assert from 'node:assert/strict';
import * as T from 'three';
import { sceneryQuality } from '../crossing/sceneryQuality.js';

for (const course of ['wire', 'glasshouse', 'island', 'phone', 'cape']) {
  const scene = new T.Scene();
  const sun = new T.DirectionalLight();
  sun.shadow.mapSize.set(3072, 3072);
  const camera = new T.PerspectiveCamera();
  const renderer = { shadowMap: { needsUpdate: false } };
  const road = new T.Mesh(new T.PlaneGeometry(4, 500, 3, 501).rotateX(-Math.PI / 2));
  road.name = 'ford terrain';
  road.userData.wide = course === 'glasshouse';
  scene.add(road, sun);
  const plant = (name, geometry) => {
    const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial(), 1);
    mesh.material.name = name;
    mesh.setColorAt(0, new T.Color(0xabcdef));
    scene.add(mesh);
    return mesh;
  };
  const grass = plant('sedge', new T.BufferGeometry());
  const fern = plant('fern', new T.PlaneGeometry(1, 1, 2, 7));
  const full = fern.geometry.index;
  const water = new T.Mesh();
  water.name = 'Blackwater';
  if (course === 'island') scene.add(water);
  const phone = course === 'phone';
  // Wire Ridge and Glasshouse skip what the camera can't see in the full picture as well.
  const divided = ['wire', 'glasshouse'].includes(course);
  const settings = sceneryQuality(scene, renderer, course !== 'island', phone, divided);
  const driver = plant('driver', new T.BoxGeometry());
  const detail = road.geometry.index;
  const count = scene.children.length;
  let tiles;
  for (const low of [false, true, true, false, true, false]) {
    settings.set(low);
    if ((course === 'wire' || phone) && renderer.shadowMap.needsUpdate) {
      settings.update(camera);
      const shown = scene.children.filter((m) => m.material === road.material && m.visible);
      assert.ok(shown.every((m) => m.geometry.index.array.buffer === detail.array.buffer));
      assert.equal(
        shown.reduce((n, m) => n + Math.min(m.geometry.drawRange.count, detail.count), 0),
        detail.count,
      );
    }
    renderer.shadowMap.needsUpdate = false;
    settings.update(camera);
    assert.equal(sun.shadow.mapSize.x, low ? 1024 : 3072);
    assert.equal(driver.parent, scene);
    assert.equal(road.geometry.index, detail);
    if (course === 'island') {
      assert.equal(water.userData.lowDetail, low);
      assert.equal(grass.geometry.drawRange.count, low ? 42 : Infinity);
      assert.equal(fern.geometry.index.count, low ? 48 : full.count);
      assert.equal(fern.geometry.index.array.at(-2), fern.geometry.attributes.position.count - 1);
      if (!low) assert.equal(fern.geometry.index, full);
    } else {
      const reduced = low || phone;
      if (reduced || divided) tiles ??= scene.children.length;
      assert.equal(scene.children.length, tiles ?? count);
      const split = !!tiles;
      assert.equal(road.visible, !split);
      assert.equal(
        scene.children.filter((m) => m.material === road.material && m.visible).length,
        reduced ? 6 : split ? 8 : 1,
      );
    }
  }
  if (course === 'island') {
    // Under load, Auto keeps the cached shadows and can restore all the
    // blades and fronds when the player resets picture quality.
    const cache = (sun.shadow.map = { dispose: () => assert.fail('Reallocated shadows') });
    for (const slow of [true, true, false]) {
      settings.set(false, slow);
      assert.equal(water.userData.lowDetail, slow);
      assert.equal(grass.geometry.drawRange.count, slow ? 42 : Infinity);
      assert.equal(fern.geometry.index.count, slow ? 48 : full.count);
      assert.equal(sun.shadow.map, cache);
      assert.equal(renderer.shadowMap.needsUpdate, false);
    }
  }
}
console.log('Low and Auto preserve the road, drivers and foliage across repeated switches.');
