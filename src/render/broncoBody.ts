import * as THREE from 'three';
import type { VehicleTuning } from '../data/vehicle';
import { press } from './bodyPanels';
import { cleanGeometry } from './bodyRefinement';
import { addBroncoGear } from './broncoGear';
import { addBroncoInterior } from './broncoInterior';
import { broncoColors as C, print, printOn } from './broncoPaint';
import * as S from './broncoShape';
import {
  behind,
  closed,
  dense,
  lay,
  lining,
  quilt,
  rounded,
  sheet,
  shifted,
  well,
  type Line,
  type Surface,
} from './measuredPanels';
import {
  BodyZone as Z,
  VehicleBuilder,
  VehicleMaterial as M,
  type VehicleMaterialId,
} from './vehicleGeometry';
import { movingWipers } from './wipers';

// The 1972 Bronco wagon. Axes as in the game: x across, y up from the body origin 0.12 m above the
// parked hubs, z backwards, so the nose is at -z. The outlines and curves are in broncoShape.ts, with
// the photographs they were measured from.
type V = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = THREE.MathUtils.lerp,
  ease = THREE.MathUtils.smoothstep;
const sides = [-1, 1];
/** Longest edge in the painted panels, so the soft folds along the side shade evenly. */
const FINE = 0.026;
const down = v(0, -1, 0);
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/** Points [u, f(z)] round the body, between two distances along the car. */
const along = (from: number, to: number, f: (z: number) => number, step = 0.05): Line => {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return steps(n).map((t) => {
    const z = mix(from, to, t);
    return [S.uAt(z), f(z)];
  });
};
/** A dark gap between two panels, drawn just proud of them. */
const gap = (b: VehicleBuilder, points: V[], zone: number = Z.Sides, r = 0.0028) =>
  b.chain(points, r, C.rubber, M.Rubber, zone);
const onSkin = (line: Line, s: number, out = 0) => lay(line, S.skin(s, out));
/** An opening's outline as distances round the body. */
const opening = (arch: Line): Line => arch.map(([z, y]) => [S.uAt(z), y]);

// --- Nose and guards ------------------------------------------------------------------------------

function guards(b: VehicleBuilder): void {
  const G = S.GRILLE;
  const mouth = rounded([
    [0, G.low],
    [G.x, G.low, 0.045],
    [G.x, G.high, 0.045],
    [0, G.high],
  ]);
  const corner = 0.83;
  for (const s of sides) {
    b.tag = Z.Front;
    const front = S.uNose(0.7);
    const bottom: Line = [
      ...opening(S.FRONT_ARCH).reverse(),
      [S.uAt(-1.62), 0.222],
      [S.uAt(-1.7), 0.262],
      [corner, 0.296],
      [S.uNose(0.74), 0.306],
      [0, 0.306],
    ];
    sheet(
      b,
      s,
      [
        [0, S.LIP],
        [front, S.LIP],
        ...along(-1.78, S.DOOR - 0.003, S.turn),
        [S.uAt(S.DOOR - 0.003), S.SILL],
        ...bottom,
        ...mouth,
      ],
      S.skin(s),
      C.paint,
      M.Paint,
      [],
      FINE,
    );
    // The mouth's return, back to the grille.
    const rim = lay(mouth, S.skin(s));
    well(
      b,
      rim,
      rim.map((p) => v(p.x, p.y, p.z + 0.03)),
      C.shade,
      M.Paint,
    );
    guardTop(b, s);
    archLip(b, s, S.FRONT_ARCH, Z.Front, 0.03);
    // The nose's lower edge turns under.
    const low = onSkin(bottom.slice(-4), s);
    press(b, [low, low.map((p) => v(p.x * 0.985, p.y + 0.004, p.z + 0.05))], down, C.shade);
  }
}

/**
 * The top of a front guard: from the turn of the side, over the crown and down to the bonnet's gap.
 * At the front the sections swing round the corner until they meet the bonnet's lip.
 */
function guardTop(b: VehicleBuilder, s: number): void {
  const rows: V[][] = [];
  const back = steps(9).map((t) => ({ t, z: mix(S.DOOR - 0.003, -1.6, t) }));
  const over = (outer: V, peak: V, inner: V) => {
    const c = v(outer.x + (outer.x - S.skinAt(S.uAt(outer.z), outer.y - 0.03).x) * 0.3, 0, outer.z);
    c.y = peak.y - 0.001;
    c.x = mix(c.x, peak.x, 0.06);
    c.z = mix(outer.z, peak.z, 0.06);
    const first = steps(7).map((q) =>
      outer
        .clone()
        .multiplyScalar((1 - q) ** 2)
        .addScaledVector(c, 2 * q * (1 - q))
        .addScaledVector(peak, q * q),
    );
    const second = steps(6)
      .slice(1)
      .map((q) => {
        const p = peak.clone().lerp(inner, q);
        p.y = mix(peak.y, inner.y, ease(q, 0, 1));
        return p;
      });
    // Start just under the side panel, so no gap opens between them.
    const lap = outer.clone();
    lap.y -= 0.008;
    lap.x -= 0.0008;
    return [lap, ...first, ...second];
  };
  const edge = (z: number) => {
    const t = 1 + (z - S.bonnetEdge(1).z) / (S.BONNET - S.bonnetEdge(1).z);
    return v(S.gapX(z), t > 2 ? S.cowl(S.gapX(z), z) : S.bonnetEdge(t).y, z);
  };
  for (const { z } of back) rows.push(over(S.skinAt(S.uAt(z), S.turn(z)), v(0.803, S.crown(z), z), edge(z)));
  // Round the corner: the outer end follows the skin, the inner end the bonnet's rolled front.
  const u0 = S.uAt(-1.6),
    u1 = S.uNose(0.697);
  for (const t of steps(12).slice(1)) {
    const u = mix(u0, u1, t);
    const outer = S.skinAt(u, 0.7);
    outer.copy(S.skinAt(u, t > 0.97 ? S.LIP : S.turn(outer.z)));
    const e = S.bonnetEdge(1 - ease(t, 0.12, 1));
    const lead = mix(-1.6, e.z, ease(t, 0, 0.35)),
      inner = v(S.gapX(lead), t < 0.35 ? S.bonnetEdge(1).y : e.y, lead);
    if (t > 0.97) inner.set(outer.x - 0.002, S.LIP + 0.002, outer.z + 0.002);
    const a = t * (Math.PI / 2);
    const peak = v(
      mix(0.803, 0.74, ease(t, 0.35, 1)),
      mix(S.crown(-1.62), S.LIP + 0.008, 1 - Math.cos(a) ** 0.7),
      mix(-1.6, -1.782, Math.sin(a) ** 0.9),
    );
    rows.push(over(outer, peak, inner));
  }
  b.tag = Z.Front;
  quilt(
    b,
    rows.map((row) => row.map((p) => v(s * p.x, p.y, p.z))),
    -s,
    C.paint,
  );
}

/** The pressed lip round a wheel opening, and its return into the wheelhouse. */
function archLip(b: VehicleBuilder, s: number, arch: Line, zone: number, back: number): void {
  const line = dense(arch, 0.035);
  const row = (by: number, out: number) =>
    shifted(line, by).map(([z, y]) => {
      const p = S.skinAt(S.uAt(z), Math.max(S.SILL, y), out);
      return v(s * p.x, p.y, p.z);
    });
  b.tag = zone;
  quilt(
    b,
    [row(0.062, 0), row(0.045, 0.007), row(0.024, 0.0125), row(0.004, 0.0135), row(0, 0.01)],
    s,
    C.paint,
  );
  press(b, [row(0, 0.01), row(0.004, -back)], down, C.well, M.Rubber);
}

function bonnet(b: VehicleBuilder): void {
  const across = [0, 0.12, 0.22, 0.28, 0.31, 0.34, 0.37, 0.4, 0.44, 0.5, 0.58, 0.65, 0.685, 1];
  const rows = [
    ...[0, 0.06, 0.16, 0.28, 0.42, 0.56, 0.7, 0.85],
    ...[1, 1.06, 1.12, 1.19, 1.3, 1.45, 1.6, 1.75, 1.88, 2],
  ];
  const point = (t: number, share: number) => {
    const e = S.bonnetEdge(t),
      x = share === 1 ? S.gapX(e.z) - 0.003 : share * (S.gapX(e.z) / 0.7);
    return v(x, e.y + S.bonnetRise(x, e.z, e.top), e.z + S.noseBow(x) * (1 - e.top) - 0.004 * (1 - e.top));
  };
  b.tag = Z.Front;
  for (const s of sides) {
    const grid = rows.map((t) => across.map((a) => point(t, a)));
    quilt(
      b,
      grid.map((row) => row.map((p) => v(s * p.x, p.y, p.z))),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    const lip = grid[0].map((p) => v(s * p.x, p.y, p.z));
    press(b, [lip, lip.map((p) => v(p.x, p.y + 0.004, p.z + 0.04))], down, C.shade);
    // The shut lines down the side and across the back, and over the grille.
    gap(
      b,
      rows.map((t) => {
        const e = S.bonnetEdge(t);
        return v(s * S.gapX(e.z), e.y - 0.001, e.z);
      }),
      Z.Front,
    );
    gap(
      b,
      steps(8).map((q) => {
        const x = q * S.gapX(S.BONNET);
        return v(s * x, S.bonnetEdge(2).y + S.bonnetRise(x, S.BONNET, 1), S.BONNET);
      }),
      Z.Front,
    );
    gap(
      b,
      steps(6).map((q) => S.skin(s)(q * 0.69, S.LIP + 0.001)),
      Z.Front,
    );
    // The panel in front of the windscreen, with its louvres, a wash jet and a bonnet hinge.
    const wide = [0, 0.15, 0.3, 0.36, 0.42, 0.5, 0.6, 0.66, 0.728];
    quilt(
      b,
      [S.BONNET, -0.5, -0.46, -0.425, -0.398].map((z) => wide.map((x) => v(s * x, S.cowl(x, z), z))),
      -s,
      C.paint,
      M.Paint,
      true,
    );
    for (let i = 0; i < 10; i++) {
      const x = 0.42 + i * 0.019,
        z = -0.487;
      b.block(s * x, S.cowl(x, z) + 0.001, z, 0.008, 0.005, 0.05, C.rubber, M.Rubber, Z.Front);
    }
    b.rod(
      v(s * 0.27, S.cowl(0.27, -0.5) - 0.004, -0.5),
      v(s * 0.27, S.cowl(0.27, -0.5) + 0.012, -0.5),
      0.007,
      C.chrome,
    );
  }
}

/** A sealed-beam lamp: a fluted glass dome in a bright ring. */
export function headlamp(b: VehicleBuilder, x: number, y: number, z: number): void {
  const r = 0.086,
    bulge = 0.24;
  b.tag = Z.Front;
  b.slot = M.Metal;
  b.push().translate(x, y, z);
  b.geometry(new THREE.TorusGeometry(r + 0.007, 0.0085, 8, 40), C.chrome);
  b.pop();
  b.slot = M.Headlamp;
  const dome = steps(5).map((t) => {
    const a = (1 - t) * (Math.PI / 2);
    return new THREE.Vector2(r * Math.sin(a), r * bulge * Math.cos(a));
  });
  b.push()
    .translate(x, y, z)
    .rotate(-Math.PI / 2, 0, 0);
  b.geometry(new THREE.LatheGeometry(dome, 32), C.lamp);
  b.pop();
  const flute = C.lamp.clone().multiplyScalar(0.84);
  const over = (dx: number, dy: number) =>
    v(x + dx, y + dy, z - 0.0005 - bulge * Math.sqrt(Math.max(0, r * r - dx * dx - dy * dy)));
  const line = (points: V[]) => b.chain(points, 0.0011, flute, M.Headlamp, Z.Front);
  for (let i = -5; i <= 5; i++) {
    const dx = i * 0.0143,
      h = Math.sqrt(0.08 ** 2 - dx * dx);
    line([-1, -0.5, 0, 0.5, 1].map((t) => over(dx, h * t)));
  }
  for (const dy of [-0.036, 0.032]) {
    const w = Math.sqrt(0.08 ** 2 - dy * dy);
    line([-1, -0.5, 0, 0.5, 1].map((t) => over(w * t, dy)));
  }
}

/** One white pressing: the lamp bezels, the bar with the letters, and the slots above and below it. */
function grille(b: VehicleBuilder): void {
  const G = S.GRILLE,
    L = S.LAMP;
  const at =
    (s: number, back = 0): Surface =>
    (x, y) =>
      v(s * x, y, -1.803 + S.noseBow(x) + 0.016 + back);
  const slots: Line[] = [];
  for (let column = 0; column < 3; column++)
    for (const row of [-4, -3, -2, -1, 1, 2, 3, 4]) {
      const x = 0.083 + column * 0.163,
        y = G.bar + Math.sign(row) * (0.0445 + (Math.abs(row) - 1) * 0.0295),
        w = 0.0725,
        h = 0.0098;
      slots.push(
        rounded([
          [x - w, y - h, 0.007],
          [x + w, y - h, 0.007],
          [x + w, y + h, 0.007],
          [x - w, y + h, 0.007],
        ]),
      );
    }
  const disc = (r: number): Line =>
    Array.from({ length: 36 }, (_, i) => {
      const a = (i / 36) * 2 * Math.PI;
      return [L.x + r * Math.cos(a), L.y + r * Math.sin(a)];
    });
  b.block(0, G.bar, -1.735, 1.16, 0.3, 0.03, C.rubber, M.Rubber, Z.Front);
  for (const s of sides) {
    b.tag = Z.Front;
    sheet(
      b,
      s,
      [
        [0, G.low - 0.01],
        [G.x + 0.012, G.low - 0.01],
        [G.x + 0.012, G.high + 0.01],
        [0, G.high + 0.01],
      ],
      at(s),
      C.grille,
      M.Paint,
      [...slots, disc(0.103)],
      0.2,
    );
    for (const slot of slots) {
      const rim = lay(closed(slot), at(s));
      well(
        b,
        rim,
        rim.map((p) => v(p.x, p.y, p.z + 0.02)),
        C.grille,
        M.Paint,
      );
    }
    const seat = L.z + 0.022;
    well(
      b,
      lay(closed(disc(0.103)), at(s)),
      closed(disc(0.09)).map(([x, y]) => v(s * x, y, seat)),
      C.rubber,
      M.Rubber,
    );
    // The bezel stands proud round the lamp.
    b.slot = M.Paint;
    b.push().translate(s * L.x, L.y, at(1)(L.x, 0).z);
    b.geometry(new THREE.TorusGeometry(0.108, 0.0065, 8, 40), C.grille);
    b.pop();
    headlamp(b, s * L.x, L.y, L.z + 0.012);
    // The amber turn signal at the end of the bar.
    const x = 0.408,
      face = at(1)(x, 0).z;
    b.block(s * x, G.bar, face - 0.003, 0.105, 0.052, 0.014, C.chrome, M.Metal, Z.Front, 0.005);
    b.block(s * x, G.bar, face - 0.012, 0.09, 0.038, 0.012, C.amber, M.Amber, Z.Front, 0.005);
    for (const dy of [-0.009, 0, 0.009])
      b.block(s * x, G.bar + dy, face - 0.0185, 0.08, 0.002, 0.002, C.amber, M.Amber, Z.Front);
  }
  printOn(b, 'bar', Z.Front, (a, t) => {
    const x = 0.262 - 0.524 * a;
    return at(1)(x, G.bar + (t - 0.5) * 0.046).setZ(at(1)(Math.abs(x), 0).z - 0.0015);
  });
}

// --- Sides ----------------------------------------------------------------------------------------

/** The rounded top of a door or rear panel, from the turn of the side in to the foot of the glass. */
function shoulder(b: VehicleBuilder, s: number, from: number, to: number, zone: number): void {
  const n = Math.ceil((to - from) / 0.045);
  const rows = steps(n).map((t) => {
    const u = mix(from, to, t),
      z = S.skinAt(u, 0.7).z,
      h = S.belt(z),
      base = S.turn(S.DOOR) + (h - S.belt(S.DOOR));
    return [
      [base - 0.0012, 0],
      [h - 0.022, 0.0006],
      [h - 0.011, 0.004],
      [h - 0.003, 0.0115],
      [h, 0.021],
      [h + 0.002, 0.066],
    ].map(([y, by]) => {
      const p = S.skinAt(u, y, -by);
      return v(s * p.x, p.y, p.z);
    });
  });
  b.tag = zone;
  quilt(b, rows, s, C.paint);
}

function side(b: VehicleBuilder, s: number): void {
  const F = S.DOOR + 0.003,
    R = S.DOOR_BACK;
  b.tag = Z.Sides;
  const top = (z: number) => S.turn(S.DOOR) + (S.belt(z) - S.belt(S.DOOR));
  // The door and the sill under it.
  sheet(
    b,
    s,
    [
      ...along(F, R, top, 0.1),
      ...rounded([
        [S.uAt(R), S.DOOR_LOW, 0.008],
        [S.uAt(F), S.DOOR_LOW, 0.008],
      ]),
    ],
    S.skin(s),
    C.paint,
    M.Paint,
    [],
    FINE,
  );
  sheet(
    b,
    s,
    [
      [S.uAt(S.DOOR - 0.003), S.DOOR_LOW - 0.005],
      [S.uAt(R + 0.005), S.DOOR_LOW - 0.005],
      [S.uAt(R + 0.005), S.SILL],
      [S.uAt(S.DOOR - 0.003), S.SILL],
    ],
    S.skin(s),
    C.paint,
    M.Paint,
    [],
    FINE,
  );
  shoulder(b, s, S.uAt(F), S.uAt(R), Z.Sides);
  gap(
    b,
    onSkin(
      dense(
        [
          [S.uAt(S.DOOR), 0.735],
          [S.uAt(S.DOOR), S.DOOR_LOW - 0.002],
          [S.uAt(R + 0.002), S.DOOR_LOW - 0.002],
          [S.uAt(R + 0.002), 0.735],
        ],
        0.08,
      ),
      s,
      -0.001,
    ),
  );
  // The rear panel runs round the corner to the middle of the tailgate.
  const back = S.uAt(R + 0.005);
  const line = (from: number, to: number, y: number): Line => steps(8).map((t) => [mix(from, to, t), y]);
  const tail = S.uAt(1.9);
  sheet(
    b,
    s,
    [
      ...along(R + 0.005, 1.9, top, 0.1),
      ...line(tail + 0.03, S.ROUND, top(1.98)),
      [S.ROUND, 0.262],
      [S.uTail(0.69), 0.262],
      [S.uTail(0.69), 0.125],
      [S.uTail(0.8), 0.12],
      [S.uAt(1.8), 0.09],
      [S.uAt(1.68), 0.063],
      ...opening(S.REAR_ARCH).reverse(),
      [back, S.SILL],
    ],
    S.skin(s),
    C.paint,
    M.Paint,
    [],
    FINE,
  );
  shoulder(b, s, back, S.ROUND, Z.Rear);
  // Its return is shallow: the tyre passes 5 mm inside it on the bump stops.
  archLip(b, s, S.REAR_ARCH, Z.Sides, 0.001);

  // The bright strip, from the guard back round the corner to the tailgate's edge and across it.
  const bright = (from: number, to: number, zone: number) => {
    const path = steps(Math.ceil((to - from) / 0.05)).map((t) => {
      const u = mix(from, to, t);
      return { u, y: S.strip(S.skinAt(u, 0.6).z) };
    });
    const row = (dy: number, out: number) => path.map(({ u, y }) => S.skin(s, out)(u, y + dy));
    b.tag = zone;
    quilt(
      b,
      [row(-0.0125, 0), row(-0.0115, 0.005), row(-0.004, 0.0062), row(-0.0025, 0.0032)],
      -s,
      C.chrome,
      M.Metal,
    );
    quilt(b, [row(-0.0025, 0.0032), row(0.0025, 0.0032)], -s, C.rubber, M.Rubber);
    quilt(
      b,
      [row(0.0025, 0.0032), row(0.004, 0.0062), row(0.0115, 0.005), row(0.0125, 0)],
      -s,
      C.chrome,
      M.Metal,
    );
  };
  bright(S.uAt(-1.7), S.uAt(S.DOOR - 0.006), Z.Front);
  bright(S.uAt(S.DOOR + 0.006), S.uAt(R - 0.005), Z.Sides);
  bright(S.uAt(R + 0.009), S.uTail(0.686), Z.Sides);
  bright(S.uTail(0.672), S.ROUND, Z.Rear);

  // Side markers, badges, handle, lock and hinges.
  const plate = (
    z: number,
    y: number,
    w: number,
    h: number,
    colour: THREE.Color,
    slot: VehicleMaterialId,
  ) => {
    const p = S.skinAt(S.uAt(z), y);
    const q = S.skinAt(S.uAt(z + 0.05), y);
    const zone = z < 0 ? Z.Front : Z.Rear;
    b.push()
      .translate(s * p.x, y, z)
      .rotate(0, s * Math.atan2(q.x - p.x, q.z - p.z), 0);
    b.block(0, 0, 0, 0.012, h + 0.014, w + 0.014, C.chrome, M.Metal, zone, 0.004);
    b.block(s * 0.006, 0, 0, 0.012, h, w, colour, slot, zone, 0.004);
    b.pop();
  };
  plate(-1.635, 0.494, 0.125, 0.046, C.amber, M.Amber);
  plate(1.79, 0.46, 0.12, 0.046, C.red, M.Red);
  const badge = (id: 'script' | 'engine', z: number, y: number, w: number, h: number) =>
    printOn(b, id, Z.Front, (a, t) => S.skin(s, 0.002)(S.uAt(z + s * (0.5 - a) * w), y + (t - 0.5) * h));
  badge('script', -0.665, 0.527, 0.27, 0.084);
  badge('engine', -1.635, 0.56, 0.082, 0.033);
  const grip = S.sideAt(0.69, 0.455);
  b.block(s * (grip + 0.004), 0.692, 0.45, 0.012, 0.034, 0.135, C.chrome, M.Metal, Z.Sides, 0.005);
  b.rod(v(s * (grip + 0.022), 0.694, 0.5), v(s * (grip + 0.022), 0.694, 0.395), 0.0085, C.chrome);
  for (const z of [0.5, 0.4]) b.rod(v(s * grip, 0.694, z), v(s * (grip + 0.022), 0.694, z), 0.0075, C.chrome);
  b.rod(v(s * 0.86, 0.555, 0.482), v(s * 0.8745, 0.555, 0.482), 0.0085, C.chrome);
  for (const y of [0.505, 0.235]) {
    const x = S.sideAt(y, S.DOOR);
    b.block(s * (x + 0.006), y, S.DOOR + 0.017, 0.02, 0.055, 0.026, C.paint, M.Paint, Z.Sides, 0.006);
    b.rod(
      v(s * (x + 0.014), y - 0.031, S.DOOR),
      v(s * (x + 0.014), y + 0.031, S.DOOR),
      0.0075,
      C.paint,
      M.Paint,
    );
  }
  // Fuel fillers for the two tanks, on the left only.
  if (s < 0)
    for (const z of [0.905, 1.49]) {
      const x = S.sideAt(0.508, z);
      b.rod(v(-x + 0.004, 0.508, z), v(-x - 0.016, 0.508, z), 0.03, C.chrome, M.Metal, Z.Sides);
      b.ring(-x - 0.014, 0.508, z, 0.026, 0.0045, C.chrome, M.Metal, 'x', Z.Sides);
      b.block(-x - 0.018, 0.508, z, 0.008, 0.012, 0.042, C.steel, M.Metal, Z.Sides);
    }
}

// --- Windows, hardtop and roof ---------------------------------------------------------------------

/** A panel with windows: the metal, its lining, and glass set in dark rubber with a bright strip. */
function framed(
  b: VehicleBuilder,
  s: number,
  edge: Line,
  at: Surface,
  panes: Line[],
  color: THREE.Color,
  zone: number,
  trim = C.rubber,
): void {
  b.tag = zone;
  sheet(b, s, edge, at, color, M.Paint, panes, 0.09);
  lining(b, s, edge, at, 0.022, C.trim, M.Fabric, panes, 0.2);
  for (const pane of panes) {
    const rim = lay(closed(pane), at);
    b.tag = zone;
    well(b, rim, lay(closed(pane), behind(at, s, 0.022)), C.rubber, M.Rubber);
    b.tag = Z.Glass;
    sheet(b, s, pane, behind(at, s, 0.009), C.glass, M.Glass, [], 0.3);
    b.chain(rim, 0.0065, C.rubber, M.Rubber, zone);
    if (trim !== C.rubber)
      b.chain(
        lay(closed(shifted(pane, area(pane) > 0 ? -0.0095 : 0.0095, true)), at),
        0.0042,
        trim,
        M.Metal,
        zone,
      );
  }
}
const area = (line: Line) =>
  line.reduce((sum, [x, y], i) => {
    const [p, q] = line[(i + 1) % line.length];
    return sum + x * q - p * y;
  }, 0);

function windscreen(b: VehicleBuilder): void {
  const at =
    (s: number): Surface =>
    (x, y) =>
      v(s * x, y, S.screenZ(y));
  const half = (y: number) => S.cabX(y) - 0.034;
  const TOP = 1.312,
    LOW = 0.796;
  // One flat frame with a single wide opening; the glass leans back 28 degrees.
  const pane = rounded([
    [-0.714, 0.846, 0.04],
    [0.714, 0.846, 0.04],
    [0.662, 1.274, 0.04],
    [-0.662, 1.274, 0.04],
  ]);
  framed(
    b,
    1,
    dense(
      [
        [-half(LOW), LOW],
        [half(LOW), LOW],
        [half(TOP), TOP],
        [-half(TOP), TOP],
      ],
      0.12,
    ),
    (x, y) => at(1)(x, y),
    [pane],
    C.paint,
    Z.Front,
    C.chrome,
  );
  for (const s of sides) {
    // The post turns from the screen round to the door.
    const rows = [
      [-0.034, 0],
      [-0.014, 0.0015],
      [-0.004, 0.008],
      [0, 0.022],
      [0, 0.04],
    ].map(([dx, dz]) =>
      steps(4).map((t) => {
        const y = mix(LOW - 0.02, TOP, t);
        return v(s * (S.cabX(y) + dx), y, S.screenZ(y) + dz);
      }),
    );
    b.tag = Z.Sides;
    quilt(b, rows, -s, C.paint);
    const inner = rows[4].map((p) => v(p.x - s * 0.022, p.y, p.z)),
      deep = rows[0].map((p) => v(p.x, p.y, p.z + 0.022));
    press(b, [deep, inner], v(-s, -0.3, 1), C.trim, M.Fabric);
  }
  // The wipers hang from the top rail.
  for (const x of [-0.31, 0.27]) {
    const pivot = v(x, 1.291, S.screenZ(1.291) - 0.004);
    b.rod(pivot, v(x, 1.287, pivot.z - 0.026), 0.011, C.chrome, M.Metal, Z.Front);
    if (movingWipers) continue;
    const near = (dx: number, y: number, off: number) => v(x + dx, y, S.screenZ(y) - off);
    b.rod(near(0, 1.287, 0.026), near(0.21, 1.247, 0.014), 0.0042, C.chrome, M.Metal, Z.Front);
    b.rod(near(0.05, 1.262, 0.01), near(0.4, 1.226, 0.01), 0.0052, C.rubber, M.Rubber, Z.Front);
  }
}

/** The door's window frame, with the swinging quarter glass ahead of the drop glass. */
function doorFrame(b: VehicleBuilder, s: number): void {
  const lean = (y: number, by: number) => S.screenZ(y) + by;
  const LOW = 0.772,
    TOP = 1.308,
    foot = 0.806,
    head = 1.276;
  const front = (y: number) => mix(-0.028, 0.004, (y - foot) / (head - foot));
  framed(
    b,
    s,
    dense(
      [
        [lean(LOW, 0.042), LOW],
        [lean(TOP, 0.042), TOP],
        [S.DOOR_BACK - 0.004, TOP],
        [S.DOOR_BACK - 0.004, LOW],
      ],
      0.1,
    ),
    S.cab(s),
    [
      rounded([
        [lean(foot, 0.086), foot, 0.02],
        [lean(head, 0.074), head, 0.02],
        [front(head) - 0.011, head, 0.015],
        [front(foot) - 0.011, foot, 0.015],
      ]),
      rounded([
        [front(foot) + 0.011, foot, 0.015],
        [front(head) + 0.011, head, 0.015],
        [S.DOOR_BACK - 0.04, head, 0.03],
        [S.DOOR_BACK - 0.04, foot, 0.015],
      ]),
    ],
    C.paint,
    Z.Sides,
    C.chrome,
  );
  gap(
    b,
    lay(
      dense(
        [
          [lean(LOW, 0.041), LOW + 0.006],
          [lean(TOP, 0.041), TOP],
        ],
        0.1,
      ),
      S.cab(s, -0.001),
    ),
  );
  gap(
    b,
    lay(
      [
        [S.DOOR_BACK, LOW + 0.004],
        [S.DOOR_BACK, TOP],
      ],
      S.cab(s, -0.001),
    ),
  );
  // The quarter glass's catch.
  b.block(s * (S.cabX(0.84) - 0.02), 0.84, -0.05, 0.02, 0.03, 0.012, C.chrome, M.Metal, Z.Trim, 0.004);
}

function hardtop(b: VehicleBuilder, s: number): void {
  const at = S.hardtop(s),
    LOW = 0.77,
    TOP = 1.309,
    F = S.DOOR_BACK + 0.004;
  // The side window, and half of the liftgate's. The panel's edge runs round that half.
  const window = rounded([
    [0.692, 0.822, 0.022],
    [0.692, 1.249, 0.022],
    [1.722, 1.249, 0.022],
    [1.792, 0.822, 0.022],
  ]);
  const low = 0.834,
    high = 1.238,
    across: Line = [
      ...steps(3).map((t): [number, number] => [mix(S.HARDTOP, S.uBack(0.634, low), t), low]),
      [S.uBack(0.592, high), high],
      ...steps(3)
        .slice(1)
        .map((t): [number, number] => [mix(S.uBack(0.592, high), S.HARDTOP, t), high]),
    ];
  const cut = [
    ...across.slice(0, 3),
    ...rounded([across[2], [...across[3], 0.022], [...across[4], 0.022], across[5]]).slice(1, -1),
    ...across.slice(5),
  ] as Line;
  const outer = (from: number, to: number, y: number): Line => steps(16).map((t) => [mix(from, to, t), y]);
  const edge: Line = [...outer(F, S.HARDTOP, TOP), ...[...cut].reverse(), ...outer(S.HARDTOP, F, LOW)];
  b.tag = Z.Roof;
  // The side and the back are flat panels. The post between them is one rounded piece, lapped over both.
  const fore = S.POST[0] + 0.006,
    aft = S.POST[S.POST.length - 1] - 0.006;
  sheet(b, s, [...outer(F, fore, TOP), ...outer(fore, F, LOW)], at, C.roof, M.Paint, [window], 0.09);
  const rear = [...outer(aft, S.HARDTOP, TOP), ...[...cut].reverse(), ...outer(S.HARDTOP, aft, LOW)];
  sheet(b, s, rear, at, C.roof, M.Paint, [], 0.09);
  const post = steps(6).map((t) => S.POST.map((u) => at(u, mix(LOW, TOP, t))));
  quilt(b, post, -s, C.roof);
  lining(b, s, edge, at, 0.02, C.trim, M.Fabric, [window], 0.16);
  const inner = S.hardtop(s, 0.02),
    seat = S.hardtop(s, 0.009);
  for (const [line, zone] of [
    [closed(window), Z.Sides],
    [cut, Z.Rear],
  ] as const) {
    const rim = lay(line, at);
    b.tag = zone;
    well(b, rim, lay(line, inner), C.rubber, M.Rubber);
    b.chain(rim, 0.0065, C.rubber, M.Rubber, zone);
    const turn = zone === Z.Sides ? (area(window) > 0 ? -0.0095 : 0.0095) : 0.0095;
    const bright = zone === Z.Sides ? closed(shifted(window, turn, true)) : shifted(cut, turn);
    b.chain(lay(bright, at), 0.0042, C.chrome, M.Metal, zone);
  }
  b.tag = Z.Glass;
  sheet(b, s, window, seat, C.glass, M.Glass, [], 0.3);
  sheet(b, s, cut, seat, C.glass, M.Glass, [], 0.3);
  // The liftgate's shut line, and the seams where the hardtop meets the body.
  gap(
    b,
    lay(
      dense(
        [
          [S.uBack(0.7, 0.788), 0.788],
          [S.uBack(0.645, 1.285), 1.285],
          [S.HARDTOP, 1.285],
        ],
        0.12,
      ),
      at,
    ),
    Z.Rear,
    0.0024,
  );
  gap(b, lay(outer(F, S.HARDTOP, S.belt(1) + 0.005), at), Z.Sides, 0.0035);
  // Two hinges under the roof's edge.
  b.block(s * 0.5, 1.292, S.gateZ(1.292) + 0.004, 0.09, 0.024, 0.014, C.roof, M.Paint, Z.Rear, 0.004);
}

function roof(b: VehicleBuilder): void {
  const shares = [0, 0.15, 0.3, 0.44, 0.56, 0.67, 0.76, 0.84, 0.9, 0.94, 0.97, 0.99, 1];
  const near = [0, 0.004, 0.012, 0.026, 0.045, 0.075, 0.12, 0.19, 0.3, 0.5, 0.75, 0.96];
  const r = 0.06,
    { side: half, back } = S.ROOF;
  const place = (f: number, t: number, late: boolean) => {
    const cut = t < r ? r - Math.sqrt(r * r - (r - t) ** 2) : 0,
      x = f * (half - cut);
    return { x, z: late ? back - t : S.roofFront(x) + t };
  };
  b.tag = Z.Roof;
  for (const s of sides) {
    const rows = [
      ...near.map((t) => shares.map((f) => place(f, t, false))),
      ...[...near].reverse().map((t) => shares.map((f) => place(f, t, true))),
    ];
    quilt(
      b,
      rows.map((row) => row.map(({ x, z }) => v(s * x, S.roofLip(z) + S.roofTop(x, z), z))),
      -s,
      C.roof,
      M.Paint,
      true,
    );
    const last = shares.length - 1;
    const ring: Line = [
      ...rows[0],
      ...rows.slice(1, -1).map((row) => row[last]),
      ...[...rows[rows.length - 1]].reverse(),
    ].map(({ x, z }) => [x, z]);
    const at = (y: number, out: number) => {
      const moved = shifted(ring, -out);
      return ring.map(([, z], i) => v(s * Math.max(0, moved[i][0]), S.roofLip(z) + y, moved[i][1]));
    };
    const top = ring.map(([x, z]) => v(s * x, S.roofLip(z) + S.roofTop(x, z), z));
    // The drip rail: a rolled edge that stands out from the panel and turns under.
    quilt(b, [top, at(0.006, 0.0005), at(0.003, 0.007), at(-0.004, 0.0085), at(-0.009, 0.007)], s, C.roof);
    press(b, [at(-0.009, 0.007), at(-0.009, -0.05)], down, C.roof);
  }
}

// --- Tail -----------------------------------------------------------------------------------------

function rear(b: VehicleBuilder): void {
  const at = S.skin(1);
  const tail = (x: number, y: number, out = 0) => {
    const p = S.skinAt(S.uTail(Math.abs(x)), y, out);
    return v(Math.sign(x) * p.x, p.y, p.z);
  };
  // Below the tailgate the panel steps in to a dark rail behind the bumper.
  b.block(0, 0.19, 1.945, 1.4, 0.15, 0.03, C.well, M.Metal, Z.Rear);
  for (const s of sides) {
    gap(
      b,
      steps(6).map((t) => tail(s * 0.679, mix(0.265, 0.756, t), 0.001)),
      Z.Rear,
      0.0035,
    );
    // The bottom edge of the tailgate, and two shallow pressed ribs across it.
    const low = steps(5).map((t) => tail(s * mix(0.0001, 0.676, t), 0.2625));
    press(b, [low, low.map((p) => v(p.x, p.y + 0.004, p.z - 0.03))], down, C.shade);
    b.tag = Z.Rear;
    for (const [y, h] of [
      [0.685, 0.03],
      [0.318, 0.024],
    ])
      quilt(
        b,
        [
          [-0.5, 0],
          [-0.28, 0.0045],
          [0.28, 0.0045],
          [0.5, 0],
        ].map(([share, out]) =>
          steps(6).map((t) => tail(s * mix(0.0001, 0.62, t), y + share * h, out + 0.0004)),
        ),
        s,
        C.paint,
      );
    // The tall lamp in its bright frame, with the small reversing lamp's red lens under it.
    const x = 0.745,
      z = 1.979;
    b.block(s * x, 0.463, z, 0.092, 0.252, 0.024, C.chrome, M.Metal, Z.Rear, 0.012);
    b.block(s * x, 0.463, z + 0.012, 0.067, 0.226, 0.026, C.red, M.Red, Z.Rear, 0.012);
    b.block(s * x, 0.405, z + 0.0255, 0.05, 0.046, 0.004, C.lamp, M.Lamp, Z.Rear);
    for (const dy of [-0.09, -0.02, 0.02, 0.055, 0.09])
      b.block(s * x, 0.463 + dy, z + 0.0255, 0.056, 0.0022, 0.002, C.red, M.Red, Z.Rear);
    b.block(s * x, 0.266, z - 0.002, 0.08, 0.082, 0.02, C.chrome, M.Metal, Z.Rear, 0.006);
    b.block(s * x, 0.266, z + 0.008, 0.064, 0.066, 0.018, C.red, M.Red, Z.Rear, 0.006);
    // The liftgate's handles are inside; a stay's bracket shows at each side.
  }
  printOn(b, 'ford', Z.Rear, (a, t) => tail(mix(0.298, 0.632, a), mix(0.382, 0.486, t), 0.002), 1);
  // The tailgate handle in its recess, and the liftgate's turn handle over it.
  const face = at(S.uTail(0), 0.548).z;
  b.block(0, 0.545, face + 0.001, 0.205, 0.058, 0.012, C.shade, M.Paint, Z.Rear, 0.005);
  b.block(0, 0.549, face + 0.011, 0.118, 0.032, 0.02, C.chrome, M.Metal, Z.Rear, 0.007);
  const glass = S.gateZ(0.803);
  b.block(0, 0.803, glass + 0.004, 0.05, 0.034, 0.014, C.chrome, M.Metal, Z.Rear, 0.006);
  b.rod(v(0, 0.803, glass + 0.008), v(0, 0.803, glass + 0.03), 0.009, C.chrome);
  b.rod(v(-0.045, 0.805, glass + 0.028), v(0.05, 0.8, glass + 0.028), 0.0075, C.chrome);
  // The plate on its hinged bracket, on the left.
  const px = -0.452,
    pz = tail(px, 0.47).z;
  b.block(px, 0.562, pz + 0.006, 0.2, 0.03, 0.02, C.paint, M.Paint, Z.Rear, 0.006);
  b.block(px, 0.47, pz + 0.014, 0.312, 0.162, 0.01, C.chrome, M.Metal, Z.Rear, 0.004);
  print(b, 'plate', px, 0.47, pz + 0.0205, 0.3, 0.15, Z.Rear);
}

/** The 1972 Bronco wagon with its lift, bigger tyres and a winch behind the factory bumper. */
export function buildBroncoBody(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry {
  const b = new VehicleBuilder();
  guards(b);
  bonnet(b);
  grille(b);
  windscreen(b);
  for (const s of sides) {
    side(b, s);
    doorFrame(b, s);
    hardtop(b, s);
  }
  roof(b);
  rear(b);
  addBroncoInterior(b);
  addBroncoGear(b, tuning, wheel);
  return cleanGeometry(b.build());
}

export { buildBroncoBoards, buildBroncoWheel } from './broncoGear';
