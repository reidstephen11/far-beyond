// Draws wheel tracks as real hollows in the ground. Wherever a tyre has pressed the soil, the ground's own
// triangles are taken out and finer ones put in their place, following the depths in src/sim/world/ruts.ts.
// They use the same material and blend the same corners, so untouched ground looks exactly as it did.
import * as T from 'three';
import { PATCH, RutField } from '../src/sim/world/ruts.ts';

/** Tracks are drawn in squares this wide, in metres, so those out of view are skipped. */
const SECTION = 4;
/** The ground is searched in squares this wide, in metres. */
const SEARCH = 1;
/** Ground triangles are halved until their longest side is no more than this, in metres. */
const FINEST = 0.13;
/** Triangles wider than this lie beyond the playable ground. */
const WIDEST = 5;
/** The most time a frame spends on reshaping the ground, in milliseconds. */
const BUDGET = 2;
/** Tracks are reshaped this often, in seconds. The tyre hides the newest part. */
const EVERY = 0.045;

const place = (i, j) => (i + 32768) * 65536 + j + 32768;

/** Lists the triangles near each square of ground. */
function finder(position, index) {
  const triangles = Math.floor(index.count / 3),
    p = position.array,
    order = index.array;
  let west = Infinity,
    north = Infinity,
    east = -Infinity,
    south = -Infinity;
  const box = new Float32Array(4);
  function bounds(t) {
    const a = 3 * order[3 * t],
      b = 3 * order[3 * t + 1],
      c = 3 * order[3 * t + 2];
    box[0] = Math.min(p[a], p[b], p[c]);
    box[1] = Math.min(p[a + 2], p[b + 2], p[c + 2]);
    box[2] = Math.max(p[a], p[b], p[c]);
    box[3] = Math.max(p[a + 2], p[b + 2], p[c + 2]);
    return box[2] - box[0] < WIDEST && box[3] - box[1] < WIDEST;
  }
  for (let t = 0; t < triangles; t++) {
    if (!bounds(t)) continue;
    west = Math.min(west, box[0]);
    north = Math.min(north, box[1]);
    east = Math.max(east, box[2]);
    south = Math.max(south, box[3]);
  }
  const cols = Math.floor((east - west) / SEARCH) + 1,
    rows = Math.floor((south - north) / SEARCH) + 1;
  const first = new Uint32Array(cols * rows + 1);
  const each = (visit) => {
    for (let t = 0; t < triangles; t++) {
      if (!bounds(t)) continue;
      const i1 = Math.floor((box[2] - west) / SEARCH),
        j1 = Math.floor((box[3] - north) / SEARCH);
      for (let j = Math.floor((box[1] - north) / SEARCH); j <= j1; j++)
        for (let i = Math.floor((box[0] - west) / SEARCH); i <= i1; i++) visit(j * cols + i, t);
    }
  };
  each((cell) => first[cell + 1]++);
  for (let i = 0; i < cols * rows; i++) first[i + 1] += first[i];
  const list = new Uint32Array(first[cols * rows]),
    next = first.slice();
  each((cell, t) => (list[next[cell]++] = t));
  // Taking a triangle out of the ground changes its corners in the index, so keep them here.
  const corners = new Map();
  return {
    corners(t) {
      let c = corners.get(t);
      if (!c) corners.set(t, (c = [order[3 * t], order[3 * t + 1], order[3 * t + 2]]));
      return c;
    },
    /** Every triangle on ground that has changed since it was last drawn. */
    changed(soil, visit) {
      const squares = new Set();
      for (const k of soil.changed) {
        const { x, z } = RutField.corner(k);
        for (const px of [x, x + PATCH])
          for (const pz of [z, z + PATCH]) {
            const i = Math.floor((px - west) / SEARCH),
              j = Math.floor((pz - north) / SEARCH);
            if (i >= 0 && j >= 0 && i < cols && j < rows) squares.add(j * cols + i);
          }
      }
      for (const cell of squares)
        for (let k = first[cell]; k < first[cell + 1]; k++) {
          const [a, b, c] = this.corners(list[k]);
          if (
            soil.touches(
              Math.min(p[3 * a], p[3 * b], p[3 * c]),
              Math.min(p[3 * a + 2], p[3 * b + 2], p[3 * c + 2]),
              Math.max(p[3 * a], p[3 * b], p[3 * c]),
              Math.max(p[3 * a + 2], p[3 * b + 2], p[3 * c + 2]),
              true,
            )
          )
            visit(list[k]);
        }
    },
  };
}

/**
 * Hollows are shaded, and turned soil is darker than the dry surface. Call once the ground's own look is
 * settled and before anything is drawn, so its shader is only built once. `damp` (0..1) is how wet the soil
 * is below the surface: a tyre that cuts into damp ground turns up dark mud.
 */
export function shadeTracks(scene, damp = 0) {
  const material = scene.getObjectByName('ford terrain')?.material;
  if (!material) return;
  const compile = material.onBeforeCompile,
    key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-tracks';
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.damp = { value: damp };
    shader.vertexShader =
      'attribute float rut; varying float sunk; varying vec2 clod;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n sunk=rut; clod=position.xz;',
      );
    shader.fragmentShader =
      'varying float sunk; varying vec2 clod; uniform float damp;\n' +
      shader.fragmentShader.replace(
        /#include <lights_(lambert|physical)_fragment>/,
        `diffuseColor.rgb*=1.-.4*smoothstep(.0,.1,sunk)-.18*smoothstep(.1,.24,sunk)-.12*smoothstep(0.,.03,-sunk);
        if(damp>0.&&abs(sunk)>.004) {
          // Fresh mud, torn into clods. Some of it lies on the ridge beside the track.
          vec2 q=clod*17.+1.3*sin(clod.yx*23.);
          float torn=.5+.25*sin(q.x)*sin(q.y)+.25*sin(q.x*2.7+q.y*1.9)*sin(q.y*3.1-q.x);
          float fresh=damp*max(smoothstep(.01,.034,sunk+(torn-.5)*.012),.55*smoothstep(.004,.02,-sunk-(torn-.5)*.012));
          diffuseColor.rgb*=mix(vec3(1.),vec3(.46,.40,.37)*(.78+.44*torn),fresh);
        }
        $&`,
      );
  };
}

export function rutMesh(scene) {
  const land = scene.getObjectByName('ford terrain');
  if (!land) return () => {};
  const source = land.userData.finest ?? land.geometry,
    index = source.index;
  const names = Object.keys(source.attributes).filter((name) => name !== 'rut');
  const sizes = names.map((name) => source.attributes[name].itemSize);
  const position = source.attributes.position;

  const ground = finder(position, index);
  /** The finer shape of each ground triangle that has been taken out. */
  const pieces = new Map();
  const sections = new Map();
  let soil = null;
  const waiting = new Set(); // triangles to reshape
  const stale = new Set(); // sections to send to the graphics chip again

  // Where the position and slope of each point are kept in a piece.
  const P = names.indexOf('position'),
    N = names.indexOf('normal');
  function reshape(t) {
    const corner = ground.corners(t);
    const x = corner.map((i) => position.getX(i)),
      z = corner.map((i) => position.getZ(i));
    // Each point is its share of the second and third corners. Halving keeps the shares exact.
    const X = (q) => x[0] + (x[1] - x[0]) * q[0] + (x[2] - x[0]) * q[1],
      Z = (q) => z[0] + (z[1] - z[0]) * q[0] + (z[2] - z[0]) * q[1];
    const known = new Map(),
      points = [],
      order = [];
    function point(q) {
      const name = q[0] * 1048576 * 2097152 + q[1] * 1048576;
      let k = known.get(name);
      if (k === undefined) {
        known.set(name, (k = points.length));
        points.push(q);
      }
      return k;
    }
    // Halve the longest side each time, so narrow triangles don't end up as slivers. Triangles on each
    // side of an edge halve it at the same place.
    function split(a, b, c) {
      const ax = X(a),
        az = Z(a),
        bx = X(b),
        bz = Z(b),
        cx = X(c),
        cz = Z(c);
      const ab = Math.hypot(ax - bx, az - bz),
        bc = Math.hypot(bx - cx, bz - cz),
        ca = Math.hypot(cx - ax, cz - az),
        longest = Math.max(ab, bc, ca);
      if (longest <= FINEST) {
        order.push(point(a), point(b), point(c));
        return;
      }
      if (
        !soil.touches(Math.min(ax, bx, cx), Math.min(az, bz, cz), Math.max(ax, bx, cx), Math.max(az, bz, cz))
      ) {
        order.push(point(a), point(b), point(c));
        return;
      }
      const middle = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (longest === ab) {
        const m = middle(a, b);
        split(a, m, c);
        split(m, b, c);
      } else if (longest === bc) {
        const m = middle(b, c);
        split(a, b, m);
        split(a, m, c);
      } else {
        const m = middle(c, a);
        split(a, b, m);
        split(m, b, c);
      }
    }
    if (!soil.touches(Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z))) return null;
    split([0, 0], [1, 0], [0, 1]);

    // Small triangles meeting the side of a larger one can leave pinholes. Lay the whole triangle underneath,
    // out of sight, so that the ground shows through them and not the sky.
    const count = points.length;
    order.push(count, count + 1, count + 2);
    points.push([0, 0], [1, 0], [0, 1]);
    const depths = new Float32Array(count + 3);
    let deepest = 0;
    for (let k = 0; k < count; k++) {
      depths[k] = soil.depthAt(X(points[k]), Z(points[k]));
      deepest = Math.max(deepest, depths[k]);
    }
    depths.fill(deepest + 0.03, count);
    const data = names.map((name, m) => {
      const size = sizes[m],
        attribute = source.attributes[name],
        values = new Float32Array(points.length * size);
      for (let e = 0; e < size; e++) {
        const [a, b, c] = corner.map((i) => attribute.getComponent(i, e));
        points.forEach(([p, q], k) => (values[k * size + e] = a + (b - a) * p + (c - a) * q));
      }
      return values;
    });
    for (let k = 0; k < points.length; k++) {
      data[P][3 * k + 1] -= depths[k];
      if (k >= count) continue;
      // Tilt the ground's own slope by the slope of the hollow.
      const n = data[N],
        h = 0.04,
        px = X(points[k]),
        pz = Z(points[k]),
        up = Math.max(0.2, Math.abs(n[3 * k + 1]));
      n[3 * k] += (up * (soil.depthAt(px + h, pz) - soil.depthAt(px - h, pz))) / (2 * h);
      n[3 * k + 2] += (up * (soil.depthAt(px, pz + h) - soil.depthAt(px, pz - h))) / (2 * h);
      const l = Math.hypot(n[3 * k], n[3 * k + 1], n[3 * k + 2]) || 1;
      for (let e = 0; e < 3; e++) n[3 * k + e] /= l;
    }
    return { data, depths, order };
  }

  function sectionOf(t) {
    const [a] = ground.corners(t);
    return place(Math.floor(position.getX(a) / SECTION), Math.floor(position.getZ(a) / SECTION));
  }
  /** Take a triangle out of the ground, or put it back. */
  function show(t, shown) {
    const c = ground.corners(t);
    for (let i = 0; i < 3; i++) index.array[3 * t + i] = shown ? c[i] : c[0];
    // Ground drawn in lengths sends only its own part again (crossing/tvScenery.js).
    if (land.userData.dig && source === land.geometry) return land.userData.dig(t, !shown);
    index.addUpdateRange(3 * t, 3);
    index.needsUpdate = true;
  }
  function update(t) {
    const piece = reshape(t),
      key = sectionOf(t);
    let section = sections.get(key);
    if (piece) {
      if (!section) sections.set(key, (section = { triangles: new Set(), mesh: null }));
      if (!section.triangles.has(t)) section.triangles.add(t);
      pieces.set(t, piece);
    } else {
      if (!pieces.has(t)) return;
      pieces.delete(t);
      section.triangles.delete(t);
    }
    stale.add(key);
  }
  function build(key) {
    const section = sections.get(key);
    if (section.mesh) {
      scene.remove(section.mesh);
      section.mesh.geometry.dispose();
      section.mesh = null;
    }
    for (const t of section.out ?? []) if (!section.triangles.has(t)) show(t, true);
    for (const t of section.triangles) if (!section.out?.has(t)) show(t, false);
    section.out = new Set(section.triangles);
    if (!section.triangles.size) {
      sections.delete(key);
      return;
    }
    let points = 0,
      corners = 0;
    for (const t of section.triangles) {
      points += pieces.get(t).depths.length;
      corners += pieces.get(t).order.length;
    }
    const arrays = sizes.map((size) => new Float32Array(points * size)),
      rut = new Float32Array(points),
      order = new Uint32Array(corners);
    let at = 0,
      to = 0;
    for (const t of section.triangles) {
      const piece = pieces.get(t);
      piece.data.forEach((values, m) => arrays[m].set(values, at * sizes[m]));
      rut.set(piece.depths, at);
      for (const k of piece.order) order[to++] = at + k;
      at += piece.depths.length;
    }
    const g = new T.BufferGeometry();
    names.forEach((name, m) => g.setAttribute(name, new T.BufferAttribute(arrays[m], sizes[m])));
    g.setAttribute('rut', new T.BufferAttribute(rut, 1));
    g.setIndex(new T.BufferAttribute(order, 1));
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, land.material);
    mesh.name = 'wheel tracks';
    mesh.receiveShadow = true;
    mesh.renderOrder = land.renderOrder;
    mesh.matrixAutoUpdate = false;
    section.mesh = mesh;
    scene.add(mesh);
  }

  let since = 0;
  return (field, dt) => {
    if (field !== soil) {
      // A fresh start gets untouched ground.
      waiting.clear();
      stale.clear();
      pieces.clear();
      for (const [key, section] of [...sections]) {
        section.triangles.clear();
        build(key);
      }
      soil = field ?? null;
      // The same ground can come back after a retry, already drawn once.
      if (soil) for (const k of soil.squares()) soil.changed.add(k);
    }
    if (!soil) return;
    since += dt;
    if (soil.changed.size && since > EVERY) {
      since = 0;
      ground.changed(soil, (t) => waiting.add(t));
      soil.changed.clear();
    }
    if (!waiting.size && !stale.size) return;
    // A long track restored from a save fills in over a second or so.
    const until = performance.now() + BUDGET;
    for (const t of waiting) {
      waiting.delete(t);
      update(t);
      if (performance.now() > until) break;
    }
    let first = true;
    for (const key of stale) {
      if (!first && performance.now() > until) break;
      first = false;
      stale.delete(key);
      build(key);
    }
  };
}
