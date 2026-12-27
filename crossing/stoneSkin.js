// Weathering on the loose rocks beside the track: grain, dark seams, pale lichen and moss on top.
import { grain } from '../tasmania/grain.js';

export function stoneSkin(material) {
  material.customProgramCacheKey = () => 'stone-skin';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.stoneGrain = { value: grain() };
    shader.vertexShader =
      'varying vec3 stoneAt;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        stoneAt=position;
        #ifdef USE_INSTANCING
          stoneAt=(instanceMatrix*vec4(position,1.)).xyz;
        #endif`,
      );
    shader.fragmentShader =
      'varying vec3 stoneAt; uniform sampler2D stoneGrain; vec3 stoneBump;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 facet=normalize(cross(dFdx(stoneAt),dFdy(stoneAt)));
          // Lay the grain along whichever way the face points.
          vec2 lie=abs(facet.y)>.6 ? stoneAt.xz : (abs(facet.x)>abs(facet.z) ? stoneAt.zy : stoneAt.xy);
          vec3 broad=texture2D(stoneGrain,lie*.43).rgb, close=texture2D(stoneGrain,lie*1.9+.31).rgb;
          float seam=1.-smoothstep(.0,.05,abs(broad.r-.44+.3*(close.g-.5)));
          vec3 stone=mix(diffuseColor.rgb,vec3(dot(diffuseColor.rgb,vec3(.42,.42,.16)))*vec3(1.13,1.,.8),.85);
          stone*=(.5+.62*close.g+.42*broad.r)*(1.-.28*seam);
          float up=abs(facet.y);
          stone=mix(stone,vec3(.36,.37,.28),smoothstep(.6,.72,broad.b*.5+close.r*.55)*.5);
          stone=mix(stone,vec3(.085,.11,.035)*(.6+close.g),smoothstep(.55,.95,up)*smoothstep(.42,.58,broad.r*.6+close.g*.45)*.85);
          diffuseColor.rgb=stone;
          stoneBump=close-.5+.6*(broad-.5);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          normal=normalize(normal+stoneBump*.85);`,
        );
  };
  return material;
}
