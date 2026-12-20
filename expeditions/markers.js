import * as T from 'three';
import { expedition as route } from './route.js';
import { stream } from '../crossing/fracture.js';

const { sin, cos, abs } = Math;
export function waymarks(scene, obstacles) {
  const cape = route.id === 'cape',
    groups = [],
    reverse = new URLSearchParams(location.search).get('direction') === 'reverse';
  const timber = new T.MeshLambertMaterial({ color: cape ? 0x69452f : 0x60392b });
  const white = new T.MeshLambertMaterial({ color: 0xfff0cf });
  const paint = new T.MeshLambertMaterial({ color: cape ? 0xf15d18 : 0xffc832 });
  function groupAt(s, a) {
    const x = route.line(s) + a,
      g = new T.Group();
    g.position.set(x, route.height(x, s), -s);
    groups.push({ s, g });
    scene.add(g);
    return g;
  }
  function post(g, h = 1.45) {
    const { x, y, z } = g.position;
    const pt = (t) => new T.Vector3(x, y + t, z);
    obstacles.push({
      tree: true,
      post: true,
      x,
      s: -z,
      r: 0.084,
      foot: pt(-0.22),
      knee: pt(1),
      fork: pt(h),
      tie: pt(0.81),
    });
    for (const [start, end, mat] of [
      [-0.35, h - 0.36, timber],
      [h - 0.36, h - 0.19, white],
      [h - 0.19, h, paint],
    ]) {
      const m = new T.Mesh(new T.CylinderGeometry(0.081, 0.092, end - start, 8), mat);
      m.castShadow = m.receiveShadow = true;
      m.position.y = (start + end) * 0.5;
      g.add(m);
    }
  }
  function sign(s, a, name, detail) {
    const g = groupAt(s, a);
    post(g, 2.06);
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 224;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = cape ? '#214539' : '#522e22';
    ctx.fillRect(0, 0, 768, 224);
    ctx.strokeStyle = '#ffedc7';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, 748, 204);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff4d9';
    ctx.font = 'bold 79px sans-serif';
    ctx.fillText(name.toUpperCase(), 384, 109, 698);
    ctx.font = 'bold 45px sans-serif';
    ctx.fillStyle = '#ffcd6f';
    ctx.fillText(detail.toUpperCase(), 384, 177, 694);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const board = new T.Mesh(new T.BoxGeometry(2.36, 0.69, 0.09), [
      timber,
      timber,
      timber,
      timber,
      new T.MeshLambertMaterial({ map }),
      timber,
    ]);
    board.position.set(0, 1.5, 0.1);
    board.castShadow = true;
    g.add(board);
    g.rotation.y = (reverse ? Math.PI : 0) - Math.sign(a) * (reverse ? -0.32 : 0.32);
  }
  const dir = reverse ? -1 : 1;
  for (const [i, h] of route.stages.entries()) {
    const at = reverse ? (route.stages[i + 1]?.stop ?? route.end) : h.stop;
    const label = {
      gunshot: reverse ? '← Bypass    ·    Wall ↑' : '↑ Drop    ·    Bypass →',
      'hells-gate': reverse ? '← Gate    ·    Ridge →' : '← Ridge    ·    Gate →',
      escalator: reverse ? '← Ridge    ·    Steps →' : '← Steps    ·    Ridge →',
      'tip-over': reverse ? '← Tilt    ·    Fin →' : '← Fin    ·    Tilt →',
    }[h.id];
    sign(at + dir * 13, dir * 4.1, h.name, label ?? route.title);
  }
  // The plain posts are the start. Chequered pennants frame the finish
  // from either direction, beyond the last obstacle.
  const finish = reverse ? 10 : route.end;
  sign(finish + dir * 3, dir * 5.5, reverse ? route.stages[0].name : route.destination, 'Finish');
  for (const d of [-1, 1]) {
    post(groupAt(reverse ? route.end : 10, d * 5.34), 2.2);
    const g = groupAt(finish, d * 4.42);
    post(g, 3.3);
    const flag = new T.PlaneGeometry(1.63, 0.91, 12, 6);
    const p = flag.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = p.getX(i) + 0.815;
      p.setXYZ(i, d * t, 2.73 + p.getY(i) - 0.09 * t, 0.19 * t * sin(5.3 * t + d));
    }
    flag.computeVertexNormals();
    const panels = flag.toNonIndexed(),
      colours = [];
    const checks = [new T.Color(0x20201c), new T.Color(0xffe3a0)];
    for (let i = 0; i < 72; i++) {
      const colour = checks[(Math.floor(i / 24) + Math.floor((i % 12) / 2)) % 2];
      for (let j = 0; j < 6; j++) colours.push(colour.r, colour.g, colour.b);
    }
    panels.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
    const cloth = new T.Mesh(panels, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
    g.add(cloth);
  }
  if (cape) {
    for (const s of [146, 165, 258, 288, 378, 400, 510, 540, 633, 663, 748, 790]) {
      for (const side of [-1, 1]) post(groupAt(s, side * (s === 378 ? 2.08 : 3.14)), 1.94);
    }
    // Remnants of the line stand on one side of the sandy road.
    for (let s = 33; s < route.end; s += 51) {
      if (abs(route.fork(s)) > 1 || (route.nearest(s) && abs(route.nearest(s).s - s) < 24)) continue;
      const g = groupAt(s, -6.2);
      post(g, 5.38);
      const cap = new T.Mesh(new T.BoxGeometry(1.3, 0.095, 0.12), timber);
      cap.position.y = 4.87;
      g.add(cap);
      for (const d of [-1, 1]) {
        const ins = new T.Mesh(new T.CylinderGeometry(0.07, 0.1, 0.15, 9), white);
        ins.position.set(d * 0.55, 5, 0);
        g.add(ins);
      }
    }
  } else {
    // Bent arrow strips hug steep convex faces. Point back on the return drive.
    const vertices = [];
    for (let s = 19; s < route.end - 4; s += 6.75) {
      for (const alt of abs(route.fork(s)) > 2 ? [false, true] : [false]) {
        const middle = (t) => route.line(t) + (alt ? route.fork(t) : 0);
        const point = (a, b) => {
          const t = s + b * dir,
            x = middle(t) + a;
          return [x, route.height(x, t) + 0.036, -t];
        };
        for (const side of [-1, 1]) {
          for (let j = 0; j < 6; j++) {
            const a = j / 6,
              b = (j + 1) / 6;
            const p = (u, h) => point(side * 0.49 * u, 0.34 - 0.64 * u + h);
            vertices.push(...p(a, 0), ...p(a, 0.27), ...p(b, 0.27), ...p(a, 0), ...p(b, 0.27), ...p(b, 0));
          }
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    scene.add(
      new T.Mesh(
        g,
        new T.MeshBasicMaterial({
          color: 0xffcf39,
          side: T.DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      ),
    );
  }
  return (s) => {
    for (const { s: at, g } of groups) g.visible = abs(at - s) < 110;
  };
}

// Curved blades in loose bunches. Sparse yucca in sand pockets on the rock,
// gold spear grass and deep green creek edges on the Cape.
export function scrub(scene) {
  const rnd = stream(1489),
    cape = route.id === 'cape',
    vertices = [],
    colours = [];
  for (let k = 0; k < 19; k++) {
    const theta = k * 2.4,
      reach = 0.19 + 0.47 * rnd(),
      h = 0.35 + 0.71 * rnd() - 0.31 * reach;
    const blade = (t, side) => {
      const w = side * (1 - t) * (cape ? 0.043 : 0.069),
        r = (0.23 + 0.77 * t * t) * reach;
      vertices.push(
        cos(theta) * r + sin(theta) * w,
        h * t * (1.49 - 0.49 * t),
        sin(theta) * r - cos(theta) * w,
      );
      colours.push(0.35 + t * 0.85, 0.34 + t * 0.78, 0.27 + t * 0.74);
    };
    blade(0, -1);
    blade(0, 1);
    blade(0.55, 1);
    blade(0, -1);
    blade(0.55, 1);
    blade(0.55, -1);
    blade(0.55, -1);
    blade(0.55, 1);
    blade(1, 0);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({ name: 'sedge', vertexColors: true, side: T.DoubleSide });
  const dummy = new T.Object3D();
  for (let start = -30; start < route.end + 30; start += 45) {
    const count = cape ? 445 : 134;
    const mesh = new T.InstancedMesh(g, mat, count);
    mesh.count = 0;
    mesh.receiveShadow = true;
    for (let j = 0; j < count; j++) {
      const s = start + 45 * rnd(),
        a = (rnd() < 0.5 ? -1 : 1) * (2 + 22 * rnd() ** 2),
        x = route.line(s) + a;
      const { y, edge, bed, wet, sand } = route.section(s)(a);
      if (wet || edge < 0.28 || (!cape && !sand && edge < 2.7)) continue;
      const h = (cape ? 0.27 : 0.17) + rnd() ** 2 * (cape ? 1.14 : 0.67);
      dummy.position.set(x, y - 0.06, -s);
      dummy.scale.set(h, h * (cape ? 1 : 0.81), h);
      dummy.rotation.y = rnd() * 6.28;
      dummy.updateMatrix();
      mesh.setMatrixAt(mesh.count, dummy.matrix);
      const col = new T.Color(
        cape ? (bed < 6 ? 0x719538 : rnd() < 0.46 ? 0xb79849 : 0x788137) : rnd() < 0.62 ? 0x7c793d : 0xc19554,
      );
      mesh.setColorAt(mesh.count++, col.multiplyScalar(0.69 + 0.54 * rnd()));
    }
    scene.add(mesh);
  }
}
