import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gust } from '../tasmania/vegetation.js';
import { stream } from '../crossing/fracture.js';

// Grass trees (Xanthorrhoea): a black woody trunk, a tight dead sheath skirt,
// a spiky firestick scape on some, and a crown of stiff strap leaves on all.
// One merged crown geometry feeds every instance; per-plant variation comes
// from instance scale, rotation and tint.
const { sin, cos } = Math;

// The golden angle: successive leaves miss each other, which is what keeps
// the rosette dense instead of fanned.
const golden = 2.39996322972865332;

export function crown() {
  const rng = stream(9137),
    p = [],
    c = [];
  for (let i = 0; i < 100; i++) {
    // 88 live leaves climb from near-vertical out past horizontal; the last
    // 12 are dead, sagging below the crown centre to hang down the trunk.
    const dead = i >= 88,
      a = i * golden,
      theta = dead ? 2.15 + 0.75 * rng() : 0.3 + 1.5 * rng(),
      len = dead ? 0.85 + 0.55 * rng() : 0.5 + 0.5 * rng(),
      half = dead ? 0.01 + 0.008 * rng() : 0.008 + 0.006 * rng(),
      droop = len * (dead ? 0.5 + 0.5 * rng() : 0.12 + 0.3 * rng()),
      shade = 0.82 + 0.36 * rng(),
      base = dead ? [0.3, 0.22, 0.12] : [0.13, 0.17, 0.09],
      tip = dead ? [0.62, 0.52, 0.3] : [0.38, 0.42, 0.22];
    // The side vector comes from the azimuth, never from dir: deriving it as
    // (-dir.z, 0, dir.x) collapses to zero when a leaf points straight up.
    const dir = new T.Vector3(
      sin(theta) * cos(a),
      cos(theta),
      sin(theta) * sin(a),
    ),
      side = new T.Vector3(-sin(a), 0, cos(a));
    // A strap leaf is a V-groove channel: each ring carries two lifted edges
    // with the crease between them, and the width tapers to a quarter at the
    // tip so no triangle ever degenerates. Four rings, twelve triangles.
    const rings = [];
    for (const t of [0, 1 / 3, 2 / 3, 1]) {
      const w = half * (1 - 0.75 * t * t),
        x = dir.x * len * t,
        y = dir.y * len * t - droop * t * t,
        z = dir.z * len * t;
      rings.push([
        t,
        new T.Vector3(x + side.x * w, y + 0.8 * w, z + side.z * w),
        new T.Vector3(x, y, z),
        new T.Vector3(x - side.x * w, y + 0.8 * w, z - side.z * w),
      ]);
    }
    const put = (v, t) => {
      p.push(v.x, v.y, v.z);
      c.push(
        (base[0] + (tip[0] - base[0]) * t) * shade,
        (base[1] + (tip[1] - base[1]) * t) * shade,
        (base[2] + (tip[2] - base[2]) * t) * shade,
      );
    };
    for (let r = 0; r < 3; r++) {
      const [t0, e0, k0, f0] = rings[r],
        [t1, e1, k1, f1] = rings[r + 1];
      put(e0, t0); put(e1, t1); put(k1, t1);
      put(e0, t0); put(k1, t1); put(k0, t0);
      put(k0, t0); put(k1, t1); put(f1, t1);
      put(k0, t0); put(f1, t1); put(f0, t0);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  geo.computeVertexNormals();
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  material.name = 'grass-tree-crown';
  // Stiff leaves only shiver in a gust. Same gust uniform the tasmania sedges
  // read; the weight fades to nothing at the crown centre, so the rosette
  // pivots about its heart instead of sliding whole.
  material.customProgramCacheKey = () => 'gt-crown';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gust = gust;
    shader.vertexShader =
      'uniform vec2 gust;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
        #include <project_vertex>
        float phase=.72+.28*sin(gust.x*2.2+instanceMatrix[3].x*.83+instanceMatrix[3].z*.61);
        float weight=smoothstep(.12,.8,length(position.xz));
        vec3 bend=vec3(1.,.22,.45)*gust.y*phase*weight*.45;
        mvPosition.xyz+=mat3(viewMatrix)*bend*length(instanceMatrix[1].xyz);
        gl_Position=projectionMatrix*mvPosition;
        `,
      );
  };
  return [geo, material];
}

export function scape() {
  // Firestick: a tapered spike that darkens from the woody base to a straw
  // tip. Rings run from the profile, so vertex index % points.length gives
  // the ring parameter without any index attribute.
  const points = [
    new T.Vector2(1, 0),
    new T.Vector2(0.8, 0.2),
    new T.Vector2(0.58, 0.42),
    new T.Vector2(0.38, 0.62),
    new T.Vector2(0.22, 0.8),
    new T.Vector2(0.1, 0.94),
    new T.Vector2(0.02, 1.02),
    new T.Vector2(0, 1.06),
  ];
  const geo = new T.LatheGeometry(points, 7),
    n = points.length,
    col = [],
    dark = new T.Color(0x2a3014),
    straw = new T.Color(0xe0d194),
    tint = new T.Color();
  for (let v = 0; v < geo.attributes.position.count; v++) {
    tint.copy(dark).lerp(straw, (v % n) / (n - 1));
    col.push(tint.r, tint.g, tint.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  material.name = 'grass-tree-scape';
  return [geo, material];
}

export function trunk() {
  // A grass-tree trunk swells at the base and necks under the crown. Eight
  // radial segments, flat-shaded, reads as the old blackened sheath skirt.
  // A fan cap closes the top so a crown set on it never shows a gap.
  const profile = [
    [1.0, 0],
    [0.86, 0.05],
    [0.66, 0.16],
    [0.52, 0.34],
    [0.5, 0.55],
    [0.58, 0.74],
    [0.55, 0.88],
    [0.46, 1.0],
  ].map(([r, y]) => new T.Vector2(r, y));
  const lathe = new T.LatheGeometry(profile, 8).toNonIndexed();
  lathe.computeVertexNormals();
  const cap = new T.BufferGeometry(),
    p = [],
    nrm = [],
    uv = [];
  // Pure triangle soup: winding (centre, p_{j+1}, p_j) gives +Y normals; the
  // reverse order would face the crown's shadow straight into the sky.
  for (let j = 0; j < 8; j++) {
    const a0 = (j / 8) * 2 * Math.PI,
      a1 = ((j + 1) / 8) * 2 * Math.PI;
    p.push(
      0, 1, 0,
      0.46 * cos(a1), 1, 0.46 * sin(a1),
      0.46 * cos(a0), 1, 0.46 * sin(a0),
    );
    for (let i = 0; i < 3; i++) {
      nrm.push(0, 1, 0);
      uv.push(0, 0);
    }
  }
  cap.setAttribute('position', new T.Float32BufferAttribute(p, 3));
  cap.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
  cap.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  // No second computeVertexNormals: the lathe already carries flat per-face
  // normals and the cap's +Y ones must survive the merge untouched.
  return mergeGeometries([lathe, cap]);
}
