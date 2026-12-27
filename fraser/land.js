import { markers } from './markers.js';
import { water } from './water.js';
import { dawn } from './dawn.js';
import { rainforest } from './forest.js';
import * as T from 'three';
import { ramp } from '../playground/course.js';
import { forestFloor, light } from '../forest/floor.js';
import { grain } from '../tasmania/grain.js';
import {
  end,
  forest,
  groove,
  height,
  line,
  metres,
  span,
  width,
  lakeEdge,
  coast,
  channel,
  nearest,
} from './route.js';

const { abs, sin, cos, max, min } = Math;
const spacing = 0.26,
  columns = 88,
  far = end + 160;
export function terrain() {
  const rows = Math.ceil((far + 140) / spacing);
  const g = new T.PlaneGeometry(1, 1, columns, rows);
  const { position: p, uv } = g.attributes;
  const colours = new Float32Array(3 * p.count);
  const [sand, white, ruts, mulch, moss, damp, heath] = [
    0xfbd9a5, 0xfff4db, 0x99704c, 0x563d27, 0x4b5b26, 0xb28c63, 0x747335,
  ].map((c) => new T.Color(c));
  const col = new T.Color();
  for (let j = 0; j <= rows; j++) {
    const s = far - j * spacing,
      m = metres(s),
      scale = span(s),
      centre = line(s),
      f = forest(m);
    const c = nearest(s),
      edge = width(m);
    for (let k = 0; k <= columns; k++) {
      const b = k - columns / 2,
        a = abs(b),
        i = j * (columns + 1) + k;
      // Concentrate the small triangles under the wheels. Beyond the verges,
      // larger triangles carry the unbroken dune faces to the horizon.
      const dx = b * 0.16 * scale + Math.sign(b) * (max(0, a - 18) * 0.29 + max(0, a - 27) ** 2 * 0.42);
      const x = centre + dx,
        u = dx / scale,
        y = height(x, s);
      const variation =
        sin(0.8 * s + x * 0.92) * 0.18 + 0.22 * cos(1.8 * x - s * 0.36) + 0.14 * sin(3 * x + 2 * s);
      const verge = abs(u) - edge + variation;
      const shore = m < 100 ? lakeEdge(x, s) : m > 1010 ? coast(s) - x : 100;
      const bank = abs(channel(x, s, c)) - c.width;
      const track = 1 - ramp(0.04, 0.41, groove(u, m));
      col
        .copy(sand)
        .lerp(white, 0.25 + 0.65 * (1 - ramp(18, 110, m)) + 0.07 * sin(u * 0.35 + s * 0.23))
        .lerp(damp, 0.86 * (1 - ramp(0, 4, Math.min(shore, bank))))
        .lerp(heath, ramp(27, 45, shore + variation * 5) * ramp(1018, 1094, m))
        .lerp(heath, ramp(12, 22, shore + variation * 4) * (1 - ramp(48, 78, m)) * ramp(2, 9, abs(u)))
        .lerp(heath, ramp(45, 83, abs(u) + 5 * variation) * ramp(538, 635, m) * (1 - ramp(945, 1040, m)))
        .lerp(ruts, track * (0.48 + 0.02 * f + 0.09 * sin(s * 1.25 + x)))
        .lerp(mulch, ramp(-0.5, 0.53, verge) * f * ramp(0, 3, bank))
        .lerp(moss, ramp(0.19, 2, verge) * f * (0.59 + 0.53 * variation) * ramp(-0.2, 2, bank))
        .multiplyScalar((1 + variation * (0.07 + f * 0.29)) * (1 - f * 0.24 * ramp(-1.1, 0.6, verge)));
      col.toArray(colours, i * 3);
      p.setXYZ(i, x, y, -s);
      uv.setXY(i, x, s);
    }
  }
  g.setAttribute('color', new T.BufferAttribute(colours, 3));
  g.computeVertexNormals();
  return g;
}

function sandMaterial(axle) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  mat.customProgramCacheKey = () => 'fraser-sand';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.axle = axle;
    shader.uniforms.sandTile = { value: grain() };
    shader.vertexShader =
      'varying vec2 sandPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      sandPoint = uv;`,
      );
    shader.fragmentShader =
      'float sandy=1.; vec3 sandTilt=vec3(0.);\nuniform vec4 axle; uniform sampler2D sandTile; varying vec2 sandPoint;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 p=sandPoint;
      vec2 d=p-axle.xy;
      vec2 local=vec2(dot(d,axle.wz*vec2(1.,-1.)),dot(d,axle.zw));
      float occlusion=length(max(vec2(0.),abs(local)-vec2(.54,1.09)));
      diffuseColor.rgb*=mix(.32,1.,smoothstep(0.,.93,occlusion));
      vec3 fleck=texture2D(sandTile,p*.48).rgb-.5;
      vec3 sand=texture2D(sandTile,p*.047).rgb-.5;
      float waves=p.y*32.+p.x*8.+sand.x*15.+sand.y*2.+2.*sin(.48*p.x+.72*p.y);
      float ripple=(sin(waves)+.32*sin(2.*waves))*(1.-smoothstep(.6,3.,fwidth(waves)));
      float exposed=smoothstep(525.,570.,p.y)*(1.-smoothstep(970.,1015.,p.y));
      vec3 dimple=texture2D(sandTile,p*.19+fleck.xy*.01).rgb-.5;
      float blown=smoothstep(-.27,.2,sand.x);
      diffuseColor.rgb*=1.+(dot(fleck,vec3(.083,.13,.38))+dot(sand,vec3(.15,.08,.16))+
        (.02+.083*exposed)*ripple*blown)*mix(.4,1.,sandy);
      // Grains, soft hollows and the ripples left by the wind catch the low sun.
      float close=1.-smoothstep(5.,26.,distance(vViewPosition,vec3(0.)));
      sandTilt=vec3(fleck.r,0.,fleck.g)*.55*close+vec3(dimple.r,0.,dimple.g)*.8;
      sandTilt+=vec3(-.24,0.,.97)*cos(waves)*(.07+.24*exposed)*blown*(1.-smoothstep(.6,3.,fwidth(waves)));
      sandTilt*=sandy;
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
export function landscape(scene, sun, canopy, barkMap) {
  const axle = { value: new T.Vector4(0, 10, 0, 1) };
  const g = terrain(),
    land = new T.Mesh(g, sandMaterial(axle));
  land.name = 'ford terrain';
  land.receiveShadow = true;
  scene.add(land);
  const obstacles = [{ terrain: true, points: g.attributes.position.array, indices: g.index.array }];
  function trim(s) {
    const reach = metres(s) > 515 ? 235 : 140;
    const row = Math.max(0, Math.floor((far - s - reach) / spacing));
    g.setDrawRange(row * columns * 6, Math.ceil((2 * reach) / spacing + 2) * columns * 6);
  }
  trim(10);
  const sunbeams = dawn(scene, sun);
  // Fallen leaves and moss under the forest. The sand stays bare. The light through the trees
  // already takes the TV and phones close to their limit here, so they keep the painted colours.
  const ready = light()
    ? undefined
    : forestFloor(
        land.material,
        '(sandy=smoothstep(.13,.27,base.g+ragged*.09))',
        '.6+.4*smoothstep(0.,.12,(base.g-.8*base.r)/(base.g+base.r+.002)+ragged*.1)',
      );
  sunbeams.light(land.material);
  sunbeams.update({ x: 0, s: 10, y: 1 });
  const pools = water(scene, sun, sunbeams.canopy);
  const posts = markers(scene, obstacles);
  const plants = rainforest(scene, obstacles, canopy, barkMap, sunbeams.light);
  return {
    obstacles,
    ready,
    shadeRock(c) {
      axle.value.set(c.x, c.s, sin(c.yaw), cos(c.yaw));
    },
    water(t, c) {
      trim(c.s);
      posts(c.s);
      plants(t, c);
      sunbeams.update(c);
      pools(t, c);
    },
  };
}
