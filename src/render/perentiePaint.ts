import * as THREE from 'three';
import { hash2 } from '../sim/world/rng';

/** Australian Army finishes on the Perentie: flat green paint, olive canvas, black bars, galvanised chassis. */
export const perentieColors = {
  paint: new THREE.Color('#4D5A3B'),
  canvas: new THREE.Color('#62624A'),
  bar: new THREE.Color('#272B26'),
  galv: new THREE.Color('#8C908A'),
};

/** Seamless value noise in 0..1, `cols` by `rows` cells to the tile. */
function noise(u: number, v: number, cols: number, rows: number): number {
  const x = u * cols,
    y = v * rows;
  const i = Math.floor(x),
    j = Math.floor(y);
  const tx = THREE.MathUtils.smoothstep(x - i, 0, 1),
    ty = THREE.MathUtils.smoothstep(y - j, 0, 1);
  const at = (a: number, c: number) => hash2(a % cols, c % rows, cols * 7 + rows);
  const row = (c: number) => THREE.MathUtils.lerp(at(i, c), at(i + 1, c), tx);
  return THREE.MathUtils.lerp(row(j), row(j + 1), ty);
}

/** Uneven fading for the canvas: broad stains with a little wear, about 1. */
export function canvasFade(x: number, z: number): number {
  const u = ((x + 4) / 8) % 1,
    v = ((z + 4) / 8) % 1;
  return 0.86 + 0.16 * noise(u, v, 23, 19) + 0.12 * noise(u, v, 71, 67);
}

/** One repeatable tile, 64 KiB. R: broad fading. G: rain streaks. B: fine brush and dust grain. */
function enamelTile(): THREE.DataTexture {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size,
        i = (y * size + x) * 4;
      pixels[i] = 255 * (0.55 * noise(u, v, 4, 4) + 0.3 * noise(u, v, 9, 9) + 0.15 * noise(u, v, 23, 23));
      pixels[i + 1] = 255 * (0.65 * noise(u, v, 43, 3) + 0.35 * noise(u, v, 19, 2));
      pixels[i + 2] = 255 * (0.5 * noise(u, v, 61, 61) + 0.5 * hash2(x, y, 31));
      pixels[i + 3] = 255;
    }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

/**
 * Brushed Army enamel over hand-fitted alloy panels: faded on top, streaked and dusty down the
 * sides, with slightly uneven reflections. It is projected in the truck's own metres, so it stays
 * put as the truck moves, and only green paint takes it. The simulation's mud goes over the top.
 */
export function perentieFinish(material: THREE.MeshPhysicalMaterial): void {
  const map = enamelTile();
  material.addEventListener('dispose', () => map.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.armyEnamel = { value: map };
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
      'varying vec3 vArmyPos;\nvarying vec3 vArmyFace;\nvarying float vArmyBody;\nuniform sampler2D armyEnamel;\n' +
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
        {
          float top = vArmyBody * smoothstep(0.7, 0.95, normalize(vArmyFace).y);
          float upright = vArmyBody * (1.0 - smoothstep(0.3, 0.7, armyFace.y));
          vec3 worn = diffuseColor.rgb * (1.0 + 0.34 * armyBroad.r + 0.13 * armyFine.b);
          // Sun takes the green out of the bonnet and wing tops first.
          float chalk = clamp(0.13 + 0.3 * top + 0.5 * armyBroad.r, 0.0, 0.5);
          worn = mix(worn, vec3(dot(worn, vec3(0.3, 0.59, 0.11))) * vec3(1.16, 1.13, 0.95), chalk);
          float streak = texture2D(armyEnamel, armyUv * vec2(1.3, 0.55)).g - 0.5;
          worn *= 1.0 - upright * 0.42 * max(0.0, streak);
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
