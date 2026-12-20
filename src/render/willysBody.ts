import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { willysCabin as cab } from '../data/willys';
import { cleanGeometry } from './bodyRefinement';
import { mountSpare } from './spares';
import { buildStowedPair } from './stowedBoards';
import {
  VehicleBuilder,
  BodyZone as Z,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { willysTop } from './willysTop';
import { movingWipers } from './wipers';
import { black, canvas, chalk, drab, lip, mark, shade, willysDials } from './willysPaint';

// Six-view drawing #83091, side profile scaled by the axle centres (571 px
// for 2.032 m vs 266 px/m on the smaller view). Dimensions in metres, hub
// line y=-.095. Fold about the cowl pivots in photo 01.
const sides = [-1, 1];
const v = (x: number, y: number, z: number) => ({ x, y, z });
const halfPi = Math.PI / 2;
const rubber = new T.Color('#262925'),
  steel = new T.Color('#898a76'),
  wood = new T.Color('#967047');
export const willysLamps = sides.map((s) => v(0.374 * s, 0.448, -1.278));
function disc(
  b: VehicleBuilder,
  x: number,
  y: number,
  z: number,
  r: number,
  d: number,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
  n = 24,
) {
  b.slot = slot;
  b.push().translate(x, y, z).rotate(halfPi, 0, 0);
  b.geometry(new T.CylinderGeometry(r, r, d, n), color);
  b.pop();
}
function sheet(b: VehicleBuilder, path: T.Shape, depth: number, col: T.Color, zone: number) {
  b.slot = M.Paint;
  b.tag = zone;
  b.geometry(new T.ExtrudeGeometry(path, { depth, bevelEnabled: false, curveSegments: 7 }), col);
}

function chassis(b: VehicleBuilder) {
  const frame = new T.Color('#353c2a');
  for (const s of sides) {
    const x = s * 0.37;
    b.block(x, 0.008, 0.008, 0.073, 0.1, 3.084, frame, M.Paint, Z.Trim, 0.007);
    for (const z of [-1.47, -0.557, 0.483, 1.548]) {
      b.block(x, -0.054, z, 0.07, 0.06, 0.069, shade, M.Paint, Z.Trim, 0.006);
      b.rod(v(x - 0.043, -0.072, z), v(x + 0.043, -0.072, z), 0.013, lip, M.Paint);
    }
    b.block(x, 0.074, -1.41, 0.075, 0.032, 0.273, shade, M.Paint, Z.Front);
    for (const z of [-1.524, -1.34]) b.rod(v(x, 0.089, z), v(x, 0.104, z), 0.012, lip);
  }
  // Tubular MB front crossmember, transmission, transfer case and prop shafts.
  b.rod(v(-0.373, 0.035, -1.205), v(0.373, 0.035, -1.205), 0.044, frame, M.Paint);
  for (const z of [-0.48, 0.16, 0.77, 1.499]) b.block(0, 0.012, z, 0.75, 0.07, 0.06, frame, M.Paint, Z.Trim);
  b.block(0, -0.003, -0.07, 0.255, 0.159, 0.49, shade, M.Paint, Z.Trim, 0.035);
  b.block(0.084, -0.026, 0.168, 0.34, 0.152, 0.21, frame, M.Paint, Z.Trim, 0.032);
  for (const z of [-1.016, 1.016]) b.rod(v(0.146, -0.048, 0.158), v(0.14, -0.093, z), 0.029, frame);
  b.chain(
    [
      v(0.24, 0, -0.88),
      v(0.32, -0.064, -0.32),
      v(0.408, -0.063, 0.41),
      v(0.387, 0.018, 1.08),
      v(0.46, -0.013, 1.587),
    ],
    0.023,
    rubber,
  );
  b.rod(v(0.408, -0.064, -0.224), v(0.408, -0.064, 0.32), 0.049, steel);
  // Open C-channel bumper with folded flanges, gussets and shackle loops.
  b.block(0, 0.056, -1.572, 1.214, 0.116, 0.016, drab, M.Paint, Z.Front);
  for (const y of [0.003, 0.109]) b.block(0, y, -1.542, 1.214, 0.01, 0.068, drab, M.Paint, Z.Front);
  for (const s of sides) {
    const x = s * 0.365;
    b.block(x, 0.063, -1.526, 0.104, 0.077, 0.08, shade, M.Paint, Z.Front);
    for (const dx of [-0.035, 0.035]) disc(b, x + dx, 0.077, -1.583, 0.01, 0.007, lip, M.Paint, 6);
    b.block(x, -0.002, -1.56, 0.028, 0.067, 0.038, shade, M.Paint, Z.Front);
    b.ring(x, -0.036, -1.541, 0.03, 0.009, frame, M.Paint, 'x');
    b.rod(v(x - 0.032, -0.029, -1.541), v(x + 0.032, -0.029, -1.541), 0.01, steel);
  }
  disc(b, 0, 0.065, -1.581, 0.016, 0.004, black);
  b.push().translate(0, 0, -1.582).rotate(0, Math.PI, 0);
  mark(b, 'unit', -0.331, 0.057, 0, 0.303, 0.08, Z.Front);
  mark(b, 'number', 0.365, 0.057, 0, 0.254, 0.08, Z.Front);
  b.pop();
}

// The flat centre carries the star. The shoulders roll down around the lamps.
// Inset the same outline for the folded edge and its seat on the grille.
function bonnetContour(z: number, width: number, inset = 0) {
  const radius = 0.058;
  const edge = [
    [0, 0.604 - inset],
    [0.245, 0.604 - inset],
    [width - 0.178, 0.6 - inset],
    [width - 0.106, 0.591 - inset],
  ];
  for (let i = 0; i <= 7; i++) {
    const a = 0.21 + (halfPi - 0.21) * (i / 7);
    edge.push([width - radius + (radius - inset) * Math.sin(a), 0.522 + (radius - inset) * Math.cos(a)]);
  }
  edge.push([width - inset, 0.443]);
  return [
    ...edge
      .slice(1)
      .reverse()
      .map(([x, y]) => v(-x, y, z)),
    ...edge.map(([x, y]) => v(x, y, z)),
  ];
}
const noseWidth = 0.496;
const grilleSeat = bonnetContour(-1.298, noseWidth, 0.006);

function grille(b: VehicleBuilder) {
  const front = new T.Shape();
  front.moveTo(-0.367, 0.076);
  front.lineTo(0.367, 0.076);
  front.lineTo(0.394, 0.104);
  front.lineTo(0.394, 0.255);
  front.lineTo(0.48, 0.397);
  for (let i = grilleSeat.length - 1; i >= 0; i--) front.lineTo(grilleSeat[i].x, grilleSeat[i].y);
  front.lineTo(-0.48, 0.397);
  front.lineTo(-0.394, 0.255);
  front.lineTo(-0.394, 0.104);
  front.closePath();
  // Nine actual punched openings, with the radiator set back behind them.
  for (let i = -4; i <= 4; i++) {
    const slot = new T.Path();
    const x = i * 0.064,
      r = 0.021,
      base = Math.abs(i) === 4 ? 0.159 : 0.135;
    slot.absarc(x, base, r, Math.PI, 2 * Math.PI, false);
    slot.lineTo(x + r, 0.519);
    slot.absarc(x, 0.519, r, 0, Math.PI, false);
    slot.closePath();
    front.holes.push(slot);
  }
  for (const p of willysLamps)
    for (const [x, y, r] of [
      [p.x, p.y, 0.087],
      [p.x * 0.89, 0.301, 0.04],
    ]) {
      const hole = new T.Path();
      hole.absarc(x, y, r, 0, Math.PI * 2, false);
      front.holes.push(hole);
    }
  b.push().translate(0, 0, grilleSeat[0].z);
  sheet(b, front, 0.019, drab, Z.Front);
  b.pop();
  b.block(0, 0.337, -1.185, 0.751, 0.491, 0.109, black, M.Rubber, Z.Front, 0.019);
  for (let i = -20; i <= 20; i++)
    b.block(0.015 * i, 0.324, -1.244, 0.004, 0.429, 0.01, new T.Color('#363934'), M.Metal, Z.Front);
  for (const { x, y, z } of willysLamps) {
    b.tag = Z.Front;
    disc(b, x, y, z + 0.053, 0.098, 0.082, black);
    disc(b, x, y, z + 0.021, 0.082, 0.042, shade);
    b.ring(x, y, z - 0.003, 0.075, 0.008, black, M.Rubber, 'z', Z.Front);
    b.ring(x, y, z - 0.006, 0.067, 0.003, steel, M.Metal, 'z', Z.Front);
    b.slot = M.Headlamp;
    b.push().translate(x, y, z).scale(1, 1, 0.24);
    b.geometry(new T.SphereGeometry(0.067, 24, 12), new T.Color('#ece7cd'));
    b.pop();
    // Fluted lenses and small hooded blackout markers.
    for (let i = -4; i <= 4; i++) {
      const a = i * 0.012,
        h = Math.sqrt(0.063 ** 2 - a * a);
      const depth = z - 0.017 * Math.sqrt(1 - (a / 0.067) ** 2);
      b.rod(v(x + a, y - h * 0.85, depth), v(x + a, y + h * 0.85, depth), 0.0012, steel, M.Metal, Z.Front);
    }
    disc(b, x * 0.89, 0.301, -1.263, 0.044, 0.041, black);
    disc(b, x * 0.89, 0.3, -1.284, 0.03, 0.012, shade);
    b.block(x * 0.89, 0.302, -1.292, 0.047, 0.012, 0.007, chalk, M.Lamp, Z.Front);
    b.block(x * 0.89, 0.317, -1.294, 0.057, 0.014, 0.025, drab, M.Paint, Z.Front);
  }
}

function bonnet(b: VehicleBuilder) {
  // Crown and rolled outer edge of the hood, tapering towards the grille.
  b.block(0, 0.293, -0.731, 0.804, 0.474, 0.908, shade, M.Paint, Z.Front, 0.032);
  const nose = bonnetContour(-1.301, noseWidth);
  const fold = bonnetContour(-1.304, noseWidth, 0.002);
  const rear = bonnetContour(-0.45, 0.584);
  // Follow the shoulders under the hinge so the seal cannot poke through.
  const seal = bonnetContour(-0.445, 0.584, 0.003);
  const cowl = bonnetContour(-0.418, 0.584, 0.009);
  b.slot = M.Paint;
  b.tag = Z.Front;
  for (let i = 1; i < nose.length; i++) {
    b.quad(nose[i - 1], rear[i - 1], rear[i], nose[i], drab);
    b.quad(fold[i - 1], nose[i - 1], nose[i], fold[i], drab);
    b.quad(grilleSeat[i - 1], fold[i - 1], fold[i], grilleSeat[i], shade);
    b.quad(rear[i - 1], seal[i - 1], seal[i], rear[i], shade);
    b.quad(seal[i - 1], cowl[i - 1], cowl[i], seal[i], drab);
  }
  b.block(0, 0.438, -0.856, 0.967, 0.013, 0.811, black, M.Rubber, Z.Front);
  b.push().translate(0, 0.605, -0.892).rotate(-halfPi, 0, 0);
  mark(b, 'star', 0, 0, 0, 0.484, 0.484, Z.Front);
  b.pop();
  for (const s of sides) {
    b.push()
      .translate(s * 0.54, 0.5, -0.88)
      .rotate(0, s * Math.atan2(0.85, -0.088), 0);
    mark(b, 'serial', 0, 0, 0.001, 0.507, 0.11, Z.Front);
    b.pop();
    b.block(s * 0.24, 0.612, -1.169, 0.043, 0.024, 0.11, shade, M.Paint, Z.Front, 0.005);
    b.block(s * 0.24, 0.627, -1.169, 0.037, 0.009, 0.103, wood, M.Fabric, Z.Front);
    // Retaining spring and its T-shaped handle.
    const x = s * 0.599;
    b.rod(v(x, 0.426, -0.475), v(x, 0.538, -0.445), 0.009, black);
    b.rod(v(x, 0.45, -0.468), v(x, 0.497, -0.456), 0.014, shade, M.Paint);
    b.rod(v(x, 0.537, -0.475), v(x, 0.537, -0.414), 0.009, lip, M.Paint);
    b.rod(v(s * 0.507, 0.495, -1.25), v(s * 0.507, 0.567, -1.25), 0.006, shade);
    b.rod(v(s * 0.507, 0.56, -1.271), v(s * 0.507, 0.56, -1.229), 0.007, shade);
    // Flat wing, sloping apron and small pressed step.
    b.block(s * 0.604, 0.42, -0.958, 0.244, 0.04, 0.682, drab, M.Paint, Z.Front, 0.014);
    b.block(s * 0.591, 0.435, -0.958, 0.184, 0.012, 0.655, drab, M.Paint, Z.Front);
    b.push()
      .translate(s * 0.565, 0.235, -0.524)
      .rotate(-0.486, 0, 0);
    b.block(0, 0, 0, 0.319, 0.433, 0.039, drab, M.Paint, Z.Sides, 0.012);
    b.block(s * 0.135, 0, -0.02, 0.013, 0.412, 0.008, shade, M.Paint, Z.Sides);
    b.pop();
    b.block(s * 0.668, 0.05, -0.285, 0.134, 0.033, 0.294, drab, M.Paint, Z.Sides, 0.007);
    b.block(s * 0.435, 0.225, -0.818, 0.022, 0.377, 0.686, shade, M.Paint, Z.Sides);
  }
  // Small shielded fender markers.
  for (const x of [-0.688, 0.688]) {
    b.block(x, 0.45, -1.224, 0.042, 0.023, 0.061, shade, M.Paint, Z.Front, 0.008);
    b.block(x, 0.448, -1.255, 0.027, 0.005, 0.003, steel, M.Metal, Z.Front);
  }
  // Left fender blackout driving light, hood and guard.
  b.block(-0.609, 0.453, -1.083, 0.116, 0.025, 0.094, shade, M.Paint, Z.Front);
  b.rod(v(-0.609, 0.453, -1.082), v(-0.609, 0.526, -1.082), 0.018, shade);
  disc(b, -0.609, 0.535, -1.079, 0.061, 0.086, shade);
  disc(b, -0.609, 0.535, -1.125, 0.053, 0.009, black);
  b.block(-0.609, 0.563, -1.137, 0.112, 0.043, 0.056, drab, M.Paint, Z.Front, 0.018);
  b.chain(
    [
      v(-0.689, 0.44, -1.09),
      v(-0.685, 0.566, -1.09),
      v(-0.657, 0.607, -1.09),
      v(-0.569, 0.607, -1.09),
      v(-0.532, 0.574, -1.09),
      v(-0.527, 0.44, -1.09),
    ],
    0.008,
    lip,
    M.Paint,
  );
}

function tub(b: VehicleBuilder, top: boolean) {
  // Left and right skins, a curved entry lip and a real wheel opening.
  const cowl = new T.Shape();
  cowl.moveTo(-0.423, 0.04);
  cowl.lineTo(-0.632, 0.432);
  cowl.lineTo(-0.442, 0.432);
  cowl.lineTo(-0.442, 0.574);
  cowl.lineTo(-0.183, 0.574);
  cowl.lineTo(-0.183, 0.403);
  cowl.quadraticCurveTo(-0.183, 0.29, -0.072, 0.29);
  cowl.lineTo(-0.072, 0.04);
  cowl.closePath();
  const skin = new T.Shape();
  skin.moveTo(-0.072, 0.29);
  skin.lineTo(0.24, 0.29);
  skin.bezierCurveTo(0.377, 0.29, 0.414, 0.587, 0.623, 0.587);
  skin.lineTo(1.49, 0.587);
  skin.lineTo(1.49, 0.126);
  skin.lineTo(1.431, 0.126);
  skin.bezierCurveTo(1.357, 0.543, 0.6, 0.554, 0.6, 0.04);
  skin.lineTo(-0.072, 0.04);
  skin.closePath();
  b.block(0, 0.065, 0.129, 1.358, 0.05, 0.943, shade, M.Paint, Z.Trim);
  b.block(0, 0.119, 1.052, 0.883, 0.081, 0.944, shade, M.Paint, Z.Trim);
  b.block(0, 0.507, -0.333, 1.181, 0.184, 0.222, drab, M.Paint, Z.Front, 0.029);
  b.block(0, 0.328, -0.367, 1.091, 0.422, 0.142, shade, M.Paint, Z.Trim);
  b.rod(v(-0.443, 0.603, -0.45), v(0.443, 0.603, -0.45), 0.008, lip, M.Paint, Z.Front);
  for (const s of sides) {
    const x = s * 0.704;
    // Split at the fold so no long triangle crosses from the flat side
    // into the narrowing cowl.
    b.push()
      .translate(x + (s < 0 ? 0.016 : 0), 0, 0)
      .rotate(0, -halfPi, 0);
    sheet(b, skin, 0.016, drab, Z.Sides);
    b.pop();
    const inset = (z: number) => Math.max(0, (-z - 0.072) * 0.35);
    b.push()
      .translate(x + (s < 0 ? 0.016 : 0), 0, 0)
      .rotate(0, -halfPi, 0);
    const panel = new T.ExtrudeGeometry(cowl, { depth: 0.016, bevelEnabled: false, curveSegments: 12 });
    const pos = panel.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + s * inset(pos.getX(i)));
    panel.computeVertexNormals();
    b.slot = M.Paint;
    b.tag = Z.Sides;
    b.geometry(panel, drab);
    b.pop();
    const rim = [
      ...cowl.curves[4].getPoints(2),
      ...cowl.curves[5].getPoints(10).slice(1),
      ...skin.curves[1].getPoints(14),
    ];
    b.chain(
      rim.map((p) => v(x - s * inset(p.x), p.y, p.x)),
      0.011,
      lip,
      M.Paint,
      Z.Sides,
    );
    b.block(s * 0.568, 0.462, 1.068, 0.263, 0.042, 0.938, drab, M.Paint, Z.Trim, 0.009);
    b.block(s * 0.438, 0.291, 1.069, 0.025, 0.344, 0.943, shade, M.Paint, Z.Trim);
    b.push()
      .translate(s * 0.706, 0.506, 1.372)
      .rotate(0, s * halfPi, 0);
    mark(b, 'star', 0, 0, 0, 0.136, 0.136, Z.Sides);
    b.pop();
    const arch = skin.curves[5];
    if (arch) {
      const curve = arch.getPoints(20);
      b.chain(
        curve.map((p) => v(x, p.y, p.x)),
        0.008,
        shade,
        M.Paint,
        Z.Sides,
      );
    }
    b.block(s * 0.566, 0.49, 1.346, 0.208, 0.016, 0.277, shade, M.Paint, Z.Trim);
    b.block(s * 0.566, 0.502, 1.346, 0.196, 0.012, 0.265, drab, M.Paint, Z.Trim);
    // Rounded tub corners and folded canvas top bows with clamps.
    const points = Array.from({ length: 9 }, (_, i) =>
      v(s * (0.634 + 0.07 * Math.cos((i * Math.PI) / 16)), 0.587, 1.49 + 0.07 * Math.sin((i * Math.PI) / 16)),
    );
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        c = points[i],
        lower = (p: T.Vector3Like) => v(p.x, 0.126, p.z);
      b.slot = M.Paint;
      b.tag = Z.Rear;
      if (s > 0) b.quad(a, c, lower(c), lower(a), drab);
      else b.quad(c, a, lower(a), lower(c), drab);
    }
    b.chain([v(x, 0.587, 0.61), ...points], 0.011, drab, M.Paint);
    if (!top)
      for (const y of [0.619, 0.652])
        b.chain(
          [v(x, y, 0.59), v(x, y, 1.465), v(s * 0.68, y, 1.533), v(s * 0.618, y, 1.565), v(0, y, 1.565)],
          0.012,
          lip,
          M.Paint,
        );
    for (const z of [0.604, 1.235]) {
      b.block(s * 0.721, 0.58, z, 0.032, 0.165, 0.041, shade, M.Paint, Z.Sides, 0.007);
      b.rod(v(s * 0.702, 0.544, z), v(s * 0.746, 0.544, z), 0.011, lip, M.Paint);
    }
    for (const z of [0.578, 1.432]) {
      b.chain(
        [
          v(x, 0.432, z - 0.122),
          v(s * 0.748, 0.432, z - 0.102),
          v(s * 0.748, 0.432, z + 0.084),
          v(s * 0.728, 0.432, z + 0.115),
          v(x, 0.432, z + 0.119),
        ],
        0.01,
        shade,
        M.Paint,
      );
      b.block(x, 0.432, z - 0.116, 0.03, 0.04, 0.049, drab, M.Paint, Z.Sides, 0.006);
    }
    b.push()
      .translate(s * 0.715, 0.24, 1.474)
      .rotate(0, s * halfPi, 0);
    disc(b, 0, 0, 0, 0.042, 0.014, shade);
    disc(b, 0, 0, 0.01, 0.032, 0.008, new T.Color('#a42e20'), M.Red);
    b.pop();
    b.block(s * 0.573, 0.334, -0.281, 0.058, 0.446, 0.178, drab, M.Paint, Z.Sides, 0.019);
  }
}

function tools(b: VehicleBuilder) {
  // Pioneer tools lie head-to-tail in pressed recesses on the driver's side.
  const x = -0.731;
  b.rod(v(x, 0.219, -0.215), v(x, 0.176, 0.396), 0.016, wood, M.Fabric);
  b.chain(
    [
      v(x, 0.176, 0.391),
      v(x, 0.222, 0.474),
      v(x, 0.215, 0.538),
      v(x, 0.126, 0.538),
      v(x, 0.125, 0.474),
      v(x, 0.176, 0.391),
    ],
    0.011,
    shade,
    M.Paint,
  );
  b.rod(v(x, 0.22, -0.132), v(x, 0.224, -0.285), 0.022, shade, M.Paint);
  const spade = new T.Shape();
  spade.moveTo(-0.163, 0.253);
  spade.lineTo(-0.312, 0.27);
  spade.quadraticCurveTo(-0.492, 0.221, -0.32, 0.161);
  spade.lineTo(-0.173, 0.159);
  spade.closePath();
  b.push().translate(-0.727, 0, 0).rotate(0, -halfPi, 0);
  sheet(b, spade, 0.014, shade, Z.Sides);
  b.pop();
  b.chain(
    [v(x, 0.127, -0.249), v(x, 0.098, -0.094), v(x, 0.113, 0.192), v(x, 0.083, 0.485)],
    0.019,
    wood,
    M.Fabric,
  );
  const axe = new T.Shape();
  axe.moveTo(0.419, 0.101);
  axe.lineTo(0.452, 0.216);
  axe.lineTo(0.557, 0.216);
  axe.lineTo(0.528, 0.052);
  axe.lineTo(0.454, 0.052);
  axe.closePath();
  b.push().translate(-0.713, 0, 0).rotate(0, -halfPi, 0);
  sheet(b, axe, 0.046, shade, Z.Sides);
  b.pop();
  for (const [z, y] of [
    [-0.103, 0.216],
    [0.288, 0.183],
    [0.489, 0.136],
  ]) {
    b.block(-0.753, y, z, 0.012, z > 0.45 ? 0.19 : 0.063, 0.03, canvas, M.Fabric, Z.Sides);
    b.block(-0.763, y + 0.01, z, 0.009, 0.017, 0.039, steel, M.Metal, Z.Sides);
  }
}

function tail(b: VehicleBuilder, wheel: T.BufferGeometry) {
  b.block(0, 0.358, 1.544, 1.279, 0.46, 0.032, drab, M.Paint, Z.Rear, 0.012);
  b.block(0, 0.069, 1.541, 1.036, 0.092, 0.046, shade, M.Paint, Z.Rear);
  for (const s of sides) {
    const x = s * 0.531;
    b.block(x, 0.085, 1.64, 0.307, 0.119, 0.029, drab, M.Paint, Z.Rear);
    for (const dx of [-0.139, 0.139])
      b.block(x + dx, 0.085, 1.592, 0.023, 0.11, 0.104, shade, M.Paint, Z.Rear);
    disc(b, x, 0.215, 1.563, 0.061, 0.025, black);
    disc(b, x, 0.215, 1.58, 0.048, 0.013, new T.Color('#8c1812'), M.Red);
    b.block(x, 0.211, 1.592, 0.097, 0.022, 0.009, rubber, M.Rubber, Z.Rear);
    disc(b, s * 0.616, 0.211, 1.575, 0.026, 0.012, new T.Color('#a92c20'), M.Red);
    b.ring(s * 0.569, 0.337, 1.571, 0.04, 0.007, shade, M.Paint);
  }
  mark(b, 'number', -0.531, 0.085, 1.656, 0.211, 0.069, Z.Rear);
  mark(b, 'star', 0.531, 0.085, 1.656, 0.102, 0.102, Z.Rear);
  b.block(0, 0.083, 1.584, 0.149, 0.125, 0.05, shade, M.Paint, Z.Rear, 0.013);
  b.chain(
    [v(0, 0.104, 1.6), v(0, 0.047, 1.63), v(0, 0.046, 1.689), v(0, 0.096, 1.709), v(0, 0.141, 1.679)],
    0.022,
    rubber,
  );
  b.rod(v(0, 0.135, 1.611), v(0, 0.13, 1.688), 0.014, steel);
  b.block(0.247, 0.474, 1.614, 0.231, 0.178, 0.118, shade, M.Paint, Z.Rear, 0.014);
  b.tag = Z.Rear;
  mountSpare(b, wheel, v(0.247, 0.516, 1.6675), 'back', drab);
  // 5-gallon can, X stamping, filler, three handles and webbing in a carrier.
  b.push().translate(-0.324, 0.493, 1.6545);
  b.block(0, 0, 0, 0.344, 0.434, 0.161, shade, M.Paint, Z.Rear, 0.032);
  for (const s of sides)
    b.rod(v(-0.14, -0.181 * s, 0.079), v(0.14, 0.157 * s, 0.079), 0.011, drab, M.Paint, Z.Rear);
  disc(b, 0, -0.01, 0.083, 0.044, 0.011, drab);
  for (const z of [-0.053, 0, 0.053])
    b.chain(
      [v(-0.041, 0.204, z), v(-0.017, 0.267, z), v(0.129, 0.267, z), v(0.152, 0.208, z)],
      0.011,
      drab,
      M.Paint,
      Z.Rear,
    );
  b.rod(v(-0.102, 0.204, 0), v(-0.116, 0.236, 0), 0.045, drab, M.Paint, Z.Rear);
  b.block(0, -0.203, 0, 0.366, 0.063, 0.2, drab, M.Paint, Z.Rear, 0.012);
  b.block(0.028, 0.019, 0.097, 0.032, 0.459, 0.011, canvas, M.Fabric, Z.Rear);
  b.block(0.028, 0.115, 0.109, 0.047, 0.037, 0.016, steel, M.Metal, Z.Rear);
  b.block(0.028, 0.268, 0.003, 0.032, 0.009, 0.184, canvas, M.Fabric, Z.Rear);
  b.pop();
}

function screen(b: VehicleBuilder, folded: boolean) {
  // Single, forward-folding frame with a venting two-pane sash inside.
  const rake = 0.315;
  b.push();
  if (folded)
    b.translate(0, 0.467, -0.486)
      .rotate(-halfPi - rake, 0, 0)
      .translate(0, -0.467, 0.486);
  for (const s of sides) {
    const x = s * 0.614;
    b.chain(
      [v(x, 0.467, -0.486), v(x, 0.554, -0.453), v(x, 0.599, -0.378), v(x, 0.603, -0.245)],
      0.016,
      drab,
      M.Paint,
    );
    b.rod(v(x - s * 0.049, 0.467, -0.486), v(x + s * 0.023, 0.467, -0.486), 0.031, shade, M.Paint);
    b.rod(v(x, 0.467, -0.486), v(x + s * 0.039, 0.467, -0.486), 0.013, lip);
    b.rod(v(x, 0.844, -0.158), v(x, 0.685, -0.24), 0.009, lip, M.Paint);
    b.rod(v(x, 0.844, -0.158), v(x + s * 0.032, 0.844, -0.158), 0.016, shade, M.Paint);
  }
  b.push().translate(0, 0.583, -0.253).rotate(rake, 0, 0);
  b.block(0, 0.078, 0, 1.239, 0.156, 0.04, drab, M.Paint, Z.Front, 0.016);
  b.block(0, 0.003, 0.004, 1.202, 0.017, 0.05, rubber, M.Rubber, Z.Trim);
  b.block(0, 0.566, 0, 1.244, 0.041, 0.038, drab, M.Paint, Z.Front, 0.01);
  b.block(0, 0.16, 0, 1.216, 0.027, 0.036, lip, M.Paint, Z.Front, 0.009);
  b.block(0, 0.358, 0, 0.022, 0.388, 0.028, drab, M.Paint, Z.Front, 0.005);
  for (const s of sides) {
    b.block(0.602 * s, 0.358, 0, 0.04, 0.401, 0.04, drab, M.Paint, Z.Front, 0.008);
    b.block(0.581 * s, 0.36, 0, 0.009, 0.38, 0.021, black, M.Rubber, Z.Trim);
    b.block(0.294 * s, 0.545, 0, 0.577, 0.009, 0.02, black, M.Rubber, Z.Trim);
    b.block(0.294 * s, 0.174, 0, 0.577, 0.008, 0.02, black, M.Rubber, Z.Trim);
    b.slot = M.Glass;
    b.tag = Z.Glass;
    b.push().translate(0.294 * s, 0.36, 0);
    b.geometry(new T.PlaneGeometry(0.568, 0.368), new T.Color('#96aca7'));
    b.pop();
    for (const x of [0.075, 0.435, 0.585]) disc(b, x * s, 0.565, -0.022, 0.007, 0.006, shade, M.Paint, 8);
    const x = 0.296 * s;
    disc(b, x, 0.559, 0, 0.016, 0.078, black);
    b.rod(v(x, 0.559, 0.038), v(x - 0.057, 0.536, 0.038), 0.006, shade, M.Paint);
    disc(b, x - 0.057, 0.536, 0.047, 0.008, 0.026, rubber);
    if (!movingWipers) {
      b.rod(v(x, 0.559, -0.031), v(x + 0.141, 0.422, -0.031), 0.005, shade, M.Paint);
      b.rod(v(x + 0.044, 0.512, -0.023), v(x + 0.245, 0.317, -0.023), 0.008, rubber, M.Rubber);
      b.rod(v(x + 0.077, 0.478, -0.032), v(x + 0.209, 0.354, -0.032), 0.004, steel);
    }
  }
  b.pop().pop();
  // The catches hook over the top rail. The mirror stays on the body.
  if (folded)
    for (const s of sides) {
      b.rod(v(s * 0.507, 0.561, -1.25), v(s * 0.507, 0.679, -1.25), 0.006, lip, M.Paint);
      b.rod(v(s * 0.507, 0.679, -1.25), v(s * 0.507, 0.679, -1.223), 0.007, lip, M.Paint);
    }
  b.chain([v(-0.592, 0.545, -0.291), v(-0.685, 0.697, -0.27), v(-0.748, 0.712, -0.28)], 0.01, shade, M.Paint);
  b.push().translate(-0.751, 0.714, -0.28).rotate(0, 0.33, 0);
  disc(b, 0, 0, 0, 0.066, 0.025, drab);
  disc(b, 0, 0, 0.015, 0.062, 0.006, steel, M.Mirror);
  b.pop();
}

function cabin(b: VehicleBuilder) {
  // TM 9-803 Fig 5 and photos 41–46. Pressed dash, glove box, data plates,
  // pull-type parking brake, column and floor controls.
  b.block(0, 0.467, -0.203, 1.234, 0.247, 0.06, drab, M.Paint, Z.Trim, 0.014);
  b.block(0.413, 0.442, -0.173, 0.372, 0.169, 0.02, shade, M.Paint, Z.Trim, 0.01);
  b.block(0.413, 0.442, -0.166, 0.358, 0.158, 0.016, drab, M.Paint, Z.Trim);
  disc(b, 0.413, 0.487, -0.149, 0.014, 0.023, steel);
  mark(b, 'cautions', 0.156, 0.416, -0.171, 0.109, 0.095);
  for (const [i, id] of (['shift', 'WILLYS', 'service'] as const).entries())
    mark(b, id, 0.295 + i * 0.117, 0.416, -0.156, 0.105, 0.093);
  willysDials(b);
  for (const x of [-0.167, -0.061]) {
    disc(b, x, 0.554, -0.158, 0.022, 0.046, shade);
    disc(b, x, 0.554, -0.136, 0.017, 0.008, lip);
  }
  for (const x of [-0.552, -0.498, -0.405, -0.338, -0.27]) {
    disc(b, x, 0.426, -0.151, 0.008, 0.044, steel);
    disc(b, x, 0.426, -0.124, 0.015, 0.015, black);
  }
  for (const x of [-0.523, 0.527]) {
    b.rod(v(x, 0.531, -0.147), v(x, 0.63, -0.192), 0.009, shade, M.Paint);
    b.block(x, 0.55, -0.138, 0.032, 0.051, 0.024, lip, M.Paint, Z.Trim, 0.005);
  }
  b.rod(cab.steeringWheel.columnBase, cab.steeringWheel.centre, 0.019, shade, M.Paint);
  b.rod(v(-0.331, 0.376, -0.297), v(-0.331, 0.541, -0.126), 0.032, shade, M.Paint);
  b.block(0, 0.143, 0.134, 0.26, 0.132, 0.82, shade, M.Paint, Z.Trim, 0.04);
  for (const [x, z, h] of [
    [-0.053, 0.04, 0.425],
    [0.079, 0.015, 0.234],
    [0.122, 0.076, 0.154],
  ]) {
    b.rod(v(x, 0.201, z), v(x, 0.245, z), 0.034, rubber, M.Rubber);
    b.rod(v(x, 0.239, z), v(x - 0.027, 0.201 + h, z + 0.064), 0.008, shade, M.Paint);
    b.push().translate(x - 0.027, 0.201 + h, z + 0.064);
    b.slot = M.Rubber;
    b.geometry(new T.SphereGeometry(h > 0.4 ? 0.022 : 0.017, 12, 8), black);
    b.pop();
  }
  for (const x of [-0.475, -0.287, -0.193]) {
    b.rod(v(x, 0.09, -0.25), v(x, 0.198, -0.132), 0.009, shade, M.Paint);
    b.push().translate(x, 0.197, -0.128).rotate(-0.52, 0, 0);
    b.block(0, 0, 0, x > -0.2 ? 0.041 : 0.081, x > -0.2 ? 0.12 : 0.047, 0.022, lip, M.Paint, Z.Trim, 0.007);
    b.pop();
  }
  // Key ring under the ignition switch.
  b.ring(-0.405, 0.399, -0.125, 0.023, 0.003, steel, M.Metal);
  b.rod(v(-0.405, 0.38, -0.125), v(-0.423, 0.331, -0.123), 0.004, steel);
  // Fuel tank under the left seat. Canvas squabs on bent tube frames.
  b.block(-0.336, 0.16, 0.333, 0.488, 0.187, 0.514, shade, M.Paint, Z.Trim, 0.039);
  for (const s of sides) {
    const x = s * 0.331;
    for (const dx of [-0.212, 0.212]) {
      const a = x + dx;
      b.chain(
        [
          v(a, 0.08, 0.118),
          v(a, 0.249, 0.117),
          v(a, 0.268, 0.134),
          v(a, 0.269, 0.534),
          v(a, 0.302, 0.579),
          v(a, 0.64, 0.642),
        ],
        0.013,
        shade,
        M.Paint,
      );
      b.rod(v(a, 0.082, 0.54), v(a, 0.261, 0.54), 0.013, shade, M.Paint);
    }
    b.block(x, 0.307, 0.339, 0.465, 0.092, 0.438, canvas, M.Fabric, Z.Trim, 0.042);
    b.seatBack(x, 0.489, 0.568, 0.163);
    b.block(0, 0, 0, 0.469, 0.348, 0.091, canvas, M.Fabric, Z.Trim, 0.043);
    b.block(0, -0.014, 0.049, 0.451, 0.324, 0.031, drab, M.Paint, Z.Trim, 0.014);
    for (const y of [-0.086, 0.041]) b.block(0, y, 0.065, 0.365, 0.017, 0.012, shade, M.Paint, Z.Trim);
    for (const dx of [-0.191, -0.095, 0, 0.095, 0.191])
      disc(b, dx, 0.139, 0.066, 0.006, 0.006, steel, M.Metal, 8);
    b.pop();
  }
  b.block(0, 0.346, 1.311, 0.818, 0.085, 0.371, canvas, M.Fabric, Z.Trim, 0.034);
  b.block(0, 0.523, 1.483, 0.817, 0.308, 0.078, canvas, M.Fabric, Z.Trim, 0.034);
  for (const x of [-0.387, 0.387])
    b.chain(
      [v(x, 0.151, 1.15), v(x, 0.302, 1.15), v(x, 0.304, 1.517), v(x, 0.631, 1.517)],
      0.012,
      shade,
      M.Paint,
    );
}

export function willysBody(t: VehicleTuning, wheel: T.BufferGeometry) {
  const b = new VehicleBuilder();
  chassis(b);
  grille(b);
  bonnet(b);
  const top = t.willysStyle === 'canvas';
  tub(b, top);
  tools(b);
  tail(b, wheel);
  screen(b, t.willysStyle === 'down');
  if (top) willysTop(b);
  cabin(b);
  return cleanGeometry(b.build());
}

// Compact packs across the rear footwell and under the bench. The boards
// regain the game's standard length when laid.
export function willysBoards(index: number) {
  return buildStowedPair('maxtrax', { x: 0, y: 0.16, z: 0, zone: Z.Trim })
    .scale(1, 1, 0.71)
    .rotateY(halfPi)
    .translate(0, 0, 0.913 + index * 0.353);
}
