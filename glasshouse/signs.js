import { weathered } from '../crossing/weathered.js';
import * as T from 'three';
import { line, height } from './route.js';
import { stream } from '../crossing/fracture.js';

// A pair of old painted hardwood fingerboards on the island at each decision.
export function junctions(scene, obstacles) {
  const wood = weathered(new T.MeshLambertMaterial({ color: 0x745747 }));
  const rng = stream(662);
  function timber(x, y, s, w, h, d, material = wood.clone()) {
    const beam = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    beam.position.set(x, y, -s);
    beam.castShadow = beam.receiveShadow = true;
    scene.add(beam);
    return beam;
  }
  for (const [s, b, left, right] of [
    [162, 0, 'WEST SPUR', 'CLAY WASH'],
    [304, 1, 'SPLIT ROCK', 'RED GULLY'],
  ]) {
    const x = (line(s, b) + line(s, b + 1)) / 2,
      y = height(x, s);
    timber(x, y + 0.77, s, 0.16, 2.08, 0.145);
    obstacles.push({ wood: true, x, s, y: y + 0.77, w: 0.16, h: 2.08, d: 0.145 });
    for (const dir of [-1, 1]) {
      const board = document.createElement('canvas');
      board.width = 640;
      board.height = 104;
      const ctx = board.getContext('2d');
      ctx.fillStyle = '#463522';
      ctx.fillRect(0, 0, 640, 104);
      ctx.fillStyle = '#f5e6b9';
      ctx.font = 'bold 67px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(dir < 0 ? left : right, 320 - dir * 51, 76, 428);
      const at = dir < 0 ? 65 : 575;
      ctx.beginPath();
      ctx.moveTo(at + dir * 39, 52);
      ctx.lineTo(at - dir * 9, 17);
      ctx.lineTo(at - dir * 9, 87);
      ctx.fill();
      ctx.fillRect(at - (dir > 0 ? 55 : 0), 42, 55, 20);
      for (let i = 0; i < 750; i++) {
        ctx.fillStyle = rng() < 0.5 ? 'rgba(49,33,14,.23)' : 'rgba(244,210,152,.14)';
        ctx.fillRect(640 * rng(), 104 * rng(), rng() ** 3 * 80, 1.7 * rng());
      }
      ctx.fillStyle = '#262422';
      for (const j of [13, 89]) {
        ctx.beginPath();
        ctx.arc(320 - dir * 159, j, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      const tex = new T.CanvasTexture(board);
      tex.colorSpace = T.SRGBColorSpace;
      const front = new T.MeshLambertMaterial({ map: tex });
      timber(x + dir * 0.47, y + 1.46 - dir * 0.18, s - 0.106, 1.9, 0.31, 0.075, [
        wood,
        wood,
        wood,
        wood,
        front,
        wood,
      ]).rotation.z = dir * 0.026;
    }
  }
}
