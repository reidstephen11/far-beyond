// Draws a ground mesh in square tiles, with less detail further away.
import * as T from 'three';

/** Metres to a tile of ground before it drops its finest detail, then all but its broad shape. */
const FINE = 40,
  MIDDLE = 110;
/** Returns an update to call before each frame. `extra` adds more vertex attributes to the material. */
export function groundTiles(scene, g, light, material, extra = {}) {
  // One set of points, drawn in square tiles so only those in view are sent.
  const attributes = {
    position: new T.BufferAttribute(g.position, 3),
    normal: new T.BufferAttribute(g.normal, 3),
    blend: new T.BufferAttribute(g.blend, 4, true),
    marks: new T.BufferAttribute(g.marks, 4, true),
    light: new T.BufferAttribute(light, 2, true),
    ...extra,
  };
  // The ground costs the most to paint, so it goes on after the rocks and trucks that hide it.
  // Where it covers part of a truck it also clears the mark that keeps leaves off the truck.
  const index = new T.BufferAttribute(g.index, 1),
    coarse = g.coarse.map((list) => new T.BufferAttribute(list, 1));
  let land;
  const tiles = [];
  const piece = (index, { start, count }) => {
    const part = new T.BufferGeometry();
    for (const [name, a] of Object.entries(attributes)) part.setAttribute(name, a);
    part.setIndex(index);
    part.setDrawRange(start, count);
    return part;
  };
  for (const { start, count, far } of g.parts) {
    const tile = piece(index, { start, count });
    const box = new T.Box3(),
      p = new T.Vector3();
    for (let i = start; i < start + count; i++) box.expandByPoint(p.fromArray(g.position, 3 * g.index[i]));
    tile.boundingBox = box;
    tile.boundingSphere = box.getBoundingSphere(new T.Sphere());
    const mesh = new T.Mesh(tile, material);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1.5;
    mesh.matrixAutoUpdate = false;
    mesh.castShadow = tile.boundingSphere.center.length() < 330;
    // The rest of the game finds the ground by the name of one mesh. The others hang off it.
    if (land) land.add(mesh);
    else {
      land = mesh;
      land.name = 'ford terrain';
      land.userData.wide = true;
      // Every triangle at its finest, for drawing wheel tracks (crossing/rutMesh.js).
      land.userData.finest = tile;
      scene.add(land);
    }
    const shapes = [tile];
    far.forEach((part, i) => {
      // Skip a step that saves next to nothing.
      if (part.count > 0.8 * shapes.at(-1).drawRange.count) return shapes.push(shapes.at(-1));
      const simple = piece(coarse[i], part);
      simple.boundingBox = tile.boundingBox;
      simple.boundingSphere = tile.boundingSphere;
      shapes.push(simple);
    });
    tiles.push({ mesh, shapes });
  }
  return (camera, detail = 1) => {
    for (const { mesh, shapes } of tiles) {
      const { center, radius } = shapes[0].boundingSphere,
        away = (center.distanceTo(camera.position) - radius) / detail;
      mesh.geometry = shapes[away < FINE ? 0 : away < MIDDLE ? 1 : 2];
    }
  };
}
