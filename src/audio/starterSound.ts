import { audioTuning, engineSynthTunings } from '../data/audio';
import type { VehicleId } from '../data/vehicle';
import type { Recorded } from './recorded';

/**
 * The starter motor, cut from a recording of a car being started: one take for each compression
 * it pushes the engine over. The engine synthesiser adds the motor's whine under it, and takes
 * over once the engine catches.
 */
export class StarterSound {
  private out: GainNode | null = null;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly bus: AudioNode,
    private readonly recorded: Recorded,
  ) {}

  start(id: VehicleId): void {
    this.stop();
    const S = audioTuning.engine.starter;
    const engine = engineSynthTunings[id];
    const { rpm, seconds, toneHz } = engine.starter;
    const out = this.ctx.createGain();
    out.gain.value = S.gain;
    out.connect(this.bus);
    this.out = out;

    // Four-strokes compress half their cylinders each turn. The big ones turn slower and deeper.
    const beat = 1 / Math.min(S.maxBeats, (rpm * S.drag * engine.firingOrder.length) / 120);
    const pitch = toneHz / S.toneHz;
    const begin = this.ctx.currentTime + 0.01;
    const end = begin + seconds;
    let at = begin;
    for (let i = 0; at < end - 0.03; i++) {
      // It takes a turn or two to get the engine moving.
      const length = beat * (1 + 0.35 * Math.exp(-i)) * (0.96 + Math.random() * 0.08);
      const fade = this.ctx.createGain();
      fade.gain.setValueAtTime(1, Math.min(at + length, end));
      fade.gain.linearRampToValueAtTime(0, Math.min(at + length, end) + 0.04);
      fade.connect(out);
      const rate = pitch * (0.97 + Math.random() * 0.06);
      this.recorded.play(i ? 'starterTurn' : 'starterFirst', fade, 0.9 + Math.random() * 0.2, rate, at);
      at += length;
    }
    this.recorded.play('starterCatch', out, S.catch, pitch, end);
  }

  /** Cut it short, when the vehicle changes or the engine is started again. */
  stop(): void {
    const out = this.out;
    if (!out) return;
    this.out = null;
    out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.015);
    setTimeout(() => out.disconnect(), 200);
  }
}
