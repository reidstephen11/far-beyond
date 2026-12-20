import { ramp } from '../playground/course.js';
export { ramp };

export const bell = (x) => Math.exp(-x * x);
export const band = (s, a, b, f = 4) => ramp(a - f, a, s) * (1 - ramp(b, b + f, s));
// Each change of direction or height eases into the next horizontal shelf.
export const bends = (segments) => (s) => {
  let value = 0;
  for (const [from, to, change] of segments) {
    if (s <= from) break;
    value += change * ramp(from, to, s);
  }
  return value;
};
export const bay = (stages, end, s) => {
  const nearest = stages.reduce((d, stage) => Math.min(d, Math.abs(s - stage.stop)), Math.abs(s - end));
  return 1 - ramp(10, 17, nearest);
};
