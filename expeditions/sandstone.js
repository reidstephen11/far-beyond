import * as T from 'three';
import { expedition as route } from './route.js';
import { grain } from '../tasmania/grain.js';
import { stream } from '../crossing/fracture.js';

const { cos, sin, abs, PI } = Math;

// Sample in world space so tilted joints still run across adjacent faces.
function rockMaterial(vertexColors) {
  const mat = new T.MeshLambertMaterial({ flatShading: true, side: T.DoubleSide, vertexColors });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rockGrain = { value: grain() };
    shader.vertexShader =
      'varying vec3 bluff;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #ifdef USE_INSTANCING
        bluff=(instanceMatrix*vec4(position,1.)).xyz;
      #else
        bluff=position;
      #endif
      #include <project_vertex>
    `,
      );
    shader.fragmentShader =
      'varying vec3 bluff;uniform sampler2D rockGrain;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 p=vec2(bluff.x*.57+bluff.z*.91,bluff.y+.09*bluff.x);
      vec3 grit=texture2D(rockGrain,p*.127).rgb-.5;
      vec3 wash=texture2D(rockGrain,p*vec2(.023,.009)).rgb-.5;
      float layer=bluff.y*.95+.64*wash.r+grit.r*.26+.035*bluff.z;
      float seams=smoothstep(.8,1.,sin(layer*2.35))*smoothstep(.2,.74,grit.g+.49);
      diffuseColor.rgb*=.87+dot(grit,vec3(.41,.16,.25))+dot(wash,vec3(.31,.28,.18))+.075*cos(layer*5.)-.23*seams;
    `,
      );
  };
  return mat;
}

// Erosion cuts vertical grooves through harder shelves. Keep the same joints
// from bottom to top, with pale bands breaking across the faces.
function mesas(scene, rnd) {
  const pos = [],
    rgb = [],
    idx = [];
  const layers = [
    [0, 1.45],
    [0.29, 1.24],
    [0.41, 1.08],
    [0.44, 1.01],
    [0.46, 1.025],
    [0.5, 0.93],
    [0.58, 0.92],
    [0.67, 0.92],
    [0.7, 0.94],
    [0.72, 0.81],
    [0.87, 0.8],
    [0.94, 0.74],
    [0.98, 0.7],
    [1, 0.53],
    [1.005, 0],
  ];
  const tones = [
    0x733421, 0xa95132, 0xc1673e, 0x94492b, 0xe69760, 0xbd5b39, 0xad492e, 0xc85b34, 0xe68954, 0xb35437,
    0xb75032, 0xd26f39, 0xf39251, 0xffb770, 0xf9a765,
  ];
  function tower(x, s, r, h, stretch, back = false) {
    const yaw = rnd() * PI,
      seed = rnd() * 8,
      n = 38;
    const base = pos.length / 3;
    for (const [j, [height, width]] of layers.entries()) {
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * 2 * PI;
        const w =
          1 +
          0.104 * sin(3 * a + seed) +
          0.12 * cos(5 * a + seed) +
          0.044 * sin(12 * a - seed) +
          0.043 * sin(17 * a);
        const radius = r * width * (w + 0.032 * rnd());
        const u = radius * cos(a),
          v = radius * sin(a) * stretch;
        const east = x + u * cos(yaw) + v * sin(yaw),
          north = s - u * sin(yaw) + v * cos(yaw);
        // Keep remote canyon walls behind both forks even at their widest foot.
        const outside = back
          ? east
          : Math.sign(x) * Math.max(36 + 3 * sin(north * 0.13), east * Math.sign(x));
        pos.push(outside, -26 + h * height + 1.1 * sin(seed + 3 * a) * width + 0.31 * rnd(), -north);
        const colour = new T.Color(tones[j]).multiplyScalar(
          0.55 + 0.35 * w + 0.15 * rnd() + 0.105 * cos(13 * a),
        );
        rgb.push(colour.r, colour.g, colour.b);
        if (k < n && j) {
          const b = base + j * (n + 1) + k;
          idx.push(b - n - 1, b - n, b, b, b - n, b + 1);
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let s = -112; s < route.end + 132; s += 22 + rnd() * 24) {
      const x = side * (122 + rnd() * 90),
        h = 36 + 56 * rnd() ** 2;
      tower(x, s, 17 + 20 * rnd(), h, 1.6);
      tower(x * 0.86, s + 17, 6 + 11 * rnd(), h * (0.67 + rnd() * 0.34), 1.3);
    }
  }
  for (const s of [-121, route.end + 132]) {
    for (let x = -80; x <= 80; x += 30) tower(x, s + 9 * rnd(), 17 + 31 * rnd(), 40 + 42 * rnd(), 1.3, true);
  }
  for (const [x, s, r, h] of [
    [-49, 95, 12, 74],
    [-41, 102, 7, 58],
    [65, 143, 13, 56],
    [57, 146, 8, 72],
    [-65, 271, 24, 78],
    [48, 367, 20, 54],
    [-54, 418, 12, 88],
    [56, 531, 10, 87],
    [43, 538, 5, 77],
    [-48, 612, 15, 65],
  ])
    tower(x, s, r, h, 1.26);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new T.Mesh(g, rockMaterial(true));
  m.receiveShadow = true;
  scene.add(m);
}

function skyline(scene) {
  const g = new T.PlaneGeometry(1, 1, 650, 12),
    p = g.attributes.position;
  const rgb = [],
    haze = new T.Color(0xe4baa0),
    ridge = new T.Color(0x7d707f),
    snow = new T.Color(0xffebe0);
  for (let i = 0; i < p.count; i++) {
    const a = (2 * PI * (i % 651)) / 650,
      v = 1 - Math.floor(i / 651) / 12;
    const tooth = 0.3 * sin(33 * a) + 0.19 * cos(a * 54) + 0.08 * cos(98 * a) + 0.09 * sin(126 * a);
    const h = 42 + 23 * sin(a * 5) + 12 * cos(a * 11) + 7 * cos(a * 17) + tooth * 22;
    const y = -44 + v * (h + 44);
    p.setXYZ(i, 286 * sin(a), y, -286 * cos(a));
    const col = haze
      .clone()
      .lerp(ridge, Math.max(0, 0.25 + y * 0.005 + 0.18 * tooth))
      .lerp(snow, Math.min(1, Math.max(0, (y - 71 - 7 * sin(103 * a + v * 18)) * 0.09)));
    rgb.push(col.r, col.g, col.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide, vertexColors: true, fog: false }));
  scene.add(m);
  return m;
}

function rocks(scene, obstacles, rnd) {
  const shape = new T.DodecahedronGeometry(1, 1),
    pos = shape.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    pos.setXYZ(i, x + 0.14 * y, 0.86 * Math.tanh(1.54 * y) + 0.08 * sin(x * 4 + z), z * (1 + 0.16 * x));
  }
  shape.computeVertexNormals();
  const mesh = new T.InstancedMesh(shape, rockMaterial(false), 1450);
  mesh.count = 0;
  mesh.castShadow = mesh.receiveShadow = true;
  const body = new T.Object3D(),
    v = new T.Vector3();
  function boulder(s, a, r, anchor) {
    const x = route.line(s) + a,
      y = route.height(x, s);
    body.position.set(x, y, -s);
    body.scale.set(r * (0.79 + 0.31 * rnd()), r * (0.64 + 0.6 * rnd()), r * (1 + 0.56 * rnd()));
    body.rotation.set(0.51 * rnd(), rnd() * 6, 0.35 * rnd());
    body.updateMatrix();
    mesh.setMatrixAt(mesh.count, body.matrix);
    mesh.setColorAt(
      mesh.count++,
      new T.Color(rnd() > 0.47 ? 0xc56940 : 0xb45736).multiplyScalar(0.74 + 0.38 * rnd()),
    );
    if (abs(a) > 25 || r < 0.16) return;
    let topY = -Infinity;
    const vertices = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i)
        .applyMatrix4(body.matrix)
        .toArray(vertices, 3 * i);
      topY = Math.max(topY, v.y);
    }
    obstacles.push({ x, s, r, topY, vertices, rock: true, anchor });
  }
  for (let j = 0; j < 1330; j++) {
    const s = rnd() * (route.end + 52) - 26,
      a = (rnd() - 0.5) * 92;
    const { edge } = route.section(s)(a);
    if (edge < 1.6) continue;
    const r = Math.min(edge * 0.48, 0.085 + rnd() ** 3 * (edge < 4 ? 1.1 : 3.9));
    boulder(s, a, r, false);
  }
  // Large fixed boulders on the lips offer a pull from above or behind.
  for (const s of [
    18, 45, 62, 85, 103, 126, 148, 171, 191, 212, 237, 255, 274, 290, 302, 320, 344, 367, 387, 408, 430, 453,
    472, 489, 501, 518, 531, 556, 579, 595, 609, 626,
  ]) {
    const fork = route.fork(s),
      sign = fork < 0 ? -1 : 1;
    const edge = route.section(s)(0).edge;
    boulder(s, -sign * (1.19 - edge), 1.04, true);
    if (abs(fork) > 7) boulder(s, fork - sign * 3.52, 1.18, true);
  }
  scene.add(mesh);
}

export function sandstone(scene, obstacles) {
  const rnd = stream(854);
  mesas(scene, rnd);
  rocks(scene, obstacles, rnd);
  // The sandstone floor clips the ribbon of water as it winds out of view.
  const river = new T.PlaneGeometry(1, 1, 8, 136);
  const p = river.attributes.position,
    colours = [];
  const bank = new T.Color(0xae9362),
    pool = new T.Color(0x476d65);
  for (let i = 0; i < p.count; i++) {
    const s = 175 + (1 / 2 + p.getY(i)) * 212,
      dx = p.getX(i) * 25;
    p.setXYZ(i, route.gorge(s) + dx, -23.4, -s);
    const col = pool
      .clone()
      .lerp(bank, Math.min(1, (abs(dx) / 10) ** 4))
      .multiplyScalar(0.92 + 0.16 * sin(s * 0.54 + dx));
    colours.push(col.r, col.g, col.b);
  }
  river.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  scene.add(new T.Mesh(river, new T.MeshBasicMaterial({ vertexColors: true })));
  const mountains = scene.userData.weather ? null : skyline(scene);
  return (_time, c) => {
    if (mountains) mountains.position.set(c.x, 0, -c.s);
  };
}
