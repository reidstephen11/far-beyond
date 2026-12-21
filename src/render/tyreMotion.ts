import * as T from 'three';
import type { WheelFit } from './wheelBack';

// Soften the changing highlights on the tread blocks as the wheel spins.
// The sidewall retains its original colour and surface detail.
export function blurTread(material: T.Material, fit: WheelFit, radius: number, exposure: T.Uniform<number>) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|tyre-motion';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.tyreFit = new T.Uniform(new T.Vector2(fit.bead, radius));
    shader.uniforms.tyreExposure = exposure;
    shader.vertexShader =
      'varying vec3 tyreRadial;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntyreRadial = normalMatrix * vec3(0., position.yz);',
      );
    shader.fragmentShader =
      'varying vec3 tyreRadial; uniform vec2 tyreFit; uniform float tyreExposure;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        float wall = (length(tyreRadial) - tyreFit.x) / (tyreFit.y - tyreFit.x);
        float rollBlur = smoothstep(0.09, 0.52, tyreExposure) * smoothstep(0.72, 0.96, wall);
        vec3 radial = normalize(tyreRadial + vec3(1e-7));
        normal = normalize(mix(normal, radial, 0.58 * rollBlur));`,
      );
  };
}
