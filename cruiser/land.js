import * as T from 'three';
import { ramp } from '../expeditions/profile.js';
import { surfaceHeight } from '../expeditions/land.js';
import { addSandstone } from '../crossing/sandstoneView.js';
import { lightRidge } from '../ridge/light.js';
import { gust } from '../tasmania/vegetation.js';
import { gumBark } from '../smoko/plants.js';
import { drawBoulders } from '../smoko/stone.js';
import { mountainRiver } from '../smoko/river.js';
import * as route from './route.js';
import { slabs, chips, tors } from './stone.js';
import { bush } from './plants.js';
import { openSky, sunAt } from './sky.js';
import { landmarks } from './mast.js';

const { sin, cos, abs, max, min, ceil, floor, sign } = Math;
const { end, ledge, lanes, line, section, stair } = route;
const spacing = 0.21,
  cols = 124,
  far = end + 62,
  rows = ceil((far + 60) / spacing);
const tones = Object.fromEntries(
  Object.entries({
    humus: 0x57422f,
    litter: 0x96704b,
    moss: 0x6d8840,
    straw: 0xd2b777,
    herb: 0x93a052,
    earth: 0xb3936e,
    path: 0xd0b48c,
    clay: 0xc39d70,
    redClay: 0x9c7a58,
    ochre: 0xd6a263,
    shale: 0xbcad97,
    slate: 0x958f86,
    rust: 0xbd8f62,
    rock: 0xbab3a6,
    pale: 0xddd0b2,
    cobble: 0xb5ada0,
    pool: 0x4f5c40,
  }).map(([k, n]) => [k, new T.Color(n)]),
);

/** How far apart the columns are, against the usual. Telecom Hill has three lines to cover. */
const spread = (s) => 1 + 0.62 * ramp(556, 568, s) * (1 - ramp(640, 652, s));

// Close columns under the wheels, opening out over the hillsides. The tyres
// and the picture use the same triangles.
export function terrain() {
  const g = new T.PlaneGeometry(1, 1, cols, rows),
    { position: p, uv } = g.attributes,
    rgb = new Float32Array(3 * p.count),
    c = new T.Color(),
    base = new T.Color(),
    bedding = new T.Color(),
    t = tones;
  for (let j = 0, i = 0; j <= rows; j++) {
    const s = far - j * spacing,
      centre = line(s),
      profile = section(s),
      wide = spread(s);
    for (let k = 0; k <= cols; k++, i++) {
      const n = k - cols / 2,
        v = max(0, abs(n) - 27);
      const a = 0.13 * n * wide + sign(n) * (0.045 * v ** 2 + 0.0009 * v ** 3);
      const { y, edge, ruts, bed, u, wav, zone, wet } = profile(a),
        x = centre + a;
      const { canyon, scrub, jungle, camp, shale, hill, dry } = zone;
      const mottled =
        0.45 * sin(0.61 * x + 0.47 * s) +
        0.35 * cos(1.31 * x - 0.93 * s) +
        0.25 * sin(3.1 * s + 4.3 * x) +
        0.12 * wav;
      const road = 1 - ramp(-0.3, 0.55, edge + 0.3 * mottled);
      const damp = max(jungle, 0.25 * zone.gorge);
      const green = max(zone.gorge, camp);
      // Off the track: leaf litter and moss in the scrub, straw-coloured grass everywhere else.
      c.copy(t.litter)
        .lerp(t.humus, damp * 0.75)
        .lerp(t.moss, (0.2 + 0.45 * damp) * ramp(-0.3, 0.7, mottled) * ramp(0.3, 2, edge));
      c.lerp(t.herb, 0.55 * (1 - damp) * ramp(-0.6, 0.6, mottled));
      c.lerp(t.herb, 0.5 * green * ramp(0.4, 2, edge));
      c.lerp(
        t.straw,
        (0.2 + 0.55 * dry) * (1 - damp) * (1 - 0.7 * green) * ramp(-0.7, 0.5, mottled + 0.3 * wav),
      );
      // The slopes further out are greener, under the trees.
      c.lerp(t.moss, 0.38 * dry * ramp(7, 24, edge));
      // Bare faces cut into the hill beside the track.
      const cut = ramp(-0.2, 0.4, edge) * (1 - ramp(2.4 + 0.5 * camp, 4 + camp, edge + 0.8 * mottled));
      c.lerp(t.clay, cut * max(0.95 * camp, 0.55 * scrub, 0.3));
      c.lerp(t.ochre, cut * camp * (0.3 + 0.35 * mottled) * ramp(0.2, 1.6, y - route.rise(s)));
      c.lerp(t.rock, cut * canyon * 0.8).lerp(t.shale, cut * max(shale, 0.7 * hill) * 0.75);
      if (road > 0) {
        base.copy(t.earth).lerp(t.path, 0.35 + 0.3 * mottled + 0.25 * dry);
        base.lerp(t.humus, 0.35 * jungle * (1 - scrub));
        base.lerp(t.clay, max(0.8 * scrub, camp)).lerp(t.ochre, max(scrub, camp) * (0.22 + 0.3 * mottled));
        base.lerp(t.redClay, max(scrub, camp) * ramp(0.05, 0.55, route.rise(s) - y) * 0.75);
        // Thin beds of shale show as bands across the bare ground.
        const strata = 0.5 + 0.5 * sin(2.6 * (s - 0.5 * u) + 0.9 * mottled + 1.4 * y),
          stony = max(shale, hill);
        bedding
          .copy(t.shale)
          .lerp(t.slate, 0.6 * strata)
          .lerp(t.rust, 0.4 * ramp(0, 0.8, mottled));
        base.lerp(bedding, stony * 0.9);
        if (hill) {
          const lane = lanes(u, s);
          base
            .lerp(t.clay, hill * lane.ruts * 0.5)
            .lerp(t.rock, hill * lane.steps * ramp(0.05, 0.6, stair(u, s, true)) * 0.7);
        }
        base.lerp(t.rock, canyon * (0.45 + 0.5 * ramp(0.05, 0.6, ledge(u, s, true))));
        base.multiplyScalar(1 - 0.14 * ruts * (1 - canyon));
        // Grass grows between the wheel tracks where the ground is gentle.
        const crown = ramp(0.35, 0.9, mottled + 0.35) * (1 - ruts) * (1 - ramp(0.2, 0.55, abs(u)));
        base.lerp(dry > 0.5 ? t.straw : t.moss, 0.35 * crown * (1 - max(canyon, scrub, camp, shale, hill)));
        c.lerp(base, road);
      }
      if (bed < 11) {
        const stony = (1 - ramp(6.2, 9.4, bed + 0.8 * mottled)) * (1 - ramp(0.8, 2, y + 0.4 * mottled));
        const stones = 0.5 + 0.5 * sin(7.3 * x + 1.7 * s) * cos(6.1 * s - 2.3 * x);
        base.copy(t.cobble).lerp(t.pale, 0.35 * stones + 0.2 * mottled);
        if (wet || y < 0.12)
          base.lerp(t.pool, ramp(0.3, 1, -y)).multiplyScalar(0.84 - 0.18 * ramp(-0.2, 0.1, -y));
        c.lerp(base, stony);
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

// Pale granite in the canyon, warmer where the shale has weathered on the tops.
function tintStone(mesh) {
  const { position: p, color } = mesh.geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const [r, g, b] = [color.getX(i), color.getY(i), color.getZ(i)],
      light = 0.3 * r + 0.59 * g + 0.11 * b,
      tones = -p.getZ(i) > 300 ? [2.35, 2.1, 1.75] : [3.4, 3.4, 3.3];
    // Keep a little of the iron staining.
    color.setXYZ(i, ...[r, g, b].map((n, k) => 0.2 * n + 0.8 * light * tones[k]));
  }
}
// Tea-coloured over the stones and olive in the pools.
const creekWater = [
  [0.4, 0.33, 0.18],
  [0.16, 0.18, 0.085],
  [0.05, 0.07, 0.036],
];
const paleStone = new T.Color(1.4, 1.37, 1.32);
const boulderTones = [0xcfc4b4, 0xc2b2a6, 0xd8ccb8, 0xada69c].map((n) => new T.Color(n));

export function landscape(scene, sun, canopy, stoneMap) {
  scene.fog = new T.FogExp2(0xc4d2da, 0.0036);
  scene.background = new T.Color(0xc4d2da);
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
  drawBoulders(
    scene,
    obstacles,
    new T.MeshLambertMaterial({ vertexColors: true, map: stoneMap(), color: paleStone }),
    {
      list: tors(),
      stain: 0.1,
      middle: line,
      wetTo: 135,
      tones: boulderTones,
    },
  );
  const plants = bush(scene, obstacles, canopy, height, gumBark());
  const marks = landmarks(scene, obstacles, height);
  const river = mountainRiver(scene, height, route, {
    from: -56,
    to: 162,
    wide: 21,
    sun: sunAt.toArray(),
    tones: creekWater,
  });
  lightRidge(scene, sun);
  const light = openSky(scene, sun);
  const hazy = ['fog', 'rain', 'storm'].includes(scene.userData.weather?.id);
  function water(t, c) {
    gust.value.set(t, 0.05 + 0.025 * sin(0.7 * t));
    river(t, c);
    plants(c, hazy);
    marks(t, c);
    light(t, c);
    const first = max(0, floor((far - c.s - 170) / spacing)),
      last = min(rows, ceil((far - c.s + 170) / spacing));
    g.setDrawRange(first * cols * 6, (last - first) * cols * 6);
  }
  water(0, { x: line(10), y: route.rise(10) + 1, s: 10 });
  return { obstacles, shadeRock, water };
}
