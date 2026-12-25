import * as T from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

const MOST = 32;
/** Only the driving camera sees this layer, so the cue stays out of water reflections. */
const LAYER = 3;

/** A ring with a dark edge, readable on sand and in the trees. */
function ring() {
  const size = 64,
    canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  for (const [colour, width] of [
    ['#15110fb0', 13],
    ['#f0b756', 6],
  ]) {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.arc(size / 2, size / 2, 23, 0, Math.PI * 2);
    g.stroke();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

/**
 * Shows from behind the truck where the winch rope runs: a faint line over the truck and the ground,
 * the same width at any distance, with a ring on the anchor.
 */
export function winchCue(scene, cam) {
  const ends = new Float32Array(MOST * 6);
  const geometry = new LineSegmentsGeometry().setPositions(ends);
  const line = (color, linewidth, opacity, order) => {
    const mesh = new LineSegments2(
      geometry,
      new LineMaterial({ color, linewidth, opacity, transparent: true, depthTest: false, depthWrite: false }),
    );
    mesh.renderOrder = order;
    return mesh;
  };
  const mark = new T.Sprite(
    new T.SpriteMaterial({
      map: ring(),
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      depthWrite: false,
      sizeAttenuation: false,
      fog: false,
    }),
  );
  mark.renderOrder = 9;
  const group = new T.Group();
  group.name = 'winch cue';
  group.add(line(0x15110f, 5, 0.3, 7), line(0xf0b756, 2.5, 0.7, 8), mark);
  for (const part of group.children) {
    part.layers.set(LAYER);
    part.frustumCulled = false;
  }
  cam.layers.enable(LAYER);
  group.visible = false;
  scene.add(group);
  return {
    /** Mark the rope through `points`, or hide the cue. */
    show(points) {
      group.visible = !!points;
      if (!points) return;
      const runs = Math.min(MOST, points.length - 1);
      for (let i = 0; i < runs; i++) {
        const a = points[i],
          b = points[i + 1];
        ends.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      }
      geometry.instanceCount = runs;
      geometry.attributes.instanceStart.data.needsUpdate = true;
      mark.position.copy(points[points.length - 1]);
      // About 22 px on a phone held sideways and 3% of the height elsewhere, at any distance.
      const size = 2 * Math.tan(T.MathUtils.degToRad(cam.fov / 2)) * Math.max(0.032, 22 / innerHeight);
      mark.scale.set(size, size, 1);
    },
  };
}
