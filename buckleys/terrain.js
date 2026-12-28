import { SurfaceId as S } from '../src/data/surfaces.ts';
import { noise, ramp, mix, band } from '../flinders/noise.js';
import { grades, gullies, half, holes, ledges, summit, yard } from './plan.js';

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
export const out = (x, s) => hypot(x, 0.8 * (s - 30));

/** Where ledge `l` crosses, x metres right of the middle. */
export const ledgeAt = (l, x) =>
  l.s +
  l.lean * x +
  4.6 * noise(x / 17, l.s) +
  1.3 * noise(x / 5.3, l.s + 5) +
  0.45 * noise(x / 1.9, l.s) +
  0.14 * noise(x / 0.7, l.s);
/** Where a gully runs at this distance up the hill, and how far it crosses for each metre climbed. */
const spot = { x: 0, lean: 0 };
export function gullyAt(g, s) {
  const p = g.path;
  let i = 1;
  while (i < p.length - 1 && s > p[i][1]) i++;
  const [xa, sa] = p[i - 1],
    [xb, sb] = p[i],
    t = min(1, max(0, (s - sa) / (sb - sa)));
  spot.x = xa + (xb - xa) * t * t * (3 - 2 * t) + 1.5 * noise(s / 7.5, xa + 3) + 0.4 * noise(s / 2.4, xa);
  spot.lean = ((xb - xa) / (sb - sa)) * 6 * t * (1 - t);
  return spot;
}
/** How far x, s is outside the bare face. The edge is ragged, with scrub reaching in. */
export const beside = (x, s) =>
  abs(x) -
  half(s) +
  6.5 * noise(s / 19, x > 0 ? 3 : 8) +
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
    rut = 0,
    bare = 0;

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
    // Broad ribs and hollows, then lumps the size of a wheel.
    y +=
      face *
      (0.62 * noise(x / 7.6, s / 15) + 0.24 * noise(x / 3.1 + 9, s / 4.4) + 0.05 * noise(x / 1.1, s / 1.1));
    // Beds of rock come to the surface. Loose stone gathers below them.
    const bed = noise(x / 11 + 4, s / 8.5) + 0.45 * noise(x / 4.2, s / 4.2 + 7);
    const slab = ramp(0.16, 0.36, bed),
      loose = ramp(0.14, 0.34, noise(x / 9.5 + 20, s / 13) + 0.4 * noise(x / 3.6, s / 3.6 + 40));
    rock = slab;
    pebble = loose * (1 - slab);
    clay = ramp(-0.12, 0.12, noise(x / 13 + 50, s / 13)) * (1 - pebble) * (1 - slab);
    y += face * 0.11 * slab * noise(x / 1.7, s / 0.9);

    for (const g of gullies) {
      const from = g.path[0][1],
        to = g.path.at(-1)[1],
        seed = g.path[0][0] + to;
      if (s < from - 4 || s > to + 4) continue;
      gullyAt(g, s);
      const d = abs(x - spot.x + 0.25 * noise(x / 0.9, s / 0.9)) / hypot(1, spot.lean),
        size = g.wide * (1 + 0.45 * noise(s / 6, seed + 9));
      if (d > size * 2.6) continue;
      const deep =
        g.deep *
        band(s, from - 1, to, 5) *
        (0.62 + 0.7 * noise(s / 9.5, seed + 17) + 0.25 * noise(s / 2.6, seed));
      if (deep <= 0) continue;
      const cut = 1 - ramp(0.3, 1.25, d / size);
      y -= face * deep * cut;
      // Clay walls, with stones washed into the bottom.
      const wall = 1 - ramp(1.1, 2, d / size);
      clay = max(clay * (1 - wall), wall * 0.95);
      rock *= 1 - 0.9 * wall;
      pebble *= 1 - wall;
      if (d < size * 0.42 && noise(s / 4, seed + 31) > 0.05) pebble = max(pebble, 0.9 * cut);
      rut = max(rut, cut * min(1, deep * 1.6));
    }
    for (const l of ledges) {
      if (s < l.s - 16 || s > l.s + 18) continue;
      const at = ledgeAt(l, x),
        from = s - at;
      if (from < -9 || from > 11) continue;
      let open = 0,
        way = null;
      for (const w of l.ways) {
        // Fans of loose stone spread as they come down. The others are worn wider in the middle.
        const wide =
          w.half * (w.kind === 'scree' ? 0.85 - 0.09 * min(0, from) : 1) * (1 + 0.3 * noise(s / 3, w.x));
        const k =
          1 -
          ramp(
            wide * 0.8,
            wide * 1.4,
            abs(x - w.x + 0.9 * noise(s / 3.4, w.x) + 0.3 * noise(x / 0.9, s / 0.9)),
          );
        if (k > open) {
          open = k;
          way = w;
        }
      }
      // A ledge comes and goes along its length. Where it nearly fades out, there is usually a hole or a gully instead.
      const high =
        l.high * (0.2 + 1.15 * ramp(-0.5, 0.15, noise(x / 6.5, l.s + 11)) + 0.25 * noise(x / 2.1, l.s));
      const thick = 0.18 + 0.34 * ramp(-0.1, 0.4, noise(x / 3.7, l.s + 21));
      const wall = ramp(-thick, thick, from);
      let climb = wall;
      if (open) {
        const t = min(1, max(0, (from + way.run) / way.run));
        const smooth =
          way.kind === 'steps' ? (ramp(0.02, 0.12, t) + ramp(0.42, 0.52, t) + ramp(0.86, 0.96, t)) / 3 : t;
        climb = mix(wall, smooth, open);
        const on =
          ramp(0.15, 0.6, open) * band(from + 0.9 * noise(x / 1.3, s / 1.3), -way.run - 0.6, 0.8, 0.8);
        // What each way up is made of is there to be seen before you commit to it.
        rock = mix(rock, way.kind === 'slab' || way.kind === 'steps' ? 1 : 0, on);
        pebble = mix(pebble, way.kind === 'scree' ? 1 : 0, on);
        clay = mix(clay, way.kind === 'wash' ? 1 : 0, on);
        if (way.kind === 'wash') {
          const worn = (1 - ramp(0.2, 0.75, abs(x - w0(way, s)))) * on;
          y -= 0.42 * worn;
          rut = max(rut, worn);
        }
        if (way.kind === 'scree') y += 0.05 * on * noise(x / 0.6, s / 0.6);
      }
      // Ground eases off above each ledge.
      y += face * high * (climb - ramp(0.6, 10.6, from));
      const lip =
        (1 - open) * band(from + 0.5 * noise(x / 1.6, s / 1.6), -0.6, 0.3, 0.5) * ramp(0.12, 0.4, high);
      rock = max(rock, lip);
      pebble *= 1 - lip;
      clay *= 1 - lip;
      // Broken stone lies under the lip.
      const rubble = (1 - open) * band(from, -2.4, -0.7, 0.9) * ramp(-0.2, 0.2, noise(x / 2.7, l.s + 3));
      pebble = max(pebble, 0.85 * rubble);
    }
    for (const [hx, hs, r, deep] of holes) {
      if (abs(x - hx) > 3 || abs(s - hs) > 4) continue;
      const d = hypot(x - hx, 0.68 * (s - hs)) / r + 0.35 * noise(x / 0.9 + hx, s / 0.9);
      y -= face * deep * (1 - ramp(0.2, 1.3, d));
    }
    bare = ramp(0.25, 0.7, face + 0.2 * noise(x / 2.6, s / 2.6));
    grass = 1 - bare;
    // Tussocks hold on where nobody drives.
    grass = max(grass, 0.9 * ramp(0.32, 0.5, noise(x / 5.2 + 70, s / 5.2)) * (1 - max(rock, clay, pebble)));
  }
  // Rock shows through the steep sides.
  const crag =
    ramp(0.5, 3, side) * (1 - ramp(9, 15, side)) * ramp(14, 40, s) * (1 - ramp(summit - 6, summit + 4, s));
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
  rut = max(rut, 0.55 * drive * tracks);
  grass *= 1 - ramp(0.3, 0.7, road);
  const pad = 1 - ramp(9, 17, hypot(0.8 * (x - yard.x), s - yard.s + 3));
  y = mix(y, 0, pad);

  o.y = y;
  o.rock = min(1, max(0, rock));
  o.sand = 0;
  o.pebble = min(1, max(0, pebble));
  o.clay = min(1, max(0, clay));
  o.road = min(1, max(0, road, bare * (1 - grass)));
  o.rut = min(1, rut);
  o.mud = 0;
  o.middle = o.grass = min(1, max(0, grass));
  o.face = face;
  o.side = side;
  o.pad = pad;
  return o;
}
/** The middle of the rut in a clay chute. */
const w0 = (way, s) => way.x + 0.3 * noise(s / 2.6, way.x + 2);

/** The tyre's view of the ground: which material it stands on. */
export function material(x, s) {
  const o = shape(x, s);
  if (o.rock > 0.5) return S.Rock;
  if (o.pebble > 0.5) return S.Gravel;
  if (o.clay > 0.5) return S.Clay;
  return o.grass > 0.55 ? S.Grass : S.Dirt;
}
