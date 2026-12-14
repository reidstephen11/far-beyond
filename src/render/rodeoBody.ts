import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { rodeoCabin } from '../data/rodeo';
import {
  VehicleBuilder as Builder,
  VehicleMaterial as M,
  BodyZone as Z,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { addDialFaces, addSteeringColumn } from './vehicleInstruments';
import { buildStowedPair } from './stowedBoards';
import { mark } from './rodeoFinish';

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const white = new T.Color('#f1f5f4'),
  rubber = new T.Color('#12161c'),
  rim = new T.Color('#232932'),
  slate = new T.Color('#36404c'),
  liner = new T.Color('#4a555e'),
  alloy = new T.Color('#ced3d5'),
  bright = new T.Color('#e4eaeb'),
  galv = new T.Color('#a4aaab'),
  tint = new T.Color('#142437'),
  amber = new T.Color('#f59a34'),
  red = new T.Color('#b51a1b');
const sides = [-1, 1];

function face(
  b: Builder,
  points: T.Vector3[],
  out: T.Vector3,
  color: T.Color,
  slot: VehicleMaterialId = M.Paint,
) {
  b.slot = slot;
  const [a, c, d] = points;
  if (c.clone().sub(a).cross(d.clone().sub(a)).dot(out) < 0) points.reverse();
  for (let i = 2; i < points.length; i++) b.tri(points[0], points[i - 1], points[i], color);
}

// Smooth the pressed sheet between successive sections. At each deliberate
// fold or panel gap begin a fresh run so the crease catches the light.
function press(
  b: Builder,
  rows: T.Vector3[][],
  out: T.Vector3,
  color = white,
  slot: VehicleMaterialId = M.Paint,
) {
  const g = new T.BufferGeometry().setFromPoints(rows.flat()),
    indices: number[] = [];
  const width = rows[0].length;
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < width; i++) {
      const a = rows[j - 1][i - 1],
        dx = rows[j - 1][i].clone().sub(a),
        dy = rows[j][i - 1].clone().sub(a);
      const k = j * width + i,
        h = k - width - 1;
      if (dx.cross(dy).dot(out) > 0) indices.push(h, h + 1, k, h, k, k - 1);
      else indices.push(h, k, h + 1, h, k - 1, k);
    }
  g.setIndex(indices);
  g.computeVertexNormals();
  b.slot = slot;
  b.geometry(g, color);
}
const smooth = (p: T.Vector3[]) =>
  new T.CatmullRomCurve3(p, false, 'catmullrom', 0.39).getPoints(4 * (p.length - 1));

function tagPlate(b: Builder, x: number, y: number, z: number, turn = 0) {
  b.push().translate(x, y, z).rotate(0, turn, 0);
  b.block(0, 0, 0, 0.39, 0.145, 0.02, rubber, M.Rubber, Z.Trim, 0.008);
  mark(b, 'plate', v(0, 0, 0.011), v(0.367, 0, 0), v(0, 0.121, 0));
  b.pop();
}

function bonnet(b: Builder) {
  b.tag = Z.Front;
  b.block(0, 0.308, -1.589, 1.082, 0.526, 1.2, rim, M.Rubber, Z.Front, 0.055);
  // The bonnet rolls down above the rectangular lamps. Each line gives
  // the centre, the crease along the guard and the outer shoulder.
  const stations = [
    [-2.285, 0.469, 0.485, 0.81, 0.431],
    [-2.269, 0.521, 0.532, 0.839, 0.485],
    [-2.207, 0.584, 0.587, 0.845, 0.539],
    [-2.09, 0.621, 0.632, 0.851, 0.578],
    [-1.915, 0.655, 0.663, 0.856, 0.608],
    [-1.716, 0.68, 0.687, 0.856, 0.626],
    [-1.43, 0.7, 0.706, 0.852, 0.652],
    [-1.16, 0.709, 0.712, 0.848, 0.668],
    [-0.979, 0.711, 0.718, 0.846, 0.682],
  ];
  const sections = stations.map(([z, h, ridge, w, edge]) => {
    const half = [
      v(0, h, z),
      v(0.38, h - 0.004, z + 0.006),
      v(0.62, ridge, z + 0.022),
      v(w - 0.078, ridge - 0.008, z + 0.047),
      v(w, edge, z + 0.084),
    ];
    return smooth([
      ...half
        .slice(1)
        .reverse()
        .map((p) => v(-p.x, p.y, p.z)),
      ...half,
    ]);
  });
  press(b, sections, v(0, 1, -0.55));
  b.chain(sections[0], 0.005, rubber, M.Rubber);
  for (const s of sides) {
    const outer = v(s, 0, 0);
    b.chain(
      sections.map((row) => row[s < 0 ? 8 : 24]),
      0.0028,
      slate,
      M.Rubber,
    );
    // A shallow eyebrow over the black arch lip. Keep the very front
    // corner tucked in behind the bull bar.
    const opening = smooth([
      v(0.825 * s, 0.273, -2.201),
      v(0.865 * s, 0.275, -1.954),
      v(0.867 * s, 0.38, -1.766),
      v(0.868 * s, 0.414, -1.518),
      v(0.866 * s, 0.38, -1.281),
      v(0.864 * s, 0.289, -1.128),
      v(0.852 * s, 0.152, -1.032),
      v(0.847 * s, 0.019, -0.99),
    ]);
    const shoulder = sections.map((row) => row[s < 0 ? 0 : 32]);
    // Join each bonnet station exactly once. More triangles follow the
    // rear shoulder where the arch drops sharply towards the door.
    const top = [shoulder[0]];
    const intervals = [1, 1, 1, 3, 4, 5, 6, 7];
    intervals.forEach((n, i) => {
      for (let k = 1; k <= n; k++) top.push(shoulder[i].clone().lerp(shoulder[i + 1], k / n));
    });
    const ridge = opening.map((p, i) =>
      p.clone().add(v(s * 0.013, 0.052 * Math.sin((Math.PI * i) / (opening.length - 1)) + 0.015, 0)),
    );
    const lip = opening.map((p) => p.clone().add(v(s * 0.007, 0.012, 0)));
    press(b, [opening, lip, ridge, top], outer);
    b.chain(ridge.slice(4), 0.003, white, M.Paint, Z.Sides);
    b.chain(opening.slice(4), 0.011, rubber, M.Rubber);
    press(b, [opening.map((p) => v(s * 0.55, p.y - 0.008, p.z)), opening], v(0, -1, 0), rubber, M.Rubber);
    b.block(0.746 * s, 0.023, -1.006, 0.257, 0.23, 0.025, rubber, M.Rubber);
    b.block(s * 0.866, 0.555, -1.105, 0.022, 0.044, 0.082, alloy, M.Lamp, Z.Sides, 0.01);
    b.block(s * 0.88, 0.554, -1.105, 0.008, 0.029, 0.062, amber, M.Amber);
    // Wraparound clear indicators, black gaskets and fluted glass.
    b.push()
      .translate(s * 0.625, 0.377, -2.247)
      .rotate(0, -s * 0.214, 0);
    b.block(0, 0, 0, 0.432, 0.215, 0.098, rubber, M.Rubber, Z.Front, 0.042);
    b.block(0, 0, -0.042, 0.405, 0.188, 0.058, alloy, M.Metal, Z.Front, 0.027);
    b.block(-s * 0.056, 0, -0.069, 0.268, 0.143, 0.024, bright, M.Headlamp, Z.Front, 0.012);
    b.block(s * 0.136, 0, -0.063, 0.104, 0.16, 0.029, bright, M.Lamp, Z.Front, 0.014);
    for (let i = 0; i < 8; i++)
      b.block(
        s * (0.088 + i * 0.013),
        0,
        -0.079,
        0.005,
        0.141,
        0.005,
        i === 4 ? amber : alloy,
        i === 4 ? M.Amber : M.Metal,
      );
    for (let j = -3; j <= 3; j++) b.block(-s * 0.056, j * 0.019, -0.083, 0.252, 0.003, 0.005, galv, M.Metal);
    b.block(s * 0.077, 0, -0.082, 0.008, 0.176, 0.009, rim, M.Rubber);
    b.pop();
    b.block(0.677 * s, 0.277, -2.203, 0.309, 0.043, 0.109, white, M.Paint, Z.Front, 0.016);
  }
  // Intercooler scoop with a dark, recessed mouth and a feathered trailing edge.
  const scoop = [
    [-1.59, 0.689, 0.761, 0.319],
    [-1.565, 0.693, 0.78, 0.327],
    [-1.495, 0.699, 0.771, 0.329],
    [-1.27, 0.703, 0.733, 0.325],
    [-1.192, 0.701, 0.711, 0.31],
  ].map(([z, base, h, w]) =>
    smooth([
      v(-w, base, z),
      v(0.028 - w, h - 0.013, z),
      v(0.061 - w, h, z),
      v(0, h + 0.003, z),
      v(w - 0.061, h, z),
      v(w - 0.028, h - 0.013, z),
      v(w, base, z),
    ]),
  );
  press(b, scoop, v(0, 1, 0));
  b.block(0, 0.722, -1.581, 0.575, 0.059, 0.017, rubber, M.Rubber, Z.Front);
  face(b, scoop[0].slice(), v(0, 0, -1), rubber, M.Rubber);
  b.chain(scoop[0], 0.008, white, M.Paint, Z.Front);
  for (const y of [0.705, 0.719, 0.733, 0.747]) b.block(0, y, -1.592, 0.528, 0.003, 0.005, slate, M.Rubber);
  for (const x of [-0.46, 0.46]) b.block(x, 0.716, -1.145, 0.027, 0.013, 0.022, rubber, M.Rubber);
  // Chrome grille surrounds the round lion badge.
  b.block(0, 0.382, -2.255, 0.887, 0.236, 0.092, rubber, M.Rubber, Z.Front, 0.04);
  for (const y of [0.279, 0.318, 0.36, 0.402, 0.444, 0.478])
    b.block(0, y, -2.307, 0.837, 0.015, 0.021, alloy, M.Metal, Z.Front, 0.006);
  b.rod(v(0, 0.379, -2.294), v(0, 0.379, -2.334), 0.102, rubber, M.Rubber);
  b.ring(0, 0.379, -2.336, 0.09, 0.009, bright);
  mark(b, 'lion', v(0, 0.379, -2.338), v(-0.171, 0, 0), v(0, 0.171, 0));
}

function bullBar(b: Builder) {
  b.block(0, 0.213, -2.412, 1.315, 0.168, 0.155, alloy, M.Metal, Z.Front, 0.019);
  b.block(0, 0.289, -2.37, 1.292, 0.021, 0.25, bright, M.Metal, Z.Front);
  b.block(0, 0.222, -2.49, 0.263, 0.047, 0.046, rim, M.Rubber, Z.Front, 0.009);
  b.block(0, 0.222, -2.516, 0.223, 0.012, 0.005, alloy, M.Metal);
  for (const s of sides) {
    // Wrap each end back under the indicator. The top ledge supports
    // the return hoop and mitres flush against the centre section.
    const wing = (y: number) =>
      [
        [0.641, -2.49],
        [0.776, -2.426],
        [0.861, -2.307],
        [0.889, -2.027],
        [0.736, -2.027],
        [0.61, -2.245],
      ].map(([x, z]) => v(x * s, y, z));
    const top = wing(0.298),
      bottom = wing(0.138);
    b.tag = Z.Front;
    face(b, top.slice(), v(0, 1, 0), bright, M.Metal);
    face(b, bottom.slice(), v(0, -1, 0), galv, M.Metal);
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length,
        a = top[i],
        c = top[j];
      face(b, [a, c, bottom[j], bottom[i]], v(s * (c.z - a.z), 0, -s * (c.x - a.x)), alloy, M.Metal);
    }
    b.chain(top.slice(0, 4), 0.007, bright, M.Metal, Z.Front);
    b.block(s * 0.551, 0.213, -2.49, 0.135, 0.057, 0.02, rubber, M.Rubber);
    b.block(s * 0.551, 0.213, -2.504, 0.118, 0.044, 0.013, amber, M.Amber);
    b.push()
      .translate(s * 0.427, 0.388, -2.487)
      .rotate(-0.19, 0, 0);
    b.block(0, 0, 0, 0.053, 0.516, 0.103, slate, M.Rubber, Z.Front, 0.024);
    b.block(0, 0, -0.048, 0.057, 0.498, 0.028, rubber, M.Rubber, Z.Front, 0.012);
    for (const y of [-0.17, 0.145]) b.rod(v(0, y, -0.055), v(0, y, -0.071), 0.012, bright);
    b.pop();
    b.chain(
      [
        v(s * 0.424, 0.591, -2.528),
        v(s * 0.674, 0.591, -2.485),
        v(s * 0.749, 0.551, -2.441),
        v(s * 0.798, 0.316, -2.293),
        v(s * 0.8, 0.289, -2.289),
      ],
      0.027,
      bright,
      M.Metal,
      Z.Front,
    );
    b.block(s * 0.42, 0.128, -2.296, 0.096, 0.111, 0.39, slate, M.Metal);
  }
  b.chain(
    [
      v(-0.405, 0.604, -2.531),
      v(-0.381, 0.65, -2.536),
      v(-0.32, 0.661, -2.537),
      v(0.32, 0.661, -2.537),
      v(0.381, 0.65, -2.536),
      v(0.405, 0.604, -2.531),
    ],
    0.032,
    bright,
    M.Metal,
    Z.Front,
  );
  b.rod(v(-0.414, 0.522, -2.501), v(0.414, 0.522, -2.501), 0.019, alloy);
  tagPlate(b, 0, 0.122, -2.5, Math.PI);
  b.rod(v(-0.794, 0.699, -1.079), v(-0.791, 0.753, -1.079), 0.016, rubber, M.Rubber);
  b.rod(v(-0.791, 0.747, -1.079), v(-0.796, 1.627, -1.012), 0.003, slate);
}

function spaceCab(b: Builder, t: VehicleTuning) {
  b.block(0, 0.094, -0.133, 1.619, 0.136, 1.71, white, M.Paint, Z.Sides, 0.042);
  b.block(0, 0.402, -0.948, 1.589, 0.595, 0.115, slate, M.Fabric);
  b.block(0, 0.445, 0.679, 1.594, 0.758, 0.095, white, M.Paint, Z.Sides, 0.029);
  b.block(0, 0.951, 0.684, 1.451, 0.465, 0.047, tint, M.Glass, Z.Glass);
  b.block(0, 1.211, 0.668, 1.475, 0.073, 0.072, white, M.Paint, Z.Roof, 0.025);
  b.tag = Z.Roof;
  const roof = [
    [-0.484, 1.18],
    [-0.421, 1.225],
    [-0.341, 1.249],
    [0.09, 1.262],
    [0.567, 1.251],
    [0.666, 1.237],
    [0.71, 1.196],
  ].map(([z, h]) =>
    smooth([
      v(-0.738, h - 0.045, z),
      v(-0.69, h - 0.009, z),
      v(0, h, z),
      v(0.69, h - 0.009, z),
      v(0.738, h - 0.045, z),
    ]),
  );
  press(b, roof, v(0, 1, 0));
  b.block(0, 1.216, 0.104, 1.44, 0.022, 1.025, slate, M.Fabric, Z.Trim);
  const base = (s: number) => v(0.793 * s, 0.719, -1.047),
    top = (s: number) => v(0.699 * s, 1.194, -0.454);
  b.tag = Z.Glass;
  face(b, [base(-1), base(1), top(1), top(-1)], v(0, 0, -1), tint, M.Glass);
  b.rod(base(-1), base(1), 0.021, rubber, M.Rubber);
  b.rod(top(-1), top(1), 0.016, rubber, M.Rubber);
  b.block(0, 1.198, -0.42, 1.436, 0.054, 0.079, rim, M.Fabric, Z.Trim, 0.014);
  for (const s of sides) {
    const out = v(s, 0, 0);
    b.tag = Z.Sides;
    // Slightly convex door skins, two rolled swages and a separate
    // quarter panel below the long fixed glass of the space cab.
    b.block(s * 0.783, 0.409, -0.404, 0.113, 0.659, 1.148, white, M.Paint, Z.Sides, 0.024);
    b.block(s * 0.783, 0.315, 0.445, 0.113, 0.471, 0.569, white, M.Paint, Z.Sides, 0.022);
    b.block(s * 0.83, 0.317, -0.127, 0.024, 0.037, 1.687, white, M.Paint, Z.Sides, 0.011);
    b.block(s * 0.835, 0.354, -0.132, 0.017, 0.009, 1.691, galv, M.Paint);
    b.block(s * 0.824, 0.096, -0.136, 0.029, 0.036, 1.668, white, M.Paint, Z.Sides, 0.013);
    for (const z of [-0.967, 0.169]) b.block(s * 0.841, 0.407, z, 0.005, 0.614, 0.005, liner, M.Rubber);
    b.block(s * 0.794, 0.837, 0.677, 0.084, 0.71, 0.092, white, M.Paint, Z.Sides, 0.031);

    b.block(s * 0.81, 0.884, 0.165, 0.046, 0.614, 0.068, white, M.Paint, Z.Sides, 0.02);
    const side = (y: number, z: number) => v(s * (0.838 - 0.174 * (y - 0.703)), y, z);
    const wind = [
      side(0.718, -0.918),
      side(0.752, -0.913),
      side(1.127, -0.451),
      side(1.17, -0.38),
      side(1.175, 0.096),
      side(0.718, 0.113),
    ];
    const quarter = [side(0.545, 0.234), side(1.162, 0.225), side(1.168, 0.59), side(0.556, 0.601)];
    face(
      b,
      quarter.map((p) => p.clone().add(v(-0.005 * s, 0, 0))),
      out,
      tint,
    );
    for (const points of [wind, quarter]) {
      b.tag = Z.Glass;
      face(b, points.slice(), out, tint, M.Glass);
      b.chain([...points, points[0]], 0.012, rubber, M.Rubber);
    }
    b.chain(
      [base(s), v(s * 0.777, 0.788, -0.959), v(0.72 * s, 1.155, -0.51), top(s), v(0.711 * s, 1.204, -0.367)],
      0.044,
      white,
      M.Paint,
      Z.Sides,
    );
    b.chain(
      [v(0.793 * s, 0.732, -0.921), v(0.723 * s, 1.119, -0.457), v(0.701 * s, 1.179, -0.389)],
      0.035,
      rim,
      M.Fabric,
    );
    b.rod(top(s), v(s * 0.734, 1.204, 0.663), 0.045, white, M.Paint, Z.Roof);
    for (const [z, y] of [
      [0.164, 0.679],
      [0.64, 0.52],
    ])
      b.rod(side(y, z), side(1.189, z), 0.05, white, M.Paint, Z.Sides);
    b.rod(side(0.535, 0.213), side(0.548, 0.641), 0.029, white, M.Paint);
    b.rod(side(0.695, -0.971), side(0.695, 0.155), 0.026, white, M.Paint);
    b.rod(v(0.74 * s, 0.713, 0.673), v(0.706 * s, 1.194, 0.672), 0.055, white, M.Paint);
    b.tag = Z.Sides;
    face(b, [base(s), side(0.702, -0.782), side(0.861, -0.795)], out, rubber, M.Rubber);
    b.block(s * 0.848, 0.569, 0.008, 0.026, 0.083, 0.163, rubber, M.Rubber, Z.Trim, 0.013);
    b.block(s * 0.865, 0.578, 0.008, 0.021, 0.028, 0.142, rim, M.Rubber, Z.Trim, 0.009);
    mark(
      b,
      s === 1 ? 'right' : 'left',
      v(0.841 * s, 0.406, -0.594),
      v(0, 0, -s * 0.691),
      v(0, 0.053, 0),
      white,
    );
    mark(b, 'lx', v(0.863 * s, 0.856, 0.65), v(0, 0, -s * 0.057), v(-s * 0.0055, 0.033, 0), white);
    // Rectangular stalk mirrors and full length ribbed aluminium steps.
    b.rod(v(0.809 * s, 0.761, -0.822), v(0.979 * s, 0.794, -0.782), 0.027, rubber, M.Rubber);
    b.push()
      .translate(s * 0.992, 0.842, -0.781)
      .rotate(0, -s * 0.23, 0);
    b.block(0, 0, 0, 0.235, 0.166, 0.098, rim, M.Rubber, Z.Trim, 0.035);
    b.block(0, 0, 0.043, 0.233, 0.162, 0.038, rubber, M.Rubber, Z.Trim, 0.018);
    b.block(0, 0, 0.061, 0.205, 0.137, 0.016, alloy, M.Mirror);
    b.pop();
    b.block(0.872 * s, 0.013, -0.149, 0.191, 0.043, 1.689, alloy, M.Metal, Z.Trim, 0.016);
    for (let i = 0; i < 5; i++)
      b.block((0.818 + i * 0.031) * s, 0.036, -0.149, 0.012, 0.004, 1.65, bright, M.Paint);
    for (const z of [-0.829, 0.474]) b.block(0.649 * s, 0.012, z, 0.452, 0.039, 0.06, rim, M.Metal);
    b.block(s * 0.728, 0.397, -0.144, 0.05, 0.559, 1.415, slate, M.Fabric, Z.Trim, 0.02);
    b.block(0.689 * s, 0.43, -0.279, 0.101, 0.058, 0.499, liner, M.Fabric, Z.Trim, 0.027);
    b.block(s * 0.392, 0.284, -0.195, 0.505, 0.142, 0.484, slate, M.Fabric, Z.Trim, 0.06);
    b.seatBack(s * 0.392, 0.596, 0.084, 0.155);
    b.block(0, 0, 0, 0.474, 0.552, 0.118, liner, M.Fabric, Z.Trim, 0.053);
    for (const j of sides) {
      b.block(j * 0.189, 0, -0.028, 0.095, 0.515, 0.142, slate, M.Fabric, Z.Trim, 0.046);
      b.rod(v(j * 0.059, 0.25, 0), v(j * 0.059, 0.349, 0), 0.008, alloy);
    }
    b.block(0, 0.379, 0, 0.264, 0.186, 0.117, slate, M.Fabric, Z.Trim, 0.051);
    b.pop();
    const x = 0.348 * s;
    b.rod(v(x + 0.216, 0.737, -1.057), v(x - 0.143, 0.772, -0.997), 0.008, rim, M.Rubber);
    b.rod(v(x + 0.101, 0.763, -1.013), v(x - 0.347, 0.789, -0.989), 0.009, rubber, M.Rubber);
  }
  b.block(0, 0.265, 0.474, 1.377, 0.218, 0.313, slate, M.Fabric, Z.Trim, 0.045);
  b.block(0, 0.217, -0.313, 0.254, 0.151, 0.804, rim, M.Rubber, Z.Trim, 0.024);
  b.rod(v(0, 0.291, -0.392), v(0, 0.49, -0.306), 0.017, alloy);
  b.block(0, 0.497, -0.306, 0.068, 0.081, 0.069, rim, M.Rubber, Z.Trim, 0.032);
  b.block(0, 0.521, -0.789, 1.553, 0.342, 0.39, slate, M.Fabric, Z.Trim, 0.05);
  b.block(0, 0.653, -0.802, 1.584, 0.097, 0.417, liner, M.Fabric, Z.Trim, 0.036);
  b.block(0.392, 0.68, -0.644, 0.412, 0.217, 0.139, rubber, M.Rubber, Z.Trim, 0.041);
  b.block(0.392, 0.782, -0.679, 0.428, 0.054, 0.259, rim, M.Rubber, Z.Trim, 0.023);
  for (const x of [-0.703, -0.084, 0.084, 0.695]) {
    b.block(x, 0.624, -0.58, 0.127, 0.069, 0.042, rubber, M.Rubber, Z.Trim, 0.018);
    for (let j = 0; j < 4; j++) b.block(x, 0.605 + j * 0.013, -0.555, 0.116, 0.003, 0.014, galv, M.Metal);
  }
  for (const x of [-0.095, 0, 0.095]) {
    b.rod(v(x, 0.524, -0.612), v(x, 0.524, -0.553), 0.032, rubber, M.Rubber);
    b.ring(x, 0.524, -0.549, 0.029, 0.003, galv);
  }
  addDialFaces(b, rodeoCabin, t.engine.redlineRpm, true);
  for (const key of ['speed', 'rpm'] as const) {
    const { x, radius } = rodeoCabin.dials[key],
      d = radius * 1.94;
    mark(b, key, v(x, rodeoCabin.dialY, rodeoCabin.dialZ + 0.0045), v(d, 0, 0), v(0, d, 0));
  }
  addSteeringColumn(b, rodeoCabin);
}

// Each canopy side window has its own seal, dark backing and reflective outer
// pane. The release tabs sit on the lower edge of the hinged glass.
function hatch(b: Builder, width: number, height: number, zone: number) {
  b.block(0, 0, 0, width, height, 0.058, rubber, M.Rubber, zone, 0.028);
  b.block(0, 0, 0.025, width - 0.036, height - 0.036, 0.026, tint, M.Paint, zone, 0.012);
  b.block(0, 0, 0.039, width - 0.045, height - 0.042, 0.005, tint, M.Glass, Z.Glass);
  for (const s of sides) {
    const x = s * width * 0.339;
    b.block(x, -height * 0.353, 0.049, 0.036, 0.071, 0.021, rim, M.Rubber, Z.Trim, 0.009);
    b.rod(v(x, -height * 0.37, 0.058), v(x, -height * 0.37, 0.065), 0.009, alloy);
    b.block(x, height * 0.495, 0.018, 0.101, 0.018, 0.032, slate, M.Metal);
  }
}

// Folded aluminium drop sides with alternating ribs, over-centre latches,
// pivot bolts, hinges and a round tie rail below the edge.
function gate(b: Builder, width: number) {
  b.block(0, 0, 0, width, 0.312, 0.05, galv, M.Metal, Z.Sides, 0.012);
  for (const y of [-0.147, -0.062, 0.034, 0.143]) {
    b.block(0, y, 0.028, width, 0.029, 0.032, alloy, M.Metal, Z.Sides, 0.009);
    b.block(0, y + 0.013, 0.037, width, 0.005, 0.011, bright, M.Paint);
  }
  b.rod(v(-width * 0.485, -0.218, 0), v(width * 0.485, -0.218, 0), 0.012, alloy);
  for (const s of [-1, 0, 1]) {
    const x = s * (width * 0.5 - 0.131);
    b.block(x, -0.027, 0.045, 0.031, 0.249, 0.019, galv, M.Metal);
    b.rod(v(x - 0.048, -0.159, 0.042), v(x + 0.048, -0.159, 0.042), 0.015, bright);
    b.block(x, -0.19, 0, 0.019, 0.071, 0.023, galv, M.Metal);
    if (s) {
      b.block(x, 0.084, 0.061, 0.052, 0.068, 0.026, slate, M.Metal, Z.Trim, 0.009);
      b.block(x, 0.029, 0.079, 0.026, 0.119, 0.023, alloy, M.Metal, Z.Trim, 0.009);
      b.rod(v(x, 0.087, 0.082), v(x, 0.087, 0.097), 0.008, bright);
    }
  }
}

// The opening is a trapezoid, wider at the tailgate. Each diagonal is
// one continuous cord. The two runs meet at their knots and bow slightly
// towards the tail in the middle. There is no solid panel behind the net.
function rearNet(b: Builder, edge: T.Vector3[]) {
  const cols = 21,
    rows = 7;
  const knot = (i: number, j: number) => {
    const u = i / cols,
      t = j / rows;
    const sag = Math.sin(Math.PI * u) * Math.sin(Math.PI * t);
    return v((2 * u - 1) * (0.812 - 0.116 * t), 0.697 + 0.535 * t - 0.025 * sag, 2.572 + 0.046 * sag);
  };
  const cords = new T.Color('#1f2226');
  for (const direction of sides) {
    for (let start = 1 - rows; start < cols; start++) {
      const points: T.Vector3[] = [];
      for (let row = 0; row <= rows; row++) {
        const col = start + row;
        if (col >= 0 && col <= cols) points.push(knot(direction === 1 ? col : cols - col, row));
      }
      b.chain(points, 0.0058, cords, M.Fabric, Z.Rear);
    }
  }
  const bl = knot(0, 0),
    br = knot(cols, 0),
    tl = knot(0, rows),
    tr = knot(cols, rows);
  const out = v(0, 0, 1);
  b.tag = Z.Rear;
  face(b, [edge[0], edge[1], edge[2], tl, bl], out, white);
  face(b, [edge[6], edge[7], edge[8], br, tr], out, white);
  face(b, [tl, ...edge.slice(2, 7), tr], out, white);
  b.chain([bl, tl, tr, br, bl], 0.016, rubber, M.Fabric, Z.Rear);
  for (let i = 0; i <= cols; i += 3) {
    for (const j of [0, rows]) {
      const p = knot(i, j);
      b.block(p.x, p.y, 2.575, 0.028, 0.044, 0.026, rim, M.Fabric, Z.Rear, 0.006);
      b.rod(v(p.x, p.y, 2.588), v(p.x, p.y, 2.591), 0.006, alloy);
    }
  }
}

function trayInterior(b: Builder, front: T.Vector3[], back: T.Vector3[]) {
  const inside = new T.Color('#858b8c');
  // Inner shell, tinted side panes, front wall and ribbed floor, visible
  // through the diamond openings from both rear cameras.
  const inner = (p: T.Vector3) => v(p.x * 0.986, p.y - 0.009, p.z);
  b.tag = Z.Trim;
  press(b, [front.map(inner), back.map(inner)], v(0, -1, 0), inside, M.Fabric);
  face(b, front.map(inner), v(0, 0, 1), inside, M.Fabric);
  b.block(0, 0.968, 0.884, 1.225, 0.426, 0.029, tint, M.Fabric, Z.Trim, 0.014);
  for (let i = -5; i <= 5; i++) b.rod(v(i * 0.107, 0.765, 0.903), v(i * 0.107, 1.179, 0.903), 0.008, liner);
  for (const s of sides) {
    b.block(s * 0.826, 0.538, 1.7, 0.046, 0.291, 1.776, galv, M.Metal);
    b.push()
      .translate(s * 0.772, 0.973, 1.729)
      .rotate(0, (s * Math.PI) / 2, 0)
      .rotate(-0.222, 0, 0);
    b.block(0, 0, 0, 1.421, 0.42, 0.029, rubber, M.Rubber, Z.Trim, 0.014);
    b.block(0, 0, -0.015, 1.373, 0.369, 0.013, tint, M.Fabric);
    b.pop();
  }
  b.block(0, 0.526, 0.839, 1.659, 0.282, 0.046, galv, M.Metal);
  for (const z of [0.854, 2.55]) b.block(0, 0.682, z, 1.705, 0.03, 0.046, rim, M.Rubber);
  for (let i = -12; i <= 12; i++) b.block(i * 0.062, 0.404, 1.702, 0.011, 0.009, 1.647, galv, M.Metal);
}

function tray(b: Builder) {
  const middle = 1.701;
  b.block(0, 0.361, middle, 1.793, 0.076, 1.827, alloy, M.Metal, Z.Rear, 0.013);

  // Rounded fibreglass canopy leans in towards the ladder frame.
  b.tag = Z.Rear;
  const end = (z: number) => [
    v(-0.861, 0.674, z),
    v(-0.738, 1.218, z),
    v(-0.706, 1.265, z),
    v(-0.653, 1.283, z),
    v(0, 1.295, z),
    v(0.653, 1.283, z),
    v(0.706, 1.265, z),
    v(0.738, 1.218, z),
    v(0.861, 0.674, z),
  ];
  const a = end(0.866),
    d = end(2.568);
  face(b, a.slice(), v(0, 0, -1), white);

  press(b, [a, d], v(0, 1, 0));
  trayInterior(b, a, d);
  rearNet(b, d);
  b.push().translate(0, 0.527, 2.596);
  gate(b, 1.754);
  b.pop();
  b.block(0, 1.267, 2.571, 0.322, 0.025, 0.022, red, M.Red, Z.Rear, 0.01);
  b.block(0, 0.263, 2.519, 1.698, 0.13, 0.174, slate, M.Metal, Z.Rear, 0.016);
  b.block(0, 0.247, 2.612, 0.41, 0.158, 0.033, alloy, M.Metal, Z.Rear, 0.009);
  tagPlate(b, 0, 0.245, 2.639);
  b.block(0, 0.136, 2.546, 0.105, 0.098, 0.21, rim, M.Metal);
  b.block(0, 0.098, 2.637, 0.083, 0.043, 0.133, galv, M.Metal);
  b.rod(v(0, 0.112, 2.673), v(0, 0.153, 2.673), 0.018, alloy);
  b.push().translate(0, 0.162, 2.673);
  b.slot = M.Metal;
  b.geometry(new T.SphereGeometry(0.028, 12, 8), bright);
  b.pop();
  for (const s of sides) {
    b.push()
      .translate(0.87 * s, 0.527, middle)
      .rotate(0, (s * Math.PI) / 2, 0);
    gate(b, 1.816);
    b.pop();
    b.push()
      .translate(0.797 * s, 0.977, 1.73)
      .rotate(0, (s * Math.PI) / 2, 0)
      .rotate(-0.222, 0, 0);
    hatch(b, 1.433, 0.421, Z.Sides);
    b.pop();
    // Headboard and braces. The window guard remains visible behind the cab.
    b.rod(v(0.859 * s, 0.382, 0.791), v(0.734 * s, 1.334, 0.791), 0.032, alloy);
    b.rod(v(0.861 * s, 0.421, 1.042), v(0.762 * s, 1.187, 0.791), 0.015, galv);
    b.block(0.69 * s, 0.267, 2.613, 0.31, 0.123, 0.041, rubber, M.Rubber, Z.Rear, 0.015);
    for (const [i, col] of [bright, red, amber].entries()) {
      b.block(
        s * (0.595 + 0.096 * i),
        0.269,
        2.637,
        0.089,
        0.091,
        0.025,
        col,
        [M.Lamp, M.Red, M.Amber][i],
        Z.Rear,
        0.008,
      );
    }
    b.block(s * 0.735, 0.128, 2.513, 0.236, 0.041, 0.196, alloy, M.Metal, Z.Rear, 0.009);
    // Alloy mudguards, flexible mud flaps.
    for (const sign of sides) {
      b.push()
        .translate(s * 0.745, 0.159, 1.513 + sign * 0.459)
        .rotate(-sign * 0.34, 0, 0);
      b.block(0, 0, 0, 0.321, 0.381, 0.021, galv, M.Metal, Z.Sides, 0.009);
      b.block(s * 0.152, 0, 0, 0.015, 0.383, 0.034, alloy, M.Metal);
      b.pop();
    }
    b.block(0.745 * s, -0.135, 2.038, 0.322, 0.277, 0.02, rubber, M.Rubber);
    mark(b, 'flap', v(0.745 * s, -0.209, 2.05), v(0.283, 0, 0), v(0, 0.06, 0));
    b.block(0.665 * s, 0.169, 0.938, 0.261, 0.248, 0.285, slate, M.Metal, Z.Trim, 0.016);
    b.block(0.648 * s, 0.198, 2.274, 0.338, 0.179, 0.328, galv, M.Metal, Z.Trim, 0.018);
    b.block(0.823 * s, 0.201, 2.274, 0.025, 0.057, 0.12, rubber, M.Rubber);
    b.rod(v(0.709 * s, 1.346, 0.884), v(0.709 * s, 1.346, 2.548), 0.019, alloy);
  }
  b.block(0, 1.304, 0.793, 1.545, 0.076, 0.061, alloy, M.Metal, Z.Trim, 0.008);
  for (let k = -6; k <= 6; k++) b.rod(v(k * 0.105, 0.707, 0.792), v(k * 0.105, 1.298, 0.792), 0.007, galv);
  for (const z of [0.914, 2.508]) {
    b.chain(
      [
        v(-0.917, 0.354, z),
        v(-0.922, 0.664, z),
        v(-0.775, 1.261, z),
        v(-0.751, 1.326, z),
        v(-0.705, 1.35, z),
        v(0.705, 1.35, z),
        v(0.751, 1.326, z),
        v(0.775, 1.261, z),
        v(0.922, 0.664, z),
        v(0.917, 0.354, z),
      ],
      0.021,
      alloy,
      M.Metal,
      Z.Roof,
    );
  }
  // Square mesh on one half. The other half carries the dark solar panel.
  for (let i = 0; i < 13; i++)
    b.rod(v(-0.684 + 0.055 * i, 1.341, 0.914), v(-0.684 + 0.055 * i, 1.341, 2.508), 0.003, galv);
  for (let i = 0; i < 25; i++)
    b.rod(v(-0.701, 1.337, 0.94 + i * 0.064), v(0, 1.337, 0.94 + i * 0.064), 0.003, galv);
  b.block(0, 1.343, 1.711, 0.029, 0.026, 1.609, alloy, M.Metal);
  b.block(0.353, 1.346, 1.711, 0.667, 0.037, 1.546, galv, M.Metal, Z.Roof, 0.009);
  b.tag = Z.Roof;
  mark(b, 'solar', v(0.353, 1.366, 1.711), v(0.632, 0, 0), v(0, 0, -1.511));
  // Dual-row LED bar above the headboard.
  b.block(0, 1.394, 0.807, 1.174, 0.096, 0.111, rubber, M.Rubber, Z.Roof, 0.018);
  b.block(0, 1.396, 0.751, 1.109, 0.074, 0.009, slate, M.Metal, Z.Roof);
  for (let i = 0; i < 32; i++)
    for (const y of [1.38, 1.412]) {
      b.block((i - 15.5) * 0.034, y, 0.742, 0.026, 0.026, 0.013, bright, M.DrivingLamp, Z.Roof);
    }
}

export function rodeoBoards(i: number) {
  return buildStowedPair('maxtrax', { x: i ? 0.336 : -0.336, y: 0.415, z: 1.707, zone: Z.Trim });
}
export function buildRodeoBody(t: VehicleTuning, spare: T.BufferGeometry) {
  const b = new Builder();
  for (const s of sides) {
    b.block(0.42 * s, 0.046, 0.055, 0.092, 0.168, 4.66, rim, M.Rubber);
    b.block(0.42 * s, 0.226, 1.621, 0.094, 0.198, 1.764, slate, M.Metal);
  }
  for (const z of [0.843, 1.411, 2.374]) b.block(0, 0.297, z, 1.623, 0.078, 0.074, slate, M.Metal);
  b.block(0, -0.006, -0.43, 0.54, 0.186, 1.04, rim, M.Metal, Z.Trim, 0.029);
  b.push()
    .translate(0, 0.058, 2.135)
    .rotate(0, 0, -Math.PI / 2)
    .geometry(spare.clone(), white)
    .pop();
  bonnet(b);
  bullBar(b);
  spaceCab(b, t);
  tray(b);
  return b.build();
}

// Deep-dish black steel rims, polished locking hubs and staggered shoulders.
export function rodeoWheel(t: VehicleTuning) {
  const b = new Builder(),
    r = t.wheelRadius,
    w = t.wheelWidth;
  b.tag = Z.Trim;
  function lathe(profile: number[][], color: T.Color, slot: VehicleMaterialId) {
    b.slot = slot;
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new T.LatheGeometry(
        profile.map(([rad, x]) => new T.Vector2(rad, x)),
        48,
      ),
      color,
    );
    b.pop();
  }
  const tyre = new T.Color('#212324');
  lathe(
    [
      [0.187, -0.103],
      [0.241, -0.127],
      [0.315, -0.126],
      [0.369, -0.109],
      [r - 0.015, -0.096],
      [r - 0.015, 0.096],
      [0.369, 0.109],
      [0.315, 0.126],
      [0.241, 0.127],
      [0.187, 0.103],
    ],
    tyre,
    M.Rubber,
  );
  for (const s of sides) {
    for (let i = 0; i < 36; i++) {
      b.push()
        .rotate(((i + s * 0.19) * Math.PI) / 18, 0, 0)
        .translate(s * w * 0.32, r - 0.017, 0)
        .rotate(0, s * 0.21, 0);
      b.box(w * 0.303, 0.034, 0.046, tyre);
      b.pop();
      b.push()
        .rotate(((i - s * 0.13) * Math.PI) / 18, 0, 0)
        .translate(s * w * 0.103, r - 0.016, 0)
        .rotate(0, -s * 0.39, 0);
      b.box(w * 0.174, 0.028, 0.053, tyre);
      b.pop();
    }
    b.ring(s * 0.105, 0, 0, 0.193, 0.011, rim, M.Paint, 'x');
    for (const rad of [0.241, 0.305]) b.ring(0.126 * s, 0, 0, rad, 0.003, slate, M.Rubber, 'x');
  }
  lathe(
    [
      [0.196, 0.104],
      [0.179, 0.104],
      [0.168, 0.081],
      [0.158, 0.025],
      [0.134, 0.026],
      [0.096, 0.054],
      [0.064, 0.065],
      [0, 0.065],
    ],
    rim,
    M.Paint,
  );
  b.ring(0.107, 0, 0, 0.181, 0.003, liner, M.Metal, 'x');
  for (let i = 0; i < 8; i++) {
    b.push().rotate((i * Math.PI) / 4, 0, 0);
    b.block(0.045, 0.133, 0, 0.013, 0.039, 0.061, rubber, M.Rubber);
    b.pop();
  }
  b.rod(v(0.062, 0, 0), v(0.114, 0, 0), 0.059, galv, M.Metal);
  b.ring(0.114, 0, 0, 0.055, 0.005, bright, M.Metal, 'x');
  b.rod(v(0.115, 0, 0), v(0.123, 0, 0), 0.046, rim, M.Paint);
  for (let i = 0; i < 6; i++) {
    const y = Math.sin((i * Math.PI) / 3),
      z = Math.cos((i * Math.PI) / 3);
    b.rod(v(0.054, y * 0.075, z * 0.075), v(0.084, y * 0.075, z * 0.075), 0.013, alloy, M.Metal);
    b.rod(v(0.123, y * 0.034, z * 0.034), v(0.126, y * 0.034, z * 0.034), 0.004, galv, M.Metal);
  }
  return b.build();
}
