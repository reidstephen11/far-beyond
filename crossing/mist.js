import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { fogGlsl } from '../src/render/fog.ts';

// Fog that lies along the ground in slow, drifting banks. Every surface works out how much fog is
// between it and the camera, so nothing is drawn as a flat card that a trunk or the road can cut through.
const uniforms = {
  mistGrain: { value: null },
  // Height of the ground under the truck, how far the fog has drifted, and how deep the low layer is (m).
  mistAir: { value: new T.Vector3(0, 0, 5) },
  mistSun: { value: new T.Vector3(0, 1, 0) },
};

/** The density of scene.fog for which the distances below are in metres. Longer views stretch them. */
const USUAL = 0.047;

// Phones and the TV look the fog up once for each point instead of twice.
const light = globalThis.window?.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches;
const pars = `${light ? '\n#define MIST_LIGHT' : ''}
  uniform sampler2D mistGrain;
  uniform vec3 mistAir, mistSun;
  float mistLayer(float h){ return h>0. ? mistAir.z*(1.-exp(-h/mistAir.z)) : h; }
  float mistBank(vec3 at, float size){
    vec2 p=(at.xz+at.y*vec2(.8,-.6))*size-vec2(.011,.004)*mistAir.y;
    return smoothstep(.27,.73,textureLod(mistGrain,p,0.).r);
  }
  // rgb is the lit fog in this direction, and a is how much of it covers what is behind.
  vec4 mistAlong(vec3 ray, vec3 colour, float density){
    float d=max(length(ray),.01), stretch=${USUAL}/max(density,.0001);
    vec3 dir=ray/d;
    #ifndef MIST_LIGHT
    float near=mistBank(cameraPosition+dir*min(d*.6,9.*stretch),.021/stretch);
    #endif
    float far=mistBank(cameraPosition+dir*min(d*.8,30.*stretch),.0125/stretch);
    #ifdef MIST_LIGHT
    float bank=far;
    #else
    float bank=mix(near,far,smoothstep(6.,30.,d/stretch));
    #endif
    // Thickest near the ground, thinner up among the leaves.
    float eye=cameraPosition.y-mistAir.x, end=eye+ray.y;
    float low=abs(ray.y)>.05 ? (mistLayer(end)-mistLayer(eye))/ray.y : exp(-max(eye,0.)/mistAir.z);
    float thick=.5+1.7*low*(.1+1.8*bank);
    float through=.9*density*thick*d*d/(d+5.*stretch);
    // Brighter overhead and towards the sun, darker in the thick of a bank.
    float sun=max(0.,dot(dir,mistSun));
    float light=mix(.95,1.1,smoothstep(-.12,.65,dir.y))+.07*sun*sun*sun-.13*(far-.5)*(1.-smoothstep(-.02,.3,dir.y));
    return vec4(colour*light,1.-exp(-through));
  }
`;
const dither = `
  // Breaks up the faint rings a smooth gradient would leave.
  float mistDither(){
    return (fract(52.982919*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
  }
`;
const factor =
  /#ifdef FOG_EXP2\s+float fogFactor = 1\.0 - exp\([^;]*;\s+#else\s+float fogFactor = smoothstep\([^;]*;\s+#endif\s+gl_FragColor\.rgb = mix\( gl_FragColor\.rgb, fogColor, fogFactor \);/;
const along = 'mistAlong(mistRay,fogColor,fogDensity)';
const cover = (fog) => `
  vec4 mist=${fog};
  float fogFactor=mist.a;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,mist.rgb+mistDither(),fogFactor);
`;
// From the camera to the surface, in the world's own directions.
const ray = `
  mistRay=vec3((gl_Position.x+projectionMatrix[2][0]*gl_Position.w)/projectionMatrix[0][0],
    (gl_Position.y+projectionMatrix[2][1]*gl_Position.w)/projectionMatrix[1][1],-gl_Position.w)*mat3(viewMatrix);
`;

/** Adds a last step to a hand-written shader's main(). */
const atEnd = (shader, code) => shader.replace(/}\s*$/, code + '}');

const done = new WeakSet();
function wrap(material, name, change) {
  if (done.has(material)) return;
  done.add(material);
  const previous = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-' + name;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    // A copy of a material can bring the change with it (tyreView.js).
    if (!shader.vertexShader.includes('varying vec3 mistRay;')) change(shader);
  };
  material.needsUpdate = true;
}

/** One of the game's own materials, already set up for Three's fog. */
function soften(material) {
  // Leaves overlap many times over, and each is small enough to have one thickness of fog. Work it out
  // at their corners instead of at every point.
  const leaves = material.alphaTest > 0;
  wrap(material, leaves ? 'mist-leaves' : 'mist', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    for (const [part, name] of [
      ['FOG_VERTEX', 'fog_vertex'],
      ['FOG_PARS_FRAGMENT', 'fog_pars_fragment'],
      ['FOG_FRAGMENT', 'fog_fragment'],
    ]) {
      const type = part === 'FOG_VERTEX' ? 'vertexShader' : 'fragmentShader';
      shader[type] = shader[type].replace(fogGlsl[part], `#include <${name}>`);
    }
    const inputs = (code) =>
      `#define MIST\n#ifdef USE_FOG\nvarying vec3 mistRay;\n${leaves ? 'varying vec4 mistLeaf;\n' : ''}${code}\n#endif\n`;
    shader.vertexShader =
      inputs(leaves ? 'uniform vec3 fogColor; uniform float fogDensity;\n' + pars : '') +
      shader.vertexShader.replace(
        '#include <fog_vertex>',
        `#include <fog_vertex>\n#ifdef USE_FOG\n${ray}${leaves ? 'mistLeaf=mistAlong(mistRay,fogColor,fogDensity);' : ''}\n#endif`,
      );
    // Smoko Spur adds its valley cloud to Three's own code. Keep that and change only the fog.
    shader.fragmentShader = (inputs('') + shader.fragmentShader)
      .replace(
        '#include <fog_pars_fragment>',
        `#include <fog_pars_fragment>\n#ifdef USE_FOG\n${leaves ? dither : pars + dither}\n#endif`,
      )
      .replace('#include <fog_fragment>', () =>
        T.ShaderChunk.fog_fragment.replace(factor, cover(leaves ? 'mistLeaf' : along)),
      );
  });
}

/** Water and distant scenery with its own shader, which Three's fog leaves out. */
function cloak(material, mist) {
  // Some water has always had its own haze, inside #ifndef MIST. Only the new fog takes its place.
  if (!mist && material.fragmentShader.includes('#ifndef MIST')) return;
  Object.assign(material.uniforms, T.UniformsUtils.clone(T.UniformsLib.fog));
  material.fog = true;
  wrap(material, mist ? 'mist' : 'air', (shader) => {
    if (mist) Object.assign(shader.uniforms, uniforms);
    const top = mist ? '#define MIST\n' : '';
    shader.vertexShader = top + 'varying vec3 mistRay;\n' + atEnd(shader.vertexShader, ray);
    shader.fragmentShader =
      top +
      `varying vec3 mistRay; uniform vec3 fogColor; uniform float fogDensity;\n${mist ? pars + dither : ''}` +
      shader.fragmentShader.replace(
        '#include <colorspace_fragment>',
        '#include <colorspace_fragment>\n' +
          (mist
            ? cover(along)
            : 'gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-fogDensity*fogDensity*dot(mistRay,mistRay)));'),
      );
  });
}

/** Give everything under `root` the fog of the chosen weather. `solid` includes parts that normally opt out. */
export function mistOver(root, weather, solid = false) {
  if (!weather) return;
  const mist = weather.id === 'fog';
  root.traverse((mesh) => {
    for (const m of [mesh.material ?? []].flat()) {
      if (m.isShaderMaterial) {
        if (m.uniforms.hubs || m.userData.outdoors) cloak(m, mist);
        else if (mist && m.fog) soften(m);
      } else if (mist && (m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshBasicMaterial)) {
        if (solid && !m.fog && !m.transparent && !m.isMeshBasicMaterial) m.fog = true;
        if (m.fog) soften(m);
      }
    }
  });
}

/** The sky in fog: the same fog, with nothing behind it. */
export function mistSky(radius) {
  const dome = new T.Mesh(
    new T.SphereGeometry(radius, 24, 12),
    new T.ShaderMaterial({
      uniforms: { ...T.UniformsUtils.clone(T.UniformsLib.fog), ...uniforms },
      fog: true,
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
        void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 ray; uniform vec3 fogColor; uniform float fogDensity;
        ${pars}${dither}
        void main(){
          gl_FragColor=vec4(mistAlong(normalize(ray)*1000.,fogColor,fogDensity).rgb+mistDither(),1.);
        }`,
    }),
  );
  done.add(dome.material);
  // After the opaque forest, so only the gaps between the branches are shaded.
  dome.renderOrder = 5;
  dome.frustumCulled = false;
  return dome;
}

/** Settles the fog on the ground around the truck and lets it drift. */
export function mistDrift(sun, ground, depth) {
  uniforms.mistGrain.value = grain();
  uniforms.mistAir.value.z = depth;
  const air = uniforms.mistAir.value;
  const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let before = null;
  return (t, c) => {
    const level = ground(c.x, c.s),
      dt = before === null ? 0 : t - before;
    // Follow hills slowly. A restart somewhere else moves it at once.
    if (before === null || Math.abs(level - air.x) > 12) air.x = level;
    else air.x += (level - air.x) * Math.min(1, Math.max(0, dt) * 0.7);
    before = t;
    air.y = still ? 0 : t;
    uniforms.mistSun.value.subVectors(sun.position, sun.target.position).normalize();
  };
}
