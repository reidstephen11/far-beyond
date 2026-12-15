import * as T from 'three';
import { jeepCabin as cab } from '../data/jeep';
import type { VehicleTuning } from '../data/vehicle';
import { VehicleBuilder, BodyZone as Z, VehicleMaterial as M } from './vehicleGeometry';
import { extrudeX, extrudeZ, rounded, sidePane, sideShape, inset, frontPane, type Vtx } from './bodyShapes';
import { addDialFaces, addSteeringColumn } from './vehicleInstruments';
import { movingWipers } from './wipers';
import { cleanGeometry } from './bodyRefinement';
import { buildStowedPair } from './stowedBoards';
import { mountSpare } from './spares';
import { lettering } from './jeepSigns';
export { jeepFinish } from './jeepSigns';

// Short TJ with half doors, a black soft top and the single silver hoop from the reference.
// Factory shapes, hinges, hood catches, lamp spacing and upper door seams:
// https://bringatrailer.com/listing/1998-jeep-wrangler-88/
const c = (hex: string) => new T.Color(hex),
  v = (x: number, y: number, z: number) => ({ x, y, z });
const red = c('#cf2430'),
  lip = c('#b21f29'),
  darkRed = c('#50161c'),
  black = c('#151719'),
  rubber = c('#242527'),
  vinyl = c('#292a2d'),
  flare = c('#37383a'),
  chrome = c('#e3e4e0'),
  steel = c('#727577'),
  white = c('#f6f5e6'),
  orange = c('#fb861e'),
  tail = c('#b71a24'),
  glass = c('#354250'),
  tint = c('#192331');
const rect = (x: number, y: number, w: number, h: number, r = 0): Vtx[] => [
  [x - w / 2, y - h / 2, r],
  [x + w / 2, y - h / 2, r],
  [x + w / 2, y + h / 2, r],
  [x - w / 2, y + h / 2, r],
];
const shape = (pts: Vtx[], holes: Vtx[][] = []) => {
  const s = new T.Shape(rounded(pts));
  for (const hole of holes) s.holes.push(new T.Path(rounded(hole)));
  return s;
};
const panel = (
  b: VehicleBuilder,
  side: number,
  lo: number,
  hi: number,
  points: Vtx[],
  col: T.Color,
  slot: number,
  zone: number,
  r = 0.006,
  holes: Vtx[][] = [],
) => {
  extrudeX(b, sideShape(points, holes), side > 0 ? lo : -hi, side > 0 ? hi : -lo, col, slot, zone, r, [], 1);
};

// Concentric reflector bands visible through the pressed glass when the lights are off.
// Use the same headlamp and high-beam materials as the other trucks.
function lens(b: VehicleBuilder, x: number, y: number, z: number, r: number, spot = false) {
  const slot = spot ? M.DrivingLamp : M.Headlamp;
  const g = new T.SphereGeometry(1, 32, 12, Math.PI, Math.PI);
  const p = g.getAttribute('position'),
    rgb = new Float32Array(3 * p.count);
  const light = c('#f5f5ec'),
    shade = c('#454d54'),
    tone = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i),
      v = p.getY(i),
      d = Math.hypot(u, v);
    const band =
      d > 0.94 ? 0.08 : d > 0.82 ? 0.58 : d < 0.17 ? 0.055 : v > 0.19 ? 0.15 : v < -0.15 ? 0.83 : 0.48;
    const shine =
      0.14 * Math.cos(36 * u) +
      0.08 * Math.sin(45 * v) +
      0.64 * Math.exp(-34 * ((u + 0.28) ** 2 + (v - 0.42) ** 2));
    tone
      .copy(shade)
      .lerp(light, T.MathUtils.clamp(band + shine, 0, 1))
      .toArray(rgb, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(rgb, 3));
  b.slot = slot;
  b.tag = Z.Front;
  b.push()
    .translate(x, y, z)
    .scale(r, r, 0.24 * r);
  b.geometry(g, white);
  b.pop();
  for (let i = -4; i <= 4; i++) {
    const u = i * 0.186,
      h = Math.sqrt(0.83 - u * u);
    // Narrow vertical flutes follow the curve of the lens.
    b.chain(
      [-1, -0.5, 0, 0.5, 1].map((a) =>
        v(x + u * r, y + a * h * r, z - 0.24 * r * Math.sqrt(1 - u * u - a * a * h * h)),
      ),
      0.00095,
      chrome,
      slot,
      Z.Front,
    );
  }
}
function nose(b: VehicleBuilder) {
  // Cut the seven slots through the pressed face, then set the radiator behind them.
  const slots = Array.from({ length: 7 }, (_, n) => rect((n - 3) * 0.087, 0.416, 0.064, 0.369, 0.032));
  b.block(0, 0.413, -1.652, 1.014, 0.486, 0.06, black, M.Rubber, Z.Front, 0.021);
  for (let j = 0; j < 22; j++)
    b.block(0, 0.238 + j * 0.017, -1.683, 0.603, 0.003, 0.004, flare, M.Metal, Z.Front);
  extrudeZ(
    b,
    shape(rect(0, 0.411, 1.063, 0.512, 0.055), slots),
    -1.709,
    -1.673,
    red,
    M.Paint,
    Z.Front,
    0.006,
  );
  for (const s of [-1, 1]) {
    b.rod(v(s * 0.411, 0.498, -1.696), v(s * 0.411, 0.498, -1.723), 0.108, black, M.Rubber, Z.Front);
    b.ring(s * 0.411, 0.498, -1.724, 0.098, 0.01, chrome, M.Metal, 'z', Z.Front);
    lens(b, s * 0.411, 0.498, -1.725, 0.09);
    b.ring(s * 0.411, 0.498, -1.717, 0.115, 0.009, lip, M.Paint, 'z', Z.Front);
    // Separate painted indicators, rubber seals and wrap-around amber side markers.
    b.block(s * 0.625, 0.398, -1.669, 0.193, 0.201, 0.083, red, M.Paint, Z.Front, 0.02);
    b.block(s * 0.625, 0.4, -1.712, 0.145, 0.102, 0.012, black, M.Rubber, Z.Front);
    b.block(s * 0.625, 0.4, -1.724, 0.134, 0.088, 0.022, orange, M.Amber, Z.Front, 0.009);
    for (let j = -2; j <= 2; j++)
      b.block(s * 0.625, 0.4 + j * 0.012, -1.736, 0.121, 0.003, 0.003, c('#d56212'), M.Amber, Z.Front);
    // Painted inner wing and the separate wide moulded wheel arch.
    const wing: Vtx[] = [
      [-1.7, 0.312, 0.018],
      [-1.7, 0.439, 0.056],
      [-1.616, 0.522, 0.087],
      [-0.662, 0.522, 0.066],
      [-0.54, 0.38],
      [-0.526, 0.022],
      [-0.671, 0.022],
      [-0.852, 0.412, 0.071],
      [-1.531, 0.412, 0.07],
      [-1.589, 0.312, 0.02],
    ];
    panel(b, s, 0.484, 0.746, wing, red, M.Paint, Z.Front, 0.013);
    panel(
      b,
      s,
      0.5,
      0.762,
      [
        [-0.862, 0.404],
        [-0.824, 0.409],
        [-0.65, 0.04],
        [-0.696, 0.032],
      ],
      black,
      M.Rubber,
      Z.Trim,
      0.003,
    );
    const guard: Vtx[] = [
      [-1.703, 0.319, 0.022],
      [-1.691, 0.436, 0.035],
      [-1.605, 0.519, 0.093],
      [-0.915, 0.51, 0.132],
      [-0.791, 0.443, 0.13],
      [-0.578, 0.012, 0.03],
      [-0.713, 0.012, 0.025],
      [-0.87, 0.36, 0.114],
      [-0.964, 0.4, 0.063],
      [-1.497, 0.403, 0.068],
      [-1.57, 0.303, 0.034],
    ];
    panel(b, s, 0.716, 0.904, guard, flare, M.Rubber, Z.Front, 0.017);
    panel(
      b,
      s,
      0.903,
      0.912,
      [
        [-1.668, 0.363, 0.012],
        [-1.653, 0.451, 0.014],
        [-1.562, 0.456, 0.014],
        [-1.595, 0.359, 0.013],
      ],
      black,
      M.Rubber,
      Z.Front,
      0.002,
    );
    panel(
      b,
      s,
      0.912,
      0.917,
      [
        [-1.657, 0.371, 0.011],
        [-1.644, 0.444, 0.011],
        [-1.572, 0.446, 0.011],
        [-1.603, 0.367, 0.01],
      ],
      orange,
      M.Amber,
      Z.Front,
      0.002,
    );
  }
}

function bonnet(b: VehicleBuilder) {
  // The bonnet widens towards the windscreen. Its rolled shoulders,
  // raised centre and the seam above the wings are visible from the driver's seat.
  const hood = shape([
    [-0.527, 0.523],
    [-0.527, 0.63, 0.059],
    [-0.485, 0.668, 0.076],
    [-0.326, 0.676, 0.035],
    [-0.29, 0.701, 0.032],
    [0.29, 0.701, 0.032],
    [0.326, 0.676, 0.035],
    [0.485, 0.668, 0.076],
    [0.527, 0.63, 0.059],
    [0.527, 0.523],
    [0.317, 0.523],
    [0.317, 0.63],
    [-0.317, 0.63],
    [-0.317, 0.523],
  ]);
  extrudeZ(b, hood, -1.725, -0.664, red, M.Paint, Z.Front, 0.012, (g) => {
    const pos = g.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const k = T.MathUtils.clamp((pos.getZ(i) + 0.012) / 1.061, 0, 1);
      pos.setX(i, pos.getX(i) * (1 + 0.296 * k));
      pos.setY(i, pos.getY(i) + k * 0.048);
      // Tuck the bonnet lip behind the lamp surrounds. Keep the seven slots open.
      if (pos.getY(i) < 0.636) pos.setZ(i, pos.getZ(i) + 0.05 * (1 - k));
    }
    return g;
  });
  b.block(0, 0.112, -1.126, 0.624, 0.321, 0.799, black, M.Rubber, Z.Trim, 0.022);
  b.block(0, 0.369, -1.065, 0.978, 0.547, 1.146, black, M.Rubber, Z.Front, 0.025);
  b.block(0, 0.548, -0.593, 1.434, 0.416, 0.204, red, M.Paint, Z.Front, 0.037);
  for (const s of [-1, 1]) {
    const flange = new T.Shape([
      new T.Vector2(0.488 * s, 0.497),
      new T.Vector2(0.522 * s, 0.502),
      new T.Vector2(0.522 * s, 0.546),
      new T.Vector2(0.488 * s, 0.546),
    ]);
    extrudeZ(b, flange, -1.675, -0.617, lip, M.Paint, Z.Front, 0, (g) => {
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) pos.setX(i, pos.getX(i) * (1 + 0.292 * pos.getZ(i)));
      return g;
    });
    b.rod(v(0.525 * s, 0.519, -1.686), v(0.684 * s, 0.565, -0.664), 0.005, darkRed, M.Rubber, Z.Front);
    panel(
      b,
      s,
      0.468,
      0.49,
      [
        [-1.674, 0.047],
        [-1.674, 0.521],
        [-0.596, 0.576],
        [-0.598, 0.075],
      ],
      black,
      M.Rubber,
      Z.Front,
      0.006,
    );
    b.block(0.555 * s, 0.552, -1.592, 0.025, 0.101, 0.061, black, M.Rubber, Z.Front, 0.007);
    for (const y of [0.51, 0.589])
      b.block(0.558 * s, y, -1.592, 0.031, 0.023, 0.075, steel, M.Metal, Z.Front, 0.004);
    b.rod(v(0.568 * s, 0.53, -1.593), v(0.568 * s, 0.572, -1.593), 0.009, rubber);
    b.block(0.466 * s, 0.728, -0.694, 0.056, 0.024, 0.145, lip, M.Paint, Z.Front, 0.01);
    b.rod(v(0.419 * s, 0.737, -0.654), v(0.51 * s, 0.737, -0.654), 0.013, red, M.Paint);
    b.rod(v(0.266 * s, 0.73, -1.017), v(0.266 * s, 0.758, -1.017), 0.019, black, M.Rubber);
    b.block(0.36 * s, 0.756, -0.593, 0.204, 0.009, 0.085, rubber, M.Rubber, Z.Front);
    for (let i = -5; i <= 5; i++)
      b.block(0.36 * s + i * 0.017, 0.762, -0.593, 0.007, 0.004, 0.08, lip, M.Paint, Z.Front);
  }
  b.chain(
    [v(-0.039, 0.733, -1.06), v(-0.033, 0.759, -1.06), v(0.033, 0.759, -1.06), v(0.039, 0.733, -1.06)],
    0.006,
    steel,
  );
}
function hoop(b: VehicleBuilder) {
  const bumper = [
    v(-0.88, 0.155, -1.752),
    v(-0.692, 0.155, -1.83),
    v(-0.61, 0.155, -1.844),
    v(0.61, 0.155, -1.844),
    v(0.692, 0.155, -1.83),
    v(0.88, 0.155, -1.752),
  ];
  b.chain(bumper, 0.044, chrome, M.Metal, Z.Front);
  const path = [v(-0.315, 0.158, -1.854)];
  for (const s of [-1, 1]) {
    for (let j = 0; j <= 7; j++) {
      const a = ((s === -1 ? j : 7 - j) * Math.PI) / 14;
      path.push(
        v(s * (0.216 + 0.099 * Math.cos(a)), 0.345 + 0.099 * Math.sin(a), -1.851 + 0.018 * Math.sin(a)),
      );
    }
    b.rod(v(s * 0.872, 0.155, -1.755), v(s * 0.895, 0.155, -1.746), 0.047, black, M.Rubber);
    b.block(s * 0.368, 0.094, -1.736, 0.089, 0.131, 0.21, black, M.Metal, Z.Front, 0.018);
    b.block(s * 0.453, 0.222, -1.81, 0.034, 0.105, 0.064, rubber, M.Metal, Z.Front, 0.007);
    b.rod(v(s * 0.453, 0.293, -1.796), v(s * 0.453, 0.293, -1.855), 0.079, black);
    b.ring(s * 0.453, 0.293, -1.855, 0.07, 0.007, steel);
    lens(b, s * 0.453, 0.293, -1.858, 0.065, true);
  }
  path.push(v(0.315, 0.158, -1.854));
  b.chain(path, 0.032, chrome, M.Metal, Z.Front);
  b.block(0, 0.153, -1.761, 0.632, 0.137, 0.146, black, M.Metal, Z.Front, 0.023);
  b.block(0, 0.22, -1.787, 0.221, 0.042, 0.104, steel, M.Metal, Z.Front, 0.008);
  b.block(0, 0.217, -1.841, 0.16, 0.018, 0.017, black, M.Rubber, Z.Front);
}

function tub(b: VehicleBuilder) {
  b.block(0, 0.088, 0.045, 1.464, 0.135, 1.19, rubber, M.Rubber, Z.Trim, 0.025);
  b.block(0, 0.18, 1.161, 1.04, 0.18, 1.256, rubber, M.Rubber, Z.Rear, 0.016);
  b.block(0, 0.08, 1.689, 1.4, 0.166, 0.221, lip, M.Paint, Z.Rear, 0.03);
  b.block(0, -0.046, 0.088, 0.697, 0.106, 0.64, black, M.Metal, Z.Trim, 0.018);
  const outer: Vtx[] = [
    [-0.723, 0.04, 0.033],
    [-0.723, 0.519],
    [-0.667, 0.716, 0.045],
    [-0.517, 0.746],
    [1.77, 0.73, 0.037],
    [1.787, 0.055, 0.03],
    [1.683, 0.035],
    [1.499, 0.371, 0.095],
    [0.891, 0.371, 0.116],
    [0.683, 0.035, 0.051],
  ];
  const door: Vtx[] = [
    [-0.433, 0.703],
    [-0.423, 0.233, 0.107],
    [-0.337, 0.157, 0.105],
    [0.48, 0.157, 0.132],
    [0.64, 0.303, 0.145],
    [0.64, 0.616, 0.042],
    [-0.185, 0.615, 0.025],
    [-0.315, 0.698, 0.016],
  ];
  const arch: Vtx[] = [
    [0.558, 0.031, 0.04],
    [0.768, 0.421, 0.139],
    [0.918, 0.493, 0.12],
    [1.506, 0.493, 0.134],
    [1.618, 0.423, 0.12],
    [1.806, 0.069, 0.031],
    [1.677, 0.037, 0.022],
    [1.493, 0.364, 0.101],
    [0.91, 0.364, 0.091],
    [0.69, 0.027, 0.025],
  ];
  for (const s of [-1, 1]) {
    b.block(s * 0.375, -0.021, 0.016, 0.089, 0.136, 3.57, black, M.Metal, Z.Trim, 0.014);
    panel(b, s, 0.681, 0.743, outer, red, M.Paint, Z.Sides, 0.011);
    // Tubs behind both rear wheels stop the far side showing through at full droop.
    b.block(s * 0.61, 0.416, 1.172, 0.225, 0.104, 0.977, black, M.Rubber, Z.Trim, 0.013);
    panel(
      b,
      s,
      0.459,
      0.55,
      [
        [0.612, 0.018],
        [0.613, 0.421],
        [1.755, 0.421],
        [1.756, 0.018],
      ],
      black,
      M.Rubber,
      Z.Trim,
    );
    b.block(s * 0.482, 0.065, -1.106, 0.045, 0.263, 1.028, rubber, M.Rubber, Z.Trim, 0.019);
    b.block(s * 0.58, 0.29, -0.553, 0.225, 0.496, 0.247, lip, M.Paint, Z.Front, 0.024);
    panel(b, s, 0.741, 0.749, door, darkRed, M.Rubber, Z.Sides, 0.002);
    panel(b, s, 0.746, 0.755, inset(door, 0.008), red, M.Paint, Z.Sides, 0.003);
    panel(b, s, 0.742, 0.905, arch, flare, M.Rubber, Z.Sides, 0.017);
    b.block(s * 0.804, 0.052, -0.485, 0.149, 0.082, 0.307, flare, M.Rubber, Z.Sides, 0.024);
    b.block(s * 0.761, 0.529, 0.483, 0.018, 0.074, 0.142, black, M.Rubber, Z.Sides, 0.007);
    b.block(s * 0.772, 0.538, 0.483, 0.011, 0.029, 0.111, flare, M.Metal, Z.Sides);
    b.rod(v(s * 0.747, 0.456, 0.481), v(s * 0.769, 0.456, 0.481), 0.015, steel);
    for (const y of [0.27, 0.632]) {
      b.block(s * 0.759, y, -0.418, 0.029, 0.056, 0.154, lip, M.Paint, Z.Sides, 0.011);
      b.rod(v(s * 0.782, y - 0.04, -0.439), v(s * 0.782, y + 0.04, -0.439), 0.012, red, M.Paint);
      for (const z of [-0.477, -0.366]) b.rod(v(0.771 * s, y, z), v(0.778 * s, y, z), 0.006, steel);
    }
    b.chain(
      [
        v(0.696 * s, -0.016, -0.501),
        v(0.808 * s, -0.016, -0.487),
        v(0.856 * s, -0.016, -0.435),
        v(0.859 * s, -0.016, 0.42),
        v(0.812 * s, -0.016, 0.486),
        v(0.69 * s, -0.016, 0.5),
      ],
      0.034,
      chrome,
    );
    b.block(0.816 * s, 0.012, 0.005, 0.145, 0.028, 0.651, black, M.Rubber, Z.Sides, 0.01);
    for (let i = -2; i <= 2; i++)
      b.block(0.816 * s + 0.022 * i, 0.03, 0.005, 0.006, 0.008, 0.582, flare, M.Rubber, Z.Sides);
    b.tag = Z.Sides;
    lettering(b, 'badge', 0.746 * s, 0.362, -0.584, 0.211, 0.242, 0, -s);
  }
  // The fuel filler is recessed in the left rear quarter.
  b.rod(v(-0.74, 0.57, 1.61), v(-0.752, 0.57, 1.61), 0.078, black, M.Rubber);
  b.ring(-0.756, 0.57, 1.61, 0.057, 0.008, flare, M.Rubber, 'x');
  b.block(-0.764, 0.57, 1.61, 0.012, 0.022, 0.077, flare, M.Rubber, Z.Sides);
  b.rod(v(0.75, 0.559, -0.555), v(0.781, 0.559, -0.555), 0.02, black);
  b.rod(v(0.78, 0.56, -0.555), v(0.784, 1.347, -0.544), 0.0028, steel);
}
function softTop(b: VehicleBuilder) {
  // A slight rise at the sport bar, separate fabric drip edge and stitched window surrounds.
  const roof: Vtx[] = [
    [-0.319, 1.25, 0.028],
    [-0.281, 1.296, 0.033],
    [0.635, 1.338, 0.045],
    [0.717, 1.343, 0.047],
    [1.493, 1.304, 0.068],
    [1.61, 1.263, 0.033],
    [1.606, 1.221],
    [0.652, 1.263],
    [-0.293, 1.223],
  ];
  extrudeX(b, sideShape(roof), -0.77, 0.77, vinyl, M.Fabric, Z.Roof, 0.024, [], 2);
  const quarters: Vtx[] = [
    [0.641, 0.704],
    [0.641, 1.291, 0.054],
    [0.728, 1.32, 0.068],
    [1.591, 1.269, 0.046],
    [1.777, 0.714, 0.031],
  ];
  const window: Vtx[] = [
    [0.736, 0.786, 0.052],
    [0.736, 1.214, 0.05],
    [1.508, 1.178, 0.051],
    [1.607, 0.79, 0.047],
  ];
  const upperDoor: Vtx[] = [
    [-0.492, 0.731],
    [-0.252, 1.254, 0.067],
    [0.637, 1.294, 0.053],
    [0.637, 0.609, 0.025],
    [-0.173, 0.609, 0.022],
    [-0.334, 0.7],
  ];
  const windowFront: Vtx[] = [
    [-0.383, 0.741, 0.055],
    [-0.195, 1.186, 0.055],
    [0.563, 1.211, 0.075],
    [0.563, 0.68, 0.03],
    [-0.142, 0.68, 0.038],
    [-0.259, 0.742, 0.026],
  ];
  for (const s of [-1, 1]) {
    panel(b, s, 0.716, 0.751, quarters, vinyl, M.Fabric, Z.Roof, 0.004, [window]);
    panel(b, s, 0.715, 0.751, upperDoor, rubber, M.Fabric, Z.Sides, 0.004, [windowFront]);
    for (const area of [window, windowFront]) {
      sidePane(b, area, s, s * 0.748, s === 1 && area === windowFront ? glass : tint, M.Glass, Z.Glass);
      const pts = rounded(area, 4).map((p) => v(s * 0.751, p.y, p.x));
      b.chain([...pts, pts[0]], 0.007, black, M.Rubber);
    }
    b.rod(v(0.75 * s, 0.625, 0.635), v(0.75 * s, 1.287, 0.635), 0.01, black, M.Rubber);
    b.rod(v(0.672 * s, 0.7, 0.67), v(0.672 * s, 1.227, 0.67), 0.041, black, M.Fabric);
    b.rod(v(0.673 * s, 1.2, 0.676), v(0.657 * s, 0.732, 1.47), 0.036, black, M.Fabric);
    b.rod(v(0.681 * s, 1.218, 0.672), v(0.667 * s, 1.194, -0.196), 0.039, black, M.Fabric);
    b.rod(v(0.73 * s, 0.715, 0.641), v(0.733 * s, 0.715, 1.759), 0.026, vinyl, M.Fabric);
    b.rod(v(0.753 * s, 1.254, -0.237), v(0.753 * s, 1.297, 0.642), 0.012, black, M.Rubber);
    b.rod(v(0.748 * s, 1.283, 0.65), v(0.748 * s, 1.246, 1.561), 0.012, flare, M.Rubber);
    b.rod(v(0.758 * s, 0.65, -0.428), v(0.93 * s, 0.737, -0.406), 0.018, black);
    b.block(0.933 * s, 0.827, -0.407, 0.156, 0.209, 0.069, black, M.Rubber, Z.Trim, 0.031);
    b.block(0.933 * s, 0.827, -0.369, 0.13, 0.177, 0.012, steel, M.Mirror, Z.Trim);
  }
  b.rod(v(-0.695, 1.227, 0.671), v(0.695, 1.227, 0.671), 0.046, rubber, M.Fabric);
  b.rod(v(-0.709, 1.229, 1.54), v(0.709, 1.229, 1.54), 0.022, rubber, M.Fabric);
  b.push().translate(0, 0.717, 1.777).rotate(-0.306, 0, 0);
  const backWindow = rect(0, 0.266, 1.257, 0.424, 0.035);
  extrudeZ(
    b,
    shape(rect(0, 0.285, 1.492, 0.577, 0.032), [backWindow]),
    -0.024,
    0.003,
    vinyl,
    M.Fabric,
    Z.Roof,
    0.004,
  );
  frontPane(b, backWindow, 0.002, 1, tint, M.Glass, Z.Glass);
  const seam = rounded(backWindow, 5).map((p) => v(p.x, p.y, 0.005));
  b.chain([...seam, seam[0]], 0.008, black, M.Rubber);
  b.pop();
}

function windscreen(b: VehicleBuilder) {
  const angle = Math.atan2(0.23, 0.421),
    h = Math.hypot(0.421, 0.23);
  b.push().translate(0, 0.801, -0.52).rotate(angle, 0, 0);
  const opening = rect(0, h / 2, 1.327, h, 0.028);
  extrudeZ(
    b,
    shape(rect(0, h / 2, 1.5, h + 0.137, 0.033), [opening]),
    -0.012,
    0.045,
    red,
    M.Paint,
    Z.Front,
    0.008,
  );
  frontPane(b, opening, 0.005, -1, glass, M.Glass, Z.Glass);
  const seal = rounded(opening, 6).map((p) => v(p.x, p.y, -0.011));
  b.chain([...seal, seal[0]], 0.012, black, M.Rubber);
  b.block(0, h + 0.003, 0.038, 1.398, 0.056, 0.056, black, M.Rubber, Z.Trim, 0.014);
  b.block(0, h - 0.019, 0.039, 0.03, 0.029, 0.107, rubber, M.Rubber, Z.Trim);
  b.block(0, h - 0.053, 0.1, 0.224, 0.069, 0.039, black, M.Rubber, Z.Trim, 0.012);
  b.block(0, h - 0.053, 0.121, 0.199, 0.052, 0.007, steel, M.Mirror, Z.Trim);
  for (const x of [-0.474, 0.117]) {
    b.rod(v(x, -0.03, -0.004), v(x, -0.03, -0.044), 0.017, black);
    if (!movingWipers) {
      b.rod(v(x, -0.033, -0.047), v(x + 0.241, 0.023, -0.039), 0.008, black);
      b.rod(v(x + 0.04, 0.025, -0.036), v(x + 0.45, 0.036, -0.036), 0.009, black, M.Rubber);
    }
  }
  b.pop();
}
function rear(b: VehicleBuilder, wheel: T.BufferGeometry) {
  b.block(0, 0.386, 1.749, 1.495, 0.661, 0.125, red, M.Paint, Z.Rear, 0.039);
  b.block(0, 0.425, 1.816, 1.078, 0.546, 0.012, darkRed, M.Rubber, Z.Rear);
  b.block(0, 0.425, 1.827, 1.059, 0.527, 0.018, red, M.Paint, Z.Rear);
  b.block(-0.455, 0.53, 1.85, 0.105, 0.076, 0.027, black, M.Rubber, Z.Rear, 0.01);
  b.block(0, 0.071, 1.891, 1.609, 0.154, 0.162, rubber, M.Metal, Z.Rear, 0.029);
  b.block(0, 0.021, 1.943, 0.132, 0.104, 0.105, black, M.Metal, Z.Rear, 0.013);
  b.block(0, 0.021, 1.999, 0.079, 0.071, 0.018, steel, M.Metal, Z.Rear);
  for (const y of [0.252, 0.588]) {
    b.block(0.527, y, 1.85, 0.138, 0.072, 0.025, red, M.Paint, Z.Rear, 0.01);
    b.rod(v(0.54, y - 0.045, 1.87), v(0.54, y + 0.045, 1.87), 0.014, lip, M.Paint);
  }
  for (const s of [-1, 1]) {
    const x = s * 0.637;
    b.block(x, 0.479, 1.844, 0.154, 0.182, 0.078, black, M.Rubber, Z.Rear, 0.014);
    b.block(x, 0.49, 1.883, 0.139, 0.147, 0.027, tail, M.Red, Z.Rear, 0.011);
    b.block(x, 0.535, 1.899, 0.102, 0.032, 0.008, white, M.Lamp, Z.Rear);
    b.block(x, 0.44, 1.897, 0.116, 0.026, 0.009, orange, M.Amber, Z.Rear);
    for (const dx of [-0.054, 0.054])
      for (const y of [0.431, 0.551]) b.rod(v(x + dx, y, 1.896), v(x + dx, y, 1.901), 0.004, steel);
    b.block(x, 0.153, 1.973, 0.203, 0.014, 0.027, steel, M.Metal, Z.Rear);
    b.block(x, 0.069, 1.979, 0.116, 0.032, 0.01, tail, M.Red, Z.Rear);
  }
  b.block(-0.533, 0.277, 1.846, 0.356, 0.132, 0.045, rubber, M.Rubber, Z.Rear, 0.015);
  lettering(b, 'plate', -0.533, 0.277, 1.87, 0.325, 0.107, 1, 0);
  b.block(0, 0.57, 1.901, 0.291, 0.228, 0.142, black, M.Metal, Z.Rear, 0.022);
  b.block(0, 0.918, 1.89, 0.079, 0.376, 0.046, rubber, M.Rubber, Z.Rear);
  b.block(0, 1.076, 1.94, 0.214, 0.065, 0.128, black, M.Rubber, Z.Rear, 0.019);
  b.block(0, 1.076, 2.01, 0.193, 0.041, 0.014, tail, M.Red, Z.Rear);
  b.tag = Z.Rear;
  mountSpare(b, wheel, v(0, 0.614, 2.021), 'back', black);
  b.rod(v(0.436, -0.016, 1.643), v(0.509, -0.062, 1.96), 0.033, steel);
}
function cabin(b: VehicleBuilder, jeepRedline: number) {
  const fabric = c('#47484a'),
    pad = c('#303236'),
    dash = c('#414347');
  for (const s of [-1, 1]) {
    const x = 0.378 * s;
    b.block(x, 0.263, 0.265, 0.499, 0.172, 0.509, pad, M.Fabric, Z.Trim, 0.065);
    b.seatBack(x, 0.576, 0.511, 0.136);
    b.block(0, 0, 0, 0.487, 0.588, 0.162, pad, M.Fabric, Z.Trim, 0.062);
    b.block(0, 0, -0.072, 0.32, 0.522, 0.058, fabric, M.Fabric, Z.Trim, 0.025);
    b.block(0, 0.356, 0, 0.289, 0.195, 0.133, pad, M.Fabric, Z.Trim, 0.059);
    for (let k = -2; k <= 2; k++) b.block(0, k * 0.061, -0.102, 0.285, 0.008, 0.008, pad, M.Fabric, Z.Trim);
    b.pop();
    b.block(0.677 * s, 0.424, 0.082, 0.043, 0.371, 0.929, vinyl, M.Rubber, Z.Trim, 0.019);
    b.block(0.642 * s, 0.47, 0.111, 0.104, 0.061, 0.322, dash, M.Rubber, Z.Trim, 0.022);
  }
  b.block(0, 0.277, 0.188, 0.251, 0.182, 0.86, pad, M.Rubber, Z.Trim, 0.033);
  for (const x of [0, -0.093]) {
    b.rod(v(x, 0.355, -0.012), v(x, 0.532, 0.081), 0.013, steel);
    b.block(x, 0.541, 0.083, 0.055, 0.061, 0.051, black, M.Rubber, Z.Trim, 0.024);
  }
  b.block(0, 0.578, -0.426, 1.391, 0.373, 0.257, dash, M.Rubber, Z.Trim, 0.058);
  b.block(0, 0.747, -0.446, 1.424, 0.073, 0.227, pad, M.Rubber, Z.Trim, 0.033);
  b.block(0.369, 0.761, -0.358, 0.502, 0.227, 0.163, black, M.Rubber, Z.Trim, 0.029);
  b.block(0.369, 0.86, -0.341, 0.492, 0.045, 0.216, pad, M.Rubber, Z.Trim, 0.021);
  b.block(-0.42, 0.548, -0.297, 0.491, 0.214, 0.032, pad, M.Rubber, Z.Trim, 0.014);
  b.block(-0.052, 0.572, -0.291, 0.281, 0.336, 0.047, black, M.Rubber, Z.Trim, 0.023);
  for (const x of [-0.609, -0.111, 0.002, 0.654]) {
    b.block(x, 0.68, -0.262, 0.089, 0.102, 0.041, black, M.Rubber, Z.Trim, 0.011);
    for (let n = -2; n <= 2; n++)
      b.block(x, 0.68 + n * 0.015, -0.237, 0.075, 0.005, 0.013, flare, M.Rubber, Z.Trim);
  }
  b.block(-0.052, 0.569, -0.255, 0.242, 0.067, 0.022, flare, M.Metal, Z.Trim, 0.01);
  b.block(-0.052, 0.569, -0.241, 0.127, 0.032, 0.009, c('#36615e'), M.Lamp, Z.Trim);
  for (const x of [-0.125, -0.052, 0.021])
    b.rod(v(x, 0.482, -0.271), v(x, 0.482, -0.23), 0.027, flare, M.Rubber);
  b.chain(
    [v(-0.492, 0.686, -0.304), v(-0.478, 0.678, -0.221), v(-0.246, 0.678, -0.221), v(-0.23, 0.686, -0.304)],
    0.019,
    pad,
    M.Rubber,
  );
  addDialFaces(b, cab, jeepRedline);
  addSteeringColumn(b, cab);
  for (const key of ['speed', 'rpm'] as const) {
    const dial = cab.dials[key],
      w = 1.29 * dial.radius;
    lettering(b, key, dial.x, cab.dialY, cab.dialZ + 0.0058, w, w, 1, 0);
  }
}
export function jeepBody(t: VehicleTuning, wheel: T.BufferGeometry) {
  const b = new VehicleBuilder();
  nose(b);
  bonnet(b);
  hoop(b);
  tub(b);
  softTop(b);
  windscreen(b);
  rear(b, wheel);
  cabin(b, t.engine.redlineRpm);
  return cleanGeometry(b.build());
}
export function jeepBoards(index: number) {
  return buildStowedPair('maxtrax', { x: index ? 0.229 : -0.229, y: 0.288, z: 1.168, zone: Z.Trim });
}
