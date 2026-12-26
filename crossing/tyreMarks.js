// The flat marks tyres leave on ground too firm to sink into. Each wheel draws a ribbon that lies on the
// ground, and it darkens whatever is under it, so it keeps the light, shade and colour of that ground.
import * as T from 'three';
import { ground } from './drive.js';

/** Height above the ground (m), enough to clear its triangles. */
const LIFT = 0.027;
/** A mark fades out as its ground sinks this far or heaps up (m). The hollow is the track from there on. */
const SINKS = 0.004,
  SUNK = 0.014;
/** Tyres reshape the ground no further than this from the wheel (m). */
const REACH = 1.2;
/** Places this wide remember how many times they have been driven over (m). */
const PLACE = 0.18,
  /** and a tyre this far to the side still counts. */
  ASIDE = 0.06;
/** Each pass over the same place adds this share of the one before. */
const AGAIN = 0.5;

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

function material() {
  return new T.ShaderMaterial({
    name: 'tyre marks',
    uniforms: T.UniformsUtils.clone(T.UniformsLib.fog),
    fog: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    // Multiplies the picture by the colour drawn.
    blending: T.CustomBlending,
    blendSrc: T.ZeroFactor,
    blendDst: T.SrcColorFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -1,
    vertexShader: `
      attribute vec3 mark;
      attribute vec3 tone;
      varying vec3 vMark;
      varying vec3 vTone;
      #include <fog_pars_vertex>
      void main() {
        vMark=mark;
        vTone=tone;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vMark;
      varying vec3 vTone;
      #include <fog_pars_fragment>
      void main() {
        // Blocks of tread in three rows, which blur together with distance.
        float side=abs(vMark.x), row=step(.36,side);
        float along=vMark.y*11.+.5*row+.25*step(0.,vMark.x)*row;
        float block=smoothstep(.10,.24,abs(fract(along)-.5));
        block=mix(block,.66,smoothstep(.25,.7,fwidth(vMark.y)*11.));
        float a=vMark.z*(1.-smoothstep(.74,1.,side))*(.55+.68*block);
        gl_FragColor=vec4(0.,0.,0.,1.);
        #include <fog_fragment>
        #ifdef USE_FOG
          a*=1.-fogFactor;
        #endif
        gl_FragColor=vec4(mix(vec3(1.),vTone,clamp(a,0.,1.)),1.);
      }`,
  });
}

/** Marks for up to `max` short lengths of ribbon. The newest replace the oldest. */
export function tyreMarks(scene, max) {
  const geometry = new T.BufferGeometry(),
    attribute = (size) =>
      new T.BufferAttribute(new Float32Array(max * 4 * size), size).setUsage(T.DynamicDrawUsage);
  const position = attribute(3),
    /** Across the ribbon (-1 to 1), metres along it, and how strongly it shows. */
    mark = attribute(3),
    /** The share of the ground's own colour that is left. */
    tone = attribute(3);
  const index = new Uint32Array(max * 6);
  for (let i = 0; i < max; i++)
    index.set([4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 2, 4 * i + 1, 4 * i + 3], 6 * i);
  geometry.setAttribute('position', position);
  geometry.setAttribute('mark', mark);
  geometry.setAttribute('tone', tone);
  geometry.setIndex(new T.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  const mesh = new T.Mesh(geometry, material());
  mesh.name = 'tyre marks';
  mesh.frustumCulled = false;
  scene.add(mesh);

  /** How strongly each corner shows on ground that has not sunk. */
  const full = new Float32Array(max * 4);
  /** How many times each place has been driven over, and the ribbon that did it last. */
  const places = new Map();
  let next = 0,
    count = 0,
    ribbons = 0,
    runs = [],
    revision = -1;

  const upload = (a, corner, corners) => {
    a.addUpdateRange(corner * a.itemSize, corners * a.itemSize);
    a.needsUpdate = true;
  };

  const place = (x, s) => (Math.floor(x / PLACE) + 32768) * 65536 + Math.floor(s / PLACE) + 32768;
  /** Remember that this ribbon has been here. */
  function visit(x, s, ribbon) {
    const k = place(x, s),
      seen = places.get(k);
    if (seen?.ribbon === ribbon) return;
    if (!seen && places.size > max * 2) places.delete(places.keys().next().value);
    places.set(k, { passes: (seen?.passes ?? 0) + 1, ribbon });
  }
  /** How strongly this ribbon shows here: each pass over the same ground adds less than the last. */
  function strengthAt(x, s, ribbon) {
    let before = 0;
    for (const u of [-ASIDE, ASIDE])
      for (const v of [-ASIDE, ASIDE]) {
        const seen = places.get(place(x + u, s + v));
        if (seen) before = Math.max(before, seen.passes - (seen.ribbon === ribbon ? 1 : 0));
      }
    return AGAIN ** before;
  }
  const flat = (soil, x, s) => (soil ? 1 - smooth(SINKS, SUNK, Math.abs(soil.depthAt(x, -s))) : 1);
  function corner(n, edge, side, soil) {
    const x = edge.x + side * edge.ax,
      s = edge.s + side * edge.as;
    position.setXYZ(n, x, ground(x, s) + LIFT, -s);
    full[n] = edge.strength;
    mark.setXYZ(n, side, edge.along, edge.strength * flat(soil, x, s));
    tone.setXYZ(n, ...edge.tone);
  }

  return {
    mesh,
    clear() {
      next = count = 0;
      runs = [];
      places.clear();
      geometry.setDrawRange(0, 0);
    },
    /** The wheel has left the ground, or is on ground it cannot mark. Its ribbon fades out. */
    lift(wheel) {
      const run = runs[wheel];
      if (!run) return;
      runs[wheel] = null;
      for (const n of [run.last + 2, run.last + 3]) {
        // The pool may have come round to it.
        if (position.getX(n) !== run.x[n - run.last - 2]) continue;
        full[n] = 0;
        mark.setZ(n, 0);
        upload(mark, n, 1);
      }
    },
    /** Carry on a wheel's ribbon to (x, s). `tone` is the share of red, green and blue left. */
    roll(wheel, from, to, width, colour, soil) {
      const dx = to.x - from.x,
        ds = to.s - from.s,
        length = Math.hypot(dx, ds);
      if (!(length > 0)) return;
      let run = runs[wheel];
      // A wheel that turns back on itself starts a new ribbon, instead of twisting this one.
      const turned = run && run.dx * dx + run.ds * ds < 0.4 * length;
      if (!run || turned || Math.hypot(run.edge.x - from.x, run.edge.s - from.s) > 0.01)
        run = { ribbon: ++ribbons, edge: null, along: 0 };
      const edge = (at, along, strength) => ({
        x: at.x,
        s: at.s,
        ax: ((ds / length) * width) / 2,
        as: ((-dx / length) * width) / 2,
        along,
        strength,
        tone: colour,
      });
      // The far end fades in, and each length joins the one before along a shared edge.
      const start = run.edge ?? edge(from, 0, 0),
        end = edge(to, run.along + length, strengthAt(to.x, to.s, run.ribbon));
      visit((from.x + to.x) / 2, (from.s + to.s) / 2, run.ribbon);
      visit(to.x, to.s, run.ribbon);
      const n = 4 * next;
      corner(n, start, -1, soil);
      corner(n + 1, start, 1, soil);
      corner(n + 2, end, -1, soil);
      corner(n + 3, end, 1, soil);
      for (const a of [position, mark, tone]) upload(a, n, 4);
      runs[wheel] = {
        ribbon: run.ribbon,
        edge: end,
        along: end.along,
        dx: dx / length,
        ds: ds / length,
        last: n,
        x: [position.getX(n + 2), position.getX(n + 3)],
      };
      next = (next + 1) % max;
      count = Math.min(count + 1, max);
      geometry.setDrawRange(0, count * 6);
    },
    /** Fade marks where the wheels have just pushed the ground down. */
    sink(soil, wheels) {
      if (!soil || soil.revision === revision) return;
      revision = soil.revision;
      const p = position.array;
      for (let n = 0; n < count * 4; n++) {
        if (!wheels.some((w) => Math.abs(w.x - p[3 * n]) < REACH && Math.abs(w.s + p[3 * n + 2]) < REACH))
          continue;
        const strength = full[n] * flat(soil, p[3 * n], -p[3 * n + 2]);
        if (Math.abs(strength - mark.getZ(n)) < 0.01) continue;
        mark.setZ(n, strength);
        upload(mark, n, 1);
      }
    },
  };
}
