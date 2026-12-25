import * as T from 'three';
import { expedition as route } from './route.js';
import { ramp } from './profile.js';
import { grain } from '../tasmania/grain.js';
import { creekCountry } from './creeks.js';
import { fineColumns, sandstone, slickrock } from './sandstone.js';
import { waymarks, scrub } from './markers.js';

const { sin, cos, abs, max, min } = Math;
const spacing = 0.24,
  columns = 124;
const capeColours = [0xe5ac70, 0xffebc4, 0x984727, 0x7f4a28, 0x5d682c, 0x457e69, 0x283d34];
// Pack more vertices into the driving lines. At forks spread the same number
// across both branches, retaining a continuous mesh for tyres and recovery.
export function terrain(trail) {
  if (trail.id === 'moab') return slickrock(trail);
  const far = trail.end + 72,
    rows = Math.ceil((far + 84) / spacing);
  const g = new T.PlaneGeometry(1, 1, columns, rows);
  const { position: p, uv } = g.attributes,
    rgb = new Float32Array(3 * p.count);
  const [base, light, red, wear, verge, green, deep] = capeColours.map((n) => new T.Color(n));
  const col = new T.Color(),
    pale = new T.Color(0xf6d9bf),
    ash = new T.Color(0xd8cdc6),
    litter = new T.Color(0x6b543d);
  for (let j = 0; j <= rows; j++) {
    const s = far - spacing * j,
      centre = trail.line(s),
      branch = trail.fork(s),
      profile = trail.section(s);
    const creek = trail.nearest(s);
    for (let k = 0; k <= columns; k++) {
      const u = k - columns / 2,
        v = abs(u),
        i = j * (columns + 1) + k;
      const a =
        branch * 0.5 +
        u * (0.155 + abs(branch) / 80) +
        Math.sign(u) * (max(0, v - 36) * 0.22 + max(0, v - 41) ** 2 * 0.1 + max(0, v - 52) ** 3 * 0.034);
      const { y, edge, ruts, bed, wet, distance } = profile(a),
        x = centre + a;
      const broken =
        0.38 * sin(s * 0.66 + x * 1.17) + 0.26 * cos(x * 2.41 - s * 1.46) + 0.16 * sin(3 * s + 4.6 * x);
      const marks = (0.24 + 0.31 * ruts) * (1 - ramp(1.1, 1.85, distance + 0.13 * broken));
      col
        .copy(base)
        .lerp(light, 0.41 + 0.26 * cos(0.089 * s + 0.67 * x) + 0.23 * broken)
        .lerp(red, 0.59 * (1 - ramp(1, 12, bed)))
        .lerp(wear, marks + 0.18 * ruts)
        .lerp(wear, ramp(-0.25, 0.6, edge + broken) * 0.85 * ramp(2, 7, bed))
        .lerp(verge, ramp(0.3, 2.1, edge + broken) * ramp(3, 9, bed) * (0.81 + 0.23 * broken));
      if (creek && bed < 7) {
        const depth = creek.level - y;
        const damp = ramp(-0.74, -0.03, depth + broken * 0.16);
        col.lerp(wear, damp * 0.63).multiplyScalar(1 - 0.22 * damp);
        if (wet) {
          const sandbar = creek.s === 769;
          const silt = creek.s === 389 ? 0.84 : creek.s === 155 ? 0.56 : creek.s === 273 ? 0.33 : 0;
          const patch = 0.16 * broken + 0.12 * sin(x * 0.87 + 0.52 * s);
          col
            .lerp(light, ramp(0, 0.27, depth) * (sandbar ? 0.68 : 1))
            .lerp(green, ramp(0.23, sandbar ? 1.25 : 0.95, depth + patch))
            .lerp(deep, ramp(0.68, 1.6, depth + patch))
            .lerp(wear, silt);
        }
      }
      // Fine, pale sand runs down to the logs at Cypress Creek. The cut banks
      // beside it are ash grey, and leaf litter darkens the gully walls.
      const white = trail.bridge ? ramp(612, 630, s) * (1 - ramp(666, 684, s)) : 0;
      if (white) {
        const wall = ramp(0.3, 1.3, edge + 0.6 * broken);
        col
          .lerp(pale, white * (1 - wall) * 0.82)
          .lerp(ash, white * wall * (0.5 + 0.4 * broken) * ramp(1, 3, bed))
          .lerp(litter, white * (1 - ramp(0.2, 1.7, bed)) * 0.85)
          .lerp(litter, white * ramp(1.6, 4, edge) * (0.55 + 0.45 * broken));
      }
      col.multiplyScalar(1 + broken * 0.22).toArray(rgb, i * 3);
      p.setXYZ(i, x, y, -s);
      // The gully walls are near vertical. Wrap the soil down them without stretching it.
      uv.setXY(i, x / 4, (s + y * (0.36 + 0.9 * white)) / 4);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  g.computeVertexNormals();
  return g;
}

// Intersect the triangle under a root or post. On a curved bank, sampling
// the continuous profile can put it metres above a coarse outer triangle.
export function surfaceHeight(g) {
  const p = g.attributes.position;
  const { widthSegments: cols, heightSegments: rows } = g.parameters;
  const stride = cols + 1;
  function interval(n, before) {
    let lo = 0,
      hi = n;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (before(mid)) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  return (x, s) => {
    const row = stride * interval(rows, (j) => p.getZ(j * stride) <= -s);
    const t = (-s - p.getZ(row)) / (p.getZ(row + stride) - p.getZ(row));
    const edge = (i) => (1 - t) * p.getX(i) + t * p.getX(i + stride);
    const i = row + interval(cols, (k) => edge(row + k) <= x);
    const first = x <= (1 - t) * p.getX(i + 1) + t * p.getX(i + stride);
    const j = first ? i : i + 1,
      k = first ? i : i + stride;
    const slope = (p.getY(k + 1) - p.getY(k)) / (p.getX(k + 1) - p.getX(k));
    return (1 - t) * p.getY(j) + t * p.getY(j + stride) + (x - edge(j)) * slope;
  };
}

function soilMaterial(map, axle) {
  const mat = new T.MeshLambertMaterial({ map, vertexColors: true });
  const chute = new T.Vector3(route.line(381), route.waterAt(0, 381), -381);
  mat.customProgramCacheKey = () => 'expedition-' + route.id;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.chute = { value: chute };
    shader.uniforms.axle = axle;
    shader.uniforms.grit = { value: grain() };
    shader.vertexShader =
      'uniform vec3 chute; varying float clay; varying vec3 soilPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        soilPoint=position;
        vec2 offset=abs(position.xz-chute.xz);
        clay=(1.-smoothstep(2.6,4.8,offset.x))*(1.-smoothstep(4.,7.,offset.y))
          *(1.-smoothstep(.43,.88,normal.y));
      `,
      );
    shader.fragmentShader =
      'uniform vec3 chute; varying float clay; varying vec3 soilPoint; uniform vec4 axle; uniform sampler2D grit;\n' +
      // Project the texture up the clay faces. Leave a dark tide mark at the
      // waterline and pale, broken layers where the banks have dried out.
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        if(clay>0.){
          vec3 local=soilPoint-chute;
          vec2 face=vec2(local.x - clamp(local.x,-1.,1.)*(local.z-3.5),local.y);
          vec3 erosion=texture2D(grit,face*vec2(.14,.29)).rgb-.5;
          float height=local.y+.24*erosion.r+.065*erosion.g+.025*erosion.b;
          float dry=smoothstep(.14,.25,height)+.22*smoothstep(.65,.71,height);
          vec3 tint=mix(vec3(.33,.25,.18),vec3(1.35,1.74,2.04),dry);
          float layer=texture2D(grit,vec2(face.x*.08,height*1.1)).r;
          tint*=.62+.61*layer+.76*erosion.r+.64*erosion.g+.36*erosion.b;
          diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,face*.36).rgb*tint,clay);
        }
      `,
        )
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 d=soilPoint.xz*vec2(1.,-1.)-axle.xy;
      float gap=length(max(vec2(0.),abs(vec2(dot(d,axle.wz*vec2(1.,-1.)),dot(d,axle.zw)))-vec2(.54,1.1)));
      diffuseColor.rgb*=mix(.24,1.,smoothstep(.04,.99,gap));
      vec3 dust=texture2D(grit,soilPoint.xz*.051).rgb-.5;
      diffuseColor.rgb*=1.+dot(dust,vec3(.36,.18,.13));
    `,
        );
  };
  return mat;
}

function sky(scene) {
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
      c=mix(c,vec3(1.,.966,.887),whisp*0.84);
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

export function landscape(scene, sun, plants, stoneMap) {
  const cape = route.id === 'cape',
    g = terrain(route),
    axle = { value: new T.Vector4(0, 10, 0, 1) };
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  const utah = !cape && sandstone(scene, sun, g, axle, obstacles);
  const land = new T.Mesh(g, cape ? soilMaterial(stoneMap(), axle) : utah.mat);
  land.name = 'ford terrain';
  land.userData.wide = true;
  if (utah && globalThis.window?.tvConvoy) land.userData.fine = fineColumns;
  land.receiveShadow = land.castShadow = true;
  scene.add(land);
  const height = surfaceHeight(g);
  const posts = waymarks(scene, obstacles, height);
  function shadeRock(c) {
    axle.value.set(c.x, c.s, sin(c.yaw), cos(c.yaw));
  }
  if (utah)
    return {
      obstacles,
      shadeRock,
      ready: utah.ready,
      water(time, c) {
        posts(c.s);
        utah.update(time, c);
      },
    };
  scene.fog = new T.FogExp2(0xcce0db, 0.013);
  scene.background.copy(scene.fog.color);
  const blue = sky(scene);
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.intensity = 1.87;
  hemi.color.setHex(0xd4ebff);
  hemi.groundColor.setHex(0xf6b484);
  sun.color.setHex(0xffedcf);
  sun.intensity = 3.44;
  Object.assign(sun.shadow.camera, { left: -50, right: 50, bottom: -58, top: 58, near: 1, far: 310 });
  sun.shadow.camera.updateProjectionMatrix();
  const update = creekCountry(scene, obstacles, plants, height);
  scrub(scene, height);
  let last = -999;
  const offset = new T.Vector3(-68, 113, 43);
  function water(time, c) {
    if (blue) blue.position.set(c.x, c.y, -c.s);
    if (abs(c.s - last) > 23) {
      last = c.s;
      sun.target.position.set(c.x, c.y, -c.s);
      sun.position.copy(sun.target.position).add(offset);
      sun.shadow.needsUpdate = true;
    }
    const reach = 125;
    const row = max(0, Math.floor((route.end + 72 - c.s - reach) / spacing));
    const stop = min(g.parameters.heightSegments, Math.ceil((route.end + 72 - c.s + reach) / spacing));
    g.setDrawRange(row * columns * 6, (stop - row) * columns * 6);
    posts(c.s);
    update(time, c);
  }
  water(0, { x: 0, y: 1, s: 10 });
  return { obstacles, water, shadeRock };
}
