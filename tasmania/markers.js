import { weathered } from '../crossing/weathered.js';
import * as T from 'three';
import { line, height, bank, holes, end, at } from './route.js';
import { stream } from '../crossing/fracture.js';

export function signs(scene, obstacles) {
  const wood = weathered(new T.MeshLambertMaterial({ color: 0x705440 }));
  const orange = new T.MeshBasicMaterial({ color: 0xff9215 });
  const white = new T.MeshLambertMaterial({ color: 0xf7eecf });
  const rng = stream(7537);
  // Keep each stretch of roadside furniture together. The far plane is 440 m
  // away, long after even the palest painted reflector disappears into the fog.
  const stretches = new Map();
  function place(mesh, s) {
    const key = Math.floor(s / 40);
    if (!stretches.has(key)) {
      const group = new T.Group();
      group.matrixAutoUpdate = false;
      scene.add(group);
      stretches.set(key, group);
    }
    stretches.get(key).add(mesh);
  }
  const unit = new T.BoxGeometry(1, 1, 1);
  function beam(x, y, s, w, h, d, mat = wood) {
    const m = new T.Mesh(unit, mat);
    m.position.set(x, y, -s);
    m.scale.set(w, h, d);
    m.castShadow = true;
    m.receiveShadow = true;
    place(m, s);
    return m;
  }
  const board = new T.BoxGeometry(1, 1, 1);
  function sign(s, side, headline, sub) {
    const x = line(s) + side * (bank(s, side) + 0.32),
      y = height(x, s);
    const b = document.createElement('canvas');
    b.width = 448;
    b.height = 178;
    const g = b.getContext('2d');
    g.scale(0.5, 0.5);
    g.fillStyle = '#293a31';
    g.fillRect(0, 0, 896, 356);
    g.strokeStyle = '#f1d9a5';
    g.lineWidth = 6;
    g.strokeRect(17, 17, 862, 322);
    g.fillStyle = '#ffba45';
    g.font = 'bold 53px sans-serif';
    g.textAlign = 'center';
    g.fillText('T A S M A N I A', 448, 88);
    g.fillStyle = '#fff4d6';
    g.font = '900 104px sans-serif';
    g.fillText(headline.toUpperCase(), 448, 205, 766);
    g.fillStyle = '#ffc465';
    g.font = 'bold 64px sans-serif';
    g.fillText(sub, 448, 296, 734);
    for (let i = 0; i < 1160; i++) {
      g.fillStyle = i % 2 ? '#06211726' : '#fbd8b510';
      g.fillRect(rng() * 896, rng() * 356, 130 * rng() ** 3, 1.8 * rng() + 0.4);
    }
    for (const u of [40, 856])
      for (const v of [42, 314]) {
        g.fillStyle = '#0e1817';
        g.beginPath();
        g.arc(u, v, 11, 0, 6.29);
        g.fill();
        g.fillStyle = '#879083';
        g.beginPath();
        g.arc(u, v - 2, 7, 0, 6.29);
        g.fill();
      }
    const tex = new T.CanvasTexture(b);
    tex.anisotropy = 4;
    tex.colorSpace = T.SRGBColorSpace;
    const face = new T.MeshBasicMaterial({ map: tex });
    const panel = new T.Mesh(board, [wood, wood, wood, wood, face, wood]);
    const yaw = -0.29 * side;
    panel.scale.set(2.45, 0.973, 0.11);
    panel.position.set(x, y + 1.46, -s + 0.12);
    panel.rotation.y = yaw;
    panel.castShadow = true;
    place(panel, s);
    for (const k of [-1, 1]) {
      const X = x + k * 0.83 * Math.cos(yaw),
        S = s + k * 0.83 * Math.sin(yaw);
      beam(X, y + 0.57, S, 0.135, 2.48, 0.13).rotation.y = yaw;
      obstacles.push({ wood: true, x: X, s: S, y: y + 0.57, h: 2.48, w: 0.135, d: 0.135 });
    }
  }
  for (let i = 0; i < holes.length; i++) {
    const { from, to, side, name } = holes[i];
    sign(
      from - 3.9,
      -side,
      name,
      'BOG  0' + (i + 1) + '     /     ' + (i < 3 ? to - from : holes[i].finish - holes[i].start) + ' m',
    );
    for (let s = from + 0.68; s <= to; s += i < 3 ? 8.2 : to - from - 1.4) {
      const x = line(s) + side * (bank(s, side) - 0.37),
        y = height(x, s);
      const parts = [
        beam(x, y + 0.23, s, 0.079, 0.79, 0.08),
        beam(x, y + 0.63, s, 0.081, 0.28, 0.082, white),
        beam(x, y + 0.69, s, 0.086, 0.13, 0.087, orange),
      ];
      obstacles.push({ x, s, r: 0.04, marker: { stake: true, y, high: 0.77, parts } });
    }
  }
  for (const k of [-1, 1]) {
    const x = line(end) + k * 2.48,
      y = height(x, end);
    const parts = [
      beam(x, y + 0.55, end, 0.16, 1.81, 0.16),
      beam(x, y + 1.06, end, 0.17, 0.6, 0.17, white),
      ...[0.88, 1.19].map((v) => beam(x, y + v, end, 0.18, 0.16, 0.18, orange)),
    ];
    obstacles.push({ x, s: end, r: 0.09, marker: { y, high: 1.46, parts } });
  }
  sign(at(165), 1, 'Soapstone Drop', 'SLICK CLAY   /   LOW GEAR');
  sign(at(294), -1, 'Split Log Creek', '28 m   /   FLOW   →');
  sign(at(382), 1, 'The Spillway', 'GRANITE STEPS');
  sign(at(516), 1, 'Buttongrass', 'FLOODED PLAIN');
  sign(at(714), 1, 'Windthrow', '←  BENCH     CUT  →');
  sign(at(835), -1, 'The Corkscrew', 'TWO TIGHT BENDS');
  sign(at(1167), 1, 'Breaker Head', 'PARK AT THE SHED');
  sign(end + 6, 1, 'Breaker Head', 'END OF TRACK');
  for (const group of stretches.values()) {
    for (const piece of group.children) {
      piece.updateMatrix();
      piece.matrixAutoUpdate = false;
    }
  }
  // Allow for looking across the road on a wide screen and for the sun camera.
  function around(s) {
    for (const [key, group] of stretches) group.visible = Math.abs(key * 40 + 20 - s) <= 180;
  }
  around(0);
  return around;
}
