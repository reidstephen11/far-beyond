// Two camps, what is left of the drover's yards, a waterfall and one resident who should be left alone.
import * as T from 'three';
import { stream as seeded } from '../crossing/fracture.js';
import { grain } from '../tasmania/grain.js';
import { carpentry, yaw } from '../flinders/carpentry.js';
import { solidify, tube } from '../flinders/trees.js';
import { camp, areas, range } from './plan.js';
import { plunge } from './terrain.js';

const { sin, cos, PI, hypot } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);

export function outpost(scene, obstacles, land) {
  const rnd = seeded(4212),
    { timber, iron, piece, bar, post, sign, finish } = carpentry(scene, obstacles, land);
  const on = (x, s, lift = 0) => V(x, land.height(x, s) + lift, -s);

  // Signs at the two camps only. Everything else is there to be come across.
  sign(camp.x - 7.5, camp.s + 8.6, -1.25, 'Pentecost River', 'Range Camp is on the far side');
  sign(range.x - 5, range.s + 9, 1.35, 'Range Camp', 'You made it');
  sign(74, -14, -1.35, 'Crocodiles', 'Stay in the vehicle');

  // A fire ring, two swags and a billy at each camp.
  const ash = new T.MeshLambertMaterial({ color: 0x5a514b }),
    canvas = new T.MeshLambertMaterial({ color: 0x7d7a55 });
  for (const [cx, cs, turn] of [
    [camp.x + 9, camp.s + 9, 0.4],
    [range.x - 13, range.s - 3, 1.9],
  ]) {
    piece(ash, new T.CylinderGeometry(0.62, 0.7, 0.06, 14), on(cx, cs, 0.02));
    for (let i = 0; i < 10; i++) {
      const a = (i * 2 * PI) / 10,
        r = 0.13 + 0.05 * rnd();
      piece(ash, new T.DodecahedronGeometry(r), on(cx + 0.82 * cos(a), cs + 0.82 * sin(a), 0.05));
    }
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + turn;
      bar(
        timber,
        on(cx + 0.5 * cos(a), cs + 0.5 * sin(a), 0.06),
        on(cx - 0.3 * cos(a), cs - 0.3 * sin(a), 0.26),
        0.05,
      );
    }
    for (const k of [0, 1]) {
      const a = turn + 1.5 + k * 1.1,
        x = cx + 2.6 * cos(a),
        s = cs + 2.6 * sin(a);
      piece(
        canvas,
        new T.CapsuleGeometry(0.4, 1.5, 4, 10).rotateX(PI / 2).scale(1, 0.55, 1),
        on(x, s, 0.17),
        yaw(a),
      );
    }
    piece(iron, new T.CylinderGeometry(0.11, 0.11, 0.2, 12), on(cx + 0.95, cs - 0.5, 0.1));
  }

  // Stock yards on the island: leaning posts and the rails still hanging on them.
  const yard = [];
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * 2 * PI,
      x = 17 + 5.4 * cos(a),
      s = -72.5 + 5 * sin(a);
    if (i === 10 || i === 11 || i === 4 || land.height(x, s) < 1.35) {
      yard.push(null);
      continue;
    }
    const h = 1.35 + 0.35 * rnd();
    post(x, s, h, 0.09);
    yard.push(on(x, s));
  }
  yard.forEach((a, i) => {
    const b = yard[(i + 1) % yard.length];
    if (!a || !b) return;
    for (const h of [0.45, 0.85, 1.2])
      if (rnd() < 0.78)
        bar(
          timber,
          a.clone().add(V(0, h, 0)),
          b.clone().add(V(0, h - (rnd() < 0.2 ? h - 0.05 : 0), 0)),
          0.055,
          5,
        );
  });
  finish();

  // Bits of cloth tied to a stake mark each find. They only show from close by.
  const stakes = [];
  const waiting = new T.MeshLambertMaterial({
      color: 0xf2701c,
      side: T.DoubleSide,
      emissive: 0xf2701c,
      emissiveIntensity: 0.2,
    }),
    got = new T.MeshLambertMaterial({
      color: 0x37b98d,
      side: T.DoubleSide,
      emissive: 0x37b98d,
      emissiveIntensity: 0.2,
    });
  const stake = new T.CylinderGeometry(0.035, 0.05, 2.1, 6).translate(0, 0.85, 0),
    ribbon = new T.PlaneGeometry(0.62, 0.2, 8, 1).translate(0.31, 0, 0),
    rp = ribbon.attributes.position;
  for (let i = 0; i < rp.count; i++) rp.setZ(i, 0.07 * sin(rp.getX(i) * 10));
  ribbon.computeVertexNormals();
  for (const a of areas) {
    const [x, s] = a === range ? [range.flag[0] - 6, range.flag[1] + 4] : [a.flag[0] + 2, a.flag[1] + 1];
    const pole = new T.Mesh(stake, timber),
      tie = new T.Mesh(ribbon, waiting);
    pole.position.copy(on(x, s));
    tie.position.copy(on(x, s, 1.78));
    pole.castShadow = tie.castShadow = true;
    scene.add(pole, tie);
    stakes.push(tie);
  }

  // Water slides down the back wall of the gorge into the plunge pool.
  const fallAt = { x: plunge.x + 9.2, s: plunge.s + 9.2 };
  const turn = Math.atan2(fallAt.x - plunge.x, fallAt.s - plunge.s);
  const time = { value: 0 };
  const veil = new T.PlaneGeometry(3.4, 1, 10, 48),
    vp = veil.attributes.position;
  const top = land.height(plunge.x + 23 * sin(turn), plunge.s + 23 * cos(turn)) + 0.12;
  for (let i = 0; i < vp.count; i++) {
    const u = vp.getX(i),
      t = 0.5 - vp.getY(i),
      y = top + (plunge.level - 0.1 - top) * t;
    // Lie on the rock, a hand's width proud of it, and lean out towards the pool.
    let reach = 7;
    while (reach < 23) {
      const x = plunge.x + reach * sin(turn) + u * cos(turn),
        s = plunge.s + reach * cos(turn) - u * sin(turn);
      if (land.height(x, s) > y) break;
      reach += 0.15;
    }
    const d = reach - 0.35;
    vp.setXYZ(
      i,
      plunge.x + d * sin(turn) + u * cos(turn) * (0.55 + 0.6 * t),
      y,
      -(plunge.s + d * cos(turn) - u * sin(turn) * (0.55 + 0.6 * t)),
    );
  }
  veil.computeVertexNormals();
  const fall = new T.Mesh(
    veil,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { time, grit: { value: grain() } },
      vertexShader:
        'varying vec2 at;void main(){at=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 at; uniform float time; uniform sampler2D grit;
      void main(){
        float a=texture2D(grit,vec2(at.x*.55,at.y*.55+time*.42)).g, b=texture2D(grit,vec2(at.x*1.5+.3,at.y*1.+time*.63)).b;
        float body=smoothstep(.34,.72,a*.6+b*.5+.12*(1.-at.y));
        float side=smoothstep(0.,.22,at.x)*smoothstep(1.,.78,at.x);
        gl_FragColor=vec4(mix(vec3(.62,.76,.82),vec3(.98,.99,1.),body),side*(.16+.72*body)*smoothstep(1.,.985,at.y));
        #include <colorspace_fragment>
      }`,
    }),
  );
  fall.renderOrder = 2.1;
  fall.name = 'waterfall';
  scene.add(fall);

  // The crocodile, asleep on the sand below the island.
  {
    const parts = { p: [], n: [], uv: [], i: [] };
    const cx = 5.5,
      cs = -131,
      h = 0.55;
    const at = (l, side, up) => on(cx + l * sin(h) + side * cos(h), cs + l * cos(h) - side * sin(h), up);
    const spine = [
      [2.05, 0, 0.1, 0.05],
      [1.75, 0, 0.13, 0.11],
      [1.35, 0.02, 0.17, 0.16],
      [1.05, 0.03, 0.2, 0.15],
      [0.7, 0.02, 0.24, 0.27],
      [0.1, 0, 0.27, 0.34],
      [-0.5, -0.04, 0.24, 0.28],
      [-1.0, -0.16, 0.18, 0.18],
      [-1.6, -0.46, 0.12, 0.11],
      [-2.2, -0.62, 0.07, 0.05],
      [-2.6, -0.5, 0.05, 0.01],
    ];
    tube(
      spine.map(([l, v, y]) => at(l, v, y)),
      spine.map((p) => p[3]),
      9,
      parts,
    );
    for (const [l, side] of [
      [0.65, 1],
      [0.65, -1],
      [-0.45, 1],
      [-0.45, -1],
    ])
      tube(
        [at(l, side * 0.2, 0.2), at(l + 0.05, side * 0.5, 0.14), at(l + 0.25, side * 0.6, 0.03)],
        [0.1, 0.075, 0.05],
        5,
        parts,
      );
    const g = solidify(parts);
    const ridge = [];
    for (let l = -2; l < 0.9; l += 0.17) {
      const i = spine.findIndex((p) => p[0] <= l),
        a = spine[i - 1],
        b = spine[i],
        k = (l - a[0]) / (b[0] - a[0]),
        r = a[3] + (b[3] - a[3]) * k,
        v = a[1] + (b[1] - a[1]) * k,
        y = a[2] + (b[2] - a[2]) * k;
      for (const side of l > -1 ? [-0.5, 0.5] : [0]) ridge.push(at(l, v + side * r, y + r * 0.86));
    }
    const hide = new T.MeshLambertMaterial({ color: 0x6a6a4a });
    const croc = new T.Mesh(g, hide),
      scutes = new T.InstancedMesh(new T.ConeGeometry(0.045, 0.1, 4), hide, ridge.length);
    ridge.forEach((p, i) => scutes.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, p.y, p.z)));
    croc.castShadow = croc.receiveShadow = scutes.castShadow = true;
    scene.add(croc, scutes);
  }

  let shown = -1;
  return (t, c) => {
    time.value = t;
    stakes.forEach((f, i) => (f.rotation.y = 0.6 + 0.35 * sin(t * 1.7 + i * 2)));
    if (shown !== (c.found ?? 0)) {
      shown = c.found ?? 0;
      stakes.forEach((f, i) => (f.material = shown & (1 << i) ? got : waiting));
    }
    fall.visible = hypot(c.x - plunge.x, c.s - plunge.s) < 160;
  };
}
