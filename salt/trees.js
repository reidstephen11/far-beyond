// Coolabahs along the river and the waterhole. None stand near the salt, so nothing there will hold a winch.
import * as T from 'three';
import { stream as seeded } from '../crossing/fracture.js';
import { gums, grove } from '../flinders/trees.js';
import { bark } from '../flinders/leaves.js';
import { bars, places, reach, waterhole } from './plan.js';
import { armLine, mainLine, nearArm, nearMain, nearRoad, out, shape, shore } from './terrain.js';

const { cos, hypot, sin } = Math;
/** Metres of clear ground between the salt and the nearest tree: more than a winch rope. */
export const BARE = 36;

export function trees(scene, obstacles, land, phone) {
  const rnd = seeded(5177),
    updates = [],
    list = [];
  const doors = bars.flatMap((b) => [b.at[0], b.at.at(-1)]);
  const clear = (x, s) =>
    out(x, s) < reach + 40 &&
    shore(x, s) > BARE &&
    (nearRoad(x, s)?.d ?? 9) > 4.6 &&
    places.every(
      (p) => hypot(p.x - x, p.s - s) > 13 && (!p.flag || hypot(p.flag[0] - x, p.flag[1] - s) > 7),
    ) &&
    doors.every(([a, b]) => hypot(a - x, b - s) > 8) &&
    list.every((t) => hypot(t.x - x, t.s - s) > 9);
  const banks = [...mainLine, ...armLine].filter((p) => out(p.x, p.s) < reach + 50);
  const most = phone ? 66 : 92;
  for (let i = 0; i < 6000 && list.length < most; i++) {
    const p = banks[Math.floor(rnd() * banks.length)],
      a = rnd() * 6.283,
      d = 15 + 17 * rnd() ** 1.4;
    const x = p.x + d * cos(a),
      s = p.s + d * sin(a);
    const main = nearMain(x, s),
      arm = nearArm(x, s);
    if ((main && main.d < 21) || (arm && arm.d < 15.5) || shape(x, s).core > 0.02 || !clear(x, s)) continue;
    list.push({ x, s, size: 0.42 + 0.4 * rnd() });
  }
  for (let i = 0; i < 900 && list.length < most + 13; i++) {
    const a = rnd() * 6.283,
      d = 1.2 + 0.35 * rnd(),
      c = cos(waterhole.turn),
      n = sin(waterhole.turn),
      u = d * waterhole.a * cos(a),
      v = d * (waterhole.b + 3) * sin(a);
    const x = waterhole.x + u * c - v * n,
      s = waterhole.s + u * n + v * c;
    if (shape(x, s).core > 0.02 || !clear(x, s)) continue;
    list.push({ x, s, size: 0.6 + 0.42 * rnd() });
  }
  grove(scene, obstacles, land, list, {
    variants: gums(phone),
    rnd,
    wood: new T.MeshLambertMaterial({ name: 'bark', map: bark() }),
    phone,
    updates,
    trunk: 0xc9b6a2,
    hues: [0x9fb086, 0xaab98e, 0x94a77f, 0xb7bd93],
  });
  return { list, updates };
}
