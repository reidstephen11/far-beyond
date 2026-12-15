import { grain } from './grain.js';
import * as T from 'three';
import { station, level, hills } from './route.js';

// Contact shade stays with the vehicle even where the forest blocks direct sunlight.
export function wetEarth(material) {
  const water = { value: 0 };
  const pose = new T.Vector4(),
    tyre = new Float32Array(8);
  material.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grain() };
    s.uniforms.waterY = water;
    s.uniforms.carPose = { value: pose };
    s.uniforms.tyres = { value: tyre };
    s.vertexShader =
      'attribute float film; varying float gloss; varying vec3 soil;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsoil=position;gloss=film;');
    s.fragmentShader =
      'uniform sampler2D grain;varying float gloss;varying vec3 soil;uniform vec4 carPose;uniform vec2 tyres[4];uniform float waterY;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
       #include <roughnessmap_fragment>
       float wetBank=1.-smoothstep(-.1,.38,soil.y-waterY);
       vec3 patchiness=texture2D(grain,soil.xz*vec2(.127,.087)).rgb;
       float wet=max(wetBank, smoothstep(.18,1.06,gloss + dot(patchiness-.5,vec3(.7,.84,.56))));
       roughnessFactor=mix(.76,.165,wet);
       diffuseColor.rgb*=1.-wet*.24;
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
       float grazing=1.-abs(dot(normal,normalize(vViewPosition)));
       float waterSkin=wet*wet*pow(clamp(grazing,0.,1.),2.);
       outgoingLight+=vec3(.14,.165,.18)*waterSkin*(.32+.95*patchiness.g);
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

// The timber, rocks and signs share a draw call. Tag granite separately so
// painted signs don't acquire the same wet mineral finish.
export function wetGranite(material) {
  material.onBeforeCompile = (s) => {
    s.uniforms.grain = { value: grain() };
    s.vertexShader =
      'attribute float stone; varying float granite; varying vec3 boulder;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n granite=stone;boulder=position;',
      );
    s.fragmentShader =
      'uniform sampler2D grain; varying float granite; varying vec3 boulder;\n' +
      s.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      vec3 veins=texture2D(grain,vec2(boulder.x*.19+boulder.z*.13,boulder.y*.27+boulder.z*.11)).rgb;
      float wetRock=granite*smoothstep(.18,.78,veins.g*.6+veins.r*.4);
      diffuseColor.rgb*=1.+granite*(veins.b-.5)*.55-wetRock*.34;
      roughnessFactor=mix(roughnessFactor,.21,wetRock);
    `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float edge=1.-abs(dot(normal,normalize(vViewPosition)));
      outgoingLight+=vec3(.14,.17,.18)*wetRock*edge*edge;
      #include <opaque_fragment>
    `,
        );
  };
}
