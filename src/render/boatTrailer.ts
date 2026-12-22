import * as T from 'three';
import { hullSection, hullShare, transomRake } from '../data/boatHull';
import { boatTrailer as spec, hitchPoint } from '../data/trailers';
import type { Trailer } from '../sim/trailer';
import { followBody } from './followBody';
import { extrudeX, sideShape, type Vtx } from './bodyShapes';
import {
  VehicleBuilder,
  VehicleMaterial as M,
  BodyZone as Z,
  groupVehicleMaterials,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { plateText } from './patrolLettering';

/**
 * The boat: a Quintrex 460 Renegade centre console with a Yamaha 70 on its Quintrex aluminium
 * trailer, drawn from photos. The outboard is tilted up for the track, as you would tow it off road.
 */
const alloy = new T.Color(0x8b8c8a),
  bright = new T.Color(0xb4b6b6),
  liner = new T.Color(0x7d7e7c),
  galv = new T.Color(0x9aa1a4),
  carpet = new T.Color(0x5c6064);
const white = new T.Color(0xf1f1ec),
  cream = new T.Color(0xe4e1d6),
  seatGrey = new T.Color(0x8d8f90),
  black = new T.Color(0x17191c),
  dark = new T.Color(0x343b3f);
const cowling = new T.Color(0x27313d),
  blue = new T.Color(0x1c4f94),
  yellow = new T.Color(0xf2cf1c),
  amber = new T.Color(0xff7206),
  lens = new T.Color(0xb40c08);
const sides = [-1, 1];
const p = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const lerp = T.MathUtils.lerp;

/** Lie along a line from `a` to `end`, local Y along it and local Z towards `normal`. */
function along(b: VehicleBuilder, a: T.Vector3, end: T.Vector3, normal: T.Vector3) {
  const y = end.clone().sub(a).normalize();
  const x = new T.Vector3().crossVectors(y, normal).normalize();
  b.push(
    new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)).setPosition(a.clone().lerp(end, 0.5)),
  );
  return a.distanceTo(end);
}

/** A flat bar of the given width (across) and thickness (along `normal`) between two points. */
function bar(
  b: VehicleBuilder,
  a: T.Vector3,
  end: T.Vector3,
  normal: T.Vector3,
  width: number,
  thick: number,
  color: T.Color,
  slot: VehicleMaterialId = M.Metal,
) {
  const length = along(b, a, end, normal);
  b.block(0, 0, 0, width, length, thick, color, slot);
  b.pop();
}

/** A smooth sheet through a grid of points, facing along `out` on average. */
function sheet(
  b: VehicleBuilder,
  rows: T.Vector3[][],
  out: T.Vector3,
  color: T.Color,
  slot: VehicleMaterialId = M.Metal,
) {
  const g = sheetGeometry(rows, out);
  b.slot = slot;
  b.tag = Z.Sides;
  b.geometry(g, color);
}
function sheetGeometry(rows: T.Vector3[][], out: T.Vector3, uv?: (i: number, j: number) => [number, number]) {
  const n = rows[0].length;
  const index: number[] = [];
  for (let i = 0; i < rows.length - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = i * n + j;
      index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
    }
  const build = () => {
    const g = new T.BufferGeometry().setFromPoints(rows.flat());
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  let g = build();
  const sum = p(0, 0, 0),
    each = p(0, 0, 0);
  for (let i = 0; i < rows.length * n; i++)
    sum.add(each.fromBufferAttribute(g.getAttribute('normal') as T.BufferAttribute, i));
  if (sum.dot(out) < 0) {
    g.dispose();
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
    g = build();
  }
  if (uv)
    g.setAttribute(
      'uv',
      new T.Float32BufferAttribute(
        rows.flatMap((r, i) => r.flatMap((_, j) => uv(i, j))),
        2,
      ),
    );
  return g;
}

const stations = Array.from({ length: 41 }, (_, i) => i / 40);

/** A point on the topsides: `u` along from the stern, `t` from the chine (0) up to the gunwale (1). */
function topside(side: number, u: number, t: number, proud = 0) {
  const { z, gunwale, chine } = hullSection(u);
  const y = lerp(chine[1], gunwale[1], t);
  return p(side * (lerp(chine[0], gunwale[0], t) + proud), y, z - transomRake(u, y));
}
/** The inside edge of the gunwale, `down` below it. Narrows to the foredeck. */
const COAMING = 0.15;
const inner = (side: number, u: number, y: number, extra = 0) => {
  const s = hullSection(u);
  return p(side * Math.max(0, s.gunwale[0] - COAMING - extra), y, s.z);
};
const deckY = (u: number) => hullSection(u).gunwale[1];

const FLOOR = 0.5;
const COCKPIT = [0.13, 0.86];
/** The floor climbs with the keel towards the bow. */
const floorY = (u: number) => Math.max(FLOOR, hullSection(u).keel + 0.16);
/** Where the liner meets the floor, kept inside the hull's sides and bottom. */
function floorHalf(u: number) {
  const { gunwale, chine, keel } = hullSection(u);
  const y = floorY(u);
  const skin =
    y > chine[1]
      ? lerp(chine[0], gunwale[0], (y - chine[1]) / (gunwale[1] - chine[1]))
      : (chine[0] * (y - keel)) / (chine[1] - keel);
  return Math.max(0, Math.min(gunwale[0] - COAMING, skin - 0.04));
}

function hull(b: VehicleBuilder) {
  for (const s of sides) {
    const out = p(s, 0, 0);
    sheet(
      b,
      stations.map((u) => [0, 0.25, 0.5, 0.75, 1].map((t) => topside(s, u, t))),
      out,
      alloy,
    );
    // The bottom, from the chine to the keel.
    sheet(
      b,
      stations.map((u) => {
        const { z, chine, keel } = hullSection(u);
        return [0, 0.5, 1].map((t) => {
          const y = lerp(chine[1], keel, t);
          return p(s * chine[0] * (1 - t), y, z - transomRake(u, y));
        });
      }),
      p(s * 0.3, -1, 0),
      alloy.clone().multiplyScalar(0.82),
    );
    // Bright extrusion along the chine, two pressed lines and the ribbed gunwale.
    b.chain(
      stations.filter((u) => u <= 0.9).map((u) => topside(s, u, 0, 0.004)),
      0.016,
      bright,
    );
    for (const t of [0.8, 0.86])
      b.chain(
        stations.filter((u) => u <= 0.95).map((u) => topside(s, u, t, -0.002)),
        0.007,
        bright,
      );
    for (const [t, r] of [
      [0.965, 0.017],
      [1, 0.026],
    ])
      b.chain(
        stations.map((u) => topside(s, u, t, 0.008)),
        r,
        bright,
      );
    // Side decks and the liner down to the floor.
    const cockpit = stations.filter((u) => u >= COCKPIT[0] - 0.01 && u <= COCKPIT[1]);
    sheet(
      b,
      cockpit.map((u) => [topside(s, u, 1).setY(deckY(u) + 0.012), inner(s, u, deckY(u) + 0.012)]),
      p(0, 1, 0),
      bright,
    );
    sheet(
      b,
      cockpit.map((u) => [inner(s, u, deckY(u) + 0.012), p(s * floorHalf(u), floorY(u), hullSection(u).z)]),
      p(-s, 0, 0),
      liner,
    );
    b.chain(
      cockpit.map((u) => inner(s, u, deckY(u) + 0.012)),
      0.012,
      bright,
    );
    // Side pockets.
    b.block(s * 0.88, 0.8, -0.45, 0.03, 0.2, 1.3, liner, M.Metal);
  }
  const across = (us: number[], y: (u: number) => number, half: (u: number) => number) =>
    us.map((u) => [-1, 0, 1].map((k) => p(k * half(u), y(u), hullSection(u).z)));
  const between = (from: number, to: number) => stations.filter((u) => u >= from - 0.01 && u <= to + 0.01);
  sheet(
    b,
    across(between(...(COCKPIT as [number, number])), floorY, floorHalf),
    p(0, 1, 0),
    carpet,
    M.Rubber,
  );
  // Closes the end of the cockpit under a deck, facing aft (1) or forward (-1).
  const bulkhead = (u: number, facing: number) => {
    const { z, gunwale } = hullSection(u);
    sheet(
      b,
      [
        [-1, 1].map((k) => p(k * (gunwale[0] - COAMING), deckY(u) + 0.01, z)),
        [-1, 1].map((k) => p(k * floorHalf(u), floorY(u), z)),
      ],
      p(0, 0, facing),
      liner,
    );
  };
  // Foredeck, with its bulkhead, anchor well and bow plate.
  const deck = (us: number[]) =>
    sheet(
      b,
      across(
        us,
        (u) => deckY(u) + 0.012,
        (u) => hullSection(u).gunwale[0],
      ),
      p(0, 1, 0),
      bright,
    );
  deck(between(0.85, 1));
  bulkhead(0.85, 1);
  const well = [
    [-0.24, 0.87],
    [0.24, 0.87],
    [0.08, 0.955],
    [-0.08, 0.955],
    [-0.24, 0.87],
  ].map(([x, u]) => p(x, deckY(u) + 0.024, hullSection(u).z));
  sheet(
    b,
    [
      [well[0], well[1]],
      [well[3], well[2]],
    ].map((r) => r.map((v) => v.clone().setY(v.y - 0.006))),
    p(0, 1, 0),
    dark,
    M.Rubber,
  );
  b.chain(well, 0.017, white, M.Paint);
  const bow = hullSection(1);
  b.block(0, bow.gunwale[1] + 0.006, bow.z - 0.04, 0.17, 0.035, 0.34, bright, M.Metal, Z.Front, 0.012);
  b.rod(
    p(-0.07, bow.gunwale[1] - 0.02, bow.z - 0.18),
    p(0.07, bow.gunwale[1] - 0.02, bow.z - 0.18),
    0.03,
    bright,
  );
  // Raked transom, the rear deck with its white hatch and the outboard's bracket.
  const stern = hullSection(0);
  sheet(
    b,
    [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const y = lerp(stern.chine[1], stern.gunwale[1], t);
      return [-1, 0, 1].map((k) =>
        p(k * lerp(stern.chine[0], stern.gunwale[0], t), y, stern.z - transomRake(0, y)),
      );
    }),
    p(0, 0, 1),
    alloy,
  );
  const foot = (x: number, y: number) => p(x, y, stern.z - transomRake(0, y));
  sheet(
    b,
    [
      [foot(-stern.chine[0], stern.chine[1]), foot(0, stern.chine[1]), foot(stern.chine[0], stern.chine[1])],
      [foot(0, stern.keel), foot(0, stern.keel), foot(0, stern.keel)],
    ],
    p(0, 0, 1),
    alloy,
  );
  deck(between(0, 0.125));
  bulkhead(0.125, -1);
  b.block(0.6, 1.158, 0.87, 0.46, 0.03, 0.34, white, M.Paint, Z.Trim, 0.012);
  b.block(-0.6, 1.158, 0.87, 0.46, 0.03, 0.34, white, M.Paint, Z.Trim, 0.012);
  for (const s of sides) {
    b.block(s * 0.6, 1.176, 0.99, 0.09, 0.01, 0.035, black, M.Rubber);
    // Checker-plate swim steps each side of the motor, and the rail that runs down to them.
    b.block(s * 0.68, 0.4, 1.13, 0.46, 0.05, 0.36, bright, M.Metal, Z.Rear, 0.02);
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 4; j++) {
        b.push()
          .translate(s * 0.68 - 0.18 + i * 0.072, 0.428, 1.0 + j * 0.085)
          .rotate(0, (i + j) % 2 ? 0.8 : -0.8, 0);
        b.block(0, 0, 0, 0.045, 0.006, 0.01, alloy, M.Metal);
        b.pop();
      }
    const top = 1.27;
    const at = (z: number, y: number) => p(s * (hullSection(hullShare(z)).gunwale[0] - 0.06), y, z);
    b.chain(
      [
        at(-0.32, 1.15),
        at(-0.24, top - 0.02),
        at(-0.16, top),
        at(0.5, top),
        at(1.0, top),
        p(s * 0.93, top - 0.02, 1.24),
        p(s * 0.9, 1.14, 1.31),
        p(s * 0.86, 0.43, 1.25),
      ],
      0.016,
      bright,
    );
    for (const z of [0.25, 0.85]) b.rod(at(z, 1.13), at(z, top), 0.014, bright);
    // Short bow rails, cleats and the nav lights.
    const fore = (u: number, y: number) => {
      const h = hullSection(u);
      return p(s * (h.gunwale[0] - 0.06), h.gunwale[1] + y, h.z);
    };
    b.chain(
      [fore(0.66, 0), fore(0.675, 0.1), fore(0.7, 0.12), fore(0.78, 0.12), fore(0.805, 0.1), fore(0.82, 0)],
      0.013,
      bright,
    );
    for (const u of [0.86, 0.62]) {
      const c = fore(u, 0.035);
      b.block(c.x, c.y, c.z, 0.03, 0.02, 0.15, white, M.Paint);
      b.block(c.x, c.y - 0.012, c.z, 0.03, 0.026, 0.05, white, M.Paint);
    }
    const nav = fore(0.64, 0.04);
    b.rod(
      nav,
      nav.clone().setY(nav.y + 0.05),
      0.022,
      s < 0 ? lens : new T.Color(0x0d8a3c),
      s < 0 ? M.Red : M.Lamp,
    );
  }
}

function fittings(b: VehicleBuilder) {
  // Console. Its dash slopes back towards the helm.
  const z = -1.1;
  const side: Vtx[] = [
    [z - 0.2, FLOOR],
    [z - 0.17, 1.62, 0.03],
    [z - 0.02, 1.62, 0.03],
    [z + 0.17, 1.42, 0.03],
    [z + 0.22, 1.27, 0.03],
    [z + 0.1, 1.1, 0.03],
    [z + 0.13, FLOOR],
  ];
  extrudeX(b, sideShape(side), -0.27, 0.27, alloy, M.Metal, Z.Sides, 0.018);
  b.chain(
    [
      p(-0.2, 1.56, z - 0.17),
      p(-0.2, 1.8, z - 0.18),
      p(-0.16, 1.86, z - 0.18),
      p(0.16, 1.86, z - 0.18),
      p(0.2, 1.8, z - 0.18),
      p(0.2, 1.56, z - 0.17),
    ],
    0.016,
    bright,
  );
  b.block(0, 1.35, z - 0.195, 0.24, 0.06, 0.03, black, M.Rubber, Z.Trim, 0.01);
  for (let i = -1; i <= 1; i++) b.block(i * 0.07, 1.36, z - 0.215, 0.035, 0.035, 0.02, dark, M.Rubber);
  // Sounder under its visor, screen towards the helm.
  b.block(0, 1.74, z - 0.06, 0.36, 0.24, 0.07, black, M.Rubber, Z.Trim, 0.02);
  b.block(0, 1.865, z + 0.02, 0.38, 0.014, 0.17, black, M.Rubber);
  for (const s of sides) b.block(s * 0.183, 1.75, z + 0.01, 0.014, 0.23, 0.13, black, M.Rubber);
  b.block(0, 1.74, z - 0.022, 0.3, 0.18, 0.008, cream, M.Paint);
  b.push()
    .translate(0, 1.525, z + 0.082)
    .rotate(-0.811, 0, 0);
  b.block(0, 0, 0, 0.46, 0.2, 0.012, black, M.Rubber);
  for (const x of [-0.15, 0, 0.15]) {
    b.ring(x, 0, 0.01, 0.045, 0.006, bright);
    b.rod(p(x, 0, 0), p(x, 0, 0.012), 0.042, white, M.Paint);
  }
  b.pop();
  b.push()
    .translate(0, 1.37, z + 0.29)
    .rotate(-0.5, 0, 0);
  b.ring(0, 0, 0, 0.17, 0.016, black, M.Rubber);
  for (let i = 0; i < 3; i++) {
    const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
    b.rod(p(0, 0, -0.02), p(Math.cos(a) * 0.165, Math.sin(a) * 0.165, 0), 0.011, black, M.Rubber);
  }
  b.rod(p(0, 0, -0.12), p(0, 0, 0.01), 0.035, black, M.Rubber);
  b.pop();
  // Throttle box to starboard, blue drink holders to port.
  b.block(0.31, 1.36, z + 0.1, 0.07, 0.15, 0.13, black, M.Rubber, Z.Trim, 0.015);
  b.rod(p(0.34, 1.4, z + 0.1), p(0.34, 1.56, z + 0.16), 0.012, black, M.Rubber);
  b.rod(p(0.3, 1.565, z + 0.162), p(0.38, 1.565, z + 0.162), 0.018, lens, M.Paint);
  for (const d of [-0.07, 0.06]) {
    b.rod(p(-0.32, 1.16, z + d), p(-0.32, 1.29, z + d), 0.047, blue, M.Paint);
    b.ring(-0.32, 1.29, z + d, 0.047, 0.007, blue, M.Paint, 'y');
  }
  // White box with a cushion ahead of the console.
  b.block(0.33, 0.68, -1.68, 0.62, 0.34, 0.38, white, M.Paint, Z.Trim, 0.03);
  b.block(0.33, 0.87, -1.68, 0.64, 0.05, 0.4, cream, M.Fabric, Z.Trim, 0.02);
  // Two pedestal seats.
  for (const x of [-0.36, 0.36]) {
    b.rod(p(x, FLOOR, -0.32), p(x, 0.86, -0.32), 0.035, bright);
    b.rod(p(x, FLOOR, -0.32), p(x, FLOOR + 0.02, -0.32), 0.12, bright);
    b.block(x, 0.88, -0.32, 0.34, 0.04, 0.34, black, M.Rubber);
    b.block(x, 0.95, -0.33, 0.47, 0.11, 0.45, cream, M.Fabric, Z.Trim, 0.045);
    b.block(x, 1.004, -0.35, 0.24, 0.012, 0.32, seatGrey, M.Fabric);
    for (const s of sides) b.block(x + s * 0.2, 1.03, -0.1, 0.022, 0.18, 0.05, black, M.Rubber);
    b.seatBack(x, 1.25, -0.08, 0.16);
    b.block(0, 0, 0, 0.46, 0.5, 0.11, cream, M.Fabric, Z.Trim, 0.05);
    b.block(0, -0.04, -0.057, 0.22, 0.36, 0.012, seatGrey, M.Fabric);
    for (const s of sides) b.block(s * 0.15, 0.02, 0.056, 0.008, 0.4, 0.008, seatGrey, M.Fabric);
    b.pop();
  }
  // Bait board on its post, with a rod holder at each back corner.
  const bz = 0.5;
  b.rod(p(0, FLOOR, bz), p(0, 1.62, bz), 0.032, bright);
  b.rod(p(0, 1.46, bz), p(0, 1.64, bz), 0.045, white, M.Paint);
  b.block(0, 1.66, bz, 0.66, 0.03, 0.4, white, M.Paint, Z.Trim, 0.01);
  for (const s of sides) {
    b.block(s * 0.325, 1.695, bz, 0.016, 0.07, 0.4, white, M.Paint);
    b.block(0, 1.695, bz + s * 0.194, 0.65, 0.07, 0.014, white, M.Paint);
    b.rod(p(0, 1.5, bz), p(s * 0.24, 1.64, bz), 0.014, white, M.Paint);
    const low = p(s * 0.355, 1.53, bz + 0.15),
      high = p(s * 0.355, 1.86, bz + 0.27);
    b.rod(low, high, 0.029, white, M.Paint);
    b.rod(high, high.clone().lerp(low, -0.04), 0.024, new T.Color(0x174c38), M.Rubber);
  }
  b.chain(
    [p(0.12, 1.64, bz + 0.12), p(0.13, 1.4, bz + 0.17), p(0.13, 1.15, bz + 0.21)],
    0.018,
    white,
    M.Paint,
  );
}

/** The outboard, upright, about its tilt pin. +Z is aft. */
function outboard(b: VehicleBuilder) {
  const shape = (
    outline: Vtx[],
    half: number,
    color: T.Color,
    bevel: number,
    slot: VehicleMaterialId = M.Paint,
  ) => extrudeX(b, sideShape(outline), -half, half, color, slot, Z.Rear, bevel, [], 4);
  shape(
    [
      [-0.05, 0.27, 0.04],
      [-0.07, 0.5, 0.1],
      [0.04, 0.73, 0.16],
      [0.3, 0.78, 0.14],
      [0.5, 0.67, 0.16],
      [0.56, 0.4, 0.08],
      [0.5, 0.26, 0.05],
    ],
    0.2,
    cowling,
    0.085,
  );
  // The lower pan with its pale line, then the leg, plate, gearcase and skeg.
  shape(
    [
      [-0.03, 0.18, 0.04],
      [-0.05, 0.28],
      [0.52, 0.28],
      [0.46, 0.14, 0.06],
    ],
    0.18,
    cowling.clone().multiplyScalar(0.75),
    0.05,
  );
  shape(
    [
      [-0.055, 0.283],
      [-0.055, 0.297],
      [0.545, 0.297],
      [0.54, 0.283],
    ],
    0.203,
    bright,
    0.004,
  );
  shape(
    [
      [0.06, -0.36],
      [0.02, 0.2],
      [0.34, 0.2],
      [0.3, -0.36],
    ],
    0.085,
    cowling,
    0.05,
  );
  shape(
    [
      [0.08, -0.62],
      [0.06, -0.34],
      [0.27, -0.34],
      [0.26, -0.62],
    ],
    0.045,
    cowling,
    0.03,
  );
  b.block(0, -0.37, 0.25, 0.22, 0.016, 0.46, cowling, M.Paint, Z.Rear, 0.006);
  b.push()
    .translate(0, -0.6, 0.17)
    .rotate(Math.PI / 2, 0, 0);
  b.slot = M.Paint;
  b.tag = Z.Rear;
  b.geometry(
    new T.LatheGeometry(
      [
        [0, -0.22],
        [0.03, -0.2],
        [0.055, -0.12],
        [0.058, 0.05],
        [0.045, 0.17],
        [0, 0.17],
      ].map(([r, y]) => new T.Vector2(r, y)),
      14,
    ),
    cowling,
  );
  b.pop();
  shape(
    [
      [0.05, -0.64],
      [0.15, -0.84, 0.03],
      [0.24, -0.82, 0.02],
      [0.23, -0.64],
    ],
    0.012,
    cowling,
    0.006,
  );
  b.rod(p(0, -0.6, 0.33), p(0, -0.6, 0.45), 0.034, bright);
  for (let i = 0; i < 3; i++) {
    b.push()
      .translate(0, -0.6, 0.39)
      .rotate(0, 0, (i * 2 * Math.PI) / 3)
      .translate(0, 0.095, 0)
      .rotate(0, 0.6, 0);
    b.block(0, 0, 0, 0.115, 0.14, 0.01, bright, M.Metal, Z.Rear, 0.004);
    b.pop();
  }
  b.chain([p(0.06, 0.24, -0.02), p(0.1, 0.1, -0.1), p(0.08, 0.16, -0.24)], 0.019, black, M.Rubber);
}

const MOTOR = { y: 0.86, z: 1.27, tilt: -0.5 };

/** The frame rails, half width and height by distance along: straight at the back, curving to the drawbar. */
function rail(z: number): [number, number] {
  const k = T.MathUtils.clamp((-0.9 - z) / 2, 0, 1);
  return [lerp(0.74, 0.07, k ** 1.9), 0.0];
}

function trailer(b: VehicleBuilder) {
  const c = spec.coupling;
  const zs = Array.from({ length: 15 }, (_, i) => 1.02 - (i * 3.92) / 14);
  for (const s of sides) {
    // Aluminium I-beam rails: a web between two flanges.
    for (const [y0, y1, w] of [
      [-0.06, 0.06, 0.012],
      [0.052, 0.064, 0.055],
      [-0.064, -0.052, 0.055],
    ]) {
      const edge = (k: number, y: number) =>
        zs.map((z) => {
          const [x, base] = rail(z);
          return p(s * (x + (k * w) / 2), base + y, z);
        });
      const strip = (a: T.Vector3[], d: T.Vector3[], out: T.Vector3) =>
        sheet(
          b,
          a.map((v, i) => [v, d[i]]),
          out,
          bright,
        );
      strip(edge(1, y0), edge(1, y1), p(s, 0, 0));
      strip(edge(-1, y0), edge(-1, y1), p(-s, 0, 0));
      strip(edge(-1, y1), edge(1, y1), p(0, 1, 0));
      strip(edge(-1, y0), edge(1, y0), p(0, -1, 0));
    }
    // Spring hangers, side markers and the padded skids under the hull.
    for (const d of sides) b.block(s * 0.74, -0.075, 0.36 * d, 0.06, 0.09, 0.055, galv, M.Metal);
    for (const z of [-1.55, 0.62]) {
      const x = rail(z)[0] + 0.03;
      b.block(s * x, 0, z, 0.012, 0.035, 0.12, amber, M.Amber);
    }
    b.block(s * 0.42, 0.17, -0.45, 0.09, 0.05, 2.6, blue, M.Rubber);
    for (const z of [-1.5, -0.6, 0.3, 0.8]) b.rod(p(s * 0.42, 0, z), p(s * 0.42, 0.15, z), 0.02, galv);
    // Blue slides at the back to guide the keel on.
    b.push()
      .translate(s * 0.17, 0.045, 1.06)
      .rotate(0.28, 0, 0);
    b.block(0, 0, 0, 0.2, 0.03, 0.46, blue, M.Paint);
    for (let i = -2; i <= 2; i++) b.block(i * 0.04, 0.018, 0, 0.012, 0.01, 0.46, blue, M.Paint);
    b.pop();
    // Moulded white guards with a flat step front and back, and their flaps.
    const guard: Vtx[] = [
      [-0.52, 0.0],
      [-0.52, 0.07, 0.02],
      [-0.37, 0.09, 0.05],
      [-0.27, 0.25, 0.1],
      [-0.12, 0.33, 0.08],
      [0.12, 0.33, 0.08],
      [0.27, 0.25, 0.1],
      [0.37, 0.09, 0.05],
      [0.52, 0.07, 0.02],
      [0.52, 0.0],
      [0.4, 0.0],
      [0.31, 0.06, 0.04],
      [0.22, 0.2, 0.08],
      [0.1, 0.26, 0.06],
      [-0.1, 0.26, 0.06],
      [-0.22, 0.2, 0.08],
      [-0.31, 0.06, 0.04],
      [-0.4, 0.0],
    ];
    const x = s * 1.005;
    extrudeX(b, sideShape(guard), x - 0.135, x + 0.135, white, M.Paint, Z.Sides, 0.018);
    // The guard's outer lip hangs down over the top of the tyre.
    b.chain(
      [-0.4, -0.33, -0.24, -0.11, 0.11, 0.24, 0.33, 0.4].map((z, i) =>
        p(x + s * 0.125, [0.02, 0.08, 0.2, 0.26, 0.26, 0.2, 0.08, 0.02][i], z),
      ),
      0.018,
      white,
      M.Paint,
    );
    for (const d of sides) b.block(s * 0.83, 0.02, 0.45 * d, 0.2, 0.03, 0.05, galv, M.Metal);
    b.block(x, -0.1, 0.5, 0.22, 0.2, 0.014, white, M.Rubber);
    b.block(x, 0.035, -0.53, 0.05, 0.03, 0.012, amber, M.Amber);
    // Tail lamps on the ends of the rails.
    b.block(s * 0.76, -0.005, 1.05, 0.16, 0.15, 0.05, galv, M.Metal);
    b.block(s * 0.735, -0.005, 1.08, 0.09, 0.09, 0.03, lens, M.Headlamp);
    b.block(s * 0.81, -0.005, 1.08, 0.045, 0.09, 0.03, amber, M.Amber);
    // Safety chains.
    b.chain(
      [p(s * 0.05, c.y - 0.04, c.z + 0.5), p(s * 0.08, c.y - 0.15, c.z + 0.24), p(s * 0.05, c.y - 0.06, c.z)],
      0.01,
      galv,
    );
    // Tie-down strap, over the gunwale and down to the rail.
    const u = hullShare(0.3);
    const lip = topside(s, u, 1, 0.045);
    const low = topside(s, u, 0, 0.03);
    bar(b, lip, low, p(s, 0, 0), 0.05, 0.006, black, M.Fabric);
    bar(b, low, p(s * 0.77, 0.03, 0.34), p(s, 0, 0), 0.05, 0.006, black, M.Fabric);
    b.block(low.x + s * 0.012, low.y + 0.09, low.z, 0.035, 0.13, 0.06, galv, M.Metal);
    bar(
      b,
      p(s * 1.09, lip.y + 0.03, lip.z),
      p(s * 0.02, lip.y + 0.075, lip.z),
      p(0, 1, 0),
      0.05,
      0.005,
      cream,
      M.Fabric,
    );
    bar(b, lip, p(s * 1.09, lip.y + 0.03, lip.z), p(s, 1, 0), 0.05, 0.006, black, M.Fabric);
  }
  // Cross members with keel rollers, then the drawbar.
  for (const z of [0.95, 0.3, -0.6, -1.5]) {
    const x = rail(z)[0];
    b.block(0, -0.02, z, 2 * x, 0.06, 0.05, galv, M.Metal);
    b.rod(p(-0.07, 0.065, z), p(0.07, 0.065, z), 0.045, blue, M.Rubber);
  }
  b.block(0, 0, -2.0, 2 * rail(-2)[0], 0.07, 0.07, galv, M.Metal);
  b.block(0, 0.037, -2.0, 0.42, 0.004, 0.066, yellow, M.Paint);
  b.block(
    0,
    0.01,
    (-2.0 + c.z + 0.3) / 2,
    0.09,
    0.09,
    2.0 + c.z + 0.3 < 0 ? -(2.0 + c.z + 0.3) : 0.1,
    galv,
    M.Metal,
  );
  b.block(0, 0.067, -2.82, 0.32, 0.012, 0.18, bright, M.Metal);
  b.block(0, c.y + 0.012, c.z + 0.16, 0.11, 0.09, 0.4, galv, M.Metal, Z.Front, 0.025);
  b.block(0, c.y + 0.08, c.z + 0.12, 0.045, 0.045, 0.17, dark, M.Metal);
  b.rod(p(0.07, 0.0, c.z + 0.35), p(0.07, 0.0, c.z + 0.85), 0.027, galv);
  b.chain(
    [p(0.1, -0.05, c.z + 0.4), p(0.14, -0.09, c.z + 0.46), p(0.14, -0.08, c.z + 0.62)],
    0.012,
    new T.Color(0x2f9fd0),
    M.Paint,
  );
  // Jockey wheel, wound up and swung along the drawbar.
  b.rod(p(-0.12, 0.05, c.z + 0.62), p(-0.12, 0.05, c.z + 1.12), 0.028, galv);
  b.rod(p(-0.17, 0.0, c.z + 1.16), p(-0.08, 0.0, c.z + 1.16), 0.085, black, M.Rubber);
  b.block(-0.07, 0.04, c.z + 0.85, 0.1, 0.06, 0.09, galv, M.Metal);
  // Winch post, its drum and crank, and the black bow roller against the stem.
  bar(b, p(0, 0.05, -2.82), p(0, 0.62, -3.12), p(0, 0, 1), 0.08, 0.08, galv);
  b.block(0, 0.52, -3.2, 0.16, 0.13, 0.17, galv, M.Metal);
  b.rod(p(-0.06, 0.58, -3.2), p(0.06, 0.58, -3.2), 0.07, blue, M.Fabric);
  b.chain(
    [p(-0.08, 0.55, -3.22), p(-0.15, 0.55, -3.22), p(-0.16, 0.38, -3.2), p(-0.24, 0.38, -3.2)],
    0.012,
    galv,
  );
  b.rod(p(-0.12, 0.7, -3.0), p(0.12, 0.7, -3.0), 0.045, black, M.Rubber);
  bar(b, p(0, 0.6, -3.12), p(0, 0.7, -3.0), p(1, 0, 0), 0.03, 0.06, galv);
  bar(b, p(0, 0.6, -3.18), p(0, 0.8, -2.96), p(0, 0, 1), 0.045, 0.004, blue, M.Fabric);
  // Number plate, hung off the back cross member.
  b.block(-0.46, -0.01, 1.05, 0.34, 0.11, 0.012, black, M.Rubber);
  b.block(-0.46, -0.01, 1.058, 0.32, 0.095, 0.006, yellow, M.Paint);
  plateText(b, 'QL-460', -0.46, -0.01, 1.064, 1);
}

/** Road tyre on a black alloy with split machined spokes. Outside to +X. */
function trailerWheel() {
  const b = new VehicleBuilder();
  const r = spec.wheelRadius,
    w = spec.wheelWidth / 2;
  const tyre = new T.Color(0x232527);
  const lathe = (profile: number[][], color: T.Color, slot: VehicleMaterialId) => {
    b.slot = slot;
    b.tag = Z.Trim;
    b.push().rotate(0, 0, -Math.PI / 2);
    b.geometry(
      new T.LatheGeometry(
        profile.map(([y, x]) => new T.Vector2(y, x)),
        40,
      ),
      color,
    );
    b.pop();
  };
  lathe(
    [
      [0.19, -w * 0.9],
      [0.24, -w],
      [r - 0.03, -w * 0.96],
      [r, -w * 0.72],
      [r, w * 0.72],
      [r - 0.03, w * 0.96],
      [0.24, w],
      [0.19, w * 0.9],
    ],
    tyre,
    M.Rubber,
  );
  // Tread grooves show as darker bands; sipes break up the shoulders so the wheel visibly turns.
  for (const x of [-0.035, 0, 0.035]) b.ring(x, 0, 0, r - 0.001, 0.004, black, M.Rubber, 'x');
  for (let i = 0; i < 30; i++)
    for (const s of sides) {
      b.push().rotate((i * Math.PI) / 15, 0, 0);
      b.block(s * w * 0.72, r - 0.006, 0, 0.045, 0.018, 0.02, black, M.Rubber);
      b.pop();
    }
  lathe(
    [
      [0.19, w * 0.9],
      [0.182, w * 0.7],
      [0.175, 0.01],
      [0.05, 0.02],
      [0, 0.02],
    ],
    black,
    M.Paint,
  );
  lathe(
    [
      [0, -0.02],
      [0.175, -0.02],
      [0.182, -w * 0.7],
      [0.19, -w * 0.9],
    ],
    dark,
    M.Metal,
  );
  b.ring(w * 0.9, 0, 0, 0.19, 0.008, bright, M.Metal, 'x');
  for (let i = 0; i < 6; i++) {
    b.push().rotate((i * Math.PI) / 3, 0, 0);
    for (const d of sides)
      bar(b, p(w * 0.62, 0.045, d * 0.014), p(w * 0.82, 0.182, d * 0.036), p(1, 0, 0), 0.022, 0.018, bright);
    b.rod(p(w * 0.5, 0.036, 0.022), p(w * 0.72, 0.036, 0.022), 0.008, galv);
    b.pop();
  }
  b.rod(p(0.0, 0, 0), p(w * 0.75, 0, 0), 0.05, black, M.Paint);
  b.rod(p(w * 0.7, 0, 0), p(w * 0.88, 0, 0), 0.03, bright);
  return b.build();
}

/** Lettering, on one sheet: [x, y, width, height] in pixels. */
const SHEET = [1024, 512];
const stamps = {
  rego: [0, 0, 600, 130],
  model: [0, 140, 1000, 100],
  maker: [0, 250, 560, 160],
  motor: [580, 250, 440, 110],
  seventy: [620, 0, 200, 120],
  strip: [0, 420, 1000, 80],
};
type Stamp = keyof typeof stamps;

function lettering() {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = SHEET;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const stamp = (id: Stamp, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = stamps[id];
    c.save();
    c.translate(x, y);
    draw(w, h);
    c.restore();
  };
  const words = (
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    width: number,
    italic = true,
  ) => {
    c.font = `${italic ? 'italic ' : ''}900 ${size}px "Barlow Condensed", Arial, sans-serif`;
    c.fillStyle = color;
    c.fillText(text, x, y, width);
  };
  stamp('rego', (w, h) => words('FB460Q', w / 2, h / 2 + 6, 136, '#15181c', w - 20));
  stamp('model', (w, h) => words('460 RENEGADE C.C.', w / 2, h / 2 + 4, 104, '#15181c', w - 20));
  stamp('motor', (w, h) => words('YAMAHA', w / 2, h / 2 + 4, 108, '#f2f4f5', w - 16, false));
  stamp('seventy', (w, h) => words('70', w / 2, h / 2 + 4, 124, '#f2f4f5', w - 16));
  stamp('maker', (w, h) => {
    c.fillStyle = '#f7f8f8';
    c.fillRect(4, 4, w - 8, h - 8);
    words('QUIN', 145, 60, 104, '#1b3f8f', 230);
    words('TREX', 390, 60, 104, '#d8242c', 230);
    words('ALUMINIUM BOATS', 180, 128, 34, '#1b3f8f', 320);
    for (const [y, color] of [
      [112, '#24b1c4'],
      [134, '#1b3f8f'],
    ] as const) {
      c.strokeStyle = color;
      c.lineWidth = 13;
      c.beginPath();
      c.moveTo(360, y);
      c.bezierCurveTo(420, y - 26, 470, y + 26, 540, y - 6);
      c.stroke();
    }
  });
  stamp('strip', (w, h) => {
    c.fillStyle = '#f7f8f8';
    c.fillRect(0, 0, w, h);
    c.fillStyle = '#1b3f8f';
    c.beginPath();
    c.moveTo(430, h);
    c.lineTo(560, 0);
    c.lineTo(w, 0);
    c.lineTo(w, h);
    c.fill();
    words('QUIN', 105, h / 2 + 4, 74, '#1b3f8f', 170);
    words('TREX', 275, h / 2 + 4, 74, '#d8242c', 170);
    words('ALUMINIUM TRAILERS', 780, h / 2 + 3, 48, '#f7f8f8', 380);
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

/** Stickers follow the curve of the panel. `at(k, t)`: k runs left to right as read, t bottom to top. */
function stickers() {
  const parts: T.BufferGeometry[] = [];
  function stick(id: Stamp, at: (k: number, t: number) => T.Vector3, out: T.Vector3) {
    const [x, y, w, h] = stamps[id];
    const n = 16;
    const rows = Array.from({ length: n + 1 }, (_, i) => [0, 0.5, 1].map((t) => at(i / n, t)));
    parts.push(
      sheetGeometry(rows, out, (i, j) => [
        (x + (i / n) * w) / SHEET[0],
        1 - (y + (1 - j / 2) * h) / SHEET[1],
      ]).toNonIndexed(),
    );
  }
  const motor = new T.Matrix4()
    .makeTranslation(0, MOTOR.y, MOTOR.z)
    .multiply(new T.Matrix4().makeRotationX(MOTOR.tilt));
  for (const s of sides) {
    const out = p(s, 0, 0);
    // Forward is the reader's left on the port side and right on the starboard side.
    const on = (id: Stamp, front: number, back: number, low: number, high: number) =>
      stick(
        id,
        (k, t) => {
          const u = hullShare(s < 0 ? lerp(front, back, k) : lerp(back, front, k));
          return topside(s, u, lerp(low, high, t), 0.006);
        },
        out,
      );
    on('rego', -2.45, -1.45, 0.45, 0.76);
    on('model', -0.95, 0.12, 0.62, 0.77);
    on('maker', 0.4, 0.98, 0.42, 0.65);
    const flank = (id: Stamp, front: number, back: number, low: number, high: number) =>
      stick(
        id,
        (k, t) =>
          p(s * 0.2035, lerp(low, high, t), s < 0 ? lerp(front, back, k) : lerp(back, front, k)).applyMatrix4(
            motor,
          ),
        out,
      );
    flank('motor', 0.06, 0.47, 0.385, 0.49);
    stick(
      'strip',
      (k, t) => {
        const z = s < 0 ? lerp(-2.3, -1.65, k) : lerp(-1.65, -2.3, k);
        return p(s * (rail(z)[0] + 0.012), lerp(-0.045, 0.045, t), z);
      },
      out,
    );
  }
  const g = new T.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'])
    g.setAttribute(
      name,
      new T.Float32BufferAttribute(
        parts.flatMap((part) => Array.from(part.getAttribute(name).array)),
        name === 'uv' ? 2 : 3,
      ),
    );
  return g;
}

// Reuse the same meshes on every retry. Only the physics body changes.
export function boatView(reflection: T.Texture) {
  const root = new T.Group();
  root.name = 'Boat trailer';
  const standard = (roughness: number, metalness: number, envMapIntensity: number, extra = {}) =>
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
      envMap: reflection,
      envMapIntensity,
      fog: false,
      ...extra,
    });
  const metal = standard(0.42, 0.55, 0.85),
    paint = standard(0.3, 0.09, 0.5),
    rubber = standard(0.89, 0, 0.07),
    fabric = standard(0.75, 0, 0.25);
  const brakeLights = new T.MeshBasicMaterial({ fog: false });
  const lamp = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
  const materials = Object.values(M).map((slot) => {
    if (slot === M.Headlamp) return brakeLights;
    if (slot === M.Metal) return metal;
    if (slot === M.Fabric) return fabric;
    if (slot === M.Rubber) return rubber;
    if (slot === M.Lamp || slot === M.Red || slot === M.Amber) return lamp;
    return paint;
  });
  function mesh(geo: T.BufferGeometry, parent: T.Object3D = root) {
    groupVehicleMaterials(geo);
    const m = new T.Mesh(geo, materials);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const b = new VehicleBuilder();
  trailer(b);
  hull(b);
  fittings(b);
  b.block(0, MOTOR.y - 0.06, MOTOR.z - 0.12, 0.26, 0.34, 0.14, dark, M.Metal);
  b.push().translate(0, MOTOR.y, MOTOR.z).rotate(MOTOR.tilt, 0, 0);
  outboard(b);
  b.pop();
  mesh(b.build());
  const signs = new T.Mesh(
    stickers(),
    standard(0.45, 0, 0.4, { vertexColors: false, map: lettering(), alphaTest: 0.5 }),
  );
  signs.receiveShadow = true;
  root.add(signs);

  const tyre = trailerWheel();
  const wheels = spec.wheels.map((w) => {
    const pivot = new T.Group();
    const m = mesh(tyre, pivot);
    if (w.x < 0) m.rotation.y = Math.PI;
    pivot.position.x = w.x;
    root.add(pivot);
    return { pivot, m };
  });
  // The axle follows both spring ends, independent of the frame.
  const axle = new T.Mesh(
    new T.CylinderGeometry(0.03, 0.03, 1, 10),
    new T.MeshStandardMaterial({ color: galv }),
  );
  root.add(axle);
  const track = 2 * spec.wheels[1].x;
  const leaves = sides.flatMap((s) =>
    sides.map((d) => {
      const spring = new T.Mesh(new T.BoxGeometry(0.055, 0.032, 1), axle.material);
      root.add(spring);
      return { spring, mount: p(0.74 * s, -0.11, 0.36 * d), fraction: (track / 2 + 0.74 * s) / track };
    }),
  );
  const forward = p(0, 0, 1),
    hub = p(0, 0, 0);
  const socket = p(0, 0, 0).copy(spec.coupling),
    offset = p(0, 0, 0);
  const up = p(0, 1, 0),
    axis = p(0, 0, 0);
  return {
    root,
    update(trailer: Trailer, alpha: number, truck: T.Object3D) {
      followBody(root, trailer, alpha);
      // Use the truck's drawn pose, not its next physics position. The joint
      // can then pivot freely without ever drawing a gap at the tow ball.
      if (trailer.hitchedTo) {
        offset.copy(socket).applyQuaternion(root.quaternion);
        root.position
          .copy(hitchPoint(trailer.hitchedTo.tuning))
          .applyQuaternion(truck.quaternion)
          .add(truck.position)
          .sub(offset);
      }
      brakeLights.color.setHex((trailer.hitchedTo?.brake ?? 0) > 0.1 ? 0xff4132 : 0x9e100c);
      for (const [i, { pivot, m }] of wheels.entries()) {
        const w = trailer.wheels[i];
        pivot.position.y = -T.MathUtils.lerp(w.prevShown, w.shown, alpha);
        pivot.scale.y = trailer.tyres[i] ? 1 : 0.65;
        m.rotation.x = -T.MathUtils.lerp(w.prevSpin, w.rotation, alpha);
      }
      const left = wheels[0].pivot.position,
        right = wheels[1].pivot.position;
      axle.position.lerpVectors(left, right, 0.5);
      axis.subVectors(right, left);
      axle.scale.y = axis.length();
      axle.quaternion.setFromUnitVectors(up, axis.normalize());
      for (const { spring, mount, fraction } of leaves) {
        hub.lerpVectors(left, right, fraction);
        spring.position.lerpVectors(hub, mount, 0.5);
        axis.subVectors(mount, hub);
        spring.scale.z = axis.length();
        spring.quaternion.setFromUnitVectors(forward, axis.normalize());
      }
    },
  };
}
