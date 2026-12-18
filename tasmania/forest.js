import { shard } from '../crossing/rockForms.js';
import { gust, fernWind } from './vegetation.js';
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { line, bank, offset, height, station, channel, waterAt } from './route.js';
import { ramp } from '../playground/course.js';

const { sin, cos, abs, PI } = Math;
const tau = PI * 2;
const C = (x) => new T.Color(x);
function scatter(scene, geo, material, count, cast = false) {
  const group = new T.InstancedMesh(geo, material, count);
  const m = new T.Object3D();
  group.receiveShadow = true;
  group.castShadow = cast;
  group.count = 0;
  scene.add(group);
  return (x, y, s, w, h, l, col, turn, pitch = 0, roll = 0) => {
    if (group.count >= count) throw Error('Plant limit exceeded');
    m.position.set(x, y, -s);
    m.rotation.set(pitch, turn, roll, 'YXZ');
    m.scale.set(w, h, l);
    m.updateMatrix();
    group.setMatrixAt(group.count, m.matrix);
    group.setColorAt(group.count++, col);
  };
}

// One long curved frond. The smaller leaflets fan out either side of its stem.
export function frond() {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 768;
  const g = canvas.getContext('2d'),
    rng = stream(5329);
  g.lineWidth = 4;
  g.strokeStyle = '#b7b69c';
  g.beginPath();
  g.moveTo(96, 768);
  g.lineTo(96, 0);
  g.stroke();
  for (let j = 0; j < 46; j++) {
    const t = j / 46;
    const v = 638 - t * 630;
    for (const k of [-1, 1]) {
      const width = 80 * k * (0.48 + 0.63 * sin(0.57 + 3.39 * t)) * (0.8 + 0.2 * rng());
      const rise = (13 + 39 * t) * (0.7 + rng() * 0.52);
      const l = 182 + Math.floor(rng() * 62);
      g.fillStyle = 'rgb(' + l + ',' + l + ',' + (l - 13) + ')';
      g.beginPath();
      g.moveTo(96, v);
      g.quadraticCurveTo(96 + width * 0.52, v - rise * 0.89 - 9, 96 + width, v - rise);
      g.quadraticCurveTo(96 + width * 0.61, v - rise * 0.3, 96, v + 7);
      g.fill();
      g.strokeStyle = '#787d6444';
      g.lineWidth = 1.8;
      g.beginPath();
      g.moveTo(96, v + 2);
      g.lineTo(96 + width, v - rise);
      g.stroke();
    }
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const geo = new T.PlaneGeometry(1, 1, 2, 7),
    p = geo.attributes.position;
  const rgb = [];
  for (let i = 0; i < p.count; i++) {
    const v = p.getY(i) + 0.5,
      x = p.getX(i);
    p.setXYZ(i, x * 0.37, 1.9 * v - 2.03 * v * v - 0.14 * abs(x), 1.37 * v);
    const q = 0.39 + 0.61 * ramp(0, 0.52, v);
    rgb.push(q, q, q * 0.94);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  geo.computeVertexNormals();
  const material = new T.MeshLambertMaterial({
    map: texture,
    alphaTest: 0.35,
    side: T.DoubleSide,
    vertexColors: true,
  });
  fernWind(material);
  material.name = 'fern';
  return [geo, material];
}
export function sedge() {
  const geo = new T.BufferGeometry(),
    p = [],
    col = [],
    rng = stream(57993);
  for (let i = 0; i < 34; i++) {
    const a = tau * rng(),
      x = cos(a),
      z = sin(a);
    const r = rng() * 0.18,
      h = 0.19 + 0.37 * rng(),
      w = 0.007 + 0.014 * rng();
    const reach = r + 0.14 + rng() * 0.24;
    p.push(x * r - w * z, -0.05, z * r + w * x, x * r + w * z, -0.05, z * r - w * x, x * reach, h, z * reach);
    col.push(0.19, 0.22, 0.12, 0.39, 0.39, 0.21, 1, 0.94, 0.71);
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const material = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  material.name = 'sedge';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gust = gust;
    shader.vertexShader =
      'attribute vec3 pressed; uniform vec2 gust;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      float sway=.86+.34*sin(gust.x*3.+.78*instanceMatrix[3].z+1.22*instanceMatrix[3].x);
      float weight=smoothstep(0.,7.,pressed.x-gust.x);
      vec3 bend=mix(vec3(1.,-.24,.12)*gust.y*sway,vec3(.87*pressed.y,-.94,.87*pressed.z),weight);
      mvPosition.xyz+=mat3(viewMatrix)*bend*max(0.,position.y)*length(instanceMatrix[1].xyz);
      gl_Position=projectionMatrix*mvPosition;
    `,
      );
  };
  return [geo, material];
}
export function forest(scene, texture, lo, hi, maps) {
  const place = () => lo + (hi - lo) * rng();
  const open = (s) => station(s) > 954 || (station(s) > 512 && station(s) < 702);
  const clear = (x, s, d) => abs(offset(x, s)) < d - 0.32 || abs(channel(x, s)) < 14.7 || station(s) > 1205;

  const rng = stream(320 + lo),
    dir = () => (rng() < 0.5 ? -1 : 1);
  const leaf = scatter(scene, ...(maps.frond ??= frond()), 8700, true);
  const stem = scatter(
    scene,
    new T.CylinderGeometry(0.86, 1, 1, 8),
    new T.MeshLambertMaterial({ name: 'bark', map: texture, flatShading: true }),
    490,
    true,
  );
  const green = [0x537c3c, 0x7c9e48, 0x408052, 0x6a9e54, 0x93a843].map(C);
  const trunk = C(0x40332a);
  const tuft = scatter(scene, ...(maps.sedge ??= sedge()), 5700);
  const chip = scatter(
    scene,
    shard(2),
    new T.MeshLambertMaterial({ map: texture, flatShading: true }),
    5900,
  );
  const pebble = C(0x806c55),
    pale = C(0xcaa779),
    slate = C(0x57564b),
    moss = C(0x758240);
  const straw = C(0xd9a251),
    reed = C(0x839046),
    rush = C(0x637f38);
  function fern(x, s, h, size) {
    const y = height(x, s);
    const tall = h > 0.5;
    if (tall) stem(x, y + h * 0.5 - 0.06, s, 0.157 * size, h + 0.22, 0.157 * size, trunk, rng() * 3);
    const shade = green[Math.floor(rng() * green.length)];
    const n = tall ? 16 : 10;
    const start = rng() * tau;
    for (let i = 0; i < n; i++) {
      const a = start + i * 2.4;
      const w = size * (0.76 + 0.4 * rng());
      const tilt = i < n * 0.3 ? 0.1 + rng() * 0.64 : -0.61 + 0.65 * rng();
      const tint = shade.clone().multiplyScalar((0.59 + 0.43 * rng()) * (1 - tilt * 0.49));
      if (i % 7 === 0) tint.lerp(straw, 0.44);
      leaf(x, y + h - 0.01, s, w, w * (0.7 + rng() * 0.48), w, tint, a, tilt, 0.36 * rng() - 0.18);
    }
  }
  for (let j = 0; j < 525; j++) {
    const s = place(),
      k = dir(),
      d = bank(s, k);
    const tall = rng() > 0.68;
    const a = k * (d + (tall ? 1.44 : 0.38) + rng() ** 1.6 * 10);
    if (open(s) || clear(line(s) + a, s, d)) continue;
    fern(
      line(s) + a,
      s,
      tall ? 0.69 + 2.04 * rng() : 0.055,
      tall ? 0.88 + 0.58 * rng() : 0.29 + 0.41 * rng(),
    );
  }
  for (const [s, a, h] of [
    [5.8, 4.9, 1.49],
    [10, -4.78, 1.92],
    [17.5, 4.8, 1.96],
    [21, -5.4, 1.54],
    [39, 4.3, 1.64],
    [66, -4.65, 2.36],
    [109, 4.8, 2.25],
    [140, -5.1, 1.74],
  ])
    if (s >= lo && s < hi) fern(line(s) + a, s, h, 1.24);
  for (let i = 0; i < 3490; i++) {
    const s = place(),
      k = dir(),
      d = bank(s, k);
    const a = k * (d - 0.24 + (open(s) ? 16 : 6.9) * rng() ** 1.96);
    const x = line(s) + a,
      y = height(x, s);
    if (clear(x, s, d)) continue;
    const col = (rng() > 0.51 ? reed : rush)
      .clone()
      .lerp(straw, open(s) ? 0.55 + rng() * 0.4 : rng() ** 2 * 0.85)
      .multiplyScalar(0.6 + 0.7 * rng());
    const f = (0.46 + 0.98 * rng()) * (0.52 + 0.52 * ramp(-0.36, 0.81, abs(a) - d));
    tuft(x, y - 0.02, s, f, f * (0.75 + 0.7 * rng()), f, col, tau * rng());
    if (i % 4 === 0) {
      const q = 0.065 + 0.34 * rng() ** 2;
      chip(
        x,
        y - q * 0.34,
        s,
        q * 1.18,
        q * 0.83,
        q * 1.43,
        slate.clone().lerp(moss, 0.12 + 0.47 * rng()),
        tau * rng(),
        0.2,
        0.1,
      );
    }
  }
  // Stone chips and leaves collect on the two lips of the wheel marks.
  const litter = scatter(
    scene,
    new T.PlaneGeometry().rotateX(-PI / 2),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    6900,
  );
  for (let i = 0; i < 2300; i++) {
    const s = place(),
      k = dir(),
      d = bank(s, k);
    const a = k * (i % 3 === 0 ? rng() * d : d - 0.17 - rng() ** 1.42 * 1.21);
    const x = line(s) + a,
      y = height(x, s);
    if (waterAt(x, s) != null) continue;
    const r = 0.013 + 0.062 * rng() ** 3;
    chip(
      x,
      y - 0.007,
      s,
      r,
      r * 0.61,
      r * 1.62,
      pebble
        .clone()
        .lerp(pale, rng() ** 2)
        .multiplyScalar(0.42 + 0.88 * rng()),
      rng() * tau,
      0.22,
      0.41,
    );
    for (let j = 0; j < 3; j++) {
      const u = x + 0.51 * rng() - 0.25,
        v = s + 0.85 * rng() - 0.42,
        w = 0.014 + rng() * 0.02;
      const ry = Math.atan((height(u + 0.06, v) - height(u - 0.06, v)) / 0.12);
      const rx = Math.atan((height(u, v + 0.06) - height(u, v - 0.06)) / 0.12);
      const col = C([0xbb803d, 0x5f472a, 0xa89948, 0xce9344, 0x593414][Math.floor(rng() * 5)]);
      litter(u, height(u, v) + 0.014, v, w, 1, w * 4.42, col, rng() * tau, rx * 0.54, ry * 0.54);
    }
  }
  const log = scatter(
    scene,
    new T.CylinderGeometry(0.84, 1, 1, 10),
    new T.MeshLambertMaterial({ name: 'bark', map: texture, flatShading: true }),
    320,
    true,
  );
  for (let i = 0; i < 44; i++) {
    const s = place(),
      k = dir(),
      a = k * (bank(s, k) + 1.2 + rng() * 5.2);
    const x = line(s) + a,
      L = 1.35 + 3.2 * rng(),
      r = 0.11 + 0.18 * rng(),
      az = 0.52 * rng() - 0.26;
    if (open(s) || clear(x, s, bank(s, k) + 0.6)) continue;
    const slope = Math.atan((height(x, s + L * 0.5) - height(x, s - L * 0.5)) / L);
    const y = height(x, s) + r * 0.56;
    log(x, y, s, r, L, r, C(0x4e4234), az, -PI * 0.5 + slope);
    for (let j = 0; j < 4; j++) {
      const t = L * (rng() - 0.5);
      chip(
        x + sin(az) * t,
        y + r * 0.76 - t * sin(slope),
        s - cos(az) * t,
        r * 0.83,
        r * 0.42,
        0.21 + rng() * 0.65,
        moss,
        az,
        -slope,
      );
    }
  }
}
