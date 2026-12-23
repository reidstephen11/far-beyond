import * as T from 'three';
import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import { grain } from '../tasmania/grain.js';
import { channel, creeks, line } from './route.js';

// A cold, clear mountain river. The pale bed shows through the shallows and the
// holes go bottle green. White water breaks where it runs thin over the stones.
export function mountainRiver(scene, height) {
  const cols = 100,
    rows = 340,
    from = -52,
    to = 158;
  const g = new T.PlaneGeometry(1, 1, cols, rows),
    p = g.attributes.position,
    depth = new Float32Array(p.count),
    run = new Float32Array(p.count * 2);
  for (let j = 0, i = 0; j <= rows; j++) {
    const s = to + ((from - to) * j) / rows;
    // Centre the sheet on the river, wherever it goes.
    const start = channel(line(s), s),
      slant = channel(line(s) + 1, s) - start;
    for (let k = 0; k <= cols; k++, i++) {
      const across = ((k - cols / 2) / cols) * 23;
      const x = line(s) + (across - start) / slant;
      p.setXYZ(i, x, 0, -s);
      depth[i] = Math.max(0, -height(x, s));
      run[2 * i] = across;
      run[2 * i + 1] = s;
    }
  }
  g.setAttribute('deepness', new T.BufferAttribute(depth, 1));
  g.setAttribute('run', new T.BufferAttribute(run, 2));
  const uniforms = {
    ...wheelUniforms(),
    clock: { value: 0 },
    grainMap: { value: grain() },
    reflections: { value: null },
    glow: { value: scene.userData.weather ? 0.2 : 1 },
  };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: `
      attribute float deepness; attribute vec2 run;
      ${tyreWater}
      varying float deep, wash; varying vec3 pt; varying vec2 course;
      void main(){
        deep=deepness; course=run; pt=position;
        wash=tyreWash(pt.xz,deep);
        pt.y+=.08*wash;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader: `${tyreFoam}
      uniform sampler2D grainMap; uniform samplerCube reflections; uniform float clock,glow;
      varying float deep, wash; varying vec3 pt; varying vec2 course;
      void main(){
        if(deep<=.004||insideCabin(pt)) discard;
        // The current runs down the page, slower along the banks.
        vec2 q=vec2(course.x,course.y+clock*1.15);
        vec2 bend=texture2D(grainMap,q*vec2(.05,.031)).rg-.5;
        vec3 a=texture2D(grainMap,q*vec2(.21,.085)+bend*.32).rgb;
        vec3 b=texture2D(grainMap,vec2(course.x*.43-clock*.02,course.y*.19+clock*.33)+bend*.21).rgb;
        vec3 n=normalize(vec3((a.g+b.r-1.)*.34,1.,(a.b+b.g-1.)*.3));
        vec3 v=normalize(cameraPosition-pt);
        float fresnel=pow(1.-clamp(dot(n,v),0.,1.),4.);
        float d=deep+.16*(a.r-.5);
        vec3 pool=mix(vec3(.36,.37,.22),vec3(.055,.25,.19),smoothstep(.2,.7,d));
        pool=mix(pool,vec3(.012,.105,.095),smoothstep(.65,1.35,d));
        vec3 sky=mix(textureCube(reflections,reflect(-v,n)).rgb,vec3(.86,.8,.72),.24);
        vec3 col=mix(pool,sky,.08+.78*fresnel);
        float glint=pow(max(dot(n,normalize(v+normalize(vec3(.62,.42,-.78)))),0.),240.)*.7;
        col+=vec3(1.,.78,.5)*glint*glow;
        // Riffles stand still over the shallow bars while the water runs through them.
        float bar=1.-smoothstep(.16,.46,deep);
        float curl=a.b*.5+b.g*.5+.22*bend.x;
        float white=smoothstep(.6-.1*bar,.76-.08*bar,curl)*(.12+.88*bar)*smoothstep(.02,.09,deep);
        float foam=max(white*.85,wakeFoam(wash,pt.xz,deep,clock,clamp(3.*(a.g+b.b-1.),-1.,1.)));
        col=mix(col,vec3(.93,.94,.9),foam);
        float alpha=clamp(.2+.75*smoothstep(.05,1.,d)+.55*fresnel+.75*foam+glint,0.,.97);
        gl_FragColor=vec4(col,alpha*smoothstep(0.,.05,deep));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.name = 'mountain river';
  mesh.userData.creekReflection = uniforms.reflections;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return (t, c) => {
    mesh.visible = c.s < creeks[0].s + 230;
    uniforms.clock.value = t;
    updateWheels(uniforms, c);
  };
}
