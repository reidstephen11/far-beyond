import { engineSynthTunings, type EngineSynthTuning } from '../data/audio';
import type { VehicleId } from '../data/vehicle';

/** Body roll (radians) at the top of the surge. */
const ROCK = 0.0038;

/**
 * The lumpy idle of a big cam, as seen on the tacho and in the body. It swells at the rate and by
 * the revs the engine sound uses, and fades with throttle and rising revs in the same way. Drawing
 * only: the simulation's engine speed is untouched. Engines without a big cam always give zero.
 */
export class IdleLope {
  rpm = 0;
  rock = 0;
  private phase = 0;
  private rate = 1;
  private readonly cam: EngineSynthTuning['cam'];

  constructor(id: VehicleId) {
    this.cam = (engineSynthTunings[id] as EngineSynthTuning).cam;
  }

  update(running: boolean, rpm: number, throttle: number, dt: number): void {
    if (!this.cam) return;
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    const idleness = running ? clamp(1 - (rpm - 700) / 900) * (1 - clamp(throttle)) : 0;
    this.phase += this.cam.lopeHz * this.rate * dt;
    if (this.phase >= 1) {
      this.phase %= 1;
      this.rate = 0.8 + 0.4 * Math.random();
    }
    const a = 2 * Math.PI * this.phase;
    this.rpm = this.cam.lopeRpm * idleness * Math.sin(a);
    // A quicker shudder rides on the surge.
    this.rock = ROCK * idleness * (0.7 * Math.sin(a + 0.6) + 0.3 * Math.sin(3 * a));
  }
}
