import * as T from 'three';

// A shallow pocket sees less sky than the lip directly above it. Estimate
// that once from the actual road triangles, at wheel and vehicle scales.
function occlude(geometry, wide) {
  const { position: p, color: c } = geometry.attributes;
  const stride = geometry.parameters.widthSegments + 1;
  for (let i = 6 * stride; i < p.count - 6 * stride; i++) {
    if (
      (!wide && (-p.getZ(i) > 429 || Math.abs(p.getX(i)) > 32)) ||
      i % stride < 6 ||
      i % stride >= stride - 6
    )
      continue;
    let cover = 0;
    for (const axis of [1, stride]) {
      for (const distance of [2, 6]) {
        const j = distance * axis;
        const span = Math.hypot(p.getX(i + j) - p.getX(i - j), p.getZ(i + j) - p.getZ(i - j));
        const bowl = (p.getY(i - j) + p.getY(i + j) - 2 * p.getY(i)) / span;
        cover += Math.min(0.55, Math.max(0, bowl)) * (distance === 2 ? 0.76 : 0.44);
      }
    }
    const k = Math.max(0.48, 1 - 0.68 * cover);
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
}

// Light between the trees. Test the line of sight against the same cached
// shadow map as the track. Stay out of the cab, and out of the near field
// where a driver needs to distinguish a rut from a hard edge.
function forestLight(m, foliage, mobile) {
  const previous = m.onBeforeCompile,
    key = m.customProgramCacheKey();
  const taps = mobile || globalThis.tvConvoy ? 4 : 9;
  m.customProgramCacheKey = () => key + '-forest-' + foliage + '-' + taps;
  m.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shader.vertexShader =
      'varying vec3 eyeSun;\n' +
      shader.vertexShader.replace(
        '#include <shadowmap_vertex>',
        `#include <shadowmap_vertex>
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
         eyeSun=(directionalShadowMatrix[0]*vec4(cameraPosition,1.)).xyz;
      #endif`,
      );
    shader.fragmentShader =
      'varying vec3 eyeSun;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(SHADOWMAP_TYPE_PCF)
      vec3 endLight=vDirectionalShadowCoord[0].xyz;
      float dist=length(vViewPosition);
      float facing=max(0.,dot(normalize(-vViewPosition),directionalLights[0].direction));
      float golden=facing*facing;
      ${
        foliage
          ? `
        // Light reaching the back of paperbark leaves and the margins of the grass.
        float through=texture(directionalShadowMap[0],endLight-vec3(0.,0.,.00053));
        outgoingLight+=diffuseColor.rgb*vec3(1.52,1.17,.32)*through*(.12+.92*golden*golden);
      `
          : ''
      }
      if(dist>4. && dist<118.){
        vec3 reach=(endLight-eyeSun)*min(1.,36./dist);
        float phase=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        float shafts=0.;
        for(int i=0;i<${taps};i++){
          vec3 pos=eyeSun+reach*((float(i)+phase)/${taps}.);
          shafts+=texture(directionalShadowMap[0],pos);
        }
        float air=(.014+.115*golden*golden)*smoothstep(4.,31.,dist)*(1.-smoothstep(68.,118.,dist));
        outgoingLight+=vec3(1.,.63,.28)*air*(shafts/${taps}.);
      }
      #endif
      #include <opaque_fragment>`,
      );
  };
}

export function lightRidge(scene, sun) {
  const mobile = globalThis.matchMedia?.('(pointer: coarse)').matches;
  const sky = scene.children.find((o) => o.isHemisphereLight);
  sky.color.setHex(0xc3e0ff);
  sky.groundColor.setHex(0xf7b284);
  sky.intensity = 1.39;
  sun.position.set(164, 216, -413);
  sun.target.position.set(0, 31, -209);
  sun.color.setHex(0xffd795);
  sun.intensity = 4.44;
  sun.shadow.normalBias = 0.044;
  sun.shadow.bias = -0.00013;
  sun.shadow.radius = mobile ? 1.18 : 1.55;
  Object.assign(sun.shadow.camera, { left: -162, right: 162, bottom: -186, top: 186, near: 1, far: 640 });
  const size = mobile ? 2048 : 4096;
  sun.shadow.mapSize.set(size, size);
  const terrain = scene.getObjectByName('ford terrain');
  terrain.castShadow = true;
  terrain.material.shadowSide = T.DoubleSide;
  occlude(terrain.geometry, terrain.userData.wide);
  // The low golden shafts belong to the original sunset.
  if (scene.userData.weather) return;
  const lit = new Set();
  for (const o of scene.children) {
    if (!o.receiveShadow || !o.material?.isMeshLambertMaterial || lit.has(o.material)) continue;
    lit.add(o.material);
    forestLight(o.material, o.isInstancedMesh && o.material.side === T.DoubleSide, mobile);
  }
}
