import { weatherEdges } from './weathering.js';
import { brokenStone } from './blocks.js';
import { bedrock } from './ledges.js';
import { undergrowth, markers } from './bush.js';
import { coast } from './coast.js';
import * as T from 'three';
import { ramp } from '../playground/course.js';
import { addSandstone } from '../crossing/sandstoneView.js';
import { chunk, stream } from '../crossing/fracture.js';
import { scree } from '../ridge/stone.js';
import { lightRidge } from '../ridge/light.js';
import { camber, base, beds, end, height, line, width, rut, stone } from './route.js';

const { abs, sin, cos, max, min } = Math;
const cols = 152,
  rows = 2600;
const [clay, ochre, leaf, shadow, rock, polish, humus] = [
  0xb15e36, 0xe8a261, 0x546735, 0x4a291d, 0xb6a38a, 0xffcf86, 0x67462a,
].map((n) => new T.Color(n));

function soil() {
  // 10 cm across each rut and 15 cm along it. Spread the remaining samples
  // out over the hillsides. The tyres and the rendered track share triangles.
  const g = new T.PlaneGeometry(1, 1, cols, rows);
  const { position: p, uv } = g.attributes;
  const rgb = new Float32Array(p.count * 3),
    color = new T.Color(),
    rnd = stream(322);
  for (let j = 0; j <= rows; j++) {
    const s = 355 - j * 0.15 + max(0, 18 - j) * 2.4;
    const centre = line(s),
      exposed = bedrock(s);
    for (let k = 0; k <= cols; k++) {
      const u = k - cols / 2;
      const a = u * 0.1 + Math.sign(u) * (max(0, abs(u) - 46) * 0.31 + max(0, abs(u) - 59) ** 2 * 0.21);
      const i = j * (cols + 1) + k,
        x = centre + a,
        y = height(x, s);
      const grain =
        0.42 * sin(x * 3.3 + s * 1.32) +
        0.28 * cos(x * 1.3 - s * 1.14) +
        0.2 * sin(6 * x + 2 * s) +
        0.25 * (rnd() - 0.5);
      const edge = abs(a) - width(s) + 0.26 * grain;
      const ditch = rut(a, s);
      const slab = stone(a, s, true);
      const bench = exposed * (1 - ramp(0.25, 1.2, edge));
      // The saddle between the two deep channels is pale, scuffed clay.
      const saddle = ramp(128, 133, s) * (1 - ramp(135, 140, s));
      color
        .copy(clay)
        .lerp(ochre, 0.4 + 0.22 * grain + 0.19 * sin(0.22 * s + 0.56 * a))
        .lerp(polish, 0.44 * (1 - ramp(0.03, 0.18, abs(abs(a) - 0.8))) * (1 - ramp(0.025, 0.11, ditch)))
        .lerp(polish, 0.48 * saddle * (1 - ramp(0.025, 0.12, ditch)))
        .lerp(shadow, 0.85 * ramp(0.04, 0.38, ditch))
        .lerp(rock, ramp(0.03, 0.56, max(bench, slab) + 0.11 * grain))
        .lerp(humus, ramp(-0.3, 0.64, edge) * 0.86 * (1 - bench))
        .lerp(leaf, ramp(0.28, 2.5, edge + grain) * (0.74 + 0.2 * sin(x + 0.63 * s)))
        .multiplyScalar((1 + 0.22 * grain - 0.26 * ramp(0.01, 0.45, ditch)) * (1 - 0.26 * ramp(1, 6, edge)));
      color.toArray(rgb, 3 * i);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, x / 4, s / 4);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}
function outcrops() {
  const blocks = brokenStone(),
    rnd = stream(437);
  // Thick remnants above the joints and the outcrops in the clay climbs.
  for (const [s, skew, side, h, len] of beds) {
    const ledge = (lo, hi, t, depth, extra, lean, anchor = false) => {
      const mid = (lo + hi) / 2,
        centre = s + t + skew * side * mid;
      const y = base(centre) + extra + camber(centre) * side * min(mid, 2.4);
      const poly = [
        [lo, -0.23],
        [lo + 0.13, -0.41],
        [hi - 0.24, -0.45],
        [hi, -0.22],
        [hi - 0.06, 0.37],
        [hi - 0.4, 0.6],
        [lo + 0.08, 0.39],
      ].map(([u, v]) => {
        const a = side * u,
          station = s + t + skew * a + (v + 0.07 * rnd()) * depth;
        return [line(station) + a, station];
      });
      const cap = (x, z) => y + 0.2 * (z - centre) + lean * (side * (x - line(z)) - mid);
      blocks.push(chunk('spur-' + blocks.length, poly, cap, rnd, { tone: Math.floor(rnd() * 5), anchor }));
    };
    if (bedrock(s) > 0.5) {
      ledge(1.54, 3.64, 0.64, 1.91, h + 0.67, 0.4, true);
      continue;
    }
    ledge(2, 4.6, 1.07, 2.55, 1.05 + h, 0.48, true);
    ledge(1.87, 3.34, -0.38, 1.19, 0.62, 0.44);
    ledge(1.72, 3.54, len * 0.78, 1.78, 0.54, 0.38);
    if (h >= 0.5) ledge(0.49, 2.16, 0.67, 1.72, h + 0.34, 0.19);
    else ledge(1.08, 2.31, 0.68, 1.34, h + 0.14, 0.21);
    ledge(-4.35, -2.28, 0.37, 1.62, 0.64, -0.5);
  }
  // Split cap of a spine exposed in the middle of a widening. Two ways around.
  for (const [s, a, w, l, h] of [
    [240, -0.1, 0.7, 1.4, 0.84],
    [242, 0.18, 0.84, 1.6, 1.22],
    [244, 0.12, 0.65, 1.4, 0.77],
  ]) {
    const poly = Array.from({ length: 8 }, (_, i) => {
      const theta = (i * Math.PI) / 4;
      const t = s + l * sin(theta);
      return [line(t) + a + w * cos(theta), t];
    });
    blocks.push(
      chunk('fin-' + s, poly, (x, t) => base(s) + h + 0.15 * (t - s) - 0.16 * (x - line(s)), rnd, {
        tone: 2,
        anchor: true,
      }),
    );
  }
  return weatherEdges(blocks);
}
function forest(gum, rnd) {
  const add = (a, s, h) => gum(line(s) + a, s, h);
  for (let i = 0; i < 1860; i++) {
    const s = -38 + rnd() * 390,
      a = (rnd() - 0.5) * 107;
    if (abs(a) < width(s) + 2.9 || (s > 317 && abs(a) < (s - 317) * 0.86 + 6)) continue;
    if (a < 0 && ((s > 64 && s < 89) || (s > 229 && s < 253)) && a > -29) continue;
    add(a, s, 9 + rnd() * 17);
  }
  // Reliable recovery trees on each bank, with open air on the low side.
  for (const side of [-1, 1]) {
    for (let s = 4 + rnd() * 6; s < end - 7; s += 7 + rnd() * 4) {
      if (side < 0 && ((s > 64 && s < 89) || (s > 229 && s < 253) || s > 315)) continue;
      add(side * (width(s) + 1.09 + rnd() * 0.55), s, 12 + 7 * rnd());
    }
  }
}
export function landscape(scene, sun, plants, stoneMap, evening) {
  const g = soil();
  const land = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, map: stoneMap() }));
  land.name = 'ford terrain';
  land.userData.wide = true;
  land.receiveShadow = true;
  scene.add(land);
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  const shadeRock = addSandstone(scene, obstacles, g, outcrops(), scree(beds, line), true);
  plants(scene, obstacles, forest);
  undergrowth(scene);
  const ocean = coast(scene);
  evening(scene);
  lightRidge(scene, sun);
  markers(scene, obstacles);
  scene.fog = new T.FogExp2(0xc6dfdc, 0.009);
  scene.children.find((o) => o.isHemisphereLight).intensity = 2.18;
  sun.color.setHex(0xffe4b8);
  sun.intensity = 3.68;
  Object.assign(sun.shadow.camera, { left: -64, right: 64, bottom: -71, top: 71, near: 1, far: 345 });
  sun.shadow.mapSize.setScalar(2048);
  let last = -100;
  return {
    obstacles,
    shadeRock,
    water(t, c) {
      ocean(c.s);
      if (abs(c.s - last) > 37) {
        last = c.s;
        sun.target.position.set(c.x, c.y, -c.s - 7);
        sun.position.copy(sun.target.position).add(new T.Vector3(78, 142, 39));
        sun.shadow.needsUpdate = true;
      }
      const first = max(0, Math.floor((355 - c.s - 145) / 0.15));
      const stop = min(rows, Math.ceil((355 - c.s + 145) / 0.15));
      g.setDrawRange(first * cols * 6, (stop - first) * cols * 6);
    },
  };
}
