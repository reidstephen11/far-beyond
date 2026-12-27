import * as T from 'three';
import { tyreWater, tyreFoam, wheelUniforms, updateWheels } from '../crossing/tyreWater.js';
import { grain } from '../tasmania/grain.js';
import { lane, silt, stream, waterAt, waterEdge } from './terrain.js';
import { openSky, sunward } from './sky.js';

const { abs, ceil, hypot, max } = Math;

/**
 * Two kinds of water in one material. The river is brown and hides its bed: rough, pale water is shallow and
 * smooth, dark water is deep. The lake is clear, still and shallow, and carries the sky.
 */
export function water(scene, land, sun) {
  const sheets = [];
  const uniforms = {
    ...wheelUniforms(),
    time: { value: 0 },
    grit: { value: grain() },
    sky: { value: null },
    sun: { value: sunward },
    // Under cloud the reflection comes from a picture of the scene instead.
    plain: { value: scene.userData.weather ? 0 : 1 },
    lightDepth: { value: null },
    sunSpace: { value: sun.shadow.matrix },
    haze: { value: scene.fog.color },
    thick: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `${tyreWater}
      attribute float depth, brown; attribute vec2 run, course;
      varying vec3 w; varying float d, wash, mud; varying vec2 flow, lane;
      void main(){
        w=(modelMatrix*vec4(position,1.)).xyz; d=depth; flow=run; mud=brown; lane=course;
        wash=tyreWash(w.xz,d); w.y+=.08*wash;
        gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);
      }`,
    fragmentShader: `${tyreFoam}
      uniform sampler2D grit; uniform samplerCube sky; uniform highp sampler2DShadow lightDepth;
      uniform mat4 sunSpace; uniform vec3 sun, haze;
      uniform float time, thick, plain;
      varying vec3 w; varying float d, wash, mud; varying vec2 flow, lane;
      ${openSky}
      vec2 ripple(vec2 p, float t){
        vec2 a=texture2D(grit,p*.09+vec2(.011,.007)*t).gb;
        vec2 b=texture2D(grit,p*.27-vec2(.015,.012)*t+a*.07).gb;
        vec2 c=texture2D(grit,p*.9+vec2(.031,-.026)*t).gb;
        return (a-.5)*.8+(b-.5)*.7+(c-.5)*.34;
      }
      void main(){
        if(insideCabin(w)) discard;
        vec2 p=w.xz;
        float quick=length(flow);
        vec2 along=quick>.01 ? flow/quick : vec2(1.,0.);
        // Ripples travel with the current. Two copies take turns so they never stretch.
        float t0=fract(time*.24), t1=fract(time*.24+.5);
        vec2 chop=mix(ripple(p-flow*t0*4.,time),ripple(p-flow*t1*4.+17.3,time),abs(2.*t0-1.));
        float eye=distance(cameraPosition,w);
        // How much the bed breaks up the water over it.
        float shoal=(1.-smoothstep(.70,1.12,d))*smoothstep(.02,.16,d)*smoothstep(.7,1.7,quick);
        // The river dies away quietly where it runs out over the lake.
        shoal*=smoothstep(.62,.92,mud);
        float foam=wakeFoam(wash,p,d,time,clamp((chop.x+chop.y)*2.2,-1.,1.));
        vec3 v=normalize(cameraPosition-w);
        // Standing waves lie across the current and stay where they are.
        float bend=texture2D(grit,p*.045).r*7.;
        float stand=sin(lane.x*3.1+bend+.5*sin(time*2.3+lane.y))*shoal;
        float rough=mix(.012+.05*smoothstep(.02,.25,quick),.10+.13*smoothstep(.8,2.2,quick),mud)+.16*shoal;
        rough*=1./(1.+eye*.006);
        vec2 tilt=chop*rough*2.+along*stand*.20+wash*chop.yx*.5;
        // Slow boils well up out of the deep channel.
        vec2 boil=texture2D(grit,(p-flow*time*.55)*.055).rg-.5;
        tilt+=boil*.16*mud*smoothstep(.8,1.5,d)*smoothstep(.6,1.8,quick);
        vec3 n=normalize(vec3(tilt.x,1.,tilt.y));
        vec3 r=reflect(-v,n); r.y=abs(r.y)+.015;
        r=normalize(r);
        vec3 seen=plain>.5 ? openSky(r) : textureLod(sky,r,2.5).rgb;
        float facing=max(0.,dot(v,n));
        float fresnel=.022+.978*pow(1.-facing,4.6);
        vec3 sc=(sunSpace*vec4(w,1.)).xyz;
        float lit=all(lessThan(abs(sc-.5),vec3(.499))) ? texture(lightDepth,sc-vec3(0.,0.,.0006)) : 1.;
        float path=max(d,0.)*(1.+1./max(.62,v.y+.45));
        // Red-brown silt. The deep channel is darker and carries streaks of different water.
        float vein=texture2D(grit,vec2(lane.x*.02-time*quick*.02,lane.y*.05)).r;
        vec3 silty=mix(vec3(.42,.235,.125),vec3(.185,.092,.046),smoothstep(.45,1.25,d));
        silty*=.80+.42*vein;
        silty=mix(silty,vec3(.50,.31,.18),shoal*.3);
        // Light comes through the crest of each standing wave, and its trough is dark.
        silty*=1.+.26*stand+.38*clamp(chop.x+chop.y,-.5,.5)*shoal;
        vec3 clear=mix(vec3(.30,.33,.30),vec3(.10,.19,.22),smoothstep(.2,1.2,path));
        vec3 body=mix(clear,silty,mud)*mix(.45,1.,lit);
        float cloud=1.-exp(-path*mix(.55,7.5,mud));
        // Reflections are weaker on rough brown water.
        fresnel*=mix(1.,.5,mud);
        seen*=mix(vec3(1.),vec3(.82,.60,.43),mud);
        float cover=1.-(1.-fresnel)*(1.-cloud);
        vec3 c=(seen*fresnel+body*cloud*(1.-fresnel))/max(cover,.001);
        // The sun breaks into sparks.
        vec3 fine=normalize(vec3(n.x*1.5+(texture2D(grit,p*2.3+time*.05).g-.5)*.13,1.,n.z*1.5+(texture2D(grit,p*2.1-time*.06).b-.5)*.13));
        float gleam=max(0.,dot(reflect(-v,fine),sun));
        float spark=plain*lit*(.12*pow(gleam,22.)+1.6*pow(gleam,420.));
        c+=vec3(1.,.94,.82)*spark;
        cover=max(cover,min(1.,spark));
        // Broken white water over the shallows, torn into streaks by the current.
        vec2 torn=p-flow*time*.5+chop*.9;
        float froth0=texture2D(grit,torn*.19).g*.45+texture2D(grit,(torn+.4*p)*.52).g*.33+texture2D(grit,p*1.7-flow*time*.9).b*.22;
        // Crests break along the standing waves and leave ragged foam below them.
        float churn=froth0+.085*stand+.05*shoal;
        // Bubbles pull out along the current, so the thin foam is a lace with brown water showing through.
        vec2 pull=vec2(lane.x*.21-time*quick*.21,lane.y*.8);
        float bubbles=texture2D(grit,pull+chop*.12).g*.5+texture2D(grit,p*1.9-flow*time*1.4).r*.5;
        float lace=smoothstep(.49,.70,churn)*smoothstep(.44,.60,bubbles+(churn-.6)*.5);
        float crest=smoothstep(.60,.76,churn+.05*stand)*smoothstep(.34,.56,bubbles);
        float white=shoal*max(lace*.55,crest);
        // Scum lines drift down the deep water and show which way it runs.
        float scum=mud*smoothstep(.50,.74,texture2D(grit,vec2(lane.x*.013-time*quick*.013,lane.y*.13)).g)
          *smoothstep(.35,.75,texture2D(grit,(p-flow*time*.5)*.35).g)*smoothstep(.4,1.2,quick);
        float lap=smoothstep(.05,.012,abs(d-.035-.016*sin(time*1.1+p.x*.7+p.y*.5+4.*chop.x)))*.22*mud;
        float froth=clamp(foam*.85+white*.8+scum*.2+lap,0.,.92);
        c=mix(c,mix(vec3(.78,.62,.47),vec3(.95,.89,.81),max(max(crest*shoal,foam),1.-mud))*mix(.5,1.,lit),froth);
        float alpha=smoothstep(0.,.03,d)*max(cover,froth);
        float air=1.-exp(-thick*thick*eye*eye);
        air=max(air,smoothstep(700.,1230.,eye));
        #ifndef MIST
        c=mix(c,haze,air);
        #endif
        gl_FragColor=vec4(c,clamp(max(alpha,air*step(.01,d)),0.,1.));
        #include <colorspace_fragment>
      }`,
  });
  const drift = {};
  /** One patch of water, `step` metres between points. */
  function sheet(x0, s0, size, step, up = size) {
    const n = ceil(size / step),
      m = ceil(up / step),
      row = n + 1,
      points = row * (m + 1);
    const level = new Float32Array(points),
      deep = new Float32Array(points).fill(-1),
      none = new Uint8Array(points);
    let any = false;
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        const x = x0 + i * step,
          s = s0 + j * step,
          y = waterAt(x, s),
          k = j * row + i;
        if (y === null) {
          none[k] = 1;
          continue;
        }
        level[k] = y;
        deep[k] = y - land.height(x, s);
        any ||= deep[k] > 0;
      }
    if (!any) return;
    const id = new Int32Array(points).fill(-1),
      p = [],
      depth = [],
      brown = [],
      run = [],
      course = [],
      index = [];
    const vertex = (i, j, y) => {
      const k = j * row + i;
      if (id[k] < 0) {
        const x = x0 + i * step,
          s = s0 + j * step;
        id[k] = p.length / 3;
        p.push(x, none[k] ? y : level[k], -s);
        depth.push(max(-0.25, deep[k]));
        brown.push(silt(x, s));
        stream(x, s, drift);
        run.push(drift.x, drift.z);
        lane(x, s, drift);
        course.push(drift.along, drift.across);
      }
      return id[k];
    };
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const k = j * row + i,
          corners = [k, k + 1, k + row, k + row + 1];
        const best = corners.reduce((a, b) => (deep[b] > deep[a] ? b : a));
        if (deep[best] <= 0) continue;
        if (corners.some((c) => !none[c] && abs(level[c] - level[best]) > 0.3)) continue;
        const y = level[best];
        const [a, b, c, d] = [
          vertex(i, j, y),
          vertex(i + 1, j, y),
          vertex(i, j + 1, y),
          vertex(i + 1, j + 1, y),
        ];
        index.push(a, b, c, b, d, c);
      }
    if (!index.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('depth', new T.Float32BufferAttribute(depth, 1));
    g.setAttribute('brown', new T.Float32BufferAttribute(brown, 1));
    g.setAttribute('run', new T.Float32BufferAttribute(run, 2));
    g.setAttribute('course', new T.Float32BufferAttribute(course, 2));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, material);
    mesh.name = 'lake water';
    mesh.userData.creekReflection = uniforms.sky;
    mesh.renderOrder = 2;
    mesh.matrixAutoUpdate = false;
    mesh.onBeforeRender = () => (uniforms.lightDepth.value = sun.shadow.map?.depthTexture ?? null);
    scene.add(mesh);
    sheets.push(mesh);
  }
  // The river needs small squares. The lake is flat, so large ones do.
  const WIDE = 72,
    SIZE = 36,
    EDGE = 360;
  const quick = (x, s) => waterEdge(x + SIZE / 2, s + SIZE / 2) < SIZE || (x < -216 && s < -216);
  for (let x = -EDGE; x < EDGE; x += WIDE)
    for (let s = -EDGE; s < EDGE; s += WIDE) {
      const parts = [
        [x, s],
        [x + SIZE, s],
        [x, s + SIZE],
        [x + SIZE, s + SIZE],
      ];
      if (parts.some(([a, b]) => quick(a, b)))
        for (const [a, b] of parts) sheet(a, b, SIZE, quick(a, b) ? 0.75 : 3);
      else sheet(x, s, WIDE, 3);
    }
  // Upstream, and the open lake as far as the horizon.
  for (let x = EDGE; x < EDGE + 9 * WIDE; x += WIDE)
    for (let s = -EDGE; s < -72; s += WIDE) sheet(x, s, WIDE, 4);
  const FAR = 864,
    SOUTH = -72;
  sheet(-EDGE - FAR, SOUTH, FAR, 24, 1296);
  sheet(EDGE, SOUTH, FAR, 24, 1296);
  sheet(-EDGE, EDGE, 2 * EDGE, 24, FAR);
  return {
    update(time, c) {
      uniforms.time.value = time;
      uniforms.thick.value = scene.fog.density;
      updateWheels(uniforms, c);
    },
  };
}
