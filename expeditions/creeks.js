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
function bridge(scene, obstacles, barkMap) {
  const deck = logs(),
    rnd = stream(289);
  const mesh = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2),
    new T.MeshLambertMaterial({ map: barkMap() }),
    deck.length,
  );
  const m = new T.Matrix4();
  for (const [i, log] of deck.entries()) {
    const { x, y, s, w, h, d } = log;
    mesh.setMatrixAt(i, m.makeScale(w, h, d).setPosition(x, y, -s));
    mesh.setColorAt(i, new T.Color(0xb7926b).multiplyScalar(0.67 + rnd() * 0.55));
    obstacles.push(log);
  }
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const wood = new T.MeshLambertMaterial({ color: 0x73553b });
  for (const s of [636, 642, 647, 652, 658, 660]) {
    const cross = new T.Mesh(new T.BoxGeometry(4.26, 0.27, 0.34), wood);
    cross.position.set(route.line(s), -0.37, -s);
    cross.castShadow = true;
    scene.add(cross);
    for (const side of [-1, 1]) {
      const leg = new T.Mesh(new T.CylinderGeometry(0.14, 0.2, 4.05, 8), wood);
      leg.position.set(route.line(s) + side * 1.69, -2.42, -s);
      scene.add(leg);
    }
  }
}

function crossing(scene, c, clock) {
  const g = new T.PlaneGeometry(198, c.half * 2 + 14, 150, 52).rotateX(-Math.PI / 2);
  g.translate(0, c.level, -c.s);
  const p = g.attributes.position;
  const depth = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    depth[i] = Math.max(0, c.level - route.height(p.getX(i), -p.getZ(i)));
  }
  g.setAttribute('depthInCreek', new T.BufferAttribute(depth, 1));
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      clock,
      reflections: { value: null },
      grainMap: { value: grain() },
      speed: { value: c.flow },
      mud: { value: c.s === 389 ? 1 : 0 },
    },
    vertexShader: `attribute float depthInCreek; varying float deep; varying vec3 pt;
      void main(){ deep=depthInCreek;pt=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D grainMap;uniform samplerCube reflections; uniform float clock,speed,mud;varying float deep;varying vec3 pt;
      void main(){
        vec2 waves=pt.xz+texture2D(grainMap,pt.xz*.039).rg*1.25;
        vec2 f=waves*vec2(.115,.26);
        vec3 a=texture2D(grainMap,f+vec2(clock*speed*.088,clock*.012)).rgb;
        vec3 b=texture2D(grainMap,vec2(f.y+f.x,-f.x+f.y)*1.32+vec2(clock*speed*.23,-clock*.034)).rgb;
        vec3 v=normalize(cameraPosition-pt);
        vec3 n=normalize(vec3((a.g+b.r-1.)*.22,1.,(b.g+a.r-1.)*.21));
        float fresnel=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float glint=pow(max(dot(n,normalize(v+normalize(vec3(-.7,.9,.44)))),0.),180.);
        vec3 pool=mix(vec3(.085,.37,.33),vec3(.019,.093,.093),smoothstep(.28,1.32,deep));
        pool=mix(pool,vec3(.33,.185,.074),mud);
        vec3 r=reflect(-v,n);
        vec3 reflected=textureCube(reflections,r).rgb;
        reflected=mix(reflected,vec3(.47,.71,.87),.18);
        vec3 col=mix(pool,reflected,.12+.68*fresnel)+glint*.98;
        col+=vec3(.55)*smoothstep(.68,.87,a.b*.35+b.g*.65)*(1.-smoothstep(.23,.56,deep));
        float alpha=min(.96,.25+.26*deep+.43*mud+.53*fresnel+glint);
        gl_FragColor=vec4(col,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(g, mat);
  mesh.userData.creekReflection = mat.uniforms.reflections;
  mesh.name = 'Creek ' + c.s;
  scene.add(mesh);
  return mesh;
}

export function creekCountry(scene, obstacles, plants, barkMap) {
  const clock = { value: 0 },
    water = route.creeks.map((c) => crossing(scene, c, clock));
  bridge(scene, obstacles, barkMap);
  const first = scene.children.length;
  plants(scene, obstacles, (gum, rnd) => {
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
  };
}
