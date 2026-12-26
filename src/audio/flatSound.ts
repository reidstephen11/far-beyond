import { audioTuning } from '../data/audio';
import { SurfaceId } from '../data/surfaces';
import { burst, loop, type NoiseBank } from './buffers';
import { filter, gain, pluck, thud } from './oneShots';

/** One wheel whose tyre is flat, loose or gone. */
export interface FlatWheel {
  state: 'ok' | 'flat' | 'loose' | 'gone';
  /** The wheel's angle (rad) and speed at its rim (m/s). */
  rotation: number;
  pace: number;
  contact: boolean;
  surface: SurfaceId;
}

/** A flat tyre slaps the ground once a turn, a loose one harder, and a bare rim grinds along. */
export class FlatSound {
  private readonly turns = [0, 0, 0, 0];
  private readonly grind: GainNode;
  private readonly band: BiquadFilterNode;
  private last = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly bus: AudioNode,
    private readonly noise: NoiseBank,
  ) {
    this.grind = gain(ctx, bus);
    this.band = filter(ctx, 'bandpass', 1500, 1.6);
    loop(ctx, noise.crunch).connect(this.band).connect(this.grind);
  }

  update(wheels: readonly FlatWheel[]): void {
    const F = audioTuning.flat;
    const t = this.ctx.currentTime;
    let grind = 0;
    wheels.forEach((w, i) => {
      // A loose tyre slaps twice a turn: the fold, then the slack behind it.
      const beats = w.state === 'loose' ? 2 : 1;
      const turn = Math.floor((w.rotation * beats) / (2 * Math.PI));
      const came = turn !== this.turns[i];
      this.turns[i] = turn;
      if (w.state === 'gone') {
        const hard = w.surface === SurfaceId.Rock ? 1 : w.surface === SurfaceId.Gravel ? 0.6 : 0.2;
        if (w.contact) grind = Math.max(grind, hard * Math.min(1, w.pace / 5));
        return;
      }
      if (w.state === 'ok' || !came || !w.contact || w.pace < 0.4 || t - this.last < 0.055) return;
      this.last = t;
      const level = (w.state === 'loose' ? F.loose : F.flat) * (0.35 + 0.65 * Math.min(1, w.pace / 7));
      this.slap(level * (0.75 + 0.5 * Math.random()));
    });
    this.grind.gain.setTargetAtTime(grind * F.grind * (0.6 + 0.8 * Math.random()), t, 0.03);
  }

  /** Wet rubber hitting the ground: a low thump under a short dull smack. */
  private slap(level: number): void {
    const at = this.ctx.currentTime;
    thud(this.ctx, this.bus, at, 78 + 20 * Math.random(), level, 0.09);
    const n = burst(this.ctx, this.noise.brown, at, 0.1);
    const g = gain(this.ctx, this.bus);
    n.connect(filter(this.ctx, 'bandpass', 520 + 200 * Math.random(), 0.8)).connect(g);
    pluck(g.gain, at, level * 0.9, 0.002, 0.06);
  }

  /** The bead lets go of the rim, or the whole tyre comes away. */
  letGo(gone: boolean): void {
    this.slap(audioTuning.flat.letGo);
    if (!gone) return;
    const at = this.ctx.currentTime + 0.12;
    // The steel drops onto the ground.
    for (const hz of [310, 742, 1190]) {
      const o = this.ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      const g = gain(this.ctx, this.bus);
      o.connect(g);
      pluck(g.gain, at, audioTuning.flat.letGo * 0.16, 0.002, 0.3);
      o.start(at);
      o.stop(at + 0.6);
    }
    thud(this.ctx, this.bus, at, 60, audioTuning.flat.letGo, 0.16);
  }
}
