import * as T from 'three';
import { expedition as route } from './route.js';
import { ramp, bell } from './profile.js';
import { grain } from '../tasmania/grain.js';
import { stream } from '../crossing/fracture.js';

const { sin, cos, abs, min, max, PI } = Math;
// The columns that are 7 cm apart. Beyond them the spacing grows.
export const fineColumns = [34, 150];
// 7 cm samples between the tyres. Leave the distant edges coarse. Each patch
// of sand, varnish and tyre rubber follows the same triangles as the physics.
export function slickrock(trail) {
  const cols = 184,
    half = cols / 2;
  const rows = Math.ceil((trail.end + 32) / 0.08) + 112;
  const g = new T.PlaneGeometry(1, 1, cols, rows);
  const { position: p, uv } = g.attributes,
    amount = new Float32Array(p.count * 3);
  for (let j = 0; j <= rows; j++) {
    const outside = max(0, 56 - j, j - rows + 56);
    const s = trail.end + 16 - (j - 56) * 0.08 + Math.sign(rows / 2 - j) * outside ** 2 * 0.062;
    const profile = trail.section(s),
      centre = trail.line(s),
      baseline = profile(0).y;
    const lip =
      trail.obstacle.id === 'hells-gate'
        ? bell((s - 57) / 3.8)
        : max(...trail.pockets.map(([at]) => bell((s - at - 0.89) / 0.76)));
    for (let k = 0; k <= cols; k++) {
      const u = k - half,
        outer = max(0, abs(u) - 58);
      const a = 0.07 * u + Math.sign(u) * (0.011 * outer ** 2 + 0.0053 * max(0, outer - 8) ** 3);
      const x = centre + a,
        i = j * (cols + 1) + k;
      const { y, sand, wear, narrow } = profile(a);
      p.setXYZ(i, x, y, -s);
      // Fan out on both sides of the V to keep the grain at a constant scale.
      uv.setXY(i, (x + 0.38 * Math.sign(a) * (y - baseline)) / 3.8, (s + 0.18 * y) / 3.8);
      const shift = 0.48 * wear + 0.065 * sin(s * 0.32) + 0.032 * sin(s * 1.13 + a);
      const mark = abs(a - shift) - (0.82 + 0.043 * sin(s * 0.59));
      // A pair of tyre paths with lighter scuffs from other wheelbases.
      // Leave bare sandstone between them, even at the most polished steps.
      const dark =
        0.68 * bell(mark / (0.152 + 0.039 * narrow)) + 0.29 * bell((mark - 0.17 * sin(s * 0.64 + a)) / 0.36);
      amount[3 * i] =
        dark *
        (0.69 + 0.23 * narrow + 0.45 * lip + 0.14 * sin(s * 1.23 + a * 2)) *
        (0.33 + 0.67 * ramp(13, 21, s)) *
        (1 - ramp(trail.end - 14, trail.end, s));
      amount[3 * i + 1] = sand;
      amount[3 * i + 2] = 1;
    }
  }
  // Open sky is scarce deep in the slot and immediately underneath the lips.
  const stride = cols + 1;
  for (let i = 0; i < p.count; i++) {
    const k = i % stride;
    if (k < 22 || k > cols - 22 || i < 22 * stride || i >= p.count - 22 * stride) continue;
    let occluded = 0;
    for (const offset of [3, 10, 22, 4 * stride, 13 * stride, 22 * stride]) {
      const j = i + offset,
        l = i - offset;
      const span = Math.hypot(p.getX(j) - p.getX(l), p.getZ(j) - p.getZ(l));
      occluded += min(0.85, max(0, (p.getY(j) + p.getY(l) - 2 * p.getY(i)) / span));
    }
    amount[3 * i + 2] = Math.exp(-0.26 * occluded);
  }
  g.setAttribute('patina', new T.BufferAttribute(amount, 3));
  g.computeVertexNormals();
  return g;
}

// `broad` is the same picture for the large, soft patterns, which need no extra sharpening.
function rockMaterial(albedo, broad, normalMap, axle) {
  const mat = new T.MeshLambertMaterial({ map: albedo, normalMap, normalScale: new T.Vector2(0.81, 0.81) });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.axle = axle;
    shader.uniforms.fleck = { value: grain() };
    shader.uniforms.broad = { value: broad };
    shader.vertexShader =
      'attribute vec3 patina; varying vec3 wear; varying vec3 rock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n wear=patina; rock=position;',
      );
    shader.fragmentShader =
      'vec3 sandTilt=vec3(0.); uniform vec4 axle; uniform sampler2D fleck, broad; varying vec3 wear; varying vec3 rock;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 uvRock=vMapUv;
      vec3 stone=texture2D(map,uvRock).rgb;
      float small=dot(stone,vec3(.22,.66,.12));
      vec2 warp=texture2D(broad,uvRock*.163).rg-.5;
      float mineral=texture2D(broad,mat2(.36,-.68,.68,.36)*uvRock*.34+warp*.17).r;
      float grain=texture2D(broad,uvRock*4.04).g;
      float haze=texture2D(broad,uvRock*.052).g;
      float strata=rock.y*.89+rock.x*.21-rock.z*.18+.24*sin(.39*rock.x+.19*rock.z)+.23*warp.g;
      float lamina=sin(12.*strata)+.56*sin(36.*strata+warp.r);
      lamina*=1.-smoothstep(.02,.24,fwidth(strata));
      float band=sin(strata*1.6+warp.g*3.)+.18*lamina;
      vec2 sheet=vec2(rock.x*.52+rock.z,rock.y+.23*rock.x-rock.z*.18);
      vec3 fine=texture2D(fleck,sheet*.318).rgb-.5;
      vec3 chips=texture2D(fleck,uvRock*.51+fine.rg*.051).rgb-.5;
      vec3 mass=texture2D(fleck,uvRock*.048).rgb-.5;
      float joint=abs(fract(strata*.32+.23*chips.r+.054*chips.g+.02*fine.g)-.5);
      float flakes=abs(fract(.79*strata+chips.r*.56+.24*mass.r+.12*chips.g)-.5);
      float darkEdge=1.-smoothstep(.001,.012+fwidth(strata)*.3,flakes);
      float split=1.-smoothstep(.0005,.004+fwidth(strata)*.26,joint);
      float scale=smoothstep(.13,.26,chips.r+fine.g*.54+.56*chips.b);
      float pigment=clamp(.59+(small-.56)*1.1+(mineral-.62)*.78+.145*band+.43*warp.g,0.,1.);
      vec3 base=mix(vec3(.37,.135,.072),vec3(.98,.625,.393),pigment);
      base*=.92+.048*lamina+1.07*(grain-.55)+.67*(haze-.56)+.82*fine.b+.51*chips.r+.48*mass.r;
      base*=1.-.61*split*smoothstep(-.23,.14,mass.g+chips.r)-.32*scale;
      base*=1.-.31*darkEdge*smoothstep(.0,.17,chips.r+mass.r)*(.5+.5*sin(strata*2.));
      base+=.068*smoothstep(.04,.32,.5*fine.r+chips.g+chips.b);
      float stain=smoothstep(.6,.83,grain*.35+small*.65+.48*warp.g);
      base*=1.-.23*stain;
      float sand=smoothstep(.24,.76,wear.g+warp.g*1.22+1.3*chips.r+.55*(mineral-.62)+mass.r);
      base=mix(base,vec3(.76,.37,.143)*(.26+grain+.8*warp.r+.62*fine.b+.74*chips.r),sand);
      // The wind leaves ripples where the sand lies deepest.
      float waves=rock.z*31.+rock.x*9.+warp.r*16.+mass.g*9.+1.7*sin(rock.x*.8-rock.z*.5);
      float blown=smoothstep(.55,1.,sand)*smoothstep(-.16,.12,mass.b+warp.g*.6)*(1.-smoothstep(.6,2.8,fwidth(waves)));
      base*=1.+.07*sin(waves)*blown;
      sandTilt=vec3(.28,0.,.96)*cos(waves)*.26*blown+vec3(chips.r,0.,chips.b)*.7*sand;
      float rubbed=wear.r*(1.+.89*chips.r+.65*fine.g+warp.g*.7+1.18*(mineral-.64));
      float rubber=smoothstep(.18,1.04,rubbed+.43*chips.b+.48*fine.b+warp.r*.23);
      vec3 charcoal=vec3(.083,.067,.058)*(.12+.92*small+.55*mineral+1.02*warp.g+.51*fine.g+.63*chips.r);
      base=mix(base,charcoal,rubber*(.84-.57*sand));
      vec2 delta=rock.xz*vec2(1.,-1.)-axle.xy;
      float gap=length(max(vec2(0.),abs(vec2(dot(delta,axle.wz*vec2(1.,-1.)),dot(delta,axle.zw)))-vec2(.54,1.1)));
      diffuseColor.rgb=base*wear.b*mix(.21,1.,smoothstep(.03,1.1,gap));
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
        normal=normalize(normal-(viewMatrix*vec4(sandTilt,0.)).xyz);`,
        );
  };
  return mat;
}

// Beyond the rolling slickrock, two complete bands of cliffs and distant peaks.
// The wall base runs below the basin on every side.
function horizon(scene, rnd, sandstone) {
  const heading = route.obstacle.id === 'escalator' ? 1.27 : 0;
  for (const far of [false, true]) {
    const n = 896,
      rows = far ? 26 : 34;
    const g = new T.PlaneGeometry(1, 1, n, rows),
      p = g.attributes.position;
    const rgb = [];
    for (let i = 0; i <= n; i++) {
      const a = ((i % n) * 2 * PI) / n;
      const massif = sin(4 * a + 1.2) + 0.55 * cos(7 * a) + 0.28 * sin(12 * a) - 0.25 * cos(15 * a);
      const outcrop = Math.tanh(5.4 * sin(6 * a) + 1.28 * cos(47 * a) + 1.2 * sin(29 * a));
      const crest = far
        ? 27 + 19 * massif + 5 * cos(22 * a) - 6 * abs(sin(36 * a) + 0.64 * cos(69 * a))
        : 17 + 2 * sin(7 * a) + 3 * massif + 9 * outcrop + 2.5 * Math.tanh(4 * sin(19 * a));
      for (let j = 0; j <= rows; j++) {
        const t = j / rows,
          shift = a + 0.062 * t * sin(a * 15) + 0.011 * t;
        const ridge =
          2.45 * sin(53 * shift) + 1.28 * cos(98 * shift) + 0.69 * cos(151 * shift) + 0.25 * sin(252 * shift);
        // Almost vertical cap rock over a sloping apron of fallen material.
        const r =
          (far ? 313 - 134 * t : 168 - 8 * t - 76 * max(0, t - 0.39) - 2.5 * ramp(0.09, 0.15, t)) +
          5.3 * sin(11 * a) +
          ridge * (far ? 1.2 : 0.84);
        const y =
          crest +
          (far ? 1.4 : 0.21) * ridge -
          (far ? 96 * t : 39 * t + 27 * t * t) +
          0.61 * sin(55 * shift + t * 35) +
          0.41 * cos(a * 213 - t * 27) +
          0.57 * rnd();
        const index = j * (n + 1) + i;
        p.setXYZ(index, r * sin(a - heading), y, -r * cos(a - heading) - route.end * 0.5);
        g.attributes.uv.setXY(index, (i / n) * 48, y / 16 + 0.18 * sin(5 * a));
        const hue = new T.Color(far ? 0x44445b : 0x763c31);
        if (far) hue.lerp(new T.Color(0xd4d1da), ramp(48, 64, y - 2.2 * ridge + 9 * rnd()));
        else hue.lerp(new T.Color(0xcf845f), 0.46 + 0.24 * sin(y * 0.83 + 0.51 * sin(23 * a)) + 0.08 * ridge);
        hue.multiplyScalar(1.26 + 0.36 * rnd() + 0.36 * sin(81 * shift)).toArray(rgb, 3 * index);
      }
    }
    // Close the seam, including the small random variation at the rim.
    for (let j = 0; j <= rows; j++) {
      const i = j * (n + 1);
      p.copyAt(i + n, p, i);
      rgb.copyWithin((i + n) * 3, i * 3, (i + 1) * 3);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3));
    g.computeVertexNormals();
    const hills = new T.Mesh(
      g,
      new T.MeshLambertMaterial({
        side: T.DoubleSide,
        vertexColors: true,
        map: sandstone.map,
        normalMap: sandstone.normalMap,
        normalScale: new T.Vector2(1.36, 1.36),
      }),
    );
    scene.add(hills);
  }
}

// The junipers and low scrub grow only in pockets away from the polished line.
// Root every plant at a shared vertex of the high and low detail ground.
export function bushes(g) {
  const rnd = stream(9384),
    p = g.attributes.position;
  const stride = g.parameters.widthSegments + 1;
  const plants = [];
  for (let j = 20; j < g.parameters.heightSegments - 20; j += 4) {
    for (let k = 4; k < stride - 4; k++) {
      const i = j * stride + k,
        x = p.getX(i),
        s = -p.getZ(i),
        d = abs(x - route.line(s));
      if (d < 4.9 || d > 72 || s < -45 || s > route.end + 45) continue;
      const foot = s < 21 || s > route.end - 7;
      if (!foot && d < 13) continue;
      if (rnd() > (d > 14 ? 0.042 : 0.027) * (foot ? 1 : 0.45)) continue;
      const y = p.getY(i);
      if (abs(p.getY(i + 1) - p.getY(i - 1)) > 0.89 * (p.getX(i + 1) - p.getX(i - 1))) continue;
      plants.push({ i, x, s, y, h: (0.18 + 2.3 * rnd() ** 3) * (d < 7 ? 0.42 : 1) });
    }
  }
  return plants;
}
// A cutout spray of needles. Cross several sprays along each stem so the
// silhouette stays open when looking up through a bush from the chute.
function juniper(rnd) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 256;
  const ctx = sheet.getContext('2d');
  function shoot(x, y, a, l, k) {
    const dx = cos(a) * l,
      dy = sin(a) * l;
    ctx.strokeStyle = k > 1 ? '#ad8963' : '#d8d8be';
    ctx.lineWidth = k * 0.85 + 1.35;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
    if (k > 0) {
      for (let j = 0; j < 5; j++) {
        const t = 0.29 + 0.169 * j;
        shoot(
          x + dx * t,
          y + dy * t,
          a + (j % 2 ? -1 : 1) * (0.39 + 0.65 * rnd()),
          l * (0.36 + 0.25 * rnd()),
          k - 1,
        );
      }
    } else {
      for (let j = 0; j < 14; j++) {
        const v = 121 + Math.floor(133 * rnd());
        ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
        ctx.fillRect(
          x + dx + (rnd() - 0.5) * 18,
          y + dy + (rnd() - 0.5) * 18,
          1.6 + 3.1 * rnd(),
          1.8 + 3.4 * rnd(),
        );
      }
    }
  }
  for (let j = 0; j < 7; j++) shoot(128, 129, j * 2.4, 53 + 26 * rnd(), 2);
  return new T.CanvasTexture(sheet);
}
function desert(scene, g, rnd) {
  const plants = bushes(g),
    m = new T.Object3D();
  const twig = new T.CylinderGeometry(0.28, 1, 1, 5);
  const wood = new T.InstancedMesh(
    twig,
    new T.MeshLambertMaterial({ name: 'bark', color: 0x68462d }),
    plants.length * 6,
  );
  const leaf = new T.PlaneGeometry(2.75, 2.4);
  const mat = new T.MeshLambertMaterial({
    name: 'canopy',
    map: juniper(rnd),
    alphaTest: 0.28,
    side: T.DoubleSide,
  });
  const crowns = new T.InstancedMesh(leaf, mat, plants.length * 18);
  wood.count = crowns.count = 0;
  const up = new T.Vector3(0, 1, 0);
  for (const { x, y, s, h } of plants) {
    const col = new T.Color(h > 1 ? 0x777535 : 0xafa777).multiplyScalar(0.64 + 0.68 * rnd());
    for (let j = 0; j < 6; j++) {
      const a = 2.4 * j,
        l = h * (0.16 + 0.34 * rnd());
      const dir = new T.Vector3(cos(a) * l, h * (0.42 + 0.44 * rnd()), sin(a) * l);
      m.position.set(x, y - 0.065, -s).addScaledVector(dir, 0.5);
      m.scale.set(0.033 * h, dir.length(), 0.033 * h);
      m.quaternion.setFromUnitVectors(up, dir.clone().normalize());
      m.updateMatrix();
      wood.setMatrixAt(wood.count++, m.matrix);
      for (let z = 0; z < 3; z++) {
        m.position.set(x, y - 0.065, -s).addScaledVector(dir, 1 - 0.155 * z);
        const r = h * (0.19 + 0.18 * rnd());
        m.scale.set(r, 0.85 * r, r);
        m.rotation.set((rnd() - 0.5) * 1.8, a + z * 1.5, rnd() - 0.5);
        m.updateMatrix();
        crowns.setMatrixAt(crowns.count, m.matrix);
        crowns.setColorAt(crowns.count++, col.clone().multiplyScalar(z ? 0.59 : 1));
      }
    }
  }
  for (const mesh of [wood, crowns]) {
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// Small steel eyes are bolted to the bedrock, with the cable ending on the bow.
function eyes(scene, g, obstacles) {
  const pos = g.attributes.position;
  const stride = g.parameters.widthSegments + 1;
  const mat = new T.MeshStandardMaterial({ color: 0x65534a, roughness: 0.56, metalness: 0.32 });
  for (let at = 21; at < route.end + 6; at += 9) {
    const side = (at - 21) % 18 === 0 ? 1 : -1;
    const row = 4 * Math.round((route.end + 16 - at) / 0.32) + 56;
    const i = row * stride + g.parameters.widthSegments / 2 + side * (at > route.end - 9 ? 64 : 35);
    const x = pos.getX(i),
      y = pos.getY(i),
      s = -pos.getZ(i);
    const ring = new T.Mesh(new T.TorusGeometry(0.082, 0.019, 7, 14), mat);
    ring.position.set(x, y + 0.026, -s);
    ring.castShadow = true;
    scene.add(ring);
    obstacles.push({ eye: true, x, s, tie: new T.Vector3(x, y + 0.09, -s) });
  }
}

export function sandstone(scene, sun, g, axle, obstacles) {
  const rnd = stream(854),
    loader = new T.TextureLoader(),
    ready = [],
    // Sharpening the rock seen edge-on is a quarter of the work on the TV.
    tv = !!globalThis.window?.tvConvoy;
  function texture(file, colour = true) {
    const map = new T.Texture();
    ready.push(
      loader.loadAsync('./moab/' + file + '.jpg').then((t) => {
        map.image = t.image;
        map.needsUpdate = true;
      }),
    );
    if (colour) map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = tv && file !== 'sky' ? 2 : 4;
    return map;
  }
  const stone = texture('sandstone', false);
  let broad = stone;
  if (tv) {
    broad = stone.clone();
    broad.anisotropy = 1;
    ready[0] = ready[0].then(() => (broad.needsUpdate = true));
  }
  const mat = rockMaterial(stone, broad, texture('sandstone-normal', false), axle);
  scene.fog = new T.FogExp2(0xb8b5c1, 0.00315);
  scene.background.copy(scene.fog.color);
  const hemi = scene.children.find((o) => o.isHemisphereLight);
  hemi.color.setHex(0xc0d9ff);
  hemi.groundColor.setHex(0xf0b694);
  hemi.intensity = 1.42;
  sun.color.setHex(0xfff1da);
  sun.intensity = 3.55;
  sun.target.position.set(0, route.height(route.line(route.end / 2), route.end / 2), -route.end / 2);
  sun.position.copy(sun.target.position).add(new T.Vector3(54, 86, 51));
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 46, bottom: -46, near: 5, far: 210 });
  sun.shadow.camera.updateProjectionMatrix();
  let sky;
  if (!scene.userData.weather) {
    sky = new T.Mesh(
      new T.SphereGeometry(397, 64, 32),
      new T.MeshBasicMaterial({ map: texture('sky'), side: T.BackSide, depthWrite: false, fog: false }),
    );
    sky.scale.x = -1;
    sky.rotation.y = 1.52;
    sky.renderOrder = -5;
    scene.add(sky);
  }
  horizon(scene, rnd, mat);
  desert(scene, g, rnd);
  eyes(scene, g, obstacles);
  return {
    mat,
    ready: Promise.all(ready),
    update(_t, c) {
      if (sky) sky.position.set(c.x, c.y, -c.s);
    },
  };
}
