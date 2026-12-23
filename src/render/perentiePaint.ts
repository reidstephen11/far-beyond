import * as THREE from 'three';
import { noise, wearTile } from './wornPaint';

/** Australian Army finishes on the Perentie: flat green paint, olive canvas, black bars, galvanised chassis. */
export const perentieColors = {
  paint: new THREE.Color('#4D5A3B'),
  canvas: new THREE.Color('#62624A'),
  bar: new THREE.Color('#272B26'),
  galv: new THREE.Color('#8C908A'),
};

const ARMY_GREEN = perentieColors.paint.getHex();

/** Uneven fading for the canvas: broad stains with a little wear, about 1. */
export function canvasFade(x: number, z: number): number {
  const u = ((x + 4) / 8) % 1,
    v = ((z + 4) / 8) % 1;
  return 0.86 + 0.16 * noise(u, v, 23, 19) + 0.12 * noise(u, v, 71, 67);
}

/**
 * Brushed Army enamel over hand-fitted alloy panels: faded on top, streaked and dusty down the
 * sides, with slightly uneven reflections. It is projected in the truck's own metres, so it stays
 * put as the truck moves, and only the paint takes it. The simulation's mud goes over the top.
 */
export function perentieFinish(material: THREE.MeshPhysicalMaterial): void {
  const map = wearTile();
  // A repainted truck weathers wherever its new colour is. Army green keeps its own test.
  const stock = perentieColors.paint.getHex() === ARMY_GREEN;
  const { r, g, b } = perentieColors.paint;
  const coat = new THREE.Vector4(r, g, b, stock ? 0 : 1);
  material.userData.coat = coat;
  material.addEventListener('dispose', () => map.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.armyEnamel = { value: map };
    shader.uniforms.armyCoat = { value: coat };
    shader.vertexShader =
      'attribute float tag;\nvarying vec3 vArmyPos;\nvarying vec3 vArmyFace;\nvarying float vArmyBody;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vArmyPos = position;
        vArmyFace = normal;
        // Zone 4 is trim, which includes the wheels. They turn, so they take no up or down.
        vArmyBody = tag < 3.5 ? 1.0 : 0.0;`,
      );
    shader.fragmentShader =
      'varying vec3 vArmyPos;\nvarying vec3 vArmyFace;\nvarying float vArmyBody;\nuniform sampler2D armyEnamel;\nuniform vec4 armyCoat;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 armyFace = abs(normalize(vArmyFace));
        vec2 armyUv = armyFace.y > 0.7 ? vArmyPos.xz :
          (armyFace.x > armyFace.z ? vArmyPos.zy : vArmyPos.xy + vec2(0.37, 0.0));
        vec3 armyBroad = texture2D(armyEnamel, armyUv * 0.43).rgb - 0.5;
        vec3 armyFine = texture2D(armyEnamel, armyUv * 1.9).rgb - 0.5;
        // Other colours in this material (galvanising and mud) are left alone.
        float enamel = smoothstep(0.004, 0.02, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
        if (armyCoat.w > 0.5) enamel = smoothstep(0.985, 0.998,
          dot(normalize(diffuseColor.rgb + 1e-5), normalize(armyCoat.rgb)));
        {
          float top = vArmyBody * smoothstep(0.7, 0.95, normalize(vArmyFace).y);
          float upright = vArmyBody * (1.0 - smoothstep(0.3, 0.7, armyFace.y));
          vec3 worn = diffuseColor.rgb * (1.0 + 0.34 * armyBroad.r + 0.13 * armyFine.b);
          // Sun takes the green out of the bonnet and wing tops first.
          float chalk = clamp(0.13 + 0.3 * top + 0.5 * armyBroad.r, 0.0, 0.5);
          worn = mix(worn, vec3(dot(worn, vec3(0.3, 0.59, 0.11))) * vec3(1.16, 1.13, 0.95), chalk);
          float streak = texture2D(armyEnamel, armyUv * vec2(1.3, 0.55)).g - 0.5;
          // Streaks this strong look like timber on lighter colours than the Army's.
          worn *= 1.0 - upright * mix(0.42, 0.12, armyCoat.w) * max(0.0, streak);
          // Dry dust hangs below the waist and thins out up the panel.
          float dust = upright * (1.0 - smoothstep(-0.02, 0.5, vArmyPos.y + 0.5 * armyBroad.r + 0.16 * armyFine.b));
          worn = mix(worn, vec3(0.17, 0.125, 0.075), 0.3 * dust + 0.14 * (1.0 - vArmyBody));
          diffuseColor.rgb = mix(diffuseColor.rgb, worn, enamel);
        }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor *= 1.0 + enamel * (0.35 * armyBroad.r + 0.2 * armyFine.b);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        // Thin alloy sheet is never quite flat.
        normal = normalize(normal + (viewMatrix * vec4(0.11 * armyBroad.rgr + 0.025 * armyFine.brb, 0.0)).xyz * enamel);`,
        );
  };
}
