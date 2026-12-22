import type { Vehicle } from './vehicle';

/** Within this of full compression (m) a wheel is on its bump stop. */
const ON_STOP = 0.006;
/** It has to come this far off the stop (m) before it can hit it again. */
const OFF_STOP = 0.035;
/** Steps over which the closing speed is measured. */
const WINDOW = 6;
/** Shortest time between hits (s). */
const REST = 0.3;

/**
 * Listens for the suspension running out of travel. `Vehicle.wheelImpacts` only counts
 * a sudden jolt, so a big soft landing used up all the travel without a sound.
 * It only reads the vehicle; nothing here changes how it drives.
 */
export class Bottoming {
  /** The last few suspension lengths of each wheel, oldest first. */
  private readonly past: number[][] = [[], [], [], []];
  private readonly armed = [false, false, false, false];
  private rest = 0;

  /** The hardest hit on a bump stop this step: how fast it closed (m/s), or 0. */
  update(v: Pick<Vehicle, 'wheels' | 'tuning'>, dt: number): number {
    const stop = v.tuning.suspensionRestLength - v.tuning.suspensionTravel;
    let hardest = 0;
    this.rest = Math.max(0, this.rest - dt);
    v.wheels.forEach((w, i) => {
      const past = this.past[i];
      const left = w.shown - stop;
      if (left > OFF_STOP) this.armed[i] = true;
      else if (w.contact && left < ON_STOP && this.armed[i]) {
        this.armed[i] = false;
        // Averaged, so a ledge that moves the wheel in one step isn't taken for a huge hit.
        hardest = Math.max(hardest, (past[0] - w.shown) / (past.length * dt));
      }
      past.push(w.shown);
      if (past.length > WINDOW) past.shift();
    });
    if (hardest === 0 || this.rest > 0) return 0;
    this.rest = REST;
    return hardest;
  }
}
