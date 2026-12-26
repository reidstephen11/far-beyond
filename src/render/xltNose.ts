import * as THREE from 'three';
import { press } from './bodyPanels';
import {
  closed,
  dense,
  even,
  lay,
  quilt,
  rounded,
  ruled,
  sheet,
  tiled,
  well,
  type Line,
  type Surface,
} from './measuredPanels';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { oval, printOn, xltColors as C, xltPlate } from './xltPaint';
import * as S from './xltShape';

// The Ranger's face: chrome grille surround, lamps, and the painted bumper with its fog lamps.
type Corner = [number, number, number?];
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** Headlamp lens centres. */
export const XLT_HEADLAMPS = sides.map((s) => {
  const p = S.nose(s, 0.012)(S.BULB.u, S.BULB.y);
  return { x: p.x, y: p.y, z: p.z };
});

/** The nose as one surface right across, by distance round it from the middle. */
const across =
  (out: number): Surface =>
  (u, y) =>
    S.nose(u < 0 ? -1 : 1, out)(Math.abs(u), y);
/** Both halves of an outline drawn down its right side from the top. */
const whole = (half: Corner[]): Corner[] => [
  ...S.wrap(half),
  ...S.wrap(half)
    .reverse()
    .map(([u, y, r]): Corner => [-u, y, r]),
];

function grille(b: VehicleBuilder): void {
  b.tag = Z.Front;
  // The deep chrome frame. Its lower bar swells forward below the opening.
  const swell = (y: number) => 0.016 + 0.03 * ease(y, 0.1, 0.13) * (1 - ease(y, 0.2, 0.285));
  const frame: Surface = (u, y) => across(swell(y))(u, y);
  const outer = dense(rounded(whole(S.SURROUND)), 0.05),
    opening = dense(rounded(whole(S.OPENING)), 0.05);
  tiled(b, 1, outer, frame, C.chrome, ruled(-0.56, 0.56, 0.04), ruled(0.1, 0.54, 0.0125), [opening], M.Metal);
  const skirt = (line: Line, back: number, color: THREE.Color, slot: typeof b.slot) =>
    well(b, lay(closed(line), frame), lay(closed(line), across(back)), color, slot);
  const ring = closed(outer);
  // Its outer edge, facing away from the middle.
  const middle = v(0, 0.33, -2.4);
  for (let i = 1; i < ring.length; i++) {
    const pair = ring.slice(i - 1, i + 1),
      front = lay(pair, frame);
    press(b, [front, lay(pair, across(-0.012))], front[0].clone().sub(middle).setZ(0), C.chrome, M.Metal);
  }
  skirt(opening, -0.035, C.chrome, M.Metal);
  // Pressed letters along its top bar.
  printOn(b, 'letters', Z.Front, (a, t) => across(0.0185)(mix(0.375, -0.375, a), 0.4875 + 0.036 * t), 10);

  // The dark grille behind: slats across the middle, honeycomb at each end.
  b.tag = Z.Front;
  sheet(
    b,
    1,
    dense(rounded(whole(S.OPENING.map(([x, y]): Corner => [x * 1.03, y + (y > 0.4 ? 0.012 : -0.012)]))), 0.1),
    across(-0.055),
    C.rubber,
    M.Rubber,
    [],
    0.2,
  );
  for (const y of [0.31, 0.342, 0.405, 0.44, 0.468])
    b.chain(
      steps(16).map((t) => across(-0.045)(mix(-0.4, 0.4, t), y)),
      0.0075,
      C.black,
      M.Rubber,
      Z.Front,
    );
  for (const x of [-0.2, 0, 0.2])
    b.chain(
      [0.27, 0.48].map((y) => across(-0.047)(x, y)),
      0.004,
      C.black,
      M.Rubber,
      Z.Front,
    );
  for (const s of sides) {
    const [near, far] = [S.around(0.392), S.around(0.474)];
    printOn(
      b,
      'mesh',
      Z.Front,
      (a, t) => S.nose(s, -0.025)(s < 0 ? mix(near, far, a) : mix(far, near, a), mix(0.286, 0.446, t)),
      3,
    );
    // The blade between the two.
    b.chain(
      [0.294, 0.47].map((y) => S.nose(s, -0.018)(S.around(0.388), y)),
      0.006,
      C.black,
      M.Rubber,
      Z.Front,
    );
    // The chrome bar out from the badge, with its thinner middle step.
    const bar = (u: number) => 0.024 - 0.03 * ease(u, 0.3, 0.385);
    const us = [0.09, 0.15, 0.22, 0.29, 0.31, 0.33, 0.36, 0.385];
    const section: [number, number][] = [
      [0.447, -0.03],
      [0.447, 0.0],
      [0.441, 0.006],
      [0.412, 0.009],
      [0.404, 0.003],
      [0.37, 0.001],
      [0.363, -0.006],
      [0.363, -0.03],
    ];
    const rows = section.map(([y, out], i) =>
      us.map((u) => {
        const step = i === 1 || i === 2 ? 0.012 * ease(u, 0.29, 0.31) : 0;
        return S.nose(s, bar(u) + out)(u, y - step);
      }),
    );
    for (let i = 1; i < rows.length; i++)
      press(
        b,
        rows.slice(i - 1, i + 1),
        v(0, section[i - 1][0] - section[i][0] < 0.001 ? 1 : 0.2, -1),
        C.chrome,
        M.Metal,
      );
    const end = rows.map((row) => row[row.length - 1]);
    press(b, [end, end.map((p) => v(p.x, 0.405, p.z + 0.004))], v(s, 0, -0.4), C.chrome, M.Metal);
  }
  const badge = across(0.05)(0, 0.395);
  b.push().translate(0, 0.392, badge.z).rotate(0.1, 0, 0);
  oval(b, 0, 0, 0, 0.13, -1);
  b.pop();
}

function lamps(b: VehicleBuilder, s: number): void {
  const on = (out: number) => S.nose(s, out);
  b.tag = Z.Front;
  const lamp = dense(rounded(S.HEADLAMP), 0.04),
    edge = closed(lamp);
  // A bright bowl under a clear lens.
  sheet(b, s, lamp, on(0.004), C.bowl, M.Metal, [], 0.05);
  b.chain(lay(edge, on(0.001)), 0.0065, C.black, M.Rubber, Z.Front);
  const patch = (corners: Corner[], out: number, color: THREE.Color, slot: typeof b.slot) =>
    sheet(b, s, dense(rounded(S.wrap(corners)), 0.04), on(out), color, slot, [], 0.05);
  // The dark inner housing, the stepped reflector, and the wide clear part below.
  patch(
    [
      [0.5, 0.518, 0.01],
      [0.62, 0.543, 0.05],
      [0.8, 0.572, 0.02],
      [0.815, 0.5, 0.03],
      [0.77, 0.452, 0.04],
      [0.585, 0.437, 0.03],
      [0.53, 0.49, 0.03],
    ],
    0.0052,
    C.housing,
    M.Metal,
  );
  patch(
    [
      [0.565, 0.522, 0.008],
      [0.665, 0.541, 0.008],
      [0.672, 0.468, 0.01],
      [0.6, 0.453, 0.02],
    ],
    0.0064,
    C.lampBody,
    M.Metal,
  );
  patch(
    [
      [0.6, 0.516, 0.005],
      [0.633, 0.522, 0.005],
      [0.633, 0.487, 0.005],
      [0.6, 0.481, 0.005],
    ],
    0.0078,
    C.lens,
    M.Lamp,
  );
  for (let i = 0; i < 4; i++)
    b.chain(
      [0.476, 0.532].map((y) => on(0.0072)(S.around(0.643 + i * 0.008), y)),
      0.0016,
      C.steel,
      M.Metal,
      Z.Front,
    );
  const round = (r: number, out: number, color: THREE.Color, slot: typeof b.slot) =>
    sheet(
      b,
      s,
      steps(32)
        .slice(1)
        .map((t): [number, number] => [
          S.BULB.u + r * Math.cos(t * 2 * Math.PI),
          S.BULB.y + r * Math.sin(t * 2 * Math.PI),
        ]),
      on(out),
      color,
      slot,
      [],
      0.05,
    );
  round(0.052, 0.0068, C.chrome, M.Metal);
  round(0.046, 0.0084, C.frame, M.Metal);
  round(0.04, 0.0098, C.steel, M.Headlamp);
  round(0.016, 0.011, C.lamp, M.Headlamp);
  // The turn signal beside it, and the bright line along the foot of the lamp.
  patch(
    [
      [0.778, 0.548, 0.01],
      [0.808, 0.556, 0.01],
      [0.814, 0.505, 0.02],
      [0.786, 0.472, 0.02],
    ],
    0.0066,
    C.lens,
    M.Amber,
  );
  b.chain(
    [0.585, 0.62, 0.66, 0.7, 0.74, 0.775, 0.8, 0.818].map((x) =>
      on(0.0072)(S.around(x), 0.4 + 0.2 * (x - 0.585) + 0.05 * ease(x, 0.77, 0.83)),
    ),
    0.0042,
    C.lampBody,
    M.Metal,
    Z.Front,
  );
}

/** The bumper's edge on the wheel opening, up to the seam with the guard. */
const ARCH: Line = even(S.FRONT_FLARE, 60).filter(([z, y]) => z < -S.AXLE && y < 0.347);

function bumper(b: VehicleBuilder, s: number): void {
  const on = (out: number) => S.nose(s, out);
  b.tag = Z.Front;
  const low: Corner[] = [
    [0, -0.075],
    [0.25, -0.07],
    [0.45, -0.055],
    [0.575, -0.045],
    [0.7, -0.036],
    [0.78, -0.02],
    [0.84, 0],
  ];
  // Painted from the lower lip up round the intake, to the lamp and the guard.
  const paint: Line = [
    ...S.wrap(low).map(([u, y]): [number, number] => [u, y]),
    ...ARCH.map(([z, y]): [number, number] => [S.roundTo(y, z) + 0.006, y]),
    ...S.wrap([
      [0.858, 0.343],
      [0.834, 0.363],
      [0.8, 0.41],
      [0.785, 0.437],
      [0.69, 0.415],
      [0.545, 0.388],
      [0.515, 0.3],
      [0.49, 0.255],
      [0.45, 0.098],
      [0.425, 0.05],
      [0.3, 0.036],
      [0, 0.032],
    ]).map(([u, y]): [number, number] => [u, y]),
  ];
  sheet(b, s, dense(paint, 0.05), on(0), C.paint, M.Paint, [], 0.035);
  // The lip turns back under the car.
  const lip = S.wrap(low).map(([u, y]) => on(0)(u, y));
  quilt(
    b,
    [
      lip,
      lip.map((p) => v(p.x * 0.99, p.y - 0.012, p.z + 0.015)),
      lip.map((p) => v(p.x * 0.94, p.y - 0.016, p.z + 0.12)),
    ],
    -s,
    C.black,
    M.Rubber,
  );
  // The dark strip where the bumper passes behind the chrome, up to the bonnet.
  const us = [0, 0.12, 0.24, 0.36, 0.44];
  quilt(b, [us.map((u) => on(-0.02)(u, 0.534)), us.map((u) => on(-0.02)(u, 0.49))], s, C.black, M.Rubber);

  // The raised wing on each side, over the fog lamp.
  const wing = dense(
    rounded(
      S.wrap([
        [0.53, 0.29, 0.01],
        [0.735, 0.303, 0.04],
        [0.812, 0.277, 0.03],
        [0.838, 0.222, 0.02],
        [0.818, 0.14, 0.02],
        [0.7, 0.128, 0.03],
        [0.575, 0.105, 0.05],
        [0.503, 0.118, 0.02],
      ]),
    ),
    0.04,
  );
  // It stands furthest out along its middle.
  const raised: Surface = (u, y) => on(0.006 + 0.012 * ease(y, 0.1, 0.2))(u, y);
  sheet(b, s, wing, raised, C.paint, M.Paint, [], 0.035);
  const ring = closed(wing),
    centre = on(0)(S.around(0.68), 0.2);
  for (let i = 1; i < ring.length; i++) {
    const pair = ring.slice(i - 1, i + 1),
      front = lay(pair, raised);
    press(b, [front, lay(pair, on(-0.004))], front[0].clone().sub(centre), C.black, M.Rubber);
  }
  b.chain(lay(ring, on(0.001)), 0.004, C.rubber, M.Rubber, Z.Front);

  // The satin fog-lamp bezel below it, with its round lamp.
  const bezel = dense(
    rounded(
      S.wrap([
        [0.565, 0.026, 0.008],
        [0.728, 0.056, 0.05],
        [0.785, 0.085, 0.04],
        [0.806, 0.134, 0.01],
        [0.7, 0.124, 0.03],
        [0.608, 0.108, 0.02],
      ]),
    ),
    0.04,
  );
  sheet(b, s, bezel, on(0.003), C.lampBody, M.Metal, [], 0.04);
  b.chain(lay(closed(bezel), on(0.001)), 0.004, C.black, M.Rubber, Z.Front);
  const fog = on(0.004)(S.around(0.694), 0.09);
  b.push()
    .translate(fog.x, fog.y, fog.z)
    .rotate(0, s * -0.55, 0);
  const lens = (r: number, z: number, color: THREE.Color, slot: typeof b.slot) => {
    b.tag = Z.Front;
    b.slot = slot;
    b.push().translate(0, 0, z).rotate(0, Math.PI, 0);
    b.geometry(new THREE.CircleGeometry(r, 32), color);
    b.pop();
  };
  b.push().rotate(Math.PI / 2, 0, 0);
  b.tag = Z.Front;
  b.slot = M.Metal;
  b.geometry(new THREE.CylinderGeometry(0.047, 0.047, 0.032, 36).translate(0, 0.004, 0), C.lampBody);
  b.pop();
  lens(0.04, -0.013, C.black, M.Rubber);
  lens(0.036, -0.0142, C.steel, M.Lamp);
  lens(0.012, -0.0155, C.lens, M.Lamp);
  b.pop();

  // The ridge along the bottom corner, and the parking sensors.
  b.chain(
    S.wrap([
      [0.5, -0.03],
      [0.575, 0.0],
      [0.7, 0.028],
      [0.79, 0.058],
      [0.835, 0.12],
    ]).map(([u, y]) => on(0.0005)(u, y)),
    0.005,
    C.paint,
    M.Paint,
    Z.Front,
  );
  for (const [x, y] of [
    [0.249, -0.028],
    [0.655, -0.006],
  ]) {
    const p = on(0.001)(S.around(x), y),
      q = on(0.006)(S.around(x), y);
    b.rod(p, q, 0.015, C.trim, M.Paint, Z.Front);
    b.rod(q, on(0.007)(S.around(x), y), 0.009, C.paint, M.Paint, Z.Front);
  }
}

export function addXltNose(b: VehicleBuilder): void {
  grille(b);
  for (const s of sides) {
    lamps(b, s);
    bumper(b, s);
  }
  // The lower intake: a dark recess with two slats.
  b.tag = Z.Front;
  const mouth: Corner[] = [
    [0.47, 0.13, 0.01],
    [0.44, 0.04, 0.03],
    [0.3, 0.025, 0.02],
  ];
  sheet(b, 1, dense(rounded(whole(mouth)), 0.08), across(-0.06), C.rubber, M.Rubber, [], 0.2);
  const floor = steps(16).map((t) => mix(-0.44, 0.44, t));
  const sill = (u: number) => 0.032 + 0.016 * ease(Math.abs(u), 0.25, 0.43);
  press(
    b,
    [floor.map((u) => across(0)(u, sill(u))), floor.map((u) => across(-0.06)(u, sill(u)))],
    v(0, 1, 0),
    C.black,
    M.Rubber,
  );
  b.chain(
    floor.map((u) => across(-0.05)(u, 0.075)),
    0.007,
    C.black,
    M.Rubber,
    Z.Front,
  );
  for (const x of [-0.24, 0.24])
    b.chain(
      [0.03, 0.12].map((y) => across(-0.045)(x, y)),
      0.005,
      C.black,
      M.Rubber,
      Z.Front,
    );
  xltPlate(b, 0, 0.082, S.nose(1, 0.055)(0, 0.1).z, -1);
  // The closed-in engine bay.
  b.block(0, 0.32, -2.08, 1.1, 0.4, 0.06, C.well, M.Rubber, Z.Trim);
  b.block(0, 0.38, -1.58, 0.78, 0.44, 1.2, C.well, M.Rubber, Z.Trim);
}
