import { chunk, stream } from '../crossing/fracture.js';
import { ground, road } from '../crossing/drive.js';
import { beds } from './climb.js';
// The broken edge always follows the tilt of its parent bed. Build in
// road coordinates so the two ends stay embedded even on a tight bend.
// Where a square face starts, in metres from the centre, if not at 0.32. In Split Gully the
// earth bank stands close on the other side, and the '79 trail rig, 2.16 m across its tyres,
// could not pass on any line. This leaves it about 2.55 m.
const trimmed = { 328.5: 0.7 };
export function scarp(strata = beds, resistant = [222.6, 234, 308, 328.5, 365, 381.8], centreLine = road) {
  const out = [],
    rng = stream(491);
  const block = (s, slant, lo, hi, depth, rise, fall, tone, anchor = false) => {
    const mid = (lo + hi) / 2;
    const centre = s + slant * mid;
    const inner = Math.sign(mid) * Math.min(Math.abs(mid), 1.78);
    const top = ground(centreLine(centre) + inner, centre) + rise;
    const dip = 0.06 + rng() * 0.21;
    const cap = (x, t) => top + dip * (t - centre) + fall * (x - centreLine(t) - mid);
    const lip = (a, d) => [centreLine(s + slant * a + d) + a, s + slant * a + d];
    const b = (hi - lo) * 0.19;
    const outline = [
      lip(lo, -depth * 0.25),
      lip(lo + b * rng(), -depth * 0.48),
      lip(hi - b * (0.5 + rng()), -depth * (0.4 + 0.22 * rng())),
      lip(hi, -depth * 0.19),
      lip(hi - b * rng(), depth * 0.39),
      lip(hi - b * 1.6, depth * 0.62),
      lip(lo + b * rng(), depth * 0.37),
    ];
    out.push(chunk('break-' + out.length, outline, cap, rng, { anchor, tone }));
  };
  for (const [s, slant, side, h, len] of strata) {
    const dir = Math.sign(side),
      big = h >= 0.5;
    // Bits of the same outcrop survive either side of the scoured channel.
    function part(a, b, d, t, height, lean = 0, anchor = false) {
      block(
        s + t,
        slant,
        dir > 0 ? a : -b,
        dir > 0 ? b : -a,
        d,
        height,
        lean * dir,
        Math.floor(rng() * 4),
        anchor,
      );
    }
    part(1.83 + 0.42 * rng(), 4.65, 1.6 + 1.6 * rng(), 0.97, 0.42 + 0.37 * rng(), 0.34, true);
    part(2.04, 3.55, 1.53, -0.4, 0.32, 0.42);
    part(1.91, 3.65, 1.58, len * 0.73, 0.29, 0.41);
    if (big) {
      // A few resistant ends still have a square face on the high side.
      if (resistant.includes(s)) part(trimmed[s] ?? 0.32, 2.21, 1.52, 0.61, 0.46, 0.16);
      else part(0.61, 2.21, 1.62, 0.74, 0.236, 0.22);
      part(1.32, 2.33, 1.22, -0.18, 0.29, 0.21);
    } else part(1.05, 2.37, 1.13, 0.42, 0.19, 0.14);
    part(-4.49, -2.22, 1.83, 0.59, 0.27, -0.39);
    part(-2.48, -1.62, 1.35, 0.43, 0.05, -0.12);
    // Thin plates emerge on the worn side. Their broken corners can be
    // climbed separately from the sharp end going into the bank.
    part(-1.35, -0.38, 1.02, 0.94, 0.024, 0.028);
    part(-0.47, 0.31, 1.02, 1.08, 0.04, 0.039);
    part(-1.07, 0.21, 0.82, len * 0.76, 0.013, -0.05);
  }
  return out;
}

// Fallen scales in the wheel channels and in short fans on the downhill
// side. These are small surface details. Solid, tyre-sized pieces use chunk.
export function scree(strata = beds, centreLine = road) {
  const rng = stream(2031),
    chips = [];
  for (const [s, slant, high, , len] of strata) {
    for (let i = 0; i < 74; i++) {
      const fan = i < 42;
      const a = fan
        ? Math.sign(high) * (1.04 + (rng() + rng() - 1) * 1.51)
        : (rng() < 0.5 ? -1 : 1) * (0.52 + 1.8 * rng());
      const t = s + slant * a + (fan ? -0.15 - rng() ** 2 * 1.72 : len * rng());
      chips.push({
        x: centreLine(t) + a,
        z: -t,
        r: 0.017 + 0.099 * rng() ** 3,
        angle: slant + 1.74 * (rng() - 0.5),
        tone: Math.floor(rng() * 6),
      });
    }
  }
  return chips;
}
