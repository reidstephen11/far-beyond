import * as T from 'three';
import type { WheelFit } from './wheelBack';

// Integrate a stripe around the axle over the shutter interval. The area stays
// constant as the stripe stretches, even when it crosses the angle seam.
const markings = `
varying vec3 tyrePoint; varying vec3 tyreRadial;
uniform vec3 tyreFit;
uniform float tyreExposure;
float paintArc(float angle, float centre, float width, float sweep) {
  float d = abs(mod(angle - centre + 3.141593, 6.283185) - 3.141593);
  return clamp((0.5 * (width + sweep) - d) / sweep, 0.0, min(1.0, width / sweep));
}
`;
const paint = `
float sideRadius = length(tyrePoint.yz);
float wall = (sideRadius - tyreFit.x) / (tyreFit.y - tyreFit.x);
float wallAA = clamp(fwidth(wall), 0.015, 0.15);
float side = smoothstep(0.35, 0.75, tyrePoint.x / tyreFit.z);
float band = side * smoothstep(0.32-wallAA, 0.32+wallAA, wall)
                  * (1.0-smoothstep(0.68-wallAA, 0.68+wallAA, wall));
float phase = atan(tyrePoint.z, tyrePoint.y) - 0.11 * (wall - 0.5);
float sweep = max(tyreExposure, max(0.004, fwidth(sideRadius) / max(0.01, sideRadius)));
float chalk = paintArc(phase, 0.0, 0.19, sweep) + paintArc(phase, 0.205, 0.065, sweep);
float ochre = paintArc(phase, 2.53, 0.145, sweep);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.72,0.56), band * chalk * 0.88);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.94,0.39,0.065), band * ochre * 0.87);
`;

export function markTyre(material: T.Material, fit: WheelFit, radius: number, exposure: T.Uniform<number>) {
  const previous = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '|tyre-motion';
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.uniforms.tyreFit = new T.Uniform(new T.Vector3(fit.bead, radius, fit.halfWidth));
    shader.uniforms.tyreExposure = exposure;
    shader.vertexShader =
      'varying vec3 tyrePoint; varying vec3 tyreRadial;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntyrePoint = position; tyreRadial = normalMatrix * vec3(0., position.yz);',
      );
    shader.fragmentShader =
      markings +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + paint)
        // Reduce flicker from alternating tread blocks as they pass the same pixel.
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        float rollBlur = smoothstep(0.09, 0.52, tyreExposure) * smoothstep(0.72, 0.96, wall);
        vec3 radial = normalize(tyreRadial + vec3(1e-7));
        normal = normalize(mix(normal, radial, 0.58 * rollBlur));`,
        );
  };
}
