import { road, bar, clamp, smooth } from '../crossing/drive.js';
import { notch } from './route.js';
export function steering(c, id, mode = 'main') {
  const s = c.s + 3.5;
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
      goal += Number.isFinite(+mode)
        ? +mode
        : offset(87, 95, -0.55) +
          offset(97, 101, 0.73) +
          (mode === 'shelf' ? -3.16 * notch(s) : offset(138, 164, -2.43, 10)) +
          offset(211, 220, 0.55) +
          offset(225, 228, -0.34) +
          (id === 'shortie' ? offset(251, 254, 0.14) : 0);
    }
  }
  const a = Math.atan2(goal - c.x, 3.5) - c.yaw;
  return clamp(2.3 * Math.atan2(Math.sin(a), Math.cos(a)), -1, 1);
}
