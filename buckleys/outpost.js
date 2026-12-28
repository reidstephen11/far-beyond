// What the locals have built: signs, a rail fence, height boards up both sides, and a beacon nobody has reached.
import * as T from 'three';
import { carpentry, plate, rough, yaw } from '../flinders/carpentry.js';
import { half, summit, yard } from './plan.js';
import { beside } from './terrain.js';

const { PI, abs, cos, hypot, sin } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);

function figure(text) {
  const a = document.createElement('canvas');
  a.width = 256;
  a.height = 176;
  const g = a.getContext('2d');
  g.fillStyle = '#f1ead9';
  g.fillRect(0, 0, 256, 176);
  g.strokeStyle = '#b3402a';
  g.lineWidth = 12;
  g.strokeRect(8, 8, 240, 160);
  g.fillStyle = '#2b2623';
  g.textAlign = 'center';
  g.font = 'bold 118px "Barlow Condensed", sans-serif';
  g.fillText(text, 128, 129, 216);
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** Where a height board stands on one side: just off the bare face, at that many metres up. */
export function boardAt(high, side, height) {
  for (let s = 4; s < summit; s += 0.25) {
    let x = side * (half(s) - 8);
    while (beside(x, s) < 0.9 && abs(x) < 60) x += side * 0.25;
    if (height(x, s) >= high) return [x, s];
  }
  return null;
}
export function outpost(scene, obstacles, land) {
  const { timber, iron, bar, post, marker, sign, piece, finish } = carpentry(scene, obstacles, land);
  const on = (x, s, lift = 0) => V(x, land.height(x, s) + lift, -s);
  sign(yard.x - 8.5, yard.s + 17, -0.1, 'Buckley’s Hill', 'You’ve got Buckley’s of reaching the top');
  sign(25.5, -5, 0.24, 'No winching', 'Drive it or roll back down');

  // Height boards. A truck can knock them over.
  const back = new T.MeshLambertMaterial({ color: 0xcfc6b4 });
  for (let high = 10; high < land.top - 4; high += 10) {
    const face = new T.MeshLambertMaterial({ map: figure(String(high)) });
    for (const side of [-1, 1]) {
      const spot = boardAt(high, side, land.height);
      if (!spot) continue;
      const [x, s] = spot,
        y = land.height(x, s),
        b = plate(0.95, 0.65, 0.05, face, back);
      b.quaternion.copy(yaw(-side * 0.22));
      b.position.set(x, y + 1.95, -s).add(V(0, 0, 0.09).applyQuaternion(b.quaternion));
      b.castShadow = b.receiveShadow = true;
      scene.add(b);
      marker(x, s, 2.3, 0.05, y, [b]);
    }
  }

  // A split-rail fence keeps cars in the paddock out of the way.
  for (const side of [-1, 1]) {
    let last = null;
    for (let i = 0; i < 13; i++) {
      const x = side * (27 + 3.1 * i),
        s = -9 - 0.9 * i + 1.2 * sin(i * 0.8);
      if (i !== 7) post(x, s, 1.25, 0.09);
      if (last && i !== 7 && i !== 8)
        for (const h of [0.52, 1.02]) {
          const a = on(...last, h),
            b = on(x, s, h - 0.04);
          bar(timber, a, b, 0.05, 6);
        }
      if (last && i !== 7 && i !== 8) {
        const mx = (last[0] + x) / 2,
          ms = (last[1] + s) / 2,
          turn = yaw(Math.atan2(x - last[0], s - last[1]));
        obstacles.push({
          wood: true,
          x: mx,
          s: ms,
          y: land.height(mx, ms) + 0.76,
          w: 0.1,
          h: 0.62,
          d: hypot(x - last[0], s - last[1]),
          turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
        });
      }
      last = [x, s];
    }
  }

  // The survey beacon on top: four legs, a mast and black discs.
  const [tx, ts] = [0, summit + 3],
    y = land.height(tx, ts);
  const white = new T.MeshLambertMaterial({ color: 0xe9e4d8 }),
    black = new T.MeshLambertMaterial({ color: 0x24211f, side: T.DoubleSide });
  for (let i = 0; i < 4; i++) {
    const a = PI / 4 + (i * PI) / 2;
    bar(white, V(tx + 2 * cos(a), y - 0.4, -ts + 2 * sin(a)), V(tx, y + 5.2, -ts), 0.08, 6);
    const b = a + PI / 2;
    bar(
      white,
      V(tx + 1.24 * cos(a), y + 1.75, -ts + 1.24 * sin(a)),
      V(tx + 1.24 * cos(b), y + 1.75, -ts + 1.24 * sin(b)),
      0.05,
      5,
    );
  }
  bar(iron, V(tx, y + 4.8, -ts), V(tx, y + 8.6, -ts), 0.06, 7);
  for (const turn of [0, PI / 2])
    piece(
      black,
      new T.CylinderGeometry(0.85, 0.85, 0.03, 20).rotateX(PI / 2),
      V(tx, y + 6.3, -ts),
      yaw(turn),
    );
  obstacles.push({
    wood: true,
    x: tx,
    s: ts,
    y: y + 1.6,
    w: 1.6,
    h: 3.4,
    d: 1.6,
    turn: { x: 0, y: 0, z: 0, w: 1 },
  });
  const cloth = new T.PlaneGeometry(2.3, 1.25, 12, 1).translate(1.15, 0, 0),
    p = cloth.attributes.position,
    rest = p.array.slice();
  const flag = new T.Mesh(
    cloth,
    new T.MeshLambertMaterial({
      color: 0xc8321e,
      side: T.DoubleSide,
      emissive: 0xc8321e,
      emissiveIntensity: 0.18,
    }),
  );
  flag.position.set(tx, y + 7.85, -ts);
  flag.castShadow = true;
  scene.add(flag);

  // Logs mark out the yard.
  for (const [x, s, turn] of [
    [-11.5, yard.s - 3, 0.05],
    [11.5, yard.s - 1, -0.08],
    [-5, yard.s - 14, PI / 2 + 0.06],
    [4.6, yard.s - 14.4, PI / 2 - 0.05],
  ]) {
    const g = rough(0.34, 0.32, 6),
      t = yaw(turn);
    piece(timber, g, on(x, s, 0.13), t, [0.34, 0.32, 6]);
  }
  finish();
  return (t) => {
    for (let i = 0; i < p.count; i++) {
      const u = rest[3 * i];
      p.setZ(i, 0.16 * u * sin(3.2 * u - 5.5 * t));
      p.setY(i, rest[3 * i + 1] - 0.05 * u * u);
    }
    p.needsUpdate = true;
    flag.rotation.y = 0.35 + 0.16 * sin(t * 0.7);
  };
}
