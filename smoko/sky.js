import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { cloud } from './route.js';

const { sin, cos, abs, PI } = Math;
// Where the sun sits in the picture. The light itself comes from higher up.
export const sunrise = new T.Vector3(0.5, 0.135, -0.86).normalize();
const vec = ({ x, y, z }) => `vec3(${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)})`;

// Mist fills the valley up to a level. Every ordinary material on this track
// works out how much of its line of sight runs through it, so trees and rock
// sink into the cloud from above and fade between the trunks from below.
export function valleyMist() {
  const C = T.ShaderChunk,
    L = cloud.toFixed(1);
  C.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying float mistHeight;\n#endif\n';
  C.fog_vertex +=
    '\n#ifdef USE_FOG\nmistHeight=dot(viewMatrix[1].xyz,mvPosition.xyz)+cameraPosition.y;\n#endif\n';
  C.fog_pars_fragment += '\n#ifdef USE_FOG\nvarying float mistHeight;\n#endif\n';
  C.fog_fragment += `
    #ifdef USE_FOG
      float mistEye=cameraPosition.y;
      float mistReach=clamp((${L}-min(mistEye,mistHeight))/max(abs(mistEye-mistHeight),.4),0.,1.);
      float mistEdge=(mistEye-${L}+3.)/4.5;
      float mistDepth=mix(.0072,.075,smoothstep(${L}-1.,${L}+9.,mistEye))+.016*exp(-mistEdge*mistEdge);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-mistDepth*mistReach*vFogDepth));
    #endif
  `;
}

const noise = `
  float hash(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
`;

function dome(uniforms) {
  const sky = new T.Mesh(
    new T.SphereGeometry(425, 44, 26),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms,
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
      fragmentShader: `varying vec3 dir; uniform float veil; uniform vec3 mist; ${noise}
        void main(){
          vec3 d=normalize(dir); float y=max(0.,d.y);
          vec3 s=${vec(sunrise)};
          float sun=max(0.,dot(d,s));
          float side=.5+.5*dot(normalize(d.xz),normalize(s.xz));
          // Gold where the sun comes up, rose and violet on the far side of the sky.
          vec3 low=mix(vec3(.72,.56,.68),vec3(1.,.62,.31),side*side);
          vec3 band=mix(vec3(.55,.55,.76),vec3(.95,.73,.6),side*side);
          vec3 c=mix(low,band,smoothstep(.0,.15,y));
          c=mix(c,vec3(.27,.47,.76),smoothstep(.1,.42,y));
          c=mix(c,vec3(.085,.24,.52),smoothstep(.36,1.,y));
          // Long, combed streaks of high cloud, lit pink from below.
          vec2 p=d.xz/(y+.16);
          p=mat2(.86,.5,-.5,.86)*p;
          vec2 q=vec2(p.x*.75,p.y*3.4)+.9*n(p*1.4);
          float streak=.5*n(q*1.7)+.27*n(q*vec2(3.1,5.3))+.15*n(q*vec2(6.,12.))+.08*n(q*vec2(11.,27.));
          float high=smoothstep(.5,.74,streak)*smoothstep(.05,.2,y)*(1.-.55*smoothstep(.45,.95,y));
          vec3 lit=mix(vec3(.93,.66,.68),vec3(1.,.8,.55),side);
          c=mix(c,mix(lit,vec3(.98,.92,.89),smoothstep(.25,.7,y)),high*.8);
          c+=vec3(1.,.56,.2)*(.2*pow(sun,7.)+.5*pow(sun,60.)+1.2*pow(sun,700.));
          c+=vec3(1.,.93,.78)*smoothstep(.99955,.99972,sun)*2.;
          // Inside the mist only a soft brightness shows where the sun is.
          vec3 glow=mist*(.93+.1*y)+vec3(.3,.2,.1)*(.55*pow(sun,5.)+.5*pow(sun,30.));
          gl_FragColor=vec4(mix(c,glow,veil),1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -3;
  sky.frustumCulled = false;
  return sky;
}

// Blue ranges standing out of the cloud, one behind the other, all the way round.
function ranges(uniforms) {
  const group = new T.Group();
  const layers = [
    [205, 26, 0x33485d, 0x6d7f70, 5.1],
    [265, 42, 0x465a78, 0x8b8d92, 1.7],
    [330, 58, 0x637396, 0xb09aa6, 3.4],
    [398, 72, 0x8b8fb2, 0xd9ab9f, 0.6],
  ];
  for (const [n, [radius, tall, dark, pale, phase]] of layers.entries()) {
    const across = 520,
      rows = 9,
      g = new T.PlaneGeometry(1, 1, across, rows),
      p = g.attributes.position,
      rgb = [],
      a0 = new T.Color(dark),
      a1 = new T.Color(pale),
      c = new T.Color();
    for (let i = 0; i < p.count; i++) {
      const k = i % (across + 1),
        a = (k / across) * 2 * PI,
        h = 1 - Math.floor(i / (across + 1)) / rows;
      // Whole numbers of waves, so the two ends of the ring meet.
      const crest =
        0.52 +
        0.2 * sin(3 * a + phase) +
        0.15 * sin(7 * a + 2 * phase) +
        0.1 * cos(13 * a - phase) +
        0.055 * sin(29 * a + phase * 3) +
        0.03 * cos(61 * a) +
        0.016 * sin(127 * a + phase);
      const spur = sin(34 * a + 5 * h + phase) + 0.6 * sin(71 * a - 7 * h);
      const r = radius + (1 - h) * -34 + 5 * spur * (1 - h);
      p.setXYZ(i, r * sin(a), cloud - 14 + (tall * crest + 14) * h ** 0.8, -r * cos(a));
      c.copy(a0)
        .lerp(a1, 0.26 + 0.17 * spur * (1 - 0.5 * h) + 0.12 * h)
        .multiplyScalar(1 + 0.05 * sin(150 * a + 23 * h));
      rgb.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    const mesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        transparent: true,
        vertexColors: true,
        uniforms,
        vertexShader:
          'varying vec3 tone,at;void main(){tone=color;at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}',
        fragmentShader: `varying vec3 tone,at; uniform float veil,clearAir,custom; uniform vec3 mist;
          void main(){
            vec3 d=normalize(at-cameraPosition);
            float sun=max(0.,dot(d,${vec(sunrise)}));
            vec3 haze=mix(vec3(.75,.62,.68),vec3(1.,.7,.44),pow(sun,3.));
            haze=mix(haze,mist,custom);
            vec3 c=mix(tone,haze,${(0.1 + 0.11 * n).toFixed(2)}+.5*(1.-smoothstep(${(cloud - 6).toFixed(1)},${(cloud + 20 + 7 * n).toFixed(1)},at.y)));
            c+=(1.-custom)*vec3(1.,.5,.18)*(.16*pow(sun,12.)+.4*pow(sun,90.));
            gl_FragColor=vec4(c,(1.-veil)*clearAir);
            #include <colorspace_fragment>
          }`,
      }),
    );
    mesh.renderOrder = -2 + (layers.length - n) * 0.1;
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

// The top of the cloud. The sheet follows the truck, but its billows stay put.
function sea(uniforms) {
  const rings = 84,
    turns = 150,
    g = new T.PlaneGeometry(1, 1, turns, rings),
    p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = ((i % (turns + 1)) / turns) * 2 * PI,
      t = Math.floor(i / (turns + 1)) / rings,
      r = 3 + 405 * t ** 2.1;
    p.setXYZ(i, r * sin(a), 0, r * cos(a));
  }
  const mesh = new T.Mesh(
    g,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      uniforms,
      vertexShader: `
        varying vec3 at; varying vec3 slope; uniform float clock;
        vec3 billow(vec2 p){
          // Height and its two slopes from a few crossing swells.
          vec3 o=vec3(0.);
          float t=clock*.05;
          vec2 k[6]; k[0]=vec2(.034,.021);k[1]=vec2(-.027,.046);k[2]=vec2(.071,-.038);
          k[3]=vec2(.052,.094);k[4]=vec2(-.137,.063);k[5]=vec2(.09,-.171);
          float h[6]; h[0]=1.7;h[1]=1.35;h[2]=.95;h[3]=.62;h[4]=.4;h[5]=.3;
          for(int i=0;i<6;i++){
            float f=dot(p,k[i])+t*(1.+.3*float(i))+1.7*float(i);
            o.x+=h[i]*sin(f+.7*sin(f)); o.yz+=h[i]*cos(f+.7*sin(f))*(1.+.7*cos(f))*k[i];
          }
          return o;
        }
        void main(){
          at=(modelMatrix*vec4(position,1.)).xyz;
          vec3 b=billow(at.xz);
          at.y+=b.x; slope=vec3(-b.y,1.,-b.z);
          gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);
        }`,
      fragmentShader: `
        varying vec3 at,slope; uniform float veil,clock,custom; uniform vec3 mist; uniform sampler2D grainMap;
        void main(){
          vec2 drift=vec2(clock*.12,-clock*.07);
          vec3 a=texture2D(grainMap,(at.xz+drift)*.011).rgb-.5;
          vec3 b=texture2D(grainMap,(at.xz-drift*.6)*.037+a.rg*.12).rgb-.5;
          float far=distance(at,cameraPosition);
          vec3 normal=normalize(slope+vec3(a.r*.9+b.r*.55,0.,a.g*.9+b.g*.55)*(1.-.6*smoothstep(90.,330.,far)));
          vec3 s=${vec(sunrise)};
          float light=clamp(dot(normal,normalize(vec3(s.x,.42,s.z)))*.95-.05,0.,1.);
          vec3 d=normalize(at-cameraPosition);
          float sun=max(0.,dot(d,s));
          vec3 c=mix(vec3(.5,.55,.72),vec3(1.,.83,.68),smoothstep(.12,.8,light));
          c+=vec3(1.,.55,.22)*(.1*pow(sun,3.)+.35*pow(sun,16.))*(.4+.6*light);
          c=mix(c,mix(vec3(.8,.66,.7),vec3(1.,.72,.46),pow(sun,2.)),.75*smoothstep(110.,400.,far));
          vec3 plain=mist*(.82+.22*light);
          c=mix(c,mix(plain,mist,smoothstep(60.,300.,far)),custom);
          gl_FragColor=vec4(c,(1.-veil)*smoothstep(4.,26.,far));
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.position.y = cloud - 8;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return mesh;
}

const valley = { mist: new T.Color(0xd3cbbb), density: 0.0085, sun: 3.7, sky: 2.9 };
const summit = { mist: new T.Color(0xeccdb4), density: 0.0032, sun: 4.9, sky: 2.05 };

export function dawn(scene, sun) {
  const custom = !!scene.userData.weather,
    fog = scene.userData.weather?.id === 'fog';
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  const uniforms = {
    veil: { value: 1 },
    clock: { value: 0 },
    custom: { value: custom ? 1 : 0 },
    clearAir: { value: 1 },
    mist: { value: scene.fog.color },
    grainMap: { value: grain() },
  };
  // With a chosen forecast the sky is already drawn. Hide it while the truck is in the mist.
  const shroud = new T.Mesh(
    new T.SphereGeometry(425, 24, 14),
    new T.MeshBasicMaterial({ side: T.BackSide, transparent: true, depthWrite: false, fog: false }),
  );
  shroud.material.color = scene.fog.color;
  shroud.renderOrder = -1.5;
  shroud.frustumCulled = false;
  scene.add(custom ? shroud : dome(uniforms));
  const hills = ranges(uniforms),
    top = sea(uniforms);
  scene.add(hills, top);
  hemi.color.setHex(0xcfdcf5);
  hemi.groundColor.setHex(0xd9a482);
  sun.color.setHex(0xffd3a0);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, bottom: -64, top: 64, near: 1, far: 340 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(2048);
  let last = -1000;
  return (t, c, height) => {
    const up = T.MathUtils.smoothstep(height, cloud + 0.5, cloud + 7);
    uniforms.clock.value = t;
    uniforms.veil.value = 1 - up;
    hills.visible = top.visible = up > 0.002;
    // Chosen fog has its own sky (crossing/mist.js).
    shroud.visible = up < 0.998 && !fog;
    shroud.material.opacity = 0.92 * (1 - up);
    shroud.position.set(c.x, height, -c.s);
    hills.position.set(c.x, 0, -c.s);
    top.position.set(c.x, cloud - 8, -c.s);
    if (custom) uniforms.clearAir.value = Math.exp(-((scene.fog.density * 88) ** 2));
    else {
      scene.fog.color.copy(valley.mist).lerp(summit.mist, up);
      scene.background.copy(scene.fog.color);
      scene.fog.density = valley.density + (summit.density - valley.density) * up;
      sun.intensity = valley.sun + (summit.sun - valley.sun) * up;
      hemi.intensity = valley.sky + (summit.sky - valley.sky) * up;
    }
    if (abs(c.s - last) > 27) {
      last = c.s;
      sun.target.position.set(c.x, c.y, -c.s - 9);
      sun.position.copy(sun.target.position).add(new T.Vector3(92, 104, -104));
      sun.shadow.needsUpdate = true;
    }
  };
}
