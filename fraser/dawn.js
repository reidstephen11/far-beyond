import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { forest, metres } from './route.js';
import { ramp } from '../playground/course.js';

export const sunward = new T.Vector3(0.69, 0.415, -0.79).normalize();
const amber = new T.Color(0xffdea3),
  blue = new T.Color(0xb2dbeb);

// Integrate light through morning mist between the eye and each visible surface.
// The same shadow map lights the sand, so a trunk cuts into both the shaft and
// its pool of light. No camera-facing planes pass through the cab.
// The colour of distant mist under the trees. `v` is how directly the driver looks towards the sun.
export const forestHaze = `
vec3 forestHaze(float v){
  float scatter=.011+.072*pow(v,5.)+.145*pow(v,32.);
  return min(vec3(.23,.36,.29)+vec3(1.,.64,.275)*(scatter*14.+.5*pow(v,12.)),vec3(.93,.76,.54));
}`;

export function dawn(scene, sun) {
  const custom = !!scene.userData.weather;
  const canopy = { value: 0 },
    source = { value: sunward };
  const phone = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const tv = !!globalThis.window?.tvConvoy;
  const taps = phone ? 12 : tv ? 24 : 32;
  function light(material) {
    if (custom) return;
    const prev = material.onBeforeCompile,
      key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => key + '-island-light';
    material.onBeforeCompile = function (shader, renderer) {
      prev.call(this, shader, renderer);
      Object.assign(shader.uniforms, { canopy, source });
      shader.vertexShader =
        'varying vec3 shadowEye;\n' +
        shader.vertexShader.replace(
          '#include <shadowmap_vertex>',
          `
        #include <shadowmap_vertex>
        #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
          shadowEye=(directionalShadowMatrix[0]*vec4(cameraPosition,1.)).xyz;
        #endif`,
        );
      shader.fragmentShader =
        'varying vec3 shadowEye; uniform float canopy; uniform vec3 source; vec3 glow=vec3(0.);\n' +
        shader.fragmentShader
          .replace(
            '#include <fog_fragment>',
            `
        // The lit mist hangs in front of far trees too, so haze over them takes on the same glow.
        #ifdef USE_FOG
          vec3 haze=fogColor;
          // Only on the screen. Reflections are drawn without the brightness curve.
          #ifdef TONE_MAPPING
            if(canopy>.001) haze=linearToOutputTexel(vec4(toneMapping(pow(fogColor,vec3(2.2))+glow*.8),1.)).rgb;
          #endif
        #endif
        ${T.ShaderChunk.fog_fragment.replace('fogColor', 'haze')}`,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        #if defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
        if(canopy>.001){
          float d=length(vViewPosition);
          vec3 ray=normalize(-vViewPosition*mat3(viewMatrix));
          float facing=max(0.,dot(ray,source));
          vec3 delta=vDirectionalShadowCoord[0].xyz-shadowEye;
          float reach=min(d,32.);
          vec3 stepUV=delta*(reach/(d*${taps}.));
          vec3 p=shadowEye+stepUV*interleavedGradientNoise(gl_FragCoord.xy);
          float lit=0.;
          for(int i=0;i<${taps};i++){
            lit+=texture(directionalShadowMap[0],p);
            p+=stepUV;
          }
          float beam=lit*(reach/${taps}.)*canopy;
          float scatter=.011+.072*pow(facing,5.)+.145*pow(facing,32.);
          glow=vec3(1.,.64,.275)*scatter*beam*2.25;
          glow+=vec3(1.,.65,.275)*canopy*pow(facing,12.)*smoothstep(3.,19.,d)*.68;
          outgoingLight+=glow;
        }
        #endif
        #include <opaque_fragment>`,
          );
    };
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(345, 32, 16),
    new T.ShaderMaterial({
      uniforms: { source, canopy, clouds: { value: grain() } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `${forestHaze}
    varying vec3 ray;
    uniform vec3 source;
    uniform sampler2D clouds;
    uniform float canopy;
    void main(){
      vec3 r=normalize(ray);
      float v=max(0.,dot(r,source));
      vec2 p=r.xz*.19/(max(.0,r.y)+.08);
      vec3 f=texture2D(clouds,p*vec2(.52,1.2)).rgb;
      float w=smoothstep(.46,.79,f.r+.25*(f.g-.5))*.76;
      vec3 c=mix(vec3(1.,.75,.49),vec3(.135,.43,.74),smoothstep(-.055,.42,r.y));
      c=mix(c,vec3(1.,.9,.77),w*smoothstep(.016,.16,r.y));
      c+=vec3(1.,.61,.22)*(.36*pow(v,7.)+1.18*pow(v,141.));
      c+=vec3(1.,.92,.76)*(2.7*smoothstep(.99973,.99988,v)+.57*pow(v,1450.));
      // Match the glowing haze over the far trees, so gaps between the leaves don't show as blue holes.
      c=mix(c,forestHaze(v),canopy*(1.-.5*smoothstep(.3,.9,r.y)));
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = 5;
  if (!custom) scene.add(sky);
  const fill = scene.children.find((o) => o.isHemisphereLight);
  fill.color.copy(blue);
  fill.groundColor.set(0xe1b085);
  sun.color.copy(amber);
  Object.assign(sun.shadow.camera, { left: -39, right: 39, top: 34, bottom: -34, near: 1, far: 186 });
  sun.shadow.radius = 1.85;
  if (tv) {
    // The leaves are drawn again from the sun every 12 m, which holds up a frame.
    // A smaller map takes about half as long. Keep the edges as soft as before.
    sun.shadow.mapSize.setScalar(1536);
    sun.shadow.radius = 1.4;
  }
  sun.shadow.normalBias = 0.028;
  sun.shadow.bias = -0.000095;
  const mist = new T.Color(0x839f94),
    clear = new T.Color(0xffddb5);
  scene.fog = new T.FogExp2(clear, 0.009);
  let last = -500;
  return {
    light,
    canopy,
    update(c) {
      if (!custom) {
        const m = metres(c.s),
          f = forest(m);
        canopy.value = f;
        fill.intensity = 1.63 - 0.65 * f;
        sun.intensity = 3.68 + 2.46 * f;
        sky.position.set(c.x, c.y, -c.s);
        scene.fog.color.copy(clear).lerp(mist, f);
        scene.fog.density = 0.0076 + 0.0165 * f + 0.0065 * (1 - ramp(22, 62, m));
      }
      if (Math.abs(c.s - last) > 12 || Math.abs(c.x - sun.target.position.x) > 14) {
        last = c.s;
        sun.target.position.set(c.x, c.y, -c.s - 7);
        sun.position.copy(sun.target.position).addScaledVector(sunward, 88);
        sun.shadow.needsUpdate = true;
      }
    },
  };
}
