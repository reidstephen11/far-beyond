import * as T from 'three';
import { run } from './sections.js';

// A single 3 cm grid follows the road surface, even down the sides of a rut.
// Accumulate the four contact patches with chevron tread and raised shoulders.
export function tyrePrints(longTrack = false) {
  const origin = { value: 6 };
  const width = longTrack ? 1024 : 512,
    height = 1536,
    scale = 32;
  const data = new Uint8Array(width * height);
  const texture = new T.DataTexture(data, width, height, T.RedFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  let car,
    last = [];
  function update(c) {
    if (car !== c) {
      car = c;
      last = [];
      data.fill(0);
      texture.needsUpdate = true;
    }
    // Slide a 48 m window of impressions along the longer training ground.
    if (longTrack && (c.s - origin.value > 34 || c.s - origin.value < 14)) {
      const next = Math.round(c.s) - 24;
      const shift = Math.min(height, Math.abs(next - origin.value) * scale) * width;
      if (next > origin.value) {
        data.copyWithin(0, shift);
        data.fill(0, data.length - shift);
      } else {
        data.copyWithin(shift, 0);
        data.fill(0, 0, shift);
      }
      origin.value = next;
      texture.needsUpdate = true;
    }
    if (c.phase !== 'driving') return;
    c.tyres.forEach((t, i) => {
      if (!t.contact) {
        last[i] = null;
        return;
      }
      const old = last[i],
        w = c.vehicle.wheels[i];
      const dx = t.x - (old?.x ?? t.x),
        ds = t.s - (old?.s ?? t.s);
      const length = Math.hypot(dx, ds);
      if (old && length < 0.028 && w.spin < 0.12) return;
      const count = Math.min(18, Math.ceil(length * scale) + 1);
      const yaw = c.yaw + (i < 2 ? c.steer : 0),
        sn = Math.sin(yaw),
        cs = Math.cos(yaw);
      const depth = 0.54 + Math.min(0.46, w.sink * 1.8 + w.spin * 0.32);
      for (let n = 0; n < count; n++) {
        const x = width * 0.5 + (t.x - (dx * n) / count) * scale,
          y = (t.s - origin.value - (ds * n) / count) * scale;
        for (let j = Math.floor(y) - 6; j <= y + 6; j++)
          for (let k = Math.floor(x) - 6; k <= x + 6; k++) {
            if (k < 0 || j < 0 || k >= width || j >= height) continue;
            const u = Math.abs((k - x) * cs - (j - y) * sn),
              v = (j - y) * cs + (k - x) * sn;
            if (u > 5.4 || Math.abs(v) > 3.3) continue;
            const tread = Math.sin((v + u * 0.67 + w.rotation * 12) * 1.22);
            const mark = (u < 3.7 ? 0.78 + tread * 0.2 : 0.3) * (1 - 0.025 * v * v);
            const index = j * width + k;
            data[index] = Math.max(data[index], Math.round(255 * mark * depth));
          }
      }
      last[i] = { x: t.x, s: t.s };
      texture.needsUpdate = true;
    });
  }
  const tint = longTrack
    ? 'mix(vec3(.29,.21,.15),vec3(.61,.45,.29),layers.x)'
    : run.kind === 'sand'
      ? 'vec3(.61,.45,.29)'
      : 'vec3(.29,.21,.15)';
  function shade(shader) {
    shader.uniforms.trackStart = origin;
    shader.uniforms.footprint = { value: texture };
    shader.fragmentShader =
      'uniform float trackStart;uniform sampler2D footprint;\n' +
      shader.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `
    vec2 atTyre=vec2(wp.x/${width / scale}.+.5,(-wp.z-trackStart)/48.);
    vec2 px=vec2(1./${width}.,1./1536.);
    float pressed=texture2D(footprint,atTyre).r;
    vec2 lip=vec2(texture2D(footprint,atTyre+vec2(px.x,0.)).r-texture2D(footprint,atTyre-vec2(px.x,0.)).r,
     texture2D(footprint,atTyre-vec2(0.,px.y)).r-texture2D(footprint,atTyre+vec2(0.,px.y)).r);
    diffuseColor.rgb*=mix(vec3(1.),${tint},pressed);
    normal=normalize(normal+mat3(viewMatrix)*vec3(lip.x,0.,lip.y)*.87);
    #include <normal_fragment_maps>`,
      );
  }
  return { update, shade };
}
