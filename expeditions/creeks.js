import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { expedition as route } from './route.js';
import { stream } from '../crossing/fracture.js';

const { abs, sin } = Math;
// Distinct runs of timber leave real holes. The top of every collider
// matches the crown of its log. There is no continuous road underneath.
export function logs() {
  const { from, to } = route.bridge,
    pieces = [];
  const centre = route.line(from);
  for (let k = -6; k <= 6; k++) {
    const x = centre + k * 0.304;
    const gap = k >= 2 ? [3, 5.5] : k <= -3 ? [13, 15.5] : abs(k) <= 1 ? [21, 23] : null;
    const ranges = gap
      ? [
          [from, from + gap[0]],
          [from + gap[1], to],
        ]
      : [[from, to]];
    for (const [lo, hi] of ranges) {
      for (let s = lo; s < hi; s += 7.2) {
        const d = Math.min(hi - s, 7.2);
        if (d < 0.001) break;
        pieces.push({
          wood: true,
          x,
          s: s + d / 2,
          y: -0.067 + 0.035 * sin(3.94 * k + 0.86 * s),
          w: 0.304,
          h: 0.308,
          d,
        });
      }
    }
  }
  return pieces;
}
// Each rail ends with its log. Put the crossbeams just inside the breaks
// so a tyre can still drop clean through every missing section of deck.
export function supports(deck, height) {
  const frame = deck.map(({ x, s, d }) => ({
    part: 'rail',
    wood: true,
    x,
    s,
    d,
    y: -0.295,
    w: 0.19,
    h: 0.254,
  }));
  const start = route.bridge.from;
  for (const offset of [2.68, 5.81, 12.69, 15.81, 20.7, 23.3]) {
    const s = start + offset,
      centre = route.line(s);
    frame.push({ part: 'beam', wood: true, x: centre, s, d: 0.37, y: -0.56, w: 4.37, h: 0.32 });
    for (const side of [-1, 1]) {
      const x = centre + side * 1.59;
      const bottom = height(x, s) - 0.36,
        top = -0.68;
      frame.push({
        part: 'pile',
        wood: true,
        x,
        s,
        d: 0.31,
        y: (bottom + top) / 2,
        w: 0.31,
        h: top - bottom,
      });
    }
  }
  return frame;
}

function bridge(scene, obstacles, barkMap, height) {
  const deck = logs(),
    frame = supports(deck, height),
    rnd = stream(289);
  const bark = barkMap();
  const m = new T.Matrix4();
  function timber(parts, geometry, colour) {
    const mesh = new T.InstancedMesh(geometry, new T.MeshLambertMaterial({ map: bark }), parts.length);
    for (const [i, part] of parts.entries()) {
      const { x, y, s, w, h, d } = part;
      mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, -s));
      mesh.setColorAt(i, new T.Color(colour).multiplyScalar(0.67 + rnd() * 0.55));
      obstacles.push(part);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
  timber(deck, new T.CylinderGeometry(0.5, 0.5, 1, 12).rotateX(Math.PI / 2), 0xb7926b);
  timber(frame, new T.BoxGeometry(), 0x78563e);
}

function crossing(scene, c, disturbance, height) {
  const g = new T.PlaneGeometry(106, c.half * 2 + 14, 202, 64).rotateX(-Math.PI / 2);
  g.translate(route.line(c.s), c.level, -c.s);
  const p = g.attributes.position;
  const depth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    depth[i] = Math.max(0, c.level - height(p.getX(i), -p.getZ(i)));
  }
  g.setAttribute('depthInCreek', new T.BufferAttribute(depth, 1));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      ...disturbance,
      reflections: { value: null },
      grainMap: { value: grain() },
      speed: { value: c.flow },
      mud: { value: c.s === 389 ? 1 : c.s === 155 ? 0.56 : 0 },
      brook: { value: c.s === 769 ? 1 : 0 },
    },
    vertexShader: `
      attribute float depthInCreek;
      uniform float clock;
      uniform vec4 hubs[6];
      uniform vec2 travel;
      varying float deep, wash;
      varying vec3 pt;
      void main(){
        deep=depthInCreek;
        pt=position;
        wash=0.;
        // The current breaks around stopped tyres too. Moving tyres push a
        // crest ahead of them and leave a widening wake behind.
        for(int i=0;i<6;i++){
          vec2 r=pt.xz-hubs[i].xy;
          if(hubs[i].z<=0. || dot(r,r)>25.) continue;
          float ahead=dot(r,travel);
          float side=abs(dot(r,vec2(-travel.y,travel.x)));
          float radius=length(r*vec2(.78,1.));
          float rings=sin(5.2*radius-clock*3.4)*max(0.,1.-radius/2.4);
          float ridge=ahead+.78*side-.74;
          float bow=exp(-ridge*ridge*3.8)*(1.-smoothstep(.45,1.8,side));
          float trail=side+.38*ahead;
          float wake=exp(-trail*trail*5.)*smoothstep(-4.5,-.5,ahead)*(1.-smoothstep(-.5,.1,ahead));
          wash+=hubs[i].z*(.16*rings+hubs[i].w*(bow+.46*wake));
        }
        wash=clamp(wash,-.25,1.)*smoothstep(.02,.22,deep);
        pt.y+=.22*wash;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader: `uniform sampler2D grainMap;uniform samplerCube reflections; uniform float clock,speed,mud,brook;varying float deep, wash;varying vec3 pt;
      void main(){
        vec2 waves=pt.xz+texture2D(grainMap,pt.xz*.039).rg*1.25;
        vec2 f=waves*vec2(.115,.26);
        vec3 a=texture2D(grainMap,f+vec2(clock*speed*.088,clock*.012)).rgb;
        vec3 b=texture2D(grainMap,vec2(f.y+f.x,-f.x+f.y)*1.32+vec2(clock*speed*.23,-clock*.034)).rgb;
        vec3 v=normalize(cameraPosition-pt);
        vec3 n=normalize(vec3((a.g+b.r-1.)*.22,1.,(b.g+a.r-1.)*.21));
        float fresnel=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float glint=pow(max(dot(n,normalize(v+normalize(vec3(-.7,.9,.44)))),0.),180.);
        float farWater=brook*smoothstep(6.,22.,distance(cameraPosition,pt));
        float depth=mix(deep,1.16,.86*farWater);
        float shade=smoothstep(.08,1.34,depth+.32*(a.r+b.b-1.));
        vec3 pool=mix(vec3(.078,.244,.192),vec3(.019,.093,.093),shade);
        pool=mix(pool,mix(vec3(.31,.174,.067),vec3(.081,.039,.018),shade),mud);
        vec3 r=reflect(-v,n);
        vec3 reflected=textureCube(reflections,r).rgb;
        reflected=mix(reflected,vec3(.47,.71,.87),.18);
        vec3 col=mix(pool,reflected,.12+.68*fresnel)+glint*.98;
        col+=vec3(.55)*smoothstep(.68,.87,a.b*.35+b.g*.65)*(1.-smoothstep(.23,.56,deep));
        float alpha=min(.98,.27+.24*depth+.36*mud+.49*fresnel+glint+.32*farWater);
        float foam=clamp(wash*(.68+.6*a.g+.45*b.b),0.,1.);
        col=mix(col,vec3(.82,.94,.91),foam);
        gl_FragColor=vec4(col,min(.99,alpha+.65*foam));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.userData.creekReflection = mat.uniforms.reflections;
  mesh.name = 'Creek ' + c.s;
  scene.add(mesh);
  return mesh;
}

export function creekCountry(scene, obstacles, plants, barkMap, height) {
  const clock = { value: 0 },
    hubs = Array.from({ length: 6 }, () => new T.Vector4()),
    travel = new T.Vector2(),
    disturbance = { clock, hubs: { value: hubs }, travel: { value: travel } },
    water = route.creeks.map((c) => crossing(scene, c, disturbance, height));
  bridge(scene, obstacles, barkMap, height);
  const first = scene.children.length;
  plants(scene, obstacles, (plant, rnd) => {
    const gum = (x, s, h) => plant(x, s, h, height(x, s));
    for (let k = 0; k < 2180; k++) {
      const s = rnd() * (route.end + 100) - 50,
        a = (rnd() - 0.5) * 113;
      const { wet, edge, bed } = route.section(s)(a);
      if (wet || edge < 2.45 || bed < 1.7) continue;
      gum(route.line(s) + a, s, 8.5 + 12 * rnd() + 3 * sin(s));
    }
    for (const c of route.creeks) {
      for (let i = 0; i < 62; i++) {
        const x = route.line(c.s) + (rnd() - 0.5) * 85,
          s = c.s + (i % 2 ? -1 : 1) * (c.half - 6 + 11 * rnd());
        const { wet, edge, bed } = route.section(s)(x - route.line(s));
        if (wet || edge < 2.6 || bed < 1) continue;
        gum(x, s, 7 + rnd() * 9);
      }
    }
    for (let s = 1; s < route.end; s += 7.4 + rnd() * 4.1) {
      for (const side of [-1, 1]) {
        const a = side * (4.28 + 1.26 * rnd()) + Math.max(0, route.fork(s) * side);
        const { wet, edge, bed } = route.section(s)(a);
        if (wet || edge < 1.3 || bed < 1.15) continue;
        gum(route.line(s) + a, s, 9 + rnd() * 7);
      }
    }
  });
  // A long course needs short tree batches so the camera can cull distant forest.
  const groups = [];
  for (const batch of scene.children.slice(first)) {
    const strips = new Map(),
      m = new T.Matrix4(),
      colour = new T.Color();
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, m);
      const slice = Math.floor(-m.elements[14] / 45);
      if (!strips.has(slice)) strips.set(slice, []);
      strips.get(slice).push(i);
    }
    for (const [slice, indices] of strips) {
      const mesh = new T.InstancedMesh(batch.geometry, batch.material, indices.length);
      indices.forEach((i, j) => {
        batch.getMatrixAt(i, m);
        batch.getColorAt(i, colour);
        mesh.setMatrixAt(j, m);
        mesh.setColorAt(j, colour);
      });
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
      groups.push({ mesh, s: (slice + 0.5) * 45 });
    }
    scene.remove(batch);
    batch.dispose();
  }
  return (t, c) => {
    clock.value = t;
    water.forEach((mesh, i) => (mesh.visible = abs(route.creeks[i].s - c.s) < 142));
    for (const item of groups) item.mesh.visible = abs(c.s - item.s) < 171;
    if (!c.tyres) return; // The landscape is drawn once before the vehicle exists.
    const dir = c.v < -0.1 ? -1 : 1;
    travel.set(dir * sin(c.yaw), -dir * Math.cos(c.yaw));
    const speed = Math.min(1, abs(c.v) * 0.42);
    c.tyres.forEach((w, i) => {
      const leading = dir > 0 ? i < 2 : i >= 2;
      const push = Math.min(1, speed + 0.2 * c.spin);
      hubs[i].set(w.x, -w.s, Math.min(1, w.depth * 6), push * (leading ? 1 : 0.52));
    });
    for (let i = 0; i < 2; i++) {
      const wheel = c.trailer?.wheels[i];
      const hub = hubs[i + 4];
      if (!wheel?.contact) hub.set(0, 0, 0, 0);
      else {
        const { x, y, z } = wheel.contactPoint;
        hub.set(x, z, Math.min(1, route.depth(x, -z, y) * 6), speed * 0.48);
      }
    }
  };
}
