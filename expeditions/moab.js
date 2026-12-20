import { SurfaceId as S } from '../src/data/surfaces.ts';
import { ramp, band, bell, bends, bay } from './profile.js';
export const id = 'moab',
  name = 'Moab',
  title = 'Hell’s Revenge',
  destination = 'Sand Flats exit';
export const offTrack = 'Off the marked trail',
  end = 634;
export const stages = [
  {
    stop: 10,
    id: 'fin',
    name: 'Sand Flats',
    hint: 'Follow the yellow arrows up the narrow fin. Line up before the bonnet hides the crest.',
    back: 'Keep the rear wheels on the crown until the nose points down the last ridge',
  },
  {
    stop: 108,
    id: 'abyss',
    name: 'Abyss Overlook',
    hint: 'The bend tightens as the dome drops away. Brake before the crest and watch for sand below.',
    back: 'Climb out of the sand and turn left along the rounded crown',
  },
  {
    stop: 221,
    id: 'hells-gate',
    name: 'Hell’s Gate',
    hint: 'Right drops into the chute. Straddle the groove as the walls close in. Stay left for the high ridge.',
    back: 'Keep right on the ridge or turn left for the steep descent through the Gate',
  },
  {
    stop: 336,
    id: 'black-hole',
    name: 'Black Hole',
    hint: 'Follow the shelf around the cliff. Straighten out before the steep drop onto sand.',
    back: 'Line up on the sand before the ledge. Look for the turn beyond the crest',
  },
  {
    stop: 435,
    id: 'escalator',
    name: 'Escalator',
    hint: 'The left fork climbs three shelves. Change sides between steps to stay out of the crack. The ridge runs right.',
    back: 'Keep left for the ridge. The steps to your right drop into the V',
  },
  {
    stop: 538,
    id: 'tip-over',
    name: 'Tip-Over Challenge',
    hint: 'Right climbs across the tilt. Watch the downhill rear tyre. The left fork climbs a narrow fin.',
    back: 'The left fork leans hard. The right fork runs along the narrow ridge',
  },
];
export const line = bends([
  [24, 48, 5],
  [48, 80, -9],
  [80, 96, 4],
  [120, 145, -9],
  [145, 165, 13],
  [169, 187, 10],
  [187, 207, -7],
  [234, 265, -13],
  [266, 296, 5],
  [304, 324, 7],
  [349, 372, 11],
  [373, 401, -17],
  [403, 422, 10],
  [447, 472, 7],
  [473, 499, -4],
  [501, 526, -11],
  [550, 570, -6],
  [576, 596, 4],
  [597, 622, 11],
]);
const rise = bends([
  [23, 49, 13.2],
  [53, 73, -6.7],
  [73, 92, 8.6],
  [121, 143, -10.9],
  [144, 163, 9.4],
  [164, 186, -10.7],
  [192, 207, 3.5],
  [235, 258, 6.9],
  [273, 298, 6.7],
  [301, 324, -3.2],
  [348, 367, 5.6],
  [373, 399, -14.7],
  [409, 423, 3.4],
  [448, 468, 6.9],
  [471, 505, 7.8],
  [507, 525, -4.7],
  [550, 573, 6.8],
  [577, 596, 5.8],
  [599, 622, -10.5],
]);
export function fork(s) {
  return 11.6 * band(s, 257, 300, 21) - 10.8 * band(s, 466, 504, 18) + 10 * band(s, 567, 595, 17);
}
// The river seen below the overlook stays outside the driving corridor.
export const gorge = (s) => -39 + 6 * Math.sin(0.058 * s) + 4 * Math.sin(0.025 * s);
export const waterAt = () => null;
export function flow(_x, _s, out) {
  out.x = out.z = 0;
  return out;
}
const { sin, cos, abs, max, min } = Math;
export function section(s) {
  const clearing = bay(stages, end, s),
    branch = fork(s),
    centre = line(s),
    level = rise(s);
  const fin =
    band(s, 32, 86, 11) +
    band(s, 132, 172, 10) +
    band(s, 256, 300, 16) +
    band(s, 454, 509, 10) +
    band(s, 566, 597, 11);
  const ledge = band(s, 357, 401, 11),
    sand = band(s, 180, 198) + band(s, 400, 412) + band(s, 0, 19, 3) + band(s, 622, 640);
  const gate = band(s, 255, 301, 13),
    stair = band(s, 464, 504, 12),
    tip = band(s, 565, 596, 11);
  const width = 2.72 + 2.8 * clearing - fin * (0.88 + 0.28 * sin(s * 0.27)) - ledge * 0.91;
  return (a) => {
    const x = a + centre;
    const alt = abs(a - branch) < abs(a),
      u = alt ? a - branch : a,
      d = abs(u);
    const lane = ramp(0, 8, abs(branch)) * (1 - ramp(2.35, 7.65, abs(a - branch)));
    const edge = d - width;
    const rough = sin(1.6 * s + 0.62 * x) + 0.52 * cos(2.17 * x - 1.09 * s) + 0.21 * sin(4.1 * x + 2.7 * s);
    const rut = bell((abs(u + 0.07 * sin(s * 0.6)) - 0.8) * 3.1);
    let y = level;
    if (gate) {
      // The chute sinks well below the bypass and meets it again at the top.
      const g = abs(a - branch + 0.31 * sin(s * 0.47));
      const slot = ramp(267, 293, s);
      const wall = ramp(0.21, 2.8, g * (0.74 + 0.52 * slot)) * (2.3 + 1.18 * slot);
      const cut = 7.85 * band(s, 267, 275, 20);
      y += lane * gate * (-cut + wall * band(s, 270, 287, 8) - 0.32 * bell(g * 2.7) * slot);
    }
    if (stair) {
      const v = a - branch + 0.54 * sin(0.64 * s);
      const lip = (at, skew) => ramp(at - 0.38, at + 0.38, s + skew * v) - ramp(at - 3.2, at + 3.2, s);
      y +=
        lane *
        stair *
        (-4.15 * band(s, 472, 480, 16) +
          band(s, 475, 495, 6) *
            (0.62 * min(abs(v), 3.5) - 0.36 * bell(v * 3) + 0.34 * sin(1.1 * s) * v * bell(v * 0.62)) +
          0.54 * lip(477, 0.66) +
          0.61 * lip(484, -0.56) +
          0.65 * lip(491, 0.48));
    }
    if (tip)
      y +=
        tip *
        lane *
        (band(s, 572, 584, 6) * (0.47 * (a - branch) + 0.18 * sin(s * 0.81 + 2 * x)) -
          0.42 * bell((a - branch + 1.14) * 2.8) * band(s, 578, 585, 2));
    // A convex crown rolls away into sandstone gullies. The inside of
    // Black Hole rises above the track while its outer shoulder falls away.
    const shoulder = max(0, edge);
    const flank = ramp(-0.5, 4, edge) * (2.8 + 1.1 * sin(x * 0.41 + s * 0.11)) + min(1.02 * shoulder, 14);
    const dome = 0.092 * min(6, d * d) * (1 - 0.84 * lane);
    const outer = ramp(3.1, 16, edge);
    const far =
      -14 +
      6.1 * sin(0.067 * s + 0.09 * x) +
      4.2 * cos(x * 0.2 - s * 0.055) +
      4.8 * sin(0.19 * s + 0.053 * x) +
      1.4 * cos(0.52 * x + 0.34 * s);
    const ledgeWall = ledge * (a < 0 ? 1 : -1) * flank;
    const tilt = 0.133 * sin(s * 0.23) * min(2.5, max(-2.5, u));
    const step = band(s, 603, 618, 2) * 0.16 * Math.tanh(4 * sin(s * 1.88 + x * 0.85));
    y +=
      (1 - clearing) *
      (tilt +
        step +
        0.033 * rough -
        0.05 * rut * sand -
        fin * (flank + dome) +
        ledgeWall +
        0.46 * ramp(0, 3, edge) * sin(0.42 * s + 1.23 * x));
    y += (far - y) * outer;
    if (a < -18 && s > 168 && s < 394) {
      const channel = abs(x - gorge(s));
      const cut = band(s, 198, 364, 30) * ramp(18, 26, -a) * (1 - ramp(8, 17, channel));
      y += (-28 + 0.033 * channel * channel - y) * cut;
    }
    return { y, type: sand > 0.42 ? S.Sand : S.Rock, soft: 0.11 * sand, distance: d, edge, ruts: rut, sand };
  };
}
