import { branch, offset, stageAt, stages, width, ends } from './route.js';
export function progress(c) {
  const b = branch(c.x, c.s),
    a = offset(c.x, c.s),
    stop = stages[stageAt(c.s)][0];
  if (c.s < -9 || c.s > ends[b] + 8 || Math.abs(a) > 16) c.reason = 'Outside the trail';
  if (c.trip) return c.trip.progress(c);
  c.lookout = false;
  if (c.vehicle.up().y < 0.78 || Math.abs(a) > width(c.s, Math.sign(a), b) + 0.7) return;
  if (c.s >= stop && c.s < stop + 5) {
    c.retryAt = stop;
    c.retryBranch = b;
  }
  c.lookout = c.s >= ends[b];
  // Each lookout is a finish. After Keep driving, that one doesn't end the drive again.
  if (c.lookout && c.reached !== b) {
    c.reached = b;
    c.phase = 'finished';
  }
}
