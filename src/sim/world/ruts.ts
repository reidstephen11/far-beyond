/**
 * Wheel tracks pressed into soft ground, and the holes that spinning wheels dig. The vehicle asks how
 * deep the ground is under each tyre, and crossing/rutMesh.js draws the ground to the same shape.
 */
/** Spacing of the depth samples (m). */
export const CELL = 0.08;
/** Samples along each side of a tile, and the length of that side (m). */
const N = 50;
export const TILE = CELL * N;
/** The ground redraws in squares this wide (m), a whole number of samples. */
export const PATCH = CELL * 2;
/** Width of the sloping side of a track, and of the ridge of soil pushed up beside it (m). */
const WALL = 0.07;
const RIDGE = 0.17;
/** Height of that ridge as a share of the depth. */
const HEAP = 0.24;
/** Tracks saved with a checkpoint: the newest ones, about 150 m of driving. */
const SAVED = 3000;
/** Tiles kept before the oldest ground is smoothed over again. */
const TILES = 220;

/** Whole numbers for any place on a track, as one key. */
const key = (i: number, j: number) => (i + 32768) * 65536 + j + 32768;

/** x, z and heading of the tyre, half its width, its radius and how far down it is. */
type Mark = [x: number, z: number, heading: number, half: number, radius: number, depth: number];

export class RutField {
  /** Depth below the untouched ground (m). Below zero is soil heaped beside a track. */
  private readonly tiles = new Map<number, Float32Array>();
  private marks: Mark[] = [];
  /** Squares whose shape has changed since they were last drawn. */
  readonly changed = new Set<number>();
  /** Squares holding any track at all. */
  private readonly used = new Set<number>();
  /** Changes whenever there is more to save. */
  revision = 0;

  private cell(i: number, j: number): number {
    const a = Math.floor(i / N),
      b = Math.floor(j / N);
    return this.tiles.get(key(a, b))?.[(j - b * N) * N + i - a * N] ?? 0;
  }

  /** How far the ground at (x, z) has gone down (m), or up beside a track (negative). */
  depthAt(x: number, z: number): number {
    const u = x / CELL,
      v = z / CELL,
      i = Math.floor(u),
      j = Math.floor(v),
      a = u - i,
      b = v - j;
    return (
      (this.cell(i, j) * (1 - a) + this.cell(i + 1, j) * a) * (1 - b) +
      (this.cell(i, j + 1) * (1 - a) + this.cell(i + 1, j + 1) * a) * b
    );
  }

  /** Whether any ground in this box has moved, or has `lately` since it was last drawn. */
  touches(x0: number, z0: number, x1: number, z1: number, lately = false): boolean {
    const squares = lately ? this.changed : this.used,
      i1 = Math.floor(x1 / PATCH),
      j1 = Math.floor(z1 / PATCH);
    for (let i = Math.floor(x0 / PATCH); i <= i1; i++)
      for (let j = Math.floor(z0 / PATCH); j <= j1; j++) if (squares.has(key(i, j))) return true;
    return false;
  }

  /** Every square with a track in it, as keys like those in `changed`. */
  squares(): Iterable<number> {
    return this.used;
  }

  /** The square a key in `changed` stands for: its corner nearest the origin of the grid. */
  static corner(k: number): { x: number; z: number } {
    return { x: (Math.floor(k / 65536) - 32768) * PATCH, z: ((k % 65536) - 32768) * PATCH };
  }

  /** Press a tyre into the ground at (x, z). `heading` is the way it points, as atan2(x, z). */
  press(x: number, z: number, heading: number, half: number, radius: number, depth: number): void {
    if (!(depth > 0.004)) return;
    // Keep the ground in use the newest, so it is the last to be smoothed over.
    const home = key(Math.floor(x / TILE), Math.floor(z / TILE)),
      tile = this.tiles.get(home);
    if (tile && this.tiles.size > TILES / 2) {
      this.tiles.delete(home);
      this.tiles.set(home, tile);
    }
    if (!this.carve(x, z, heading, half, radius, depth)) return;
    this.revision++;
    // A wheel digging where it stands makes one hole, not hundreds.
    for (let n = this.marks.length - 1; n >= Math.max(0, this.marks.length - 8); n--) {
      const m = this.marks[n];
      if (Math.hypot(m[0] - x, m[1] - z) > 0.05) continue;
      m[5] = Math.max(m[5], depth);
      return;
    }
    this.marks.push([x, z, heading, half, radius, depth]);
    if (this.marks.length > SAVED * 1.5) this.marks = this.marks.slice(-SAVED);
  }

  private carve(x: number, z: number, heading: number, half: number, radius: number, depth: number): boolean {
    const sn = Math.sin(heading),
      cs = Math.cos(heading);
    // The round of the tyre reaches this far fore and aft at the level of the ground.
    const reach = Math.max(CELL, Math.sqrt(Math.max(0, 2 * radius * depth - depth * depth)));
    const wide = half + WALL + RIDGE,
      r = Math.hypot(reach, wide);
    let moved = false;
    for (let i = Math.ceil((x - r) / CELL); i <= (x + r) / CELL; i++)
      for (let j = Math.ceil((z - r) / CELL); j <= (z + r) / CELL; j++) {
        const dx = i * CELL - x,
          dz = j * CELL - z,
          along = dx * sn + dz * cs,
          side = Math.abs(dx * cs - dz * sn);
        if (Math.abs(along) > reach || side > wide) continue;
        const under = depth - radius + Math.sqrt(Math.max(0, radius * radius - along * along));
        if (!(under > 0)) continue;
        let to: number;
        if (side < half + WALL) to = under * Math.min(1, (half + WALL - side) / WALL);
        else {
          if (depth < 0.02) continue;
          // Loose soil heaps up unevenly.
          const t = (side - half - WALL) / RIDGE,
            rough = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
          to =
            -HEAP *
            under *
            Math.sin(Math.PI * Math.min(1, t + 0.18)) *
            (0.55 + 0.9 * (rough - Math.floor(rough)));
        }
        if (this.lower(i, j, to)) moved = true;
      }
    return moved;
  }

  /** Ground only ever goes down under a tyre. Soil heaps on untouched ground and never fills a track. */
  private lower(i: number, j: number, to: number): boolean {
    const a = Math.floor(i / N),
      b = Math.floor(j / N),
      k = key(a, b);
    let tile = this.tiles.get(k);
    const n = (j - b * N) * N + i - a * N,
      old = tile?.[n] ?? 0;
    if (to > 0 ? to <= old + 0.002 : old > 0 || to >= old - 0.002) return false;
    if (!tile) {
      if (this.tiles.size >= TILES) this.smooth();
      this.tiles.set(k, (tile = new Float32Array(N * N)));
    }
    tile[n] = to;
    // Each sample shapes the ground as far as its neighbours.
    for (const u of [i - 1, i + 1])
      for (const v of [j - 1, j + 1]) {
        const patch = key(Math.floor((u * CELL) / PATCH + 1e-6), Math.floor((v * CELL) / PATCH + 1e-6));
        this.used.add(patch);
        this.changed.add(patch);
      }
    return true;
  }

  /** Smooth over the oldest tile, so a long drive never fills the memory. */
  private smooth(): void {
    const oldest = this.tiles.keys().next().value;
    if (oldest !== undefined) this.forget(oldest);
  }

  /** The ground in one tile goes back to how it was. */
  private forget(k: number): void {
    this.tiles.delete(k);
    const a = Math.floor(k / 65536) - 32768,
      b = (k % 65536) - 32768,
      across = Math.round(TILE / PATCH);
    // One more square on each side: samples at the edge reach over it.
    for (let i = -1; i <= across; i++)
      for (let j = -1; j <= across; j++) {
        const patch = key(a * across + i, b * across + j);
        if (!this.used.has(patch)) continue;
        this.changed.add(patch);
        if (i >= 0 && j >= 0 && i < across && j < across) this.used.delete(patch);
      }
  }

  get size(): number {
    return this.tiles.size;
  }

  /** The newest tracks, in centimetres, hundredths of a radian and millimetres. */
  snapshot(): number[] {
    return this.marks
      .slice(-SAVED)
      .flatMap(([x, z, heading, half, radius, depth]) => [
        Math.round(x * 100),
        Math.round(z * 100),
        Math.round(heading * 100),
        Math.round(half * 1000),
        Math.round(radius * 1000),
        Math.round(depth * 1000),
      ]);
  }

  /** Older saves have no tracks. */
  restore(saved: unknown): void {
    if (!Array.isArray(saved)) return;
    for (let i = 0; i + 5 < saved.length; i += 6) {
      const [x, z, heading, half, radius, depth] = saved.slice(i, i + 6);
      if (![x, z, heading, half, radius, depth].every(Number.isFinite)) continue;
      if (Math.abs(x) > 2e5 || Math.abs(z) > 2e5 || half < 20 || half > 400) continue;
      if (radius < 100 || radius > 900 || depth > radius) continue;
      this.press(x / 100, z / 100, heading / 100, half / 1000, radius / 1000, depth / 1000);
    }
  }
}
