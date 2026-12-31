import * as THREE from 'three';
import { sooty80Cabin as cabin } from '../data/sooty80';
import { press } from './bodyPanels';
import { continuousTube } from './bodyRefinement';
import { quilt, through } from './measuredPanels';
import { dialFace, print, sooty80Colors as C } from './sooty80Paint';
import * as S from './sooty80Shape';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addSteeringColumn } from './vehicleInstruments';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp;
const sides = [-1, 1];
const FLOOR = 0.14;

/** Top of the dash across the car: low on the passenger's side, sweeping up over the dials. */
const hood = through([
  [-0.2, 0.776],
  [-0.12, 0.784],
  [-0.02, 0.8],
  [0.1, 0.823],
  [0.24, 0.848],
  [0.4, 0.862],
  [0.55, 0.856],
  [0.64, 0.835],
  [0.71, 0.795],
  [0.77, 0.752],
]);

/**
 * A right-hand-drive 80 Series cabin after photographs of a 1990s one: the grab bar, the dark panel that
 * wraps from the radio round to the dials under one long hood, two floor levers and ribbed grey seats. As in
 * the real truck the back seats are gone, for drawers, a fridge and a jerry can.
 */
export function addSooty80Interior(b: VehicleBuilder): void {
  const mat = new THREE.Color('#27292A'),
    pad = new THREE.Color('#33373A'),
    panel = new THREE.Color('#1C1E20'),
    button = new THREE.Color('#303437'),
    silver = new THREE.Color('#8F9596');
  const part = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: THREE.Color,
    r = 0,
  ) => b.block(x, y, z, w, h, d, color, M.Rubber, Z.Trim, r);
  const soft = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: THREE.Color,
    r = 0,
  ) => b.block(x, y, z, w, h, d, color, M.Fabric, Z.Trim, r);

  // Floor, tunnel and firewall.
  part(0, FLOOR, 0.02, 1.74, 0.03, 1.74, mat);
  part(0, FLOOR + 0.07, -0.2, 0.32, 0.15, 1.1, mat, 0.04);
  part(0, 0.42, -0.83, 1.7, 0.58, 0.03, mat);
  part(0, 0.25, -0.8, 1.6, 0.2, 0.03, mat);

  for (const s of sides) part(s * 0.835, 0.45, -0.72, 0.02, 0.62, 0.24, C.trim);

  // The passenger's side of the dash: a rolled pad over a flat face that tucks in towards the knees.
  b.tag = Z.Trim;
  const foot = (x: number) => S.screen(-0.02)(Math.min(0.75, Math.abs(x)), S.SCREEN.low + 0.004);
  // The pad's front edge meets the black border of the glass, which curves up into the corners.
  const border = (x: number) => {
    const p = S.screen(-0.006)(
      Math.min(0.75, Math.abs(x)),
      S.SCREEN.low + 0.012 + 0.022 * THREE.MathUtils.smoothstep(Math.abs(x), 0.69, 0.75),
    );
    return v(x, p.y, p.z);
  };
  const passenger: [number, number][] = [
    [0.792, -0.62],
    [0.788, -0.56],
    [0.774, -0.51],
    [0.748, -0.476],
    [0.71, -0.46],
    [0.65, -0.456],
    [0.6, -0.458],
    [0.586, -0.466],
    [0.52, -0.476],
    [0.46, -0.5],
    [0.44, -0.56],
    [0.44, -0.72],
  ];
  const across = [-0.83, -0.8, -0.74, -0.6, -0.45, -0.3, -0.2, -0.12];
  quilt(
    b,
    across.map((x) => {
      const start = foot(x),
        tuck = x < -0.79 ? 0.03 : 0;
      return [border(x), v(x, start.y, start.z), ...passenger.map(([y, z]) => v(x, y, z - tuck))];
    }),
    1,
    pad,
    M.Rubber,
  );
  // The driver's side: the pad runs up and out over the panel as a hood, then turns under.
  const span = [-0.2, -0.17, -0.12, -0.06, 0.02, 0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.64, 0.7, 0.74, 0.77, 0.83];
  const lip = through([
    [-0.2, -0.462],
    [-0.13, -0.425],
    [-0.02, -0.408],
    [0.2, -0.395],
    [0.42, -0.382],
    [0.6, -0.4],
    [0.7, -0.43],
    [0.83, -0.47],
  ]);
  quilt(
    b,
    span.map((x) => {
      const start = foot(x),
        top = hood(Math.min(0.77, x)),
        z = lip(x);
      return [
        border(x),
        v(x, start.y, start.z),
        v(x, mix(0.79, top, 0.55), -0.62),
        v(x, top - 0.004, -0.54),
        v(x, top, (z - 0.54) / 2 - 0.01),
        v(x, top - 0.004, z - 0.012),
        v(x, top - 0.013, z),
        v(x, top - 0.024, z - 0.008),
        v(x, top - 0.026, z - 0.03),
        v(x, top - 0.03, -0.475),
      ];
    }),
    1,
    pad,
    M.Rubber,
  );
  // The dark panel under it, a little turned to the driver at its left end.
  const face = (x: number) => mix(-0.446, -0.457, THREE.MathUtils.smoothstep(x, -0.14, 0.1));
  const wide = [-0.165, -0.12, -0.02, 0.1, 0.24, 0.4, 0.56, 0.65, 0.72];
  quilt(
    b,
    wide.map((x) => [v(x, hood(x) - 0.028, face(x)), v(x, 0.6, face(x)), v(x, 0.486, face(x) - 0.004)]),
    1,
    panel,
    M.Rubber,
  );
  // Its thick surround: down the left side, along the bottom and up the right.
  continuousTube(
    b,
    [
      v(-0.15, hood(-0.15) - 0.012, -0.447),
      v(-0.186, 0.7, -0.45),
      v(-0.18, 0.5, -0.455),
      v(-0.12, 0.468, -0.458),
      v(0.68, 0.468, -0.468),
      v(0.752, 0.52, -0.47),
      v(0.758, 0.72, -0.466),
      v(0.72, hood(0.72) - 0.01, -0.448),
    ],
    0.021,
    pad,
    Z.Trim,
    M.Rubber,
    { min: 0.05, perRadius: 0, share: 0.45 },
  );
  press(
    b,
    [
      [v(-0.2, 0.47, -0.47), v(0.83, 0.47, -0.47)],
      [v(-0.2, 0.44, -0.56), v(0.83, 0.44, -0.56)],
      [v(-0.2, 0.44, -0.8), v(0.83, 0.44, -0.8)],
    ],
    v(0, -1, 1),
    pad,
    M.Rubber,
  );
  part(0.79, 0.62, -0.5, 0.09, 0.34, 0.06, pad, 0.02);
  part(-0.183, 0.6, -0.475, 0.05, 0.28, 0.03, pad, 0.01);

  // Dials: tacho and speedo in the middle, small gauges beside them, each in a thin ring.
  for (const key of ['speed', 'rpm', 'oil'] as const) {
    const { x, radius } = cabin.dials[key],
      y = cabin.dialY,
      z = cabin.dialZ;
    b.slot = M.Rubber;
    b.tag = Z.Trim;
    b.push().translate(x, y, z + 0.0004);
    b.geometry(new THREE.TorusGeometry(radius + 0.0015, 0.0022, 8, 48), button);
    b.pop();
    dialFace(b, key, x, y, z + 0.001, radius);
  }
  part(0.42, 0.7, -0.4535, 0.4, 0.028, 0.004, C.rubber, 0.003);

  // Vents, the clock and hazard switch over the screen and the heater panel.
  const vent = (x: number, y: number, z: number, w: number, h: number) => {
    part(x, y, z, w + 0.012, h + 0.012, 0.01, button, 0.006);
    part(x, y, z + 0.003, w, h, 0.008, C.rubber, 0.003);
    for (let i = 1; i < 6; i++) part(x, y + (i / 6 - 0.5) * h, z + 0.007, w - 0.004, 0.0028, 0.006, pad);
    part(x, y, z + 0.01, 0.004, h - 0.006, 0.004, pad);
  };
  vent(0.045, 0.735, -0.45, 0.092, 0.05);
  vent(0.157, 0.737, -0.453, 0.0, 0.0);
  vent(0.7, 0.7, -0.45, 0.066, 0.062);
  vent(-0.665, 0.655, -0.456, 0.105, 0.066);
  part(-0.065, 0.73, -0.445, 0.07, 0.034, 0.008, C.rubber, 0.004);
  b.block(-0.065, 0.731, -0.4405, 0.03, 0.009, 0.001, new THREE.Color('#3FBFA0'), M.Paint, Z.Trim);
  for (const x of [-0.05, 0.05, 0.12]) part(x, 0.672, -0.446, 0.04, 0.022, 0.012, button, 0.003);
  part(-0.03, 0.598, -0.443, 0.2, 0.122, 0.01, C.rubber, 0.006);
  print(b, 'screen', -0.03, 0.6, -0.4372, 0.178, 0.1, Z.Trim, 1, M.DialMarks);
  part(0.157, 0.598, -0.45, 0.13, 0.122, 0.012, button, 0.005);
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 4; i++)
      part(0.112 + i * 0.03, 0.638 - row * 0.03, -0.443, 0.024, 0.018, 0.006, C.rubber, 0.002);
  part(0.157, 0.55, -0.443, 0.11, 0.008, 0.006, C.rubber, 0.002);
  part(-0.03, 0.51, -0.444, 0.16, 0.03, 0.008, button, 0.004);
  b.rod(v(0.1, 0.51, -0.452), v(0.1, 0.51, -0.438), 0.012, silver, M.Metal, Z.Trim);
  for (const x of [0.26, 0.3, 0.6, 0.64]) part(x, 0.6, -0.45, 0.028, 0.03, 0.012, button, 0.004);

  // The passenger's grab bar, and the glovebox with its catch.
  continuousTube(
    b,
    [v(-0.585, 0.665, -0.462), v(-0.565, 0.655, -0.415), v(-0.25, 0.655, -0.415), v(-0.23, 0.665, -0.462)],
    0.0165,
    button,
    Z.Trim,
    M.Rubber,
    { min: 0.03, perRadius: 0, share: 0.45 },
  );
  for (const [a, c] of [
    [v(-0.6, 0.588, -0.464), v(-0.23, 0.588, -0.464)],
    [v(-0.6, 0.588, -0.464), v(-0.585, 0.465, -0.496)],
    [v(-0.23, 0.588, -0.464), v(-0.23, 0.465, -0.496)],
  ])
    b.rod(a, c, 0.002, C.rubber, M.Rubber, Z.Trim);
  part(-0.41, 0.555, -0.466, 0.085, 0.03, 0.012, C.rubber, 0.005);
  part(-0.41, 0.548, -0.462, 0.07, 0.013, 0.012, button, 0.004);

  // The column in its shroud, two stalks, and the pedals.
  addSteeringColumn(b, cabin);
  const { centre, columnBase } = cabin.steeringWheel;
  const way = v(centre.x - columnBase.x, centre.y - columnBase.y, centre.z - columnBase.z).normalize(),
    neck = v(centre.x, centre.y, centre.z).addScaledVector(way, -0.13);
  b.push().translate(neck.x, neck.y, neck.z).rotate(-Math.atan2(way.y, way.z), 0, 0);
  b.block(0, 0, 0, 0.12, 0.1, 0.18, button, M.Rubber, Z.Trim, 0.03);
  for (const s of sides)
    b.rod(v(s * 0.05, 0.02, 0.05), v(s * 0.16, 0.035, 0.065), 0.0065, C.rubber, M.Rubber, Z.Trim);
  b.pop();
  for (const [x, w, h] of [
    [0.27, 0.07, 0.055],
    [0.4, 0.07, 0.055],
    [0.53, 0.05, 0.13],
  ]) {
    b.rod(v(x, 0.5, -0.74), v(x, FLOOR + 0.17, -0.655), 0.009, C.chassis);
    part(x, FLOOR + 0.16, -0.645, w, h, 0.014, C.rubber, 0.004);
  }

  // Console: a black tray between bright edges, the two levers in their boots, and the padded box.
  part(0, 0.32, -0.26, 0.26, 0.2, 0.52, pad, 0.03);
  part(0, 0.418, -0.25, 0.225, 0.01, 0.46, panel, 0.003);
  for (const s of sides) part(s * 0.122, 0.422, -0.25, 0.008, 0.012, 0.48, silver, 0.003);
  const lever = (x: number, z: number, top: V3, r: number, boot: number) => {
    b.slot = M.Fabric;
    b.tag = Z.Trim;
    b.push().translate(x, 0.45, z);
    b.geometry(new THREE.CylinderGeometry(boot * 0.42, boot, 0.075, 16), C.rubber);
    b.pop();
    for (let i = 0; i < 3; i++)
      b.ring(x, 0.433 + i * 0.017, z, boot * (0.95 - i * 0.17), 0.005, mat, M.Fabric, 'y', Z.Trim);
    b.rod(v(x, 0.47, z), v(...top), 0.0085, C.rubber, M.Rubber, Z.Trim);
    b.push().translate(...top);
    b.push().scale(1, 1.25, 1);
    b.slot = M.Rubber;
    b.geometry(new THREE.SphereGeometry(r, 18, 12), C.rubber);
    b.pop();
    b.pop();
  };
  lever(0.045, -0.3, [0.05, 0.62, -0.25], 0.026, 0.058);
  lever(-0.055, -0.22, [-0.05, 0.545, -0.19], 0.02, 0.045);
  part(0, 0.4, 0.2, 0.2, 0.3, 0.42, button, 0.03);
  soft(0, 0.555, 0.2, 0.205, 0.035, 0.41, C.bolster, 0.016);

  // Front seats: dark bolsters round a ribbed light panel, with headrests.
  const rib = C.cloth.clone().multiplyScalar(0.62);
  for (const x of [-0.42, 0.42]) {
    part(x, FLOOR + 0.1, 0.14, 0.42, 0.16, 0.42, mat, 0.02);
    b.push()
      .translate(x, FLOOR + 0.275, 0.12)
      .rotate(0.1, 0, 0);
    soft(0, -0.02, 0, 0.52, 0.12, 0.52, C.bolster, 0.045);
    for (const s of sides) soft(s * 0.215, 0.03, 0.01, 0.1, 0.09, 0.49, C.bolster, 0.04);
    soft(0, 0.03, -0.005, 0.34, 0.06, 0.48, C.cloth, 0.022);
    for (let i = 0; i < 11; i++) soft(0, 0.0605, -0.2 + i * 0.04, 0.325, 0.002, 0.007, rib);
    b.pop();
    b.seatBack(x, 0.76, 0.42, 0.22);
    soft(0, 0, 0.01, 0.5, 0.62, 0.1, C.bolster, 0.045);
    for (const s of sides) {
      soft(s * 0.21, -0.06, -0.045, 0.1, 0.46, 0.11, C.bolster, 0.042);
      b.rod(v(s * 0.06, 0.28, 0), v(s * 0.06, 0.37, 0), 0.006, silver);
    }
    soft(0, -0.015, -0.032, 0.32, 0.53, 0.05, C.cloth, 0.02);
    for (let i = 0; i < 13; i++) soft(0, -0.25 + i * 0.039, -0.0575, 0.305, 0.007, 0.002, rib);
    soft(0, 0.415, -0.012, 0.28, 0.17, 0.1, C.bolster, 0.042);
    soft(0, 0.415, -0.058, 0.19, 0.1, 0.02, C.cloth, 0.01);
    b.pop();
    // Belt buckle beside the console.
    const inner = x - Math.sign(x) * 0.27;
    b.rod(v(inner, 0.35, 0.3), v(inner, 0.5, 0.26), 0.008, C.rubber, M.Rubber, Z.Trim);
    part(inner, 0.52, 0.255, 0.024, 0.06, 0.03, C.rubber, 0.006);
    b.block(inner, 0.552, 0.255, 0.014, 0.006, 0.018, C.red, M.Paint, Z.Trim, 0.002);
  }

  for (const s of sides) {
    // Door cards: a rolled top, a ribbed cloth band with its pull, the armrest and a pocket below.
    const wall = (z: number, y: number, off: number) => S.skin(s, -off)(z, Math.min(y, 0.72)).setY(y);
    for (const [from, to, low] of [
      [-0.63, 0.31, 0.12],
      [0.345, 0.86, 0.12],
    ]) {
      const zs = [0, 0.03, 0.25, 0.5, 0.75, 0.97, 1].map((t) => mix(from, to, t));
      const strip = (rows: [number, number][], color: THREE.Color, slot: typeof b.slot) => {
        b.tag = Z.Trim;
        quilt(
          b,
          rows.map(([y, off]) => zs.map((z, i) => wall(z, y, off - (i === 0 || i === 6 ? 0.012 : 0)))),
          -s,
          color,
          slot,
        );
      };
      strip(
        [
          [0.755, 0.0],
          [0.752, 0.03],
          [0.735, 0.046],
          [0.7, 0.05],
          [0.675, 0.048],
          [0.668, 0.042],
        ],
        pad,
        M.Rubber,
      );
      strip(
        [
          [0.668, 0.042],
          [0.61, 0.05],
          [0.535, 0.052],
        ],
        C.cloth,
        M.Fabric,
      );
      strip(
        [
          [0.548, 0.052],
          [0.543, 0.095],
          [0.525, 0.105],
          [0.485, 0.098],
          [0.455, 0.06],
        ],
        pad,
        M.Rubber,
      );
      strip(
        [
          [0.46, 0.058],
          [0.36, 0.054],
          [0.34, 0.066],
          [0.2, 0.062],
          [low, 0.03],
        ],
        C.trim,
        M.Fabric,
      );
      b.slot = M.Fabric;
      for (let z = from + 0.04; z < to - 0.03; z += 0.024) {
        const edge = [-0.0025, 0.0025].map((dz) => [
          wall(z + dz * s, 0.665, 0.0428),
          wall(z + dz * s, 0.552, 0.0528),
        ]);
        b.quad(edge[0][0], edge[0][1], edge[1][1], edge[1][0], rib);
      }
      // Its chrome-lipped handle and the pull strap.
      const grip = wall(mix(from, to, 0.22), 0.625, 0.055),
        pull = mix(from, to, 0.42);
      part(grip.x, grip.y, grip.z, 0.012, 0.05, 0.09, C.rubber, 0.008);
      part(grip.x - s * 0.006, grip.y, grip.z, 0.01, 0.018, 0.065, silver, 0.005);
      continuousTube(
        b,
        [wall(pull, 0.545, 0.075), wall(pull + 0.02, 0.63, 0.085), wall(pull + 0.07, 0.655, 0.05)],
        0.013,
        button,
        Z.Trim,
        M.Rubber,
        { min: 0.03, perRadius: 0, share: 0.45 },
      );
    }
    // Trim over the back wheels, beside the load area.
    const rearRows: [number, number][] = [
      [0.755, 0.0],
      [0.75, 0.035],
      [0.72, 0.045],
      [0.5, 0.05],
    ];
    quilt(
      b,
      rearRows.map(([y, off]) => [0.86, 1.2, 1.6, 2.0, 2.2].map((z) => wall(z, y, off))),
      -s,
      C.trim,
      M.Fabric,
    );
    // Sun visor, grab handle and belt from the middle post.
    soft(s * 0.33, 1.236, -0.17, 0.4, 0.014, 0.15, C.liner, 0.006);
    const post = S.skin(s, -0.045)(0.36, 1.12);
    part(post.x, post.y, post.z, 0.02, 0.1, 0.04, button, 0.008);
    b.chain(
      [v(post.x - s * 0.008, 1.1, 0.36), v(s * 0.82, 0.78, 0.38), v(s * 0.74, 0.3, 0.4)],
      0.009,
      C.rubber,
      M.Fabric,
      Z.Trim,
    );
  }
  // Two gauges in a pod on the driver's post.
  for (const [y, z] of [
    [0.9, -0.485],
    [0.98, -0.41],
  ]) {
    const root = S.skin(1, -0.075)(z, y);
    b.rod(v(root.x, y, z - 0.025), v(root.x - 0.006, y, z + 0.012), 0.032, C.rubber, M.Rubber, Z.Trim);
    b.ring(root.x - 0.006, y, z + 0.0125, 0.029, 0.0025, silver, M.Metal, 'z', Z.Trim);
    b.rod(
      v(root.x - 0.006, y, z + 0.013),
      v(root.x - 0.018, y + 0.016, z + 0.0132),
      0.0014,
      C.hook,
      M.DialMarks,
      Z.Trim,
    );
  }
  // Mirror, and the radio in its overhead tray with the handpiece's coiled lead.
  b.rod(v(0, 1.25, -0.28), v(0, 1.185, -0.285), 0.007, C.rubber, M.Rubber, Z.Trim);
  part(0, 1.17, -0.285, 0.23, 0.062, 0.018, C.rubber, 0.016);
  b.block(0, 1.17, -0.2745, 0.212, 0.048, 0.002, C.chrome, M.Mirror, Z.Trim);
  part(0, 1.258, -0.11, 0.3, 0.045, 0.14, button, 0.014);
  part(0, 1.257, -0.037, 0.16, 0.03, 0.006, C.rubber, 0.003);
  b.block(-0.03, 1.258, -0.0335, 0.05, 0.014, 0.001, new THREE.Color('#D98A2B'), M.Paint, Z.Trim);

  // Behind the seats: a carpeted floor over two long drawers.
  const [front, back, deck] = [0.6, 2.32, 0.735];
  soft(0, deck, (front + back) / 2, 1.02, 0.025, back - front, C.canvas, 0.004);
  for (const s of sides)
    soft(s * 0.645, deck - 0.004, (front + back) / 2, 0.27, 0.02, back - front - 0.06, C.trim, 0.003);
  part(0, 0.44, front + 0.012, 1.5, 0.6, 0.02, mat);
  part(0, 0.6, back - 0.01, 1.02, 0.26, 0.02, mat);
  for (const s of sides) {
    b.block(s * 0.25, 0.61, back + 0.004, 0.46, 0.2, 0.014, C.powder, M.Metal, Z.Trim, 0.004);
    part(s * 0.25, 0.62, back + 0.013, 0.11, 0.05, 0.008, C.rubber, 0.004);
  }
  // The fridge with its lid and latches, a jerry can, a tub and a rolled swag, tied to the deck.
  const grey = new THREE.Color('#7C878A');
  b.block(-0.25, 0.935, 1.72, 0.46, 0.36, 0.74, grey, M.Metal, Z.Trim, 0.025);
  part(-0.25, 1.125, 1.72, 0.47, 0.04, 0.75, C.rubber, 0.016);
  for (const z of [1.5, 1.94]) part(-0.012, 1.09, z, 0.012, 0.06, 0.05, C.rubber, 0.004);
  part(-0.25, 0.95, 2.096, 0.2, 0.1, 0.012, C.rubber, 0.006);
  const can = new THREE.Color('#4F5B45');
  b.block(0.3, 0.965, 2.02, 0.35, 0.42, 0.165, can, M.Paint, Z.Trim, 0.028);
  for (const s of sides) {
    b.push()
      .translate(0.3, 0.965, 2.02 + s * 0.084)
      .rotate(0, 0, 0.82);
    b.block(0, 0, 0, 0.36, 0.022, 0.006, can, M.Paint, Z.Trim, 0.003);
    b.pop();
  }
  for (const x of [0.22, 0.3, 0.38]) b.block(x, 1.2, 2.02, 0.03, 0.05, 0.02, can, M.Paint, Z.Trim, 0.006);
  part(0.3, 0.875, 1.42, 0.42, 0.24, 0.6, C.black, 0.02);
  part(0.3, 1.005, 1.42, 0.44, 0.03, 0.62, button, 0.012);
  b.rod(v(-0.5, 0.895, 0.9), v(0.5, 0.895, 0.9), 0.145, C.canvas, M.Fabric, Z.Trim);
  for (const x of [-0.3, 0, 0.3]) b.ring(x, 0.895, 0.9, 0.1475, 0.006, C.rubber, M.Fabric, 'x', Z.Trim);
}
type V3 = [number, number, number];
