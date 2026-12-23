import * as T from 'three';
import { ramp } from '../expeditions/profile.js';
import { surfaceHeight } from '../expeditions/land.js';
import { addSandstone } from '../crossing/sandstoneView.js';
import { lightRidge } from '../ridge/light.js';
import { gust } from '../tasmania/vegetation.js';
import { cloud, end, holes, ledge, line, rise, section } from './route.js';
import { slabs, chips, drawBoulders, riverStones } from './stone.js';
import { drawLogs } from './logs.js';
import { mountainRiver } from './river.js';
import { forest, gumBark } from './plants.js';
import { dawn, valleyMist } from './sky.js';
import { landmarks } from './tower.js';

const { sin, cos, abs, max, min, ceil, floor, sign } = Math;
const spacing = 0.21,
  cols = 124,
  far = end + 60,
  rows = ceil((far + 60) / spacing);
const tones = Object.fromEntries(
  Object.entries({
    humus: 0x5b4330,
    litter: 0x9a7350,
    moss: 0x6d8238,
    earth: 0x93694a,
    clay: 0xc27843,
    orange: 0xe09a57,
    wetClay: 0x7a4527,
    shale: 0x8f8a93,
    slate: 0x5f5d6b,
    plum: 0x9d7d80,
    grass: 0xdcc682,
    herb: 0xa3ab5c,
    granite: 0xbcb3a4,
    grus: 0xd9c6a4,
    cobble: 0xbab59f,
    pale: 0xeee6cb,
    pool: 0x4b5f45,
  }).map(([k, n]) => [k, new T.Color(n)]),
);

// Close columns under the wheels, opening out over the hillsides. The tyres
// and the picture use the same triangles.
export function terrain() {
  const g = new T.PlaneGeometry(1, 1, cols, rows),
    { position: p, uv } = g.attributes,
    rgb = new Float32Array(3 * p.count),
    c = new T.Color(),
    t = tones;
  for (let j = 0, i = 0; j <= rows; j++) {
    const s = far - j * spacing,
      centre = line(s),
      profile = section(s);
    for (let k = 0; k <= cols; k++, i++) {
      const n = k - cols / 2,
        v = max(0, abs(n) - 27);
      const a = 0.13 * n + sign(n) * (0.045 * v ** 2 + 0.0009 * v ** 3);
      const { y, edge, ruts, bed, u, wav, zone, wet } = profile(a),
        x = centre + a;
      const { clay, slip, spine, shale, granite, alpine } = zone;
      const mottled =
        0.45 * sin(0.61 * x + 0.47 * s) +
        0.35 * cos(1.31 * x - 0.93 * s) +
        0.25 * sin(3.1 * s + 4.3 * x) +
        0.12 * wav;
      const road = 1 - ramp(-0.3, 0.55, edge + 0.3 * mottled);
      // Off the track: leaf litter and moss under the ash, snow grass above.
      c.copy(t.humus)
        .lerp(t.litter, 0.45 + 0.35 * mottled)
        .lerp(t.moss, 0.55 * ramp(-0.3, 0.7, mottled) * ramp(0.3, 2, edge));
      if (alpine > 0) {
        c.lerp(t.herb, alpine * 0.9).lerp(t.grass, alpine * ramp(-0.7, 0.6, mottled) * 0.85);
        c.lerp(t.granite, granite * 0.5 * ramp(0.55, 0.95, mottled));
      }
      // Bare faces cut into the hill beside the track.
      const cut = ramp(-0.2, 0.4, edge) * (1 - ramp(2.2, 4.2, edge + 0.8 * mottled));
      c.lerp(clay > 0 ? t.clay : t.earth, cut * max(clay, slip, 0.35 * (1 - alpine)) * 0.85);
      c.lerp(t.shale, cut * max(shale, spine) * 0.8);
      if (road > 0) {
        const base = tones.road ?? (tones.road = new T.Color());
        base
          .copy(t.earth)
          .lerp(t.grus, alpine * 0.55)
          .lerp(t.litter, 0.3 + 0.25 * mottled);
        base
          .lerp(t.clay, max(clay, 0.75 * slip))
          .lerp(t.orange, max(clay, 0.6 * slip) * (0.35 + 0.35 * mottled));
        base.lerp(t.wetClay, clay * ruts * 0.75);
        const strata = 0.5 + 0.5 * sin(2.05 * (s - 0.85 * u) + 0.8 * mottled);
        base
          .lerp(t.slate, max(spine, shale))
          .lerp(t.shale, max(spine, shale) * (0.35 + 0.5 * strata))
          .lerp(t.plum, max(spine, shale) * 0.35 * ramp(0.1, 0.8, mottled));
        base.lerp(t.grus, granite * 0.8).lerp(t.granite, granite * ramp(0.05, 0.6, ledge(u, s, true)));
        base.multiplyScalar(1 - 0.16 * ruts * (1 - granite));
        // Grass grows between the wheel tracks where the ground is gentle.
        const crown = ramp(0.35, 0.9, mottled + 0.35) * (1 - ruts) * (1 - ramp(0.2, 0.55, abs(u)));
        base.lerp(
          alpine > 0.5 ? t.grass : t.moss,
          0.35 * crown * (1 - max(clay, slip, spine, shale, granite)),
        );
        c.lerp(base, road);
      }
      if (bed < 13) {
        const stony = (1 - ramp(7.4, 11.5, bed + 0.8 * mottled)) * (1 - ramp(0.9, 2.3, y + 0.4 * mottled));
        const stones = 0.5 + 0.5 * sin(7.3 * x + 1.7 * s) * cos(6.1 * s - 2.3 * x);
        const cobbles = tones.bed ?? (tones.bed = new T.Color());
        cobbles.copy(t.cobble).lerp(t.pale, 0.45 * stones + 0.2 * mottled);
        if (wet || y < 0.12)
          cobbles.lerp(t.pool, ramp(0.3, 1.1, -y)).multiplyScalar(0.86 - 0.18 * ramp(-0.2, 0.1, -y));
        c.lerp(cobbles, stony);
      }
      c.multiplyScalar(1 + 0.16 * mottled);
      c.toArray(rgb, 3 * i);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, (x + 0.35 * y) / 4, (s + 0.45 * y) / 4);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}

// The slabs and ledges share the ordinary weathered stone. Turn it grey and
// mauve along the crest and pale around the tower.
function tintStone(mesh) {
  const { position: p, color } = mesh.geometry.attributes,
    c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const s = -p.getZ(i);
    c.fromBufferAttribute(color, i);
    if (s > 445) c.multiply(new T.Color(1.3, 1.38, 1.5));
    else if (s > 310) c.multiply(new T.Color(0.95, 1.05, 1.4));
    else c.multiply(new T.Color(1.35, 1.36, 1.42));
    color.setXYZ(i, c.r, c.g, c.b);
  }
}

export function landscape(scene, sun, canopy, stoneMap) {
  valleyMist();
  scene.fog = new T.FogExp2(0xd3cbbb, 0.0085);
  scene.background = new T.Color(0xd3cbbb);
  // The hills drawn for the creek crossing stand in the way here.
  for (const o of [...scene.children]) if (o.isMesh) scene.remove(o);
  const g = terrain(),
    height = surfaceHeight(g);
  const land = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, map: stoneMap() }));
  land.name = 'ford terrain';
  land.userData.wide = true;
  land.receiveShadow = true;
  land.frustumCulled = false;
  scene.add(land);
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  const shadeRock = addSandstone(scene, obstacles, g, slabs(), chips(), true);
  tintStone(scene.children.at(-1));
  const bark = gumBark();
  drawBoulders(scene, obstacles, new T.MeshLambertMaterial({ vertexColors: true, map: stoneMap() }));
  riverStones(scene);
  drawLogs(scene, obstacles, bark);
  const plants = forest(scene, obstacles, canopy, height, bark);
  const marks = landmarks(scene, obstacles, height);
  const river = mountainRiver(scene, height);
  lightRidge(scene, sun);
  const light = dawn(scene, sun);
  const hazy = ['fog', 'rain', 'storm'].includes(scene.userData.weather?.id);
  let eye = null;
  function water(t, c) {
    const h = eye ?? c.y ?? rise(c.s);
    gust.value.set(t, 0.05 + 0.025 * sin(0.7 * t));
    river(t, c);
    plants(c, hazy);
    marks(t, c);
    light(t, c, h);
    const first = max(0, floor((far - c.s - 150) / spacing)),
      last = min(rows, ceil((far - c.s + 150) / spacing));
    g.setDrawRange(first * cols * 6, (last - first) * cols * 6);
  }
  water(0, { x: line(10), y: rise(10) + 1, s: 10 });
  return { obstacles, shadeRock, water };
}
