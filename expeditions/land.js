import * as T from 'three';
import { expedition as route } from './route.js';
import { ramp } from './profile.js';
import { grain } from '../tasmania/grain.js';
import { creekCountry } from './creeks.js';
import { sandstone } from './sandstone.js';
import { waymarks, scrub } from './markers.js';

const { sin, cos, abs, max, min } = Math;
const spacing = 0.24,
  columns = 112;
const capeColours = [0xe5ac70, 0xffebc4, 0x984727, 0x7f4a28, 0x5d682c, 0x457e69, 0x283d34];
const utahColours = [0xd67341, 0xffbc76, 0x753720, 0x803c2d, 0xe8a359, 0xc97647, 0x723829];

// Pack more vertices into the driving lines. At forks spread the same number
// across both branches, retaining a continuous mesh for tyres and recovery.
export function terrain(trail) {
  const cape = trail.id === 'cape';
  const far = trail.end + 72,
    rows = Math.ceil((far + 84) / spacing);
  const g = new T.PlaneGeometry(1, 1, columns, rows);
  const { position: p, uv } = g.attributes,
    rgb = new Float32Array(3 * p.count);
  const [base, light, red, wear, verge, green, deep] = (cape ? capeColours : utahColours).map(
    (n) => new T.Color(n),
  );
  const col = new T.Color();
  for (let j = 0; j <= rows; j++) {
    const s = far - spacing * j,
      centre = trail.line(s),
      branch = trail.fork(s),
      profile = trail.section(s);
    const creek = cape && trail.nearest(s);
    for (let k = 0; k <= columns; k++) {
      const u = k - columns / 2,
        v = abs(u),
        i = j * (columns + 1) + k;
      const a =
        branch * 0.5 +
        u * (0.155 + abs(branch) / 80) +
        Math.sign(u) * (max(0, v - 36) * 0.22 + max(0, v - 41) ** 2 * (cape ? 0.32 : 0.81));
      const { y, edge, ruts, bed, wet, sand, distance } = profile(a),
        x = centre + a;
      const broken =
        0.38 * sin(s * 0.66 + x * 1.17) + 0.26 * cos(x * 2.41 - s * 1.46) + 0.16 * sin(3 * s + 4.6 * x);
      const marks = (0.24 + 0.31 * ruts) * (1 - ramp(1.1, 1.85, distance + 0.13 * broken));
      if (cape) {
        col
          .copy(base)
          .lerp(light, 0.41 + 0.26 * cos(0.089 * s + 0.67 * x) + 0.23 * broken)
          .lerp(red, 0.59 * (1 - ramp(1, 12, bed)))
          .lerp(wear, marks + 0.18 * ruts)
          .lerp(wear, ramp(-0.25, 0.6, edge + broken) * 0.85 * ramp(2, 7, bed))
          .lerp(verge, ramp(0.3, 2.1, edge + broken) * ramp(3, 9, bed) * (0.81 + 0.23 * broken));
        if (wet) {
          const depth = creek.level - y;
          col
            .copy(light)
            .lerp(green, ramp(0.23, 0.95, depth))
            .lerp(deep, ramp(0.68, 1.6, depth));
          if (creek.s === 389) col.lerp(wear, 0.76);
          if (creek.s === 273) col.lerp(wear, 0.33);
        }
      } else {
        const stripe = sin(y * 2.7 + 0.47 * sin(x * 0.76) + s * 0.14 + 0.25 * broken);
        col
          .copy(base)
          .lerp(light, 0.32 + 0.15 * stripe + 0.21 * cos(s * 0.31 - x * 0.52))
          .lerp(red, 0.32 * ramp(0.66, 1, stripe))
          .lerp(verge, 0.85 * sand)
          .lerp(wear, marks * (0.99 + 0.23 * broken))
          .multiplyScalar(1 - 0.22 * ramp(1, 9, edge));
      }
      col.multiplyScalar(1 + broken * (cape ? 0.22 : 0.11)).toArray(rgb, i * 3);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, x / 4, (s + y * 0.36) / 4);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}

function soilMaterial(map, axle, cape) {
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true });
  mat.customProgramCacheKey = () => 'expedition-' + route.id;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.axle = axle;
    shader.uniforms.grit = { value: grain() };
    shader.vertexShader =
      'varying vec3 soilPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsoilPoint=position;');
    shader.fragmentShader =
      'varying vec3 soilPoint; uniform vec4 axle; uniform sampler2D grit;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 d=soilPoint.xz*vec2(1.,-1.)-axle.xy;
      float gap=length(max(vec2(0.),abs(vec2(dot(d,axle.wz*vec2(1.,-1.)),dot(d,axle.zw)))-vec2(.54,1.1)));
      diffuseColor.rgb*=mix(.24,1.,smoothstep(.04,.99,gap));
      vec3 dust=texture2D(grit,soilPoint.xz*.051).rgb-.5;
      diffuseColor.rgb*=1.+dot(dust,vec3(.36,.18,.13));
      ${
        cape
          ? ''
          : `
      float bedding=soilPoint.y*12.+soilPoint.z*.63+soilPoint.x*1.42+dust.x*4.+dust.y*1.2;
      float layers=.064*sin(bedding)+.045*cos(bedding*2.43);
      diffuseColor.rgb*=1.+layers*(1.-smoothstep(.5,3.2,fwidth(bedding)));
      `
      }
    `,
      );
  };
  return mat;
}

function sky(scene, cape) {
  if (scene.userData.weather) return;
  const mat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { cloudMap: { value: grain() }, haze: { value: scene.fog.color } },
    vertexShader:
      'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 ray;uniform sampler2D cloudMap;uniform vec3 haze;
    void main(){
      vec3 dir=normalize(ray);
      vec3 c=mix(haze,vec3(.042,.29,.67),smoothstep(-.04,.63,dir.y));
      vec2 p=dir.xz/max(.055,dir.y+.03)*.132;
      vec3 cloud=texture2D(cloudMap,p).rgb;
      float whisp=smoothstep(.54,.77,cloud.r*.78+cloud.g*.22)*smoothstep(.045,.32,dir.y);
      c=mix(c,vec3(1.,.966,.887),whisp*${cape ? '0.84' : '0.48'});
      float sun=max(0.,dot(dir,normalize(vec3(-.72,.65,.35))));
      gl_FragColor=vec4(c+vec3(1.,.73,.42)*(.45*pow(sun,9.)+1.7*pow(sun,480.)),1.);
      #include <colorspace_fragment>
    }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(367, 44, 24), mat);
  sky.renderOrder = -3;
  scene.add(sky);
  return sky;
}

export function landscape(scene, sun, plants, stoneMap, barkMap) {
  const cape = route.id === 'cape',
    g = terrain(route),
    axle = { value: new T.Vector4(0, 10, 0, 1) };
  const land = new T.Mesh(g, soilMaterial(stoneMap(), axle, cape));
  land.name = 'ford terrain';
  land.userData.wide = true;
  land.receiveShadow = land.castShadow = true;
  scene.add(land);
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  scene.fog = new T.FogExp2(cape ? 0xcce0db : 0xffdcc0, cape ? 0.013 : 0.0058);
  scene.background.copy(scene.fog.color);
  const blue = sky(scene, cape);
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.intensity = cape ? 1.87 : 1.92;
  hemi.color.setHex(0xd4ebff);
  hemi.groundColor.setHex(cape ? 0xf6b484 : 0xffae82);
  sun.color.setHex(cape ? 0xffedcf : 0xffdeb3);
  sun.intensity = cape ? 3.44 : 3.82;
  Object.assign(sun.shadow.camera, { left: -50, right: 50, bottom: -58, top: 58, near: 1, far: 310 });
  sun.shadow.camera.updateProjectionMatrix();
  const update = cape ? creekCountry(scene, obstacles, plants, barkMap) : sandstone(scene, obstacles);
  const posts = waymarks(scene, obstacles);
  scrub(scene);
  let last = -999;
  const offset = cape ? new T.Vector3(-68, 113, 43) : new T.Vector3(-92, 82, 46);
  function water(time, c) {
    if (blue) blue.position.set(c.x, c.y, -c.s);
    if (abs(c.s - last) > 23) {
      last = c.s;
      sun.target.position.set(c.x, c.y, -c.s);
      sun.position.copy(sun.target.position).add(offset);
      sun.shadow.needsUpdate = true;
    }
    const reach = cape ? 125 : 217;
    const row = max(0, Math.floor((route.end + 72 - c.s - reach) / spacing));
    const stop = min(g.parameters.heightSegments, Math.ceil((route.end + 72 - c.s + reach) / spacing));
    g.setDrawRange(row * columns * 6, (stop - row) * columns * 6);
    posts(c.s);
    update(time, c);
  }
  water(0, { x: 0, y: 1, s: 10 });
  return {
    obstacles,
    water,
    shadeRock(c) {
      axle.value.set(c.x, c.s, sin(c.yaw), cos(c.yaw));
    },
  };
}
