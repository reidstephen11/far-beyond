import { audioTuning } from '../data/audio';
import { SurfaceId } from '../data/surfaces';
import { scrapeLevel, squeakRate } from './mix';
import type { Recorded } from './recorded';

/** What the crawling sounds read from the game each frame. */
export interface CrawlFrame {
  dt: number;
  /** Chassis contact with the ground: force (N), sliding speed (m/s) and surface. */
  body: { force: number; slide: number; surface: SurfaceId };
  /** Vehicle weight (N). */
  weight: number;
  /** Summed suspension movement of the grounded wheels (m/s). */
  articulation: number;
  speed: number;
}

const between = (lo: number, hi: number) => lo + (hi - lo) * Math.random();

/**
 * Rock-crawling sounds, from recordings: the chassis grinding over rock, catching and letting go,
 * with the frame groaning under the load and stone chipping away, and leaf springs creaking as the
 * axles work.
 */
export class CrawlSounds {
  private readonly grind: GainNode;
  private readonly source: AudioBufferSourceNode;
  private readonly edge: BiquadFilterNode;
  private readonly groans: GainNode;
  private catching = 0;
  private bite = 1;
  private nextGroan = 0;
  private nextChip = 0;
  private nextSqueak = 0;
  scrape = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly bus: AudioNode,
    private readonly recorded: Recorded,
  ) {
    this.edge = ctx.createBiquadFilter();
    this.edge.type = 'lowpass';
    this.edge.Q.value = 0.5;
    this.grind = ctx.createGain();
    this.grind.gain.value = 0;
    this.source = recorded.loop('grind', this.edge);
    this.edge.connect(this.grind).connect(bus);
    this.groans = ctx.createGain();
    this.groans.gain.value = 0;
    this.groans.connect(bus);
  }

  update(f: CrawlFrame): void {
    const t = this.ctx.currentTime;
    const S = audioTuning.scrape;
    const level = scrapeLevel(f.body.force, f.body.slide, f.weight);
    this.scrape = level;
    const fast = Math.min(1, f.body.slide / S.fullSlide);
    // Steel on rock is bright and groans. On dirt or timber it is mostly a dull drag.
    const hard = f.body.surface === SurfaceId.Rock ? 1 : f.body.surface === SurfaceId.Wood ? 0.45 : 0.2;

    // Steel catches on the rock and lets go: slow and jerky at a crawl, a steadier roar sliding fast.
    this.catching -= f.dt;
    if (this.catching <= 0) {
      this.bite = between(0.2 + 0.3 * fast, 1.35);
      this.catching = between(0.06, 0.26 - 0.1 * fast);
    }
    this.grind.gain.setTargetAtTime(
      level * this.bite * S.gain * (0.5 + 0.5 * hard),
      t,
      level > 0 ? 0.025 : 0.05,
    );
    this.source.playbackRate.setTargetAtTime(0.72 + 0.33 * fast + 0.1 * (this.bite - 0.8), t, 0.04);
    this.edge.frequency.setTargetAtTime(500 + 7500 * hard * (0.35 + 0.65 * level), t, 0.05);

    this.groans.gain.setTargetAtTime(level > 0.05 ? 1 : 0, t, 0.06);
    this.nextGroan -= f.dt;
    this.nextChip -= f.dt;
    if (level > 0.1 && this.nextGroan <= 0) {
      const heavy = Math.min(1, f.body.force / (S.fullForce * f.weight));
      this.recorded.play(
        'groan',
        this.groans,
        S.groan * hard * (0.4 + 0.6 * level),
        between(0.85, 1.25) - 0.2 * heavy,
      );
      this.nextGroan = between(0.4, 1.5);
    }
    if (level > 0.05 && this.nextChip <= 0) {
      this.recorded.play('chip', this.bus, S.chip * hard * level * between(0.3, 1), between(0.7, 1.3));
      this.nextChip = between(0.04, 0.36 - 0.18 * fast);
    }

    // Springs creak at random, more often the more the axles work.
    const rate = squeakRate(f.articulation, f.speed);
    this.nextSqueak -= f.dt;
    if (rate > 0 && this.nextSqueak <= 0) {
      this.recorded.play(
        'spring',
        this.bus,
        audioTuning.squeak.spring * between(0.4, 1),
        between(0.75, 1.15),
      );
      this.nextSqueak = between(0.4, 1.6) / rate;
    } else if (rate === 0) this.nextSqueak = Math.max(this.nextSqueak, 0.3);
  }

  /** The chassis comes down on a rock (level 0..1): stone and steel, heavier and lower the harder it lands. */
  strike(level: number): void {
    this.recorded.play(
      'strike',
      this.bus,
      level * audioTuning.knock.strike,
      between(1.05, 1.2) - 0.25 * level,
    );
    this.recorded.play(
      'chip',
      this.bus,
      0.3 * level * audioTuning.knock.strike,
      between(0.7, 1),
      this.ctx.currentTime + between(0.05, 0.14),
    );
  }
}
