import { chunk, stream } from '../crossing/fracture.js';
import { ramp } from '../playground/course.js';
import { base, beds, camber, extraRise, height, line } from './route.js';
import { fields, face, breaks } from './ledges.js';

const { abs, cos, sin, max, min, ceil } = Math;
const limit = (v, d) => min(d, max(-d, v));

// Split a sheet along its strike first, then break each band across the road.
// Both neighbours use the same joint. A tyre in a crack meets rock underneath.
// Each block is a single solid shared between the picture and the suspension.
export function brokenStone() {
  const pieces = [];
  const rng = stream(84371);
  const point = (a, s) => [line(s) + a, s];

  function band(front, back, size, relief, step) {
    const count = max(3, Math.round(5.9 / size + rng() - 0.5));
    const edges = [0, 1].map(() =>
      Array.from(
        { length: count + 1 },
        (_, i) => -2.95 + (5.9 / count) * (i + (i && i < count ? 0.55 * (rng() - 0.5) : 0)),
      ),
    );
    for (let i = 0; i < count; i++) {
      const u = edges[0][i],
        v = edges[0][i + 1],
        l = edges[1][i],
        r = edges[1][i + 1];
      const mid = (u + v + l + r) / 4;
      const s = (front(mid) + back(mid)) / 2;
      const toe = step ? breaks[step[0]] : null;
      const frac = toe ? 1 - ramp(0.65, 1.48, abs(mid - toe[0])) : 0;
      // Recess the broken part of the nose. Its first foothold is still solid
      // stone, followed by the higher plate under the other end of the axle.
      const cut = 0.035 + 0.085 * rng() + 0.31 * frac;
      const outline = [
        point(u + 0.035, front(u) + cut + 0.16 * rng()),
        point(u + 0.19 * (v - u), front(u + 0.19 * (v - u)) + cut),
        point(v - 0.14 * (v - u), front(v - 0.14 * (v - u)) + cut),
        point(v - 0.025, front(v) + cut + 0.16 * rng()),
        point(r - 0.022, back(r) - 0.15 * rng()),
        point(r - 0.26 * (r - l), back(r - 0.26 * (r - l)) - 0.03),
        point(l + 0.03, back(l) - 0.12 * rng()),
      ];
      // Tilt the entire broken slab with the steeper ground. The cap on
      // the small local tilt should not bury its uphill edge in the hill.
      const sample = (a, t) => height(line(t) + a, t) - extraRise(t);
      const tilt = limit((sample(mid + 0.42, s) - sample(mid - 0.42, s)) / 0.84, 0.32);
      const pitch = limit((sample(mid, s + 0.48) - sample(mid, s - 0.48)) / 0.96, 0.39);
      const top = sample(mid, s) + 0.095 + relief * (0.12 + 0.88 * rng()) + (step ? 0.09 - 0.12 * frac : 0);
      const dip = tilt + (rng() - 0.5) * 0.22;
      const rake = pitch + (rng() - 0.5) * 0.23;
      pieces.push(
        chunk(
          'slab-' + pieces.length,
          outline,
          (x, t) => top + extraRise(t) + rake * (t - s) + dip * (x - line(t) - mid),
          rng,
          { tone: Math.floor(rng() * 8) },
        ),
      );
    }
  }

  for (const [lo, hi, size, length, relief] of fields) {
    const seams = beds.filter(([s]) => s > lo && s < hi);
    const rows = [[lo, 0], ...seams, [hi, 0]];
    for (let j = 0; j < rows.length - 1; j++) {
      const start = rows[j],
        stop = rows[j + 1];
      const a0 = (a) => (j === 0 ? lo + 0.16 * sin(3 * a) : face(start[0], start[1], a));
      const a1 = (a) => (j === rows.length - 2 ? hi + 0.12 * cos(4 * a) : face(stop[0], stop[1], a));
      const n = ceil((stop[0] - start[0]) / length);
      const joints = Array.from({ length: n + 1 }, (_, k) => {
        const f = (k + (k && k < n ? 0.34 * (rng() - 0.5) : 0)) / n;
        return (a) => a0(a) * (1 - f) + a1(a) * f;
      });
      for (let k = 0; k < n; k++) band(joints[k], joints[k + 1], size, relief, j && !k ? start : null);
    }
    // The outcrop continues into each shoulder. Jagged ends intrude at
    // different stations, so a driver cannot skirt a whole shelf on the bank.
    for (const side of [-1, 1]) {
      for (let s = lo + 1.2; s < hi - 0.5;) {
        const reach = 0.95 + rng() * 0.77;
        const inner = 2.12 + 0.45 * rng() + 0.13 * sin(s * 0.62);
        const crown = base(s) + camber(s) * side * 2.35 + 0.82 + rng() * 0.65;
        const rock = [
          [inner, -0.4],
          [inner + 0.45, -1.03],
          [3.76, -1.1],
          [4.35, 0.37],
          [3.64, 1.08],
          [inner + 0.18, 0.72],
        ].map(([a, t]) => point(side * a, s + t * reach));
        pieces.push(
          chunk(
            'rib-' + pieces.length,
            rock,
            (x, t) => crown + 0.26 * (t - s) + 0.31 * (side * (x - line(t)) - 2.9),
            rng,
            { tone: Math.floor(rng() * 5), anchor: true },
          ),
        );
        s += 1.7 * reach;
      }
    }
  }
  // The two clay pitches keep their ruts. Each exposed band still has a
  // broken leading edge across the whole road.
  for (const step of beds) {
    const [s, skew] = step;
    if (fields.some(([lo, hi]) => s >= lo && s <= hi)) continue;
    const front = (a) => face(s, skew, a);
    band(front, (a) => front(a) + 1.47, 1.18, 0.18, step);
  }
  return pieces;
}
