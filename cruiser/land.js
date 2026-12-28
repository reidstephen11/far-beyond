import * as T from 'three';
import { ramp } from '../expeditions/profile.js';
import { surfaceHeight } from '../expeditions/land.js';
import { addSandstone } from '../crossing/sandstoneView.js';
import { lightRidge } from '../ridge/light.js';
import { grain } from '../tasmania/grain.js';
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
const { back, cut, end, ledge, lanes, line, section, stair } = route;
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
    redBank: 0xa8744f,
    granite: 0xb0a898,
    ochre: 0xd6a263,
    buff: 0xbfa283,
    shale: 0xbcad97,
    slate: 0x958f86,
    rust: 0xbd8f62,
    rock: 0xbab3a6,
    pale: 0xddd0b2,
    cobble: 0xb5ada0,
    pool: 0x6b5a3c,
  }).map(([k, n]) => [k, new T.Color(n)]),
);

/** How far apart the columns are, against the usual. Telecom Hill has three lines to cover. */
const spread = (s) => 1 + 0.95 * ramp(552, 566, s) * (1 - ramp(640, 652, s));

// Close columns under the wheels, opening out over the hillsides. The tyres
// and the picture use the same triangles.
export function terrain() {
  const g = new T.PlaneGeometry(1, 1, cols, rows),
    { position: p, uv } = g.attributes,
    rgb = new Float32Array(3 * p.count),
    smooth = new Float32Array(p.count),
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
      const { bar, canyon, scrub, jungle, camp, wash, hill, dry } = zone;
      let bare = 0;
      const mottled =
        0.45 * sin(0.61 * x + 0.47 * s) +
        0.35 * cos(1.31 * x - 0.93 * s) +
        0.25 * sin(3.1 * s + 4.3 * x) +
        0.12 * wav;
      const road = 1 - ramp(-0.3, 0.55, edge + 0.3 * mottled);
      const damp = max(jungle, 0.25 * zone.gorge);
      const green = max(zone.gorge, camp, canyon);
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
      // Bare faces cut into the hill beside the track, redder where they are fresh.
      const high = cut(sign(u), edge, s),
        face = ramp(0.12, 0.5, high) * (1 - ramp(1.4, 2.6, edge + 0.5 * mottled));
      c.lerp(t.clay, face).lerp(t.ochre, face * (0.3 + 0.35 * mottled));
      c.lerp(t.buff, face * camp * 0.65);
      c.lerp(t.redBank, face * hill * (0.6 + 0.3 * mottled));
      const slab = canyon * ramp(-0.2, 0.4, edge) * (1 - ramp(2.2, 4.6, edge + 1.1 * mottled));
      c.lerp(t.granite, slab * 0.9);
      bare = max(0.95 * face, 0.9 * slab);
      if (road > 0) {
        base.copy(t.earth).lerp(t.path, 0.35 + 0.3 * mottled + 0.25 * dry);
        base.lerp(t.humus, 0.35 * jungle * (1 - scrub));
        const worn = max(scrub, camp, wash);
        base.lerp(t.clay, max(0.8 * scrub, camp, wash)).lerp(t.ochre, worn * (0.22 + 0.3 * mottled));
        base.lerp(t.buff, max(0.75 * camp, 0.5 * wash));
        base.lerp(t.pale, max(camp, 0.6 * wash) * 0.4 * ramp(-0.35, 0.35, y - route.rise(s)));
        base.lerp(t.redClay, worn * ramp(0.05, 0.75, route.rise(s) - y) * 0.75);
        if (hill) {
          // Thin beds of shale show as bands across the face, with clay above them.
          const lane = lanes(u, s),
            strata = 0.5 + 0.5 * sin(2.6 * (s - 0.3 * u) + 0.9 * mottled + 1.4 * y);
          bedding
            .copy(t.shale)
            .lerp(t.slate, 0.6 * strata)
            .lerp(t.rust, 0.4 * ramp(0, 0.8, mottled));
          base.lerp(bedding, hill * 0.9 * (1 - lane.ruts));
          base.lerp(t.clay, hill * lane.ruts * 0.8).lerp(t.pale, hill * lane.ruts * (0.25 + 0.3 * mottled));
          base.lerp(t.rock, hill * lane.steps * ramp(0.05, 0.6, stair(u, s, true)) * 0.6);
        }
        base.lerp(t.cobble, bar * (0.6 + 0.3 * mottled));
        const stone = max(ramp(0.05, 0.6, ledge(u, s, true)), ramp(0.02, 0.2, back(u, s)));
        base.lerp(t.granite, canyon * (0.3 + 0.65 * stone));
        bare = max(
          bare,
          road *
            max(
              0.92 * camp,
              0.85 * wash,
              0.5 * scrub,
              hill * (0.35 + 0.45 * lanes(u, s).ruts),
              canyon * stone,
            ),
        );
        base.multiplyScalar(1 - 0.14 * ruts * (1 - canyon));
        // Grass grows between the wheel tracks where the ground is gentle.
        const crown = ramp(0.35, 0.9, mottled + 0.35) * (1 - ruts) * (1 - ramp(0.2, 0.55, abs(u)));
        base.lerp(
          dry > 0.5 ? t.straw : t.moss,
          0.35 * crown * (1 - max(bar, canyon, scrub, camp, wash, hill)),
        );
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
      smooth[i] = bare;
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, (x + 0.35 * y) / 4, (s + 0.45 * y) / 4);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.setAttribute('bare', new T.BufferAttribute(smooth, 1));
  g.computeVertexNormals();
  return g;
}

/** Where the shader finds bare clay or rock, from 0 to 1. The forest pictures stay off it. */
export const bareGround = 'clamp(vBare,0.,1.)';
// Hard clay and rock have no loose stones on them, only stains, streaks and fine grit.
function smoothClay(material) {
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-bare-clay';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.clayGrain = { value: grain() };
    shader.vertexShader =
      'attribute float bare; varying float vBare; varying vec3 clayAt;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvBare=bare; clayAt=position;',
      );
    shader.fragmentShader =
      'uniform sampler2D clayGrain; varying float vBare; varying vec3 clayAt;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `if(vBare>.01) {
          vec2 p=clayAt.xz+.6*clayAt.y;
          float broad=texture2D(clayGrain,p*.045).r, grit=texture2D(clayGrain,p*.75).g,
            streak=texture2D(clayGrain,vec2(dot(p,vec2(.21,.17)),clayAt.y*.05)).b;
          diffuseColor.rgb*=.78+.26*broad+.24*grit+.14*streak-.16*smoothstep(.6,.8,grit);
        }`,
      );
  };
}

// Pale granite in the canyon, warmer where the shale has weathered on the tops.
function tintStone(mesh) {
  const { position: p, color } = mesh.geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const [r, g, b] = [color.getX(i), color.getY(i), color.getZ(i)],
      light = 0.3 * r + 0.59 * g + 0.11 * b,
      s = -p.getZ(i),
      tones = s > 540 ? [2.7, 2.6, 2.4] : s > 300 ? [2.35, 2.1, 1.75] : [2.75, 2.75, 2.65];
    // Keep a little of the iron staining.
    color.setXYZ(i, ...[r, g, b].map((n, k) => 0.12 * n + 0.88 * light * tones[k]));
  }
}
// Tea-coloured over the stones and muddy brown in the pool.
const creekWater = [
  [0.42, 0.33, 0.18],
  [0.27, 0.21, 0.105],
  [0.17, 0.13, 0.062],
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
  smoothClay(land.material);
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
