import * as T from 'three';
import { ground } from './drive.js';
import { stream } from './fracture.js';
import { outcrop, shard } from './rockForms.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sandstoneShelf, shaleFragments } from './sandstone.js';
import { exitLedges, submergedStones, exitRubble, channelSpurs } from './rockExit.js';

const palette = [0xc09c77, 0xaf8869, 0x9b826c, 0xba9678, 0x847b62, 0x938469, 0x686f60, 0x98906f].map(
  (n) => new T.Color(n),
);
const shadow = new T.Color(0x72513f);
export function sandstoneMap() {
  const size = 256,
    values = new Uint8Array(size * size * 4);
  function hash(i, j, n) {
    let x = Math.imul(i + n * 97, 0x45d9f3b) ^ Math.imul(j + n * 313, 0x119de1f3);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }
  function noise(u, v, n) {
    const x = u * n,
      y = v * n,
      i = Math.floor(x),
      j = Math.floor(y);
    const wrap = (k) => (k + n) % n;
    const a = T.MathUtils.smoothstep(x - i, 0, 1),
      b = T.MathUtils.smoothstep(y - j, 0, 1);
    return T.MathUtils.lerp(
      T.MathUtils.lerp(hash(wrap(i), wrap(j), n), hash(wrap(i + 1), wrap(j), n), a),
      T.MathUtils.lerp(hash(wrap(i), wrap(j + 1), n), hash(wrap(i + 1), wrap(j + 1), n), a),
      b,
    );
  }
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = i / size,
        y = j / size;
      const mid = noise(x, y, 13),
        fine = noise(x, y, 57),
        grit = noise(x, y, 117);
      const u = (x + 0.12 * (mid - 0.5) + 0.023 * (fine - 0.5) + 1) % 1;
      const v = (y + 0.09 * (mid - 0.5) + 0.016 * (fine - 0.5) + 1) % 1;
      const broad = noise(u, v, 4),
        split = noise(u, v, 7);
      const k = (j * size + i) * 4;
      values[k] = Math.round(255 * (broad * 0.53 + mid * 0.25 + fine * 0.15 + grit * 0.07));
      values[k + 1] = Math.round(255 * split);
      values[k + 2] = Math.round(255 * (grit * 0.56 + fine * 0.28 + hash(i, j, 255) * 0.16));
      values[k + 3] = 255;
    }
  const texture = new T.DataTexture(values, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.anisotropy = 2;
  texture.needsUpdate = true;
  return texture;
}
function tint(g, tone, rock, dry = false) {
  const n = g.getAttribute('normal'),
    p = g.getAttribute('position'),
    colours = [],
    uv = [];
  // Neighbouring faces repeat each corner. Look up the ground under it once.
  const under = new Map();
  function groundAt(x, z) {
    let row = under.get(x);
    if (!row) under.set(x, (row = new Map()));
    let y = row.get(z);
    if (y === undefined) row.set(z, (y = ground(x, -z)));
    return y;
  }
  for (let i = 0; i < p.count; i++) {
    const c = shadow.clone().lerp(palette[tone], 0.38 + 0.62 * Math.max(0, n.getY(i)));
    if (rock) {
      const h = p.getY(i),
        edge = T.MathUtils.smoothstep(rock.topY - h, 0.04, Math.min(0.74, rock.r * 0.62 + 0.05));
      const buried = 1 - T.MathUtils.smoothstep(h - groundAt(p.getX(i), p.getZ(i)), -0.06, 0.18);
      c.multiplyScalar((1 - 0.27 * edge) * (1 - 0.34 * buried));
    }
    if (dry || p.getZ(i) < -208) {
      const face = 1 - Math.max(0, n.getY(i));
      c.lerp(palette[5], 0.23 * face).multiplyScalar(1.14 - 0.18 * face);
    }
    if (g.attributes.recess) c.multiplyScalar(g.attributes.recess.getX(i));
    colours.push(c.r, c.g, c.b);
    const x = p.getX(i),
      z = p.getZ(i);
    uv.push(x * 0.36 + z * 0.08, z * 0.41 - x * 0.04);
  }
  g.deleteAttribute('recess');
  g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return g;
}
// Bake shade into the existing terrain vertices along the bottom edge of each
// hull. No extra texture, scene object or per-frame work. The middle ring of
// each block contains the shoulder points, ordered around its outline.
function bedShade(terrain, blocks) {
  const { position: p, color: c } = terrain.attributes;
  const edges = [];
  for (const b of blocks) {
    const v = b.vertices,
      n = b.ring * 3;
    for (let j = 0; j < n; j += 3) {
      const a = n + j,
        next = n + ((j + 3) % n);
      const x = v[a],
        z = v[a + 2],
        dx = v[next] - x,
        dz = v[next + 2] - z;
      edges.push({
        x,
        z,
        dx,
        dz,
        lengthSq: dx * dx + dz * dz,
        lo: Math.min(x, x + dx) - 0.48,
        hi: Math.max(x, x + dx) + 0.48,
        near: Math.min(z, z + dz) - 0.48,
        far: Math.max(z, z + dz) + 0.48,
      });
    }
  }
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    if (z > -25 || z < -62 || Math.abs(x) > 16) continue;
    let d2 = 0.48 * 0.48;
    for (const e of edges) {
      if (x < e.lo || x > e.hi || z < e.near || z > e.far) continue;
      const u = x - e.x,
        v = z - e.z;
      const k = T.MathUtils.clamp((u * e.dx + v * e.dz) / e.lengthSq, 0, 1);
      d2 = Math.min(d2, (u - k * e.dx) ** 2 + (v - k * e.dz) ** 2);
    }
    const shade = 0.4 + 0.6 * T.MathUtils.smoothstep(Math.sqrt(d2), 0, 0.48);
    c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade, c.getZ(i) * shade);
  }
}

export function addSandstone(scene, obstacles, terrain, summit = [], flakes = [], dry = false) {
  const blocks = dry ? [] : [...sandstoneShelf(), ...exitLedges(), ...submergedStones(), ...channelSpurs()];
  obstacles.push(...blocks.filter((b) => !b.bed));
  if (!dry) bedShade(terrain, blocks);
  obstacles.push(...summit);
  blocks.push(...summit);
  const chips = [1, 3, 5, 7].map((seed) => shard(seed));
  const geos = blocks.map((b) => tint(outcrop(b), b.tone, b, dry));
  if (!dry) {
    const cobbles = mergeGeometries(geos.filter((g, i) => blocks[i].bed));
    obstacles.push({ bedTriangles: cobbles.attributes.position.array });
    cobbles.dispose();
  }
  // Fragments collect in joints and at the toe of each exposure. Sample
  // the upper envelope once so a chip cannot float over a gap or steep face.
  const rng = stream(381);
  const debris = dry ? [...flakes] : [...shaleFragments(), ...exitRubble(), ...flakes];
  for (const b of blocks) {
    if (b.bed) continue;
    const offset = b.ring * 3;
    for (let j = 0; j < b.ring; j++) {
      if (rng() > 0.36) continue;
      const k = offset + 3 * j;
      const x = b.vertices[k],
        z = b.vertices[k + 2];
      for (let n = 0; n < 4; n++) {
        debris.push({
          x: x + (rng() - 0.5) * 0.61,
          z: z + (rng() - 0.5) * 0.48,
          r: 0.023 + rng() ** 2 * 0.121,
          angle: (rng() - 0.5) * 1.5 - 0.31,
          tone: Math.floor(rng() * 4),
        });
      }
    }
  }
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3(),
    tilt = new T.Quaternion();
  for (const { x, z, r, tone, angle } of debris) {
    normal.copy(up);
    let y = ground(x, -z);
    for (let j = 0; j < blocks.length; j++) {
      const b = blocks[j];
      if ((x - b.x) ** 2 + (z + b.s) ** 2 > b.r * b.r) continue;
      const v = geos[j].attributes.position.array;
      for (let k = 0; k < v.length; k += 9) {
        const a = v[k],
          c = v[k + 2],
          dx = v[k + 3] - a,
          dz = v[k + 5] - c,
          ex = v[k + 6] - a,
          ez = v[k + 8] - c;
        const det = dx * ez - dz * ex;
        if (det >= -1e-8) continue;
        const u = ((x - a) * ez - (z - c) * ex) / det,
          t = (dx * (z - c) - dz * (x - a)) / det;
        if (u >= 0 && t >= 0 && u + t <= 1) {
          const surface = v[k + 1] * (1 - u - t) + v[k + 4] * u + v[k + 7] * t;
          if (surface <= y) continue;
          y = surface;
          const dy = v[k + 4] - v[k + 1],
            ey = v[k + 7] - v[k + 1];
          normal.set(dy * ez - dz * ey, -det, dx * ey - dy * ex).normalize();
        }
      }
    }
    // Rest flakes on the slope and let loose pieces fall away from steep faces.
    const thickness = r * (0.23 + 0.28 * rng());
    const span = r * (0.45 + 0.42 * rng());
    if (normal.y < 0.69) continue;
    geos.push(
      tint(
        chips[tone % chips.length]
          .clone()
          .scale(r, thickness, span)
          .rotateY(angle)
          .applyQuaternion(tilt.setFromUnitVectors(up, normal))
          .translate(x, y - r * 0.1, z),
        tone,
      ),
    );
  }
  // Loose chips are more than half of the triangles. Draw them only near the camera, where they show.
  const tv = !!globalThis.tvConvoy,
    phone = !tv && globalThis.matchMedia?.('(pointer: coarse)').matches;
  const loose = !phone && geos.length > blocks.length ? geos.splice(blocks.length) : null;
  const geometry = mergeGeometries(geos),
    fragments = loose && mergeGeometries(loose);
  if (loose) geos.push(...loose);
  for (const g of geos) g.dispose();
  for (const g of chips) g.dispose();
  if (!geometry) throw Error('Unable to batch the sandstone shelf');
  const material = new T.MeshLambertMaterial({ vertexColors: true, map: sandstoneMap() });
  // Project the soft underbody shade directly onto both surfaces. Avoid a
  // floating plane on the slopes and keep all four tyre contacts independent.
  // A 12 m square covering the exit, marked only by loaded tyres.
  // Stored in stone coordinates so a track follows every fractured face.
  const pixels = new Uint8Array(384 * 384);
  const wearMap = new T.DataTexture(pixels, 384, 384, T.RedFormat);
  wearMap.magFilter = wearMap.minFilter = T.LinearFilter;
  wearMap.needsUpdate = true;
  let lastCar;
  const chassis = new T.Vector4(0, 1000, 1, 0);
  const contacts = Array.from({ length: 4 }, () => new T.Vector3(0, 1000, 0));
  const dirt = scene.getObjectByName('ford terrain').material;
  for (const surface of [material, dirt]) {
    surface.onBeforeCompile = (s) => {
      s.uniforms.tyreWear = { value: wearMap };
      s.uniforms.chassis = { value: chassis };
      s.uniforms.contacts = { value: contacts };
      s.vertexShader =
        'varying vec3 stoneP;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstoneP = position;');
      if (surface === material) {
        // Blend the existing grain around curved shoulders, where projecting
        // the top texture down the face would stretch it into streaks.
        s.vertexShader =
          'varying vec3 rockNormal;\n' +
          s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrockNormal = normal;');
        s.fragmentShader =
          'varying vec3 rockNormal;\n' +
          s.fragmentShader.replace(
            '#include <map_fragment>',
            `
      vec3 weights=rockNormal*rockNormal;
      weights*=weights;
      weights/=max(.00001,weights.x+weights.y+weights.z);
      vec2 east=vec2(stoneP.z*.38,stoneP.y*.72+stoneP.z*.07);
      vec2 north=vec2(stoneP.x*.38,stoneP.y*.72+stoneP.z*.07);
      vec3 grain = weights.y * texture2D(map, vMapUv).rgb
                 + weights.x * texture2D(map, east).rgb
                 + weights.z * texture2D(map, north).rgb;
      vec2 offset=grain.zz*.008;
      vec3 fleck = weights.y * texture2D(map, vMapUv*3.84+offset).rgb
                 + weights.x * texture2D(map, east*3.84+offset).rgb
                 + weights.z * texture2D(map, north*3.84+offset).rgb;
    `,
          );
      }
      s.fragmentShader =
        'uniform sampler2D tyreWear; uniform vec4 chassis; uniform vec3 contacts[4]; varying vec3 stoneP;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      ${
        surface === material
          ? `
      // Broad iron staining, narrow fractures and fine parallel laminations.
      float crack=(1.-smoothstep(.001,.021,abs(grain.g-.49)))*smoothstep(.40,.55,grain.r);
      float layer=stoneP.y+.026*stoneP.x-.062*stoneP.z+.05*(grain.r-.5)+.018*(fleck.r-.5);
      float phase=layer*43.+sin(layer*19.)*1.3;
      float strata=.5+.5*sin(phase);
      float seam=pow(strata,7.)*.21+.092*sin(phase*2.57+grain.r);
      float wear=smoothstep(.39,.70,grain.r+.12*(fleck.r-.5));
      float wet=1.-smoothstep(.075,.41,stoneP.y+.078*(grain.g-.5));
      vec3 stain=mix(vec3(.77,.64,.56),vec3(1.16,1.19,1.23),wear);
      float variation=.98+.38*(grain.b-.5)+.38*(fleck.r-.5)+.27*(fleck.b-.5);
      diffuseColor.rgb *= stain*(variation-seam-.43*crack)*mix(vec3(1.),vec3(.52,.63,.68),wet);
      if(${dry ? 'true' : 'stoneP.z < -208.'}) {
        // Worn edges and iron oxide patches break up the exposed faces.
        float split=1.-smoothstep(.004,.035,abs(grain.g-.47+.19*(fleck.r-.5)));
        float scale=smoothstep(.45,.71,grain.r+.31*(fleck.r-.5));
        diffuseColor.rgb *= (1.02-.49*split+.58*(fleck.b-.5)+.38*(grain.b-.5))*mix(vec3(.91,.92,1.),vec3(1.23,1.19,1.12),scale);
      }
      vec2 slabUV=(vec2(stoneP.x,-stoneP.z)-vec2(-2.,50.))/12.;
      float polish=texture2D(tyreWear,slabUV).r;
      diffuseColor.rgb *= 1.-polish*.29;
      float glint=pow(1.-abs(dot(normalize(cameraPosition-stoneP),vec3(0.,1.,0.))),4.);
      diffuseColor.rgb+=vec3(.14,.15,.135)*glint*(wet+polish);
      `
          : `
      if(${dry ? 'true' : 'stoneP.z < -209. && stoneP.z > -395.'}){
        vec2 st=vec2(stoneP.x+.54*stoneP.y,stoneP.z-.47*stoneP.y);
        ${
          globalThis.tvConvoy
            ? `// The TV reads the picture once for both.
        vec4 worn=texture2D(map,st*.66);
        float grit=worn.r, shade=worn.b;`
            : `float grit=texture2D(map,st*.94).r;
        float shade=texture2D(map,st*.39).b;`
        }
        diffuseColor.rgb *= clamp(.98+1.18*(grit-.67)+.84*(shade-.64),.51,1.45);
      }
      `
      }
      vec2 d = stoneP.xz - chassis.xy;
      vec2 local = vec2(dot(d, chassis.zw),dot(d, vec2(-chassis.w,chassis.z))) / vec2(1.82,3.06);
      float shade = 0.73 * (1.0 - smoothstep(.18,1.0,dot(local,local)));
      if(dot(d,d)<5.0) {
        for(int i=0;i<4;i++) {
          vec3 dp = (stoneP-contacts[i])*vec3(2.95,4.5,2.95);
          shade=max(shade, .93*(1.0-smoothstep(.10,1.0,dot(dp,dp))));
        }
      }
      diffuseColor.rgb *= 1.0-shade;
    `,
        );
    };
    surface.customProgramCacheKey = () => (surface === material ? 'sandstone-contact' : 'road-contact');
  }
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'sandstone approach, creek bed and far-bank climb';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (fragments) {
    const chippings = new T.Mesh(fragments, material);
    chippings.name = 'loose chips';
    chippings.receiveShadow = true;
    chippings.castShadow = !tv;
    Object.assign(chippings.userData, { section: 12, reach: tv ? 36 : 90, hides: true });
    scene.add(chippings);
  }
  return (c) => {
    if (lastCar !== c) {
      pixels.fill(0);
      wearMap.needsUpdate = true;
      lastCar = c;
    }
    chassis.set(c.x, -c.s, Math.cos(c.yaw), Math.sin(c.yaw));
    for (let i = 0; i < 4; i++) {
      const t = c.tyres[i];
      if (
        t.contact &&
        t.h > -0.01 &&
        t.s > 51 &&
        t.s < 61 &&
        t.x > -1.6 &&
        t.x < 9.6 &&
        (Math.abs(c.v) > 0.05 || (c.vehicle?.wheels[i].spin ?? c.spin) > 0.15)
      ) {
        const x = Math.round(32 * (t.x + 2)),
          y = Math.round(32 * (t.s - 50));
        for (let u = -4; u <= 4; u++)
          for (let v = -4; v <= 4; v++) {
            const index = (y + v) * 384 + x + u;
            pixels[index] = Math.max(pixels[index], Math.min(255, 32 * (16 - u * u - v * v)));
          }
        wearMap.needsUpdate = true;
      }
      contacts[i].set(t.x, t.contact ? t.h : 1000, -t.s);
    }
  };
}
