import * as T from 'three';
import { station, level, hills } from './route.js';

// Contact shade stays with the vehicle even where the forest blocks direct sunlight.
export function wetEarth(material) {
  const water = { value: 0 };
  const pose = new T.Vector4(),
    tyre = new Float32Array(8);
  material.onBeforeCompile = (s) => {
    s.uniforms.waterY = water;
    s.uniforms.carPose = { value: pose };
    s.uniforms.tyres = { value: tyre };
    s.vertexShader =
      'varying vec3 soil;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsoil=position;');
    s.fragmentShader =
      'varying vec3 soil;uniform vec4 carPose;uniform vec2 tyres[4];uniform float waterY;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       float wetBank=1.-smoothstep(-.1,.38,soil.y-waterY);
       roughnessFactor=mix(.62,.22,wetBank);
       diffuseColor.rgb*=1.-wetBank*.25;
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
       vec2 off=soil.xz-carPose.xy;
       vec2 q=vec2(dot(off,carPose.zw),dot(off,vec2(-carPose.w,carPose.z)))*vec2(.48,.94);
       float shadow=1.-.63*exp(-1.3*dot(q,q));
       for(int i=0;i<4;i++){
         vec2 contact=tyres[i]-soil.xz;
         shadow*=1.-.65*exp(-dot(contact,contact)*11.);
       }
       outgoingLight*=shadow;
       #include <opaque_fragment>
    `,
        );
  };
  return (c) => {
    const m = station(c.s);
    water.value = hills(m) || (m > 374 && m < 516) ? -60 : level(m);
    pose.set(c.x, -c.s, Math.sin(c.yaw), -Math.cos(c.yaw));
    c.tyres.forEach((w, i) => {
      tyre[2 * i] = w.x;
      tyre[2 * i + 1] = -w.s;
    });
  };
}
