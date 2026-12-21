import * as THREE from 'three';
import { BodyZone as Z } from './vehicleGeometry';

/** The heights and stations of the squared-up body that `shapeGq` bends into the GQ's own shape. */
export interface GqFrame {
  side: number;
  waist: number;
  roof: number;
  split: number;
  scuttle: number;
  tail: number;
  axle: number;
}

/** 0 at `a`, 1 at `b`, easing at both ends. */
const ease = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The gutter's height: highest over the rear doors, easing down to the screen and the tail. */
const gutter = (z: number) => 1.3 - 0.018 * ((z - 0.85) / 1.5) ** 2;

/**
 * Moves one point of the squared-up body to where it sits on the real wagon. The proportions are
 * read off the two photographs linked in gqDetails.ts. Glass, rubbers, rails, vents and
 * badges pass through the same move, so they stay on the panels they are fixed to.
 */
function bend(p: THREE.Vector3, zone: number, f: GqFrame): void {
  const { x, y, z } = p;
  const s = Math.sign(x),
    ax = Math.abs(x);
  // The spare on its carrier stays round.
  if (z > f.tail + 0.045 && y > 0.2 && ax < 0.76) return;
  let nx = ax,
    ny = y,
    nz = z;

  // Guards and rear quarters swell over the wheels; the doors between them sit further in.
  const front = 1 - ease(Math.abs(z + f.axle), 0.4, 0.74),
    rear = ease(z, f.axle - 0.74, f.axle - 0.4) * (1 - ease(z, f.tail - 0.32, f.tail - 0.14));
  const low = ease(y, -0.05, 0.12) * (1 - ease(y, f.split - 0.02, f.waist - 0.02));
  nx += ease(ax, 0.78, 0.84) * low * (0.04 * Math.max(front, rear) - 0.012);

  if (zone !== Z.Trim) {
    // The bonnet falls to the nose, its centre stands proud, and the guard tops roll over.
    const top = ease(y, f.split - 0.01, 0.7) * (1 - ease(z, f.scuttle - 0.13, f.scuttle));
    if (top > 0) {
      const nose = 1 - ease(z, -2.35, -0.95),
        centre = 1 - ease(ax, 0.44, 0.62),
        roll = Math.max(0, (ax - 0.58) / 0.29) ** 2;
      ny += top * (centre * (0.022 - 0.034 * nose) - (1 - centre) * 0.03 * nose - 0.036 * roll);
    }
    // Nose and tail bow outwards in plan, and the rear corners are rounded off.
    if (y > 0.18) {
      const gate = ease(y, 0.18, 0.26);
      nz += gate * 0.032 * (ax / f.side) ** 3 * (1 - ease(z, -2.25, -1.95));
      nz -= gate * 0.026 * (ax / f.side) ** 2 * ease(z, f.tail - 0.25, f.tail - 0.02);
      const corner = Math.max(0, (z - f.tail + 0.2) / 0.2);
      nx -= gate * 0.03 * Math.min(1.3, corner) ** 2 * ease(ax, 0.55, 0.85);
    }
  }
  // The cabin leans in towards the roof, its tail leans forward, and the roof line arches.
  if (y > f.waist && (zone !== Z.Trim || y > 1.19)) {
    const t = (y - f.waist) / (f.roof - f.waist);
    nx *= 1 - 0.05 * t - 0.022 * t * t;
    nz -= 0.095 * t * ease(z, 1.2, f.tail);
    ny = f.waist + (ny - f.waist) * ((gutter(z) - f.waist) / (f.roof - f.waist));
  }
  p.set(s * nx, ny, nz);
}

/**
 * Halves every triangle with an edge longer than `limit` allows at that edge's middle, until none
 * is. Neighbours share their edges and so split them at the same points, which keeps the panels
 * free of cracks.
 */
function splitLong(
  source: THREE.BufferGeometry,
  limit: (zone: number, y: number, z: number) => number,
): THREE.BufferGeometry {
  const names = Object.keys(source.attributes),
    attrs = names.map((n) => source.getAttribute(n)),
    sizes = attrs.map((a) => a.itemSize),
    offsets = sizes.map((_, i) => sizes.slice(0, i).reduce((sum, n) => sum + n, 0));
  const at = offsets[names.indexOf('position')],
    tag = offsets[names.indexOf('tag')];
  const out: number[][] = [];
  const read = (i: number) =>
    attrs.flatMap((a) => Array.from({ length: a.itemSize }, (_, k) => a.getComponent(i, k)));
  // An edge's length as a share of what is allowed there.
  const stretch = (a: number[], b: number[]) =>
    Math.hypot(a[at] - b[at], a[at + 1] - b[at + 1], a[at + 2] - b[at + 2]) /
    limit(a[tag], (a[at + 1] + b[at + 1]) / 2, (a[at + 2] + b[at + 2]) / 2);
  const add = (a: number[], b: number[], c: number[]): void => {
    const ab = stretch(a, b),
      bc = stretch(b, c),
      ca = stretch(c, a),
      worst = Math.max(ab, bc, ca);
    if (worst <= 1) {
      out.push(a, b, c);
      return;
    }
    if (ab < worst && bc === worst) return add(b, c, a);
    if (ab < worst) return add(c, a, b);
    const m = a.map((value, k) => (value + b[k]) / 2);
    add(a, m, c);
    add(m, b, c);
  };
  for (let i = 0; i < attrs[0].count; i += 3) add(read(i), read(i + 1), read(i + 2));
  const g = new THREE.BufferGeometry();
  names.forEach((name, n) => {
    const data = new Float32Array(out.length * sizes[n]);
    out.forEach((v, i) => {
      for (let k = 0; k < sizes[n]; k++) data[i * sizes[n] + k] = v[offsets[n] + k];
    });
    g.setAttribute(name, new THREE.BufferAttribute(data, sizes[n]));
  });
  source.dispose();
  return g;
}

/** Bend the finished body into the GQ's shape, turning its normals to match. */
export function shapeGq(source: THREE.BufferGeometry, frame: GqFrame): THREE.BufferGeometry {
  const g = splitLong(source, (zone, y, z) => {
    if (zone === Z.Trim) return 1.2;
    // Fine only where the shape turns: the bonnet, the swells over the wheels and the tail corners.
    if (z > frame.tail - 0.22) return y > 0.2 ? 0.2 : 1;
    if (z < frame.scuttle) return y > 0.5 ? 0.2 : 0.3;
    const swell = Math.abs(z - frame.axle + 0.57) < 0.25 && y < frame.waist;
    return swell ? 0.2 : 0.55;
  });
  const pos = g.getAttribute('position'),
    normal = g.getAttribute('normal'),
    tags = g.getAttribute('tag');
  const at = new THREE.Vector3(),
    n = new THREE.Vector3(),
    axes = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    back = new THREE.Vector3(),
    turn = new THREE.Matrix3();
  const step = 0.0005;
  for (let i = 0; i < pos.count; i++) {
    const zone = tags.getX(i) as number;
    axes.forEach((axis, k) => {
      axis.fromBufferAttribute(pos, i);
      back.copy(axis);
      axis.setComponent(k, axis.getComponent(k) + step);
      back.setComponent(k, back.getComponent(k) - step);
      bend(axis, zone, frame);
      bend(back, zone, frame);
      axis.sub(back).multiplyScalar(0.5 / step);
    });
    turn
      .set(axes[0].x, axes[1].x, axes[2].x, axes[0].y, axes[1].y, axes[2].y, axes[0].z, axes[1].z, axes[2].z)
      .invert()
      .transpose();
    n.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize();
    // On the edge of the spare's clearance there is no slope to follow: keep the old normal.
    if (Number.isFinite(n.x + n.y + n.z) && n.lengthSq() > 0.5) normal.setXYZ(i, n.x, n.y, n.z);
    at.fromBufferAttribute(pos, i);
    bend(at, zone, frame);
    pos.setXYZ(i, at.x, at.y, at.z);
  }
  return g;
}

/**
 * The roof pressing, before `shapeGq` leans and arches it: a shallow dome that rolls over into
 * the gutters at the sides, into the screen header in front and out to a lip over the rear doors.
 */
export function gqRoof(half: number, edge: number, front: number, rear: number) {
  const rise = 0.092;
  const height = (x: number, z: number) => {
    const u = Math.min(1, Math.abs(x) / half),
      a = Math.min(1, Math.max(0, (z - front) / 0.34)),
      b = Math.min(1, Math.max(0, (rear - z) / 0.26));
    const across = Math.sqrt(1 - u ** 2.5),
      along = Math.sqrt(1 - (1 - a) ** 2.4) * Math.sqrt(1 - (1 - b) ** 2.4);
    return edge + rise * across * (0.12 + 0.88 * along);
  };
  const columns = 40,
    rows = 44;
  const points: THREE.Vector3[] = [],
    index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    // Close together at the ends, where the surface turns over.
    const z = (front + rear) / 2 - (Math.cos((j / rows) * Math.PI) * (rear - front)) / 2;
    // Rounded corners in plan.
    const end = Math.max(0, 1 - Math.min(z - front, rear - z) / 0.12);
    const width = half - 0.045 * (1 - Math.sqrt(1 - end * end));
    for (let i = 0; i <= columns; i++) {
      const u = -Math.cos((i / columns) * Math.PI);
      points.push(new THREE.Vector3(u * width, height(u * half, z), z));
    }
  }
  const w = columns + 1;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++) {
      const a = j * w + i;
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  const skin = new THREE.BufferGeometry().setFromPoints(points);
  skin.setIndex(index);
  skin.computeVertexNormals();
  // The turned-down lip all the way round.
  const rim: THREE.Vector3[] = [];
  for (let i = 0; i <= columns; i++) rim.push(points[i]);
  for (let j = 1; j <= rows; j++) rim.push(points[j * w + columns]);
  for (let i = columns - 1; i >= 0; i--) rim.push(points[rows * w + i]);
  for (let j = rows - 1; j >= 0; j--) rim.push(points[j * w]);
  return { skin, rim, height };
}
