import * as T from 'three';
import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import { grain } from '../tasmania/grain.js';
import {
  waterAt,
  waterEdge,
  stream,
  riverLevel,
  creekLevel,
  nearCreek,
  nearTerrace,
  lagoon,
  plunge,
} from './terrain.js';
import { sunward } from './sky.js';
import { mirror } from './mirror.js';

const { ceil, hypot, max, min } = Math;

/** Clear water: the bed shows through the shallows, the sky and the cliffs lie on top. */
export function water(scene, land, sun, hidden) {
  const sheets = [];
  const reflection = mirror(scene, () => [...sheets, ...hidden]);
  const uniforms = {
    ...wheelUniforms(),
    ...reflection.uniforms,
    time: { value: 0 },
    grit: { value: grain() },
    sky: { value: null },
    lightDepth: { value: null },
    sunSpace: { value: sun.shadow.matrix },
    sunward: { value: sunward },
    haze: { value: scene.fog.color },
    thick: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `${tyreWater}
      attribute float depth; attribute vec2 run;
      varying vec3 w; varying float d, wash; varying vec2 flow;
      void main(){
        w=(modelMatrix*vec4(position,1.)).xyz; d=depth; flow=run;
        wash=tyreWash(w.xz,d); w.y+=.08*wash;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader: `${tyreFoam}
      uniform sampler2D grit, mirrorMap; uniform samplerCube sky; uniform highp sampler2DShadow lightDepth;
      uniform mat4 sunSpace, mirrorMatrix; uniform vec3 sunward, haze;
      uniform float time, mirrorLevel, mirrorOn, thick;
      varying vec3 w; varying float d, wash; varying vec2 flow;
      vec2 ripple(vec2 p, float t){
        vec2 a=texture2D(grit,p*.13+vec2(.011,.007)*t).gb;
        vec2 b=texture2D(grit,p*.37-vec2(.015,.012)*t+a*.07).gb;
        vec2 c=texture2D(grit,p*1.1+vec2(.031,-.026)*t).gb;
        return (a-.5)*.55+(b-.5)*.6+(c-.5)*.34;
      }
      void main(){
        if(insideCabin(w)) discard;
        vec2 p=w.xz;
        // Ripples travel with the current. Two copies take turns so they never stretch.
        float quick=length(flow);
        float t0=fract(time*.24), t1=fract(time*.24+.5);
        vec2 chop=mix(ripple(p-flow*t0*4.,time),ripple(p-flow*t1*4.+17.3,time),abs(2.*t0-1.));
        float eye=distance(cameraPosition,w);
        float calm=1./(1.+eye*.022);
        float foam=wakeFoam(wash,p,d,time,clamp((chop.x+chop.y)*2.2,-1.,1.));
        vec3 v=normalize(cameraPosition-w);
        float rough=.055+.12*smoothstep(.55,1.35,quick);
        vec3 n=normalize(vec3(chop.x*rough*2.+wash*chop.y*.5,1.,chop.y*rough*2.+wash*chop.x*.5));
        vec3 r=reflect(-v,n); r.y=abs(r.y);
        vec3 seen=textureCube(sky,r).rgb;
        float level=mirrorOn*(1.-smoothstep(.35,.8,abs(w.y-mirrorLevel)));
        if(level>0.){
          vec4 m=mirrorMatrix*vec4(p.x,mirrorLevel,p.y,1.);
          vec2 uv=m.xy/m.w+n.xz*vec2(.55,.95)*(.30+.7*calm);
          seen=mix(seen,texture2D(mirrorMap,clamp(uv,.002,.998)).rgb,level);
        }
        float facing=max(0.,dot(v,n));
        float fresnel=.022+.978*pow(1.-facing,4.6);
        vec3 sc=(sunSpace*vec4(w,1.)).xyz;
        float lit=texture(lightDepth,sc-vec3(0.,0.,.0006));
        float path=max(d,0.)*(1.+1./max(.62,v.y+.45));
        // Blue-green light scattered back out of the deep water.
        vec3 body=mix(vec3(.050,.215,.180),vec3(.006,.082,.098),smoothstep(.5,2.6,path));
        body*=mix(.45,1.,lit);
        float cloud=1.-exp(-path*.40);
        // Surface light over scattered light over the bed, folded into one layer.
        float cover=1.-(1.-fresnel)*(1.-cloud);
        vec3 c=(seen*fresnel+body*cloud*(1.-fresnel))/max(cover,.001);
        // The sun breaks into sparks.
        vec3 fine=normalize(vec3(n.x*1.7+(texture2D(grit,p*2.3+time*.05).g-.5)*.16,1.,n.z*1.7+(texture2D(grit,p*2.1-time*.06).b-.5)*.16));
        float gleam=max(0.,dot(reflect(-v,fine),sunward));
        float spark=lit*(.10*pow(gleam,24.)+2.6*pow(gleam,520.));
        c+=vec3(1.,.83,.58)*spark;
        cover=max(cover,min(1.,spark));
        // Broken water over the bars.
        vec2 along=quick>.01 ? flow/quick : vec2(1.,0.);
        vec2 lane=vec2(dot(p,along),dot(p,vec2(-along.y,along.x)));
        float streak=texture2D(grit,vec2(lane.x*.10-time*quick*.11,lane.y*.55)).g*.6
          +texture2D(grit,vec2(lane.x*.31-time*quick*.33,lane.y*1.1)).b*.4;
        float white=smoothstep(.62,.80,streak+.10*smoothstep(1.,1.5,quick))*smoothstep(.85,1.3,quick)*smoothstep(.02,.10,d)*(1.-smoothstep(.55,1.,d));
        // A thin lap line where the water meets the sand.
        float lap=smoothstep(.055,.012,abs(d-.035-.018*sin(time*1.1+p.x*.7+p.y*.5+4.*chop.x)))*.20;
        float froth=clamp(foam*.85+white*.62+lap,0.,.9);
        c=mix(c,vec3(.97,.95,.90)*mix(.5,1.,lit),froth);
        float alpha=smoothstep(0.,.035,d)*max(cover,froth);
        float air=1.-exp(-thick*thick*eye*eye);
        #ifndef MIST
        c=mix(c,haze,air);
        #endif
        gl_FragColor=vec4(c,clamp(alpha,0.,1.));
        #include <colorspace_fragment>
      }`,
  });
  const drift = {};
  /** One square of water, `step` metres between points. */
  function sheet(x0, s0, size, step) {
    const n = ceil(size / step),
      row = n + 1;
    const level = new Float32Array(row * row),
      deep = new Float32Array(row * row).fill(-1);
    let any = false;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const x = x0 + i * step,
          s = s0 + j * step,
          y = waterAt(x, s);
        if (y === null) continue;
        level[j * row + i] = y;
        deep[j * row + i] = y - land.height(x, s);
        any ||= deep[j * row + i] > 0;
      }
    if (!any) return;
    const id = new Int32Array(row * row).fill(-1),
      p = [],
      depth = [],
      run = [],
      index = [],
      far = [];
    // From a distance open water is drawn in squares four times the size. Nothing there needs the points.
    const wide = 4,
      broad = new Uint8Array(row * row);
    for (let j = 0; j + wide <= n; j += wide)
      for (let i = 0; i + wide <= n; i += wide) {
        let low = Infinity,
          high = -Infinity,
          shallow = Infinity;
        for (let b = j; b <= j + wide; b++)
          for (let a = i; a <= i + wide; a++) {
            const k = b * row + a;
            low = Math.min(low, level[k]);
            high = max(high, level[k]);
            shallow = Math.min(shallow, deep[k]);
          }
        if (shallow > 0.25 && high - low < 0.03) broad[j * row + i] = 1;
      }
    const vertex = (i, j, y) => {
      const k = j * row + i;
      if (id[k] < 0) {
        const x = x0 + i * step,
          s = s0 + j * step;
        id[k] = p.length / 3;
        p.push(x, deep[k] === -1 && level[k] === 0 ? y : level[k], -s);
        depth.push(max(-0.25, deep[k]));
        stream(x, s, drift);
        run.push(drift.x, drift.z);
      }
      return id[k];
    };
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const k = j * row + i,
          corners = [k, k + 1, k + row, k + row + 1];
        const best = corners.reduce((a, b) => (deep[b] > deep[a] ? b : a));
        if (deep[best] <= 0) continue;
        // Pools at different heights never share a square.
        if (corners.some((c) => deep[c] > -1 && Math.abs(level[c] - level[best]) > 0.3)) continue;
        const y = level[best];
        const [a, b, c, d] = [
          vertex(i, j, y),
          vertex(i + 1, j, y),
          vertex(i, j + 1, y),
          vertex(i + 1, j + 1, y),
        ];
        index.push(a, b, c, b, d, c);
        if (!broad[(j - (j % wide)) * row + i - (i % wide)]) far.push(a, b, c, b, d, c);
      }
    if (!index.length) return;
    for (let j = 0; j + wide <= n; j += wide)
      for (let i = 0; i + wide <= n; i += wide) {
        const k = j * row + i;
        if (!broad[k]) continue;
        const [a, b, c, d] = [id[k], id[k + wide], id[k + wide * row], id[k + wide * row + wide]];
        far.push(a, b, c, b, d, c);
      }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('depth', new T.Float32BufferAttribute(depth, 1));
    g.setAttribute('run', new T.Float32BufferAttribute(run, 2));
    g.setIndex(index);
    g.computeBoundingSphere();
    const plain = new T.BufferGeometry();
    for (const [key, attribute] of Object.entries(g.attributes)) plain.setAttribute(key, attribute);
    plain.setIndex(far);
    plain.boundingSphere = g.boundingSphere;
    const mesh = new T.Mesh(g, material);
    mesh.userData.detail = [g, plain];
    mesh.name = 'river water';
    mesh.userData.creekReflection = uniforms.sky;
    mesh.renderOrder = 2;
    mesh.matrixAutoUpdate = false;
    mesh.onBeforeRender = (renderer, _, camera) => {
      uniforms.lightDepth.value = sun.shadow.map?.depthTexture ?? null;
      reflection.draw(renderer, camera);
    };
    scene.add(mesh);
    sheets.push(mesh);
  }
  const SIZE = 36;
  for (let x = -216; x < 216; x += SIZE)
    for (let s = -216; s < 216; s += SIZE) {
      const cx = x + SIZE / 2,
        cs = s + SIZE / 2;
      if (waterEdge(cx, cs) > SIZE && hypot(cx - lagoon.x, cs - lagoon.s) > 72 && !nearTerrace(cx, cs))
        continue;
      const steps = nearTerrace(cx, cs) && cx < -20 && cs > 100 && cs < 160;
      sheet(x, s, SIZE, steps ? 0.3 : 0.6);
    }
  // Beyond the driving ground the river only has to look right from a distance.
  for (const [from, to] of [
    [-648, -216],
    [216, 648],
  ])
    for (let s = from; s < to; s += 72) for (let x = -216; x < 216; x += 72) sheet(x, s, 72, 6);

  /** The water nearest the truck sets the height of the reflected view. */
  const levelNear = (x, s) => {
    const y = waterAt(x, s);
    if (y !== null) return y;
    if (hypot(x - lagoon.x, s - lagoon.s) < 62) return lagoon.level;
    if (hypot(x - plunge.x, s - plunge.s) < 24) return plunge.level;
    const creek = nearCreek(x, s);
    if (creek && creek.l < 100) return creekLevel(creek.l);
    return riverLevel(max(-40, min(130, s)));
  };
  let settled = false;
  return {
    reflection,
    update(time, c) {
      uniforms.time.value = time;
      uniforms.thick.value = scene.fog.density;
      const want = levelNear(c.x, c.s),
        now = uniforms.mirrorLevel.value;
      // Ease between pools so the reflection never jumps.
      uniforms.mirrorLevel.value =
        !settled || Math.abs(want - now) < 0.004 ? want : now + (want - now) * 0.12;
      settled = true;
      for (const mesh of sheets) {
        const [fine, plain] = mesh.userData.detail,
          { center, radius } = fine.boundingSphere;
        mesh.geometry = hypot(center.x - c.x, center.z + c.s) < radius + 14 ? fine : plain;
      }
      updateWheels(uniforms, c);
    },
  };
}
