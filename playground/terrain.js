import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import { tyrePrints } from './imprints.js';
import * as T from 'three';
import { run } from './sections.js';
import { line, elevation, patch, rut, ramp, width, bog } from './course.js';
import { sandstoneMap } from '../crossing/sandstoneView.js';
const { abs, sin, cos, max, min } = Math;
const C = (n) => new T.Color(n);
const clay = C(0xbc643e),
  buff = C(0xe6ac6b),
  verge = C(0x727638);
const earth = C(0x923b1c),
  slime = C(0x47251b),
  peat = C(0x2e201b),
  edge = C(0x79503c);
const gold = C(0xf0c880),
  chalk = C(0xffe6af),
  washed = C(0xb78b5d);
const gravel = C(0xab7754),
  granite = C(0x968478);

// Increase resolution only under the tyres. Both the tyre ray and the
// renderer use these exact triangles, including the clay ruts.
export function buildSoil(scene) {
  const cols = 224,
    rows = 576;
  const g = new T.PlaneGeometry(1, 1, cols, rows).rotateX(-Math.PI / 2);
  const { position: p } = g.attributes;
  const colors = [],
    data = [],
    c = new T.Color(),
    soil = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const u = (i % (cols + 1)) - cols / 2,
      v = Math.floor(i / (cols + 1));
    const x = 0.1 * u + Math.sign(u) * (0.34 * max(0, abs(u) - 80) + 2.52 * max(0, abs(u) - 94));
    const s = 56 - v * 0.1 + max(0, 32 - v) * 2.05 - max(0, v - 544) * 1.2;
    const d = abs(x - line(s)),
      y = elevation(x, s),
      f = patch(x, s);
    const m =
      0.41 * sin(x * 1.71 + s * 0.6) +
      0.29 * cos(s * 1.41 - x * 3) +
      0.11 * sin(9.1 * x + s * 5) +
      0.13 * cos(13 * x - 11 * s);
    const r = 1 - ramp(0.02, 0.32, abs(rut(x, s)) + 0.021 * sin(5 * s + 4 * x));
    c.copy(clay)
      .lerp(buff, 0.52 + 0.43 * m)
      .lerp(verge, ramp(width() - 0.56, width() + 0.66, d + 0.39 * m));
    c.multiplyScalar((0.94 + 0.21 * m) * (1 - 0.32 * r) * (1 - 0.29 * ramp(width(), width() + 3, d)));
    if (run.kind === 'mud') {
      if (run.b) soil.copy(edge).lerp(peat, 0.19 + 0.78 * bog(x, s));
      else soil.copy(earth).lerp(slime, 0.22 + 0.56 * r + 0.12 * m);
      soil.multiplyScalar((0.87 + 0.29 * m) * (1 - 0.25 * r));
    } else if (run.kind === 'sand') {
      soil
        .copy(gold)
        .lerp(chalk, (run.b ? 0.19 : 0.56) + 0.27 * m)
        .lerp(washed, 0.29 * r);
    } else
      soil
        .copy(run.b ? granite : gravel)
        .lerp(buff, 0.19 + 0.33 * m)
        .multiplyScalar(1 - 0.16 * r);
    c.lerp(soil, f);
    colors.push(c.r, c.g, c.b);
    data.push(f, r);
    p.setXYZ(i, x, y, -s);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setAttribute('mixing', new T.Float32BufferAttribute(data, 2));
  g.computeVertexNormals();
  const grain = sandstoneMap();
  const prints = tyrePrints();

  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 });
  const mesh = new T.Mesh(g, mat);
  mesh.userData.prints = prints.update;
  mesh.name = 'ford terrain';
  mesh.receiveShadow = true;
  scene.add(mesh);
  const mud = run.kind === 'mud',
    sand = run.kind === 'sand';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'varying vec3 wp; varying vec2 soilMask; attribute vec2 mixing;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwp=position;soilMask=mixing;',
      );
    shader.fragmentShader =
      'varying vec3 wp; varying vec2 soilMask; uniform sampler2D grain;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   vec2 uvSoil=wp.xz;
   vec3 lo=texture2D(grain,uvSoil*.168).rgb-.5;
   vec3 hi=texture2D(grain,uvSoil*.634+lo.xy*.036).rgb-.5;
   vec3 grit=texture2D(grain,uvSoil*1.71).rgb-.5;
   float f=clamp(soilMask.x+lo.g*.86*soilMask.x*(1.-soilMask.x),0.,1.);
   float stone=1.+.84*lo.r+.36*lo.g+.69*hi.r+.9*hi.b+.49*grit.b;
   float textureLight=stone;
   ${
     sand
       ? `
    float wave=wp.z*24.+wp.x*6.+sin(wp.x*3.3+wp.z*1.4)*1.4+sin(wp.x*1.3)*2.+lo.r*3.;
    float ripple=sin(wave)+.38*sin(wave*2.+.7);
    float amplitude=smoothstep(-.22,.23,lo.g)*(1.-soilMask.y*.86);
    textureLight=mix(stone,1.+.27*lo.r+.16*hi.b+.32*grit.b+.098*ripple*amplitude,f);
   `
       : mud
         ? `
    float slick=clamp(.54+.46*soilMask.y+.72*hi.r+.46*lo.g,0.,1.)*f;
    textureLight=mix(stone,.87+.73*lo.r+.94*hi.r+.47*hi.b+.58*grit.b,f);
   `
         : `textureLight+=.45*grit.g*f;`
   }
   diffuseColor.rgb*=clamp(textureLight,.33,1.7);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
    vec3 gritNormal=vec3(hi.b+grit.r,0.,hi.g+grit.b)*${sand ? '.14' : '.34'};
    ${sand ? 'gritNormal.z+=cos(wave)*amplitude*f*.115;' : ''}
    normal=normalize(normal+mat3(viewMatrix)*gritNormal);
   `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
   ${mud ? 'roughnessFactor=mix(.93,.21,slick);' : ''}`,
        );
    prints.shade(shader);
  };
  mat.customProgramCacheKey = () => run.key;
  return g;
}

export function puddles(scene) {
  if (run.kind !== 'mud') return () => {};
  const level = run.b ? 0.283 : 0.396;
  const g = new T.PlaneGeometry(11, 37, 110, 370).rotateX(-Math.PI / 2).translate(0, level, -27.5);
  const p = g.attributes.position;
  const depth = Float32Array.from({ length: p.count }, (_, i) => level - elevation(p.getX(i), -p.getZ(i)));
  g.setAttribute('poolDepth', new T.BufferAttribute(depth, 1));
  const clock = { value: 0 };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock, ...wheelUniforms(), soilNoise: { value: sandstoneMap() }, canopySky: { value: null } },
    vertexShader: `${tyreWater}
      attribute float poolDepth;
      varying vec3 w;
      varying float depth,wash;
      void main(){
        w=position; depth=poolDepth;
        wash=tyreWash(w.xz,depth);
        w.y+=.08*wash;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
      }`,
    fragmentShader: `${tyreFoam}
uniform sampler2D soilNoise;varying float depth;varying vec3 w;uniform float clock; varying float wash;uniform samplerCube canopySky;
   void main(){
    if(insideCabin(w)) discard;
    vec3 v=normalize(cameraPosition-w);
    vec3 noise=texture2D(soilNoise,w.xz*.88+vec2(clock*.007,0.)).rgb-.5;
    float wave=sin(w.x*18.+w.z*25.+clock)*.006+noise.b*.073;
    wave+=.16*wash;
    vec3 n=normalize(vec3(wave,1.,wave*.43+noise.g*.052));
    vec3 reflected=textureCube(canopySky,reflect(-v,n),1.).rgb;
    float fresnel=pow(1.-clamp(dot(v,n),0.,1.),3.);
    vec3 tint=${run.b ? 'vec3(.072,.037,.017)' : 'vec3(.24,.073,.022)'};
    float margin=smoothstep(0.,.059,depth+.024*noise.g);
    tint*=.71+.23*margin+.29*noise.r;
    float glint=pow(max(0.,dot(reflect(-v,n),normalize(vec3(-.6,.78,-.31)))),96.);
    vec3 pool=mix(tint,reflected,.125+.71*fresnel)+vec3(.82,.57,.37)*glint;
    gl_FragColor=vec4(mix(pool,vec3(.78,.63,.43),wakeFoam(wash,w.xz,depth,clock,clamp(noise.b*3.,-1.,1.))),.22+.76*margin);
    #include <colorspace_fragment>
   }`,
  });
  const pool = new T.Mesh(g, mat);
  pool.name = 'mud pools';
  scene.add(pool);
  return (t, c) => {
    clock.value = t;
    updateWheels(mat.uniforms, c, level, false);
  };
}
