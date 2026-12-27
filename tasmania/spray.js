import * as T from 'three';
import { grain } from './grain.js';
import { stream } from '../crossing/fracture.js';
import { outsideTruck, shellUniforms } from '../crossing/truckShell.js';

// Dark body and pale froth of each kind of water: the fan behind a tyre, then its drops.
const waters = {
  peat: ['vec3(.146,.067,.025),vec3(.65,.49,.29)', 'vec3(.085,.036,.014),vec3(.52,.37,.215)'],
  clear: ['vec3(.11,.29,.26),vec3(.84,.94,.87)', 'vec3(.28,.52,.48),vec3(.9,.98,.94)'],
  flood: ['vec3(.30,.165,.09),vec3(.86,.72,.58)', 'vec3(.36,.21,.12),vec3(.90,.78,.65)'],
};

// Water peels off a moving tyre in a fan. Each row follows the same arc at
// a different launch angle. The thin outer edge breaks into airborne drops.
function sheets(scene, water) {
  const mesh = new T.InstancedBufferGeometry();
  const grid = new T.PlaneGeometry(1, 1, 20, 12);
  mesh.setIndex(grid.index);
  mesh.setAttribute('position', grid.attributes.position);
  mesh.setAttribute('uv', grid.attributes.uv);
  const hubs = new T.InstancedBufferAttribute(new Float32Array(16), 4).setUsage(T.DynamicDrawUsage);
  mesh.setAttribute('hub', hubs);
  mesh.instanceCount = 4;
  const forward = new T.Vector2(),
    phase = { value: 0 };
  const fan = new T.Mesh(
    mesh,
    new T.ShaderMaterial({
      uniforms: { grain: { value: grain() }, phase, forward: { value: forward } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      attribute vec4 hub;
      uniform float phase;
      uniform vec2 forward;
      varying vec2 sheet;
      varying float power;
      void main(){
        float u=uv.x, age=uv.y, side=sign(hub.w);
        power=abs(hub.w);
        vec2 outwards=side*vec2(-forward.y,forward.x);
        float wave=.79+.14*sin(phase*13.+u*9.+side)+.07*cos(phase*21.-u*17.);
        float fingers=.83+.12*sin(39.*u-11.*phase)+.09*sin(67.*u+7.*phase);
        float rise=power*wave*fingers*(.21+.33*sin(u*3.14159));
        vec3 p=hub.xyz;
        p.xz+=outwards*(.09+power*age*(.38+u*.94));
        p.xz+=forward*(.48-u*.9+power*age*(.6-1.24*u)-.55*age*age);
        p.y+=.028+rise*age*(3.56-3.22*age);
        sheet=vec2(u,age);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `
      uniform sampler2D grain;
      uniform float phase;
      varying vec2 sheet;
      varying float power;
      void main(){
        vec3 n=texture2D(grain,sheet*vec2(1.67,.48)-vec2(0.,phase*.65)).rgb;
        float edge=sheet.y+.84*(n.g-.5)+.55*(n.b-.5);
        float u=sheet.x;
        float fade=smoothstep(0.,.17,u)*(1.-smoothstep(.81,1.,u));
        float alpha=power*fade*(1.-smoothstep(.43,.82,edge));
        float froth=smoothstep(.24,.68,edge+.49*(n.b-.48));
        vec3 tint=mix(${waters[water][0]},froth);
        gl_FragColor=vec4(tint*(.58+n.g),alpha*.63);
        #include <colorspace_fragment>
      }`,
    }),
  );
  fan.frustumCulled = false;
  fan.renderOrder = 2;
  scene.add(fan);
  return (c, force, sn, cs, dir) => {
    phase.value = c.time;
    forward.set(sn * dir, -cs * dir);
    let show = false;
    for (let i = 0; i < 4; i++) {
      const w = c.tyres[i];
      const leading = i < 2 === dir > 0;
      const strength = force[i] * Math.min(1, Math.max(0, w.depth - 0.025) * 6) * (leading ? 1 : 0.49);
      show ||= strength > 0.01;
      hubs.setXYZW(i, w.x, w.h + w.depth, -w.s, dir * (i % 2 ? 1 : -1) * strength);
    }
    // Warm the transparent material before driving into the first pool.
    fan.visible = show || c.phase === 'ready';
    if (fan.visible) hubs.needsUpdate = true;
  };
}

/** `peat` also throws mud from tyres out of the water. `kind` picks its colour. */
export function spray(scene, peat = true, kind = peat ? 'peat' : 'clear') {
  const sheet = sheets(scene, kind);
  const coarse = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const limit = coarse ? 390 : 780;
  const geo = new T.BufferGeometry();
  const points = new T.BufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage);
  const style = new T.BufferAttribute(new Float32Array(limit * 3), 3).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', points);
  geo.setAttribute('style', style);
  const viewport = new T.Vector4();
  const cloud = new T.Points(
    geo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { viewport: { value: viewport }, ...shellUniforms },
      vertexShader: `${outsideTruck}
      uniform vec4 viewport;
      attribute vec3 style;
      varying vec3 drop;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        drop=style;
        drop.y*=smoothstep(.52,1.42,-p.z)*outsideTruck(position);
        gl_PointSize=clamp(style.x*viewport.w*projectionMatrix[1][1]/max(.2,-p.z),1.,style.z>1.?74.:10.);
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec3 drop;
      void main(){
        vec2 q=2.*gl_PointCoord-1.;
        float mist=step(1.,drop.z);
        float r=dot(q,q);
        float a=mix(1.-smoothstep(.38,1.,r),pow(max(0.,1.-r),2.),mist);
        float rim=1.-smoothstep(.0,.33,dot(q+vec2(.2,.32),q+vec2(.2,.32)));
        vec3 c=mix(${waters[kind][1]},min(1.,drop.z));
        c+=rim*.29*drop.z*(1.-mist);
        gl_FragColor=vec4(c,a*drop.y);
        #include <colorspace_fragment>
      }`,
    }),
  );
  cloud.frustumCulled = false;
  cloud.renderOrder = 3;
  cloud.onBeforeRender = (renderer) => renderer.getCurrentViewport(viewport);
  scene.add(cloud);
  const pool = Array.from({ length: limit }, () => ({})),
    rand = stream(428);
  let player,
    live = 0;
  const emit = new Float64Array(4),
    force = new Float64Array(4);
  return (c, dt, speed, sn, cs) => {
    if (c !== player) {
      player = c;
      live = 0;
      emit.fill(0);
    }
    const dir = c.v < -0.1 ? -1 : 1;
    // Only the tyres that spin throw extra water: in 2WD, not the front ones.
    for (let i = 0; i < 4; i++)
      force[i] = Math.min(1, speed * 0.19 + Math.min(1, c.vehicle.wheels[i].spin ?? c.spin) * 0.37);
    sheet(c, force, sn, cs, dir);
    for (let i = 0; i < 4; i++) {
      const w = c.tyres[i];
      const water = w.depth > 0.015;
      const slip = c.vehicle.wheels[i].treadSlip ?? 0;
      const churn = Math.min(14, Math.abs(slip));
      if (!water && (!peat || !w.contact || (speed < 2 && churn < 0.15))) continue;
      const spin = c.vehicle.wheels[i].spin ?? c.spin;
      const strength = water ? force[i] : Math.min(1, speed * 0.19 + churn * 0.09);
      if (water && speed <= 0.62 && spin <= 0.08) continue;
      emit[i] += (dt * strength * (water ? limit * 1.75 : 135)) / 4;
      const count = Math.min(Math.floor(emit[i]), limit - live);
      emit[i] %= 1;
      const throwDir = !water && churn > 0.15 ? Math.sign(slip) : dir;
      for (let j = 0; j < count; j++) {
        const lead = i < 2 === dir > 0;
        const mist = water && rand() < 0.13;
        const k = strength * (lead ? 1 : 0.71);
        const out = (i % 2 ? 1 : -1) * (water ? 0.55 + rand() * 3.1 : 0.27 + rand() * 0.85) * k;
        const along =
          water && lead
            ? speed * (0.38 + rand() * 0.64)
            : water
              ? -rand() * (0.72 + spin * 2.3)
              : -0.72 * rand() - churn * (0.25 + 0.45 * rand());
        const p = pool[live++];
        p.x = w.x + 0.11 * cs * out + 0.28 * sn * throwDir;
        p.z = -w.s + 0.11 * out * sn - 0.28 * cs * throwDir;
        p.floor = w.h + w.depth;
        p.y = p.floor + (water ? 0.048 : 0.14);
        p.vx = cs * out + sn * along * throwDir;
        p.vz = sn * out - cs * along * throwDir;
        p.vy = water ? (0.7 + rand() * 3.73) * k : 0.42 + rand() * (0.78 + churn * 0.28);
        p.mist = mist;
        p.t = 0;
        p.radius = mist ? 0.055 + rand() * 0.082 : 0.002 + rand() ** 3 * (water ? 0.012 : 0.018);
        p.tone = mist ? 1.1 : water ? 0.19 + rand() * 0.78 : rand() * 0.22;
      }
    }
    for (let i = 0; i < live;) {
      const p = pool[i];
      p.t += dt;
      p.vy -= dt * (p.mist ? 4.4 : 9.81);
      p.y += p.vy * dt;
      p.x += dt * p.vx;
      p.z += dt * p.vz;
      if (p.y < p.floor || p.t > 0.89) {
        pool[i] = pool[--live];
        pool[live] = p;
        continue;
      }
      if (p.mist) {
        p.vx += (0.74 - p.vx) * dt * 2;
        p.vz *= 1 - dt * 2;
      }
      points.setXYZ(i, p.x, p.y, p.z);
      style.setXYZ(
        i,
        p.radius + (p.mist ? p.t * 0.235 : 0),
        (p.mist ? 0.13 : 0.84) * (1 - p.t / 0.89),
        p.tone,
      );
      i++;
    }
    if (!live && c.phase === 'ready') style.setXYZ(0, 0, 0, 0);
    geo.setDrawRange(0, live || (c.phase === 'ready' ? 1 : 0));
    if (live || c.phase === 'ready') points.needsUpdate = style.needsUpdate = true;
  };
}
