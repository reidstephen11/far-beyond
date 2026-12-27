import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import * as T from 'three';
import { grain } from '../tasmania/grain.js';
import { expedition as route } from './route.js';
import { drawBridge } from './logBridge.js';
import { stream } from '../crossing/fracture.js';

const { abs, sin, min, max } = Math;
/** Rows of logs across the deck: [metres right of centre, radius, height of the crown]. */
const rows = [
  [-1.9, 0.25, 0.11],
  [-1.43, 0.2, 0.07],
  [-1.07, 0.16, 0.1],
  [-0.36, 0.2, 0.075],
  [0.36, 0.2, 0.11],
  [1.08, 0.17, 0.08],
  [1.47, 0.2, 0.055],
  [1.91, 0.23, 0.12],
];
const holeAt = (a, t) => route.bridge.holes.some(([lo, hi, l, r]) => t > lo && t < hi && a > l && a < r);
/** How high the packed sand stands: level with the logs at the banks, lower over the gully. */
export function fillTop(s) {
  const { from, to } = route.bridge;
  return 0.05 - 0.045 * min(1, max(0, (min(s - from, to - s) - 1.5) / 2));
}

// Logs run along the track. Each solid piece is as wide as its log and level
// with its crown.
export function logs() {
  const { from, to } = route.bridge,
    centre = route.line(from);
  return rows.map(([a, r, crown], row) => ({
    part: 'log',
    wood: true,
    row,
    x: centre + a,
    s: (from + to) / 2,
    y: crown - r,
    w: r * 2,
    h: r * 2,
    d: to - from,
  }));
}

// Sand and sticks packed on a lower layer of logs. It has washed out of the slots.
export function packing() {
  const { from, to, half, holes } = route.bridge,
    centre = route.line(from);
  const cuts = [0, 1.5, 2.5, 3.5, to - from - 3.5, to - from - 2.5, to - from - 1.5, to - from];
  for (const [lo, hi] of holes) cuts.push(lo, hi);
  cuts.sort((a, b) => a - b);
  const pieces = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const [lo, hi] = [cuts[i], cuts[i + 1]];
    if (hi - lo < 0.01) continue;
    const mid = (lo + hi) / 2,
      open = holes.filter(([a, b]) => mid > a && mid < b).sort((a, b) => a[2] - b[2]);
    const edges = [-half, ...open.flatMap(([, , l, r]) => [l, r]), half];
    const lanes = [];
    for (let k = 0; k < edges.length; k += 2) lanes.push([edges[k], edges[k + 1]]);
    for (const [l, r] of lanes) {
      const top = fillTop(from + mid);
      pieces.push({
        part: 'fill',
        wood: true,
        x: centre + (l + r) / 2,
        s: from + mid,
        y: top - 0.17,
        w: r - l,
        h: 0.34,
        d: hi - lo,
      });
    }
  }
  return pieces;
}

/** A round pole between two points. Its solid shape is a box turned along it. */
function pole(part, a, b, r) {
  const from = new T.Vector3(a[0], a[1], -a[2]),
    to = new T.Vector3(b[0], b[1], -b[2]);
  const turn = new T.Quaternion().setFromUnitVectors(
    new T.Vector3(0, 0, -1),
    to.clone().sub(from).normalize(),
  );
  return {
    part,
    wood: true,
    x: (a[0] + b[0]) / 2,
    y: (a[1] + b[1]) / 2,
    s: (a[2] + b[2]) / 2,
    w: r * 1.8,
    h: r * 1.8,
    d: from.distanceTo(to),
    turn: { x: turn.x, y: turn.y, z: turn.z, w: turn.w },
    from,
    to,
    r,
  };
}

// Two rough trestles stand clear of the slots, so a tyre can still drop clean
// through. A big hollow log lies along the left edge. Others have rolled off.
export function supports(height) {
  const { from, to } = route.bridge,
    centre = route.line(from),
    frame = [];
  for (const [i, offset] of [2.35, 7.55].entries()) {
    const s = from + offset;
    frame.push(pole('beam', [centre - 2.25, -0.49, s], [centre + 2.2, -0.5, s], 0.18));
    for (const side of [-1, 1]) {
      const x = centre + side * (1.5 + 0.12 * i),
        foot = x + side * 0.22;
      frame.push(pole('pile', [foot, height(foot, s) - 0.4, s], [x, -0.6, s], 0.17));
    }
  }
  frame.push(pole('edge', [centre - 2.62, 0.05, from - 1.9], [centre - 2.5, 0.1, to + 0.4], 0.27));
  const lean = (x, s, y, foot, end, r) =>
    frame.push(
      pole('fallen', [centre + x, y, s], [centre + foot, height(centre + foot, end) + r * 0.6, end], r),
    );
  lean(-2.95, 653.8, -0.12, -3.5, 645.6, 0.19);
  lean(-3.3, 654.6, -0.35, -4.5, 647.5, 0.15);
  lean(-3.1, 641.4, -0.3, -4.1, 648.9, 0.17);
  lean(2.6, 641.6, -0.2, 3.3, 648.4, 0.2);
  lean(2.9, 655, -0.3, 4, 648.9, 0.14);
  return frame;
}

function bridge(scene, obstacles, height) {
  const deck = logs(),
    fill = packing(),
    frame = supports(height);
  obstacles.push(...deck, ...fill, ...frame);
  drawBridge(scene, { deck, frame, height, holeAt, fillTop });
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
      mud: { value: c.s === 389 ? 1 : c.s === 155 ? 0.56 : c.s === 648 ? 0.5 : 0 },
      shade: { value: c.s === 648 ? 0.42 : 1 },
      brook: { value: c.s === 769 ? 1 : 0 },
    },
    vertexShader: `
      attribute float depthInCreek;
      ${tyreWater}
      varying float deep, wash;
      varying vec3 pt;
      void main(){
        deep=depthInCreek;
        pt=position;
        wash=tyreWash(pt.xz,deep);
        pt.y+=.08*wash;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader: `${tyreFoam}
uniform sampler2D grainMap;uniform samplerCube reflections; uniform float clock,speed,mud,brook,shade;varying float deep, wash;varying vec3 pt;
      void main(){
        if(insideCabin(pt)) discard;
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
        float dark=smoothstep(.08,1.34,depth+.32*(a.r+b.b-1.));
        vec3 pool=mix(vec3(.078,.244,.192),vec3(.019,.093,.093),dark);
        pool=mix(pool,mix(vec3(.31,.174,.067),vec3(.081,.039,.018),dark),mud);
        vec3 r=reflect(-v,n);
        vec3 reflected=textureCube(reflections,r).rgb;
        reflected=mix(reflected,vec3(.47,.71,.87),.18);
        vec3 col=mix(pool,reflected,.12+.68*fresnel)+glint*.98;
        col+=vec3(.55)*smoothstep(.68,.87,a.b*.35+b.g*.65)*(1.-smoothstep(.23,.56,deep));
        float alpha=min(.98,.27+.24*depth+.36*mud+.49*fresnel+glint+.32*farWater);
        float foam=wakeFoam(wash,pt.xz,deep,clock,clamp(3.*(a.g+b.b-1.),-1.,1.));
        col=mix(col,vec3(.82,.94,.91),foam);
        // Thick bush keeps the sky off the narrow creek.
        col*=shade;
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

// Close the forest in around Cypress Creek. Everything here is planted last.
function gully(gum, shrub, height) {
  const rnd = stream(6151),
    centre = route.line(648);
  for (const [a, s, h] of [
    [-4.1, 638.2, 15],
    [-3.75, 657.4, 16],
    [3.9, 658.3, 15],
    [4.6, 639.3, 12],
  ])
    gum(centre + a, s, h);
  for (let i = 0; i < 90; i++) {
    const a = (rnd() < 0.5 ? -1 : 1) * (4.6 + 26 * rnd()),
      s = 635 + 26 * rnd();
    const { wet, edge, bed } = route.section(s)(a);
    if (wet || edge < 2.4 || bed < 0.9 || abs(s - 638.2) + abs(abs(a) - 4) < 2) continue;
    gum(centre + a, s, 6 + 8 * rnd());
  }
  const greens = [0x4f7d2f, 0x3f6b30, 0x6f9a3c, 0x86a548, 0x37592c];
  for (let i = 0; i < 520; i++) {
    const side = rnd() < 0.5 ? -1 : 1,
      a = side * (3.1 + 13 * rnd() ** 1.6),
      s = 636 + 24 * rnd(),
      x = centre + a,
      y = height(x, s);
    const { edge, bed } = route.section(s)(a);
    // Keep the leaves off the track and out of the open water.
    if (y < route.nearest(s).level + 0.05 || (bed > 1.3 && edge < 1.5)) continue;
    const size = min(0.7 + 1.5 * rnd(), 0.55 + (abs(a) - 2.7) * 0.9);
    shrub(x, y - 0.1, s, size, greens[Math.floor(rnd() * greens.length)], rnd() * 6.28);
  }
}

export function creekCountry(scene, obstacles, plants, height) {
  const clock = { value: 0 },
    disturbance = { clock, ...wheelUniforms() },
    water = route.creeks.map((c) => crossing(scene, c, disturbance, height));
  bridge(scene, obstacles, height);
  const first = scene.children.length;
  plants(
    scene,
    obstacles,
    (plant, rnd, shrub) => {
      const gum = (x, s, h) => {
        // Leave the solid trunks and the telegraph winch points in place.
        let trim;
        if (Math.abs(s - 33) < 0.3 && Math.abs(x + 3.74) < 0.3) trim = { girth: 0.82, removeStub: true };
        if (Math.abs(s - 492) < 0.3 && Math.abs(x + 16.72) < 0.3) trim = { limbs: [3] };
        plant(x, s, h, height(x, s), trim);
      };
      for (let k = 0; k < 2180; k++) {
        const s = rnd() * (route.end + 100) - 50,
          a = (rnd() - 0.5) * 113;
        const { wet, edge, bed } = route.section(s, true)(a);
        if (wet || edge < 2.45 || bed < 1.7) continue;
        gum(route.line(s) + a, s, 8.5 + 12 * rnd() + 3 * sin(s));
      }
      for (const creek of route.creeks) {
        const c = { ...creek, ...creek.forest };
        for (let i = 0; i < 62; i++) {
          const x = route.line(c.s) + (rnd() - 0.5) * 85,
            s = c.s + (i % 2 ? -1 : 1) * (c.half - 6 + 11 * rnd());
          const { wet, edge, bed } = route.section(s, true)(x - route.line(s));
          if (wet || edge < 2.6 || bed < 1) continue;
          gum(x, s, 7 + rnd() * 9);
        }
      }
      for (let s = 1; s < route.end; s += 7.4 + rnd() * 4.1) {
        for (const side of [-1, 1]) {
          const a = side * (4.28 + 1.26 * rnd()) + Math.max(0, route.fork(s) * side);
          const { wet, edge, bed } = route.section(s, true)(a);
          if (wet || edge < 1.3 || bed < 1.15) continue;
          gum(route.line(s) + a, s, 9 + rnd() * 7);
        }
      }
      gully(gum, shrub, height);
    },
    { height },
  );
  // A long course needs short tree batches so the camera can cull distant forest.
  const groups = [];
  for (const batch of scene.children.slice(first)) {
    if (!batch.isInstancedMesh) continue;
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
      const { userData } = batch.geometry;
      groups.push({ mesh, s: (slice + 0.5) * 45, full: batch.geometry, simple: userData.simple });
    }
    scene.remove(batch);
    batch.dispose();
  }
  return (t, c) => {
    clock.value = t;
    water.forEach((mesh, i) => (mesh.visible = abs(route.creeks[i].s - c.s) < 142));
    for (const { mesh, s, full, simple } of groups) {
      mesh.visible = abs(c.s - s) < 171;
      // Grass more than about 25 m ahead is too fine to need its curved blades.
      if (simple) mesh.geometry = abs(c.s - s) < 48 ? full : simple;
    }
    updateWheels(disturbance, c);
  };
}
