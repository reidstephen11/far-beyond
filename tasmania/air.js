import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { end, line, height, waterAt } from './route.js';
import { grain } from './grain.js';

// An overcast sky and wisps at track height share a single drifting noise tile.
// In the gullies the camera can go through the fog as well as look down on it.
export function atmosphere(scene, sun, sky, mistBanks, radius = 280) {
  const weather = scene.userData.weather;
  const storm = !weather || weather.id === 'storm';
  const clear = weather?.id === 'clear';
  const direct = weather ? sun.intensity : 2.23;
  const diffuse = weather ? sky.intensity : 2.23;
  const uniforms = {
    grain: { value: grain() },
    sunDirection: { value: new T.Vector3().subVectors(sun.position, sun.target.position).normalize() },
    brightness: { value: weather ? 1.44 - 0.68 * weather.rain : 1 },
    stormTime: { value: 0 },
    flash: { value: 0 },
    haze: { value: scene.fog.color },
    // How high the haze climbs. In fog, tall ranges must fade into the same grey as the sky behind them.
    ceiling: { value: radius > 280 ? (weather?.id === 'fog' ? 1.1 : 0.4) : 0.19 },
  };
  const dome = new T.Mesh(
    new T.SphereGeometry(radius, 24, 12),
    new T.ShaderMaterial({
      uniforms,
      defines: clear ? { CLEAR_DAY: 1 } : {},
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 ray;
  void main(){ray=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
   uniform sampler2D grain;
   uniform float stormTime, flash;
   uniform vec3 haze, sunDirection;
   uniform float brightness, ceiling;
   varying vec3 ray;
   void main(){
     vec3 dir=normalize(ray);
     #ifdef CLEAR_DAY
     float sun=max(0.,dot(dir,sunDirection));
     vec3 blue=mix(haze,vec3(.075,.32,.70),smoothstep(-.02,.6,dir.y));
     blue+=vec3(1.,.91,.76)*(.26*pow(sun,14.)+.64*pow(sun,132.)+2.1*smoothstep(.9997,.99983,sun));
     gl_FragColor=vec4(blue,1.);
     #else
     vec2 wind=vec2(-.0038,.0008)*stormTime;
     vec2 p=dir.xz*.21/(max(0.,dir.y)+.16);
     vec3 front=texture2D(grain,p+wind).rgb;
     vec3 scud=texture2D(grain,p*1.79+wind*2.08+.15).rgb;
     float light=smoothstep(.23,.83,.74*front.r+.24*scud.r+.13*(front.g-.5));
     vec3 overcast=mix(vec3(.096,.134,.168),vec3(.49,.56,.59),light);
     overcast*=1.-.27*smoothstep(.47,.74,scud.r+.12*(scud.g-.5));
     vec3 cloud=mix(haze,overcast*brightness,smoothstep(ceiling > 1. ? .3 : -.026,ceiling,dir.y));
     vec3 glow=vec3(.5,.62,.76)*flash*(.47+light*.68);
     gl_FragColor=vec4(cloud+glow,1.);
     #endif
     #include <colorspace_fragment>
   }`,
    }),
  );
  // Draw after the opaque forest to shade only the gaps between branches.
  dome.renderOrder = 5;
  dome.frustumCulled = false;
  scene.add(dome);
  const geo = new T.InstancedBufferGeometry(),
    quad = new T.PlaneGeometry(1, 1);
  geo.setIndex(quad.index);
  geo.setAttribute('position', quad.attributes.position);
  const banks = [],
    rand = stream(9142);
  if (mistBanks) {
    if (weather.rain || weather.id === 'fog') mistBanks(banks, rand);
  } else
    for (let s = -40; s < end + 52; s += 6.5) {
      const x = line(s) + (rand() - 0.5) * 34;
      const y = Math.max(height(x, s), waterAt(x, s) ?? -80);
      banks.push(x, y + 1.8 + rand() * 3.5, -s, rand());
    }
  const anchors = new T.InstancedBufferAttribute(new Float32Array(banks), 4);
  geo.setAttribute('bank', anchors);
  geo.instanceCount = anchors.count;
  const mist = new T.Mesh(
    geo,
    new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
     uniform float stormTime;
     attribute vec4 bank;
     varying vec2 local, sampleAt;
     varying float intensity;
     void main(){
       vec4 centre=viewMatrix*vec4(bank.xyz,1.);
       float d=length(centre.xyz);
       intensity=smoothstep(8.,23.,d)*(1.-smoothstep(43.,75.,d));
       local=position.xy*2.;
       centre.x+=position.x*(19.+bank.w*15.);
       centre.y+=position.y*(6.+bank.w*4.);
       sampleAt=vec2(position.x*.74,position.y*.37)+bank.w*7.-vec2(.034,.003)*stormTime;
       gl_Position=intensity>0.?projectionMatrix*centre:vec4(2.,2.,2.,1.);
     }`,
      fragmentShader: `
     uniform sampler2D grain;
     uniform vec3 haze;
     uniform float flash;
     varying vec2 local, sampleAt;
     varying float intensity;
     void main(){
       vec3 n=texture2D(grain,sampleAt).rgb;
       float cover=smoothstep(.28,.77,n.r+.24*(n.g-.5));
       float fade=max(0.,1.-dot(local,local));
       gl_FragColor=vec4(haze*1.18+vec3(.31,.42,.54)*flash,cover*fade*fade*intensity*.39);
       #include <colorspace_fragment>
     }`,
    }),
  );
  mist.frustumCulled = false;
  // The mist sits beyond the immediate spray and behind the rain.
  mist.renderOrder = -1;
  if (banks.length) scene.add(mist);
  const normal = scene.fog.color.clone(),
    reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return (t, c) => {
    dome.position.set(c.x, c.y, -c.s);
    // One soft flash, visible before the delayed thunder. No rapid flicker.
    const delta = c.time - (c.thunder ?? 6) + 1.12;
    const flash = storm ? (reduced ? 0.1 : 1) * Math.exp((-delta * delta) / (delta < 0 ? 0.009 : 0.09)) : 0;
    if (clear) uniforms.sunDirection.value.subVectors(sun.position, sun.target.position).normalize();
    uniforms.stormTime.value = t;
    uniforms.flash.value = flash;
    scene.fog.color.copy(normal).multiplyScalar(1 + 0.32 * flash);
    scene.background.copy(scene.fog.color);
    sun.intensity = direct + flash * 1.82;
    sky.intensity = diffuse + flash * 1.23;
  };
}
