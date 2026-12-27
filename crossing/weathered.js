import { grain } from '../tasmania/grain.js';

/**
 * Old timber: grain, cracks and sun-bleached patches running up the length (y) of each post.
 * `strength` is lower for paint. Merged shapes can give the direction with a `board` attribute.
 */
export function weathered(material, strength = 1, boards = false) {
  const previous = material.onBeforeCompile;
  material.customProgramCacheKey = () => `weathered-${strength}-${boards}`;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.timberGrain = { value: grain() };
    shader.vertexShader =
      `varying vec3 timberAt;${boards ? ' attribute vec3 board;' : ''}\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\ntimberAt=${boards ? 'board' : 'position'};
        #ifndef USE_INSTANCING
          // No two posts alike.
          timberAt.y+=${boards ? '0.' : 'fract(modelMatrix[3].x*.31+modelMatrix[3].z*.17)*9.'};
        #endif`,
      );
    shader.fragmentShader =
      'varying vec3 timberAt; uniform sampler2D timberGrain;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float across=timberAt.x+1.3*timberAt.z;
          vec3 wide=texture2D(timberGrain,vec2(across*3.1,timberAt.y*.1)).rgb;
          vec3 fine=texture2D(timberGrain,vec2(across*8.+wide.r*.05,timberAt.y*.13+.37)).rgb;
          float streak=(wide.g-.5)*.9+(fine.g-.5)*1.1;
          float crack=smoothstep(.62,.72,fine.r*.55+wide.b*.5);
          vec3 old=diffuseColor.rgb*(1.+streak*1.3);
          // Sun and rain turn the raised grain grey.
          float grey=dot(old,vec3(.35,.5,.15));
          old=mix(old,vec3(1.22,1.14,1.02)*grey*1.25,.62*smoothstep(.36,.66,wide.r+.4*streak));
          old*=1.-.5*crack;
          diffuseColor.rgb=mix(diffuseColor.rgb,old,${strength.toFixed(2)});
        }`,
      );
  };
  return material;
}
