import * as THREE from 'three';
import { VehicleMaterial as M } from './vehicleGeometry';
import { measureBead } from './wheelBack';

/** Corners of a tyre: which they are in its geometry, and where round the wheel. */
export interface TyrePoints {
  points: Uint32Array;
  radius: Float32Array;
  sin: Float32Array;
  cos: Float32Array;
}

/** A road wheel taken apart, for a tyre that has come off its bead. */
export interface WheelParts extends TyrePoints {
  /** The wheel without its tyre. Shares the wheel's corners. */
  rim: THREE.BufferGeometry;
  /** The tyre alone, drawn inside and out. Shares the wheel's corners. */
  tyre: THREE.BufferGeometry;
  /** The outside of the rim, which the tyre used to hide. */
  barrel: THREE.BufferGeometry;
  /** The tyre's plain black inside. The drawn tyre is only a skin, with gaps between its blocks. */
  liner: THREE.BufferGeometry;
  lining: TyrePoints;
  bead: number;
}

/** How a loose tyre moves this frame. */
export interface Flap {
  /** The wheel's angle in its own frame (rad), and how far down its corner is (m). */
  angle: number;
  drop: number;
  /** How hard it is flapping (0 parked, 1 flat out) and how close it is to coming off (0..1). */
  swing: number;
  loose: number;
  /** Runs on as the wheel turns, a little out of step with it, so no two turns look the same. */
  phase: number;
}

/** Split a wheel into its tyre and what is left. `flange`: the rim's outer edge from the axle (m). */
export function splitWheel(wheel: THREE.BufferGeometry, wheelRadius: number, flange: number): WheelParts {
  const p = wheel.getAttribute('position');
  const slot = wheel.getAttribute('materialSlot');
  const index = wheel.index!;
  const far = (i: number) => Math.hypot(p.getY(i), p.getZ(i));
  const bead = measureBead(wheel, wheelRadius * 0.4);
  const rim: number[] = [],
    tyre: number[] = [];
  const rimGeometry = new THREE.BufferGeometry(),
    tyreGeometry = new THREE.BufferGeometry();
  const used = new Set<number>();
  for (const g of wheel.groups) {
    const [rimStart, tyreStart] = [rim.length, tyre.length];
    for (let i = g.start; i < g.start + g.count; i += 3) {
      const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      const nearest = Math.min(far(a), far(b), far(c));
      // Rubber from the bead out, and any lettering on the sidewall.
      if (nearest >= (slot.getX(a) === M.Rubber ? bead - 0.004 : flange + 0.008)) {
        // The back of each face too, so you can see into a tyre that has come away.
        tyre.push(a, b, c, a, c, b);
        used.add(a).add(b).add(c);
      } else rim.push(a, b, c);
    }
    if (rim.length > rimStart) rimGeometry.addGroup(rimStart, rim.length - rimStart, g.materialIndex);
    if (tyre.length > tyreStart) tyreGeometry.addGroup(tyreStart, tyre.length - tyreStart, g.materialIndex);
  }
  for (const [name, attribute] of Object.entries(wheel.attributes)) {
    rimGeometry.setAttribute(name, attribute);
    tyreGeometry.setAttribute(name, attribute);
  }
  rimGeometry.setIndex(rim);
  tyreGeometry.setIndex(tyre);
  const outside = pointsOf(p, Uint32Array.from(used));
  let beadIn = 0,
    beadOut = 0,
    halfWidth = 0;
  outside.points.forEach((i, k) => {
    const x = p.getX(i);
    halfWidth = Math.max(halfWidth, Math.abs(x));
    if (outside.radius[k] >= bead + 0.004) return;
    beadIn = Math.min(beadIn, x);
    beadOut = Math.max(beadOut, x);
  });
  const crown = wheelRadius * 0.87,
    middle = (bead + crown) / 2;
  const liner = turned(
    [
      [bead + 0.004, beadIn * 0.94],
      [middle, -halfWidth * 0.86],
      [crown, -halfWidth * 0.72],
      [crown, halfWidth * 0.72],
      [middle, halfWidth * 0.86],
      [bead + 0.004, beadOut * 0.94],
    ],
    48,
    '#161615',
    [0.001, 0.003],
  );
  const inner = liner.getAttribute('position');
  return {
    rim: rimGeometry,
    tyre: tyreGeometry,
    barrel: barrel(bead, flange, beadIn, beadOut),
    liner,
    lining: pointsOf(
      inner,
      Uint32Array.from({ length: inner.count }, (_, i) => i),
    ),
    ...outside,
    bead,
  };
}

function pointsOf(
  p: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  points: Uint32Array,
): TyrePoints {
  const n = points.length;
  const [radius, sin, cos] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  points.forEach((i, k) => {
    radius[k] = Math.hypot(p.getY(i), p.getZ(i));
    cos[k] = p.getY(i) / radius[k];
    sin[k] = p.getZ(i) / radius[k];
  });
  return { points, radius, sin, cos };
}

/** Worn steel between the flanges, with the well across the middle. Seen from outside and in. */
function barrel(bead: number, flange: number, a: number, z: number): THREE.BufferGeometry {
  const span = z - a,
    well = bead * 0.88;
  return turned(
    [
      [flange, a - 0.006],
      [flange, a],
      [bead, a + 0.004],
      [bead, a + span * 0.2],
      [well, a + span * 0.3],
      [well, a + span * 0.7],
      [bead, a + span * 0.8],
      [bead, z - 0.004],
      [flange, z],
      [flange, z + 0.002],
    ],
    32,
    '#5F5A53',
    [0.001, 0.004],
  );
}

/**
 * An outline of [radius, x] points spun round the axle, one skin facing out and one facing in. The two
 * stand in from the outline by `insets`, so neither shows through the other.
 */
function turned(
  outline: number[][],
  segments: number,
  colour: string,
  insets: [number, number],
): THREE.BufferGeometry {
  const position: number[] = [],
    normal: number[] = [],
    index: number[] = [];
  for (const [inset, side] of [
    [insets[0], 1],
    [insets[1], -1],
  ]) {
    const rows = outline.map(([r, x]) => new THREE.Vector2(r - inset, x));
    const lathe = new THREE.LatheGeometry(rows, segments).rotateZ(-Math.PI / 2);
    const first = position.length / 3;
    const [p, n, order] = [lathe.getAttribute('position'), lathe.getAttribute('normal'), lathe.index!];
    // Work out which way the lathe faces rather than rely on the order of its outline.
    let facing = 0;
    for (let i = 0; i < p.count; i++) facing += p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i);
    const flip = Math.sign(facing) * side;
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i));
      normal.push(n.getX(i) * flip, n.getY(i) * flip, n.getZ(i) * flip);
    }
    for (let i = 0; i < order.count; i += 3) {
      const [u, v, w] = [order.getX(i), order.getX(i + 1), order.getX(i + 2)].map((k) => k + first);
      index.push(u, ...(flip > 0 ? [v, w] : [w, v]));
    }
    lathe.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  const paint = new THREE.Color(colour);
  g.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      Array.from({ length: position.length / 3 }, () => paint.toArray()).flat(),
      3,
    ),
  );
  g.setIndex(index);
  return g;
}

/**
 * Shape a loose tyre into `out`. It has slipped off the rim's outer edge and hangs round the wheel:
 * it leans from side to side as it turns, a fold in it is flung out and slapped down, and the bottom
 * is pressed flat on the ground.
 */
export function flapTyre(
  { points, radius, sin, cos }: TyrePoints,
  bead: number,
  base: Float32Array,
  out: Float32Array,
  wheelRadius: number,
  { angle, drop, swing, loose, phase }: Flap,
): void {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const ground = -(wheelRadius - drop);
  const lift = 0.5 * drop;
  const lean = 0.022 + 0.055 * swing * (1 + 0.7 * loose);
  const slipped = 0.022 + 0.03 * loose;
  // Parked, the fold caves in. Turning fast, it is thrown outwards.
  const fold = -0.045 + 0.105 * swing;
  const ripple = 0.022 * swing * (1 + 0.5 * loose);
  const sag = 0.035 * (1 - swing);
  const [cp, sp] = [Math.cos(phase), Math.sin(phase)];
  for (let n = 0; n < points.length; n++) {
    const k = points[n] * 3,
      r = radius[n],
      cu = cos[n],
      su = sin[n];
    // 0 at the bead, 1 at the tread.
    const wall = Math.min(1, (r - bead) / (wheelRadius - bead));
    const bump = cu > 0 ? cu * cu * cu * cu : 0;
    // Three waves round the tyre, running on with the phase.
    const wave = (4 * cu * cu * cu - 3 * cu) * cp - (3 * su - 4 * su * su * su) * sp;
    const reach = r + (fold * bump + ripple * wave) * (0.35 + 0.65 * wall);
    let h = reach * (cu * c - su * s);
    const f = reach * (cu * s + su * c);
    h += lift - (h > 0 ? (sag * h) / wheelRadius : 0);
    const x = base[k];
    let across =
      x +
      slipped +
      lean * (r / wheelRadius) * (su * cp + cu * sp) +
      Math.sign(x) * 0.018 * swing * (1 - wall) * (2 * su * cu * cp + (cu * cu - su * su) * sp);
    const under = ground - h;
    if (under > 0) {
      // Pressed flat, keeping a sliver of its order so faces don't fight, and pushed out sideways.
      h += under * 0.88;
      across += Math.sign(x) * Math.min(0.05, 0.5 * under);
    }
    out[k] = across;
    out[k + 1] = h * c + f * s;
    out[k + 2] = f * c - h * s;
  }
}
