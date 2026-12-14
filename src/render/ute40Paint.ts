import * as THREE from 'three';
import { hash2 } from '../sim/world/rng';

/**
 * The farm ute's colours: the 40's white gone chalky on the cab and the tray, the bonnet
 * bare rusted steel, black bars and tray fittings, and the split rims painted a rusty tan.
 */
export const ute40Colors = {
  paint: new THREE.Color('#E0DDD0'),
  roof: new THREE.Color('#E6E3D8'),
  rust: new THREE.Color('#885333'),
  tray: new THREE.Color('#D9D6C9'),
  bar: new THREE.Color('#262A28'),
  rubber: new THREE.Color('#252B28'),
  steel: new THREE.Color('#93988F'),
  trim: new THREE.Color('#343D37'),
  rim: new THREE.Color('#8A6B4A'),
  tarp: new THREE.Color('#636452'),
  rope: new THREE.Color('#D7BC87'),
  jack: new THREE.Color('#B03A2A'),
  glass: new THREE.Color('#9CB9B5'),
  red: new THREE.Color('#AE3029'),
  amber: new THREE.Color('#EDA53E'),
  lamp: new THREE.Color('#E3E4CD'),
  chrome: new THREE.Color('#C9CCC6'),
};

/** A seamless tile of pits, flakes and fine grain. Built only for this ute, 64 KiB before mips. */
function patina(): THREE.DataTexture {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const { lerp, smoothstep } = THREE.MathUtils;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const noise = (period: number) => {
        const u = (x * period) / size,
          v = (y * period) / size;
        const i = Math.floor(u),
          j = Math.floor(v);
        const tx = smoothstep(u - i, 0, 1);
        const row = (k: number) => lerp(hash2(i, k, period), hash2((i + 1) % period, k, period), tx);
        return lerp(row(j), row((j + 1) % period), smoothstep(v - j, 0, 1));
      };
      const i = (y * size + x) * 4;
      pixels[i] = 255 * (0.5 * noise(5) + 0.3 * noise(11) + 0.2 * noise(21));
      pixels[i + 1] = 255 * (0.52 * noise(27) + 0.48 * noise(59));
      pixels[i + 2] = 255 * hash2(x, y, 47);
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Project in local metres so the finish stays on the panels as the ute moves. Leave the
 * simulation's dirt and dent attributes intact. Only the existing paint pass samples the tile. */
export function weatherUte(material: THREE.MeshPhysicalMaterial): void {
  const map = patina();
  material.addEventListener('dispose', () => map.dispose());
  material.onBeforeCompile = (shader) => {
    shader.uniforms.utePatina = { value: map };
    shader.vertexShader =
      'varying vec3 vPanel;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPanel = position;');
    shader.fragmentShader =
      'varying vec3 vPanel;\nuniform sampler2D utePatina;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      vec3 p = vPanel;
      // Use a plan projection across the bonnet and deck. On upright faces stretch the
      // fine layer vertically, so the streaks run down both doors and the tailgate.
      bool bonnet = p.z < -0.80 && p.y > 0.719 && p.y < 0.858 && diffuseColor.g < 0.25;
      bool deck = p.z > 0.40 && p.y >= 0.36 && p.y <= 0.401 && diffuseColor.g > 0.15;
      vec2 panel = bonnet || deck ? vec2(p.x, p.z+0.75*p.y) : vec2(p.x+p.z, p.y+0.33*p.z);
      vec2 fine = bonnet || deck ? panel.yx : vec2(p.x-p.z,p.y);
      vec3 pits = texture2D(utePatina, panel*0.81).rgb - 0.5;
      vec3 grain = texture2D(utePatina, fine*vec2(3.84,2.67)).rgb - 0.5;
      float flake = pits.r + 0.47*pits.g + 0.30*grain.r + 0.2*pits.b + 0.12*grain.b;

      // Bare steel, with enamel left on the rolled edges and a darker band along the pressings.
      if (bonnet) {
        float edge = min(0.593 + 0.18*(p.z+2.0) - abs(p.x), min(p.z+2.046,-0.82-p.z));
        float crease = abs(abs(p.x) - 0.33 - (p.z+1.945)*0.094);
        float oxide = smoothstep(-0.22,0.25,flake);
        diffuseColor.rgb *= mix(vec3(0.35,0.41,0.49), vec3(1.62,1.45,1.25), oxide);
        diffuseColor.rgb *= 0.74 + 0.26*smoothstep(0.0,0.019,crease) + grain.b*0.29;
        float remains = flake + 0.40*(1.0-smoothstep(0.0,0.13,edge));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.61,0.56,0.45), 0.87*smoothstep(0.46,0.56,remains));
      } else if (deck) {
        // Ground the fixed load and spare on the steel deck, even with shadows disabled.
        float tyre = length(p.xz - vec2(0.42,2.28)) - 0.35;
        float load = max(abs(p.x-0.33)-0.53, abs(p.z-1.12)-0.61);
        float edge = min(0.87-abs(p.x),min(2.77-p.z,p.z-0.45));
        float occlusion = smoothstep(-0.025,0.10,min(edge,min(tyre,load)));
        diffuseColor.rgb *= vec3(0.8,0.72,0.64)*(0.32+0.64*occlusion+0.26*flake);
      } else {
        // Dust caught under the rolled rails and rust breaking through at the lower seams.
        bool tray = p.z > 0.35;
        float seam = tray ? min(abs(p.y-0.42),abs(p.y-0.634)) :
          min(abs(p.y-0.29),min(abs(p.y-0.74),abs(p.y-1.44)));
        float lip = 1.0-smoothstep(0.0,0.045,seam);
        float dust = 1.0-smoothstep(0.2,0.78,p.y + 0.33*flake);
        float wear = smoothstep(0.14,0.44,diffuseColor.g);
        float rust = smoothstep(0.41,0.54,flake+0.255*lip+0.10*dust);
        vec3 shade = vec3(1.0) - vec3(0.21,0.31,0.4)*dust - 0.15*lip + 0.28*flake;
        diffuseColor.rgb *= mix(vec3(1.0), shade * mix(vec3(1.0),vec3(0.33,0.12,0.045),rust),wear);
      }`,
      );
  };
}
