import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp } from '../playground/course.js';

const { sin, cos, abs, exp, max, min } = Math;
const bell = (x) => exp(-x * x);

export const holes = [
  {
    stop: 10,
    from: 18,
    to: 45,
    name: 'Tea Tree Dip',
    side: -1,
    depth: 0.25,
    hint: 'The left edge is firm. Try the middle with a run-up and keep moving through the brown water.',
  },
  {
    stop: 52,
    from: 62,
    to: 98,
    name: 'The Dogleg',
    side: 1,
    depth: 0.34,
    hint: 'Follow the pale clay on the right round the bend. If you cut across too early, the inside rut catches your front wheels.',
  },
  {
    stop: 104,
    from: 111,
    to: 155,
    name: 'Black Peat',
    side: -1,
    depth: 0.42,
    hint: 'Stay left of the dark water. The bottom drops away halfway through. If you stop making ground, winch from the trees ahead.',
  },
];
export const holeAt = (s) => holes[s < 52 ? 0 : s < 104 ? 1 : 2];
export const line = (s) =>
  2.9 * ramp(22, 44, s) +
  2.7 * ramp(44, 56, s) -
  8.7 * ramp(58, 85, s) +
  2.6 * ramp(85, 103, s) -
  3.8 * ramp(108, 123, s) +
  6.5 * ramp(125, 149, s) -
  1.6 * ramp(150, 166, s);
// The first 158 metres retain the sample's track alignment.
export const bank = (s, dir) => {
  const h = holeAt(s);
  const extra =
    (dir === h.side ? 0.51 : -0.36) * ramp(h.from - 6, h.from + 3, s) * (1 - ramp(h.to - 3, h.to + 5, s));
  return 2.95 + extra + 0.15 * sin(0.4 * s + dir) + 0.09 * sin(1.13 * s - dir);
};
export const rut = (a, s) => abs(abs(a + 0.094 * sin(0.64 * s) + 0.046 * cos(1.3 * s)) - 0.76);
const band = (s, l, r, w) => ramp(l - w, l, s) * (1 - ramp(r, r + w, s));
export function softness(x, s) {
  const a = x - line(s),
    h = holeAt(s);
  const v = abs(a + h.side * 0.42 + 0.23 * sin(s * 0.43)) + 0.11 * cos(2.5 * x + s);
  return band(s, h.from, h.to, 3) * (1 - ramp(0.92, 2.12, v));
}
export function height(x, s) {
  const h = holeAt(s),
    a = x - line(s),
    d = abs(a),
    dir = Math.sign(a),
    verge = d - bank(s, dir);
  const grain =
    sin(x * 2.47 + s * 0.73) * 0.025 + cos(x * 4.1 - s * 1.89) * 0.015 + sin(x * 5.7 + s * 4.44) * 0.009;
  const trench = bell(rut(a, s) * 3.75);
  const twin = bell(rut(a - h.side * 1.61, s) * 4.6);
  const v = abs(a + 0.35 * h.side + 0.13 * sin(s * 0.53)) + 0.09 * sin(s * 1.27 - x);
  const lip = 1 - 0.54 * ramp(0.7, 2.46, v) - 0.46 * ramp(1.95, 3.4, v);
  const y = s + 0.29 * cos(2.6 * a) + 0.08 * sin(6.3 * x - 1.7 * s);
  const wet = band(y, h.from + 2.4, h.to - 3.4, 5.9);
  const pocket = 0.052 * bell((s - 35) / 3) + 0.125 * bell((s - 79) / 4) + 0.165 * bell((s - 135) / 4.3);
  const pad =
    0.38 * bell((s - 9) / 5) +
    0.26 * bell((s - 53) / 5.4) +
    0.18 * bell((s - 104) / 4.1) +
    1.12 * ramp(155, 164, s);
  const path = 0.26 + pad + grain + 0.026 * sin(0.45 * s + x * 0.53) - 0.066 * trench - 0.049 * twin;
  const pool = wet * (0.24 + h.depth + pocket + 0.043 * sin(s * 0.68 + x * 0.74) + 0.035 * trench) * lip;
  const margin = ramp(-0.75, 0.65, verge);
  const berm =
    margin * (0.24 + 0.13 * sin(s * 0.73) + 0.1 * sin(2.81 * x - s * 1.16) + grain * 3) +
    ramp(0, 2.64, verge) * (0.76 + 0.5 * cos(s * 0.29 + x * 0.14) + 0.14 * sin(x * 0.87 + s * 0.77)) +
    ramp(2, 34, verge) * (6 + 2.1 * cos(x * 0.3) + 4.3 * cos(s * 0.1 + x * 0.06));
  return (
    path -
    pool +
    berm +
    0.017 * wet * sin(a * 8.43 + s * 1.42) +
    0.068 * bell((s - 97) / 0.8) * bell(a / 1.7) +
    0.084 * bell((s - 154.6) / 0.84) * bell(a / 2.2)
  );
}
export const waterAt = (x, s) => (abs(x - line(s)) < 3.6 && height(x, s) < 0 ? 0 : null);
export function surface(x, s) {
  const a = x - line(s),
    h = holeAt(s),
    soft = softness(x, s);
  if (abs(a) > bank(s, Math.sign(a))) return S.Grass;
  if (soft > 0.68 && ((s > 73 && s < 80 && a < 0.52) || (s > 128 && s < 140) || (s > 149 && s < 152)))
    return S.BlackSoil;
  if (s > h.to - 3.9 || s < h.from + 1) return S.Gravel;
  if (soft > 0.63 && (s > 51 || (s > 24 && s < 32))) return S.Mud;
  if (soft > 0.28 || waterAt(x, s) != null) return S.Water;
  return abs(a) > 1.1 || (s > h.from - 3 && s < h.to + 3) ? S.Gravel : S.Dirt;
}
