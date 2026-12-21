import * as THREE from 'three';
import { hash2 } from '../sim/world/rng';

/** Seamless value noise in 0..1, `cols` by `rows` cells to the tile. */
export function noise(u: number, v: number, cols: number, rows: number): number {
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

/** One repeatable tile, 64 KiB. R: broad fading. G: rain streaks. B: fine grain. */
export function wearTile(): THREE.DataTexture {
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
 * A touring truck's gloss paint: slightly wavy reflections, a film of dry dust along the lower
 * panels and behind the wheels, and a little haze on top. For trucks whose decals share the paint
 * texture: plain panels carry a UV of -1, so badges, plates and dials stay clean. It is projected
 * in the truck's own metres; `dust` thins the film, and  leaves the simulation's the simulation's mud and damage on top.
 */
export function touringWear(
  material: THREE.MeshPhysicalMaterial,
  axles: readonly [number, number],
  dust = 1,
): void {
  const map = wearTile();
  material.addEventListener('dispose', () => map.dispose());
  const before = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    shader.uniforms.roadTile = { value: map };
    shader.uniforms.roadDusty = { value: dust };
    shader.uniforms.roadAxles = { value: new THREE.Vector2(...axles) };
    shader.vertexShader =
      'attribute float tag;\nvarying vec3 vRoadPos;\nvarying vec3 vRoadFace;\nvarying float vRoadBody;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRoadPos = position;
        vRoadFace = normal;
        // Zone 4 is trim: the cabin, chassis and wheels.
        vRoadBody = tag < 3.5 ? 1.0 : 0.0;`,
      );
    shader.fragmentShader =
      `varying vec3 vRoadPos;
      varying vec3 vRoadFace;
      varying float vRoadBody;
      uniform sampler2D roadTile;
      uniform vec2 roadAxles;
      uniform float roadDusty;
      ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 roadFace = normalize(vRoadFace);
        vec3 roadSide = abs(roadFace);
        vec2 roadUv = roadSide.y > 0.7 ? vRoadPos.xz :
          (roadSide.x > roadSide.z ? vRoadPos.zy : vRoadPos.xy + vec2(0.37, 0.0));
        vec3 roadBroad = texture2D(roadTile, roadUv * 0.47).rgb - 0.5;
        vec3 roadFine = texture2D(roadTile, roadUv * 2.1).rgb - 0.5;
        float roadOn = vRoadBody;
        #ifdef USE_MAP
          roadOn *= step(vMapUv.x, -0.5);
        #endif
        float roadDust;
        {
          float upright = 1.0 - smoothstep(0.3, 0.7, roadSide.y);
          // Each tyre throws dust up the panel behind it.
          vec2 behind = vRoadPos.z - roadAxles;
          float thrown = max(smoothstep(0.1, 0.5, behind.x) * (1.0 - smoothstep(0.6, 1.5, behind.x)),
            smoothstep(0.1, 0.5, behind.y));
          float edge = 0.4 + 0.14 * thrown + 0.42 * roadBroad.r + 0.12 * roadFine.b;
          float low = upright * (1.0 - smoothstep(edge - 0.52, edge + 0.14, vRoadPos.y));
          float streak = texture2D(roadTile, roadUv * vec2(1.4, 0.5)).g - 0.5;
          float film = smoothstep(0.7, 0.95, roadFace.y) * (0.13 + 0.25 * max(0.0, roadBroad.r + 0.3 * roadFine.b));
          roadDust = roadOn * clamp(0.44 * low * (1.0 - 0.7 * max(0.0, streak)) + film + 0.05 * upright, 0.0, 0.6) * roadDusty;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.14, 0.105), roadDust);
        }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.85, roadDust);`,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `#include <metalnessmap_fragment>
        metalnessFactor *= 1.0 - roadDust;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        // Pressed steel is never quite flat, so long reflections waver.
        normal = normalize(normal + (viewMatrix * vec4(0.045 * roadBroad.rgr * roadOn, 0.0)).xyz);`,
        )
        .replace(
          '#include <lights_physical_fragment>',
          `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= 1.0 - roadDust;
          material.clearcoatRoughness = min(1.0, material.clearcoatRoughness + 0.5 * roadDust);
        #endif`,
        );
  };
}
