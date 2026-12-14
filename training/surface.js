import { tyrePrints } from '../playground/imprints.js';
import { sandstoneMap } from '../crossing/sandstoneView.js';
export function surfaceLight(mesh) {
  const prints = tyrePrints(true),
    grain = sandstoneMap();
  mesh.userData.prints = prints.update;
  mesh.material.customProgramCacheKey = () => 'coastal-road';
  mesh.material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      'varying vec3 wp,layers; attribute vec3 zone;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nwp=position;layers=zone;',
      );
    shader.fragmentShader =
      'varying vec3 wp,layers; uniform sampler2D grain;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
   vec2 uvSoil=wp.xz;
   vec3 lo=texture2D(grain,uvSoil*.168).rgb-.5;
   vec3 hi=texture2D(grain,uvSoil*.634+lo.xy*.036).rgb-.5;
   vec3 grit=texture2D(grain,uvSoil*1.71).rgb-.5;
   float stone=1.+.84*lo.r+.36*lo.g+.69*hi.r+.9*hi.b+.49*grit.b;
   float wave=wp.z*24.+wp.x*6.+sin(wp.x*3.3+wp.z*1.4)*1.4+sin(wp.x*1.3)*2.+lo.r*3.;
   float ripple=sin(wave)+.38*sin(wave*2.+.7);
   float amp=smoothstep(-.22,.23,lo.g)*(1.-layers.z*.86)*smoothstep(.02,.54,wp.y);
   float bright=mix(stone,1.+.27*lo.r+.19*hi.b+.34*grit.b+.101*ripple*amp,layers.x);
   float slick=clamp(.54+.46*layers.z+.72*hi.r+.46*lo.g,0.,1.)*layers.y;
   diffuseColor.rgb*=clamp(mix(bright,.87+.73*lo.r+.94*hi.r+.47*hi.b+.58*grit.b,layers.y),.33,1.7);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
    vec3 grainN=vec3(hi.b+grit.r,0.,hi.g+grit.b)*mix(.34,.14,layers.x);
    grainN.z+=cos(wave)*amp*layers.x*.115;
    normal=normalize(normal+mat3(viewMatrix)*grainN);`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
    roughnessFactor=mix(.93,.21,max(slick,(1.-smoothstep(.03,.26,wp.y))*layers.x));`,
        );
    prints.shade(shader);
  };
}
