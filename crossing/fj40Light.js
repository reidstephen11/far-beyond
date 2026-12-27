import { expedition } from '../expeditions/route.js';
import { coffs } from '../coffs/route.js';
import { fraser } from '../fraser/route.js';
import { tas } from '../tasmania/route.js';
import { glass } from '../glasshouse/route.js';
import { training, centre, height } from '../training/route.js';
import { run } from '../playground/sections.js';
import { elevation, line } from '../playground/course.js';
import * as T from 'three';
import { BodyZone, VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';
import { rimRadius } from '../src/data/rims.ts';
import { shareVertices } from '../src/render/shareVertices.ts';

// Capture the creek once before the car is added. Three filters this map for
// the different roughness of paint, brightwork and glass, then reuses it.
export function creekLight(renderer, scene) {
  const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const cube = new T.WebGLCubeRenderTarget(globalThis.matchMedia?.('(pointer: coarse)').matches ? 128 : 256, {
    type,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  const eye = new T.CubeCamera(0.08, expedition?.open ? 1500 : 430, cube);
  eye.position.set(3.4, 1.45, -36);
  if (expedition) eye.position.set(0, 2.2, -15);
  if (expedition?.id === 'smoko') eye.position.set(0, 3.7, -12);
  if (expedition?.id === 'cruiser') eye.position.set(0, 3.7, -12);
  if (expedition?.open) {
    const [x, s, y] = expedition.eye ?? [0, 14, expedition.height(0, 14) + 2.2];
    eye.position.set(x, y, -s);
  }
  if (coffs) eye.position.set(0, 8.1, -13);
  if (fraser) eye.position.set(0, 2.6, -21);
  if (tas) eye.position.set(0, 1.6, -21);
  if (glass) eye.position.set(0, 3.65, -12);
  if (run) eye.position.set(line(27), elevation(line(27), 27) + 1.52, -27);
  if (training) eye.position.set(centre(162), height(centre(162), 162) + 1.56, -162);
  eye.update(renderer, scene);
  return cube.texture;
}

// The FJ40 batches the dash with the exterior chrome and paint. Give the
// fittings inside the cab the same diffuse lighting as the cabin lining.
export function cabinLight(model) {
  const { geometry, material } = model.body;
  const { materialSlot, tag, position } = geometry.attributes;
  // Trim between the doors, from the firewall to the back doors and up to the headlining.
  const cab = new T.Box3(new T.Vector3(-0.78, 0.145, -0.44), new T.Vector3(0.78, 1.4, 1.9));
  const point = new T.Vector3();
  const insideCab = (i) => cab.containsPoint(point.fromBufferAttribute(position, i));
  for (let i = 0; i < position.count; i += 3) {
    const slot = materialSlot.getX(i);
    if (tag.getX(i) !== BodyZone.Trim || (slot !== M.Metal && slot !== M.Paint)) continue;
    if (!insideCab(i) || !insideCab(i + 1) || !insideCab(i + 2)) continue;
    for (let j = i; j < i + 3; j++) materialSlot.setX(j, M.Fabric);
  }
  model.regroupBody();

  // The lining and the painted firewall are flush. Let the lining win the depth test.
  const lining = material[M.Fabric];
  Object.assign(lining, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });

  // Moving parts share the body's material array. Keep the lamp and needle materials live.
  const inside = material.slice();
  inside[M.Metal] = lining;
  model.instruments.group.traverse((mesh) => {
    if (mesh.material === material) mesh.material = inside;
  });
}

// Separate close-up sun depth for the FJ40. Only two draws (opaque body and
// four instanced tyres). The landscape keeps its existing cached shadow.
export function vehicleLight(renderer, scene, model, tuning) {
  const n = globalThis.matchMedia?.('(pointer: coarse)').matches ? 384 : 768,
    // When the sun is low the shadow can run well past the truck on a downhill slope.
    light = new T.OrthographicCamera(
      -2.94,
      2.94,
      2.94,
      -2.94,
      0.1,
      fraser || expedition?.id === 'salt' ? 28 : 10,
    );
  const sun = scene.children.find((o) => o.isDirectionalLight);
  const dir = sun.position.clone().sub(sun.target.position).normalize();
  const target = new T.WebGLRenderTarget(n, n, { depthTexture: new T.DepthTexture(n, n, T.UnsignedIntType) });
  target.depthTexture.compareFunction = T.LessEqualCompare;
  target.depthTexture.minFilter = target.depthTexture.magFilter = T.LinearFilter;
  const depth = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide });
  const casters = new T.Scene();
  const g = new T.BufferGeometry(),
    source = model.body.geometry;
  g.setAttribute('position', source.attributes.position);
  const indices = [];
  for (const group of source.groups) {
    if (group.materialIndex === 2) continue;
    for (let i = group.start; i < group.start + group.count; i++) indices.push(source.index.getX(i));
  }
  g.setIndex(indices);
  shareVertices(g);
  const body = new T.Mesh(g, depth);
  body.matrixAutoUpdate = false;
  const wheels = new T.InstancedMesh(model.wheels[0].mesh.geometry, depth, 4);
  // A wheel without its tyre casts the same shape, shrunk to the rim.
  const bareWheel = new T.Matrix4(),
    shrink = rimRadius[tuning.id] / tuning.wheelRadius;
  bareWheel.makeScale(0.6, shrink, shrink);
  const wheelAt = new T.Matrix4();
  const lostShadows = new Map();
  wheels.frustumCulled = false;
  casters.add(body, wheels);
  const transform = new T.Matrix4(),
    centre = new T.Vector3();
  function shade(m, ground) {
    const prev = m.onBeforeCompile,
      key = m.customProgramCacheKey();
    const span = light.far - light.near;
    const bias = (ground ? 0.0099 : 0.015345) / span;
    // Paint that faces away from the sun crosses several depths inside one texel.
    // Without extra bias for that slope, the truck shadows itself in stripes.
    // The bias runs along the sun ray, so a shallow panel only moves by about a texel.
    // Take the derivatives outside the branch below, where GLSL defines them.
    const slopeBias = ground
      ? 'float fjSlope=0.;'
      : `vec3 across=dFdx(fjUV), down=dFdy(fjUV);
        vec2 slope=abs(vec2(down.y*across.z-across.y*down.z, across.x*down.z-down.x*across.z))
          / max(abs(across.x*down.y-across.y*down.x),1e-12);
        float fjSlope=min(dot(slope,vec2(${(0.00085 + 1 / n).toFixed(7)})),${(0.5 / span).toFixed(7)});`;
    m.customProgramCacheKey = () => key + '-fj-sun-' + ground;
    m.onBeforeCompile = function (s, r) {
      prev.call(this, s, r);
      s.uniforms.fjSun = { value: target.depthTexture };
      s.uniforms.fjLight = { value: transform };
      s.vertexShader =
        'uniform mat4 fjLight; varying vec3 fjUV;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          `#include <project_vertex>
        fjUV = (fjLight * modelMatrix * vec4(transformed,1.0)).xyz * .5 + .5;`,
        );
      s.fragmentShader =
        'uniform highp sampler2DShadow fjSun; varying vec3 fjUV;\n' +
        s.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
        ${slopeBias}
        if(all(lessThan(abs(fjUV - .5),vec3(.499)))){
          vec3 coord=fjUV;
          coord.z -= ${bias.toFixed(7)} + fjSlope;
          vec2 d=vec2(.00085, .00044);
          float lit=.25*(texture(fjSun,coord+vec3(d,0.))+texture(fjSun,coord-vec3(d,0.))
            +texture(fjSun,coord+vec3(d.y,-d.x,0.))+texture(fjSun,coord-vec3(d.y,-d.x,0.)));
          reflectedLight.directDiffuse *= lit;
          reflectedLight.directSpecular *= lit;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularDirect *= lit;
          #endif
          reflectedLight.indirectDiffuse *= mix(${ground ? '.79' : '.68'},1.,lit);
        }`,
        );
    };
    m.needsUpdate = true;
  }
  const materials = new Set(model.body.material);
  for (const w of model.wheels) for (const m of w.mesh.material) materials.add(m);
  for (const m of materials) shade(m, false);
  for (const o of scene.children)
    if (o.name === 'ford terrain' || o.name === 'playground stone' || o.name.startsWith('sandstone approach'))
      shade(o.material, true);
  // Include the moving trailer in the truck shadow pass. The landscape keeps
  // its baked shadows. Share geometry and update only the transforms after a retry.
  const trailerParts = [];
  return (trailer, lost = []) => {
    // Tyres left behind cast a shadow while the truck is near them.
    for (const [mesh, shadow] of lostShadows)
      if (!lost.includes(mesh)) {
        casters.remove(shadow);
        lostShadows.delete(mesh);
      }
    for (const mesh of lost) {
      if (!lostShadows.has(mesh)) {
        const shadow = new T.Mesh(mesh.geometry, depth);
        shadow.matrixAutoUpdate = false;
        casters.add(shadow);
        lostShadows.set(mesh, shadow);
      }
      const shadow = lostShadows.get(mesh);
      mesh.updateMatrixWorld();
      shadow.matrix.copy(mesh.matrixWorld);
      shadow.matrixWorldNeedsUpdate = true;
    }
    if (trailer) {
      if (!trailerParts.length) {
        trailer.traverse((part) => {
          if (!part.isMesh) return;
          const shadow = new T.Mesh(part.geometry, depth);
          shadow.matrixAutoUpdate = false;
          casters.add(shadow);
          trailerParts.push({ part, shadow });
        });
        Object.assign(light, {
          left: -6.2,
          right: 6.2,
          top: 6.2,
          bottom: -6.2,
          far: Math.max(16, light.far),
        });
        light.updateProjectionMatrix();
      }
      trailer.updateMatrixWorld(true);
      for (const { part, shadow } of trailerParts) {
        shadow.matrix.copy(part.matrixWorld);
        shadow.matrixWorldNeedsUpdate = true;
      }
    }
    model.root.updateMatrixWorld(true);
    body.matrix.copy(model.body.matrixWorld);
    body.matrixWorldNeedsUpdate = true;
    for (let i = 0; i < 4; i++) {
      wheelAt.copy(model.wheels[i].mesh.matrixWorld);
      if (model.isBare(i)) wheelAt.multiply(bareWheel);
      wheels.setMatrixAt(i, wheelAt);
    }
    wheels.instanceMatrix.needsUpdate = true;
    centre.copy(model.root.position);
    if (trailer) centre.lerp(trailer.position, 0.52);
    centre.y += 0.6;
    light.position.copy(centre).addScaledVector(dir, trailer ? 8 : 5);
    light.lookAt(centre);
    light.updateMatrixWorld();
    transform.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(casters, light);
    renderer.setRenderTarget(previous);
  };
}
