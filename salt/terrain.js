import { SurfaceId as S } from '../src/data/surfaces.ts';
import { noise, ramp, mix, band } from '../flinders/noise.js';
import { curve, network } from '../flinders/curve.js';
import {
  arm,
  bars,
  heaps,
  islands,
  mainArm,
  northArm,
  places,
  reach,
  river,
  roads,
  waterhole as pool,
} from './plan.js';

const { abs, sin, cos, min, max, sqrt, hypot, floor } = Math;

const mainLine = curve(river, 3),
  armLine = curve(arm, 3);
export const nearMain = network([mainLine], 70);
export const nearArm = network([armLine], 60);
export const nearRoad = network(
  roads.map((r) => curve(r)),
  7,
);
const nearBar = bars.map((b) => network([curve(b.at)], b.half * 3 + 6));
export { mainLine, armLine };

/** The lake lies dead level. Where its bed is lower than this, it is under water. */
export const LAKE = 0.045;
// The river comes down onto the lake about here.
const mouth = nearMain(-287, -44).l;
export const mainLevel = (l) => LAKE + 0.0031 * max(0, mouth - l);
const split = mainLevel(nearMain(...arm[0]).l),
  join = mainLevel(nearMain(...arm.at(-1)).l);
export const armLevel = (l) => mix(split, join, min(1, l / armLine.at(-1).l));
/** Roughly how high the river stands at this longitude, for the ground beside it. */
const beside = (x) => LAKE + 0.0033 * max(0, min(1300, x + 290));

/** Metres south of the lake's southern shore. Negative out on the lake. */
export const shore = (x, s) => -34 + 13 * noise(x / 74, 3.3) + 4 * noise(x / 21, 8.1) - s;

/** Distance from the middle, squared off so the corners of the map are used. */
export const out = (x, s) => sqrt(sqrt(x ** 4 + s ** 4));

const turned = (o, x, s) => {
  const c = cos(o.turn),
    n = sin(o.turn);
  return hypot(((x - o.x) * c + (s - o.s) * n) / o.a, ((s - o.s) * c - (x - o.x) * n) / o.b);
};
/** 0 in the middle of the nearest island, 1 at its edge. */
export function island(x, s) {
  let best = 9,
    high = 0;
  for (const o of islands) {
    if (abs(x - o.x) > 90 || abs(s - o.s) > 90) continue;
    const q = turned(o, x, s) + 0.1 * noise(x / 9, s / 9);
    if (q < best) {
      best = q;
      high = o.high;
    }
  }
  island.high = high;
  return best;
}

/** How much of the lake here is still full: 0 is dry salt, 1 is open water. */
function flooded(x, s) {
  // The river has filled the western side, and the lake has not dried out further off.
  const west = 1 - ramp(0.72, 1.08, hypot((x + 262) / 92, (s - 92) / 150) + 0.14 * noise(x / 34, s / 34));
  const rim = ramp(306, 334, out(x, s) + 9 * noise(x / 40 + 6, s / 40));
  return [west, rim];
}

const bedOf = (near, spec) => {
  const wide = spec.half * (1 + 0.2 * noise(near.l / 31, spec.fast) + 0.05 * noise(near.l / 7, 4));
  return near.d - wide;
};
const deltaWide = (l) => 1 + 1.3 * ramp(mouth - 40, mouth + 60, l);

/** Metres to the nearest running water, 0 in it. */
export function waterEdge(x, s) {
  const a = nearMain(x, s),
    b = nearArm(x, s);
  return max(0, min(a ? a.d - mainArm.half : 70, b ? b.d - northArm.half : 60));
}

const made = {};
/** The ground without its tracks and level places, and what it is made of (0..1 each). */
function wild(x, s) {
  const e = shore(x, s),
    r = out(x, s);
  let sand = 0,
    pebble = 0,
    clay = 0,
    salt = 0,
    weak = 0,
    soft = 0,
    core = 0,
    y;
  const main = nearMain(x, s),
    north = nearArm(x, s);
  const river = waterEdge(x, s);

  if (e > -3) {
    // Gibber flats and claypans, sloping down to the lake.
    const flat = beside(x) + 1 + 0.35 * noise(x / 47, s / 47) + 0.09 * noise(x / 13, s / 13);
    y = 0.1 + 0.42 * ramp(-2, 9, e) + (flat - 0.52) * ramp(4, 44, e) + 0.02 * noise(x / 3, s / 3);
    const pan = noise(x / 39 + 9, s / 39);
    clay = ramp(0.12, 0.34, pan) * ramp(10, 26, e);
    pebble = ramp(0.0, -0.3, pan) * ramp(12, 30, e);
    // Long red dunes run north and south, as they do all round the desert lakes.
    const across = x / 74 + 0.35 * noise(s / 95, 2) + 0.2 * noise(x / 60, s / 60),
      f = across - floor(across);
    const where =
      ramp(-0.22, 0.2, noise(x / 88 + 3, s / 88) + 0.35 * ramp(290, 330, r)) *
      ramp(13, 34, river) *
      ramp(12, 34, e) *
      // No dune has reached the old railway yet.
      (abs(x - 10) < 70 && abs(s + 136) < 24 ? ramp(5, 20, hypot(max(0, abs(x - 10) - 46), s + 136)) : 1);
    const crest = (f < 0.62 ? ramp(0.06, 0.62, f) : 1 - ramp(0.62, 0.94, f)) * where;
    const high = 3.4 + 1.1 * noise(x / 40, s / 40) + 9 * ramp(312, 356, r);
    y += high * crest;
    sand = ramp(0.05, 0.3, crest);
    // The desert closes in at the edge of the map.
    const rim = ramp(316, 350, r + 7 * noise(x / 26, s / 26)) * ramp(30, 60, e) * ramp(20, 60, river);
    y += 5 * rim * (1 + 0.4 * noise(x / 33, s / 33));
    sand = max(sand, rim);
    clay *= 1 - sand;
    pebble *= 1 - sand;
    soft = 0.18 * sand + 0.1 * clay;
    // A beach of damp clay round the shore.
    clay = max(clay, 0.8 * band(e, 1, 9, 5));
  } else y = 0.1;

  // The salt itself.
  const lake = 1 - ramp(-2.5, 1.5, e);
  if (lake > 0) {
    const [west, rim] = flooded(x, s);
    let bed = 0.105 + 0.012 * noise(x / 14, s / 14);
    bed -= 0.1 * west + 0.06 * west * ramp(-0.2, 0.5, noise(x / 23, s / 23));
    bed -= 0.75 * rim;
    // Pale, hard lines wind between darker patches that never dry.
    const line = 1 - ramp(0.05, 0.17, abs(noise(x / 66 + 1.7, s / 66) + 0.25 * noise(x / 24, s / 24)));
    const patch = ramp(0.02, 0.36, noise(x / 43 + 12, s / 43 + 5) + 0.3 * noise(x / 15, s / 15));
    weak = 0.52 + 0.42 * patch * (1 - line) - 0.34 * line * (1 - 0.6 * patch);
    weak = max(weak, 0.85 * ramp(-13, -4, e), ramp(0.05, 0.5, max(west, rim)));
    salt = lake;
    y = mix(y, bed, lake);
    // Islands of firm sand, with a rim of damp clay.
    const q = island(x, s);
    if (q < 1.35) {
      const on = 1 - ramp(0.9, 1.12, q);
      y += (island.high * (1 - ramp(0.25, 1.05, q)) + 0.1) * (1 - ramp(0.98, 1.2, q)) * lake;
      y += 0.12 * island.high * noise(x / 6, s / 6) * (1 - ramp(0.5, 0.95, q));
      salt = min(salt, 1 - on);
      sand = max(sand * (1 - on), on * ramp(0.95, 0.7, q) * 0.45);
      clay = max(clay * (1 - on), 0.75 * band(q, 0.82, 0.98, 0.12));
      weak *= ramp(0.98, 1.12, q);
      core = max(core, 1 - ramp(1, 1.2, q));
    }
    // What the salt works left behind.
    for (const [hx, hs, wide, high] of heaps) {
      const d = hypot(x - hx, s - hs) + 0.5 * noise(x / 2.3, s / 2.3);
      if (d > wide) continue;
      const k = 1 - ramp(wide * 0.9, wide, d);
      y += high * (1 - d / wide) ** 0.9 * k + 0.05 * k;
      salt = max(salt, k);
      sand *= 1 - k;
      clay *= 1 - k;
      weak = 0;
      core = 1;
    }
    weak *= salt;
  }

  // The two arms of the river, the smaller one first.
  let edge = 40,
    joined = 0;
  for (const [near, spec, which] of [
    [north, northArm, 'arm'],
    [main, mainArm, 'main'],
  ]) {
    if (!near) continue;
    const big = which === 'main',
      fan = big ? deltaWide(near.l) : 1;
    const lip = big && fan > 1 ? near.d - spec.half * fan : bedOf(near, spec);
    if (lip > 16) continue;
    const level = big ? mainLevel(near.l) : armLevel(near.l);
    const half = spec.half * fan;
    // Out on the lake the river spreads into nothing.
    const fade = big ? 1 - ramp(mouth - 15, mouth + 50, near.l) : 1;
    let deep = spec.pool * (1 - ramp(-half * 0.62, -0.4, lip)) ** 0.7;
    deep += 0.16 * noise(x / 11, s / 11) + 0.05 * noise(x / 4, s / 4);
    deep = max(deep, 0.12 + 0.2 * ramp(0, -4, lip));
    let cobble = 0.7 * ramp(0.1, 0.5, noise(x / 19 + 3, s / 19));
    bars.forEach((b, i) => {
      if (b.on !== which) return;
      const hit = nearBar[i](x, s);
      if (!hit) return;
      const wide = b.half * (1 + 0.16 * noise(hit.l / 6 + 5 * i, i));
      const on = 1 - ramp(wide * 0.72, wide * 1.5 + 1.2, hit.d + 0.5 * noise(x / 4, s / 4 + i));
      if (on <= 0) return;
      deep = mix(deep, min(deep, b.deep + 0.05 * noise(x / 2.7, s / 2.7 + 7)), on);
      cobble = mix(cobble, b.of === 'cobble' ? 1 : 0, on);
    });
    deep = mix(0.16 + 0.05 * noise(x / 9, s / 9), deep, fade);
    // No sill where one arm opens into the other.
    if (big) deep = max(deep, joined);
    else joined = deep * ramp(0.5, -1.5, lip);
    // Cut banks on the outside of the bends, beaches on the inside and wherever a way through comes out.
    let beach = mix(4.6, 10.5, ramp(-0.25, 0.35, noise(near.l / 29 + (near.side > 0 ? 0 : 17), 2.5)));
    bars.forEach((b, i) => {
      const hit = b.on === which && nearBar[i](x, s);
      if (hit) beach = mix(beach, 11.5, 1 - ramp(b.half, b.half * 3 + 3, hit.d));
    });
    const bed = level - deep;
    y = mix(bed, y, ramp(-0.5, mix(3, beach, fade), lip));
    const bedded = 1 - ramp(-0.3, min(beach, 6) * 0.6, lip);
    pebble = mix(pebble, cobble, bedded);
    sand = mix(sand, 1 - cobble, bedded * fade);
    clay = max(clay * (1 - bedded), 0.8 * band(lip, 0.8, beach * 0.6, 1.4) * fade);
    salt *= 1 - bedded * fade;
    weak *= 1 - bedded * fade;
    soft = mix(soft, 0.2 * (1 - cobble), bedded);
    core = max(core, 1 - ramp(0, 2.5, lip));
    edge = min(edge, lip);
  }

  // The waterhole.
  if (abs(x - pool.x) < 40 && abs(s - pool.s) < 40) {
    const q = turned(pool, x, s) + 0.1 * noise(x / 6, s / 6);
    if (q < 1.9) {
      const deep = 1.1 * (1 - ramp(0.3, 1.02, q)) - 0.9 * ramp(1.0, 1.8, q);
      y = mix(poolLevel - deep, y, ramp(1.25, 1.85, q));
      const damp = 1 - ramp(1.1, 1.5, q);
      clay = max(clay, 0.85 * damp);
      sand *= 1 - damp;
      pebble *= 1 - damp;
      core = max(core, 1 - ramp(1.05, 1.25, q));
      edge = min(edge, 12 * (q - 1));
    }
  }

  made.y = y;
  // flinders/mesh.js carries eight amounts. Here the first is salt and `mud` is how weak its crust is.
  made.rock = made.salt = min(1, max(0, salt));
  made.sand = min(1, max(0, sand));
  made.pebble = min(1, max(0, pebble));
  made.clay = min(1, max(0, clay));
  made.mud = made.weak = min(1, max(0, weak));
  made.soft = min(1, max(0, soft));
  made.core = min(1, core);
  made.edge = edge;
  made.shore = e;
  return made;
}
export const poolLevel = beside(pool.x) + 0.35;

/** Pads by the water stand a little proud of it. The others keep the height of the ground around them. */
const small = new Set(['the-old-truck']);
const pads = places.map((a) => {
  let sum = 0,
    n = 0;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      sum += wild(a.x + 1.8 * i, a.s + 1.8 * j).y;
      n++;
    }
  return { ...a, y: sum / n, r: small.has(a.id) ? 7 : 9.5 };
});
// Wheel tracks keep a steady grade.
const profiles = roads.map((points) => {
  const c = curve(points);
  let y = c.map((p) => wild(p.x, p.s).y);
  for (let pass = 0; pass < 8; pass++)
    y = y.map((h, i) => (y[max(0, i - 1)] + 2 * h + y[min(y.length - 1, i + 1)]) / 4);
  return { y, length: c.at(-1).l };
});

/** Height and make-up of the finished ground. The returned object is reused. */
export function shape(x, s) {
  const o = wild(x, s);
  let road = 0,
    rut = 0,
    middle = 0;
  const near = nearRoad(x, s);
  if (near) {
    const { y: p, length } = profiles[near.id],
      level = mix(p[near.i], p[min(p.length - 1, near.i + 1)], near.t);
    const edge = near.d + 0.5 * noise(x / 2.7, s / 2.7);
    const worn =
      (0.75 + 0.4 * noise(near.l / 13, near.id * 7)) * ramp(length, length - 9, near.l) * (1 - o.core);
    const dry = (1 - o.core) * ramp(3, 9, o.edge);
    o.y = mix(o.y, level, (1 - ramp(1.9, 6, edge)) * dry);
    road = (1 - ramp(1.3, 2.3, edge)) * max(0, min(1, worn));
    rut = (1 - ramp(0.1, 0.42, abs(near.d - 0.78 - 0.1 * noise(near.l / 9, near.id)))) * road;
    middle = (1 - ramp(0.12, 0.42, near.d + 0.2 * noise(x, s))) * road;
    o.y -= 0.045 * rut;
    for (const k of ['soft', 'clay', 'sand', 'pebble']) o[k] *= 1 - 0.8 * road;
  }
  let pad = 0;
  for (const a of pads) {
    const d = hypot(x - a.x, s - a.s);
    if (d > a.r + 9) continue;
    const k = 1 - ramp(a.r, a.r + 9, d);
    o.y = mix(o.y, a.y + 0.015 * noise(x / 2, s / 2), k);
    pad = max(pad, k);
    o.soft *= 1 - k;
    o.sand *= 1 - k;
    o.mud = o.weak *= 1 - k;
    o.rock = o.salt *= 1 - k;
  }
  o.road = road;
  o.rut = rut;
  o.middle = middle;
  o.pad = pad;
  return o;
}

/** Height of the water here, or null where there is none nearby. The bed may still stand above it. */
export function waterAt(x, s) {
  if (shore(x, s) < 1.5) return LAKE;
  const main = nearMain(x, s);
  if (main && main.d < mainArm.half * 1.25 * deltaWide(main.l) + 5) return mainLevel(main.l);
  const north = nearArm(x, s);
  if (north && north.d < northArm.half * 1.25 + 5) return armLevel(north.l);
  if (abs(x - pool.x) < 40 && abs(s - pool.s) < 40 && turned(pool, x, s) < 1.5) return poolLevel;
  return null;
}
/** Which way the water runs and how fast. Quickest in midstream, and quicker again over the shallows. */
export function stream(x, s, to) {
  to.x = to.z = 0;
  for (const [near, spec, line, fan] of [
    [nearMain(x, s), mainArm, mainLine, true],
    [nearArm(x, s), northArm, armLine, false],
  ]) {
    if (!near || near.d > spec.half * (fan ? deltaWide(near.l) : 1) + 4) continue;
    const a = line[near.i],
      b = line[near.i + 1],
      l = hypot(b.x - a.x, b.s - a.s) || 1;
    const middle = 1 - ramp(0.45, 1.08, near.d / spec.half);
    let speed = spec.fast * middle;
    if (fan) speed *= 1 - 0.94 * ramp(mouth - 5, mouth + 65, near.l);
    else speed *= ramp(0, 14, near.l);
    // Where the arms meet, take whichever is stronger.
    const vx = (speed * (b.x - a.x)) / l,
      vz = (-speed * (b.s - a.s)) / l;
    if (hypot(vx, vz) > hypot(to.x, to.z)) {
      to.x = vx;
      to.z = vz;
    }
  }
  return to;
}
/** How brown the water is: 1 in the river, clearing where it spreads over the lake. */
export function silt(x, s) {
  const main = nearMain(x, s),
    north = nearArm(x, s);
  let brown = 0;
  if (main) {
    const wide = mainArm.half * deltaWide(main.l);
    brown = (1 - ramp(wide, wide + 16, main.d)) * (1 - 0.85 * ramp(mouth - 30, mouth + 80, main.l));
  }
  if (north) brown = max(brown, 1 - ramp(northArm.half + 4, northArm.half + 12, north.d));
  if (abs(x - pool.x) < 40 && abs(s - pool.s) < 40) brown = max(brown, 0.75);
  return brown;
}
/** Metres down the nearest arm of the river, and across it from the middle. */
export function lane(x, s, to) {
  const main = nearMain(x, s),
    north = nearArm(x, s);
  const near = !north || (main && main.d < north.d + 3) ? main : north;
  to.along = near?.l ?? x;
  to.across = near ? near.d * near.side + (near === north ? 400 : 0) : s;
  return to;
}
/** 0..1, how close to one of the ways through. */
export const onBar = (x, s) =>
  nearBar.reduce(
    (k, near, i) => max(k, 1 - ramp(bars[i].half * 0.8, bars[i].half * 1.6 + 1, near(x, s)?.d ?? 99)),
    0,
  );

/** The tyre's view of the ground: which material it stands on. */
export function material(x, s) {
  const o = shape(x, s);
  if (o.salt > 0.5) return S.Salt;
  if (o.pebble > 0.5) return S.Gravel;
  if (o.sand > 0.5) return S.Sand;
  if (o.clay > 0.5) return S.Clay;
  return S.Dirt;
}
export const softnessAt = (x, s) => shape(x, s).soft;
/** How easily a wheel goes through the salt here: 0 on solid ground, 1 on the wettest crust. */
export const weakAt = (x, s) => shape(x, s).weak;
export { reach };
