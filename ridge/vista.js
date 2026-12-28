import { farLand } from '../crossing/farLand.js';
import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import { grain } from '../tasmania/grain.js';
import { lightRidge } from './light.js';
import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { profile } from './route.js';
import { ground, road } from '../crossing/drive.js';
import { hut } from './hut.js';
const { sin, cos, abs } = Math;
export function evening(scene) {
  if (scene.userData.weather) return;
  const sky = new T.Mesh(
    new T.SphereGeometry(400, 42, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir; void main(){dir=position; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); }`,
      fragmentShader: `varying vec3 dir;
 float hash(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
 vec3 d=normalize(dir);float y=max(0.,d.y);
 float sun=max(0.,dot(d,normalize(vec3(.48,.112,-1.))));
 vec3 base=mix(vec3(1.,.49,.23),vec3(.16,.42,.74),smoothstep(.01,.49,y));
 base=mix(base,vec3(.036,.17,.42),smoothstep(.32,1.,y));
 vec2 p=3.*d.xz/(y+.09);p.y*=1.73;
 float q=.51*n(p)+.24*n(p*2.43)+.15*n(p*5.1)+.07*n(p*11.7)+.03*n(p*22.);
 float cloud=smoothstep(.44,.70,q)*smoothstep(.015,.15,y);
 vec3 edge=mix(vec3(1.,.85,.61),vec3(.59,.56,.55),smoothstep(.49,.77,q));
 base=mix(base,edge,cloud*.92);
 base+=vec3(1.,.53,.16)*(.17*pow(sun,8.)+.57*pow(sun,65.)+1.5*pow(sun,900.));
 base+=vec3(1.,.95,.83)*smoothstep(.99970,.99979,sun)*2.;
 gl_FragColor=vec4(base,1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.frustumCulled = false;
  scene.add(sky);
}
const riverX = (u) => 28 + 0.23 * u + 13 * sin(0.122 * u + 0.85) + 4 * cos(0.19 * u);
function valley(scene) {
  const rnd = stream(9237);
  // Two wraps of blue escarpment, a closer saddle and a sinuous river below.
  for (let k = 0; k < 4; k++) {
    const g = new T.PlaneGeometry(1, 1, 660, 34),
      p = g.attributes.position,
      colors = [];
    const dark = new T.Color([0x22493f, 0x36565b, 0x536480, 0x977b88][k]),
      pale = new T.Color([0x8d9850, 0x87936a, 0xbb9385, 0xea9964][k]);
    for (let i = 0; i < p.count; i++) {
      const a = ((i % 661) / 660) * 4.8 - 2.36,
        h = 1 - Math.floor(i / 661) / 34;
      const w =
        sin(7 * a + k * 2.7) +
        0.43 * cos(16 * a + k) +
        0.24 * sin(31 * a) +
        0.16 * sin(55 * a + k) +
        0.07 * cos(130 * a);
      const radius =
        72 + 56 * k + 62 * h + 11 * sin(5 * a + 2 * k) + 5 * w + 4 * sin(23 * a + h * 7) + 1.8 * rnd();
      const peak =
        25 + 23 * k + (7 + k) * w + 1.98 * rnd() - (k < 2 ? 69 : 31) * Math.exp(-((a - 0.49) ** 2) / 0.068);
      const y =
        -26 +
        (peak + 26) * h +
        sin(h * 3.14) * (5 * sin(a * 26 + 12 * h) + 4 * cos(12 * a - 6 * h) + 3 * sin(78 * a - 17 * h));
      // Sink the open ends of each distant ridge behind the treeline.
      const drop = 125 * T.MathUtils.smoothstep(abs(a), 1.67, 2.4);
      p.setXYZ(i, radius * sin(a), y - drop, -419 - radius * cos(a));
      const c = dark
        .clone()
        .lerp(
          pale,
          0.18 +
            0.14 * cos(14 * a + 9 * h) +
            0.08 * sin(41 * a + 23 * h) +
            0.18 * rnd() +
            0.07 * cos(121 * a - 34 * h),
        )
        .lerp(new T.Color(0xeac699), 0.37 * (1 - h));
      colors.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    const m = new T.Mesh(
      g,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: !!scene.userData.weather }),
    );
    m.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 peak;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npeak=position;');
      shader.fragmentShader =
        'varying vec3 peak;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
    float dist=distance(peak,cameraPosition);
    vec3 sight=normalize(peak-cameraPosition);
    float rim=max(0.,dot(sight,normalize(vec3(.48,.112,-1.))));
    float backlight=pow(rim,19.)*.27+pow(rim,116.)*.35+pow(rim,501.)*.55;
    vec3 l=normalize(cross(dFdx(peak),dFdy(peak)));
    float facet=dot(l,normalize(vec3(.57,.53,-.73)));
    float tex=fract(sin(dot(floor(peak*1.38),vec3(4.1,13.2,9.3)))*1455.);
    float ridge=mix(facet,.28,.5)+.22*tex;
    diffuseColor.rgb*=1.+(ridge-.25)*.61*(1.-smoothstep(90.,330.,dist));
    diffuseColor.rgb+=vec3(1.,.49,.125)*backlight*smoothstep(76.,298.,dist);
    diffuseColor.rgb+=vec3(.043,.047,.057)*(1.-smoothstep(-.44,.07,sight.y));
   `,
        );
    };
    scene.add(...farLand(m, 10));
  }
  const g = new T.PlaneGeometry(520, 470, 390, 350).rotateX(-Math.PI / 2).translate(55, 0, -456),
    p = g.attributes.position,
    cols = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      s = -p.getZ(i),
      u = s - 420;
    const d = abs(x - riverX(u));
    const m = 0.59 * sin(x * 0.12 + s * 0.08) + 0.28 * cos(s * 0.32 - x * 0.24) + 0.26 * rnd();
    const k = T.MathUtils.smoothstep(d, 5.1, 14);
    p.setY(
      i,
      -16 +
        T.MathUtils.smoothstep(s, 411, 443) *
          (17.1 + Math.min(1, Math.max(0, u / 26)) * (1.8 + m * 3.6) * k + 1.5 * rnd() * k),
    );
    const c = new T.Color(0x294c3c)
      .lerp(new T.Color(0xb4ac53), 0.24 + 0.21 * m + 0.14 * rnd())
      .lerp(new T.Color(0xd4b681), 0.22);
    cols.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  const floor = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, fog: !!scene.userData.weather }));
  scene.add(...farLand(floor, 8, 7));
  const trees = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ fog: true }),
    4600,
  );
  const o = new T.Object3D();
  trees.count = 0;
  for (let j = 0; j < 4600; j++) {
    const s = 436 + rnd() * 122,
      x = -53 + rnd() * 185,
      u = s - 420;
    const d = abs(x - riverX(u));
    if (d < 7.85) continue;
    const a = 1.12 + 1.81 * rnd();
    o.position.set(x, 2 + a * (0.56 + 0.42 * sin(0.07 * x + s * 0.21)) + rnd() * 1.6, -s);
    o.scale.set(a, a * (0.77 + 0.28 * sin(x)), a * (0.92 + 0.22 * cos(s)));
    o.rotation.y = rnd() * 3.14;
    o.updateMatrix();
    trees.setMatrixAt(trees.count, o.matrix);
    trees.setColorAt(trees.count++, new T.Color(0x3a5840).lerp(new T.Color(0x717043), rnd() * 0.48));
  }
  // Break the distant crowns into small leaf clusters. Bake variation into
  // the one shared crown and let every instance turn it a different way.
  const crown = trees.geometry.attributes.position;
  for (let i = 0; i < crown.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(crown, i);
    v.multiplyScalar(
      1 + 0.19 * sin(9 * v.x + 6 * v.y) * cos(8 * v.z - 3 * v.y) + 0.08 * cos(17 * v.x + 4 * v.z),
    );
    crown.setXYZ(i, v.x, v.y, v.z);
  }
  trees.material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 branchPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nbranchPoint=(instanceMatrix*vec4(position,1.)).xyz;',
      );
    shader.fragmentShader =
      'varying vec3 branchPoint;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
     vec3 a=branchPoint;
     float leaf=sin(15.*a.x+6.*a.y)*cos(14.*a.z+8.*a.x);
     float bush=sin(4.*a.x+a.y)*sin(7.*a.z+3.*a.y);
     diffuseColor.rgb*=max(.35,1.+.34*leaf+.37*bush+.19*sin(2.*a.z+a.y));
    `,
        )
        .replace(
          '#include <fog_fragment>',
          `#ifdef MIST
     #include <fog_fragment>
     #else
     gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.82,.76,.61),smoothstep(19.,183.,distance(cameraPosition,branchPoint))*.73);
     #endif`,
        );
  };
  scene.add(trees);
  const river = new T.PlaneGeometry(1, 1, 14, 290).rotateX(-Math.PI / 2),
    r = river.attributes.position;
  for (let i = 0; i < r.count; i++) {
    const u = 191 - Math.floor(i / 15) * 0.69;
    r.setXYZ(i, riverX(u) + ((i % 15) - 7) * (0.82 + 0.13 * cos(u * 0.29)), 2.1, -420 - u);
  }
  const time = { value: 0 };
  scene.add(
    new T.Mesh(
      river,
      new T.ShaderMaterial({
        userData: { outdoors: true },
        uniforms: { time },
        vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `uniform float time;varying vec3 p;void main(){
 vec3 v=normalize(p-cameraPosition);
 float d=abs(v.x+.48*v.z);
 float q=sin(33.*p.z+2.*sin(p.x*7.+time)+time)*sin(25.*p.x+p.z*19.-time);
 vec3 col=mix(vec3(.16,.31,.36),vec3(1.,.56,.14)*(1.04+q*.41),1.-smoothstep(.06,.41,d));
 col+=vec3(1.,.94,.65)*smoothstep(.6,.83,q)*(1.-smoothstep(.02,.25,d));
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
 }`,
      }),
    ),
  );
  const tuft = new T.InstancedMesh(new T.ConeGeometry(1, 1, 4), new T.MeshLambertMaterial(), 2300);
  tuft.material.name = 'grass';
  tuft.count = 0;
  for (let i = 0; i < 260; i++) {
    const s = 406 + rnd() * 22,
      x = road(s) + 2.18 + 2.4 * rnd() + sin(s * 1.2) * 0.42,
      y = ground(x, s);
    for (let j = 0; j < 8; j++) {
      const h = 0.09 + rnd() ** 2 * 0.56;
      o.position.set(x + (rnd() - 0.5) * 0.28, y + 0.28 * h, -s + rnd() * 0.17);
      o.scale.set(0.047, h, 0.035);
      o.rotation.set(rnd() - 0.5, 6 * rnd(), rnd() * 1.66 - 0.83);
      o.updateMatrix();
      tuft.setMatrixAt(tuft.count, o.matrix);
      tuft.setColorAt(tuft.count++, new T.Color([0xcda441, 0xa69b32, 0x919032, 0x988444, 0x8c782a][i % 5]));
    }
  }
  tuft.receiveShadow = true;
  scene.add(tuft);
  return time;
}
export function vista(scene, sun, flow, obstacles) {
  scene.fog.color.setHex(0xf0d9ba);
  scene.fog.density = 0.008;
  lightRidge(scene, sun);
  evening(scene);
  const time = valley(scene);
  hut(scene, obstacles);
  const pool = new T.PlaneGeometry(13, 29, 112, 220)
    .rotateX(-Math.PI / 2)
    .translate(0, profile(152) - 0.203, -152);
  const p = pool.attributes.position;
  pool.setAttribute(
    'deep',
    new T.Float32BufferAttribute(
      Float32Array.from({ length: p.count }, (_, i) => p.getY(i) - ground(p.getX(i), -p.getZ(i))),
      1,
    ),
  );
  const water = new T.ShaderMaterial({
    uniforms: { time, foamMap: { value: grain() }, ...wheelUniforms() },
    transparent: true,
    depthWrite: false,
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
uniform sampler2D foamMap;uniform float time;varying float wash;varying vec3 w;varying float d;
  void main(){
   if(insideCabin(w)) discard;
   float g=clamp((texture2D(foamMap,w.xz*.39+time*.023).g-.5)*3.,-1.,1.);
   float v=normalize(cameraPosition-w).y+.026*g+.16*wash;
   float f=pow(1.-clamp(v,0.,1.),3.);
   vec3 color=mix(vec3(.14,.053,.018),vec3(.53,.55,.51),f*(.62+.22*g));
   gl_FragColor=vec4(mix(color,vec3(.78,.63,.43),wakeFoam(wash,w.xz,d,time,g)),.88*smoothstep(.0,.057,d+.007*g));
   #include <colorspace_fragment>
  }`,
  });
  scene.add(new T.Mesh(pool, water));
  return (t, c) => {
    flow(t, c);
    time.value = t;
    updateWheels(water.uniforms, c, p.getY(0), false);
  };
}
