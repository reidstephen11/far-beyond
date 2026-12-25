// Where trucks line up on the level pads of the open tracks.
const { abs, cos, sin, floor, PI } = Math;
/** Six places, as [north, east], facing the pad's heading. Narrow pads take trucks in pairs. */
export function rows(p, narrow = false) {
  const h = (p.heading * PI) / 180;
  return Array.from({ length: 6 }, (_, i) => {
    const across = narrow ? (i % 2 ? 3.1 : 0) - (i > 1 ? 1.5 : 0) : [0, -3.3, 3.3][i % 3];
    const along = narrow ? -6.7 * floor(i / 2) : -6.8 * floor(i / 3);
    return [p.s + along * cos(h) - across * sin(h), p.x + along * sin(h) + across * cos(h)];
  });
}
/** Would a truck put down at [s, x], facing `heading` degrees, touch the one at p? */
export function touching(heading, [s, x], p) {
  const h = (heading * PI) / 180,
    ds = p.s - s,
    dx = p.x - x;
  return abs(ds * cos(h) + dx * sin(h)) < 6.5 && abs(dx * cos(h) - ds * sin(h)) < 2.65;
}
