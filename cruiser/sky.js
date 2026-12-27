import * as T from 'three';
import { stream } from '../crossing/fracture.js';
import { country, end, line } from './route.js';

const { sin, cos, abs, max, hypot } = Math;
/** Where the sun stands: mid-morning, high on the right. */
export const sunAt = new T.Vector3(0.56, 0.66, -0.5).normalize();
const vec = ({ x, y, z }) => `vec3(${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)})`;

function dome() {
  const sky = new T.Mesh(
    new T.SphereGeometry(425, 44, 26),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
      fragmentShader: `varying vec3 dir;
        float hash(vec2 p){vec3 v=fract(p.xyx*vec3(.1031,.1030,.0973));v+=dot(v,v.yzx+33.33);return fract((v.x+v.y)*v.z);}
        float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
        float puff(vec2 p){return .5*n(p)+.25*n(p*2.1+3.)+.13*n(p*4.3+7.)+.08*n(p*8.9)+.04*n(p*18.);}
        void main(){
          vec3 d=normalize(dir); float y=max(0.,d.y);
          float sun=max(0.,dot(d,${vec(sunAt)}));
          vec3 c=mix(vec3(.76,.86,.92),vec3(.32,.58,.86),smoothstep(0.,.3,y));
          c=mix(c,vec3(.09,.31,.68),smoothstep(.25,1.,y));
          // Fair-weather cumulus: flat grey bases with bright tops on the sunny side.
          vec2 p=d.xz/(y+.2)*1.35+vec2(3.1,8.7);
          float q=puff(p), lit=puff(p+${`vec2(${(sunAt.x * 0.14).toFixed(3)},${(sunAt.z * 0.14).toFixed(3)})`});
          float cloud=smoothstep(.53,.63,q)*smoothstep(.02,.13,y);
          vec3 white=mix(vec3(.72,.77,.84),vec3(1.,.99,.96),clamp(.55+5.*(q-lit),0.,1.));
          c=mix(c,white,cloud*.93);
          c+=vec3(1.,.93,.78)*(.12*pow(sun,8.)+.35*pow(sun,90.))+vec3(1.)*smoothstep(.9993,.9996,sun)*2.;
          gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }),
  );
  sky.renderOrder = -3;
  sky.frustumCulled = false;
  return sky;
}

// The forested hills beyond the track's own ground, one coarse sheet that dips out of sight beneath it.
function hills(scene) {
  const nx = 110,
    nz = 170,
    x0 = -520,
    x1 = 540,
    s0 = -400,
    s1 = end + 480;
  const g = new T.PlaneGeometry(1, 1, nx, nz),
    p = g.attributes.position,
    rgb = [],
    dark = new T.Color(0x3f5636),
    pale = new T.Color(0x7f8350),
    c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = x0 + ((x1 - x0) * (i % (nx + 1))) / nx,
      s = s1 - ((s1 - s0) * Math.floor(i / (nx + 1))) / nz;
    const near = T.MathUtils.smoothstep(abs(x - line(max(-60, Math.min(end + 62, s)))), 68, 92),
      past = max(-50 - s, s - end - 52, 0),
      under = 30 * (1 - max(near, T.MathUtils.smoothstep(past, 0, 14)));
    // Higher ranges stand further back.
    const away = max(0, hypot(x, s < 300 ? min0(s) : max(0, s - end)) - 150);
    const lift = 0.13 * away * (0.65 + 0.35 * sin(0.013 * x + 0.008 * s) + 0.2 * cos(0.031 * x - 0.02 * s));
    p.setXYZ(i, x, country(x, s) + lift - under - 0.6, -s);
    const m = 0.5 + 0.3 * sin(0.11 * x + 0.07 * s) + 0.3 * cos(0.23 * s - 0.17 * x);
    c.copy(dark)
      .lerp(pale, 0.55 * m)
      .multiplyScalar(0.92 + 0.12 * sin(1.7 * x + 2.9 * s));
    rgb.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  const mesh = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }));
  mesh.name = 'far hills';
  scene.add(mesh);
  // Tree tops soften the skyline and the slopes.
  const p2 = p.array,
    height = (x, s) => {
      const u = ((x - x0) / (x1 - x0)) * nx,
        v = ((s1 - s) / (s1 - s0)) * nz,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        at = (I, J) => p2[3 * (J * (nx + 1) + I) + 1];
      return (
        (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) +
        (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
      );
    };
  const rnd = stream(6151),
    crown = new T.IcosahedronGeometry(1, 1),
    q = crown.attributes.position,
    v = new T.Vector3();
  for (let i = 0; i < q.count; i++) {
    v.fromBufferAttribute(q, i);
    v.multiplyScalar(1 + 0.2 * sin(9 * v.x + 6 * v.y) * cos(8 * v.z - 3 * v.y));
    q.setXYZ(i, v.x, v.y, v.z);
  }
  crown.computeVertexNormals();
  const light = globalThis.tvConvoy || globalThis.matchMedia?.('(pointer: coarse)').matches,
    count = light ? 1800 : 5600,
    o = new T.Object3D(),
    patches = new Map();
  for (let i = 0; i < count; i++) {
    const s = -120 + (end + 330) * rnd(),
      side = rnd() < 0.5 ? -1 : 1,
      x = line(max(-60, Math.min(end + 62, s))) + side * (72 + 165 * rnd() ** 1.35);
    const r = 2.6 + 3 * rnd();
    // The far sheet dips beneath the track's own ground, so take whichever is on top.
    o.position.set(x, max(height(x, s), country(x, s)) + r * 0.7 + (abs(x) < 95 ? 0 : 1.5), -s);
    o.scale.set(r, r * (0.75 + 0.35 * rnd()), r);
    o.rotation.y = 6 * rnd();
    o.updateMatrix();
    const key = Math.floor(s / 110) * 2 + (side > 0 ? 1 : 0);
    if (!patches.has(key)) patches.set(key, []);
    patches.get(key).push([
      o.matrix.clone(),
      c
        .setHex([0x5a7046, 0x6d7c4b, 0x4c6340, 0x83874f][i % 4])
        .multiplyScalar(0.8 + 0.4 * rnd())
        .clone(),
    ]);
  }
  const material = new T.MeshLambertMaterial();
  for (const items of patches.values()) {
    const trees = new T.InstancedMesh(crown, material, items.length);
    items.forEach(([m, tint], i) => {
      trees.setMatrixAt(i, m);
      trees.setColorAt(i, tint);
    });
    trees.name = 'far trees';
    trees.computeBoundingSphere();
    scene.add(trees);
  }
}
const min0 = (s) => Math.min(0, s);

/** Clear winter light, the hills around the park and the shadows that follow the truck. */
export function openSky(scene, sun) {
  hills(scene);
  const custom = !!scene.userData.weather,
    hemi = scene.children.find((o) => o.isHemisphereLight);
  if (!custom) {
    scene.add(dome());
    sun.intensity = 4.3;
    hemi.intensity = 1.75;
  }
  hemi.color.setHex(0xcfe4ff);
  hemi.groundColor.setHex(0xd2a27c);
  sun.color.setHex(0xfff0d2);
  Object.assign(sun.shadow.camera, { left: -60, right: 60, bottom: -64, top: 64, near: 1, far: 340 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.setScalar(2048);
  let last = -1000;
  return (_, c) => {
    if (abs(c.s - last) <= 27) return;
    last = c.s;
    sun.target.position.set(c.x, c.y, -c.s - 9);
    sun.position.copy(sun.target.position).addScaledVector(sunAt, 170);
    sun.shadow.needsUpdate = true;
  };
}
