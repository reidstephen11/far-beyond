import { weathered } from '../crossing/weathered.js';
import * as T from 'three';
import { at, end, height, line, span } from './route.js';

export function markers(scene, obstacles) {
  const groups = [];
  const timber = weathered(new T.MeshLambertMaterial({ color: 0x7d5d44 }));
  const white = weathered(new T.MeshLambertMaterial({ color: 0xffefcf }), 0.45);
  const red = new T.MeshLambertMaterial({ color: 0xe85319, emissive: 0x5b1700 });
  const flag = new T.MeshLambertMaterial({ color: 0xff6d0b, emissive: 0x842000, side: T.DoubleSide });
  function post(s, d, kind) {
    const x = line(s) + d * span(s),
      y = height(x, s),
      group = new T.Group();
    group.position.set(x, y, -s);
    group.visible = s < 100;
    groups.push({ group, s });
    scene.add(group);
    const finish = kind === 'finish',
      creek = kind === 'creek',
      h = finish ? 3.1 : creek ? 1.56 : 1.68;
    const r = finish ? 0.075 : 0.094;
    function piece(bottom, top, mat) {
      const mesh = new T.Mesh(new T.CylinderGeometry(r, r, top - bottom, 9), mat);
      mesh.position.y = (bottom + top) * 0.5;
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    if (creek) {
      piece(-0.35, h - 0.8, timber);
      for (let i = 0; i < 4; i++) piece(h - 0.8 + i * 0.2, h - 0.6 + i * 0.2, i % 2 ? white : red);
    } else {
      piece(-0.38, h - 0.37, timber);
      piece(h - 0.37, h - 0.17, white);
      piece(h - 0.17, h, red);
    }
    if (finish) {
      const g = new T.PlaneGeometry(1.38, 0.84, 14, 4),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const t = p.getX(i) + 0.69;
        p.setXYZ(i, -t, h - 0.46 + p.getY(i) - 0.086 * t, 0.22 * Math.sin(5 * t) * t);
      }
      g.computeVertexNormals();
      group.add(new T.Mesh(g, flag));
    }
    // The visible posts are usable recovery points for a bogged truck.
    const point = (dy) => new T.Vector3(x, y + dy, -s);
    obstacles.push({
      tree: true,
      post: true,
      marker: { y, high: h, parts: [group] },
      x,
      s,
      r,
      foot: point(-0.25),
      knee: point(1.1),
      fork: point(h),
      tie: point(0.85),
    });
  }
  for (const d of [-1, 1]) {
    for (const m of [200, 217, 463, 485]) post(at(m), 2.42 * d, 'creek');
    post(end, d * 4.1, 'finish');
  }
  for (let m = 564, i = 0; m < 1090; m += 24, i++) post(at(m), i % 2 ? -3.36 : 3.36, 'sand');
  return (s) => {
    for (const { group, s: position } of groups) group.visible = Math.abs(position - s) < 135;
  };
}
