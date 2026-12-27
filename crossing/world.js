import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from './tyreWater.js';
import { expedition, country } from '../expeditions/route.js';
import { landscape as openCountry } from '../flinders/land.js';
import { landscape as riverCountry } from '../kimberley/land.js';
import { landscape as saltCountry } from '../salt/land.js';
import { branchShape, leafSpray } from './treeShapes.js';
import { shard } from '../crossing/rockForms.js';
import { landscape as expeditionLandscape } from '../expeditions/land.js';
import { landscape as highCountry } from '../smoko/land.js';
import { coffs } from '../coffs/route.js';
import { landscape as spurLandscape } from '../coffs/land.js';
import { fraser } from '../fraser/route.js';
import { landscape as islandLandscape } from '../fraser/land.js';
import { grain } from '../tasmania/grain.js';
import * as bogland from '../tasmania/route.js';
const { tas } = bogland;
import { landscape as tassie } from '../tasmania/land.js';
import { glass, offset } from '../glasshouse/route.js';
import { landscape } from '../glasshouse/land.js';
import { forestFloor } from '../forest/floor.js';
import { evening } from '../ridge/vista.js';
import { ridge, side } from '../ridge/route.js';
import { bed as ridgeBed, point, tint, crags, forest } from '../ridge/land.js';
import { scarp, scree } from '../ridge/stone.js';
import { vista } from '../ridge/vista.js';
import { training, distance, centre, ford, shore } from '../training/route.js';
import { trainingScene } from '../training/scene.js';
import { run } from '../playground/sections.js';
import { width } from '../playground/course.js';
import { buildSoil, puddles } from '../playground/terrain.js';
import { outcrops } from '../playground/rocks.js';
import { banks } from './banks.js';
import * as T from 'three';
import { ground, road, river, smooth, clamp, finish } from './drive.js';
import { withinShelf } from './sandstone.js';
import { withinExit } from './rockExit.js';
const buriedByShelf = (x, s) => withinShelf(x, s) || withinExit(x, s);
import { addSandstone } from './sandstoneView.js';
let seed = run ? 117 + run.index * 73 : 523;
const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
const { sin, cos, abs, max, min, PI } = Math;
const tau = PI * 2;
const fineLeaves = !!expedition || coffs || fraser || tas || glass;
function canvas(n, fn) {
  const a = document.createElement('canvas');
  a.width = a.height = n;
  fn(a.getContext('2d'), n);
  const t = new T.CanvasTexture(a);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}
function stoneMap() {
  const map = canvas(512, (ctx, n) => {
    const data = ctx.createImageData(n, n);
    const v = new Float32Array(n * n);
    for (let f = 4; f <= 512; f *= 2) {
      const lattice = Float32Array.from({ length: f * f }, () => rnd() - 0.5);
      const get = (i, j) => lattice[(j % f) * f + (i % f)];
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const u = (x * f) / n,
            w = (y * f) / n,
            i = u | 0,
            j = w | 0,
            a = u - i,
            b = w - j;
          v[x + y * n] +=
            ((get(i, j) * (1 - a) + get(i + 1, j) * a) * (1 - b) +
              (get(i, j + 1) * (1 - a) + get(i + 1, j + 1) * a) * b) *
            42;
        }
    }
    for (let i = 0; i < v.length; i++)
      data.data.set(
        [clamp(214 + v[i], 86, 255), clamp(211 + v[i], 86, 255), clamp(205 + v[i], 86, 255), 255],
        4 * i,
      );
    ctx.putImageData(data, 0, 0);
    for (let i = 0; i < 3700; i++) {
      const x = rnd() * n,
        y = rnd() * n,
        r = 0.35 + 2 * rnd() ** 4;
      ctx.fillStyle = i % 3 ? '#4d341f55' : '#ffe8b69c';
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.6, rnd() * PI, 0, tau);
      ctx.fill();
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
const C = (x) => new T.Color(x);
function terrain(scene) {
  const geo = ridge
    ? ridgeBed()
    : new T.PlaneGeometry(144, 168, 272, 532).rotateX(-PI / 2).translate(0, 0, -43);
  const { position: p, uv } = geo.attributes,
    colors = [];
  const clay = C(0xb85329),
    path = C(0xe89950),
    damp = C(0x734835),
    grass = C(0x717a3b),
    sand = C(0xf4c878),
    silt = C(0x365341),
    rust = C(0xae411c);
  for (let i = 0; i < p.count; i++) {
    // Same 25 cm cells, orientation and diagonal as the physics heightfield.
    // Stretch the outer sixteen rings only, beyond the playable ground.
    const colIndex = (i % 273) - 16,
      rowIndex = Math.floor(i / 273) - 16;
    const [x, s] = ridge
      ? point(i)
      : [
          colIndex / 4 - 30 + 2.375 * (min(0, colIndex) + max(0, colIndex - 240)),
          105 - rowIndex / 4 - 1.1 * (min(0, rowIndex) + max(0, rowIndex - 500)),
        ];
    p.setX(i, x);
    p.setZ(i, -s);
    const y = ground(x, s),
      d = abs(x - road(s)),
      f = abs(river(x, s));
    const m = 0.47 * sin(x * 2.4 + s * 0.4) + 0.22 * sin(x * 5 - s * 2) + 0.32 * cos(x * 0.96 + s * 0.7);
    const v = d + 0.35 * m;
    const col = clay
      .clone()
      .lerp(path, clamp(0.56 + 0.46 * m))
      .lerp(damp, 0.72 * (1 - smooth(0.08, 0.33, abs(d - 0.73 + 0.055 * m))));
    col.lerp(grass, smooth(1.82, 3.5, v)).lerp(sand, 1 - smooth(8, 14, f + m));
    col.lerp(rust, smooth(57, 63, s) * (1 - smooth(1.6, 3.5, v)) * (0.55 + 0.22 * m));
    col.lerp(silt, 1 - smooth(-0.97, -0.32, y));
    col.multiplyScalar((0.93 + 0.12 * m + 0.11 * rnd()) * (1 - 0.28 * smooth(3, 9, v)));
    if (ridge && s > 72) tint(col, x, s, m);
    colors.push(col.r, col.g, col.b);
    p.setY(i, y);
    uv.setXY(i, x / 5.5, s / 5.5);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const groundMesh = new T.Mesh(geo, new T.MeshLambertMaterial({ vertexColors: true, map: stoneMap() }));
  groundMesh.name = 'ford terrain';
  groundMesh.receiveShadow = true;
  scene.add(groundMesh);
  return geo;
}
export function creek(scene) {
  const g = new T.PlaneGeometry(142, 49, 284, 98).rotateX(-PI / 2).translate(0, 0, -43);
  const p = g.attributes.position,
    depth = [];
  for (let i = 0; i < p.count; i++) depth.push(-ground(p.getX(i), -p.getZ(i)));
  g.setAttribute('depth', new T.Float32BufferAttribute(depth, 1));
  const t = { value: 0 };
  const light = scene.children.find((o) => o.isDirectionalLight);
  const mat = new T.ShaderMaterial({
    uniforms: {
      t,
      ...wheelUniforms(),
      foamMap: { value: grain() },
      canopySky: { value: null },
      lightDepth: { value: null },
      sunSpace: { value: light.shadow.matrix },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
   ${tyreWater}
   attribute float depth;
   varying vec3 w; varying float d, wash;
   void main(){
     w=position; d=depth;
     wash=tyreWash(w.xz,d);
     w.y+=.08*wash;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
   }
  `,
    fragmentShader: `${tyreFoam}

   uniform sampler2D foamMap;
   uniform highp sampler2DShadow lightDepth;
   uniform mat4 sunSpace;
   varying vec3 w; varying float d; uniform samplerCube canopySky; uniform float t;varying float wash;
   void main(){
    if(insideCabin(w)) discard;
    vec2 a=w.xz;
    vec2 chop=texture2D(foamMap,a*.32+vec2(.21,.018)*t).gb;
    float grain=clamp(dot(chop-.5,vec2(3.,2.)),-1.,1.);
    float foam=wakeFoam(wash,a,d,t,grain);
    float q=sin(a.x*5.+a.y*3.+t*3.+sin(a.y*9.))*.38+
      sin(a.y*19.+a.x*3.+t*2.8+sin(a.x*7.+t*4.))*.32+
      sin(a.x*12.+a.y*32.+t*6.)*.18+foam*.46;
    float deep=smoothstep(.23,.85,d);
    vec3 v=normalize(cameraPosition-w);
    float sky=pow(1.-max(0.,v.y+q*.09),4.);
    vec3 bed=mix(vec3(.29,.41,.24),vec3(.009,.099,.081),deep);
    float bank=smoothstep(-.28,.5,sin(a.x*.7+a.y*.16+q)+sin(a.x*1.7+q*2.));
    vec3 ref=mix(vec3(.09,.155,.115),vec3(.52,.77,.94),bank);
    // Sample the same treeline as the paint and glass. Broad ripples split
    // the reflected canopy while little patches of foam travel downstream.
    vec3 bend=normalize(vec3(q*.125,1.,grain*.065+q*.08));
    vec3 trees=textureCube(canopySky,reflect(-v,bend)).rgb;
    ref=mix(ref,trees,.77);
    vec3 c=mix(bed,ref,min(.92,sky*.83+.13*deep));
    float u=a.x+t*1.94;
    float ribbon=a.y+.09*a.x+1.4*sin(.28*a.x)+.08*sin(u*2.+a.y*1.1);
    float flecks=sin(u*3.3+sin(ribbon*33.))+sin(ribbon*28.+sin(u*1.3))+sin(ribbon*11.-u);
    float white=smoothstep(2.35,2.97,flecks)*smoothstep(.22,.59,d);
    // Use the tree shadows already captured for the banks. The pale,
    // submerged gravel stays visible even below a shaded section of water.
    vec3 sc=(sunSpace*vec4(w,1.)).xyz;
    float exposed=texture(lightDepth,sc-vec3(0.,0.,.0001));
    c*=mix(vec3(.62,.82,.95),vec3(1.13,1.06,.88),exposed);
    c+=vec3(.16,.105,.041)*(1.-deep)*(.75+.25*q);
    c+=white*vec3(.44,.58,.57)*(.36+.64*exposed);
    vec3 sun=normalize(vec3(.48,.22,-1.));
    float gleam=max(0.,dot(reflect(-v,bend),sun));
    c+=vec3(1.,.58,.21)*exposed*(.27*pow(gleam,19.)+1.35*pow(gleam,216.));
    c+=vec3(1.,.82,.55)*pow(gleam,82.)*.79*exposed;
    c+=vec3(1.,.97,.84)*(smoothstep(.54,.82,q)*(.56-.38*deep)*(.25+.75*exposed)+foam*.9);
    // A little clearer over the shallow stone bed. The deep channels and wake are unchanged.
    float stoneReach=smoothstep(33.,36.,-a.y)*(1.-smoothstep(51.,54.,-a.y));
    float clearBed=stoneReach*(1.-deep)*.19;
    gl_FragColor=vec4(c,clamp(.28+deep*.61+sky*.17+q*.15+foam*.55-clearBed,.16,.97));
    #include <colorspace_fragment>
   }
  `,
  });
  const m = new T.Mesh(g, mat);
  m.name = 'flowing creek';
  m.onBeforeRender = () => {
    mat.uniforms.lightDepth.value = light.shadow.map.depthTexture;
  };
  m.renderOrder = 2;
  scene.add(m);
  return (time, c) => {
    t.value = time;
    updateWheels(mat.uniforms, c, p.getY(0));
  };
}
function canopy() {
  return canvas(256, (ctx) => {
    ctx.lineCap = 'round';
    // Eleven sprays of eight twigs. The gaps between groups break up the
    // silhouette. Keep the old random draw count so the forest stays put.
    for (let i = 0; i < 88; i++) {
      const a = Math.floor(i / 8) * 2.4;
      const turn = a + (rnd() - 0.5) * 0.72;
      const reach = 24 + 47 * Math.sqrt(rnd()) + 26 * sin(a * 3.8 + 1.2);
      const x = 128 + cos(turn) * reach;
      const y = 121 + sin(turn) * reach + 7 * cos(turn * 2);
      ctx.lineWidth = i % 8 === 0 ? 2.2 : 1.1;
      ctx.strokeStyle = '#746c4d';
      ctx.beginPath();
      ctx.moveTo(128, 135);
      ctx.quadraticCurveTo(128 + 42 * cos(a), 114 + 29 * sin(a), x, y);
      ctx.stroke();
      for (let j = 0; j < 27; j++) {
        const u = x + rnd() * 41 - 20;
        const v = y + rnd() * 32 - 13;
        const shade = 123 + rnd() * 96 - (v - 128) * 0.35;
        ctx.fillStyle = 'rgb(' + shade + ',' + (shade + 7) + ',' + shade * 0.82 + ')';
        ctx.beginPath();
        ctx.ellipse(
          u,
          v,
          (fineLeaves ? 0.95 : 1.3) + rnd() * 1.42,
          4 + rnd() * 7,
          (rnd() - 0.5) * 1.3 - 0.58 * cos(turn),
          0,
          tau,
        );
        ctx.fill();
      }
    }
  });
}
function barkMap() {
  const a = canvas(fineLeaves ? 768 : 256, (ctx, n) => {
    ctx.fillStyle = '#e1dcd4';
    ctx.fillRect(0, 0, n, n);
    // Streaks of peeling paperbark. Use a separate sequence for scenery textures.
    let b = 181;
    const rand = () => (b = (1664525 * b + 1013904223) >>> 0) / 4294967296;
    for (let j = 0; j < 380; j++) {
      const x = rand() * n,
        y = rand() * n,
        r = rand() * 10 + 1;
      ctx.fillStyle = ['#60534844', '#fffff066', '#67523b55', '#98756666'][j % 4];
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (1.5 + rand() * 4), rand() * 0.37 - 0.18, 0, tau);
      ctx.fill();
    }
    if (fineLeaves) {
      for (let i = 0; i < 10500; i++) {
        const x = n * rand(),
          y = n * rand(),
          r = 0.3 + rand() ** 3 * 3.6;
        ctx.fillStyle = ['#533f3470', '#fff5d4a1', '#57473844', '#ab8a7755'][i % 4];
        ctx.beginPath();
        ctx.ellipse(x, y, r, 1 + rand() ** 2 * 39, rand() * 0.11 - 0.055, 0, tau);
        ctx.fill();
      }
    }
  });
  return a;
}
function plants(scene, obstacles, populate, maps = {}) {
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    p = new T.Vector3(),
    scale = new T.Vector3();
  let rootY;
  function batch(geo, mat, count, cast = true) {
    const mesh = new T.InstancedMesh(geo, mat, count);
    mesh.count = 0;
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (tas) mesh.userData.roots = new Float32Array(count);
    scene.add(mesh);
    return (x, y, z, sx, sy, sz, colour, quat) => {
      if (tas) mesh.userData.roots[mesh.count] = rootY;
      if (mesh.count >= count) throw Error('Plant batch exceeded');
      m.compose(p.set(x, y, z), quat, scale.set(sx, sy, sz));
      mesh.setMatrixAt(mesh.count, m);
      mesh.setColorAt(mesh.count++, colour);
    };
  }
  const wood = batch(
    branchShape(0.62),
    new T.MeshLambertMaterial({ name: 'bark', map: (maps.bark ??= barkMap()) }),
    tas ? 10300 : populate ? 43500 : ridge ? 36500 : training ? 27000 : 13500,
  );
  const leaf = batch(
    leafSpray(),
    new T.MeshLambertMaterial({
      name: 'canopy',
      map: (maps.leaf ??= canopy()),
      alphaTest: glass ? 0.31 : 0.46,
      side: T.DoubleSide,
    }),
    tas ? 10300 : populate ? 43500 : ridge ? 19500 : training ? 14800 : 9500,
  );
  const rock = batch(shard(5), new T.MeshLambertMaterial({ flatShading: true }), tas ? 1 : 2900);
  const up = new T.Vector3(0, 1, 0),
    dir = new T.Vector3();
  function branch(a, b, r, col) {
    dir.subVectors(b, a);
    wood(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      (a.z + b.z) / 2,
      r,
      dir.length() + r * 0.94,
      r,
      col,
      q.setFromUnitVectors(up, dir.normalize()),
    );
  }
  const rot = (a, b, c) => q.setFromEuler(new T.Euler(a, b, c, 'YXZ'));
  function gum(x, s, h, base = ground(x, s), trim) {
    const foot = new T.Vector3(x, base - 0.4, -s);
    rootY = foot.y;
    const fork = foot
      .clone()
      .add(new T.Vector3((rnd() - 0.5) * h * 0.13, h * (0.42 + 0.1 * sin(x * 32)), (rnd() - 0.5) * h * 0.16));
    if (!expedition && !coffs && !tas && s > 7 && s < 32 && abs(x - road(s)) < 5.3) {
      fork.x += (road(s) - x) * 0.4;
      fork.z -= 1.06;
    }
    const bark = C(
      tas ? (rnd() < 0.67 ? 0x766252 : 0xb0a992) : rnd() < 0.6 ? 0xd2b992 : 0x847261,
    ).multiplyScalar(0.62 + rnd() * 0.5);
    const knee = foot.clone().lerp(fork, 0.47);
    knee.x += 0.19 * sin(s * 6);
    knee.z += 0.2 * cos(x * 3);
    branch(foot, knee, h * 0.026 * (trim?.girth ?? 1), bark);
    branch(knee, fork, h * 0.014, bark);
    if (!glass && abs(x) < 14 && !trim?.removeStub)
      branch(knee, knee.clone().add(new T.Vector3(0.7 * sin(x), 0.78, 0.75 * cos(x))), 0.068, bark);
    const tint = C(
      (tas
        ? [0x487055, 0x608054, 0x526d46, 0x415d38, 0x6c8448]
        : [0x74976a, 0x87994a, 0x688357, 0x9da84c, 0x546e48])[Math.floor(rnd() * 5)],
    );
    const near = tas
      ? abs(bogland.offset(x, s)) < 10
      : ridge
        ? abs(glass ? offset(x, s) : x - road(s)) < 11
        : training
          ? distance(x, s) < 10
          : abs(x) < 22 && s > -12 && s < 106;
    if (near && (!tas || abs(x - road(s)) > 6.9) && abs(x - road(s)) > (ridge && s > 206 ? 5.4 : 3.1)) {
      // Drooping side shoots break up the high fork silhouette.
      for (let j = 0; j < 3; j++) {
        const a = s + j * 2.4;
        const root = knee.clone().lerp(fork, 0.24 + j * 0.21);
        const tip = root.clone().add(new T.Vector3(1.84 * cos(a), 0.72 + 0.45 * sin(x + a), 1.84 * sin(a)));
        if (!glass || abs(offset(tip.x, -tip.z)) >= 4.6) branch(root, tip, 0.073, bark);
        const tint2 = tint.clone().multiplyScalar(0.76 + j * 0.1);
        // Keep the low side shoots out of the chase camera. Leave the trunk and tie in place.
        if (glass && abs(offset(tip.x, -tip.z)) < 4.6) continue;
        leaf(tip.x, tip.y - 0.3, tip.z, 3.05, 2.25, 3, tint2, rot(-0.32, a + 0.9, 0.44 * sin(a)));
        leaf(tip.x, tip.y - 0.46, tip.z, 2.67, 1.92, 2.6, tint2, rot(-0.92, a - 0.56, 0.35 * cos(a)));
      }
    }
    const n = near ? 6 : 3;
    const forks = [];
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + x,
        r = h * (0.08 + 0.27 * rnd());
      // Stagger branch collars down the trunk and let the outer growth
      // turn away from the first bend. The trunk and winch tie stay fixed.
      const collar = j < 3 ? fork.clone().lerp(knee, 0.15 * j) : forks[j - 3];
      const bend = a + 0.49 * sin(a * 2 + s);
      const limb = fork
        .clone()
        .add(new T.Vector3(cos(bend) * r * 0.51, h * (0.08 + 0.17 * rnd()), sin(bend) * r * 0.51));
      const pruned = trim?.limbs?.includes(j);
      // Keep secondary growth attached to the trunk when its parent is gone.
      if (near && j < 3) forks.push(pruned ? collar : collar.clone().lerp(limb, 0.52 + 0.16 * cos(a)));
      const tip = limb
        .clone()
        .add(new T.Vector3(cos(a) * r * 0.46, h * (0.12 + 0.15 * rnd()), sin(a) * r * 0.46));
      if (!pruned) {
        branch(collar, limb, h * (j < 3 ? 0.012 + 0.002 * cos(a) : 0.008), bark);
        branch(limb, tip, h * 0.006, bark);
      }
      const w = h * (near ? (glass ? 0.33 : 0.39) : 0.66);
      for (let k = 0; k < (near ? 3 : 2); k++) {
        // Draw the same random angles so pruning never moves later trees.
        const rotation = rot(k === 2 ? -0.99 : rnd() * 0.92 - 0.44, a + k * 1.52, rnd() - 0.5);
        if (pruned) continue;
        const yaw = a + k * 2.4;
        const spread = w * (0.9 + 0.12 * cos(yaw * 3 + s));
        leaf(
          tip.x + 0.075 * w * cos(yaw),
          tip.y + 0.062 * w * sin(yaw * 2),
          tip.z + 0.075 * w * sin(yaw),
          spread,
          w * 0.74,
          spread,
          tint.clone().multiplyScalar(0.98 + 0.12 * sin(yaw)),
          rotation,
        );
      }
    }
    if (populate || abs(x) < (ridge ? 36 : 22)) {
      const tie = foot.clone().lerp(knee, Math.min(1, 1.12 / (knee.y - foot.y)));
      obstacles.push({ x, s, tree: true, r: h * 0.023, tie, foot, knee, fork });
    }
  }
  // Leaves alone, close to the ground. Nothing solid, and no random numbers used.
  const shrub = (x, y, s, size, tint, turn) => {
    for (let k = 0; k < 4; k++) {
      const a = turn + k * 1.7;
      leaf(
        x + 0.3 * size * cos(a),
        y + size * (0.2 + 0.16 * k),
        -s + 0.3 * size * sin(a),
        size * (1.15 - 0.1 * k),
        size * 0.8,
        size * (1.15 - 0.1 * k),
        C(tint).multiplyScalar(0.7 + 0.13 * k),
        rot(-0.35 - 0.2 * k, a, 0.3 * sin(a)),
      );
    }
  };
  if (populate) return populate(gum, rnd, shrub);
  if (ridge) forest(gum, rnd);
  else if (training) {
    for (let i = 0; i < 980; i++) {
      const s = 40 + 255 * rnd(),
        x = centre(s) + (rnd() - 0.5) * 89;
      if (distance(x, s) < 4.7 || abs(ford(x, s)) < 10 || x < shore(s) + 6 || (s < 55 && x < centre(s) + 5))
        continue;
      gum(x, s, 7 + 12 * rnd());
    }
    for (let s = 61; s < 279; s += 4.7) {
      if (abs(s - 179) < 13) continue;
      const side = rnd() < 0.5 ? -1 : 1;
      let x = centre(s) + side * (s > 256 ? 6.2 : 3.22);
      while (distance(x, s) < 3.15) x += side * 0.5;
      gum(x, s, 9 + rnd() * 5);
    }
    // Close the view at the clearing, beyond the end of the drive.
    for (const [x, s] of [
      [-2, 280],
      [2, 282],
      [-4, 285],
      [0, 287],
      [4, 286],
    ])
      gum(centre(s) + x, s, 12);
  } else {
    for (let i = 0; i < 670; i++) {
      const s = rnd() * 150 - 27,
        x = (rnd() - 0.5) * 108;
      if (abs(x - road(s)) < (run ? width() + 2.1 : 4.8) || abs(river(x, s)) < 13 || (abs(x) < 3 && s < 1))
        continue;
      gum(x, s, 6 + rnd() * 12);
    }
    if (run) {
      for (const [s, sign, h] of [
        [8, -1, 13],
        [14, 1, 10],
        [20, -1, 13],
        [26, 1, 16],
        [33, -1, 11],
        [37, 1, 13],
        [45, -1, 10],
        [50, 1, 15],
        [59, -1, 14],
      ])
        gum(road(s) + sign * (width() + 1.4), s, h);
    } else
      for (const [x, s, h] of [
        [-8, 1, 14],
        [5, 5, 15],
        [-6.8, 11, 12],
        [1.98, 17, 15],
        [-3.55, 23, 11],
        [8, 28, 13],
        [-5, 57, 14],
        [9.4, 60, 11],
        [4.36, 64.7, 14],
        [-0.25, 59.7, 11],
        [5.9, 26.8, 11],
        [3.94, 23, 10],
      ])
        gum(x, s, h);
  }
  banks(scene, obstacles, branch);
  const blade = new T.BufferGeometry(),
    vertices = [],
    colours = [];
  for (let j = 0; j < 13; j++) {
    const a = rnd() * tau,
      r = 0.31 * rnd(),
      x = cos(a) * r,
      z = sin(a) * r;
    vertices.push(
      x - 0.04 * sin(a),
      0,
      z + 0.04 * cos(a),
      x + 0.04 * sin(a),
      0,
      z - 0.04 * cos(a),
      x + cos(a) * 0.26,
      0.25 + rnd() * 0.51,
      z + sin(a) * 0.26,
    );
    colours.push(0.38, 0.32, 0.23, 0.38, 0.32, 0.23, 1, 1, 0.85);
  }
  blade.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  blade.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  blade.computeVertexNormals();
  const tuft = batch(
    blade,
    new T.MeshLambertMaterial({ name: 'grass', vertexColors: true, side: T.DoubleSide }),
    ridge ? 14800 : 10500,
    false,
  );
  for (let i = 0; i < (ridge ? 15900 : 11900); i++) {
    const s = ridge ? rnd() * (finish + 2) : training ? 30 + rnd() * 246 : rnd() * 122 - 15,
      x = ridge
        ? road(s) + (rnd() - 0.5) * 22
        : training
          ? centre(s) + (rnd() - 0.5) * 26
          : (rnd() - 0.5) * 41,
      d = ridge ? side(x - road(s), s) : training ? distance(x, s) : abs(x - road(s)),
      y = ground(x, s);
    if (ridge && (s > finish - 10 || abs(river(x, s)) < 10)) continue;
    if (training && (abs(ford(x, s)) < 9 || (s < 45 && x < centre(s) + 3))) continue;
    if (y < 0.12 || d < (run ? width() : 2) + rnd() * 0.9) continue;
    const size = 0.34 + rnd() ** 2 * 1.2;
    const tuftRotation = rot(0, rnd() * tau, 0);
    if (training || run || !buriedByShelf(x, s) || (s > 57.7 && abs(x - road(s)) > 2.7))
      tuft(
        x,
        y - 0.06,
        -s,
        size,
        size,
        size,
        C([0xb4aa4f, 0xa89b56, 0x859647, 0x707c32, 0xd4b567][i % 5]),
        tuftRotation,
      );
  }
  function stone(x, s, r) {
    const y = ground(x, s);
    const sy = r * (0.48 + rnd() * 0.55);
    const colour = C([0x967563, 0x685951, 0xb29273, 0xc29f80][seed % 4]).multiplyScalar(0.65 + rnd() * 0.52);
    const rotation = rot(rnd(), rnd() * 6, rnd());
    // Consume the same random values for every skipped rock. The forest and unrelated stones stay put.
    if (buriedByShelf(x, s) || (s > 26 && s < 61 && r > 0.12 && Math.abs(x) < 12)) return;
    rock(x, y - r * 0.14, -s, r, sy, r * 0.83, colour, rotation);
    if (r > 0.34 && y + r * 0.65 > -0.12) obstacles.push({ x, s, r: r * 0.86 });
  }
  if (!training && !run)
    for (let i = 0; i < 2150; i++) {
      const s = rnd() * 113 - 9,
        x = road(s) + (rnd() - 0.5) * 18;
      const away = abs(x - road(s)) > 4.6 && abs(river(x, s)) > 12;
      stone(x, s, 0.023 + rnd() ** 4 * (away ? 0.76 : 0.084));
    }
  // The new bank spurs are part of the batched sandstone geometry.
  // Reflective bank markers and two cloth flags at the finish.
  const shelf = scene.getObjectByName('sandstone approach, creek bed and far-bank climb');
  const markerRay = new T.Raycaster();
  for (const s of ridge ? [31] : training || run ? [finish] : [31, finish])
    for (const side of [-1, 1]) {
      const markerS = s === 31 && side < 0 ? 25.9 : s,
        x = road(markerS) + side * (s === finish ? 3.6 : 2.85),
        y0 = ground(x, markerS);
      markerRay.set(new T.Vector3(x, 15, -markerS), new T.Vector3(0, -1, 0));
      const y =
        Math.max(y0, shelf ? (markerRay.intersectObject(shelf, false)[0]?.point.y ?? y0) : y0) - 0.045;
      const h = s === finish ? 3 : 1.18;
      wood(x, y + h / 2, -markerS, 0.069, h, 0.069, C(0xfff4ce), rot(0, 0, 0));
      wood(x, y + h - 0.22, -markerS, 0.062, 0.22, 0.062, C(0xe34417), rot(0, 0, 0));
      if (s === finish) {
        const flag = new T.Mesh(
          new T.PlaneGeometry(1.15, 0.7),
          new T.MeshLambertMaterial({ color: 0xff9f17, side: T.DoubleSide }),
        );
        flag.position.set(x + 0.56, y + h - 0.36, -s);
        scene.add(flag);
      }
    }
}
export function world(scene) {
  seed = run ? 117 + run.index * 73 : 523;
  const obstacles = [];
  scene.fog = new T.FogExp2(0xd1dbca, 0.0116);
  scene.background = C(0xcad8cc);
  const sky = new T.Mesh(
    new T.SphereGeometry(320, 40, 20),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;void main(){vec3 d=normalize(dir);
   float sun=max(0.,dot(d,normalize(vec3(-.65,.56,-.46))));
   vec3 c=mix(vec3(.93,.86,.68),vec3(.12,.43,.77),smoothstep(-.035,.51,d.y));
   c+=vec3(1.,.84,.52)*(.5*pow(sun,14.)+1.3*pow(sun,350.));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
    }),
  );
  if (!ridge) scene.add(sky);
  for (let j = 0; j < (ridge ? 0 : 3); j++) {
    const g = new T.PlaneGeometry(424, 100, 160, 1),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      if (p.getY(i) > 0) p.setY(i, 14 + j * 9 + 6 * sin(0.06 * x + j * 5) + 2 * sin(x * 0.17) + rnd() * 1.6);
    }
    const m = new T.Mesh(
      g,
      new T.MeshBasicMaterial({ color: [0x65846c, 0x779489, 0x98af9f][j], fog: false }),
    );
    m.position.z = (training ? -320 : -132) - j * 23;
    scene.add(m);
  }
  scene.add(new T.HemisphereLight(0xdbeeff, 0xffbc8f, 1.48));
  const sun = new T.DirectionalLight(0xffe5af, 3.05);
  sun.position.set(-47, 61, -67);
  sun.target.position.set(0, 0, -43);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -54, right: 54, bottom: -56, top: 56, near: 1, far: 175 });
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.05;
  sun.shadow.bias = -0.00025;
  scene.add(sun, sun.target);
  // The forest tracks share one set of ground pictures.
  const floored = (track, keep) => ({
    ...track,
    ready: forestFloor(scene.getObjectByName('ford terrain').material, keep),
  });
  if (country) return ({ kimberley: riverCountry, salt: saltCountry }[country.id] ?? openCountry)(scene, sun);
  if (expedition?.id === 'smoko') return floored(highCountry(scene, sun, canopy, stoneMap));
  // Nolan's Brook keeps its own clay walls.
  if (expedition?.id === 'cape')
    return floored(expeditionLandscape(scene, sun, plants, stoneMap), 'clamp(clay,0.,1.)');
  if (expedition) return expeditionLandscape(scene, sun, plants, stoneMap);
  if (coffs) return floored(spurLandscape(scene, sun, plants, stoneMap, evening));
  if (fraser) return islandLandscape(scene, sun, canopy, barkMap);
  if (tas) return tassie(scene, sun, plants, stoneMap);
  if (glass) return floored(landscape(scene, sun, plants, stoneMap, evening));
  if (training) {
    scene.fog.density = 0.0095;
    sun.position.set(-96, 160, -180);
    sun.target.position.set(0, 0, -135);
    Object.assign(sun.shadow.camera, { left: -99, right: 99, bottom: -155, top: 155, near: 1, far: 370 });
    sun.shadow.mapSize.set(3072, 4096);
    return trainingScene(scene, obstacles, plants, creek);
  }
  const bed = run ? buildSoil(scene) : terrain(scene);
  obstacles.push({ terrain: true, points: bed.attributes.position.array, indices: bed.index.array });
  const shadeRock = run
    ? outcrops(scene, obstacles, bed)
    : addSandstone(scene, obstacles, bed, ridge ? scarp() : [], ridge ? scree() : []);
  if (ridge) crags(scene, obstacles, bed);
  plants(scene, obstacles);
  if (ridge) return floored({ shadeRock, obstacles, water: vista(scene, sun, creek(scene), obstacles) });
  return { shadeRock, obstacles, water: run ? puddles(scene) : creek(scene) };
}
