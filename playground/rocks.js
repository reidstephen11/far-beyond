import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { stream } from '../crossing/fracture.js';
import { sandstoneMap } from '../crossing/sandstoneView.js';
import { run } from './sections.js';
import { line as defaultLine, elevation as defaultElevation, ramp, width } from './course.js';
const { sin, cos, abs, pow, max, min } = Math;

// Lateral offset, station, half-width, half-length, rise above the track, strike.
const ledges = [
  [-1.87, 15.6, 1.81, 1.23, 0.56, -0.34],
  [0.88, 16.4, 1.23, 0.85, 0.21, -0.23],
  [2.63, 18.4, 1.34, 1.09, 0.58, 0.22],
  [-0.57, 19.9, 1.67, 0.85, 0.29, 0.25],
  [-2.78, 19.25, 1.2, 1.17, 0.95, 0.28],
  [1.5, 23.5, 2.31, 1.27, 0.46, -0.28],
  [-1.54, 24.6, 1.11, 0.95, 0.19, -0.33],
  [-1.2, 28.2, 1.35, 0.93, 0.32, -0.21],
  [1.2, 28, 1.11, 1.26, 0.23, -0.29],
  [-2.35, 31.5, 1.48, 1.4, 0.59, 0.42],
  [0.15, 32.25, 1.2, 1.04, 0.3, 0.32],
  [2.53, 33.3, 1.41, 1.24, 0.42, 0.31],
  [1.41, 36.5, 1.64, 1.45, 0.49, -0.51],
  [-1.24, 37.55, 1.17, 0.95, 0.21, -0.41],
  [-2.05, 41, 2, 0.99, 0.42, -0.31],
  [1.16, 40.1, 1.39, 0.84, 0.23, -0.34],
  [2.69, 42.6, 1.22, 1.52, 0.88, 0.37],
];
const boulders = [
  [-1.93, 15.7, 1.27, 1.1, 0.96],
  [0.39, 16.34, 0.68, 0.54, 0.22],
  [2.7, 17, 1.15, 1.02, 0.83],
  [1.48, 19.85, 0.86, 1.06, 0.46],
  [-1.32, 20.3, 0.68, 0.62, 0.25],
  [-2.47, 21.36, 1, 0.93, 0.69],
  [0.26, 24.28, 0.97, 0.84, 0.49],
  [2.56, 25.17, 0.91, 0.81, 0.49],
  [-2.57, 26.53, 0.82, 0.84, 0.44],
  [1.35, 28, 0.92, 1.24, 0.74],
  [-0.53, 29.2, 0.77, 0.68, 0.21],
  [-1.95, 30.4, 0.99, 0.91, 0.52],
  [2.24, 32.2, 1.36, 0.96, 0.61],
  [-0.52, 33.37, 0.68, 0.69, 0.33],
  [-2.58, 35.7, 1.16, 0.86, 0.89],
  [1.17, 37.43, 0.94, 0.81, 0.48],
  [-0.9, 38.5, 0.72, 0.83, 0.23],
  [-1.89, 41.43, 0.94, 0.75, 0.62],
  [0.22, 42, 0.61, 0.57, 0.21],
  [2.62, 43.2, 1.06, 0.85, 0.76],
];
function finish(round) {
  const grain = sandstoneMap(),
    material = new T.MeshStandardMaterial({ vertexColors: true, roughness: round ? 0.66 : 0.83 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mineral = { value: grain };
    shader.vertexShader =
      'varying vec3 pt, faceDir;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npt=position;faceDir=normal;',
      );
    shader.fragmentShader =
      `uniform sampler2D mineral; varying vec3 pt, faceDir;
       // Blend the grain across projections so it never stretches along a near-vertical face.
       vec3 sampleStone(vec3 p,vec3 weight){
         return texture2D(mineral,p.yz).rgb*weight.x+
           texture2D(mineral,p.xz).rgb*weight.y+
           texture2D(mineral,p.xy).rgb*weight.z-.5;
       }
` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   vec3 weights=pow(abs(faceDir),vec3(4.));
   weights/=max(.00001,weights.x+weights.y+weights.z);
   vec3 a=sampleStone(pt*.48,weights);
   vec3 b=sampleStone(pt*1.4+.14*a,weights);
   vec3 speck=sampleStone(pt*2.48,weights);
   float strata=pt.y+.14*pt.z-.042*pt.x+.062*a.r+.013*b.b;
   float joint=abs(sin(11.*strata+1.3*sin(strata*3.3)));
   float layers=sin(86.*strata)+.53*sin(213.*strata);
   float fissure=1.-smoothstep(.001,.033,abs(a.g+.22*b.r));
   float fleck=smoothstep(.135,.28,speck.b+.36*b.r);
   float quartz=1.-smoothstep(.009,.041,abs(a.r+.13+.08*b.g));
   vec3 albedo=diffuseColor.rgb;
   ${
     round
       ? `
    albedo*=.87+.89*a.r+.75*b.g+1.31*speck.b+.82*fleck-.19*fissure;
    albedo+=vec3(.065,.058,.047)*quartz;
    albedo=mix(albedo,vec3(.25,.27,.117),.56*smoothstep(.15,.28,a.g+.54*b.b));`
       : `
    albedo*=.9+.65*a.r+.75*b.r+.72*speck.b+.12*layers-.25*fissure;
    albedo*=.49+.51*smoothstep(.0,.19,joint);
    albedo+=vec3(.094,.054,.021)*quartz;
    albedo=mix(albedo,vec3(.37,.113,.035),.48*smoothstep(.18,.35,a.g+.17*b.b));`
   }
   diffuseColor.rgb=max(albedo,vec3(.009));`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
    vec3 rough=vec3(b.b,speck.b,b.g)*.34;
    ${round ? '' : 'rough.y+=.093*layers;'}
    normal=normalize(normal+mat3(viewMatrix)*rough);`,
        );
  };
  material.customProgramCacheKey = () => (round ? 'washed granite' : 'sandstone');
  return material;
}
export function outcrops(scene, obstacles, bed, custom) {
  const active = !!custom || run.kind === 'rocks',
    round = custom?.round ?? run.b;
  const line = custom?.line ?? defaultLine,
    elevation = custom?.height ?? defaultElevation;
  const rnd = stream(round ? 842 : 701);
  const pieces = [],
    chips = [],
    footprints = [];
  const palette = (
    round
      ? [0x898785, 0x80766a, 0xa29e90, 0x867c73, 0x6f6b5f]
      : [0xad7450, 0x975839, 0xca8d5c, 0xb37b5a, 0x8a5338]
  ).map((h) => new T.Color(h));
  // Warp a subdivided sphere into either a chipped bed or a river-worn cobble.
  // The bottom stays buried. Tilt, chipped corners and dips are in the collision mesh.
  function form(offset, s, rx, rz, rise, angle = (rnd() - 0.5) * 2.6, small = false) {
    const x = line(s) + offset,
      y = elevation(x, s),
      seed = 11 * rnd();
    const depth = max(0.12, rise * (round ? 0.82 : 0.69) + 0.11),
      slope = (elevation(x, s + 0.8) - elevation(x, s - 0.8)) / 1.6;
    const n = small ? 0 : rx < 0.44 ? 2 : 5;
    const g = new T.IcosahedronGeometry(1, n),
      p = g.attributes.position;
    const k = round ? 2.1 + rnd() * 0.65 : 4.6 + rnd() * 1.8;
    const base = palette[Math.floor(rnd() * palette.length)],
      colors = [];
    const lean = (rnd() - 0.5) * 0.33;
    for (let i = 0; i < p.count; i++) {
      let u = p.getX(i),
        v = p.getY(i),
        w = p.getZ(i);
      const h = pow(pow(abs(u), k) + pow(abs(v), k) + pow(abs(w), k), -1 / k);
      const z =
        sin(4 * u + seed + 3 * w) * cos(2.7 * v - seed) + 0.42 * sin(8 * w + seed + v * 4) * cos(7 * u);
      const erosion = 1 + z * (round ? 0.06 : 0.09) - 0.28 * max(0, u + w * 0.65 + 0.3 * v - 0.69);
      const a = rx * h * (u * erosion + lean * v),
        b = rz * h * w * erosion;
      const dx = cos(angle) * a - sin(angle) * b,
        dz = sin(angle) * a + cos(angle) * b;
      const top = y + rise - depth + depth * v * h * (1 + z * 0.079) + lean * a * 0.74 - dz * slope;
      p.setXYZ(i, x + dx, top, -s + dz);
      const light =
        (0.4 + 0.6 * ramp(-0.025, min(0.32, rise * 0.87), top - elevation(x + dx, s - dz))) *
        (0.9 + 0.16 * z);
      colors.push(base.r * light, base.g * light, base.b * light);
    }
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const geo = mergeVertices(g);
    g.dispose();
    geo.computeVertexNormals();
    (small ? chips : pieces).push(geo);
    if (!small) footprints.push({ x, s, rx, rz, angle });
  }
  if (active) {
    if (custom) custom.place(form, rnd);
    else {
      for (const [a, s, u, v, h, angle] of round ? boulders : ledges)
        form(a, s, u, v, h * (abs(a) < 1.6 ? 0.75 : 0.94), angle);
      for (let i = 0; i < 43; i++) {
        const s = 14 + rnd() * 31,
          r = 0.53 + rnd() ** 2 * 1.34;
        form(
          (i % 2 ? 1 : -1) * (3.48 + rnd() * 2.18),
          s,
          r,
          r * (0.42 + 0.62 * rnd()),
          r * (0.51 + 0.78 * rnd()),
          round ? rnd() * 3 : (rnd() - 0.5) * 0.86,
        );
      }
      for (let i = 0; i < 106; i++) {
        const r = 0.115 + 0.272 * rnd() ** 2;
        form((rnd() - 0.5) * 6.9, 14 + 30 * rnd(), r, r * (0.57 + 0.46 * rnd()), r * (0.25 + 0.26 * rnd()));
      }
    }
    const main = mergeGeometries(pieces);
    obstacles.push({ bedTriangles: main.attributes.position.array, bedIndices: main.index.array });
    for (const g of pieces) g.dispose();
    pieces.length = 0;
    pieces.push(main);
    // Darken the seam where each rock meets the dirt.
    const { position: p, color: c } = bed.attributes;
    if (custom) custom.shade(footprints);
    else
      for (const { x, s, rx, rz, angle } of footprints) {
        const u = 112 + 10 * x,
          v = 10 * (56 - s),
          w = Math.ceil(10 * (max(rx, rz) + 0.38));
        for (let j = Math.floor(v - w); j <= v + w; j++)
          for (let i = Math.floor(u - w); i <= u + w; i++) {
            const idx = j * 225 + i,
              dx = p.getX(idx) - x,
              dz = p.getZ(idx) + s;
            const r = Math.hypot(
              (dx * cos(angle) + dz * sin(angle)) / (rx + 0.06),
              (dz * cos(angle) - dx * sin(angle)) / (rz + 0.06),
            );
            const ao = 0.37 + 0.63 * ramp(0.61, 1.32, r);
            c.setXYZ(idx, c.getX(idx) * ao, c.getY(idx) * ao, c.getZ(idx) * ao);
          }
      }
  }
  // Scatter only small loose fragments. No decorative boulders a tyre can pass through.
  if (!custom)
    for (let i = 0; i < (active ? 1450 : 430); i++) {
      const s = 8 + 45 * rnd(),
        r = 0.018 + 0.077 * rnd() ** 3;
      const offset = (rnd() - 0.5) * (width() + 1) * 2;
      if (!active && abs(offset) < width() - 0.38) continue;
      form(offset, s, r, r * (0.43 + 0.5 * rnd()), r * (0.31 + 0.43 * rnd()), rnd() * 3, true);
    }
  const geo = mergeGeometries([...pieces, ...chips]);
  const mesh = new T.Mesh(geo, finish(round));
  mesh.name = 'playground stone';
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  for (const g of [...pieces, ...chips]) g.dispose();
  return () => {};
}
