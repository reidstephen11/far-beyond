import { SurfaceId as S } from '../src/data/surfaces.ts';
import { noise, ramp, mix, band } from '../flinders/noise.js';
import { grades, half, rows, ruts, seam, summit, yard } from './plan.js';

const { abs, sin, min, max, hypot, exp } = Math;

/** Height of the bare slope, worked out once every quarter of a metre from its grades. */
const STEP = 0.25,
  FROM = grades[0][0];
const profile = [0];
for (let s = FROM + STEP; s <= grades.at(-1)[0]; s += STEP) {
  const i = grades.findIndex(([at]) => at >= s),
    [a, ga] = grades[i - 1],
    [b, gb] = grades[i];
  profile.push(profile.at(-1) + STEP * mix(ga, gb, (s - STEP / 2 - a) / (b - a)));
}
export function rise(s) {
  const t = max(0, min(profile.length - 1.001, (s - FROM) / STEP)),
    i = t | 0;
  return mix(profile[i], profile[i + 1], t - i);
}
/** The top of the hill, in metres above the yard. */
export const top = rise(summit);

/** Distance from the middle of the hill, for the shadow, the shade and the edge of the drive. */
export const out = (x, s) => hypot(x, 0.66 * (s - 66));

/** Where a rut runs at this distance up the hill, and how far it crosses for each metre climbed. */
const spot = { x: 0, lean: 0, s: 0, wide: 0 };
export function rutAt(r, s) {
  const p = r.path;
  let i = 1;
  while (i < p.length - 1 && s > p[i][1]) i++;
  const [xa, sa] = p[i - 1],
    [xb, sb] = p[i],
    t = min(1, max(0, (s - sa) / (sb - sa)));
  spot.x = mix(xa, xb, ramp(0, 1, t)) + 1.1 * noise(s / 11, xa + 3);
  spot.lean = ((xb - xa) / (sb - sa)) * 6 * t * (1 - t);
  return spot;
}
/** The middle of a firm way through a row, `up` metres above the row's lower edge. */
export const wayAt = (w, up, long) => w.x + w.drift * (up / long - 0.5) + 0.7 * noise(up / 6, w.x);
/** Where the wet seam crosses, and half its width. */
export function seamAt(x) {
  let wide = seam.wide * (1 + 0.4 * noise(x / 6, 31));
  for (const [at, reach] of seam.fords) wide *= mix(0.18, 1, ramp(reach * 0.6, reach * 1.7, abs(x - at)));
  spot.s = seam.s + seam.lean * x + 3.5 * noise(x / 15, 44);
  spot.wide = wide;
  return spot;
}
/** How far x, s is outside the bare face. The edge is ragged, with scrub reaching in. */
export const beside = (x, s) =>
  abs(x) -
  half(s) +
  6 * noise(s / 19, x > 0 ? 3 : 8) +
  2.2 * noise(s / 5.5, x > 0 ? 13 : 28) +
  0.6 * noise(x, s);

const o = {};
/** Height and make-up of the ground. The returned object is reused. */
export function shape(x, s) {
  const side = beside(x, s);
  const near = 1 - ramp(-1.5, 2.5, side);
  let rock = 0,
    pebble = 0,
    clay = 0,
    grass = 1,
    sand = 0,
    mud = 0,
    rut = 0,
    bare = 0,
    fine = false;

  // The hill is the open end of a long wooded range. The country behind the yard is a wide valley.
  const across = exp(-((max(0, abs(x) - 45) / 210) ** 2));
  const back = 1 - 0.55 * ramp(summit + 5, 480, s);
  let y = rise(s) * mix(0.42 + 0.16 * noise(x / 95, 4), 1, across) * back;
  const wild = ramp(4, 40, side) * ramp(-20, 60, s) + ramp(summit + 8, summit + 60, s);
  y += min(1, wild) * (7 * noise(x / 58, s / 58) + 3 * noise(x / 23, s / 23));
  const far = hypot(x, s - 20);
  y += 62 * ramp(300, 620, far) * (0.62 + 0.55 * noise(x / 150, s / 150)) * (1 - ramp(20, 160, s) * across);
  const flat = 1 - ramp(-6, 14, s);
  y +=
    flat *
    (0.5 * noise(x / 44, s / 44) * ramp(26, 70, hypot(x, 0.6 * (s + 60))) + 0.05 * noise(x / 6, s / 6));
  // Steep wooded sides close the face in.
  y +=
    ramp(-1, 17, side) *
    ramp(4, 60, s) *
    (1 - ramp(summit - 24, summit + 10, s)) *
    (5.5 + 5 * noise(s / 24, x > 0 ? 2 : 6));

  const face =
    near *
    ramp(3, 11, s + 5 * noise(x / 8, 2) + 1.5 * noise(x / 2.5, s / 2.5)) *
    (1 - ramp(summit - 8, summit - 1, s));
  if (face > 0) {
    // Long, gentle swells. Nothing sharp enough to lift a wheel at speed.
    y += face * (0.42 * noise(x / 13, s / 30) + 0.1 * noise(x / 6 + 9, s / 15));
    // Firm ground is packed dirt or hard orange clay.
    clay = ramp(-0.1, 0.14, noise(x / 11 + 50, s / 21) + 0.35 * noise(x / 4, s / 7 + 50));

    let chop = 0;
    const waver = 3.4 * noise(x / 7, s / 11 + 15) + 0.6 * noise(x / 1.8, s / 1.8),
      sway = 1.5 * noise(x / 9 + 30, s / 7) + 0.5 * noise(x / 1.4, s / 1.4);
    for (const row of rows) {
      const up = s - row.s - row.lean * x - 4 * noise(x / 13, row.s) - waver;
      if (up < -3 || up > row.long + 4) continue;
      let gap = 99,
        left = 0;
      for (const w of row.ways) {
        const d = x - wayAt(w, up, row.long) + sway;
        if (d > 0) left++;
        gap = min(gap, abs(d) - w.half);
      }
      // Patches are rounded off at both ends, and blend into the firm ground.
      const end = 1 - ((2 * up) / row.long - 1) ** 2,
        on = ramp(-0.9, 1.4, gap - 0.7 * (1 - ramp(0, 0.75, end))) * ramp(-0.16, 0.16, end);
      if (on <= 0) continue;
      const kind = row.patches[left];
      clay *= 1 - on;
      if (kind === 'sand') sand = max(sand, on);
      else if (kind === 'loose') pebble = max(pebble, on);
      else chop = max(chop, on);
    }
    // Flat sheets of bare rock lie level with the dirt. They hold best.
    const sheet = ramp(0.34, 0.46, noise(x / 8 + 4, s / 12) + 0.25 * noise(x / 2.6, s / 2.6 + 7));
    rock = sheet * (1 - max(sand, pebble, chop));
    clay *= 1 - rock;
    if (chop > 0) {
      y += face * chop * (0.085 * noise(x / 1.9, s / 1.5) + 0.04 * noise(x / 0.9, s / 0.8 + 5));
      rut = 0.45 * chop;
      fine = true;
    }
    if (sand > 0) y += face * sand * (0.05 + 0.035 * noise(x / 2.2 + 3, s / 1.7));

    for (const r of ruts) {
      const from = r.path[0][1],
        to = r.path.at(-1)[1];
      if (s < from - 5 || s > to + 5) continue;
      rutAt(r, s);
      const d = abs(x - spot.x + 0.08 * noise(x / 0.8, s / 1.2)) / hypot(1, spot.lean),
        size = r.wide * (1 + 0.3 * noise(s / 9, from));
      if (d < size + 1.6) fine = true;
      if (d > size * 1.6) continue;
      const deep = r.deep * band(s, from, to, 5) * (0.75 + 0.5 * noise(s / 13, from + 17)),
        cut = 1 - ramp(0.25, 1.35, d / size);
      y -= face * deep * cut;
      rut = max(rut, cut * min(1, 4 * deep));
      rock *= 1 - cut;
      clay = max(clay, 0.8 * cut * (1 - sand) * (1 - pebble));
    }
    seamAt(x);
    const wet = 1 - ramp(0.55, 1.25, (abs(s - spot.s) + 0.35 * noise(x / 1.3, s / 1.3)) / spot.wide);
    if (wet > 0) {
      y -= face * 0.13 * wet;
      mud = wet;
      rock *= 1 - wet;
      sand *= 1 - wet;
      pebble *= 1 - wet;
      clay = max(clay, wet);
      fine = true;
    }
    bare = ramp(0.25, 0.7, face + 0.2 * noise(x / 2.6, s / 2.6));
    grass = 1 - bare;
    // Tussocks hold on where nobody drives.
    grass = max(grass, 0.9 * ramp(-5, -1, side) * (1 - max(rock, pebble, sand, mud)));
  }
  // Rock shows through the steep sides.
  const crag =
    ramp(3, 7, side) * (1 - ramp(11, 17, side)) * ramp(14, 40, s) * (1 - ramp(summit - 6, summit + 4, s));
  if (crag > 0) {
    y += crag * (0.9 * noise(x / 4.2, s / 4.2) + 0.4 * noise(x / 1.7, s / 1.7));
    rock = max(rock, crag * ramp(-0.15, 0.2, noise(x / 5, s / 5 + 9)));
  }

  // Everyone fans out across the run-up. The yard itself is level.
  const lane =
    1 - ramp(5 + 0.13 * max(0, s + 82), 9 + 0.2 * max(0, s + 82), abs(x) + 1.6 * noise(x / 5, s / 9));
  const drive = lane * band(s, -104, 9, 5);
  const tracks = 0.5 + 0.5 * sin(2.9 * x + 5 * noise(s / 27, 6) + 5 * noise(x / 9, s / 34));
  const road = drive * (0.55 + 0.45 * tracks) * ramp(-0.62, 0.1, noise(x / 7, s / 16) + 0.35);
  y -= 0.035 * drive * tracks;
  rut = max(rut, 0.55 * drive * tracks, 0.5 * face * tracks * lane * (1 - ramp(50, 190, s)));
  grass *= 1 - ramp(0.3, 0.7, road);
  const pad = 1 - ramp(9, 17, hypot(0.8 * (x - yard.x), s - yard.s + 3));
  y = mix(y, 0, pad);

  o.y = y;
  o.rock = min(1, max(0, rock));
  o.sand = min(1, max(0, sand));
  o.pebble = min(1, max(0, pebble));
  o.clay = min(1, max(0, clay));
  o.road = min(1, max(0, road, bare * (1 - grass)));
  o.rut = min(1, rut);
  o.mud = min(1, mud);
  o.middle = o.grass = min(1, max(0, grass));
  o.soft = min(1, 0.6 * mud + 0.1 * sand);
  o.fine = fine;
  o.face = face;
  o.side = side;
  o.pad = pad;
  return o;
}
/** The tyre's view of the ground: which material it stands on. */
export function material(x, s) {
  const o = shape(x, s);
  if (o.mud > 0.5) return S.Mud;
  if (o.rock > 0.5) return S.Rock;
  if (o.sand > 0.5) return S.Sand;
  if (o.pebble > 0.5) return S.Gravel;
  if (o.clay > 0.5) return S.Clay;
  return o.grass > 0.55 ? S.Grass : S.Dirt;
}
export const softnessAt = (x, s) => shape(x, s).soft;
