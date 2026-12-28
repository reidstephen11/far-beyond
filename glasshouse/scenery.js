import { farLand } from '../crossing/farLand.js';
import { stoneSkin } from '../crossing/stoneSkin.js';
import { shard } from '../crossing/rockForms.js';
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { line, width, height, branch, ends } from './route.js';
import profiles from './horizon.json';
const { sin, cos, abs, max } = Math;
// Layers of forest and weathered volcanic plugs beyond the lookout.
// Keep their apparent size stable as the player moves across the map.
export function mountains(scene) {
  const range = new T.Group(),
    random = stream(4857);
  for (let k = 0; k < 4; k++) {
    const n = profiles[k].length,
      m = 10,
      geo = new T.PlaneGeometry(1, 1, n, m),
      p = geo.attributes.position,
      col = [];
    const low = new T.Color([0x233930, 0x374c49, 0x435372, 0x6c788f][k]);
    const high = new T.Color([0x758046, 0x889667, 0xd79864, 0xb7aba4][k]);
    const radius = 220 + 49 * k;
    for (let i = 0; i < p.count; i++) {
      const a = ((i % (n + 1)) / n - 0.5) * Math.PI * 2,
        v = 1 - Math.floor(i / (n + 1)) / m;
      // Elevation profiles in 0.2 degree steps. Measured slopes use 34 m grid cells.
      const j = (i % (n + 1)) % n;
      const [slope, distance] = profiles[k][j];
      const top = (radius * slope) / 3400 + (k < 2 ? random() * 0.67 : 0);
      const wave = sin(48 * a) + 0.64 * sin(99 * a + v);
      const r = radius - (1 - v) ** 2 * 37 + 2 * wave;
      const y = top - (1 - v) ** 1.65 * 84;
      p.setXYZ(i, r * sin(a), y, -r * cos(a));
      const rock =
        0.09 * cos(67 * a + v * 4) +
        0.065 * sin(204 * a + v * 5) +
        0.09 * cos(134 * a + v * 18) +
        0.12 * random();
      const c = low
        .clone()
        .lerp(
          high,
          max(
            0,
            0.105 +
              rock * 0.6 +
              0.061 * sin(41 * a) +
              (0.3 * max(0, profiles[k][(j + n - 4) % n][0] - slope)) / 56,
          ),
        );
      c.lerp(new T.Color(0xe5bf9d), max(0, 0.18 - v * 0.165 + 0.00046 * distance));
      col.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    const mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: !!scene.userData.weather }),
    );
    mesh.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 peak;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npeak=position;');
      shader.fragmentShader =
        'varying vec3 peak;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      float x=peak.x+.35*peak.z;
      float y=peak.y;
      float weather=sin(x*.68+sin(y*.15))*cos(y*.26+sin(x*.8))+.55*sin(3.*x+y*.36)+.3*sin(9.*x+2.*y);
      float grain=fract(sin(dot(floor(vec2(x,y)*4.),vec2(51.4,73.1)))*1513.3);
      float spur=sin(x*.39+y*.44+weather)+.6*sin(.81*x-.39*y)+.4*sin(2.1*x+.7*y+weather);
      float trees=sin(5.*x+4.3*y+weather)*sin(3.*x-5.2*y+weather);
      diffuseColor.rgb*=.83+.091*weather+.20*grain+.072*spur+.062*trees;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.085,.057),.43*(1.-smoothstep(-11.,6.,y+spur)));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.75,.57,.43),.23*(1.-smoothstep(-30.,24.,y+spur)));`,
        );
    };
    range.add(...farLand(mesh, 12));
  }
  scene.add(range);
  return (c) => range.position.set(c.x, c.y + (70 - c.y) * 0.05, -c.s);
}

function blades(count = 29, wide = 1) {
  const geo = new T.BufferGeometry(),
    points = [],
    col = [],
    rnd = stream(846);
  for (let i = 0; i < count; i++) {
    const a = rnd() * 6.28,
      w = (0.012 + rnd() * 0.025) * wide,
      h = 0.17 + rnd() * 0.44,
      r = 0.17 * rnd();
    const x = r * cos(a),
      z = r * sin(a);
    points.push(
      x - w * sin(a),
      -0.06,
      z + w * cos(a),
      x + w * sin(a),
      -0.06,
      z - w * cos(a),
      x + 0.32 * cos(a),
      h,
      z + 0.32 * sin(a),
    );
    col.push(0.21, 0.24, 0.15, 0.24, 0.26, 0.19, 1, 0.94, 0.67);
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}
export function details() {
  const grass = blades(),
    rock = shard(8),
    grassMat = new T.MeshLambertMaterial({ name: 'grass', side: T.DoubleSide, vertexColors: true });
  // Fewer, wider blades and plainer chips stand in on the TV beyond 16 m (crossing/tvScenery.js). On a
  // computer the chips keep their outline, with fewer faces beyond 50 m, where most are a dot or two wide.
  if (globalThis.tvConvoy) {
    grass.userData.simple = blades(11, 2.2);
    rock.userData.simple = new T.OctahedronGeometry().scale(0.95, 0.85, 0.8);
  } else if (!globalThis.matchMedia?.('(pointer: coarse)').matches)
    Object.assign(rock.userData, { simple: shard(8, true), from: 50 });
  const rockMat = stoneSkin(new T.MeshLambertMaterial({ flatShading: true }));
  return (group, lo, b = 0) => {
    const rnd = stream(1632 + lo),
      o = new T.Object3D();
    function batch(geo, mat, count) {
      const mesh = new T.InstancedMesh(geo, mat, count);
      mesh.receiveShadow = true;
      mesh.count = 0;
      group.add(mesh);
      return (x, y, s, w, h, l, col) => {
        o.position.set(x, y, -s);
        o.scale.set(w, h, l);
        o.rotation.set(0.2 * rnd(), rnd() * 6.28, 0.2 * rnd());
        o.updateMatrix();
        mesh.setMatrixAt(mesh.count, o.matrix);
        mesh.setColorAt(mesh.count++, col);
      };
    }
    const tuft = batch(grass, grassMat, 1600),
      chip = batch(rock, rockMat, 1950);
    const green = new T.Color(0x81944a),
      dry = new T.Color(0xe4bf77);
    for (let j = 0; j < 1600; j++) {
      const s = lo + rnd() * 96;
      const a = (rnd() - 0.5) * 2 * (width(s, 1, b) + 7),
        x = line(s, b) + a;
      if (branch(x, s) !== b || s > ends[b] + 3 || abs(a) < width(s, Math.sign(a), b) - 0.31) continue;
      const r = 0.41 + rnd() ** 2 * 1.35;
      tuft(x, height(x, s), s, r, r, r, green.clone().lerp(dry, rnd() ** 2));
    }
    for (let i = 0; i < 1950; i++) {
      const s = lo + 96 * rnd(),
        a = (rnd() - 0.5) * (width(s, 1, b) * 2 + 6),
        x = line(s, b) + a;

      if (branch(x, s) !== b || s > ends[b] + 3) continue;
      const shoulder = abs(a) > width(s, Math.sign(a), b) + 0.5;
      const r = 0.015 + rnd() ** 4 * (shoulder ? 0.27 : 0.085);
      const c = new T.Color(rnd() > 0.52 ? 0xb38867 : 0x805a45).multiplyScalar(0.54 + rnd() * 0.7);
      chip(x, height(x, s) - r * 0.12, s, r, r * 0.52, r * 1.22, c);
    }
  };
}

// Windrows of fallen gum leaves and drooping grass trees.
// Use the actual bank tangent to lay the leaf tips into the ground.
export function understorey(scene, lo = -6, hi = 157, b = 0) {
  const random = stream(8276),
    points = [],
    col = [];
  function triangle(a, b, c, colour) {
    points.push(...a, ...b, ...c);
    const { r, g, b: blue } = colour;
    col.push(0.67 * r, 0.67 * g, 0.67 * blue, r, g, blue, 0.9 * r, 0.9 * g, 0.9 * blue);
  }
  const tones = [0x755337, 0xb78751, 0x5b3828, 0x9b652e, 0xce9b61, 0xbf925a, 0xb2a069].map(
    (t) => new T.Color(t),
  );
  for (let i = 0; i < (lo < 0 ? 560 : 360); i++) {
    const s0 = lo + random() * (hi - lo),
      dir = random() > 0.5 ? 1 : -1;
    const a0 = dir * (width(s0, dir, b) - 0.65 + random() ** 2 * 3.6);
    for (let k = 0; k < 37; k++) {
      const s = s0 + (random() - 0.5) * 2.3,
        x = line(s, b) + a0 + random() - 0.5;
      const angle = random() * 6.28,
        l = 0.04 + 0.107 * random(),
        w = 0.009 + 0.018 * random();
      const X = l * cos(angle),
        Y = l * sin(angle),
        col = tones[Math.floor(random() * tones.length)];
      const pt = (u, v, h) => [x + u, height(x + u, s + v) + h, -s - v];
      const left = pt(-w * sin(angle), w * cos(angle), 0.026),
        right = pt(w * sin(angle), -w * cos(angle), 0.016);
      triangle(pt(-X, -Y, 0.012), left, right, col);
      triangle(right, left, pt(X, Y, 0.021), col);
    }
  }
  // The fallen leaves lie flat on the ground and never need to clear.
  const middles = points.map(() => 0),
    halves = [...middles];
  for (let i = 0; i < (lo < 0 ? 295 : 185); i++) {
    const s = lo + (hi - lo) * random(),
      dir = random() < 0.5 ? -1 : 1;
    const x = line(s, b) + dir * (width(s, dir, b) + 0.65 + random() * 6.3),
      y = height(x, s);
    const size = 0.36 + 0.91 * random();
    const green = new T.Color(0x4e672e).lerp(new T.Color(0x8da448), random());
    const first = points.length;
    for (let j = 0; j < 67; j++) {
      const a = j * 2.39996 + random() * 0.32,
        r = (0.15 + 0.72 * random()) * size,
        h = size * (1.11 - (0.72 * r) / size + 0.17 * random());
      const w = 0.025 * size,
        u = sin(a),
        v = cos(a);
      const p = [x, y - 0.095, -s],
        l = [x + r * u * 0.39 - w * v, y + h * 0.74, -s + r * v * 0.39 + w * u],
        q = [x + r * u * 0.39 + w * v, y + h * 0.74, -s + r * v * 0.39 - w * u];
      const tip = [x + r * u, y + h - 0.34 * r, -s + r * v];
      const tint = green.clone().multiplyScalar(0.4 + random() * 0.82);
      triangle(p, q, l, tint);
      triangle(l, q, tip, tint);
    }
    // A tussock clears as a whole in front of the truck (crossing/tyreView.js).
    const tussock = new T.Box3().setFromArray(points.slice(first));
    const middle = tussock.getCenter(new T.Vector3()),
      half = tussock.getSize(new T.Vector3()).multiplyScalar(0.5);
    for (let j = first; j < points.length; j += 3) {
      middles.push(...middle);
      halves.push(...half);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  geo.setAttribute('sprayMiddle', new T.Float32BufferAttribute(middles, 3));
  geo.setAttribute('sprayHalf', new T.Float32BufferAttribute(halves, 3));
  geo.computeVertexNormals();
  const cover = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));
  cover.name = 'forest floor';
  cover.material.name = 'grass';
  cover.receiveShadow = true;
  scene.add(cover);
}
