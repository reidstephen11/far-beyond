import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { wearTuning } from '../data/tools';
import type { Dent } from '../sim/vehicle/condition';
import type { Vec3 } from '../sim/vehicle/math';
import type { VehicleLook } from './vehicleLooks';
import { BodyZone, VehicleMaterial as M } from './vehicleGeometry';
import { addDamageMarks } from './damageMarks';

const d2 = (a: Vec3, b: Vec3) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
// Depths and reaches here go with wearTuning.dentPerMs (see there).
const broken = (d: Dent, p: Vec3) =>
  d.depth >= wearTuning.lensDepth && d2(p, d) < (0.28 + d.depth * 1.24) ** 2;

/** Find the nearest piece of actual glazing. On a roll the roof hits first;
 * in a heavy frontal crash the windscreen can crack from the frame twisting. */
function glassHit(g: T.BufferGeometry, base: Float32Array, d: Dent, style: VehicleTuning['willysStyle']) {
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
    const a = g.index!.getX(i) * 3;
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

/** Body positions, normals and marks are rebuilt only on a hit or a retry.
 * Keep the original coordinates so folding one panel cannot tear its seams. */
export class BodyDamage {
  private readonly base: Float32Array;
  private readonly normals: Float32Array;
  private readonly mark: T.BufferAttribute;
  private previous: Dent[] = [];
  readonly dispose: () => void;
  readonly cockpit = { value: false };
  cracked = false;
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
    this.mark = new T.BufferAttribute(new Float32Array(this.base.length), 3);
    g.setAttribute('bodyMark', this.mark);
    this.dispose = addDamageMarks(materials, this.cockpit);
  }

  apply(dents: readonly Dent[]) {
    // Wear replaces a mark when it deepens. No work on an unchanged frame.
    const append = this.previous.length <= dents.length && this.previous.every((d, i) => d === dents[i]);
    if (append && this.previous.length === dents.length) return;
    const pending = append ? dents.slice(this.previous.length) : dents;
    const g = this.g,
      pos = g.attributes.position as T.BufferAttribute;
    const normal = g.attributes.normal as T.BufferAttribute;
    const changedShape =
      pending.some((d) => d.depth > 0) || (!append && this.previous.some((d) => d.depth > 0));
    this.previous = dents.slice();
    const fraction = (points?: readonly Vec3[]) =>
      points?.length ? points.filter((p) => !dents.some((d) => broken(d, p))).length / points.length : 1;
    this.head = fraction(this.lamps.head);
    this.roof = fraction(this.lamps.roof);
    if (!append) {
      this.cracked = false;
      this.mark.array.fill(0);
      if (changedShape) {
        pos.array.set(this.base);
        normal.array.set(this.normals);
      }
    }
    for (const d of pending) this.strike(d, d.depth > 0);
    this.mark.needsUpdate = true;
    if (changedShape) {
      if (dents.some((d) => d.depth > 0)) this.bendNormals();
      pos.needsUpdate = normal.needsUpdate = true;
    }
  }

  private strike(d: Dent, deform: boolean) {
    const g = this.g,
      base = this.base,
      out = g.attributes.position.array;
    const slots = g.attributes.materialSlot.array;
    const glass = glassHit(g, base, d, this.style);
    if (glass) this.cracked = true;
    const side = Math.abs(d.nx) > Math.abs(d.nz),
      roof = Math.abs(d.ny) > 0.7;
    const corner = Math.abs(d.nz) > 0.6 && Math.abs(d.x) > 0.43;
    const r2 = d.radius * d.radius,
      p = new T.Vector3();
    // Cull the triangle only when even its furthest vertex is out of reach.
    const reach = (d.radius + this.faceRadius) ** 2;
    const paintReach = (d.radius + 0.28) ** 2;
    const angle = Math.sin(d.x * 16 + d.y * 23 + d.z * 13) * 0.18;
    for (let i = 0; i < base.length; i += 9) {
      const slot = slots[i / 3];
      p.set(
        (base[i] + base[i + 3] + base[i + 6]) / 3,
        (base[i + 1] + base[i + 4] + base[i + 7]) / 3,
        (base[i + 2] + base[i + 5] + base[i + 8]) / 3,
      );
      const dist = d2(d, p);
      const pane = slot === M.Glass && glass && d2(glass.centre, p) < (0.22 + glass.width * 0.5) ** 2;
      if (dist > reach && !pane) continue;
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
        const dx = x - d.x,
          dy = y - d.y,
          dz = z - d.z;
        const q = ((corner ? 1.85 : 1) * dx * dx + dy * dy + dz * dz) / r2;
        if (q >= 1) continue;
        // The centre caves in, the folded ridge stands proud and the
        // metal draws in from the adjacent panel at a battered corner.
        const fall = (1 - q) ** 2;
        const crease = Math.abs(Math.sin(10 * dy + 4 * dx + 6 * dz));
        const push = d.depth * fall * (1 - 0.29 * crease);
        const tuck = 0.36 * push * Math.min(1, Math.abs(d.x) * 1.6);
        const sx = d.nx * push - Math.sign(d.x) * Math.abs(d.nz) * tuck;
        const sy = d.ny * push + (1 - Math.abs(d.ny)) * push * (0.36 * crease - 0.08);
        const sz = d.nz * push - Math.sign(d.z) * Math.abs(d.nx) * tuck * Math.min(1, Math.abs(d.z) / 2);
        // Overlapping hits cannot squeeze a corner through the engine bay.
        const ax = out[k] - x + sx,
          ay = out[k + 1] - y + sy,
          az = out[k + 2] - z + sz;
        const scale = 0.3 / Math.max(0.3, Math.sqrt(ax * ax + ay * ay + az * az));
        out[k] = x + ax * scale;
        out[k + 1] = y + ay * scale;
        out[k + 2] = z + az * scale;
      }
    }
  }

  /** Rotate the original smooth normals with each bent face. */
  private bendNormals() {
    const { position, normal } = this.g.attributes;
    const base = this.base,
      out = position.array;
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3();
    const before = new T.Vector3(),
      after = new T.Vector3(),
      rotation = new T.Quaternion();
    for (let i = 0; i < base.length; i += 9) {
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
