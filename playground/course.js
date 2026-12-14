import { SurfaceId as S } from '../src/data/surfaces.ts';
import { run } from './sections.js';
const { abs, sin, cos, exp } = Math;
const gauss = (x) => exp(-x * x);
export function ramp(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function line(s) {
  const bend = ramp(12, 27, s) - 1.65 * ramp(27, 43, s) + 0.65 * ramp(43, 53, s);
  return (run.b ? -1 : 1) * (run.kind === 'sand' ? 2.25 : 1.36) * bend;
}
export const width = () =>
  run.kind === 'sand' ? (run.b ? 4.5 : 5.4) : run.kind === 'mud' ? (run.b ? 3.62 : 3.15) : 3.35;
export function rut(x, s) {
  const a = x - line(s) - 0.16 * sin(s * 0.61) - 0.06 * cos(s * 1.77);
  return abs(a) - 0.76 - 0.048 * sin(s * 0.94 + x);
}
export function patch(x, s) {
  const d = abs(x - line(s)),
    u = s + 0.62 * sin(1.43 * x) + 0.39 * cos(2.73 * x + s * 0.4);
  return (
    ramp(11.6, 15, u) *
    (1 - ramp(43, 49, u)) *
    (1 - ramp(width() - 0.57, width() + 0.5, d + 0.28 * cos(s * 1.33 + x) + 0.14 * sin(x * 4 - s * 2)))
  );
}
// The tyre and the road colour use the same shifting edges of the bog.
export function bog(x, s) {
  const dx = x - line(s);
  return (
    1 -
    ramp(
      0.64,
      1.46,
      abs(dx + 0.33 * sin(0.43 * s) + 0.15 * sin(0.87 * s + dx)) + 0.45 * cos(0.65 * s + dx * 0.35),
    )
  );
}
export function materialAt(x, s) {
  const p = patch(x, s);
  if (p < 0.36) return abs(x - line(s)) > width() ? S.Grass : S.Dirt;
  if (run.kind === 'rocks') return S.Gravel;
  if (run.kind === 'sand') return S.Sand;
  return run.b
    ? bog(x, s) > 0.53
      ? S.BlackSoil
      : abs(x - line(s)) > 1.64
        ? S.Clay
        : S.Mud
    : abs(rut(x, s)) < 0.34
      ? S.Mud
      : S.Clay;
}
export function elevation(x, s) {
  const a = x - line(s),
    d = abs(a),
    w = width(),
    p = patch(x, s);
  const ripple =
    0.038 * sin(1.6 * x + s * 0.9) + 0.024 * cos(2.7 * x - s * 1.28) + 0.013 * sin(s * 4.8 + x * 3);
  const soil = 0.53 + ripple - 0.04 * gauss((d - 0.77) * 4);
  const flank =
    ramp(w - 0.65, w + 3.3, d) * (1.52 + 0.66 * sin(s * 0.48 + x * 0.7) + 0.48 * cos(s * 0.74 - x * 1.4)) +
    ramp(w + 1, 39, d) * (9 + 3.6 * sin(x * 0.22 + s * 0.19)) +
    ramp(50, 85, s) * (5 + 3 * cos(0.51 * x + 0.17 * s));
  if (run.kind === 'rocks') {
    const climb = run.b
      ? 0.6 * ramp(17, 30, s) + 0.43 * ramp(34, 45, s)
      : 1.25 * ramp(14, 23, s) + 1.55 * ramp(26, 37, s) + 0.83 * ramp(38, 45, s);
    return (
      soil +
      flank +
      climb +
      p * (0.072 * sin(3 * x + s * 0.8) + 0.025 * sin(9 * x - 3.2 * s) + 0.085 * sin(s * 0.73))
    );
  }
  if (run.kind === 'sand') {
    const dune = run.b
      ? 4.15 * ramp(18, 37, s + 0.84 * sin(x * 0.63)) - 1.7 * ramp(37, 49, s)
      : 0.52 * sin(s * 0.43 + x * 0.82) + 0.4 * cos(s * 0.54 - x * 0.41);
    const hollow = gauss(rut(x, s) * 3.7);
    return (
      0.72 +
      (run.b ? 1 : 0.66) * flank +
      ripple * 0.44 +
      p * (0.042 * sin(1.82 * s + 0.52 * x) + 0.021 * sin(4 * s + 0.8 * x) - 0.071 * hollow) +
      (run.b ? dune : 0.38 * dune * p) +
      ramp(2, w, d) * (0.39 + 0.31 * sin(s * 0.57 - x * 0.41))
    );
  }
  const r = rut(x, s);
  const wall = gauss((abs(r) - 0.41) * 6);
  const lip = run.b ? 0.07 : 0.048;
  const channel = gauss(r * (run.b ? 3.1 : 4.6));
  const gouge = channel * (run.b ? 0.135 : 0.155) * (0.92 + 0.28 * sin(0.94 * s + 1.5 * x));
  const bowls = run.b
    ? 0.254 * bog(x, s) * (0.87 + 0.45 * sin(0.62 * s + 0.44 * x))
    : 0.103 * gauss((s - 23) * 0.32) + 0.094 * gauss((s - 36) * 0.47);
  const exit = (run.b ? 0.39 : 1.2) * ramp(39, 48, s);
  return (
    soil +
    flank +
    exit +
    p *
      (lip * wall -
        gouge -
        bowls +
        0.023 * sin(10 * x + 3.1 * s) * cos(6 * s) +
        0.05 * sin(0.76 * s + x * 1.4) +
        0.013 * sin(s * 11 + x * 17))
  );
}
