import * as T from 'three';
import { grain } from './grain.js';

export const gust = { value: new T.Vector2() };

// Bending is measured from each tree's own foot, so fork, branch and canopy
// stay together even where their instances fall into different scenery patches.
export function treeWind(material, bark) {
  material.customProgramCacheKey = () => (bark ? 'storm-bark' : 'storm-crowns');
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gust = gust;
    shader.vertexShader =
      'uniform vec2 gust; attribute float groundY; varying vec3 trunk;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
       vec3 treePoint=(instanceMatrix*vec4(transformed,1.)).xyz;
       float h=max(0.,treePoint.y-groundY);
       float breeze=.68+.31*sin(gust.x*1.93+dot(treePoint.xz,vec2(.26,.19)));
       trunk=treePoint;
       treePoint.xz+=vec2(1.,.22)*min(.95,.0027*h*h)*gust.y*breeze;
       vec4 mvPosition=modelViewMatrix*vec4(treePoint,1.);
       gl_Position=projectionMatrix*mvPosition;
    `,
      );
    if (!bark) return;
    shader.uniforms.grain = { value: grain() };
    shader.fragmentShader =
      'uniform sampler2D grain; varying vec3 trunk;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 run=texture2D(grain,vec2(trunk.x*.85+trunk.z*.51,trunk.y*.048)).rgb;
      float rim=1.-abs(dot(normal,normalize(vViewPosition)));
      float film=smoothstep(.28,.84,run.g+.32*(run.b-.5));
      outgoingLight=outgoingLight*(.86-.29*film)+vec3(.115,.14,.146)*rim*rim*film;
      #include <opaque_fragment>
    `,
      );
  };
}

// Update only tufts in the wheel's metre cell and its immediate neighbours.
// A stamped blade springs back in the shader without a per-frame walk of the forest.
export function wheelMarks() {
  const cells = new Map(),
    marked = new Set();
  const key = (x, s) => x * 2048 + s;
  let driver;
  function add(batch) {
    const bend = new T.InstancedBufferAttribute(new Float32Array(batch.count * 3), 3).setUsage(
      T.DynamicDrawUsage,
    );
    batch.geometry = batch.geometry.clone();
    batch.geometry.setAttribute('pressed', bend);
    for (let i = 0; i < batch.count; i++) {
      const x = batch.instanceMatrix.array[16 * i + 12],
        s = -batch.instanceMatrix.array[16 * i + 14];
      const k = key(Math.floor(x), Math.floor(s));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push({ x, s, i, bend });
    }
  }
  function press(t, c) {
    if (driver !== c) {
      driver = c;
      for (const att of marked) {
        att.array.fill(0);
        att.needsUpdate = true;
      }
      marked.clear();
    }
    const dir = c.v < 0 ? -1 : 1,
      dx = Math.sin(c.yaw) * dir,
      dz = -Math.cos(c.yaw) * dir;
    for (const tyre of c.tyres) {
      if (!tyre.contact) continue;
      for (let x = Math.floor(tyre.x - 0.36); x <= tyre.x + 0.36; x++) {
        for (let s = Math.floor(tyre.s - 0.36); s <= tyre.s + 0.36; s++) {
          const tufts = cells.get(key(x, s));
          if (!tufts) continue;
          for (const tuft of tufts) {
            const { i, bend } = tuft;
            if ((tyre.x - tuft.x) ** 2 + (tyre.s - tuft.s) ** 2 > 0.125) continue;
            if (bend.getX(i) > t + 7.8) continue;
            bend.setXYZ(i, t + 8, dx, dz);
            bend.needsUpdate = true;
            marked.add(bend);
          }
        }
      }
    }
  }
  return { add, press };
}

const flutter = `
 vec3 flutter(vec3 anchor,float t){
    float sway=sin(t*3.1+anchor.x*.7+anchor.z*.85);
    return vec3(.22+.10*sway,-.05+.088*sway,.038)*gust.y;
 }
`;
export function fernWind(material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gust = gust;
    shader.vertexShader =
      'uniform vec2 gust;\n' +
      flutter +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      #include <project_vertex>
      mvPosition.xyz+=mat3(viewMatrix)*flutter(instanceMatrix[3].xyz,gust.x)*uv.y*uv.y;
      gl_Position=projectionMatrix*mvPosition;
   `,
      );
  };
}

// Save actual frond tips. Drops gather on the swaying leaf and keep their
// release point as the leaf springs back. All drops share a single draw.
export function fernDrops(scene, tips) {
  const g = new T.BufferGeometry(),
    origins = [],
    ends = [];
  const point = new T.Vector3(),
    matrix = new T.Matrix4();
  for (const mesh of tips) {
    for (let i = 0; i < mesh.count; i += 5) {
      mesh.getMatrixAt(i, matrix);
      point.set(0, -0.13, 1.37).applyMatrix4(matrix);
      ends.push(point.x, point.y, point.z);
      origins.push(matrix.elements[12], matrix.elements[13], matrix.elements[14]);
    }
  }
  g.setAttribute('position', new T.Float32BufferAttribute(ends, 3));
  g.setAttribute('root', new T.Float32BufferAttribute(origins, 3));
  const drops = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: { gust },
      transparent: true,
      depthWrite: false,
      vertexShader: `
     uniform vec2 gust;
     attribute vec3 root;
     varying float opacity;
     ${flutter}
     void main(){
       float age=mod(gust.x+position.x*2.73+position.z*3.96,1.43);
       vec3 p=position+flutter(root,gust.x-age);
       p.x+=.29*gust.y*age*age;
       p.y-=4.905*age*age;
       vec4 mv=modelViewMatrix*vec4(p,1.);
       opacity=(1.-smoothstep(6.,18.,-mv.z))*(1.-smoothstep(.53,.82,age));
       gl_Position=opacity>0.?projectionMatrix*mv:vec4(2.,2.,2.,1.);
       gl_PointSize=clamp(25./max(1.,-mv.z),1.,9.);
     }`,
      fragmentShader: `
     varying float opacity;
     void main(){
       vec2 d=(gl_PointCoord-.5)*vec2(4.1,2.);
       gl_FragColor=vec4(.79,.9,.94,.79*opacity*max(0.,1.-dot(d,d)));
       #include <colorspace_fragment>
     }`,
    }),
  );
  drops.renderOrder = 1;
  scene.add(drops);
}
