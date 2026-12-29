import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { wearTuning } from '../data/tools';
import type { Dent } from '../sim/vehicle/condition';
import { addDentPush, limitPush } from '../sim/vehicle/dentShape';
import type { Vec3 } from '../sim/vehicle/math';
import type { VehicleLook } from './vehicleLooks';
import { BodyZone, groupVehicleMaterials, VehicleMaterial as M } from './vehicleGeometry';
import { addDamageMarks } from './damageMarks';
import { shareVertices } from './shareVertices';

const d2 = (a: Vec3, b: Vec3) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
// Depths and reaches here go with wearTuning.dentPerMs (see there).
const broken = (d: Dent, p: Vec3) =>
  d.depth >= wearTuning.lensDepth && d2(p, d) < (0.28 + d.depth * 1.24) ** 2;

/** Triangles next to each other in the lists are mostly next to each other on the truck. Boxes round
 * every few of them let a hit pass over the rest of the truck. */
const BLOCK = 48;
function boxes(base: Float32Array) {
  const size = BLOCK * 9,
    out = new Float32Array(Math.ceil(base.length / size) * 6);
  for (let b = 0; b * 6 < out.length; b++) {
    out.fill(Infinity, b * 6, b * 6 + 3);
    out.fill(-Infinity, b * 6 + 3, b * 6 + 6);
    for (let i = b * size; i < Math.min(base.length, (b + 1) * size); i++) {
      const axis = b * 6 + (i % 3);
      out[axis] = Math.min(out[axis], base[i]);
      out[axis + 3] = Math.max(out[axis + 3], base[i]);
    }
  }
  return out;
}
/** The square of the distance from a point to box `b`, a hair short so rounding never hides a triangle. */
function gap(box: Float32Array, b: number, p: Vec3) {
  const i = b * 6;
  const x = Math.max(box[i] - p.x, 0, p.x - box[i + 3]),
    y = Math.max(box[i + 1] - p.y, 0, p.y - box[i + 4]),
    z = Math.max(box[i + 2] - p.z, 0, p.z - box[i + 5]);
  return x * x + y * y + z * z - 1e-5;
}

/** Find the nearest piece of actual glazing. On a roll the roof hits first;
 * in a heavy frontal crash the windscreen can crack from the frame twisting. */
function glassHit(
  g: T.BufferGeometry,
  full: T.BufferAttribute,
  base: Float32Array,
  box: Float32Array,
  d: Dent,
  style: VehicleTuning['willysStyle'],
) {
  const folded = style === 'down';
  if (d.depth < 0.11) return;
  const glass = g.groups.find((group) => group.materialIndex === M.Glass);
  if (!glass) return;
  const aim = new T.Vector3(d.x, T.MathUtils.clamp(d.y, 0.95, 1.12), d.z);
  const tri = new T.Triangle(),
    point = new T.Vector3(),
    centre = new T.Vector3(),
    normal = new T.Vector3();
  const front = d.nz > 0.6 && d.z < -1.35;
  const lateral = Math.abs(d.nx) > 0.65;
  if (front) aim.x *= 0.74;
  let best = Infinity,
    side = false;
  for (let i = glass.start; i < glass.start + glass.count; i += 3) {
    const a = full.getX(i) * 3;
    if (gap(box, Math.floor(a / (BLOCK * 9)), aim) >= best) continue;
    // The clear panel sewn into the canvas bends with it but cannot shatter.
    if (style === 'canvas' && g.attributes.tag.getX(a / 3) === BodyZone.Roof) continue;
    tri.a.fromArray(base, a);
    tri.b.fromArray(base, a + 3);
    tri.c.fromArray(base, a + 6);
    // Some lamps have a clear outer cover in the same material.
    if (!folded && (tri.a.y < 0.69 || tri.b.y < 0.69 || tri.c.y < 0.69)) continue;
    tri.closestPointToPoint(aim, point);
    const dist = d2(point, aim);
    if (dist >= best) continue;
    tri.getNormal(normal);
    const sideways = !folded && Math.abs(normal.x) > Math.abs(normal.z);
    if (
      !folded &&
      (Math.abs(normal.y) > 0.94 || (lateral && !sideways) || (Math.abs(d.nz) > 0.65 && sideways))
    )
      continue;
    side = sideways;
    best = dist;
    centre.copy(point);
  }
  const flex = front && d.depth > 0.305;
  if (!Number.isFinite(best) || (!flex && d2(d, centre) > (0.28 + d.depth * 1.89) ** 2)) return;
  // Keep the centre of a windscreen crack clear of the bottom seal.
  if (front) {
    if (folded) centre.z += 0.085;
    else centre.y += 0.085;
  }
  // A windscreen is laminated. Side glass can lose its centre.
  const hole = d.depth > 0.209 && (side || centre.z > 0.6);
  return { centre, side, hole, width: 0.44 + d.depth * 1.45 };
}

/** Send only the parts of a list that a hit changed to the graphics chip. `changed` has one entry for
 * each `size` numbers. A new dent once sent the whole truck again, about 12 MB, and the picture stopped. */
function send(attribute: T.BufferAttribute, changed: Uint8Array, size: number) {
  // Sending a short unchanged stretch costs less than starting another part.
  const gap = 768;
  let start = -1,
    end = -1;
  const add = () => {
    if (start >= 0) attribute.addUpdateRange(start * size, (end - start) * size);
  };
  for (let i = changed.indexOf(1); i >= 0; i = changed.indexOf(1, i + 1)) {
    if (start < 0 || i - end > gap) {
      add();
      start = i;
    }
    end = i + 1;
  }
  if (start < 0) return;
  add();
  attribute.needsUpdate = true;
}

/** Body positions, normals and marks are rebuilt only on a hit or a retry.
 * Keep the original coordinates so folding one panel cannot tear its seams. */
export class BodyDamage {
  private readonly base: Float32Array;
  private readonly normals: Float32Array;
  private readonly boxes: Float32Array;
  private readonly mark: T.BufferAttribute;
  /** The drawing order with every corner its own, and the matching corner each can share. */
  private full!: T.BufferAttribute;
  private match!: T.BufferAttribute;
  /** Where each corner comes in the full order, and the first and next places that share it. */
  private place!: Int32Array;
  private first!: Int32Array;
  private next!: Int32Array;
  /** Corners the latest hits could have changed. */
  private readonly touched: Uint8Array;
  /** The first corner of each triangle the latest hits could have changed. */
  private hits: number[] = [];
  private previous: Dent[] = [];
  /** Dents still being worked out, a little in each frame. */
  private job: Generator<void> | null = null;
  private readonly panes = new WeakMap<Dent, { hit: ReturnType<typeof glassHit> }>();
  readonly dispose: () => void;
  readonly cockpit = { value: false };
  cracked = false;
  /** The dents the drawn body has now. */
  shown: readonly Dent[] = [];
  head = 1;
  roof = 1;

  constructor(
    private readonly g: T.BufferGeometry,
    materials: T.Material[],
    private readonly lamps: VehicleLook['lamps'],
    private readonly faceRadius: number,
    private readonly style: VehicleTuning['willysStyle'],
  ) {
    this.base = Float32Array.from(g.attributes.position.array);
    this.normals = Float32Array.from(g.attributes.normal.array);
    this.boxes = boxes(this.base);
    this.mark = new T.BufferAttribute(new Float32Array(this.base.length), 3);
    g.setAttribute('bodyMark', this.mark);
    this.dispose = addDamageMarks(materials, this.cockpit);
    this.touched = new Uint8Array(this.base.length / 3);
    this.regroup();
  }

  /** Call after moving any triangle to another material. */
  regroup() {
    this.finish();
    groupVehicleMaterials(this.g);
    this.full = this.g.index!.clone();
    this.match = this.full.clone();
    this.share();
  }

  /** Call again after a repaint, which can part two corners that matched. */
  share() {
    this.finish();
    const drawn = this.g.index!;
    shareVertices(this.g, this.full);
    this.match.copy(drawn);
    const { full, match } = this,
      corners = this.base.length / 3;
    this.place = new Int32Array(corners).fill(-1);
    this.first = new Int32Array(corners).fill(-1);
    this.next = new Int32Array(full.count);
    for (let i = 0; i < full.count; i++) {
      const other = match.getX(i);
      this.place[full.getX(i)] = i;
      this.next[i] = this.first[other];
      this.first[other] = i;
    }
  }

  /** A hit gives some corners their own values. Those stop sharing, and the rest carry on. */
  private *split(shape: boolean) {
    const values = [this.g.attributes.position.array, this.g.attributes.normal.array, this.mark.array];
    const drawn = this.g.index!,
      out = drawn.array,
      full = this.full.array,
      match = this.match.array,
      touched = this.touched;
    const same = (own: number, other: number) =>
      values.every(
        (array) =>
          array[own] === array[other] &&
          array[own + 1] === array[other + 1] &&
          array[own + 2] === array[other + 2],
      );
    const sent = new Uint8Array(out.length);
    const settle = (i: number) => {
      const own = full[i],
        other = match[i];
      if (own === other) return;
      const corner = same(own * 3, other * 3) ? other : own;
      if (out[i] === corner) return;
      out[i] = corner;
      sent[i] = 1;
    };
    // Only the corners that were hit, and those that share them.
    for (const [n, hit] of this.hits.entries()) {
      for (let v = hit; v < hit + 3; v++) {
        if (this.place[v] >= 0) settle(this.place[v]);
        for (let i = this.first[v]; i >= 0; i = this.next[i]) settle(i);
      }
      if (n % 64 === 63) yield;
    }
    // Send it all at once, so the picture never shows half a dent.
    const { position, normal } = this.g.attributes as Record<string, T.BufferAttribute>;
    send(this.mark, touched, 3);
    if (shape) {
      send(position, touched, 3);
      send(normal, touched, 3);
    }
    touched.fill(0);
    send(drawn, sent, 1);
  }

  /** Match the drawn body to these dents. With a `budget` (ms), a new dent takes a few frames to appear
   * instead of holding one up. Call every frame. */
  apply(dents: readonly Dent[], budget = Infinity) {
    const until = performance.now() + budget;
    for (;;) {
      if (!this.job) {
        const seen = this.previous;
        if (seen.length === dents.length && seen.every((d, i) => d === dents[i])) return;
        this.job = this.work(dents.slice());
      }
      while (!this.job.next().done) if (performance.now() > until) return;
      this.job = null;
      if (performance.now() > until) return;
    }
  }

  private finish() {
    while (this.job && !this.job.next().done);
    this.job = null;
  }

  private *work(dents: Dent[]) {
    // Wear replaces a mark when it deepens. Only the triangles near a mark that came, went or changed
    // need another look, but there every mark counts again, in order.
    const seen = this.previous,
      append = seen.length <= dents.length && seen.every((d, i) => d === dents[i]);
    const fresh = append ? dents.slice(seen.length) : dents,
      before = new Set(seen),
      after = new Set(dents);
    const changed = append
      ? fresh
      : [...seen.filter((d) => !after.has(d)), ...dents.filter((d) => !before.has(d))];
    const shape = changed.some((d) => d.depth > 0);
    this.previous = dents;
    this.hits = [];
    for (const d of changed) yield* this.find(d);
    if (!append) {
      const { position, normal } = this.g.attributes;
      for (const [n, hit] of this.hits.entries()) {
        for (let k = hit * 3; k < hit * 3 + 9; k++) {
          this.mark.array[k] = 0;
          position.array[k] = this.base[k];
          normal.array[k] = this.normals[k];
        }
        if (n % 256 === 255) yield;
      }
    }
    for (const d of fresh) yield* this.strike(d);
    if (dents.some((d) => d.depth > 0)) yield* this.bendNormals();
    const cracked = dents.some((d) => this.pane(d));
    yield* this.split(shape);
    this.cracked = cracked;
    this.shown = dents;
    const fraction = (points?: readonly Vec3[]) =>
      points?.length ? points.filter((p) => !dents.some((d) => broken(d, p))).length / points.length : 1;
    this.head = fraction(this.lamps.head);
    this.roof = fraction(this.lamps.roof);
  }

  /** The glass a dent cracks, if any. */
  private pane(d: Dent) {
    let known = this.panes.get(d);
    if (!known)
      this.panes.set(d, (known = { hit: glassHit(this.g, this.full, this.base, this.boxes, d, this.style) }));
    return known.hit;
  }

  /** The middle of the undamaged triangle whose first corner is `hit`. */
  private middle(hit: number, p: T.Vector3) {
    const base = this.base,
      i = hit * 3;
    return p.set(
      (base[i] + base[i + 3] + base[i + 6]) / 3,
      (base[i + 1] + base[i + 4] + base[i + 7]) / 3,
      (base[i + 2] + base[i + 5] + base[i + 8]) / 3,
    );
  }

  /** Whether a dent could change the triangle at `hit`, with its middle at `p`. */
  private near(d: Dent, hit: number, p: Vec3) {
    // Cull the triangle only when even its furthest vertex is out of reach.
    if (d2(d, p) <= (d.radius + this.faceRadius) ** 2) return true;
    const glass = this.pane(d);
    return (
      !!glass &&
      this.g.attributes.materialSlot.array[hit] === M.Glass &&
      d2(glass.centre, p) < (0.22 + glass.width * 0.5) ** 2
    );
  }

  /** Add every triangle a dent could change to `hits`. */
  private *find(d: Dent) {
    const { touched, hits } = this,
      glass = this.pane(d),
      p = new T.Vector3(),
      reach = (d.radius + this.faceRadius) ** 2;
    let done = 0;
    for (let b = 0; b * 6 < this.boxes.length; b++) {
      if (
        gap(this.boxes, b, d) > reach &&
        !(glass && gap(this.boxes, b, glass.centre) < (0.22 + glass.width * 0.5) ** 2)
      )
        continue;
      const end = Math.min(touched.length, (b + 1) * BLOCK * 3);
      for (let hit = b * BLOCK * 3; hit < end; hit += 3) {
        if (touched[hit] || !this.near(d, hit, this.middle(hit, p))) continue;
        touched[hit] = touched[hit + 1] = touched[hit + 2] = 1;
        hits.push(hit);
      }
      if (++done % 8 === 0) yield;
    }
  }

  private *strike(d: Dent) {
    const g = this.g,
      base = this.base,
      out = g.attributes.position.array,
      deform = d.depth > 0;
    const slots = g.attributes.materialSlot.array;
    const glass = this.pane(d);
    const side = Math.abs(d.nx) > Math.abs(d.nz),
      roof = Math.abs(d.ny) > 0.7;
    const p = new T.Vector3(),
      push = { x: 0, y: 0, z: 0 };
    const paintReach = (d.radius + 0.28) ** 2;
    const angle = Math.sin(d.x * 16 + d.y * 23 + d.z * 13) * 0.18;
    for (const [n, hit] of this.hits.entries()) {
      if (n % 64 === 63) yield;
      if (!this.near(d, hit, this.middle(hit, p))) continue;
      const i = hit * 3,
        slot = slots[hit],
        dist = d2(d, p);
      const pane = slot === M.Glass && glass && d2(glass.centre, p) < (0.22 + glass.width * 0.5) ** 2;
      const ax = Math.abs(this.normals[i] + this.normals[i + 3] + this.normals[i + 6]) / 3;
      const az = Math.abs(this.normals[i + 2] + this.normals[i + 5] + this.normals[i + 8]) / 3;
      let centre: Vec3 = d,
        across = side && !roof,
        top = roof,
        width = d.radius * (d.depth ? 1.08 : 1.62),
        strength = 0;
      if (pane) {
        centre = glass.centre;
        across = glass.side;
        top = this.style === 'down';
        width = glass.width;
        // Keep the projection on this pane. A crack in the windscreen
        // must not be stretched down the side windows and vice versa.
        const sidePane = this.style !== 'down' && ax > az;
        if (sidePane === across && (glass.hole || this.mark.getZ(i / 3) < 0.5))
          strength = glass.hole ? 1 : 0.4;
      } else if (
        slot === M.Headlamp ||
        slot === M.DrivingLamp ||
        slot === M.Red ||
        slot === M.Amber ||
        slot === M.Lamp
      ) {
        // Use a whole lens for each headlight. Other small lenses (including
        // rear clusters) go by proximity. Exclude the illuminated instruments.
        const bulbs =
          slot === M.Headlamp ? this.lamps.head : slot === M.DrivingLamp ? this.lamps.roof : undefined;
        const bulb = bulbs?.find((b) => d2(p, b) < 0.26 ** 2);
        const exterior =
          (slot !== M.Lamp || Math.abs(p.x) > 0.48) &&
          (Math.abs(p.z) > 1.25 || Math.abs(p.x) > 0.69 || !!bulb);
        strength = exterior && broken(d, bulb ?? p) ? 1 : 0;
        centre = bulb ?? d;
        width = 0.21;
        across = top = false;
      } else if (dist <= paintReach && (slot === M.Paint || slot === M.Metal || slot === M.Rubber)) {
        const facing = top ? Math.abs(this.normals[i + 1]) : across ? ax : az;
        const inset = Math.abs(top ? p.y - d.y : across ? p.x - d.x : p.z - d.z);
        const falloff = Math.max(0, 1 - inset / (0.22 + d.depth * 1.45));
        strength = facing > 0.36 ? facing * falloff * (slot === M.Paint ? 1 : 0.65) : 0;
      }

      for (let k = i; k < i + 9; k += 3) {
        const x = base[k],
          y = base[k + 1],
          z = base[k + 2];
        if (strength > 0) {
          const u = across ? z - centre.z : x - centre.x,
            v = top ? z - centre.z : y - centre.y;
          this.mark.setXYZ(k / 3, 0.5 + (u - angle * v) / width, 0.5 + (v + angle * u) / width, strength);
        }
        if (!deform) continue;
        // The collision corners follow the same shape (src/sim/vehicle/dentShape.ts).
        push.x = out[k] - x;
        push.y = out[k + 1] - y;
        push.z = out[k + 2] - z;
        if (!addDentPush(d, x, y, z, push)) continue;
        limitPush(push);
        out[k] = x + push.x;
        out[k + 1] = y + push.y;
        out[k + 2] = z + push.z;
      }
    }
  }

  /** Rotate the original smooth normals with each bent face. */
  private *bendNormals() {
    const { position, normal } = this.g.attributes;
    const base = this.base,
      out = position.array;
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3();
    const before = new T.Vector3(),
      after = new T.Vector3(),
      rotation = new T.Quaternion();
    for (const [n, hit] of this.hits.entries()) {
      if (n % 64 === 63) yield;
      const i = hit * 3;
      let k = i;
      while (k < i + 9 && base[k] === out[k]) k++;
      if (k === i + 9) continue;
      T.Triangle.getNormal(a.fromArray(base, i), b.fromArray(base, i + 3), c.fromArray(base, i + 6), before);
      T.Triangle.getNormal(a.fromArray(out, i), b.fromArray(out, i + 3), c.fromArray(out, i + 6), after);
      rotation.setFromUnitVectors(before, after);
      for (let j = i; j < i + 9; j += 3) {
        a.fromArray(this.normals, j).applyQuaternion(rotation);
        normal.setXYZ(j / 3, a.x, a.y, a.z);
      }
    }
  }
}
