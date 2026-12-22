import * as T from 'three';
import { cabinLevel } from '../src/sim/vehicle/cabinWater.ts';
import { cabin, cabinShape } from './tyreWater.js';
import { expedition } from '../expeditions/route.js';
import { fraser } from '../fraser/route.js';
import { tas } from '../tasmania/route.js';

function tubGeometry({ halfWidth: w, floor, front, rear }, nose) {
  const outline = [
    [-nose.halfWidth, front],
    [nose.halfWidth, front],
    [w, nose.from],
    [w, rear],
    [-w, rear],
    [-w, nose.from],
  ];
  const y = floor - 0.01,
    top = floor + 0.3,
    points = [];
  const quad = (a, b, c, d) => points.push(...a, ...b, ...c, ...a, ...c, ...d);
  outline.forEach(([x, z], i) => {
    const [u, v] = outline[(i + 1) % outline.length];
    quad([x, y, z], [u, y, v], [u, top, v], [x, top, z]);
  });
  const [a, b, c, d, e, f] = outline.map(([x, z]) => [x, y, z]);
  quad(a, f, c, b);
  quad(f, e, d, c);
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * The water inside the truck. The creek's own surface is left out of the cabin
 * (insideCabin in tyreWater.js) and this one is drawn there at its own height.
 */
export function cabinView(scene, root, space) {
  const { cabinInverse, cabinMin, cabinMax, cabinNose } = cabin;
  cabinMin.value.set(-space.halfWidth, space.floor, space.front);
  cabinMax.value.set(space.halfWidth, space.top, space.rear);
  const nose = space.nose ?? { halfWidth: space.halfWidth, from: space.front + 0.01 };
  cabinNose.value.set(nose.halfWidth, nose.from);
  // Some bodies are open under the dash and beside the footwells, where the creek used to
  // cover the gaps. A dark tub, seen only from inside, stands in for it in deep water.
  const tub = new T.Mesh(
    tubGeometry(space, nose),
    new T.MeshLambertMaterial({ color: 0x14181a, fog: false }),
  );
  tub.name = 'cabin tub';
  tub.visible = false;
  root.add(tub);
  const size = 2 * Math.hypot(space.halfWidth, space.top - space.floor, space.rear - space.front);
  const clock = { value: 0 },
    filling = { value: 0 };
  const tint = new T.Color(tas ? 0x7a5233 : fraser ? 0x2f6f66 : expedition ? 0x34544a : 0x265a57);
  const clear = tint.clone(),
    mud = new T.Color(0x7d5c3c);
  const mesh = new T.Mesh(
    new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        cabinInverse,
        cabinMin,
        cabinMax,
        cabinNose,
        clock,
        filling,
        tint: { value: tint },
        sky: { value: scene.fog?.color ?? new T.Color(0xb9c8cc) },
      },
      vertexShader: `
        uniform mat4 cabinInverse;
        varying vec3 world, inside;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          world=p.xyz;
          inside=(cabinInverse*p).xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader: `
        ${cabinShape}
        uniform vec3 tint, sky;
        uniform float clock, filling;
        varying vec3 world, inside;
        void main(){
          if(!insideCabin(world)) discard;
          vec2 p=inside.xz;
          float wall=cabinSide(p.y)-abs(p.x);
          // Small ripples spread from the doors while water is still running in.
          float run=sin(wall*38.-clock*7.+sin(p.y*5.)*2.4+sin(p.y*13.+clock)*1.1)*exp(-wall*6.)*filling;
          float slop=sin(p.x*9.+clock*1.7+sin(p.y*4.))*.5+sin(p.y*11.-clock*1.3)*.5;
          vec3 v=normalize(cameraPosition-world);
          vec3 n=normalize(vec3(.035*slop+.07*run,1.,.03*slop));
          float fresnel=pow(1.-clamp(dot(v,n),0.,1.),3.);
          float depth=inside.y-cabinMin.y;
          vec3 colour=mix(tint,sky*.42,.08+.5*fresnel)+.015*run;
          // Beads along the bottom of the doors, broken up so it reads as several leaks.
          float leak=smoothstep(.35,.95,sin(p.y*17.+sin(p.y*7.)*2.)*.6+.4*sin(clock*9.+p.y*31.));
          colour=mix(colour,vec3(.72,.74,.69),filling*leak*(1.-smoothstep(.02,.13,wall))*.55);
          gl_FragColor=vec4(colour,mix(.42,.93,smoothstep(0.,.3,depth))*smoothstep(0.,.012,depth));
          #include <colorspace_fragment>
        }`,
    }),
  );
  mesh.name = 'cabin water';
  mesh.visible = false;
  mesh.frustumCulled = false;
  // After the seats and floor, before the windows.
  mesh.renderOrder = -1;
  scene.add(mesh);
  const pose = { y: 0, right: 0, up: 1, back: 0 };
  let before = 0;
  return (c, dt) => {
    const water = c.cabinWater;
    tub.visible = water.wet;
    root.updateMatrixWorld();
    cabinInverse.value.copy(root.matrixWorld).invert();
    mesh.visible = water.depth > 0.001;
    if (dt > 0) {
      const rising = T.MathUtils.clamp((water.depth - before) / dt / 0.002, 0, 1);
      filling.value += (rising - filling.value) * Math.min(1, dt * 3);
      before = water.depth;
      clock.value += dt;
    }
    if (!mesh.visible) return;
    // Cape York's creeks run from clear to muddy. Carry the water of the nearest one.
    const creek = expedition?.creeks?.reduce((a, b) => (Math.abs(b.s - c.s) < Math.abs(a.s - c.s) ? b : a));
    if (creek) tint.copy(clear).lerp(mud, creek.s === 389 ? 1 : creek.s === 155 ? 0.56 : 0);
    const m = root.matrixWorld.elements;
    pose.right = m[1];
    pose.up = m[5];
    pose.back = m[9];
    pose.y = m[13];
    mesh.position.set(m[12], cabinLevel(space, pose, water.depth), m[14]);
  };
}
