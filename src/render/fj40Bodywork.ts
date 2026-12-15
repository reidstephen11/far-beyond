import { movingWipers } from './wipers';
import * as T from 'three';
import { VehicleBuilder, VehicleMaterial as M, BodyZone as Z } from './vehicleGeometry';
import { loft } from './fj40Panels';
import type { Livery } from './vehicleBody';

const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const seal = new T.Color(0x222320),
  steel = new T.Color(0xb4b2a6),
  dark = new T.Color(0x101110);
export const lampShift = { x: 0.012, y: 0.01, z: -0.021 };

// Rounded profiles for the openings and the folded flanges.
function outline(left: number, right: number, base: number, top: number, r: number) {
  const s = new T.Shape();
  s.moveTo(left + r, base);
  s.lineTo(right - r, base);
  s.absarc(right - r, base + r, r, -Math.PI / 2, 0, false);
  s.lineTo(right, top - r);
  s.absarc(right - r, top - r, r, 0, Math.PI / 2, false);
  s.lineTo(left + r, top);
  s.absarc(left + r, top - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(left, base + r);
  s.absarc(left + r, base + r, r, Math.PI, 1.5 * Math.PI, false);
  s.closePath();
  return s;
}

function pressing(s: T.Shape, z: number, depth: number, bevel: number) {
  return new T.ExtrudeGeometry(s, {
    depth,
    steps: 1,
    curveSegments: 5,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  }).translate(0, 0, z);
}

export function addNose(b: VehicleBuilder, livery: Livery, lift: number) {
  const paint = livery.body;
  b.push().translate(0, lift, 0);
  b.tag = Z.Front;
  // Cross-sections run from the turned front edge back into the scuttle.
  // The raised centre narrows towards the intake, flanked by lower shoulders.
  const stations = [
    [-1.708, 0.641, 0.049, 0.498],
    [-1.703, 0.653, 0.049, 0.51],
    [-1.69, 0.667, 0.048, 0.521],
    [-1.658, 0.677, 0.047, 0.528],
    [-1.59, 0.682, 0.046, 0.531],
    [-1.46, 0.686, 0.044, 0.533],
    [-1.22, 0.692, 0.043, 0.535],
    [-0.95, 0.698, 0.041, 0.537],
    [-0.71, 0.706, 0.033, 0.54],
    [-0.615, 0.709, 0.031, 0.541],
    [-0.554, 0.711, 0.029, 0.542],
    [-0.536, 0.708, 0.028, 0.541],
    [-0.525, 0.702, 0.026, 0.539],
    [-0.513, 0.68, 0.023, 0.532],
  ];
  const rows = stations.map(([z, y, crown, w]) => {
    const a = 0.206 + (z + 1.71) * 0.064;
    const h = [
      [0, y + crown + 0.009],
      [a * 0.45, y + crown + 0.007],
      [a * 0.81, y + crown + 0.004],
      [a * 0.94, y + crown],
      [a, y + crown * 0.87],
      [a + 0.023, y + crown * 0.45],
      [a + 0.042, y + crown * 0.19],
      [a + 0.071, y + 0.003],
      [0.402, y + 0.002],
      [w - 0.064, y],
      [w - 0.042, y - 0.003],
      [w - 0.023, Math.max(y - 0.012, 0.637)],
      [w - 0.009, Math.max(y - 0.026, 0.636)],
      [w - 0.002, 0.635 + (y - 0.64) * 0.39],
      [w, 0.632],
      [w - 0.004, 0.629],
    ];
    const section = h.map(([x, H]) => v(x, H, z));
    return [
      ...section
        .slice(1)
        .reverse()
        .map((p) => v(-p.x, p.y, z)),
      ...section,
    ];
  });
  b.slot = M.Paint;
  b.geometry(loft(rows, false), paint);
  // The front face folds over a recessed black inlet rather than closing the
  // entire raised section. The dark backing and narrow vertical ribs sit inside.
  const nose = rows[0];
  const lower = nose.map((p) =>
    v(p.x, 0.628 + 0.047 * (1 - T.MathUtils.smoothstep(Math.abs(p.x), 0.171, 0.234)), p.z + 0.006),
  );
  b.geometry(loft([nose, lower], true), paint);
  b.geometry(
    loft([lower, lower.map((p) => v(p.x, p.y - 0.003, -1.678))], true),
    paint.clone().multiplyScalar(0.55),
  );
  b.block(0, 0.648, -1.681, 0.487, 0.058, 0.009, dark, M.Rubber, Z.Front);
  for (let i = -11; i <= 11; i++)
    b.block(i * 0.017, 0.65, -1.688, 0.004, 0.044, 0.007, seal, M.Rubber, Z.Front);
  // Close the rear edge at the cab and give the lid a continuous rubber seam.
  const tail = rows[rows.length - 1];
  b.geometry(loft([tail, tail.map((p) => v(p.x, 0.611, p.z))], false), paint);
  b.block(0, 0.619, -1.11, 1.056, 0.014, 1.154, seal, M.Rubber, Z.Front);
  b.block(0, 0.525, -1.124, 1.054, 0.183, 1.096, paint, M.Paint, Z.Front, 0.011);
  const front = outline(-0.522, 0.522, 0.225, 0.609, 0.052);
  front.holes.push(outline(-0.215, 0.215, 0.387, 0.583, 0.021));
  for (const sign of [-1, 1]) {
    const center = sign * 0.147;
    front.holes.push(outline(center - 0.111, center + 0.111, 0.276, 0.339, 0.021));
  }
  b.slot = M.Paint;
  b.geometry(pressing(front, -1.677, 0.073, 0.006), paint);
  b.block(0, 0.309, -1.599, 0.56, 0.104, 0.015, dark, M.Rubber, Z.Front);
  b.block(0, 0.485, -1.689, 0.436, 0.198, 0.007, dark, M.Rubber, Z.Front);
  // The mid-seventies bezel wraps around the two round lamps. Keep the
  // original mesh insert, lettering, working lights and their mounting points.
  const mask = outline(-0.487, 0.487, 0.362, 0.608, 0.113);
  mask.holes.push(outline(-0.211, 0.211, 0.394, 0.576, 0.019));
  for (const sign of [-1, 1]) {
    const hole = new T.Path();
    hole.absarc(sign * 0.347, 0.485, 0.108, 0, Math.PI * 2, true);
    mask.holes.push(hole);
  }
  b.slot = M.Paint;
  b.geometry(pressing(mask, -1.704, 0.019, 0.004), new T.Color(0xf7f5eb));
  for (const sign of [-1, 1]) {
    const x = sign * 0.347;
    b.ring(x, 0.485, -1.709, 0.103, 0.006, seal, M.Rubber, 'z', Z.Front);
    b.ring(x, 0.485, -1.714, 0.096, 0.005, steel, M.Metal, 'z', Z.Front);
    for (const y of [0.383, 0.587])
      b.rod(v(sign * 0.226, y, -1.705), v(sign * 0.226, y, -1.714), 0.006, steel, M.Metal, Z.Front);
    // Quarter-turn catches, the rear vents and the two folding screen rests.
    const u = sign * 0.546;
    for (const y of [0.563, 0.654])
      b.block(sign * 0.534, y, -1.492, 0.03, 0.022, 0.047, steel, M.Metal, Z.Front, 0.005);
    b.rod(v(u, 0.562, -1.492), v(u, 0.661, -1.492), 0.011, seal, M.Rubber, Z.Front);
    b.block(u, 0.665, -1.492, 0.024, 0.014, 0.052, seal, M.Rubber, Z.Front);
    for (let j = 0; j < 6; j++) {
      const z = -0.724 - 0.021 * j;
      b.block(
        sign * 0.474,
        0.703 + (z + 0.72) * 0.03,
        z,
        0.059,
        0.006,
        0.009,
        paint.clone().multiplyScalar(0.35),
        M.Paint,
        Z.Front,
      );
    }
    const h = sign * 0.225;
    b.block(h, 0.745, -0.875, 0.056, 0.014, 0.126, paint, M.Paint, Z.Front);
    b.block(h, 0.755, -0.869, 0.034, 0.021, 0.088, paint, M.Paint, Z.Front, 0.008);
    b.block(h, 0.768, -0.862, 0.028, 0.009, 0.05, seal, M.Rubber, Z.Front);
    b.block(
      sign * 0.531,
      0.545,
      -1.215,
      0.009,
      0.025,
      0.201,
      paint.clone().multiplyScalar(0.52),
      M.Paint,
      Z.Front,
    );
    b.block(sign * 0.537, 0.548, -1.215, 0.006, 0.011, 0.186, steel, M.Metal, Z.Front);
  }
  b.pop();
}

// All cab pieces, glass and seals use the same change in screen rake. The
// lower edge stays fixed at the dash. The side taper ends at the rain rail.
export function cabFit(p: T.Vector3) {
  const t = T.MathUtils.clamp((p.y - 0.83) / 0.505, 0, 1);
  p.z += 0.024 * t * (1 - T.MathUtils.smoothstep(p.z, -0.2, 0.31));
  p.x *= 1 - 0.013 * t;
  return p;
}

function hardtop(b: VehicleBuilder, roof: T.Color) {
  // A narrow turned lip, a rounded front brow and the much larger radii at
  // the back. Close the crown with a small flat section under the rack.
  const loop = (w: number, front: number, rear: number, y: number, rf: number, rr: number) => {
    const row: T.Vector3[] = [];
    for (const [x, z, r, base] of [
      [w - rf, front + rf, rf, -1],
      [w - rr, rear - rr, rr, 0],
      [-w + rr, rear - rr, rr, 1],
      [-w + rf, front + rf, rf, 2],
    ]) {
      for (let i = 0; i <= 8; i++) {
        const a = (base + i / 8) * Math.PI * 0.5;
        row.push(v(x + r * Math.cos(a), y, z + r * Math.sin(a)));
      }
    }
    return row;
  };
  const rows = [
    loop(0.746, -0.291, 1.884, 1.316, 0.068, 0.21),
    loop(0.769, -0.312, 1.901, 1.322, 0.075, 0.217),
    loop(0.774, -0.315, 1.904, 1.331, 0.079, 0.219),
    loop(0.773, -0.313, 1.902, 1.341, 0.078, 0.219),
    loop(0.763, -0.305, 1.899, 1.346, 0.08, 0.218),
    loop(0.754, -0.288, 1.896, 1.365, 0.087, 0.216),
    loop(0.732, -0.27, 1.879, 1.388, 0.107, 0.216),
    loop(0.694, -0.239, 1.851, 1.408, 0.121, 0.208),
    loop(0.619, -0.184, 1.797, 1.43, 0.143, 0.199),
    loop(0.491, -0.062, 1.683, 1.445, 0.147, 0.182),
    loop(0.278, 0.147, 1.488, 1.456, 0.127, 0.149),
    loop(0.114, 0.337, 1.312, 1.458, 0.083, 0.088),
  ];
  b.slot = M.Paint;
  b.tag = Z.Roof;
  const ivory = roof.clone().lerp(new T.Color(0xfcfaf0), 0.34);
  b.geometry(loft(rows, false, true), ivory);
  for (const [r, inside] of [
    [rows[0], true],
    [rows.at(-1)!, false],
  ] as const) {
    b.slot = inside ? M.Fabric : M.Paint;
    const colour = inside ? new T.Color(0x8c806e) : ivory;
    for (let i = 0; i < r.length; i++) {
      const j = (i + 1) % r.length;
      b.tri(v(0, r[i].y, 0.8), r[inside ? i : j], r[inside ? j : i], colour);
    }
  }
  b.slot = M.Rubber;
  b.geometry(
    loft(
      [loop(0.748, -0.289, 1.88, 1.312, 0.07, 0.209), loop(0.756, -0.3, 1.886, 1.322, 0.072, 0.211)],
      false,
      true,
    ),
    seal,
  );
}

const screenZ = (y: number) => -0.354 + (y - 0.83) * (0.094 / 0.505);
function screen(b: VehicleBuilder, paint: T.Color) {
  b.tag = Z.Front;
  function frame(g: T.BufferGeometry) {
    const a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const y = a.getY(i);
      a.setXYZ(i, a.getX(i) * (1 - 0.035 * (y - 0.83)), y, a.getZ(i) + screenZ(y));
    }
    g.computeVertexNormals();
    return g;
  }
  const surround = outline(-0.763, 0.763, 0.767, 1.325, 0.037);
  surround.holes.push(outline(-0.699, 0.699, 0.851, 1.292, 0.058));
  b.slot = M.Paint;
  b.geometry(frame(pressing(surround, 0, 0.024, 0.005)), paint);
  const rubber = outline(-0.698, 0.698, 0.852, 1.291, 0.057);
  rubber.holes.push(outline(-0.681, 0.681, 0.867, 1.276, 0.047));
  b.slot = M.Rubber;
  b.geometry(frame(pressing(rubber, 0.002, 0.038, 0.002)), seal);
  b.block(0, 0.764, -0.365, 1.494, 0.013, 0.014, paint.clone().multiplyScalar(0.52), M.Paint, Z.Front);
  b.block(0.492, 0.805, -0.382, 0.249, 0.073, 0.067, paint, M.Paint, Z.Front, 0.017);
  for (const side of [-1, 1]) {
    const pivot = side < 0 ? -0.444 : 0.13;
    const point = (x: number, y: number, off: number) => v(x, y, screenZ(y) - off);
    b.rod(point(pivot, 0.814, 0), point(pivot, 0.814, 0.045), 0.016, steel, M.Metal, Z.Front);
    if (!movingWipers) {
      b.rod(point(pivot, 0.814, 0.042), point(pivot + 0.186, 0.922, 0.048), 0.007, seal, M.Rubber, Z.Front);
      b.rod(
        point(pivot + 0.011, 0.886, 0.038),
        point(pivot + 0.358, 0.957, 0.038),
        0.009,
        seal,
        M.Rubber,
        Z.Front,
      );
      b.rod(
        point(pivot + 0.06, 0.902, 0.043),
        point(pivot + 0.303, 0.952, 0.043),
        0.004,
        steel,
        M.Metal,
        Z.Front,
      );
    }
    const x = side * 0.712;
    b.block(x, 0.8, -0.372, 0.081, 0.107, 0.022, paint, M.Paint, Z.Front, 0.009);
    for (const h of [0.77, 0.826])
      for (const u of [-0.023, 0.023])
        b.rod(v(x + u, h, -0.38), v(x + u, h, -0.391), 0.006, steel, M.Metal, Z.Front);
    b.rod(v(x - side * 0.052, 0.763, -0.39), v(side * 0.767, 0.763, -0.39), 0.015, paint, M.Paint, Z.Front);
  }
}

function door(b: VehicleBuilder, sign: number, paint: T.Color) {
  b.tag = Z.Sides;
  // Profile is drawn in longitudinal/vertical coordinates. Press out the whole
  // skin, roll the bottom corners and leave the window physically open.
  function skin(shape: T.Shape, x: number, thickness: number, bevel: number) {
    const g = pressing(shape, -thickness / 2, thickness, bevel).rotateY(-Math.PI / 2);
    const a = g.attributes.position,
      p = new T.Vector3();
    for (let i = 0; i < a.count; i++) {
      p.fromBufferAttribute(a, i);
      const t = T.MathUtils.clamp((p.y - 0.83) / 0.505, 0, 1);
      const bow = 0.006 * Math.max(0, 1 - ((p.y - 0.465) / 0.366) ** 2);
      p.x += sign * (x + bow - 0.028 * t);
      p.z += 0.07 * t * (1 - T.MathUtils.smoothstep(p.z, -0.245, 0.38));
      cabFit(p);
      a.setXYZ(i, p.x, p.y, p.z);
    }
    g.computeVertexNormals();
    return g;
  }
  const gap = outline(-0.318, 0.455, 0.113, 1.317, 0.068);
  gap.holes.push(outline(-0.254, 0.393, 0.843, 1.296, 0.042));
  b.slot = M.Rubber;
  b.geometry(skin(gap, 0.779, 0.006, 0.001), seal);
  const panel = outline(-0.307, 0.445, 0.127, 1.304, 0.063);
  panel.holes.push(outline(-0.261, 0.399, 0.837, 1.298, 0.043));
  b.slot = M.Paint;
  b.geometry(skin(panel, 0.784, 0.01, 0.004), paint);
  // Black glass channel, with a thin bright edge and a single opening quarter pane.
  const gasket = outline(-0.255, 0.393, 0.841, 1.296, 0.043);
  gasket.holes.push(outline(-0.237, 0.375, 0.859, 1.278, 0.035));
  b.slot = M.Rubber;
  b.geometry(skin(gasket, 0.78, 0.024, 0.002), seal);
  const low = cabFit(v(sign * 0.791, 0.85, -0.06)),
    high = cabFit(v(sign * 0.766, 1.289, -0.007));
  b.rod(low, high, 0.009, seal, M.Rubber, Z.Trim);
  b.rod(
    low.clone().add(v(0.006 * sign, 0, 0)),
    high.clone().add(v(0.006 * sign, 0, 0)),
    0.004,
    steel,
    M.Metal,
    Z.Trim,
  );
  b.block(sign * 0.79, 0.678, 0.064, 0.023, 0.036, 0.699, paint, M.Paint, Z.Sides, 0.009);
  b.block(
    sign * 0.792,
    0.658,
    0.064,
    0.008,
    0.006,
    0.684,
    paint.clone().multiplyScalar(0.45),
    M.Paint,
    Z.Sides,
  );
  b.block(sign * 0.793, 0.625, 0.321, 0.012, 0.063, 0.146, seal, M.Rubber, Z.Sides);
  b.block(sign * 0.804, 0.64, 0.321, 0.026, 0.024, 0.131, steel, M.Metal, Z.Sides, 0.006);
  b.rod(v(sign * 0.789, 0.764, 0.388), v(sign * 0.805, 0.764, 0.388), 0.014, steel, M.Metal, Z.Sides);
  // Exposed hinge leaves sit on opposite sides of the shut line.
  for (const y of [0.297, 0.728]) {
    const leaf = outline(-0.311, -0.198, y - 0.038, y + 0.038, 0.032);
    b.slot = M.Paint;
    b.geometry(skin(leaf, 0.797, 0.011, 0.004), paint);
    b.block(sign * 0.785, y, -0.359, 0.028, 0.074, 0.075, paint, M.Paint, Z.Sides, 0.01);
    b.rod(
      v(sign * 0.804, y - 0.052, -0.317),
      v(sign * 0.804, y + 0.052, -0.317),
      0.014,
      paint,
      M.Paint,
      Z.Sides,
    );
    b.rod(
      v(sign * 0.804, y + 0.051, -0.317),
      v(sign * 0.804, y + 0.058, -0.317),
      0.012,
      steel,
      M.Metal,
      Z.Sides,
    );
    for (const z of [-0.27, -0.226, -0.367])
      for (const h of [-0.016, 0.016]) {
        const x = z < -0.32 ? 0.799 : 0.811;
        b.rod(
          v(sign * (x - 0.01), y + h, z),
          v(sign * (x + 0.003), y + h, z),
          0.0057,
          steel,
          M.Metal,
          Z.Sides,
        );
      }
  }
}

export function addCab(b: VehicleBuilder, livery: Livery, lift: number) {
  b.push().translate(0, lift, 0);
  hardtop(b, livery.roof);
  screen(b, livery.body);
  for (const sign of [-1, 1]) door(b, sign, livery.body);
  b.pop();
}
