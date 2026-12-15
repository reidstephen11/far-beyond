import * as T from 'three';
import { mulberry32 } from '../sim/world/rng';
import { VehicleMaterial as M } from './vehicleGeometry';

/** A single mask for all makes. Red is exposed metal, green is a fracture,
 * blue the area where the centre of a shattered pane has fallen out. */
function marks() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const c = tile.getContext('2d')!;
  const rand = mulberry32(914);
  c.fillRect(0, 0, 512, 512);
  c.translate(256, 256);
  c.globalCompositeOperation = 'lighter';

  // Parallel gouges with ragged, tapering ends. Leave islands of paint
  // between the gouges and little flakes scattered along their edges.
  for (let i = 0; i < 56; i++) {
    const y = (rand() + rand() - 1) * 106;
    const x = (rand() - 0.5) * 148;
    const w = (36 + rand() * 152) * (1 - Math.abs(y) / 165);
    const thickness = 0.5 + rand() ** 3 * 3.7;
    c.fillStyle = 'rgba(255,0,0,' + (0.21 + rand() * 0.62) + ')';
    c.beginPath();
    for (let j = -12; j <= 12; j++) {
      const f = j / 12;
      const u = x + w * f,
        v = y + f * f * 4 + (rand() - 0.5) * 3;
      c.lineTo(u, v - thickness * (1 - f * f));
      if (rand() < 0.3) c.fillRect(u, v + rand() * 13 - 6, 1 + rand() * 5, 0.7 + rand() * 2);
    }
    c.lineTo(x, y + thickness);
    c.fill();
  }

  // Fractures spread in uneven spokes. Short cracks link individual
  // spokes, leaving a jagged rim and a few splinters still in the frame.
  const spokes = 35;
  const point = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r] as const;
  const rays = Array.from({ length: spokes }, (_, i) => {
    const a = (i + rand() * 0.68) * ((2 * Math.PI) / spokes);
    const length = 128 + 115 * rand();
    return [0, 14, 29, 51, 79, 113, 151, 194, 239].map((r) =>
      point(a + (rand() - 0.5) * 0.118, Math.min(length, r * (0.83 + 0.18 * rand()))),
    );
  });
  c.beginPath();
  for (const ray of rays) c.lineTo(...ray[rand() < 0.45 ? 4 : 5]);
  c.closePath();
  c.fillStyle = 'blue';
  c.fill();
  for (let i = 0; i < rays.length; i++) {
    const ray = rays[i],
      next = rays[(i + 1) % spokes];
    for (let j = 1; j < ray.length; j++) {
      c.strokeStyle = 'rgba(0,255,0,' + (0.55 + rand() * 0.45) + ')';
      c.lineWidth = (0.85 + rand() * 2.55) * (1.25 - j * 0.088);
      c.beginPath();
      c.moveTo(...ray[j - 1]);
      c.lineTo(...ray[j]);
      if (rand() < 1.12 - j * 0.14) c.lineTo(...next[j]);
      c.stroke();
      if (rand() < 0.42) {
        c.beginPath();
        c.moveTo(...ray[j - 1]);
        c.lineTo(...ray[j]);
        c.lineTo(...next[j]);
        c.fillStyle = 'rgba(0,255,0,' + (0.04 + rand() * 0.19) + ')';
        c.fill();
      }
    }
  }
  return new T.CanvasTexture(tile);
}

const scratch = `
  // A dark torn edge and a narrow glint along the exposed metal.
  float line = texture2D(wearTile, uv).r;
  float edge = texture2D(wearTile, uv + vec2(0., .009)).r;
  float fleck = texture2D(wearTile, fract(uv * 5.73)).r;
  vec3 metal = vec3(.21,.205,.18) * (.48 + .65 * line + fleck);
  gl_FragColor.rgb *= 1. - .96 * edge * wear.z;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, metal, line * wear.z);
`;
const windowGlass = `
  vec3 crack = texture2D(wearTile, uv).rgb;
  if (wear.z > .5 && crack.b > .5) discard;
  float frost = min(1., crack.g * 1.45);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.76,.89,.94), frost);
  // From inside, omit the tint and reflections. Leave only the fracture lines.
  gl_FragColor.a = insideCab ? .52*frost : mix(gl_FragColor.a, 1., frost);
`;
const lens = `
  // Stop the bulb shining through. Keep small bright reflector shards.
  float chip = texture2D(wearTile, fract(uv)).g;
  gl_FragColor.rgb = vec3(.014,.018,.022) + vec3(.47,.51,.53) * chip * chip;
`;

/** Damage is part of the existing draw, so marks stay on the metal through
 * mud, reflections and shadows. Wheels and instruments have no wear attribute. */
export function addDamageMarks(materials: T.Material[], cockpit: { value: boolean }) {
  let tile: T.CanvasTexture | undefined;
  for (const slot of [
    M.Paint,
    M.Metal,
    M.Rubber,
    M.Glass,
    M.Red,
    M.Amber,
    M.Headlamp,
    M.DrivingLamp,
    M.Lamp,
  ]) {
    const mat = materials[slot];
    const before = mat.onBeforeCompile,
      key = mat.customProgramCacheKey();
    const effect = slot === M.Glass ? windowGlass : slot <= M.Rubber ? scratch : lens;
    mat.customProgramCacheKey = () =>
      key + '|damage-' + (effect === scratch ? 'paint' : effect === lens ? 'lamp' : 'glass');
    mat.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      if (slot === M.Glass) shader.uniforms.insideCab = cockpit;
      shader.uniforms.wearTile = { value: (tile ??= marks()) };
      shader.vertexShader =
        'attribute vec3 bodyMark; varying vec3 wear;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nwear = bodyMark;');
      shader.fragmentShader =
        (slot === M.Glass ? 'uniform bool insideCab;\n' : '') +
        'uniform sampler2D wearTile; varying vec3 wear;\n' +
        shader.fragmentShader.replace(
          '#include <tonemapping_fragment>',
          `
          ${slot === M.Glass ? 'if (insideCab && wear.z<=.0) discard;' : ''}
          if (wear.z > .0) {
            vec2 uv = wear.xy;
            ${effect}
          }
          #include <tonemapping_fragment>
        `,
        );
    };
  }
  return () => tile?.dispose();
}
