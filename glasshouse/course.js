import { line, stageAt, stages, width, summit } from './route.js';
export function progress(c) {
  const a = c.x - line(c.s);
  const i = stageAt(c.s);
  if (c.s < -9 || c.s > summit + 8 || Math.abs(a) > 16) c.reason = 'Outside the cutting';
  c.lookout = false;
  if (c.vehicle.up().y < 0.78 || Math.abs(a) > width(c.s, Math.sign(a)) + 0.7) return;
  if (c.s >= stages[i][0] && c.s < stages[i][0] + 5) c.retryAt = stages[i][0];
  if (c.s >= summit) {
    c.lookout = true;
  }
}
