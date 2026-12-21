import * as T from 'three';
import { station } from './route.js';
import { grain } from './grain.js';

// Track dirt at each guard separately. A wheel on the gravel lip of a hole
// shouldn't paint the same splash as the wheel buried in the rut.
export function weathering(blackwater = true) {
  const coat = new T.Vector4(0, 0, 0, 0),
    rinse = new T.Vector4(0, 0, 0, 0);
  let run;
  return {
    coat,
    rinse,
    update(c, dt) {
      if (run !== c) {
        run = c;
        coat.set(0, 0, 0, 0);
        rinse.set(0, 0, 0, 0);
      }
      const m = blackwater ? station(c.s) : 0,
        creek = blackwater ? m > 296 && m < 352 : c.depth > 0.08;
      for (let i = 0; i < 4; i++) {
        const tyre = c.tyres[i],
          wheel = c.vehicle.wheels[i];
        const speed = Math.min(1, Math.abs(c.v) * 0.21 + Math.abs(wheel.treadSlip ?? 0) * 0.1);
        const depth = Math.min(1, tyre.depth * 2.6);
        let dirt = coat.getComponent(i),
          wash = rinse.getComponent(i);
        if (creek && depth > 0) {
          const level = Math.min(1, tyre.depth * 1.54);
          wash = Math.max(wash, level * (0.68 + 0.32 * speed));
          dirt *= Math.exp(-dt * depth * (0.26 + 0.64 * speed));
        } else if (tyre.contact) {
          const splash = speed * (depth * 0.47 + Math.max(0, tyre.soft - 0.32) * 0.18);
          dirt += (1 - dirt) * (1 - Math.exp(-dt * splash));
          wash *= Math.exp(-dt * (splash * 1.7 + 0.035));
        }
        coat.setComponent(i, dirt);
        rinse.setComponent(i, wash);
      }
    },
  };
}

export function panels(model, rain = 1, blackwater = true) {
  const state = weathering(blackwater);
  const axles = new T.Vector2(model.wheels[0].pivot.position.z, model.wheels[2].pivot.position.z);
  const paint = model.bodyMaterial,
    previous = paint.onBeforeCompile,
    key = paint.customProgramCacheKey();
  const clock = { value: 0 };
  paint.customProgramCacheKey = () => key + '-tasmanian-rain';
  paint.onBeforeCompile = function (s, renderer) {
    previous.call(this, s, renderer);
    Object.assign(s.uniforms, {
      panelGrain: { value: grain() },
      coating: { value: state.coat },
      washLine: { value: state.rinse },
      panelClock: clock,
      axles: { value: axles },
    });
    s.vertexShader =
      'varying vec3 panelPos;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPos=position;');
    s.fragmentShader =
      `
    varying vec3 panelPos;
    uniform sampler2D panelGrain;
    uniform vec4 coating, washLine;
    uniform vec2 axles;
    uniform float panelClock;
    float byWheel(vec4 v,vec2 f){
      return mix(mix(v.x,v.y,f.x),mix(v.z,v.w,f.x),f.y);
    }
   ` +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
     #include <roughnessmap_fragment>
     float panelMud=0., panelRain=0.;
     {
       vec3 q=panelPos;
       float outside=max(smoothstep(.61,.74,abs(q.x)),smoothstep(1.51,1.78,abs(q.z)));
       vec2 blendWheel=vec2(smoothstep(-.63,.63,q.x),smoothstep(axles.x+.37,axles.y-.26,q.z));
       float coat=byWheel(coating,blendWheel), washed=byWheel(washLine,blendWheel);
       vec2 st=vec2(q.z+.95*q.x,q.y);
       vec3 fleck=texture2D(panelGrain,st*1.18).rgb;
       vec3 grit=texture2D(panelGrain,st*3.8).rgb;
       float dz=min(abs(q.z-axles.x-.43*q.y),abs(q.z-axles.y-.43*q.y));
       float guard=1.-smoothstep(.24,.94,dz);
       float deposit=.13+.49*coat+.21*guard;
       float splash=q.y+.67*(fleck.g-.5)+.45*(grit.b-.5);
       float clean=washed*smoothstep(-.19,.09,washed*.68-splash);
       panelMud=outside*coat*(1.-clean)*(1.-smoothstep(deposit-.26,deposit+.16,splash));
       vec3 mud=mix(vec3(.047,.019,.009),vec3(.22,.099,.039),fleck.g+.36*(grit.b-.5));
       vec2 runUV=vec2(st.x*4.+.025*fleck.r,st.y*.26+panelClock*.043);
       vec3 runs=texture2D(panelGrain,runUV).rgb;
       panelRain=${rain.toFixed(2)}*outside*(1.-panelMud)*smoothstep(.59,.78,runs.g+.15*(runs.b-.5));
       diffuseColor.rgb=mix(diffuseColor.rgb,mud,.92*panelMud);
       diffuseColor.rgb*=1.-.22*panelRain;
       roughnessFactor=mix(mix(roughnessFactor,.12,panelRain),.69,panelMud);
     }
   `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
     outgoingLight+=vec3(.08,.095,.11)*panelRain*(.4+.6*(1.-abs(dot(normal,normalize(vViewPosition)))));
     outgoingLight*=1.-.15*panelMud;
     #include <opaque_fragment>
   `,
        );
  };
  return (c, dt) => {
    clock.value += dt;
    state.update(c, dt);
  };
}
