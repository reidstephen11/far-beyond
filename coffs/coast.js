import * as T from 'three';
import { base, line, end } from './route.js';
import { stream } from '../crossing/fracture.js';

// The sea and three overlapping headlands occupy the open arc beyond the last
// bend. Use the same low sun as the sky for the broken reflection.
export function coast(scene) {
  const rnd = stream(864),
    sea = base(end) - 23;
  const group = new T.Group();
  group.position.set(line(end), sea, -end);
  scene.add(group);
  const ocean = new T.Mesh(
    new T.RingGeometry(19, 362, 148, 4, 0, Math.PI).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      userData: { outdoors: true },
      side: T.DoubleSide,
      uniforms: {
        custom: { value: !!scene.userData.weather },
        horizon: { value: scene.fog.color },
        density: { value: scene.fog.density },
      },
      vertexShader: `varying vec3 v, eye;
      void main(){
        v=position;
        vec4 point=modelViewMatrix*vec4(position,1.);
        eye=point.xyz;
        gl_Position=projectionMatrix*point;
      }`,
      fragmentShader: `varying vec3 v, eye;
      uniform bool custom;
      uniform vec3 horizon;
      uniform float density;
      float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){
        float r=length(v.xz);
        vec2 cell=vec2(v.x*.36,v.z*2.8);
        float ripple=.65*hash(floor(cell))+.35*hash(floor(cell*.47));
        float sun=dot(normalize(v.xz),normalize(vec2(.48,-1.)));
        vec3 col=mix(vec3(.025,.23,.29),vec3(.54,.59,.64),smoothstep(34.,341.,r));
        if(custom){
          float d=length(eye)*density;
          col*=.86+.25*ripple;
          #ifndef MIST
          col=mix(col,horizon,1.-exp(-d*d));
          #endif
        }else{
          col=mix(col,vec3(.93,.55,.32),smoothstep(265.,365.,r)*.62);
          col*=.86+.25*ripple;
          col+=vec3(1.,.48,.16)*(.39*pow(max(0.,sun),19.)+2.3*smoothstep(.93,1.,sun-.11*ripple));
        }
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  group.add(ocean);
  function ridge(angle, span, radius, h, tone, lit) {
    const g = new T.PlaneGeometry(1, 1, 222, 10);
    const p = g.attributes.position,
      rgb = [];
    const dark = new T.Color(tone),
      light = new T.Color(lit);
    for (let i = 0; i < p.count; i++) {
      const t = (i % 223) / 222,
        v = 1 - Math.floor(i / 223) / 10;
      const a = angle + span * t;
      const ripple =
        Math.sin(a * 9) + 0.54 * Math.sin(21 * a) + 0.32 * Math.cos(43 * a) + 0.14 * Math.sin(a * 97);
      const crest = h * Math.sin(t * Math.PI) ** 0.64 * (0.82 + 0.14 * ripple) + rnd() * 0.64;
      const r = radius + (0.5 - v) * h * 1.8 + 4 * ripple + 1.5 * rnd();
      p.setXYZ(i, r * Math.sin(a), -1.45 + v * (crest + 1.45), -r * Math.cos(a));
      const c = dark.clone().lerp(light, 0.24 + 0.17 * Math.sin(17 * a + v * 3) + 0.35 * rnd() + 0.11 * v);
      rgb.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    group.add(
      new T.Mesh(
        g,
        new T.MeshBasicMaterial({ vertexColors: true, fog: !!scene.userData.weather, side: T.DoubleSide }),
      ),
    );
  }
  ridge(-1.62, 1.97, 227, 24, 0x738795, 0xbfaaa2);
  ridge(0.76, 1, 178, 15, 0x59697c, 0xa79c89);
  ridge(-1.54, 1.72, 138, 23, 0x3f626d, 0x86957e);
  ridge(0.96, 0.95, 93, 26, 0x39565b, 0x859764);
  ridge(-1.52, 1.52, 70, 23, 0x233f42, 0x688355);
  ridge(0.55, 0.078, 154, 4, 0x606873, 0x908980);
  ridge(0.65, 0.051, 162, 2.2, 0x616c71, 0x998878);
  group.visible = false;
  return (s) => {
    if (scene.userData.weather) {
      ocean.material.uniforms.horizon.value = scene.fog.color;
      ocean.material.uniforms.density.value = scene.fog.density;
    }
    group.visible = s > 284;
  };
}
