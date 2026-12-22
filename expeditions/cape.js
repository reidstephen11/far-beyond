import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp, band, bell, bends, bay } from './profile.js';

export const id = 'cape',
  name = 'Cape York',
  title = 'Old Telegraph Track',
  destination = 'Nolan’s camp';
export const offTrack = 'Off the Telegraph Track',
  end = 830;
export const stages = [
  {
    stop: 10,
    id: 'bramwell',
    name: 'Bramwell Junction',
    hint: 'Follow the old poles through the sand. Watch the washouts on the bends.',
    back: 'Stay in the sand tracks back to Bramwell Junction',
  },
  {
    stop: 108,
    id: 'palm',
    name: 'Palm Creek',
    hint: 'Brake before the lip. Square up to the ruts on the clay climb while the back wheels are still dropping.',
    back: 'Leave space for the turn in the creek. The last clay step is steep',
  },
  {
    stop: 220,
    id: 'bertie',
    name: 'Bertie Creek',
    hint: 'Follow the rock shelf to the right, then hook left around the dark holes.',
    back: 'Turn right across the shelf and curl left before the deep hole',
  },
  {
    stop: 335,
    id: 'gunshot',
    name: 'Gunshot Creek',
    hint: 'Line up straight before the drop. The narrow mud chute leads to the creek. Take the right fork to go around.',
    back: 'Take the left fork to climb around the drop. The wall is straight ahead',
  },
  {
    stop: 473,
    id: 'canal',
    name: 'Canal Creek',
    hint: 'Turn left in the water. The old climb on the right is washed out.',
    back: 'Follow the bend right in the water before climbing the sand bank',
  },
  {
    stop: 592,
    id: 'cypress',
    name: 'Cypress Creek',
    hint: 'Line up on the timber. Sand has washed out between the logs. Keep your tyres on the timber, clear of the slots.',
    back: 'Keep your tyres on the timber, clear of the slots where the sand has washed out',
  },
  {
    stop: 709,
    id: 'nolans',
    name: 'Nolan’s Brook',
    hint: 'The pale sand curves right through the deep pool. Watch the bow wave and the gap between the trees.',
    back: 'Follow the pale sand to the left. The dark channel has a soft bottom',
  },
];
export const line = bends([
  [22, 50, 9],
  [51, 78, -16],
  [79, 97, 6],
  [120, 142, -7],
  [149, 166, 4],
  [176, 207, 10],
  [232, 254, -9],
  [259, 273, 8],
  [273, 288, -7],
  [297, 322, -8],
  [347, 365, 3],
  [397, 415, 6],
  [421, 458, -12],
  [486, 511, 12],
  [520, 539, -11],
  [544, 580, 14],
  [605, 628, -10],
  [671, 697, 14],
  [721, 747, -5],
  [750, 768, 8],
  [768, 790, -9],
  [796, 817, 5],
]);
// Cypress Creek is a short, narrow gully with loose logs laid along the track
// and sand packed between them. Every log runs from bank to bank. In three
// places the sand has washed out and left a long slot between two logs. Each is
// [from, to] in metres past the near end, then [left, right] of the centre line.
export const bridge = {
  from: 639.5,
  to: 656.5,
  half: 2.15,
  holes: [
    [2.7, 6.3, 0.56, 0.91],
    [8.8, 12.4, -0.91, -0.56],
    [11.2, 14.4, -0.15, 0.15],
  ],
};
// Each crossing has its own bed. Partial visibility at Nolan's matters more than
// a uniform water tint. The white sandbar follows the changing line of the ford.
export const creeks = [
  { s: 155, half: 7, level: -4.2, depth: 0.49, flow: 0.66 },
  { s: 273, half: 14, level: -2.3, depth: 0.24, flow: 0.93 },
  { s: 389, half: 9, level: -5.3, depth: 0.61, flow: 0.42 },
  { s: 525, half: 13, level: -2.8, depth: 0.7, flow: 1.15 },
  // The forest was laid out around a wider creek here. Keep that outline for its
  // spacing, so no tree or winch point further along the track moves.
  {
    s: 648,
    half: 5,
    level: -2.7,
    depth: 0.75,
    flow: 0.4,
    forest: { half: 10, level: -2.4, depth: 1.6, wide: true },
  },
  { s: 769, half: 20, level: -1.9, depth: 0.56, flow: 0.78 },
];
export function nearest(s) {
  return creeks.find((c) => Math.abs(s - c.s) < 48);
}
export const waterAt = (_x, s) => {
  const c = nearest(s);
  return c && Math.abs(s - c.s) < c.half + 7 ? c.level : null;
};
export function flow(_x, s, out) {
  out.x = -(nearest(s)?.flow ?? 0);
  out.z = 0.09 * Math.sin(s) * out.x;
  return out;
}
export const fork = (s) => 11.8 * band(s, 370, 417, 21);
const { sin, cos, abs, min, max } = Math;
// The straight entry cuts through the near bank. Roll the bottom of the
// face into a flooded wheel track, then open the walls at the creek.
function gunshot(s, a, y, level, ruts, wav) {
  const blend = band(s, 376, 385, 3) * (1 - ramp(2.4, 5, abs(a)));
  if (!blend) return y;
  const lip = 1 - ramp(374.5, 379.5, s);
  const face = 1 - ramp(376.9, 379.5, s);
  const foot = 1 - ramp(377.9, 380.7, s);
  const floor =
    level -
    0.09 +
    1.81 * lip +
    2.05 * face +
    foot -
    0.22 * ramp(380, 387, s) -
    (0.06 + 0.13 * lip) * ruts +
    0.022 * wav;
  const mouth = ramp(383.5, 388, s);
  const width = 1.26 + 0.08 * sin(1.7 * s + a) + 0.045 * wav + 1.8 * mouth;
  const wall = ramp(width, width + 0.65, abs(a));
  const rim = 0.38 - 0.23 * (s - 377) + 0.22 * wav + 0.19 * sin(4 * a + s);
  const cut = floor + wall * max(0, rim - floor);
  return y + (cut - y) * blend;
}

export function section(s, planting = false) {
  const creek = nearest(s),
    c = planting && creek?.forest ? { ...creek, ...creek.forest } : creek,
    t = c ? s - c.s : 0,
    along = c ? abs(t) - c.half : 90;
  const clearing = bay(stages, end, s),
    branch = fork(s),
    centre = line(s);
  const churn = band(s, 137, 176) + band(s, 365, 412) + band(s, 538, 557);
  const plain = (c?.s === 648 ? 0 : 1 - clearing) * (0.37 * sin(s * 0.14) + 0.17 * cos(s * 0.36));
  const width =
    2.03 + 0.24 * sin(0.18 * s) + 3.25 * clearing + 1.4 * band(s, 252, 294) + 1.2 * band(s, 745, 792);
  return (a) => {
    const x = a + centre,
      u = abs(a - branch) < abs(a) ? a - branch : a,
      d = abs(u),
      edge = d - width;
    // The creek winds back into the forest beyond the driving corridor.
    const bend = ramp(14, 42, d);
    const reach =
      4.1 + (1 - bend) * (1.84 * sin(x * 0.31) + 1.52 * cos(0.57 * x + t * 0.16) + 0.84 * sin(x * 0.76));
    const bed =
      along + ramp(6, 24, d) * reach + (c ? bend * (c.half + 3 + 2.6 * sin(0.14 * x + t * 0.17)) : 0);
    // Low, sandy margins on the bends beyond the track. Keep the cut
    // banks and the approaches to both Gunshot lines at full height.
    const flat = ramp(2.8, 10, edge) * (1 - ramp(2, 14, bed));
    const side = ramp(1.25, 3.15, abs(a - branch)) * ramp(0, 9, branch);
    const main = branch > 0 ? ramp(-2, 2, branch / 2 - a) : 1;
    const ruts = bell((abs(u + 0.14 * sin(s * 0.84)) - 0.81) * 3.5);
    const wav = sin(2.1 * x + s * 0.67) + 0.6 * cos(0.8 * x - 1.42 * s) + 0.32 * sin(5.73 * x + 3.1 * s);
    let floor = plain,
      depth = c?.depth ?? 0,
      bank = 0;
    if (c) {
      const cut = bed + min(1.6, abs(a) * 0.22) * sin(x * 0.59 + s * 0.12);
      let grade = ramp(-1.2, 12, cut);
      if (c.s === 155) {
        grade = t < 0 ? ramp(-1.8, 7.6, cut) : ramp(-0.6, 11.1, cut);
        grade += 0.065 * band(s, 167, 169, 0.73) * sin(2 * x + 0.3 * s);
      }
      if (c.s === 273) {
        depth +=
          1.08 * bell((a + 2.45) / 1.53) * bell((t + 3) / 3.4) +
          0.93 * bell((a - 2.12) / 1.23) * bell((t - 6) / 2.8);
        depth += 0.09 * sin(x * 1.3 - s * 0.2) + 0.07 * cos(1.32 * s);
      }
      if (c.s === 389) {
        // The straight clay chute has a short, steep face, about 62° at its worst. The second
        // line skirts the top of the incision before descending over ruts.
        const bypass = ramp(-3, 18, bed);
        const drop = 0.48 * ramp(-1.5, 7.4, bed) + 0.52 * ramp(1.1, 2.16, bed);
        grade = t < 0 ? bypass + (drop - bypass) * main : ramp(-2, 12, cut);
        bank = side * band(s, 370, 382, 4) * ramp(1.29, 2.26, abs(a)) * (1.65 + 0.21 * wav);
        // Mud flats at the foot of the chute, cut away where the channel
        // swings towards the bypass. Leave the drop and the deep bed intact.
        const stream = abs(t + 1.38 + 1.18 * sin(0.52 * x) + 0.22 * wav);
        const mud = ramp(1.8, 5.25, stream) * (1 - ramp(0, 0.19, grade));
        bank += mud * (0.94 + 0.11 * wav + 0.16 * sin(0.57 * x + 0.91 * t) - 0.19 * ruts);
      }
      if (c.s === 525) {
        depth += 0.54 * ramp(1, 4, a) * band(s, 521, 540);
        grade = t > 0 ? ramp(-2, 10, cut) : ramp(-1, 13, cut);
      }
      if (c.s === 648) {
        grade = c.wide ? ramp(-1.6, 2.94 + 7 * flat, bed) : ramp(-0.6, 1.25 + 4 * flat, bed);
        if (!c.wide) {
          // Sand has drifted up over the ends of the logs, and the track cuts
          // down through low, crumbling banks on both sides.
          bank += 0.06 * band(bed, 1.6, 4, 1) * (1 - ramp(2, 3.2, d));
          bank += (1 - flat) * ramp(0.5, 1.5, edge) * band(bed, 4.5, 15, 3) * (0.95 + 0.3 * wav);
        }
      }
      if (c.s === 769) depth += 0.92 * ramp(1.08, 3.58, abs(a)) + 0.42 * bell((a + 5) * 0.43) * bell(t / 7);
      floor = (c.level - depth) * (1 - grade) + plain * grade;
      if (c.s !== 648)
        bank += (1 - flat) * ramp(-0.2, 2.65, edge) * band(bed, 1, 13, 4) * (1.65 + 0.26 * wav);
    }
    const dry = ramp(-1, 2, bed),
      shoulders = ramp(0.1, 3.6, edge);
    const groove = (0.055 + churn * (0.22 + 0.11 * sin(s * 1.1 + u * 1.4))) * ruts * dry;
    const wash =
      band(s, 65, 77) * 0.39 * bell(2.1 * (u + 0.89 * sin(s * 0.55))) +
      band(s, 539, 550) * 0.64 * bell((a - 2.05 + 0.48 * sin(s * 0.95)) * 1.7);
    const relief =
      shoulders *
        dry *
        (1.08 + 0.59 * sin(s * 0.16 + x * 0.52) + 0.38 * cos(x * 0.63 - s * 0.27) + 0.18 * wav) +
      dry * ramp(3, 18, edge) * (2.7 + 2.2 * cos(x * 0.21 + s * 0.12));
    // The ends of the logs lie level across the track.
    const even = c?.s === 648 ? 1 - band(abs(t), 0, 10.5, 2.5) * (1 - ramp(2.4, 3.4, d)) : 1;
    let y =
      floor +
      bank +
      relief * (1 - 0.91 * flat) +
      even *
        (1 - clearing) *
        (0.038 * wav +
          0.022 * sin(4.1 * s) +
          0.078 * u * min(1, 3 / max(1, d)) * cos(s * 0.26) * dry -
          groove -
          wash);
    if (c?.s === 389 && t < 0) y = gunshot(s, a, y, c.level, ruts, wav);
    const wet = c && y < c.level && bed < 7;
    const type = wet
      ? c.s === 273
        ? S.Rock
        : (c.s === 769 && abs(a) > 1.65) || c.s === 389
          ? S.SoftBed
          : S.Water
      : edge > 0.65
        ? S.Grass
        : churn > 0.3
          ? S.Clay
          : S.Sand;
    return {
      y,
      type,
      soft: wet ? (type === S.SoftBed ? 0.92 : 0.14) : min(1, 0.11 + churn * 0.43 + groove),
      distance: d,
      edge,
      ruts,
      wet,
      bed,
    };
  };
}
