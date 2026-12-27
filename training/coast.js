import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import * as T from 'three';
import { centre, height, shore } from './route.js';
import { sandstoneMap } from '../crossing/sandstoneView.js';
import { vegetation } from './vegetation.js';

export function coast(scene, obstacles) {
  const clock = { value: 0 },
    grain = { value: sandstoneMap() };
  const sea = new T.PlaneGeometry(168, 162, 220, 226).rotateX(-Math.PI / 2).translate(-78, 0, -16);
  const pos = sea.attributes.position;
  const depth = new T.Float32BufferAttribute(
    Float32Array.from({ length: pos.count }, (_, i) => -height(pos.getX(i), -pos.getZ(i))),
    1,
  );
  sea.setAttribute('deep', depth);
  const water = new T.Mesh(
    sea,
    new T.ShaderMaterial({
      uniforms: { clock, grain, ...wheelUniforms() },
      transparent: true,
      vertexShader: `${tyreWater}
   varying float swell; attribute float deep;uniform float clock;varying float d;varying vec3 p;
   void main(){d=deep;p=position;p.y=.075*sin(clock*1.55-p.x*1.67+sin(p.z*.6)*.49)+.024*sin(p.x*2.6+p.z*1.7-clock);
   swell=tyreWash(p.xz,d); p.y+=.08*swell;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `${tyreFoam}
uniform float clock;uniform sampler2D grain;varying float swell;varying vec3 p;varying float d;
   void main(){
    if(insideCabin(p)) discard;
    vec2 uv=p.xz;vec3 a=texture2D(grain,uv*.093+vec2(-clock*.041,.016*clock)).rgb-.5;
    vec3 b=texture2D(grain,uv*.37+a.xy*.09+vec2(-clock*.09,0.)).rgb-.5;
    float ripple=a.r+.43*b.b+.6*a.g;
    float depth=d+p.y;
    vec3 water=mix(vec3(.095,.62,.59),vec3(.012,.218,.39),smoothstep(.04,1.55,depth+.16*ripple));
    water+=.12*ripple;
    float crest=sin(p.x*1.64-1.58*clock+.61*sin(.88*p.z)+1.9*ripple);
    float wash=1.-smoothstep(.0,.095,depth+.06*b.g);
    float froth=wash+.86*smoothstep(.61,1.,crest+1.18*b.r)*(1.-smoothstep(.18,.96,depth));
    vec3 eye=normalize(cameraPosition-p);
    float light=pow(max(0.,dot(reflect(-eye,normalize(vec3(ripple*.48,1.,b.g*.72))),normalize(vec3(-.71,.51,-.48)))),70.);
    water=mix(water,vec3(.9,.98,.93),clamp(froth+.22*b.b+wakeFoam(swell,p.xz,d,clock,clamp(b.g*3.,-1.,1.)),0.,1.))+light*.84;
    #ifndef MIST
    water=mix(water,vec3(.61,.78,.81),smoothstep(28.,105.,distance(cameraPosition,p)));
    #endif
    gl_FragColor=vec4(water,.71+.27*smoothstep(.0,.29,depth));
    #include <colorspace_fragment>
   }`,
    }),
  );
  water.renderOrder = 1;
  scene.add(water);
  vegetation(scene, obstacles, shore);
  const pools = [];
  for (const [s, y] of [
    [131, 5.073],
    [222, 5.035],
  ]) {
    const g = new T.PlaneGeometry(12, 23, 90, 174).rotateX(-Math.PI / 2).translate(centre(s), y, -s);
    const p = g.attributes.position;
    g.setAttribute(
      'deep',
      new T.Float32BufferAttribute(
        Float32Array.from({ length: p.count }, (_, i) => y - height(p.getX(i), -p.getZ(i))),
        1,
      ),
    );
    const m = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock, grain, ...wheelUniforms() },
      vertexShader: `${tyreWater}
      attribute float deep;
      varying vec3 w;
      varying float d,wash;
      void main(){
        w=position; d=deep;
        wash=tyreWash(w.xz,d);
        w.y+=.08*wash;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.);
      }`,
      fragmentShader: `${tyreFoam}
uniform float clock;uniform sampler2D grain;varying float wash;varying float d;varying vec3 w;
   void main(){
    if(d<0. || insideCabin(w)) discard;
    vec3 grainy=texture2D(grain,w.xz*.31+clock*.004).rgb-.5;
    float wv=.065*grainy.g+.16*wash;
    float fres=pow(1.-clamp(normalize(cameraPosition-w).y+wv,0.,1.),3.);
    vec3 tint=${s < 150 ? 'vec3(.18,.056,.017)' : 'vec3(.077,.036,.018)'};
    gl_FragColor=vec4(mix(tint*(.89+.68*grainy.r),vec3(.53,.59,.55),fres*(.45+.61*grainy.g)),.12+.83*smoothstep(.0,.043,d));
    gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.78,.63,.43),wakeFoam(wash,w.xz,d,clock,clamp(grainy.g*3.,-1.,1.)));
    #include <colorspace_fragment>
   }`,
    });
    pools.push({ m, y });
    scene.add(new T.Mesh(g, m));
  }
  return (t, c) => {
    clock.value = t;
    updateWheels(water.material.uniforms, c, 0, false);
    for (const { m, y } of pools) updateWheels(m.uniforms, c, y, false);
  };
}
