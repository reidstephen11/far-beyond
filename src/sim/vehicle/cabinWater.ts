import { cabinWaterTuning, type CabinSpace } from '../../data/cabins';

/** World height of a point in the vehicle's frame: `y + right*px + up*py + back*pz`. */
export interface CabinPose {
  y: number;
  right: number;
  up: number;
  back: number;
}

const ACROSS = [-0.75, -0.25, 0.25, 0.75];
const ALONG = [0.1, 0.3, 0.5, 0.7, 0.9];

/** The lowest corner of the cabin (world height), where the first water gathers. */
export function cabinLow(s: CabinSpace, p: CabinPose): number {
  return (
    p.y -
    Math.abs(p.right) * s.halfWidth +
    Math.min(p.up * s.floor, p.up * s.top) +
    Math.min(p.back * s.front, p.back * s.rear)
  );
}

/**
 * World height of the water inside when it would lie `depth` metres deep on a level floor.
 * It stays flat while the vehicle leans, so it gathers at the low side.
 */
export function cabinLevel(s: CabinSpace, p: CabinPose, depth: number): number {
  const low = cabinLow(s, p);
  if (depth <= 0) return low;
  const height = s.top - s.floor,
    length = s.rear - s.front;
  let high = low + Math.abs(p.right) * 2 * s.halfWidth + Math.abs(p.up) * height + Math.abs(p.back) * length;
  if (depth >= height) return high;
  // Fill columns that run along whichever side of the cabin is nearest to upright.
  const x = { size: 2 * s.halfWidth, rise: Math.abs(p.right) },
    y = { size: height, rise: Math.abs(p.up) },
    z = { size: length, rise: Math.abs(p.back) };
  const [column, a, b] = [
    [y, x, z],
    [x, y, z],
    [z, x, y],
  ].reduce((best, next) => (next[0].rise > best[0].rise ? next : best));
  const wanted = (depth / height) * column.size * ACROSS.length * ALONG.length;
  let from = low;
  for (let i = 0; i < 18; i++) {
    const level = (from + high) / 2;
    let held = 0;
    for (const u of ACROSS)
      for (const w of ALONG) {
        const foot = low + a.rise * a.size * (u + 1) * 0.5 + b.rise * b.size * w;
        held += Math.min(column.size, Math.max(0, (level - foot) / column.rise));
      }
    if (held < wanted) from = level;
    else high = level;
  }
  return (from + high) / 2;
}

/**
 * Water that finds its way into the cabin. It only follows the vehicle: the weight, the lift
 * and the engine's air intake take no notice of it, so nothing here changes how it drives.
 */
export class CabinWater {
  /** Metres of water inside, as it would lie on a level floor. */
  depth = 0;
  /** There is water inside, or outside above the floor. */
  wet = false;

  constructor(readonly space: CabinSpace) {}

  /** `outside` is the height of the water around the vehicle, or null on dry ground. */
  update(p: CabinPose, outside: number | null, dt: number, t = cabinWaterTuning): void {
    const { space } = this;
    const low = cabinLow(space, p);
    const water = outside ?? -Infinity;
    this.wet = this.depth > 0 || water > low;
    if (!this.wet) return;
    const inside = cabinLevel(space, p, this.depth);
    const head = Math.max(low, water) - inside;
    let rate = head > 0 ? t.seep * Math.sqrt(head) : -t.drain * Math.sqrt(-head);
    if (space.sill !== undefined) {
      const sill =
        p.y +
        p.up * space.sill +
        p.back * (space.front + space.rear) * 0.5 -
        Math.abs(p.right) * space.halfWidth;
      const over = Math.max(water, inside) - Math.max(sill, Math.min(water, inside));
      if (over > 0) rate += Math.sign(head) * t.pour * Math.sqrt(over);
    }
    // Never past level with the water outside in one step.
    const step = rate * dt;
    this.depth = Math.min(
      space.top - space.floor,
      Math.max(0, this.depth + Math.sign(step) * Math.min(Math.abs(step), Math.abs(head))),
    );
  }
}
