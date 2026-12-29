import { SurfaceId as S } from '../src/data/surfaces.ts';
import { noise, ramp, mix, band } from '../flinders/noise.js';
import { grades, half, summit, yard } from './plan.js';
import { offRidge, tracksAt, washAt } from './wash.js';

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

/** How far x, s is outside the bare face. The edge is ragged, with scrub reaching in. */
export const beside = (x, s) =>
  abs(x) -
  half(s) +
  5 * noise(s / 47, x > 0 ? 61 : 72) +
  6 * noise(s / 19, x > 0 ? 3 : 8) +
  2.2 * noise(s / 5.5, x > 0 ? 13 : 28) +
  0.6 * noise(x, s);

const o = {};
/** Height and make-up of the ground. The returned object is reused. */
export function shape(x, s) {
  const side = beside(x, s);
  const near = 1 - ramp(-1.5, 2.5, side);
  let rock = 0,
    loose = 0,
    cut = 0,
    grass = 1,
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
    const w = washAt(x, s);
    y -= face * w.deep;
    // Fresh dirt shows on the sides, and what the water carries settles on the floor and at the foot.
    const open = 1 - ramp(-6, -1.5, side + 2 * noise(x / 3, s / 4 + 33));
    cut = w.side * open;
    // Between the ridges the clay has crumbled, and lies loose. It is a little lower there.
    const off = offRidge(x, s) + 0.5 * noise(x / 2.1, s / 3) + 0.25 * noise(x / 0.7, s / 0.9);
    const crumbled = ramp(0, 1.5, off) * ramp(12, 34, s);
    y -= face * 0.22 * ramp(-0.5, 3.5, off) * ramp(12, 40, s);
    loose = max(w.floor, crumbled) * open;
    const t = tracksAt(x, s);
    const worn = t.rut * (1 - ramp(0.05, 0.3, w.deep));
    y -= face * t.deep * worn;
    rut = worn;
    fine = w.fine || t.near;

    bare = ramp(0.25, 0.7, face + 0.2 * noise(x / 2.6, s / 2.6));
    grass = 1 - bare;
    // Turf thins out in patches from the sides, and holds on in tufts where nobody drives.
    const turf =
      ramp(-15, 0, side) + 0.75 * noise(x / 5.5, s / 8 + 70) + 0.35 * noise(x / 1.9, s / 2.3 + 20) - 0.12;
    grass = max(grass, 0.95 * ramp(0.42, 0.72, turf) * (1 - ramp(0.05, 0.25, w.deep) * open) * (1 - t.used));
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
  rut = max(rut, 0.55 * drive * tracks * (1 - face));
  grass *= 1 - ramp(0.3, 0.7, road);
  const pad = 1 - ramp(9, 17, hypot(0.8 * (x - yard.x), s - yard.s + 3));
  y = mix(y, 0, pad);

  o.y = y;
  o.rock = min(1, max(0, rock));
  // The shared ground mesh has no names of its own for a washout: its cut sides go to the painter as
  // `sand`, and the loose dirt in it as `pebble`.
  o.sand = min(1, cut);
  o.pebble = min(1, loose);
  o.clay = o.mud = 0;
  o.road = min(1, max(0, road, bare * (1 - grass)));
  o.rut = min(1, rut);
  o.middle = o.grass = min(1, max(0, grass));
  o.fine = fine;
  o.face = face;
  o.side = side;
  o.pad = pad;
  return o;
}
/** The tyre's view of the ground: which material it stands on. */
export function material(x, s) {
  const o = shape(x, s);
  if (o.rock > 0.5) return S.Rock;
  // Deep, loose dirt drags at the wheels as sand does. A thin layer only lets them spin.
  if (o.pebble > 0.5) return S.Sand;
  if (o.pebble > 0.2 || o.sand > 0.5) return S.Gravel;
  return o.grass > 0.55 ? S.Grass : S.Dirt;
}
