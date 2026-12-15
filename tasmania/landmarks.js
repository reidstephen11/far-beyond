import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import { at, line, height, bank, end, station, splitX } from './route.js';

const { sin, cos, PI } = Math;
// Static details share a draw call within each stretch. Moving water, spray
// and the lantern are animated separately.
export function landmarks(scene, obstacles) {
  const sections = [],
    rnd = stream(813),
    staticMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, flatShading: true });
  const parts = [],
    cube = new T.BoxGeometry(),
    rock = new T.DodecahedronGeometry(1);
  const wood = 0x5d4433,
    iron = 0x313b3d,
    cream = 0xe6debe,
    rust = 0xb64729;
  function piece(shape, x, y, s, w, h, d, col, rz = 0, rx = 0, ry = 0) {
    const g = shape.index ? shape.toNonIndexed() : shape.clone();
    g.deleteAttribute('uv');
    const color = new T.Color(col),
      rgb = new Float32Array(3 * g.attributes.position.count);
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    g.scale(w, h, d).rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, -s);
    parts.push(g);
  }
  const box = (...args) => piece(cube, ...args);
  function cylinder(x, y, s, top, base, h, col, n = 12) {
    piece(new T.CylinderGeometry(top, base, h, n), x, y, s, 1, 1, 1, col);
  }
  function solid(x, y, s, w, h, d) {
    obstacles.push({ wood: true, x, y, s, w, h, d });
  }
  function pack(from, to) {
    const g = mergeGeometries(parts.splice(0));
    const mesh = new T.Mesh(g, staticMat);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    sections.push({ from, to, mesh });
  }
  // The recovery point is on the visible painted band, not in the middle
  // of the post. The two trunk segments are solid to the truck as well.
  function bollard(m, side, reach = 1.72, dist = bank(at(m), side) + 0.46) {
    const s = at(m),
      x = line(s) + side * dist,
      y = height(x, s);
    const point = (h) => new T.Vector3(x, y + h, -s);
    cylinder(x, y + reach / 2 - 0.2, s, 0.137, 0.186, reach + 0.4, wood, 9);
    for (const h of [0.76, 0.99]) cylinder(x, y + h, s, 0.169, 0.17, 0.086, h < 0.9 ? cream : 0xff860f);
    cylinder(x, y + reach - 0.06, s, 0.151, 0.151, 0.13, iron);
    obstacles.push({
      x,
      s,
      tree: true,
      post: true,
      r: 0.16,
      foot: point(-0.28),
      knee: point(1),
      fork: point(reach),
      tie: point(0.88),
    });
  }
  for (const m of [531, 546, 563, 579, 592, 614, 631, 646, 663, 680, 697]) bollard(m, m % 2 ? 1 : -1);
  const stump = (m, dx, h) => {
    const s = at(m),
      x = line(s) + dx,
      y = height(x, s);
    cylinder(x, y + h / 2 - 0.15, s, 0.19, 0.42, h + 0.3, wood, 8);
    for (let j = 0; j < 6; j++)
      box(
        x + sin(j) * 0.15,
        y + h - 0.14 + cos(j) * 0.17,
        s + cos(j) * 0.13,
        0.13,
        0.69,
        0.15,
        j % 2 ? 0x9e794b : wood,
        0.16 * sin(j),
      );
    solid(x, y + h / 2, s, 0.49, h, 0.45);
  };
  stump(637, -3.49, 1.08);
  pack(518, 704);
  for (const m of [970, 985, 1001, 1016, 1031, 1046, 1061, 1076, 1091, 1105, 1120, 1134, 1146, 1156]) {
    bollard(m, m % 2 === 1 ? -1 : 1);
    if (m === 1146 || m === 1156) bollard(m, -1);
  }
  stump(1109, 3.44, 2.26);
  box(line(at(995)) - 3.62, -18.69, at(995), 1.87, 0.32, 0.36, wood, -0.16, 0, 0.58);
  for (let j = 0; j < 4; j++)
    box(
      line(at(995)) - 3.09 + j * 0.12,
      -18.57 + j * 0.06,
      at(995) + 0.49,
      0.14,
      0.51,
      0.09,
      0xb18659,
      -0.54,
    );
  for (let j = 0; j < 130; j++) {
    const s = at(1041 + 12 * rnd()),
      x = line(s) + 2.8 + rnd() * 1.1;
    box(
      x,
      height(x, s) + 0.08,
      s,
      0.012,
      0.65,
      0.016,
      j % 2 ? 0xad9651 : 0x766532,
      1.01 + rnd() * 0.26,
      0,
      rnd() - 0.5,
    );
  }
  pack(965, 1160);
  // Broken timber bridge on the upstream side. The old deck stops short
  // of the first submerged boulder. The crossing runs beside the piers.
  for (const side of [-1, 1]) {
    for (const m of [307, 313, 320, 329, 335, 341]) {
      const s = at(m),
        x = line(s) - 7.9 + side * 1.63,
        top = m === 320 || m === 329 ? -17.56 + rnd() : -15.62;
      cylinder(x, (top - 20) / 2, s, 0.237, 0.34, top + 20, wood, 10);
      cylinder(x, top - 0.21, s, 0.26, 0.26, 0.094, iron);
      solid(x, (top - 20) / 2, s, 0.48, 20 + top, 0.48);
      if (m !== 320 && m !== 329) {
        box(x, -15.49, s, 1.1, 0.35, 0.49, wood);
        box(x, -15.27, s + (m < 324 ? 1 : -1), 0.31, 0.46, 5.6 + rnd(), wood, 0, 0.052 * (rnd() - 0.5));
      }
    }
    const s = at(324 + side * 16);
    for (let j = 0; j < 23; j++) {
      const d = s + side * (j - 10) * 0.37;
      box(
        line(s) - 7.9,
        -14.97,
        d,
        4.27,
        0.21,
        0.342,
        j % 3 ? 0x725744 : 0x80634d,
        0,
        (j < 4 ? 0.29 : 0.02) * rnd(),
        0.028 * rnd(),
      );
    }
    for (let j = 0; j < 6; j++)
      box(line(s) - 7.9, -16.62, s + side * (4.6 + 0.32 * j), 4.9, 2.72, 0.31, wood);
  }
  for (const side of [-1, 1]) {
    bollard(310, side, 1.69, 4.55);
    bollard(339, side, 2.14, 4.45);
    bollard(347, side, 1.87, 4.55);
  }
  for (let j = 0; j < 42; j++) {
    const s = at(324) + (rnd() - 0.5) * 23,
      x = line(s) + (j % 2 ? 1 : -1) * (9.9 + rnd() * 36);
    piece(rock, x, -18.29, s, 0.88 + rnd(), 0.48 + rnd() * 0.58, 1.18, 0x504d43, rnd(), rnd(), rnd());
  }
  pack(300, 347);
  // A band of granite outcrops with white water coming down through the gaps.
  const falls = [];
  for (const m of [404, 438, 479]) {
    const s = at(m),
      x = line(s) - 9.3,
      y = height(line(s), s);
    for (let j = 0; j < 44; j++) {
      const dx = rnd() * 4.2 - 3.2,
        dz = rnd() * 18 - 9;
      const h = (1 - Math.abs(dz) / 11) * 6.4 - 0.36 * dx;
      piece(
        rock,
        x + dx,
        y + h * 0.41 - 1,
        s + dz,
        2.1 + rnd() * 0.84,
        h * 0.62 + 1,
        2.3,
        j % 3 ? 0x565755 : 0x73736f,
        0.25 * rnd(),
        rnd() * 0.22,
        rnd() * 0.8,
      );
    }
    for (let j = 0; j < 16; j++) {
      const z = s + 4.4 * (rnd() - 0.5);
      piece(rock, x + 4.64, y + 0.54, z, 1.25, 0.9, 0.91, 0x61635c, rnd(), rnd(), rnd());
    }
    const drop = new T.Mesh(
      new T.PlaneGeometry(4.3, 6.7),
      new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { t: { value: 0 } },
        vertexShader: `varying vec2 v;void main(){v=uv;vec3 p=position;p.z=2.2*pow(1.-uv.y,2.)+.13*sin(14.*uv.x);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `varying vec2 v;uniform float t;
      void main(){float a=v.x+.006*sin(18.*v.y+4.*t);
        float run=.5+.27*sin(67.*a)+.16*cos(317.*a+v.y*9.+8.*t)+.1*cos(451.*a);
        float mist=.58+.29*cos(41.*v.y+15.*t+run*7.)+.18*cos(438.*a+23.*v.y+39.*t);
        float edge=smoothstep(0.,.14,min(a,1.-a))*smoothstep(0.,.09,min(v.y,1.-v.y));
        gl_FragColor=vec4(vec3(.56,.69,.73)+.36*mist,edge*min(1.,run+.23*mist));
        #include <colorspace_fragment>
      }`,
      }),
    );
    drop.rotation.y = 1.42;
    drop.position.set(x + 2.94, y + 4.03, -s);
    scene.add(drop);
    falls.push({ drop, m });
  }
  pack(387, 495);
  // A torn root ball blocks the way between the two tracks.
  const ys = at(739),
    rootX = splitX - 4.82,
    base = height(rootX, ys);
  piece(rock, rootX, base + 0.84, ys, 2.18, 2.11, 1.56, 0x382a21);
  for (let j = 0; j < 36; j++) {
    const a = j * 2.4 + rnd() * 0.5;
    box(
      rootX + cos(a) * 1.38,
      base + 1 + 1.47 * sin(a),
      ys - 1 + rnd(),
      1.4 + 2.2 * rnd(),
      0.09 + rnd() * 0.21,
      0.22,
      j % 3 ? wood : 0x866849,
      a + 0.52 * (rnd() - 0.5),
      rnd(),
      0.59 * rnd(),
    );
  }
  box(rootX - 6.36, base + 0.58, ys + 2, 14, 0.97, 0.98, 0x887765, 0.14, 0, -0.32);
  for (let j = 0; j < 10; j++)
    box(rootX - j - 3, base + 1.19, ys + 2, 0.22, 2 + rnd() * 3, 0.23, 0x645748, 0.52, rnd(), 0);
  solid(rootX, base + 0.83, ys, 3.22, 3.27, 2.86);
  for (const m of [747, 766, 788, 808]) bollard(m, 1, 1.56, splitX - line(at(m)) + 3.66);
  pack(719, 815);
  // Breaker Head. The moving cone tapers to a single point behind the lantern glass.
  const x = line(end) + 5.6,
    s = end + 10,
    y = height(x, s);
  const white = 0xe5e1d2,
    red = 0xae3326;
  cylinder(x, y + 0.29, s, 2.81, 3, 1.44, iron, 24);
  for (let i = 0; i < 5; i++)
    cylinder(
      x,
      y + 1.95 + i * 2.44,
      s,
      2.28 - (i + 1) * 0.182,
      2.28 - i * 0.182,
      2.45,
      i % 2 ? red : white,
      24,
    );
  cylinder(x, y + 13.26, s, 2.24, 1.49, 0.63, cream, 24);
  cylinder(x, y + 13.66, s, 2.28, 2.28, 0.22, iron, 24);
  cylinder(x, y + 14.11, s, 1.26, 1.28, 0.93, red, 20);
  for (let i = 0; i < 18; i++) {
    const a = (i * PI) / 9;
    cylinder(x + sin(a) * 2.16, y + 14.13, s + cos(a) * 2.16, 0.045, 0.045, 0.99, iron, 5);
    cylinder(x + sin(a) * 1.16, y + 15.31, s + cos(a) * 1.16, 0.042, 0.042, 1.67, iron, 5);
  }
  for (const h of [14.08, 14.61])
    piece(new T.TorusGeometry(2.17, 0.043, 5, 36), x, y + h, s, 1, 1, 1, iron, 0, PI / 2);
  cylinder(x, y + 16.25, s, 0.39, 1.59, 0.89, red, 20);
  cylinder(x, y + 17.17, s, 0.037, 0.076, 1.47, iron);
  for (const h of [3.34, 7.94, 10.51]) box(x, y + h, s - 2.21 + 0.073 * h, 0.53, 1.01, 0.15, iron);
  box(x, y + 1.73, s - 2.18, 1, 2.32, 0.21, red);
  solid(x, y + 5, s, 4.1, 11, 4.1);
  const lamp = new T.Mesh(
    new T.CylinderGeometry(1.16, 1.16, 1.51, 18),
    new T.MeshBasicMaterial({ color: 0xffedaa, fog: false }),
  );
  lamp.position.set(x, y + 15.28, -s);
  scene.add(lamp);
  const lantern = new T.Group();
  lantern.position.copy(lamp.position);
  scene.add(lantern);
  const cone = new T.Mesh(
    new T.ConeGeometry(6.2, 66, 24, 1, true).translate(0, -33, 0).rotateX(-PI / 2),
    new T.ShaderMaterial({
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      transparent: true,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;void main(){gl_FragColor=vec4(1.,.91,.64,.185*v.y*v.y);}`,
    }),
  );
  cone.rotation.x = 0.125;
  lantern.add(cone);
  // A corrugated roof, timber boards, shutters and warm lit panes.
  const sx = line(end) - 6.87,
    sz = end + 0.3,
    sy = height(sx, sz);
  box(sx, sy + 1.04, sz, 4.8, 3.81, 6.25, cream);
  solid(sx, sy + 1.04, sz, 4.8, 3.81, 6.25);
  for (let j = 0; j < 18; j++) box(sx, sy + j * 0.165, sz, 4.87, 0.029, 6.29, 0x93866d);
  for (const k of [-1, 1]) {
    box(sx + 1.3 * k, sy + 3.41, sz, 2.94, 0.19, 6.98, red, -k * 0.45);
    for (let i = 0; i < 38; i++)
      box(sx + 1.3 * k, sy + 3.52, sz - 3.41 + i * 0.184, 2.98, 0.041, 0.039, 0x7f241e, -k * 0.45);
  }
  for (let i = 0; i < 13; i++) box(sx, sy + 2.95 + i * 0.077, sz, 4.77 - 0.354 * i, 0.09, 6.22, cream);
  box(sx - 0.6, sy + 3.97, sz + 0.8, 0.72, 2.2, 0.7, 0x6e5546);
  box(sx + 1.32, sy + 1.19, sz - 3.19, 1.17, 2.4, 0.13, 0x304639);
  for (const z of [-1.62, 1.47]) {
    box(sx + 2.46, sy + 1.76, sz + z, 0.13, 1.6, 1.69, iron);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        box(sx + 2.54, sy + 1.76 + 0.36 * a, sz + z + 0.38 * b, 0.04, 0.65, 0.68, 0xffc276);
  }
  for (let i = 0; i < 16; i++) {
    const s = end - 23 + i * 2.31,
      x = line(s) + 6.96,
      y = height(x, s);
    box(x, y + 0.53, s, 0.15, 1.59, 0.16, wood);
    for (const h of [0.56, 1.12]) box(x, y + h, s, 0.11, 0.13, 2.34, wood, 0, -0.05);
  }
  pack(1145, 1220);
  // A distant glint, seen through the gap above the second bend.
  const farBeacon = lantern.clone();
  farBeacon.add(lamp.clone());
  farBeacon.children[1].position.set(0, 0, 0);
  farBeacon.scale.setScalar(0.34);
  scene.add(farBeacon);
  const sea = new T.Mesh(
    new T.PlaneGeometry(248, 166, 155, 125),
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 } },
      vertexShader: `varying float h;varying float f;uniform float t;varying vec2 ocean;
    void main(){vec3 p=position;ocean=p.xy;h=sin(p.y*1.48+t*2.8+sin(p.x*.32))+.46*sin(p.y*.7+p.x*.48+t*2.25);p.z=h*.42;
    vec4 eye=modelViewMatrix*vec4(p,1.);f=smoothstep(22.,73.,length(eye.xyz));gl_Position=projectionMatrix*eye;}`,
      fragmentShader: `varying float h;varying float f;varying vec2 ocean;uniform float t;
    void main(){
      vec2 a=ocean+vec2(-1.3*t,t);
      float rough=.27*sin(7.*a.y+1.5*cos(2.*a.x))+.16*sin(2.*a.x+13.*a.y)+.19*cos(21.*a.y+sin(6.*a.x));
      vec3 sea=mix(vec3(.047,.099,.106)+.063*(h+rough),vec3(.71,.82,.85),smoothstep(.71,1.37,h+rough));gl_FragColor=vec4(mix(sea,vec3(.39,.46,.47),f),1.);
    #include <colorspace_fragment>
    }`,
    }),
  );
  sea.rotation.x = -PI / 2;
  sea.position.set(x, -20.34, -end - 67);
  scene.add(sea);
  return (t, c) => {
    const m = station(c.s);
    for (const { from, to, mesh } of sections) mesh.visible = m > from - 86 && m < to + 86;
    for (const f of falls) {
      f.drop.visible = Math.abs(m - f.m) < 43;
      f.drop.material.uniforms.t.value = t;
    }
    lamp.visible = lantern.visible = m > 1115;
    lantern.rotation.y = t * 0.72;
    farBeacon.visible = m > 847 && m < 913;
    if (farBeacon.visible) {
      farBeacon.position.set(line(at(897)) + 24, 3.2, -at(916));
      farBeacon.rotation.y = lantern.rotation.y;
    }
    sea.visible = m > 1120;
    sea.material.uniforms.t.value = t;
  };
}
