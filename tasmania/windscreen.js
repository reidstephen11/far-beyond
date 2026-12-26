import * as T from 'three';
import { stream } from '../crossing/fracture.js';

// Lower edge, upper edge, width and horizontal pivot positions in vehicle space.
// Blades pivot on the same plane as the water, even when looking round the cab.
const screens = {
  bronco: [0.846, -0.382, 1.274, -0.152, 1.376, [-0.31, 0.27]],
  bigbronco: [1.0, -0.735, 1.435, -0.452, 1.36, [-0.5, 0.1]],
  f150: [0.93, -0.895, 1.365, -0.612, 1.36, [-0.5, 0.1]],
  prado: [0.84, -0.99, 1.272, -0.335, 1.32, [-0.5, 0.1]],
  xlt: [0.806, -1.08, 1.208, -0.4, 1.34, [-0.5, 0.1]],
  rangie: [0.675, -0.645, 1.2, -0.202, 1.3, [-0.5, 0.1]],
  sooty80: [0.775, -0.69, 1.205, -0.215, 1.478, [-0.5, 0.1]],
  shortie: [0.944, -0.268, 1.322, -0.164, 1.336, [0.385, -0.115]],
  perentie: [0.842, -0.779, 1.282, -0.704, 1.431, [-0.52, 0.16]],
  ranger: [0.842, -1.109, 1.232, -0.455, 1.571, [-0.56, 0.13]],
  rodeo: [0.739, -1.022, 1.187, -0.466, 1.423, [-0.5, 0.12]],
  willys: [0.747, -0.199, 1.098, -0.084, 1.162, [-0.296, 0.296]],
  jeep: [0.801, -0.52, 1.222, -0.29, 1.327, [-0.474, 0.117]],
  gq: [0.824, -0.775, 1.208, -0.522, 1.47, [-0.518, 0.139]],
  triton: [0.764, -1.021, 1.245, -0.463, 1.414, [-0.49, 0.12]],
};
export function windscreen(model, id, rain = 1) {
  const [y, z, top, back, width, pivots] = screens[id];
  const h = Math.hypot(top - y, back - z);
  // Keep the original wiper coordinates. Send short strokes to the GPU instead
  // of repainting and uploading an entire transparent windscreen every frame.
  const w = 960,
    d = Math.round((w * h) / width),
    count = Math.round(1670 * rain);
  const blades = [
    [0, 0.61, 5, 2],
    [0.09, 1, 9, 3],
    [0.21, 0.87, 2, 4],
  ];
  const capacity = count + pivots.length * blades.length;
  const geometry = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(1, 1);
  geometry.setIndex(quad.index);
  geometry.setAttribute('position', quad.attributes.position);
  const ends = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  const ink = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('ends', ends);
  geometry.setAttribute('ink', ink);
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), Math.hypot(width, h) * 0.5);
  geometry.instanceCount = 0;
  const pane = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: {
        pixels: { value: new T.Vector2(w, d) },
        size: { value: new T.Vector2(width, h) },
        paint: { value: [0x111a1d, 0x5e3820, 0x25282b, 0x111519, 0x656b68].map((rgb) => new T.Color(rgb)) },
      },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
      uniform vec2 pixels, size;
      attribute vec4 ends;
      attribute vec2 ink;
      varying vec2 paneUV;
      varying vec4 stroke;
      varying float kind;
      void main(){
        vec2 delta = ends.zw - ends.xy;
        float len = length(delta), r = ink.x * .5;
        vec2 along = delta / len;
        vec2 local = position.xy * (vec2(len,0.) + 2. * (r+1.)) + vec2(.5*len,0.);
        vec2 point = ends.xy + local.x * along + local.y * vec2(-along.y,along.x);
        paneUV = point / pixels;
        stroke = vec4(local,len,r);
        kind = ink.y;
        vec2 pos = (paneUV - .5) * size * vec2(1.,-1.);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos,0.,1.);
      }`,
      fragmentShader: `
      uniform vec3 paint[5];
      varying vec2 paneUV;
      varying vec4 stroke;
      varying float kind;
      void main(){
        vec2 offset = vec2(stroke.x - clamp(stroke.x,0.,stroke.z),stroke.y);
        float distanceToEdge = length(offset) - stroke.w;
        float aa = clamp(.5*fwidth(distanceToEdge),.35,1.);
        float mask = 1. - smoothstep(-aa,aa,distanceToEdge);
        if(any(lessThan(paneUV,vec2(0.))) || any(greaterThan(paneUV,vec2(1.)))) discard;
        vec3 colour = paint[int(kind+.5)];
        float alpha = kind < .5 ? .37 : (kind < 1.5 ? .69 : 1.);
        if(kind < 1.5){
          float glint = 1. - smoothstep(.15,.74,length(stroke.xy/stroke.w + vec2(.32,.07)));
          colour = mix(colour,vec3(.93,.96,1.),glint*.84);
          alpha = mix(alpha,.82,glint);
        }
        gl_FragColor = vec4(colour, mask*alpha);
        #include <colorspace_fragment>
      }`,
    }),
  );
  pane.position.set(0, (top + y) / 2, (z + back) / 2 + 0.007);
  pane.rotation.x = Math.atan2(back - z, top - y);
  // The FJ40's blades park towards the left, the passenger's side on a right-hand-drive truck.
  const side = id === 'shortie' ? -1 : 1;
  pane.scale.x = side;
  pane.renderOrder = 6;
  model.bodyGroup.add(pane);
  const rand = stream(643),
    beads = [];
  const reset = (a) => {
    a.mud = false;
    a.x = rand() * w;
    a.y = rand() * d;
    a.size = 0.6 + rand() ** 2 * 2.45;
    a.speed = rand() ** 4 * 68;
    a.delay = rand() * 0.94;
  };
  for (let i = 0; i < count; i++) {
    const bead = {};
    reset(bead);
    bead.delay = 0;
    beads.push(bead);
  }
  const px = pivots.map((p) => w * (0.5 + (side * p) / width)),
    radius = Math.min(0.93 * d, w * 0.38);
  // The MB's two short blades hang from the top rail, one per pane. The Bronco's hang there too.
  const overhead = id === 'willys' || id === 'bronco';
  const rest = overhead ? 0.55 : 0.18;
  let time = 0,
    prev = rest;
  return (dt, visible, c) => {
    pane.visible = visible;
    if (!visible) return;
    time += dt;
    const angle = rest + (overhead ? Math.PI / 2 - rest : 0.93) * (1 - Math.cos((2 + 3.12 * rain) * time));
    let index = 0;
    const low = Math.min(angle, prev) - 0.019,
      high = Math.max(angle, prev) + 0.019;
    const leftX = Math.cos(low),
      leftY = Math.sin(low),
      rightX = Math.cos(high),
      rightY = Math.sin(high);
    for (const b of beads) {
      if ((b.delay -= dt) > 0) continue;
      if (c.depth > 0.12 && Math.abs(c.v) > 2.1 && !b.mud && rand() < dt * 0.027) {
        b.mud = true;
        b.size *= 2.24;
        b.y = d * (0.6 + 0.4 * rand());
        b.speed += 31;
      }
      b.y += dt * b.speed;
      b.x += dt * b.speed * 0.14;
      if (b.y > d + 2) {
        reset(b);
        continue;
      }
      let wiped = false;
      for (const x of px) {
        // Cross products test the swept wedge without two angles per drop.
        const dx = b.x - x,
          dy = overhead ? b.y + 3 : d + 3 - b.y;
        const r2 = dx * dx + dy * dy;
        if (
          r2 < radius * radius &&
          r2 > radius * radius * 0.09 * 0.09 &&
          dy * leftX > dx * leftY &&
          dy * rightX < dx * rightY
        ) {
          wiped = true;
          break;
        }
      }
      if (wiped) {
        reset(b);
        continue;
      }
      ends.setXYZW(index, b.x, b.y, b.x - 0.4, b.y - b.size * (0.37 + b.speed * 0.057));
      ink.setXY(index++, b.size * 1.77, b.mud ? 1 : 0);
    }
    const x = radius * Math.cos(angle),
      y = (overhead ? radius : -radius) * Math.sin(angle),
      origin = overhead ? -3 : d + 3;
    for (const pivot of px) {
      for (const [start, end, wide, tint] of blades) {
        ends.setXYZW(index, pivot + x * start, origin + y * start, pivot + x * end, origin + y * end);
        ink.setXY(index++, wide, tint);
      }
    }
    geometry.instanceCount = index;
    ends.needsUpdate = ink.needsUpdate = true;
    prev = angle;
  };
}
