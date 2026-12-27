import { weathered } from '../crossing/weathered.js';
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { frond, sedge } from '../tasmania/forest.js';
import { height, line, width, stages, end } from './route.js';

const signs = stages.map((stage, i) => {
  const s = stage.stop + 5.7;
  const x = line(s) + (i % 2 ? -1 : 1) * (width(s) - 0.14);
  const lift = ['stitch-up', 'cross-grain', 'last-orders'].includes(stage.id) ? 0.22 : 0;
  return { x, s, stage, lift };
});
const raised = signs.filter((sign) => sign.lift);

export function undergrowth(scene) {
  const rng = stream(8236),
    m = new T.Object3D(),
    colour = new T.Color();
  const leaves = frond(),
    grass = sedge();
  grass[1] = grass[1].clone();
  // Short banks of ferns and tussocks. The cut faces are bare, with fallen
  // bark and leaf litter on the gentler ground near the wheels.
  const litter = [
    new T.CircleGeometry(1, 5).rotateX(-Math.PI / 2),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
  ];
  function scatter([geo, material], count) {
    const mesh = new T.InstancedMesh(geo, material, count);
    mesh.receiveShadow = true;
    mesh.count = 0;
    scene.add(mesh);
    return (x, y, s, w, h, l, angle, tip, roll, tint) => {
      m.position.set(x, y, -s);
      m.rotation.set(tip, angle, roll, 'YXZ');
      m.scale.set(w, h, l);
      m.updateMatrix();
      // Keep the colour draw even for trimmed grass so the remaining bush stays put.
      colour.setHex(tint).multiplyScalar(0.7 + rng() * 0.55);
      if (
        geo === grass[0] &&
        raised.some((sign) => Math.abs(s - (sign.s - 0.13)) < 0.66 && Math.abs(x - sign.x) < 1.4)
      )
        return;
      mesh.setMatrixAt(mesh.count, m.matrix);
      mesh.setColorAt(mesh.count++, colour);
    };
  }
  const fern = scatter(leaves, 6600),
    tuft = scatter(grass, 4900),
    bark = scatter(litter, 8800);
  const palette = [0x52904b, 0x688c38, 0x3a7542, 0x92b852, 0x45754b];
  for (let i = 0; i < 4900; i++) {
    const s = -26 + rng() * (end + 28);
    const side = rng() < 0.5 ? -1 : 1;
    const a = side * (width(s) + 0.06 + 7 * rng() ** 2);
    const x = line(s) + a,
      y = height(x, s);
    const w = 0.4 + rng() ** 2 * 1.35;
    tuft(x, y - 0.02, s, w, w, w, 6 * rng(), 0, side * 0.32, rng() < 0.3 ? 0xb7ac59 : 0x729340);
    if (i < 810 && Math.abs(a) > width(s) + 0.67) {
      const size = 0.37 + rng() ** 2 * 1.3;
      for (let j = 0; j < 8; j++) {
        fern(
          x,
          y + 0.03,
          s,
          1.4 * size,
          size,
          size,
          2.4 * j + s,
          rng() * 0.65 - 0.71,
          0.25 * rng(),
          palette[Math.floor(rng() * 5)],
        );
      }
    }
    if (i >= 4400) continue;
    for (let j = 0; j < 2; j++) {
      const u = line(s) + side * (width(s) - 0.97 + 1.05 * rng()),
        r = 0.046 + rng() ** 3 * 0.2;
      const pitch = Math.atan((height(u, s + 0.08) - height(u, s - 0.08)) / 0.16);
      const tilt = Math.atan((height(u + 0.08, s) - height(u - 0.08, s)) / 0.16);
      bark(
        u,
        height(u, s) + 0.015,
        s,
        r * 0.28,
        1,
        r,
        0.7 * rng() - 0.35,
        pitch,
        tilt,
        rng() < 0.5 ? 0x694123 : 0xda9b51,
      );
    }
  }
}

export function markers(scene, obstacles) {
  const timber = weathered(new T.MeshLambertMaterial({ color: 0x75523f }));
  const white = weathered(new T.MeshLambertMaterial({ color: 0xffe8bd }), 0.45);
  const orange = new T.MeshLambertMaterial({ color: 0xe87922 });
  function paint(x, y, s, w, h, d, material) {
    const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(x, y, -s);
    scene.add(mesh);
    return mesh;
  }
  function beam(x, y, s, w, h, d, material) {
    paint(x, y, s, w, h, d, material);
    obstacles.push({ wood: true, x, y, s, w, h, d });
  }
  function post(x, s) {
    const y = height(x, s);
    beam(x, y + 0.56, s, 0.165, 1.64, 0.165, timber);
    return y;
  }
  const rng = stream(1932);
  for (const [i, { stage, s, x, lift }] of signs.entries()) {
    const y = post(x, s);
    const board = document.createElement('canvas');
    board.width = 832;
    board.height = 176;
    const ctx = board.getContext('2d');
    ctx.fillStyle = '#183f34';
    ctx.fillRect(0, 0, 832, 176);
    ctx.fillStyle = '#f6ab42';
    ctx.fillRect(0, 0, 164, 176);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#19342b';
    ctx.font = 'bold 96px sans-serif';
    ctx.fillText('0' + (i + 1), 82, 122);
    ctx.fillStyle = '#ffefca';
    ctx.font = 'bold 85px sans-serif';
    ctx.fillText(stage.name.toUpperCase(), 496, 119, 603);
    for (let j = 0; j < 900; j++) {
      ctx.fillStyle = rng() < 0.5 ? '#ffffff1b' : '#22000029';
      ctx.fillRect(rng() * 832, rng() * 176, 100 * rng() ** 4, rng() * 2);
    }
    const map = new T.CanvasTexture(board);
    map.colorSpace = T.SRGBColorSpace;
    const front = new T.MeshLambertMaterial({ map });
    beam(x, y + 1.11 + lift, s - 0.13, 2.05, 0.43, 0.095, [timber, timber, timber, timber, front, timber]);
  }
  for (const side of [-1, 1]) {
    const x = line(end) + side * 3.6;
    const y = height(x, end);
    // These can be pushed over (crossing/markerPosts.js).
    const parts = [
      paint(x, y + 0.56, end, 0.165, 1.64, 0.165, timber),
      paint(x, y + 1.05, end, 0.18, 0.26, 0.18, white),
      paint(x, y + 1.27, end, 0.18, 0.24, 0.18, orange),
    ];
    obstacles.push({ x, s: end, r: 0.09, marker: { y, high: 1.39, parts } });
  }
}
