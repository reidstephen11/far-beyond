import { road, bar, clamp, smooth } from '../crossing/drive.js';
import { beds } from './climb.js';
import { notch } from './route.js';
export function steering(c, id, mode = 'main') {
  const ahead = c.s < 209 ? 3.5 : 2.9;
  const s = c.s + ahead;
  let goal = road(s);
  if (mode !== 'centre') {
    const turn = smooth(25, 34, s),
      sweep = smooth(48, 54, s) * (1 - smooth(57, 64, s)),
      v = smooth(53, 58, s);
    const shallows = bar(s) * (1 - v) + goal * v;
    const aim = mode === 'winch' ? 3 : mode === 'square' ? 5.35 : mode === 'retry' ? 4.6 : 4.8;
    goal = (1 - turn) * goal + turn * (shallows * (1 - sweep) + aim * sweep);
    if (s > 75) {
      const offset = (a, b, x, f = 4) => x * smooth(a - f, a, s) * (1 - smooth(b, b + f, s));
      // Give both petrol rigs and the Wildtrak half a metre more room to clear the
      // left edge of the 328.5 m ledge. Steering for the test driver only. (The
      // Wildtrak hung up there on the old line too and got off in just under the 4 s
      // stuck limit; since a tyre on a boulder's edge stopped flicking, it no longer does.)
      if ((id === 'gq' || id === 'jeep' || id === 'ranger') && mode === 'main') goal += offset(325, 332, 0.5);
      // Sooty clears the widest ledge on the right. With less drive or a soft
      // front tyre the test driver takes the lower approach to the Staircase.
      if (id === 'sooty80' && mode === 'main') {
        const broken = c.vehicle.brokenDrive[0];
        const lower = c.trailer || broken || c.leak || c.banned?.front || c.banned?.range;
        const split = c.trailer ? 1.85 : c.banned?.range ? 1.1 : 1.4;
        goal += offset(325, 332, split) + offset(362, 370, lower ? -0.55 : 0.45);
        if (broken) goal += offset(83, 96, 0.8);
      }
      goal += Number.isFinite(+mode)
        ? +mode
        : offset(87, 95, -0.55) +
          offset(97, 101, 0.73) +
          (mode === 'shelf' ? -3.16 * notch(s) : offset(138, 164, -2.43, 10)) +
          beds.reduce(
            (sum, [at, , high, h]) =>
              sum + (h < 0.4 ? 0 : offset(at - 2, at + 2, -Math.sign(high) * 0.85, 3.9)),
            0,
          );
    }
  }
  const a = Math.atan2(goal - c.x, ahead) - c.yaw;
  return clamp(2.3 * Math.atan2(Math.sin(a), Math.cos(a)), -1, 1);
}
