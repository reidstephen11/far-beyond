import * as T from 'three';
import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import { grain } from '../tasmania/grain.js';
import { waterAt, holes, pool, soak, bogs, creekLine, upstream } from './terrain.js';
import { place, splash, splashAt } from './circuit.js';
import { sunward } from './sky.js';

const { floor, ceil, hypot } = Math;
/** Still pools in the creek, the wade in the gorge and the holes in the black soil. */
export function water(scene, land, sun) {
  const uniforms = {
    ...wheelUniforms(),
    time: { value: 0 },
    grit: { value: grain() },
    sky: { value: null },
    lightDepth: { value: null },
    sunSpace: { value: sun.shadow.matrix },
    sunward: { value: sunward },
  };
  const make = (mud) =>
    new T.ShaderMaterial({
      uniforms: { ...uniforms, mud: { value: mud } },
      transparent: true,
      depthWrite: false,
      vertexShader: `${tyreWater}
      attribute float depth; varying vec3 w; varying float d, wash;
      void main(){
        w=(modelMatrix*vec4(position,1.)).xyz; d=depth; wash=tyreWash(w.xz,d); w.y+=.08*wash;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
      fragmentShader: `${tyreFoam}
      uniform sampler2D grit; uniform samplerCube sky; uniform highp sampler2DShadow lightDepth;
      uniform mat4 sunSpace; uniform vec3 sunward; uniform float time, mud;
      varying vec3 w; varying float d, wash;
      void main(){
        if(insideCabin(w)) discard;
        vec2 p=w.xz;
        vec3 a=texture2D(grit,p*.21+vec2(.013,.009)*time).rgb;
        vec3 b=texture2D(grit,p*.47-vec2(.017,.011)*time+a.rg*.06).rgb;
        vec2 chop=(a.gb-.5)*.5+(b.gb-.5)*.6;
        float foam=wakeFoam(wash,p,d,time,clamp((chop.x+chop.y)*2.,-1.,1.));
        vec3 v=normalize(cameraPosition-w);
        vec3 n=normalize(vec3(chop.x*.085+wash*chop.y*.5,1.,chop.y*.085+wash*chop.x*.5));
        vec3 r=reflect(-v,n); r.y=abs(r.y);
        vec3 mirror=textureCube(sky,r).rgb;
        float facing=max(0.,dot(v,n));
        float fresnel=.03+.97*pow(1.-facing,mix(4.2,3.2,mud));
        vec3 sc=(sunSpace*vec4(w,1.)).xyz;
        float lit=texture(lightDepth,sc-vec3(0.,0.,.0006));
        float deep=1.-exp(-d*mix(2.6,9.,mud));
        // Tannin-stained creek water, or thin brown mud.
        vec3 bed=mix(mix(vec3(.30,.20,.10),vec3(.045,.050,.032),deep),vec3(.13,.085,.056),mud);
        bed*=mix(.42,1.,lit);
        vec3 c=mix(bed,mirror,clamp(fresnel*.93,0.,1.));
        float gleam=max(0.,dot(r,sunward));
        c+=vec3(1.,.78,.5)*lit*(.18*pow(gleam,30.)+1.6*pow(gleam,420.));
        c=mix(c,mix(vec3(.88,.85,.78),vec3(.36,.25,.17),mud)*mix(.55,1.,lit),clamp(foam*.8,0.,.85));
        float edge=smoothstep(.0,.05,d);
        // A thin wet rim where the water meets the bank.
        float alpha=edge*clamp(mix(.30,.86,mud)+deep*.62+fresnel*.55+foam*.4,0.,.985);
        gl_FragColor=vec4(c,alpha);
        #include <colorspace_fragment>
      }`,
    });
  const clear = make(0),
    brown = make(1);
  const reflections = { value: null };
  Object.defineProperty(reflections, 'value', {
    set(v) {
      clear.uniforms.sky.value = brown.uniforms.sky.value = v;
    },
    get: () => clear.uniforms.sky.value,
  });
  function sheet(level, x0, x1, s0, s1, step, material) {
    const cols = ceil((x1 - x0) / step),
      rows = ceil((s1 - s0) / step);
    const id = new Int32Array((cols + 1) * (rows + 1)).fill(-1),
      p = [],
      depth = [],
      index = [];
    const deep = new Float32Array((cols + 1) * (rows + 1));
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const x = x0 + i * step,
          s = s0 + j * step;
        deep[j * (cols + 1) + i] = waterAt(x, s) === level ? level - land.height(x, s) : -1;
      }
    const vertex = (i, j) => {
      const k = j * (cols + 1) + i;
      if (id[k] < 0) {
        id[k] = p.length / 3;
        p.push(x0 + i * step, level, -(s0 + j * step));
        depth.push(Math.max(-0.2, deep[k]));
      }
      return id[k];
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const k = j * (cols + 1) + i;
        if (Math.max(deep[k], deep[k + 1], deep[k + cols + 1], deep[k + cols + 2]) <= 0) continue;
        const [a, b, c, d] = [vertex(i, j), vertex(i + 1, j), vertex(i, j + 1), vertex(i + 1, j + 1)];
        index.push(a, b, c, b, d, c);
      }
    if (!index.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('depth', new T.Float32BufferAttribute(depth, 1));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, material);
    mesh.name = 'station water';
    mesh.userData.creekReflection = reflections;
    mesh.renderOrder = 2;
    mesh.onBeforeRender = () => {
      material.uniforms.lightDepth.value = sun.shadow.map?.depthTexture ?? null;
    };
    scene.add(mesh);
  }
  for (const h of holes)
    sheet(h.level, h.x - h.a * 1.5, h.x + h.a * 1.5, h.s - h.a * 1.5, h.s + h.a * 1.5, 0.3, clear);
  const wade = creekLine.filter((p) => {
    const q = upstream(p.x, p.s);
    return q > pool.from - 6 && q < pool.to + 3;
  });
  const xs = wade.map((p) => p.x),
    ss = wade.map((p) => p.s);
  sheet(
    pool.level,
    Math.min(...xs) - 5,
    Math.max(...xs) + 5,
    Math.min(...ss) - 5,
    Math.max(...ss) + 5,
    0.3,
    clear,
  );
  const [cx, cs] = soak.frame.at(27, 0),
    r = Math.max(...bogs.map(([u, v]) => hypot(u - 27, v))) + 7;
  sheet(soak.level - 0.17, floor(cx - r), ceil(cx + r), floor(cs - r), ceil(cs + r), 0.26, brown);
  const dip = place(splash);
  sheet(splashAt(dip.x, dip.s), dip.x - 17, dip.x + 17, dip.s - 17, dip.s + 17, 0.3, brown);
  return (time, c) => {
    uniforms.time.value = time;
    updateWheels(clear.uniforms, c, null, false);
  };
}
