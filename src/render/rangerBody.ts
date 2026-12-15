import * as T from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { rangerCabin as cabin } from '../data/ranger';
import {
  VehicleBuilder as Builder,
  VehicleMaterial as M,
  BodyZone as Z,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { addDialFaces, addSteeringColumn } from './vehicleInstruments';
import { buildStowedPair } from './stowedBoards';
import { cabFrame, mirrorInsert, outline, windscreenPost, face, press, smooth } from './bodyPanels';
import { projector } from './projector';
import { mark } from './rangerFinish';

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const [silver, black, trim, slate, alloy, bright, glass, amber, red, accent, steel] = [
  '#bdc7d0',
  '#101419',
  '#222831',
  '#424b55',
  '#d7e0e6',
  '#f4fbff',
  '#13253a',
  '#ff9b25',
  '#bc131a',
  '#fb6516',
  '#808991',
].map((c) => new T.Color(c));
const sides = [-1, 1],
  front = v(0, 0, -1),
  up = v(0, 1, 0),
  rear = v(0, 0, 1);
function plate(b: Builder, y: number, z: number) {
  b.push()
    .translate(z > 0 ? 0.161 : 0, y, z)
    .rotate(0, z < 0 ? Math.PI : 0, 0);
  b.block(0, 0, 0, 0.406, 0.153, 0.03, black, M.Rubber, z < 0 ? Z.Front : Z.Rear, 0.012);
  mark(b, 'plate', v(0, 0, 0.016), v(0.38, 0, 0), v(0, 0.125, 0));
  b.pop();
}

function nose(b: Builder) {
  b.block(0, 0.376, -1.72, 1.16, 0.623, 1.4, trim, M.Rubber, Z.Front, 0.04);
  // Crown, raised shoulders and the rolled leading edge of the bonnet.
  const rows = [
    [-2.482, 0.718, 0.719, 0.838, 0.702],
    [-2.467, 0.748, 0.757, 0.873, 0.717],
    [-2.412, 0.784, 0.806, 0.897, 0.738],
    [-2.324, 0.8, 0.831, 0.919, 0.76],
    [-2.16, 0.815, 0.842, 0.927, 0.774],
    [-1.925, 0.83, 0.853, 0.939, 0.785],
    [-1.647, 0.839, 0.862, 0.938, 0.799],
    [-1.371, 0.843, 0.862, 0.931, 0.808],
    [-1.166, 0.846, 0.852, 0.92, 0.812],
  ].map(([z, h, peak, w, edge]) => {
    const half = [
      v(0, h, z),
      v(0.256, h, z + 0.004),
      v(0.345, peak - 0.004, z + 0.014),
      v(0.46, peak, z + 0.023),
      v(0.62, h - 0.006, z + 0.042),
      v(w - 0.124, h - 0.009, z + 0.059),
      v(w - 0.049, h - 0.02, z + 0.075),
      v(w, edge, z + 0.087),
    ];
    return smooth([
      ...half
        .slice(1)
        .reverse()
        .map((p) => v(-p.x, p.y, p.z)),
      ...half,
    ]);
  });
  press(b, rows, v(0, 1, -0.5), silver);
  b.chain(rows[0], 0.005, black, M.Rubber);
  for (const s of sides) {
    const out = v(s, 0, 0);
    b.chain(
      rows.map((row) => row[s < 0 ? 8 : 48]),
      0.003,
      trim,
      M.Rubber,
    );
    const rim = smooth([
      v(s * 0.952, 0.026, -2.163),
      v(s * 0.965, 0.214, -2.053),
      v(s * 0.974, 0.341, -1.879),
      v(s * 0.977, 0.39, -1.635),
      v(s * 0.976, 0.343, -1.399),
      v(s * 0.96, 0.207, -1.22),
      v(s * 0.939, 0.019, -1.119),
    ]);
    const flare = rim.map((p) => p.clone().add(v(-s * 0.008, (p.y + 0.12) * 0.167, (p.z + 1.635) * 0.085)));
    const top = rows.map((row) => row[s < 0 ? 0 : 56]),
      shoulder = [top[0]];
    [1, 1, 1, 1, 3, 4, 4, 5].forEach((n, i) => {
      for (let j = 1; j <= n; j++) shoulder.push(top[i].clone().lerp(top[i + 1], j / n));
    });
    // Pair each arch sample with the shoulder above it, wrapping around
    // the light and bumper at the front instead of fanning across the arch.
    const bumper = [
      v(0.883 * s, 0.042, -2.35),
      v(0.914 * s, 0.17, -2.355),
      v(0.925 * s, 0.391, -2.367),
      v(0.927 * s, 0.559, -2.361),
      v(0.923 * s, 0.691, -2.355),
    ];
    const guard = [...bumper, bumper[4].clone().lerp(top[2], 0.53), ...shoulder.slice(2)];
    face(b, [bumper[4], top[0], top[1], top[2]], v(s, 1, -1), silver);
    const belt = flare.map((p, i) => p.clone().lerp(guard[i], 0.36).addScaledVector(out, -0.01));
    press(b, [flare, belt, guard], out, silver);
    const rearEdge = [flare[24], top[8]];
    press(b, [rearEdge, rearEdge.map((p) => v(s * (0.931 - 0.021 * p.y), p.y, -1.065))], out, silver);
    press(b, [rim, flare], out, trim, M.Rubber);
    press(b, [rim, rim.map((p) => v(0.578 * s, p.y, p.z))], v(0, -1, 0), black, M.Rubber);
    b.chain(flare, 0.007, trim, M.Rubber);
    b.block(0.812 * s, -0.012, -1.119, 0.254, 0.214, 0.022, black, M.Rubber);
    // Recessed V6 vent behind the front arch.
    b.push()
      .translate(0.94 * s, 0.622, -1.257)
      .rotate(-0.09, 0, 0);
    b.block(0, 0, 0, 0.039, 0.264, 0.134, trim, M.Rubber, Z.Sides, 0.019);
    for (let i = -2; i <= 2; i++) b.block(0.021 * s, 0.039 * i, 0, 0.01, 0.018, 0.098, black, M.Rubber);
    mark(b, 'vent', v(s * 0.028, 0.048, 0), v(0, 0, -s * 0.089), v(0, 0.039, 0));
    b.pop();
    b.block(0.946 * s, 0.66, -1.409, 0.017, 0.048, 0.081, alloy, M.Lamp);
    // The lamp bezel and the bumper share the edge of the guard. Return the
    // last centimetres of the lamp around the corner to meet the wheel arch.
    b.tag = Z.Front;
    const p = (x: number, y: number, z: number) => v(s * x, y, z);
    const housing = bumper.slice(2).map((edge, i) => {
      const y = [0.391, 0.555, 0.704][i];
      return [p(0.48, y, -2.475), p(0.69, y, -2.442), p(0.835, y, -2.406), p(0.89, y - 0.005, -2.388), edge];
    });
    const hood = [
      rows[0][28 + s * 12],
      rows[0][28 + s * 20],
      top[0],
      top[0].clone().lerp(bumper[4], 0.57),
      bumper[4],
    ];
    const apron = [
      [
        p(0.51, 0.043, -2.431),
        p(0.687, 0.043, -2.414),
        p(0.801, 0.043, -2.394),
        p(0.86, 0.043, -2.375),
        bumper[0],
      ],
      [
        p(0.51, 0.17, -2.485),
        p(0.687, 0.17, -2.444),
        p(0.83, 0.17, -2.414),
        p(0.881, 0.17, -2.39),
        bumper[1],
      ],
      [
        p(0.51, 0.312, -2.483),
        p(0.687, 0.312, -2.449),
        p(0.83, 0.312, -2.418),
        p(0.882, 0.312, -2.394),
        bumper[1].clone().lerp(bumper[2], 0.64),
      ],
      housing[0],
    ];
    press(b, apron, v(s * 0.35, 0, -1), silver);
    press(b, housing, v(s * 0.35, 0, -1), black, M.Rubber);
    press(b, [housing[2].slice(0, 4), hood.slice(0, 4)], front, trim, M.Rubber);
    face(b, [housing[2][3], bumper[4], hood[3]], front, trim, M.Rubber);
    // Stack the two lenses inside a continuous C-shaped light guide.
    b.push()
      .translate(s * 0.71, 0.548, -2.446)
      .rotate(0, -s * 0.224, 0);
    const bezel = outline(
      [
        [-0.194, 0.14],
        [0.111, 0.14, 0.054],
        [0.177, 0.122, 0.04],
        [0.185, 0.063, 0.035],
        [0.18, -0.088, 0.029],
        [0.139, -0.144, 0.038],
        [-0.184, -0.144, 0.01],
      ],
      (x, y) => p(x, y, -0.012),
    );
    face(b, bezel, front, trim, M.Metal);
    const edge = bezel.concat(bezel[0]);
    press(b, [edge, edge.map((q) => v(q.x * 1.036, q.y * 1.048, 0.023))], front, black, M.Rubber);
    for (const y of [-0.062, 0.062]) {
      b.block(s * 0.079, y, -0.018, 0.134, 0.109, 0.025, black, M.Rubber, Z.Front, 0.012);
      projector(b, p(0.079, y, -0.033), front, 0.057, 0.044, true);
    }
    const light = outline(
      [
        [-0.143, 0.12],
        [0.12, 0.12, 0.056],
        [0.157, 0.105, 0.037],
        [0.165, 0.068, 0.026],
        [0.162, -0.077, 0.035],
        [0.132, -0.121, 0.044],
        [-0.118, -0.121],
      ],
      (x, y) => p(x, y, -0.032),
    );
    const band = (scale: number, z: number) =>
      light.map((q) => v((q.x + s * 0.05) * scale - s * 0.05, q.y * scale, z));
    const outer = band(1.093, -0.03),
      inner = band(0.899, -0.031);
    press(b, [band(1.143, -0.014), outer], front, steel, M.Metal);
    press(b, [outer, light, inner], front, bright, M.Headlamp);
    press(b, [inner, band(0.844, -0.014)], front, alloy, M.Metal);
    for (const y of [-0.091, 0.091]) {
      b.block(-s * 0.072, y, -0.018, 0.123, 0.019, 0.014, slate, M.Metal, Z.Front);
      for (let j = 0; j < 6; j++)
        b.block(-s * (0.026 + j * 0.019), y, -0.027, 0.01, 0.014, 0.006, steel, M.Metal, Z.Front);
    }
    // Slotted intake beside the lower lamp, set into the painted corner.
    b.block(0.037 * s, -0.34, -0.003, 0.224, 0.134, 0.063, trim, M.Rubber, Z.Front, 0.03);
    b.block(0.037 * s, -0.34, -0.032, 0.193, 0.103, 0.032, black, M.Rubber, Z.Front, 0.016);
    for (const j of [-1, 0, 1])
      b.block(-0.001 * s, -0.34 + j * 0.028, -0.049, 0.104, 0.008, 0.011, slate, M.Metal, Z.Front);
    projector(b, p(0.083, -0.34, -0.052), front, 0.041, 0.032, true, true);
    b.pop();
  }
  b.tag = Z.Front;
  b.block(0, 0.512, -2.418, 1.09, 0.407, 0.132, trim, M.Rubber, Z.Front, 0.042);
  mark(b, 'grille', v(0, 0.515, -2.486), v(-1.042, 0, 0), v(0, 0.37, 0));
  // The twin bars roll back towards the lamps. Both terminate inside the
  // light guide, leaving the lower grille open all the way across.
  for (const s of sides) {
    const p = (x: number, y: number, z: number) => v(s * x, y, z);
    const rail = (y: number, d: number) => [
      p(0, y, -2.52 - d),
      p(0.34, y, -2.511 - d),
      p(0.515, y, -2.501 - d),
      p(0.67, y, -2.478 - d),
      p(0.707, y, -2.471 - d),
    ];
    const ribs = [
      rail(0.482, -0.017),
      rail(0.491, 0.008),
      rail(0.513, 0.01),
      rail(0.523, 0),
      rail(0.58, 0),
      rail(0.59, 0.01),
      rail(0.612, 0.008),
      rail(0.621, -0.019),
    ];
    [trim, slate, steel, black, trim, slate, steel].forEach((col, i) =>
      press(b, [ribs[i], ribs[i + 1]], front, col, i === 3 ? M.Rubber : M.Paint),
    );
    const ends = ribs.map((r) => r[4]);
    press(b, [ends, ends.map((q) => v(q.x, q.y, -2.446))], v(s, 0, 0), trim, M.Rubber);
    // Amber marker flush with the end of the grille bar.
    for (let i = 0; i < 3; i++) {
      const x = 0.558 + i * 0.044;
      b.push()
        .translate(s * x, 0.552, -2.501 + 0.155 * (x - 0.52))
        .rotate(0, -s * 0.155, 0);
      b.block(0, 0, -0.004, 0.039, 0.014, 0.008, amber, M.Amber, Z.Front);
      b.pop();
    }
    const arc = smooth([
      p(0, 0.332, -2.492),
      p(0.365, 0.338, -2.492),
      p(0.473, 0.402, -2.492),
      p(0.497, 0.48, -2.493),
    ]);
    const outer = arc.map((q) => v(q.x * 1.133, q.y * 1.38 - 0.184, -2.501));
    press(b, [arc, outer], front, trim, M.Paint);
    b.chain(arc, 0.008, slate, M.Metal, Z.Front);
    // Wrap a single folded section from the grille shoulder down to the
    // lower lip, closing the face and the two returns against the bumper.
    const corners = [
      [0.49, 0.564, 0.485, -2.509],
      [0.464, 0.568, 0.397, -2.516],
      [0.466, 0.576, 0.352, -2.521],
      [0.551, 0.634, 0.188, -2.526],
      [0.574, 0.646, 0.132, -2.523],
      [0.564, 0.635, 0.074, -2.49],
      [0.55, 0.601, 0.047, -2.459],
    ];
    const line = (t: number, d: number) =>
      corners.map(([a, c, y, z]) => p(T.MathUtils.lerp(a, c, t), y, z + d));
    const folds = [
      line(0, 0.055),
      line(0.03, 0.009),
      line(0.18, 0),
      line(0.84, 0.012),
      line(0.99, 0.029),
      line(1, 0.105),
    ];
    [black, slate, trim, slate, black].forEach((col, i) =>
      press(b, [folds[i], folds[i + 1]], v((i - 2) * s, 0, -1), col, i === 2 ? M.Paint : M.Metal),
    );
  }
  b.block(0, 0.218, -2.43, 1.123, 0.246, 0.118, black, M.Rubber, Z.Front, 0.036);
  for (let i = 0; i < 5; i++)
    b.block(0, 0.178 + i * 0.032, -2.495, 1.108 - i * 0.03, 0.013, 0.026, trim, M.Paint, Z.Front);
  b.block(0, 0.06, -2.369, 1.777, 0.104, 0.157, trim, M.Rubber, Z.Front, 0.044);
  const plateRows = [
    [0.554, 0.035, -2.38],
    [0.568, 0.055, -2.486],
    [0.581, 0.126, -2.534],
    [0.568, 0.149, -2.531],
    [0.55, 0.154, -2.484],
  ].map(([x, y, z]) => [v(-x, y, z + 0.013), v(-0.413, y, z), v(0.413, y, z), v(x, y, z + 0.013)]);
  [trim, steel, slate, trim].forEach((col, i) =>
    press(b, plateRows.slice(i, i + 2), front, col, i === 1 ? M.Paint : M.Metal),
  );
  for (const s of sides) {
    for (const x of [0.225, 0.302, 0.379]) {
      const slot = [
        v(s * (x - 0.029), 0.111, -2.53),
        v(s * (x + 0.015), 0.111, -2.53),
        v(s * (x + 0.036), 0.072, -2.505),
        v(s * (x - 0.009), 0.072, -2.505),
      ];
      face(b, slot, front, trim, M.Rubber);
    }
    b.rod(v(s * 0.485, 0.108, -2.502), v(s * 0.485, 0.108, -2.523), 0.011, black, M.Metal, Z.Front);
  }
  b.block(0, 0.159, -2.522, 0.239, 0.034, 0.036, black, M.Rubber, Z.Front, 0.011);
  b.block(0, 0.159, -2.541, 0.2, 0.012, 0.005, steel, M.Metal, Z.Front);
  plate(b, 0.27, -2.525);
  mark(b, 'ford', v(0, 0.552, -2.548), v(-0.294, 0, 0), v(0, 0.12, 0));
}

function doubleCab(b: Builder, t: VehicleTuning) {
  b.block(0, 0.094, 0.019, 1.768, 0.158, 2.191, silver, M.Paint, Z.Sides, 0.047);
  b.block(0, 0.448, -1.025, 1.769, 0.736, 0.157, trim, M.Fabric);
  b.block(0, 0.572, 1.051, 1.743, 0.991, 0.123, silver, M.Paint, Z.Sides, 0.052);
  b.block(0, 1.058, 1.042, 1.561, 0.414, 0.089, glass, M.Glass, Z.Glass, 0.023);
  b.tag = Z.Roof;
  const roof = [
    [-0.438, 1.271],
    [-0.357, 1.304],
    [-0.204, 1.327],
    [0.416, 1.335],
    [0.885, 1.324],
    [1.02, 1.296],
    [1.076, 1.227],
  ].map(([z, h]) =>
    smooth([
      v(-0.808, h - (z === -0.438 ? 0.008 : 0.038), z),
      v(-0.749, h - 0.012, z),
      v(0, h, z),
      v(0.749, h - 0.012, z),
      v(0.808, h - (z === -0.438 ? 0.008 : 0.038), z),
    ]),
  );
  press(b, roof, up, silver);
  b.block(0, 1.266, 0.352, 1.526, 0.032, 1.407, trim, M.Fabric, Z.Trim, 0.024);
  b.block(0, 1.243, -0.371, 1.536, 0.032, 0.114, trim, M.Fabric, Z.Trim, 0.02);
  const base = (s: number) => v(0.875 * s, 0.822, -1.144),
    top = (s: number) => v(0.775 * s, 1.244, -0.438);
  b.tag = Z.Glass;
  face(b, [base(-1), base(1), top(1), top(-1)], front, glass, M.Glass);
  b.rod(base(-1), base(1), 0.023, black, M.Rubber);
  b.rod(top(-1), top(1), 0.012, black, M.Rubber);
  press(b, [roof[0], roof[0].map((p) => v(p.x * 0.96, 1.244, -0.438))], front, silver);
  for (const s of sides) {
    const out = v(s, 0, 0),
      side = (y: number, z: number) => v((0.907 - 0.187 * (y - 0.8)) * s, y, z);
    const skin = (z: number) => {
      const relief =
        0.01 * T.MathUtils.smoothstep(z, -1.09, -0.43) * (1 - T.MathUtils.smoothstep(z, 0.64, 1.104));
      const line = 0.45 + 0.023 * z;
      return [
        [0.864, 0.026],
        [0.898, 0.066],
        [0.914, 0.194],
        [0.923 - relief, 0.32],
        [0.924 - relief, line - 0.029],
        [0.925 - relief, line],
        [0.929, line + 0.046],
        [0.931, 0.657],
        [0.924, 0.737],
        [0.913, 0.788],
        [0.904, 0.814],
      ].map(([x, y]) => v(s * x, y, z));
    };
    const doors = [
      -1.09, -1.065, -0.923, -0.771, -0.59, -0.43, 0.08, 0.64, 0.82, 0.938, 1.014, 1.078, 1.105,
    ].map(skin);
    b.tag = Z.Sides;
    press(
      b,
      doors.map((row) => row.slice(0, 6)),
      out,
      silver,
    );
    press(
      b,
      doors.map((row) => row.slice(5)),
      out,
      silver,
    );

    // A narrow painted reveal for each shut line, following the stamped panel.
    for (const z of [-1.065, 0.08, 1.078]) {
      const seam = skin(z).map((p) => p.addScaledVector(out, 0.0015));
      press(b, [seam, seam.map((p) => p.clone().add(v(0, 0, 0.007)))], out, trim, M.Rubber);
    }
    b.block(0.839 * s, 0.428, 0.025, 0.055, 0.765, 2.151, trim, M.Fabric);
    b.block(0.841 * s, 0.789, 0.017, 0.096, 0.049, 2.153, trim, M.Fabric, Z.Trim, 0.014);
    const frontPane = outline(
      [
        [0.821, -0.966, 0.05],
        [1.158, -0.41, 0.051],
        [1.221, -0.28, 0.087],
        [1.231, 0.015, 0.02],
        [0.821, 0.015, 0.014],
      ],
      side,
    );
    const backPane = outline(
      [
        [0.821, 0.151, 0.014],
        [1.231, 0.151, 0.019],
        [1.224, 0.903, 0.054],
        [0.94, 0.973, 0.089],
        [0.846, 0.862, 0.055],
        [0.823, 0.68, 0.047],
      ],
      side,
    );
    const header = roof.map((row) => row[s < 0 ? 0 : 16]);
    const post = side(0.807, -1.125);
    const edge = header.map((p) => side(p.y - 0.016, p.z));
    cabFrame(b, out, [post, ...edge, side(0.804, 1.105)], [frontPane, backPane], silver, black, glass);
    press(b, [header, edge], v(s, 1, 0), silver);
    face(b, [top(s), header[0], edge[0]], front, silver);
    face(
      b,
      backPane.map((p) => p.clone().addScaledVector(out, -0.014)),
      out,
      glass,
    );
    windscreenPost(b, out, base(s), top(s), post, edge, silver, trim);
    const pillar = (y: number, z: number) => side(y, z).addScaledVector(out, 0.002);
    face(
      b,
      [pillar(0.811, 0.013), pillar(1.243, 0.013), pillar(1.243, 0.152), pillar(0.811, 0.152)],
      out,
      trim,
      M.Rubber,
    );
    b.rod(pillar(0.811, 0.082), pillar(1.243, 0.082), 0.004, black, M.Rubber);
    face(b, [pillar(0.811, -1.058), pillar(0.927, -0.814), pillar(0.811, -0.775)], out, black, M.Rubber);
    b.rod(side(0.811, -1.027), side(0.811, 0.731), 0.012, black, M.Rubber);
    for (const z of [-0.119, 0.839]) {
      b.block(0.931 * s, 0.705, z, 0.021, 0.069, 0.149, slate, M.Metal, Z.Trim, 0.01);
      b.block(0.953 * s, 0.704, z, 0.049, 0.036, 0.216, silver, M.Paint, Z.Trim, 0.017);
      b.block(0.979 * s, 0.705, z - 0.069, 0.006, 0.009, 0.013, trim, M.Rubber);
    }
    b.rod(side(0.826, -0.871), v(1.026 * s, 0.881, -0.812), 0.038, black, M.Rubber);
    b.push()
      .translate(1.048 * s, 0.933, -0.821)
      .rotate(0, -s * 0.216, 0);
    b.block(0, 0, 0, 0.25, 0.161, 0.151, trim, M.Paint, Z.Trim, 0.063);
    b.block(0, -0.043, -0.006, 0.252, 0.048, 0.144, black, M.Rubber, Z.Trim, 0.023);
    b.block(0, -0.023, -0.076, 0.198, 0.013, 0.011, alloy, M.Lamp);
    mirrorInsert(b, 0.215, 0.121, 0.083, 0.039, black);
    b.pop();
    b.block(0.929 * s, -0.019, 0.016, 0.208, 0.054, 2.188, trim, M.Rubber, Z.Trim, 0.025);
    b.block(1.026 * s, -0.029, 0.016, 0.014, 0.014, 2.106, steel, M.Metal);
    for (let i = 0; i < 37; i++)
      b.block(0.946 * s, 0.011, -0.998 + i * 0.056, 0.15, 0.008, 0.019, slate, M.Rubber);
    for (const z of [-0.777, 0.747]) b.block(0.664 * s, -0.024, z, 0.526, 0.046, 0.079, black, M.Metal);
    b.chain(
      smooth(
        [
          [-0.342, 1.295],
          [-0.244, 1.353],
          [-0.031, 1.367],
          [0.816, 1.365],
          [0.961, 1.337],
          [1.004, 1.28],
        ].map(([z, y]) => v(s * 0.688, y, z)),
      ),
      0.024,
      steel,
      M.Metal,
      Z.Roof,
    );
    const x = 0.415 * s;
    b.rod(v(x + 0.241, 0.85, -1.145), v(x - 0.222, 0.868, -1.09), 0.009, black, M.Rubber);
    for (const z of [0.112, 0.942]) {
      b.block(x, 0.315, z - 0.249, 0.518, 0.158, 0.489, trim, M.Fabric, Z.Trim, 0.06);
      b.seatBack(x, 0.674, z, 0.154);
      b.block(0, 0, 0, 0.488, 0.612, 0.146, trim, M.Fabric, Z.Trim, 0.056);
      b.block(0, 0.416, 0, 0.276, 0.189, 0.148, trim, M.Fabric, Z.Trim, 0.054);
      for (const i of sides)
        b.rod(v(i * 0.175, -0.219, -0.078), v(i * 0.165, 0.234, -0.078), 0.005, accent, M.Fabric);
      b.pop();
    }
  }
  // Right-hand drive, portrait trail display, orange cabin trim and live instruments.
  b.block(0, 0.602, -0.853, 1.721, 0.391, 0.481, trim, M.Fabric, Z.Trim, 0.053);
  b.block(0, 0.723, -0.834, 1.775, 0.131, 0.483, slate, M.Fabric, Z.Trim, 0.045);
  b.block(0, 0.696, -0.586, 1.66, 0.008, 0.019, accent, M.Fabric);
  b.block(0.415, 0.752, -0.621, 0.443, 0.211, 0.104, black, M.Rubber, Z.Trim, 0.04);
  b.block(0.415, 0.856, -0.683, 0.456, 0.028, 0.291, trim, M.Rubber, Z.Trim, 0.014);
  for (const x of [-0.753, -0.163, 0.161, 0.754]) {
    b.block(x, 0.663, -0.58, 0.084, 0.192, 0.054, black, M.Rubber, Z.Trim, 0.021);
    for (let j = -2; j <= 2; j++) b.block(x + j * 0.013, 0.661, -0.549, 0.004, 0.144, 0.012, steel, M.Metal);
  }
  b.block(0, 0.594, -0.564, 0.244, 0.382, 0.079, black, M.Rubber, Z.Trim, 0.024);
  mark(b, 'screen', v(0, 0.621, -0.523), v(0.204, 0, 0), v(0, 0.304, 0));
  b.block(0, 0.278, -0.128, 0.284, 0.149, 0.769, trim, M.Rubber, Z.Trim, 0.028);
  b.block(0, 0.41, -0.304, 0.099, 0.152, 0.094, black, M.Rubber, Z.Trim, 0.039);
  addDialFaces(b, cabin, t.engine.redlineRpm, true);
  for (const key of ['speed', 'rpm'] as const) {
    const { x, radius } = cabin.dials[key],
      d = radius * 1.94;
    mark(b, key, v(x, cabin.dialY, cabin.dialZ + 0.0045), v(d, 0, 0), v(0, d, 0));
  }
  addSteeringColumn(b, cabin);
}

// Full-length service canopy. The upper doors taper towards the roof rack.
function canopy(b: Builder, spare: T.BufferGeometry) {
  const section = (z: number) =>
    [
      [-0.956, 0.41],
      [0.956, 0.41],
      [0.956, 0.768],
      [0.808, 1.386],
      [-0.808, 1.386],
      [-0.956, 0.768],
    ].map(([x, y]) => v(x, y, z));
  const a = section(1.171),
    d = section(2.848);
  b.tag = Z.Rear;
  face(b, d.slice(), rear, silver);
  face(b, a.slice(), front, trim);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    face(b, [a[i], d[i], d[j], a[j]], v(a[j].y - a[i].y, a[i].x - a[j].x, 0), i === 3 ? alloy : trim);
  }
  b.chain([...d, d[0]], 0.023, trim, M.Rubber);
  b.block(0, 0.396, 2.01, 1.946, 0.092, 1.716, trim, M.Paint, Z.Rear, 0.021);
  b.block(0, 0.891, 2.87, 1.359, 0.802, 0.043, slate, M.Metal, Z.Rear, 0.02);
  b.block(0, 0.891, 2.897, 1.313, 0.752, 0.032, silver, M.Paint, Z.Rear, 0.015);
  // Hatch hinges and the recessed fastener on the free side of the spare.
  for (const x of [-0.484, 0.484]) {
    b.block(x, 1.267, 2.91, 0.153, 0.046, 0.019, trim, M.Metal, Z.Rear, 0.009);
    b.rod(v(x - 0.076, 1.268, 2.924), v(x + 0.076, 1.268, 2.924), 0.012, steel, M.Metal);
  }
  b.block(0.446, 0.616, 2.918, 0.143, 0.114, 0.025, black, M.Rubber, Z.Rear, 0.012);
  b.block(0.446, 0.624, 2.933, 0.105, 0.039, 0.018, slate, M.Metal, Z.Rear, 0.008);
  b.rod(v(0.446, 0.59, 2.929), v(0.446, 0.59, 2.936), 0.009, alloy);
  b.block(0, 1.358, 2.867, 0.415, 0.034, 0.023, red, M.Red, Z.Rear, 0.011);
  // Rear carrier with a full-size matching spare and two support arms.
  for (const x of [-0.624, -0.214]) b.rod(v(x, 0.404, 2.888), v(-0.41, 0.898, 3.006), 0.034, trim);
  b.push()
    .translate(-0.41, 0.899, 3.047)
    .rotate(0, -Math.PI / 2, 0)
    .geometry(spare.clone(), bright)
    .pop();
  b.block(-0.41, 0.899, 3.179, 0.146, 0.074, 0.022, trim, M.Paint, Z.Rear, 0.01);
  mark(b, 'ford', v(-0.41, 0.899, 3.191), v(0.128, 0, 0), v(0, 0.052, 0));
  b.block(0.426, 1.134, 2.919, 0.423, 0.084, 0.022, black, M.Rubber, Z.Rear, 0.011);
  mark(b, 'badge', v(0.426, 1.134, 2.931), v(0.403, 0, 0), v(0, 0.067, 0));
  b.block(0, 0.264, 2.759, 1.826, 0.177, 0.172, trim, M.Paint, Z.Rear, 0.033);
  plate(b, 0.266, 2.856);
  b.block(0, 0.091, 2.763, 0.104, 0.098, 0.538, trim, M.Metal);
  b.rod(v(0, 0.091, 3.01), v(0, 0.146, 3.01), 0.019, steel);
  b.push()
    .translate(0, 0.151, 3.01)
    .geometry(new T.SphereGeometry(0.03, 12, 8), alloy)
    .pop();
  for (const s of sides) {
    b.tag = Z.Sides;
    const lower = (z: number) => v(0.968 * s, 0.76, z),
      upper = (z: number) => v(0.829 * s, 1.355, z);
    face(b, [lower(1.216), upper(1.216), upper(2.808), lower(2.808)], v(s, 0.2, 0), alloy);
    b.block(0.954 * s, 0.605, 2.012, 0.033, 0.312, 1.594, silver, M.Paint, Z.Sides, 0.014);
    for (const z of [1.316, 2.707])
      for (const height of [0.13, 0.86]) {
        const stud = lower(z).lerp(upper(z), height);
        b.rod(stud, stud.clone().add(v(0.005 * s, 0.001, 0)), 0.009, steel, M.Metal);
      }
    for (const z of [1.473, 2.546]) {
      b.block(0.982 * s, 0.58, z, 0.036, 0.145, 0.136, black, M.Rubber, Z.Trim, 0.018);
      b.block(1.002 * s, 0.58, z, 0.018, 0.103, 0.094, trim, M.Metal);
      b.block(1.012 * s, 0.586, z, 0.009, 0.038, 0.063, black, M.Rubber);
      b.rod(v(s * 1.012, 0.552, z), v(s * 1.018, 0.552, z), 0.009, alloy);
    }
    b.block(0.813 * s, 1.42, 2.008, 0.041, 0.099, 1.794, alloy, M.Metal, Z.Roof, 0.016);
    for (let i = 0; i < 18; i++)
      for (const off of [0, 0.036]) {
        const z = 1.182 + 0.095 * i + off;
        b.rod(v(0.833 * s, 1.425, z), v(0.839 * s, 1.425, z), 0.017, black, M.Rubber);
      }
    b.block(0.553 * s, 1.413, 2.008, 0.053, 0.048, 1.745, trim, M.Rubber, Z.Roof);
    for (const sign of sides) {
      b.push()
        .translate(0.8 * s, 0.186, 1.635 + sign * 0.493)
        .rotate(-sign * 0.388, 0, 0);
      b.block(0, 0, 0, 0.362, 0.435, 0.035, trim, M.Rubber);
      b.block(s * 0.174, 0, 0, 0.022, 0.443, 0.066, slate, M.Paint);
      b.pop();
    }
    b.block(0.796 * s, -0.123, 2.211, 0.36, 0.309, 0.027, black, M.Rubber);
    const toolbox = [
      [2.14, 0.349],
      [2.768, 0.349],
      [2.68, 0.162],
      [2.26, 0.079],
    ].map(([z, y]) => v(s * 0.93, y, z));
    face(b, toolbox, v(s, 0, 0), silver);
    b.block(0.777 * s, 0.261, 2.46, 0.293, 0.191, 0.481, slate, M.Metal, Z.Trim, 0.027);
    b.block(0.939 * s, 0.237, 2.432, 0.026, 0.079, 0.095, black, M.Rubber, Z.Trim, 0.012);
    for (const [i, col] of [bright, red, red].entries()) {
      const x = s * (0.481 + 0.146 * i);
      b.rod(v(x, 0.269, 2.836), v(x, 0.269, 2.859), 0.071, black, M.Rubber);
      b.rod(v(x, 0.269, 2.86), v(x, 0.269, 2.87), 0.058, col, i ? M.Red : M.Lamp);
      b.ring(x, 0.269, 2.871, 0.042, 0.007, i === 2 ? amber : alloy, i === 2 ? M.Amber : M.Metal);
    }
  }
  for (let j = 0; j < 12; j++)
    b.block(0, 1.449, 1.176 + 0.151 * j, 1.623, 0.024, 0.074, trim, M.Metal, Z.Roof, 0.009);
}
export function rangerBoards(i: number) {
  return buildStowedPair('maxtrax', { x: i ? 0.356 : -0.356, y: 0.479, z: 2.013, zone: Z.Trim });
}
export function buildRangerBody(t: VehicleTuning, spare: T.BufferGeometry) {
  const b = new Builder();
  for (const s of sides) {
    b.block(0.436 * s, 0.048, 0.098, 0.096, 0.168, 4.88, trim, M.Rubber);
    b.block(0.436 * s, 0.212, 1.983, 0.101, 0.223, 1.623, slate, M.Metal);
  }
  for (const z of [1.201, 1.784, 2.477]) b.block(0, 0.338, z, 1.76, 0.073, 0.075, trim, M.Metal);
  b.block(0, 0, -0.413, 0.584, 0.184, 1.02, trim, M.Metal, Z.Trim, 0.033);
  nose(b);
  doubleCab(b, t);
  canopy(b, spare);
  return b.build();
}

export function rangerWheel(t: VehicleTuning) {
  const b = new Builder(),
    r = t.wheelRadius,
    w = t.wheelWidth;
  const tyre = new T.Color('#25282a');
  const lathe = (profile: number[][], color: T.Color, slot: VehicleMaterialId) => {
    b.slot = slot;
    b.push()
      .rotate(0, 0, -Math.PI / 2)
      .geometry(
        new T.LatheGeometry(
          profile.map(([rad, x]) => new T.Vector2(rad, x)),
          48,
        ),
        color,
      )
      .pop();
  };
  lathe(
    [
      [0.214, -0.119],
      [0.284, -0.143],
      [0.365, -0.137],
      [r - 0.018, -0.104],
      [r - 0.018, 0.104],
      [0.365, 0.137],
      [0.284, 0.143],
      [0.214, 0.119],
    ],
    tyre,
    M.Rubber,
  );
  for (const s of sides) {
    b.slot = M.Rubber;
    for (let i = 0; i < 36; i++) {
      b.push()
        .rotate(((i + s * 0.22) * Math.PI) / 18, 0, 0)
        .translate(w * s * 0.329, r - 0.019, 0)
        .rotate(0, 0.242 * s, 0)
        .box(0.093, 0.039, 0.051, tyre)
        .pop();
      b.push()
        .rotate(((i - s * 0.146) * Math.PI) / 18, 0, 0)
        .translate(w * s * 0.111, r - 0.018, 0)
        .rotate(0, -0.35 * s, 0)
        .box(0.062, 0.036, 0.052, tyre)
        .pop();
    }
    b.ring(0.14 * s, 0, 0, 0.292, 0.003, slate, M.Rubber, 'x');
    b.ring(0.126 * s, 0, 0, 0.224, 0.009, trim, M.Paint, 'x');
  }
  lathe(
    [
      [0.227, 0.125],
      [0.202, 0.12],
      [0.188, 0.08],
      [0.18, 0.041],
      [0, 0.041],
    ],
    black,
    M.Rubber,
  );
  b.ring(0.124, 0, 0, 0.208, 0.004, slate, M.Metal, 'x');
  b.rod(v(0.034, 0, 0), v(0.112, 0, 0), 0.092, trim, M.Paint);
  for (let i = 0; i < 12; i++) {
    b.push().rotate((i * Math.PI) / 6, 0, 0);
    b.block(0.091, 0.138, 0, 0.051, 0.131, 0.058, trim, M.Paint, Z.Trim, 0.012);
    b.block(0.117, 0.134, 0, 0.018, 0.084, 0.042, black, M.Paint, Z.Trim, 0.009);
    b.rod(v(0.121, 0.21, 0), v(0.131, 0.21, 0), 0.005, steel);
    if (i % 2 === 0) b.rod(v(0.109, 0.073, 0), v(0.126, 0.073, 0), 0.011, steel);
    b.pop();
  }
  b.rod(v(0.112, 0, 0), v(0.138, 0, 0), 0.058, black, M.Paint);
  b.ring(0.138, 0, 0, 0.051, 0.004, slate, M.Metal, 'x');
  return b.build();
}
