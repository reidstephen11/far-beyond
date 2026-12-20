import { expedition } from '../expeditions/route.js';
import * as spur from '../coffs/route.js';
const { coffs } = spur;
import * as island from '../fraser/route.js';
const { fraser } = island;
import * as bogland from '../tasmania/route.js';
const { tas } = bogland;
import {
  glass,
  last,
  branch,
  offset,
  line as glassLine,
  height as glassHeight,
  bog,
} from '../glasshouse/route.js';
import { ridge, end as ridgeEnd, bend, highland, wet } from '../ridge/route.js';
import { training, centre, end, height, ford, soft } from '../training/route.js';
import { run } from '../playground/sections.js';
import { line, elevation, patch } from '../playground/course.js';
// Positions in metres. s is distance north, x east. Positive headings turn right.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const { sin, cos, abs, exp } = Math;
// These single routes share stage names, practice starts and ground sampling.
// Glasshouse has separate branches but uses the same recovery equipment.
export const staged = expedition || (coffs ? spur : fraser ? island : tas ? bogland : null);
export const recoveryTools = !!staged || glass;
export const finish = staged ? staged.end : glass ? last : ridge ? ridgeEnd : training ? end : run ? 50 : 76;
export const start = 10;
export function road(s) {
  if (staged) return staged.line(s);
  if (glass) return glassLine(s);
  if (training) return centre(s);
  if (run) return line(s);
  const entry = -3.85 + 2.3 * smooth(7, 17, s) + 3.48 * smooth(18, 29, s);
  const ramp = 4.35 - 5.95 * smooth(56, 71, s) + 1.85 * smooth(71, 81, s);
  return entry + (ramp - entry) * smooth(30, 56, s) + (ridge ? bend(s) : 0);
}
export const river = (x, s) =>
  fraser
    ? island.channel(x, s, island.nearest(s))
    : expedition || coffs || glass || tas
      ? 100
      : training
        ? ford(x, s)
        : run
          ? 100
          : s - 43 - 1.4 * sin(x * 0.28) - 0.09 * x;
// The upstream tip of the fan curls back across the channel.
export const bar = (s) => 2.55 + 3.45 * smooth(29, 40, s) - 2.35 * smooth(40, 52, s);
export function ground(x, s) {
  if (staged) return staged.height(x, s);
  if (glass) return glassHeight(x, s);
  if (training) return height(x, s);
  if (run) return elevation(x, s);
  const d = abs(river(x, s)),
    off = abs(x - road(s));
  if (ridge && s >= 80) return highland(x, s, x - road(s));
  const bank = smooth(8.7, 16.7, d);
  const undulation =
    sin(x * 0.86 + s * 0.37) * 0.038 + sin(x * 1.47 - s * 0.75) * 0.025 + cos(s * 3.6 + x * 0.7) * 0.012;
  const ditch = exp(-(((off - 0.73) * 4) ** 2));
  const edge = abs(x - bar(s) + 0.13 * sin(s * 1.7));
  const scour = smooth(1.12, 3.55, edge);
  const shoal = 0.21 * exp(-(((s - 37) / 3.9) ** 2)) + 0.14 * exp(-(((s - 50) / 2.4) ** 2));
  const bed = -0.39 + shoal - (0.79 + 0.1 * cos(x)) * scour + 0.61 * smooth(5.3, 12, d);
  const red = smooth(54, 62, s) * 1.06 + smooth(61, 73, s) * 1.65;
  const flank =
    smooth(2.15, 6.4, off) * (1.35 + 1.02 * sin(x * 0.43 + s * 0.16) + 0.38 * sin(x * 1.3 + s * 0.72));
  const bluff =
    1.7 * exp(-(((s - 23) / 6) ** 2)) * smooth(1.9, 4.7, x - road(s)) +
    1.5 * exp(-(((s - 61) / 6.5) ** 2)) * smooth(1.8, 4.8, off);
  const land =
    0.54 +
    0.085 * (d - 14) +
    0.22 * sin(s * 0.24 + x * 0.06) +
    0.13 * sin(s * 0.55) -
    ditch * 0.067 +
    flank +
    bluff +
    red +
    smooth(9, 47, off) * (6 + 3.4 * sin(x * 0.14 + s * 0.15));
  const exit = smooth(51.8, 59, s) * (1 - smooth(60, 64, s));
  const ramp = 0.12 + 1.27 * smooth(54, 60, s) + 0.14 * sin(x * 1.3 + s * 0.72) + flank * 0.43;
  const earth = bed * (1 - bank) + land * bank;
  const low = earth * (1 - exit) + exit * ramp + undulation * (1 + smooth(2, 7, off));
  if (ridge && s > 73) {
    const k = smooth(73, 80, s);
    return low * (1 - k) + highland(x, s, x - road(s)) * k;
  }
  return low;
}
export function softness(x, s) {
  if (staged) return staged.softness(x, s);
  if (glass) return bog(offset(x, s), s, branch(x, s));
  if (ridge && s > 80) return wet(s);
  if (training) return soft(x, s);
  if (run) return patch(x, s);
  return (
    (0.12 + 0.88 * smooth(1.3, 4, abs(x - bar(s)))) * (1 - smooth(7, 15, abs(river(x, s)))) +
    0.52 * smooth(1.8, 3.6, abs(x - road(s))) * smooth(13, 19, abs(river(x, s)))
  );
}
