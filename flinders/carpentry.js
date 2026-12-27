// Timber, iron and signs, shared by the open tracks.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';

const { sin, max, min } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
export const yaw = (h) => new T.Quaternion().setFromAxisAngle(V(0, 1, 0), -h);

export function rough(w, h, d) {
  const g = new T.BoxGeometry(w, h, d, max(1, Math.round(w / 0.5)), 1, max(1, Math.round(d / 0.5)));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = 13 * p.getX(i) + 7 * p.getZ(i) + 19 * p.getY(i);
    p.setXYZ(
      i,
      p.getX(i) + 0.012 * sin(a),
      p.getY(i) + 0.01 * sin(a * 1.7),
      p.getZ(i) + 0.012 * sin(a * 2.3),
    );
  }
  g.computeVertexNormals();
  return g;
}
/** A flat sign with its own front. The plain sides are drawn in one go. */
export function plate(w, h, d, face, plain) {
  const g = new T.BoxGeometry(w, h, d);
  g.clearGroups();
  g.addGroup(0, 24, 0);
  g.addGroup(24, 6, 1);
  g.addGroup(30, 6, 0);
  return new T.Mesh(g, [plain, face]);
}
function woodPicture() {
  const rnd = stream(207),
    a = document.createElement('canvas');
  a.width = 128;
  a.height = 512;
  const g = a.getContext('2d');
  g.fillStyle = '#c2b8aa';
  g.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 420; i++) {
    g.fillStyle = ['#7d706355', '#efe6d655', '#5c504766', '#a4968555'][i % 4];
    g.fillRect(rnd() * 128, rnd() * 512, 0.6 + 2.2 * rnd(), 30 + 240 * rnd());
  }
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
function board(name, detail) {
  const a = document.createElement('canvas');
  a.width = 768;
  a.height = 224;
  const g = a.getContext('2d');
  g.fillStyle = '#5b2d20';
  g.fillRect(0, 0, 768, 224);
  g.strokeStyle = '#f0dcb4';
  g.lineWidth = 5;
  g.strokeRect(11, 11, 746, 202);
  g.textAlign = 'center';
  g.fillStyle = '#fff1d2';
  g.font = 'bold 82px "Barlow Condensed", sans-serif';
  g.fillText(name.toUpperCase(), 384, 112, 700);
  g.fillStyle = '#ffc773';
  g.font = 'bold 44px "Barlow Condensed", sans-serif';
  g.fillText(detail, 384, 180, 700);
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Pieces are gathered by material. Call `finish` once everything is built. */
export function carpentry(scene, obstacles, land) {
  const grain = woodPicture();
  const timber = new T.MeshLambertMaterial({ map: grain, color: 0xb09a86 });
  const iron = new T.MeshStandardMaterial({ color: 0x9d9c98, roughness: 0.62, metalness: 0.55 });
  const rust = new T.MeshStandardMaterial({ color: 0x8a5238, roughness: 0.86, metalness: 0.25 });
  const parts = new Map();
  /** A plank, post or bar. Merged by material at the end. `solid` also stops a truck. */
  function piece(material, geometry, position, turn, solid) {
    geometry.applyQuaternion(turn ?? new T.Quaternion()).translate(position.x, position.y, position.z);
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(geometry.index ? geometry.toNonIndexed() : geometry);
    if (solid)
      obstacles.push({
        wood: true,
        x: position.x,
        y: position.y,
        s: -position.z,
        w: solid[0],
        h: solid[1],
        d: solid[2],
        turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
      });
  }
  const bar = (material, a, b, r, sides = 6) => {
    const d = b.clone().sub(a),
      g = new T.CylinderGeometry(r, r, d.length(), sides, 1);
    piece(
      material,
      g,
      a.clone().add(b).multiplyScalar(0.5),
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()),
    );
  };
  const post = (x, s, h, r, y = land.height(x, s)) => {
    const at = (t) => V(x, y + t, -s);
    bar(timber, at(-0.4), at(h), r, 7);
    obstacles.push({
      tree: true,
      post: true,
      x,
      s,
      r,
      foot: at(-0.3),
      knee: at(h * 0.6),
      fork: at(h),
      tie: at(min(0.8, h * 0.6)),
    });
  };
  /** A post on its own that a truck can push over (crossing/markerPosts.js), and what is fixed to it. */
  const marker = (x, s, h, r, y, fixed = []) => {
    const pole = new T.Mesh(new T.CylinderGeometry(r, r, h + 0.4, 7), timber);
    pole.position.set(x, y + h / 2 - 0.2, -s);
    pole.castShadow = pole.receiveShadow = true;
    scene.add(pole);
    const at = (t) => V(x, y + t, -s);
    obstacles.push({
      tree: true,
      post: true,
      marker: { y, high: h, parts: [pole, ...fixed] },
      x,
      s,
      r,
      foot: at(-0.3),
      knee: at(h * 0.6),
      fork: at(h),
      tie: at(min(0.8, h * 0.6)),
    });
    return pole;
  };
  /** Trucks hit a sign's board instead of passing through it. */
  const stop = (b, w, h) => {
    const { x, y, z, w: turn } = b.quaternion;
    obstacles.push({
      wood: true,
      x: b.position.x,
      y: b.position.y,
      s: -b.position.z,
      w,
      h,
      d: 0.12,
      turn: { x, y, z, w: turn },
    });
  };
  // Signs are painted on the front only.
  const sign = (x, s, heading, name, detail) => {
    const y = land.height(x, s);
    post(x, s, 2.1, 0.075, y);
    const face = new T.MeshLambertMaterial({ map: board(name, detail) });
    const b = plate(2.3, 0.67, 0.07, face, timber);
    b.quaternion.copy(yaw(heading));
    b.position.set(x, y + 1.62, -s).add(V(0, 0, 0.1).applyQuaternion(b.quaternion));
    b.castShadow = b.receiveShadow = true;
    scene.add(b);
    stop(b, 2.3, 0.67);
  };
  function finish() {
    for (const [material, list] of parts) {
      const mesh = new T.Mesh(
        mergeGeometries(
          list.map((g) => {
            for (const name of Object.keys(g.attributes))
              if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
            return g;
          }),
        ),
        material,
      );
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  return { timber, iron, rust, piece, bar, post, marker, stop, sign, finish };
}
