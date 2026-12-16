import assert from 'node:assert/strict';
import * as T from 'three';
import { sceneryQuality } from '../crossing/sceneryQuality.js';

for (const course of ['wire', 'glasshouse', 'island']) {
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
  const settings = sceneryQuality(scene, renderer, course !== 'island');
  const driver = plant('driver', new T.BoxGeometry());
  const detail = road.geometry.index;
  const count = scene.children.length;
  let tiles;
  for (const low of [false, true, true, false, true, false]) {
    settings.set(low);
    if (course === 'wire' && renderer.shadowMap.needsUpdate) {
      settings.update(camera);
      assert.equal(road.visible, true);
    }
    renderer.shadowMap.needsUpdate = false;
    settings.update(camera);
    assert.equal(sun.shadow.mapSize.x, low ? 1024 : 3072);
    assert.equal(driver.parent, scene);
    assert.equal(road.geometry.index, detail);
    if (course === 'island') {
      assert.equal(grass.geometry.drawRange.count, low ? 42 : Infinity);
      assert.equal(fern.geometry.index.count, low ? 48 : full.count);
      assert.equal(fern.geometry.index.array.at(-2), fern.geometry.attributes.position.count - 1);
      if (!low) assert.equal(fern.geometry.index, full);
    } else {
      if (low) tiles ??= scene.children.length;
      assert.equal(scene.children.length, tiles ?? count);
      assert.equal(road.visible, !low);
      assert.equal(
        scene.children.filter((m) => m.material === road.material && m.visible).length,
        low ? 3 : 1,
      );
    }
  }
}
console.log('Low and Auto preserve the road, drivers and foliage across repeated switches.');
