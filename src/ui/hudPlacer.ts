/**
 * Phone HUD placement. The stylesheets give every panel a home, but a phone can show the
 * dials, lamps, a run clock, recovery prompts, the tilt gauges and the thumb buttons all at
 * once, and no fixed set of positions keeps them apart on every screen and stick side.
 * After the stylesheets have placed everything, this slides any panel that would sit on
 * something already placed to the nearest clear spot (CSS `translate`, so the stylesheet's
 * own transforms are kept). The thumb controls, Menu and the compass never move.
 * Panels are placed in order of importance, so the first ones stay home.
 */

interface Box {
  x: number;
  y: number;
  r: number;
  b: number;
}

/**
 * A panel. One that `hangs` (the lines under the dials) starts out moved as far as the
 * line above it moved. A `spare` panel is hidden when there is no clear spot for it.
 */
interface Unit {
  el: HTMLElement;
  hangs?: boolean;
  spare?: boolean;
}

const GAP = 4;

const visible = (el: Element): boolean => {
  if (!(el instanceof HTMLElement) || el.hidden || el.closest('.hidden,[hidden]')) return false;
  const cs = getComputedStyle(el);
  return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
};

/** The painted area: a group's children (a wide flex column is mostly empty), else the element. */
function boxOf(el: HTMLElement): Box | null {
  const parts = el.matches('.prompts') ? [...el.children] : [el];
  let box: Box | null = null;
  for (const part of parts) {
    if (!visible(part)) continue;
    const r = part.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    box = box
      ? {
          x: Math.min(box.x, r.left),
          y: Math.min(box.y, r.top),
          r: Math.max(box.r, r.right),
          b: Math.max(box.b, r.bottom),
        }
      : { x: r.left, y: r.top, r: r.right, b: r.bottom };
  }
  return box;
}

const hits = (a: Box, c: Box): boolean =>
  Math.min(a.r, c.r) - Math.max(a.x, c.x) > 0.5 && Math.min(a.b, c.b) - Math.max(a.y, c.y) > 0.5;

const shift = (a: Box, dx: number, dy: number): Box => ({
  x: a.x + dx,
  y: a.y + dy,
  r: a.r + dx,
  b: a.b + dy,
});

/**
 * The nearest spot for `box` (already moved by `start`) that touches none of `taken` and
 * stays on screen. Tries edges lined up with every placed box. Null when there is none.
 */
export function clearSpot(box: Box, taken: Box[], width: number, height: number): [number, number] | null {
  const w = box.r - box.x;
  const h = box.b - box.y;
  const xs = new Set([box.x, GAP, width - w - GAP]);
  const ys = new Set([box.y]);
  for (const t of taken) {
    xs.add(t.r + GAP);
    xs.add(t.x - w - GAP);
    xs.add(t.x);
    xs.add(t.r - w);
    ys.add(t.b + GAP);
    ys.add(t.y - h - GAP);
    ys.add(t.y);
  }
  let best: [number, number] | null = null;
  let score = Infinity;
  for (const x of xs) {
    if (x < GAP - 0.5 || x + w > width - GAP + 0.5) continue;
    for (const y of ys) {
      if (y < GAP - 0.5 || y + h > height - GAP + 0.5) continue;
      // Sideways moves cost a little more: a column of panels reads better than a scatter.
      const s = Math.abs(y - box.y) + 1.5 * Math.abs(x - box.x);
      if (s >= score) continue;
      const at = { x, y, r: x + w, b: y + h };
      if (taken.some((t) => hits(at, t))) continue;
      best = [x - box.x, y - box.y];
      score = s;
    }
  }
  return best;
}

export class HudPlacer {
  private readonly moved = new Map<HTMLElement, [number, number]>();
  private readonly observer: ResizeObserver | null;
  private watched = new Set<Element>();
  private key = '';
  private pending = false;

  constructor(private readonly hud: HTMLElement) {
    // Placement can start watching new panels. Let the browser finish reporting sizes first.
    this.observer =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => requestAnimationFrame(() => this.place()));
    addEventListener('resize', () => this.request());
  }

  /** Call every frame with what decides the layout; it places only when that changes. */
  update(touch: boolean, key: string): void {
    const next = `${touch}|${key}|${innerWidth}x${innerHeight}|${document.body.className}`;
    if (next === this.key) return;
    this.key = next;
    if (!touch) {
      this.reset();
      return;
    }
    this.request();
  }

  private request(): void {
    if (this.pending) return;
    this.pending = true;
    queueMicrotask(() => {
      this.pending = false;
      this.place();
    });
  }

  private reset(): void {
    for (const el of this.moved.keys()) el.style.translate = '';
    this.moved.clear();
  }

  private units(): Unit[] {
    const q = (s: string) => this.hud.querySelector<HTMLElement>(s);
    const cluster = q('.inst-cluster');
    const stack = q('.hud-stack');
    const lines = stack ? [...stack.children].filter((c): c is HTMLElement => c instanceof HTMLElement) : [];
    const kept = (el: HTMLElement) => el.matches('.inst-lamps, .alert-rail');
    const out: Unit[] = [];
    if (cluster) out.push({ el: cluster });
    // First what matters most: what to press, the lamps and warnings, and the run clock.
    const prompts = q('.prompts');
    if (prompts) out.push({ el: prompts });
    for (const el of lines.filter(kept)) out.push({ el, hangs: true });
    for (const s of ['.crawl-run', '.gate-count']) {
      const el = q(s);
      if (el) out.push({ el });
    }
    // Keep tilt warnings ahead of the stage and hint lines.
    const gauges = q('.crawl-gauges');
    if (gauges) out.push({ el: gauges, spare: true });
    for (const el of lines.filter((el) => !kept(el))) out.push({ el, hangs: true, spare: true });
    return out;
  }

  /** Fixed: the thumb controls, Menu, the compass and convoy status. */
  private fixed(): HTMLElement[] {
    return [
      ...document.querySelectorAll<HTMLElement>(
        '.touch-controls .touch-btn, .instrument-row button, .touch-stick-base, .touch-shifter, .inst-compass, #online',
      ),
    ];
  }

  private obstacles(els: HTMLElement[]): Box[] {
    const out: Box[] = [];
    for (const el of els) {
      if (!visible(el)) continue;
      const box = boxOf(el);
      if (box) out.push(box);
    }
    return out;
  }

  private place(): void {
    if (!document.body.classList.contains('touch-mode')) return;
    const units = this.units();
    const fixed = this.fixed();
    this.watch([...units.map((u) => u.el), ...fixed]);
    // Measure every panel at its stylesheet home first.
    for (const u of units) {
      u.el.style.translate = '';
      u.el.classList.remove('hud-crowded');
    }
    const taken = this.obstacles(fixed);
    // On an upright phone the bonnet starts about two fifths down. Optional
    // panels must fit above it, even if there's space between the thumb controls.
    const bonnet = innerHeight > innerWidth ? innerHeight * 0.4 : innerHeight;
    const homes = units.map((u) => (visible(u.el) ? boxOf(u.el) : null));
    const offsets = new Map<HTMLElement, [number, number]>();
    let chain: [number, number] = [0, 0];
    units.forEach((u, i) => {
      const home = homes[i];
      if (!home) return;
      const [sx, sy] = u.hangs ? chain : [0, 0];
      const start = shift(home, sx, sy);
      let move: [number, number] = [sx, sy];
      const limit = u.spare && !u.el.matches('.crawl-gauges:not(.auto-tilt)') ? bonnet : innerHeight;
      const onScreen = start.x >= 0 && start.y >= 0 && start.r <= innerWidth && start.b <= limit;
      if (!onScreen || taken.some((t) => hits(start, t))) {
        const spot = clearSpot(start, taken, innerWidth, limit);
        if (spot) move = [sx + spot[0], sy + spot[1]];
        else if (u.spare) {
          u.el.classList.add('hud-crowded');
          return;
        }
      }
      offsets.set(u.el, move);
      if (u.hangs || u.el.matches('.inst-cluster')) chain = move;
      taken.push(shift(home, move[0], move[1]));
    });
    this.moved.clear();
    for (const u of units) {
      const [dx, dy] = offsets.get(u.el) ?? [0, 0];
      const x = Math.round(dx);
      const y = Math.round(dy);
      u.el.style.translate = x || y ? `${x}px ${y}px` : '';
      if (x || y) this.moved.set(u.el, [x, y]);
    }
  }

  /** Re-place when a panel changes size (a longer prompt, a lamp coming on). */
  private watch(els: HTMLElement[]): void {
    if (!this.observer) return;
    const next = new Set<Element>(els);
    for (const el of this.watched) if (!next.has(el)) this.observer.unobserve(el);
    for (const el of next) if (!this.watched.has(el)) this.observer.observe(el);
    this.watched = next;
  }
}
