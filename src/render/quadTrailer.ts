import * as T from 'three';
import { hitchPoint, quadTrailer as spec } from '../data/trailers';
import type { VehicleTuning } from '../data/vehicle';
import type { Trailer } from '../sim/trailer';
import { followBody } from './followBody';
import { extrudeX, sideShape, type Vtx } from './bodyShapes';
import {
  VehicleBuilder,
  VehicleMaterial as M,
  BodyZone as Z,
  groupVehicleMaterials,
} from './vehicleGeometry';
import { buildVehicleWheel } from './vehicleWheel';
import { badgeText, plateText } from './patrolLettering';
import { wheelBack } from './wheelBack';

const steel = new T.Color(0xb6bcbf),
  dark = new T.Color(0x343b3f),
  black = new T.Color(0x17191c);
const tread = new T.Color(0x26282a),
  alloy = new T.Color(0xeeeeea),
  red = new T.Color(0xed241a);
const webbing = new T.Color(0xffb000),
  amber = new T.Color(0xff7206),
  lens = new T.Color(0xb40c08);
const sides = [-1, 1];
const p = (x: number, y: number, z: number) => new T.Vector3(x, y, z);

// Point local Y along a strap, chassis member or guard. Keep the broad face of
// webbing presented to the end of the tray.
function along(b: VehicleBuilder, a: T.Vector3, end: T.Vector3, normal: T.Vector3) {
  const y = end.clone().sub(a).normalize();
  const x = new T.Vector3().crossVectors(y, normal).normalize();
  b.push(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)).setPosition(a.lerp(end, 0.5)));
}

// The quad's balloon tyres, with staggered V lugs, dished hubs and four studs.
// Wheel centre is the origin, outside to +X.
function quadWheel(b: VehicleBuilder) {
  b.slot = M.Rubber;
  const tyre = [
    [0.147, -0.11],
    [0.205, -0.134],
    [0.26, -0.127],
    [0.285, -0.09],
    [0.289, 0],
    [0.285, 0.09],
    [0.26, 0.127],
    [0.205, 0.134],
    [0.147, 0.11],
  ];
  b.push().rotate(0, 0, -Math.PI / 2);
  b.geometry(
    new T.LatheGeometry(
      tyre.map(([r, x]) => new T.Vector2(r, x)),
      32,
    ),
    tread,
  );
  b.pop();
  for (const side of sides) {
    for (let i = 0; i < 16; i++) {
      b.push()
        .rotate(((i + side * 0.16) * Math.PI) / 8, 0, 0)
        .translate(side * 0.064, 0.287, 0)
        .rotate(0, side * 0.48, -side * 0.1);
      b.block(0, 0, 0, 0.134, 0.035, 0.046, black, M.Rubber);
      b.pop();
    }
    b.ring(0.13 * side, 0, 0, 0.204, 0.004, dark, M.Rubber, 'x');
  }
  b.rod(p(-0.115, 0, 0), p(0.114, 0, 0), 0.153, dark);
  b.ring(0.115, 0, 0, 0.145, 0.011, alloy, M.Metal, 'x');
  for (let i = 0; i < 8; i++) {
    b.push().rotate((i * Math.PI) / 4, 0, 0);
    b.block(0.119, 0.096, 0, 0.02, 0.1, 0.031, steel, M.Metal);
    if (i % 2 === 0) b.rod(p(0.13, 0.044, 0), p(0.146, 0.044, 0), 0.01, alloy);
    b.pop();
  }
  b.rod(p(0.11, 0, 0), p(0.137, 0, 0), 0.059, steel);
  b.rod(p(0.134, 0, 0), p(0.148, 0, 0), 0.032, black);
}

// Coordinates from the middle of the deck. Negative Z is the nose of the quad.
function quad(b: VehicleBuilder) {
  const shape = (outline: Vtx[], half: number, color: T.Color, bevel = 0.022) =>
    extrudeX(b, sideShape(outline), -half, half, color, M.Paint, Z.Sides, bevel, [], 2);
  // Skid plate, engine, cooling fins and transmission between the foot wells.
  b.block(0, 0.265, 0, 0.42, 0.085, 1.45, dark, M.Metal, Z.Trim, 0.025);
  b.block(0, 0.465, 0, 0.41, 0.38, 0.58, black, M.Rubber, Z.Trim, 0.045);
  for (let j = 0; j < 5; j++) b.block(0, 0.47 + 0.023 * j, -0.125, 0.45, 0.013, 0.21, steel, M.Metal);
  b.rod(p(-0.235, 0.408, 0.085), p(0.235, 0.408, 0.085), 0.124, dark);
  shape(
    [
      [-0.63, 0.62],
      [-0.48, 0.9, 0.07],
      [-0.32, 0.945, 0.07],
      [-0.1, 0.863],
      [0.46, 0.73],
      [0.4, 0.53],
      [-0.18, 0.54],
    ],
    0.247,
    red,
    0.045,
  );
  shape(
    [
      [-0.25, 0.84],
      [-0.18, 0.91, 0.04],
      [0.08, 0.86, 0.08],
      [0.52, 0.91, 0.06],
      [0.58, 0.81],
      [0.49, 0.737],
      [-0.17, 0.748],
    ],
    0.188,
    black,
    0.04,
  );
  b.rod(p(0, 0.92, -0.339), p(0, 0.967, -0.339), 0.067, black);
  b.rod(p(0, 0.86, -0.47), p(0, 1.079, -0.348), 0.047, dark);
  b.block(0, 1.055, -0.346, 0.23, 0.137, 0.158, black, M.Rubber, Z.Trim, 0.035);
  b.block(0, 1.08, -0.266, 0.147, 0.064, 0.009, steel, M.Metal);
  b.chain(
    [
      p(-0.47, 1.169, -0.222),
      p(-0.27, 1.169, -0.27),
      p(-0.13, 1.067, -0.345),
      p(0.13, 1.067, -0.345),
      p(0.27, 1.169, -0.27),
      p(0.47, 1.169, -0.222),
    ],
    0.018,
    steel,
  );
  for (const s of sides) {
    b.rod(p(0.32 * s, 1.169, -0.258), p(0.485 * s, 1.169, -0.218), 0.032, black, M.Rubber);
    b.rod(p(0.29 * s, 1.166, -0.27), p(0.37 * s, 1.17, -0.36), 0.011, black);
    b.push()
      .translate(0.386 * s, 1.17, -0.355)
      .rotate(0, -s * 0.32, 0.06 * s);
    b.block(0, 0, 0, 0.23, 0.095, 0.047, red, M.Paint, Z.Trim, 0.022);
    b.pop();
    b.block(0.366 * s, 0.295, 0, 0.32, 0.054, 0.589, black, M.Rubber, Z.Trim, 0.014);
    for (let j = -3; j <= 3; j++) b.block(0.38 * s, 0.326, j * 0.058, 0.26, 0.011, 0.018, dark, M.Rubber);
    b.rod(p(0.235 * s, 0.409, 0.085), p(0.244 * s, 0.409, 0.085), 0.072, steel);
  }
  for (const d of sides) {
    const front = d < 0;
    const z = d * 0.632;
    b.rod(p(-0.43, 0.305, z), p(0.43, 0.305, z), 0.048, dark);
    for (const s of sides) {
      b.push()
        .translate(0.43 * s, 0.305, z)
        .rotate(0, s < 0 ? Math.PI : 0, 0);
      quadWheel(b);
      b.pop();
      b.rod(p(0.32 * s, 0.303, z), p(0.17 * s, 0.66, z), 0.04, steel);
      b.rod(p(0.36 * s, 0.303, z), p(0.16 * s, 0.25, z - 0.24 * d), 0.021, black);
    }
    // Swept mudguards drop beside the rider's feet. A dark lower lip follows each arch.
    const arch: Vtx[] = [
      [0.202, 0.295],
      [0.252, 0.6],
      [0.38, 0.788, 0.076],
      [0.74, 0.824, 0.08],
      [0.927, 0.746, 0.032],
      [0.905, 0.668],
      [0.47, 0.676],
      [0.328, 0.54],
      [0.293, 0.295],
    ];
    b.push().rotate(0, front ? Math.PI : 0, 0);
    shape(arch, 0.565, red, 0.025);
    b.push().translate(0, -0.027, 0);
    shape(arch, 0.562, black, 0.014);
    b.pop();
    for (const s of sides) {
      // The decal follows the slant of the guard, just above the tyre.
      b.push()
        .translate(0.566 * s, 0.754, 0.59)
        .rotate(-0.084, 0, 0);
      b.block(0, 0, 0, 0.004, 0.061, 0.29, dark, M.Rubber);
      badgeText(b, '4X4', p(0.003 * s, 0, 0), 0, -s, 0.041, alloy, Z.Sides);
      for (const z of [-0.111, 0.111]) b.block(0.003 * s, 0, z, 0.004, 0.043, 0.029, webbing);
      b.pop();
    }
    b.block(0, 0.613, 0.72, 0.537, 0.209, 0.356, black, M.Rubber, Z.Trim, 0.04);
    b.block(0, 0.752, 0.638, 0.47, 0.177, 0.44, red, M.Paint, Z.Trim, 0.028);
    for (const s of sides) {
      b.block(0.389 * s, 0.71, 0.917, 0.232, 0.093, 0.047, black, M.Rubber, Z.Trim, 0.019);
      b.block(0.389 * s, 0.71, 0.945, 0.205, 0.064, 0.018, front ? alloy : lens, front ? M.Lamp : M.Red);
      b.rod(p(0.24 * s, 0.811, 0.55), p(0.24 * s, 0.901, 0.55), 0.021, black);
      b.rod(p(0.24 * s, 0.79, 0.774), p(0.24 * s, 0.901, 0.83), 0.021, black);
      b.rod(p(0.34 * s, 0.881, 0.44), p(0.34 * s, 0.881, 0.956), 0.018, black);
    }
    // Luggage racks with a rail at the end for the two crossing straps.
    for (let j = 0; j < 6; j++) {
      const rz = 0.45 + j * 0.1;
      b.rod(p(-0.356, 0.9, rz), p(0.356, 0.9, rz), j === 5 ? 0.021 : 0.014, black);
    }
    b.chain(
      [p(-0.32, 0.894, 0.45), p(-0.32, 0.98, 0.45), p(0.32, 0.98, 0.45), p(0.32, 0.894, 0.45)],
      0.014,
      black,
    );
    if (front) {
      for (let j = 0; j < 4; j++) b.block(0, 0.566 + j * 0.041, 0.907, 0.365, 0.017, 0.02, dark, M.Metal);
      b.chain(
        [
          p(-0.22, 0.29, 0.69),
          p(-0.29, 0.47, 0.963),
          p(-0.29, 0.678, 0.963),
          p(0.29, 0.678, 0.963),
          p(0.29, 0.47, 0.963),
          p(0.22, 0.29, 0.69),
        ],
        0.026,
        dark,
      );
    } else {
      b.rod(p(0.219, 0.483, 0.46), p(0.219, 0.483, 0.857), 0.074, steel);
      b.rod(p(0.219, 0.483, 0.85), p(0.219, 0.483, 0.919), 0.042, black);
      b.block(0, 0.59, 0.906, 0.246, 0.087, 0.045, lens, M.Red, Z.Rear, 0.016);
    }
    for (const s of sides) {
      const top = p(-s * 0.301, 0.902, 0.971);
      const end = p(s * 0.59, 0.057, 1.085 + s * 0.008);
      const length = top.distanceTo(end);
      b.ring(top.x, 0.902, 0.95, 0.032, 0.008, webbing, M.Fabric, 'x');
      b.ring(end.x, 0.035, end.z, 0.035, 0.009, steel, M.Metal);
      along(b, top, end, p(0, 0, 1));
      b.block(0, 0, 0, 0.057, length, 0.011, webbing, M.Fabric);
      for (const edge of sides) b.block(edge * 0.023, 0, 0.006, 0.003, length, 0.002, amber, M.Fabric);
      b.block(0, 0.32, 0, 0.077, 0.134, 0.036, steel, M.Metal);
      b.block(0, 0.32, 0.026, 0.045, 0.103, 0.026, black, M.Rubber);
      b.block(0, 0.355, 0.041, 0.063, 0.028, 0.014, amber);
      b.pop();
    }
    b.pop();
  }
}

function tray(b: VehicleBuilder) {
  const { bed, coupling: c } = spec;
  const tail = bed.cz + bed.hz;
  b.block(0, bed.y - 0.022, bed.cz, bed.hx * 2, 0.044, bed.hz * 2, dark, M.Metal);
  for (let j = -7; j <= 7; j++)
    b.block(j * 0.084, bed.y - 0.002, bed.cz, 0.074, 0.005, bed.hz * 2 - 0.04, steel, M.Metal);
  b.block(0, 0.099, tail - 0.025, 1.35, 0.142, 0.054, steel, M.Metal);
  b.block(0, 0.105, tail + 0.012, 0.311, 0.103, 0.022, black, M.Rubber);
  b.block(0, 0.105, tail + 0.024, 0.294, 0.085, 0.007, webbing);
  plateText(b, 'QL-404', 0, 0.105, tail + 0.03, 1);
  for (const s of sides) {
    // Square chassis rails, spring hangers and A frame running up to the ball.
    b.block(0.53 * s, 0.075, bed.cz, 0.076, 0.105, 2.2, dark, M.Metal);
    for (const d of sides) b.block(0.53 * s, -0.02, 0.418 * d, 0.066, 0.12, 0.059, dark, M.Metal);
    const start = p(0.53 * s, 0.075, -0.947),
      end = p(0, c.y, c.z + 0.192);
    const length = start.distanceTo(end);
    along(b, start, end, p(0, 1, 0));
    b.block(0, 0, 0, 0.079, length, 0.098, dark, M.Metal);
    b.pop();
    b.chain(
      [p(0.086 * s, c.y, c.z + 0.407), p(0.089 * s, c.y - 0.13, c.z + 0.17), p(0.05 * s, c.y - 0.06, c.z)],
      0.011,
      steel,
    );
    b.block(0.662 * s, 0.163, bed.cz, 0.035, 0.117, 2.24, steel, M.Metal);
    for (let j = 0; j < 4; j++)
      b.block(s * 0.681, 0.159, -1.125 + 0.61 * j, 0.009, 0.043, 0.175, j < 2 ? amber : lens, M.Paint);
    // Folded wheel guards, rubber flaps, reflectors and rear combination lamps.
    const x = 0.82 * s;
    b.block(x, 0.334, 0, 0.318, 0.032, 0.46, steel, M.Metal);
    b.block(0.975 * s, 0.307, 0, 0.015, 0.079, 0.46, steel, M.Metal);
    for (const d of sides) {
      const a = p(x, 0.334, 0.221 * d),
        end = p(x, -0.085, 0.486 * d);
      const l = a.distanceTo(end);
      along(b, a, end, p(1, 0, 0));
      b.block(0, 0, 0, 0.029, l, 0.319, steel, M.Metal);
      b.block(-0.026 * d, 0, 0.153 * s, 0.081, l, 0.015, steel, M.Metal);
      b.pop();
      b.block(0.729 * s, 0.126, 0.355 * d, 0.143, 0.031, 0.061, dark, M.Metal);
    }
    b.block(x, -0.189, 0.477, 0.301, 0.253, 0.022, black, M.Rubber);
    b.block(x, -0.096, 0.492, 0.253, 0.045, 0.009, lens, M.Red);
    b.block(0.514 * s, 0.098, tail + 0.014, 0.275, 0.104, 0.038, black, M.Rubber, Z.Rear, 0.012);
    b.block(0.474 * s, 0.098, tail + 0.036, 0.158, 0.069, 0.023, lens, M.Headlamp);
    b.block(0.599 * s, 0.098, tail + 0.036, 0.062, 0.069, 0.023, amber, M.Amber);
    b.block(0.243 * s, 0.098, tail + 0.009, 0.135, 0.045, 0.015, alloy);
  }
  b.block(0, c.y + 0.014, c.z + 0.137, 0.121, 0.099, 0.343, steel, M.Metal, Z.Front, 0.029);
  b.block(0, c.y + 0.083, c.z + 0.106, 0.051, 0.041, 0.166, dark, M.Metal);
  b.block(0, c.y + 0.106, c.z + 0.169, 0.077, 0.022, 0.064, black, M.Rubber);
  b.push().translate(0, bed.y, bed.cz);
  quad(b);
  b.pop();
}

// Reuse the same meshes on every retry. Only the physics body changes.
export function quadView(reflection: T.Texture) {
  const root = new T.Group();
  root.name = 'Quad Run';
  const standard = (roughness: number, metalness: number, envMapIntensity: number) =>
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      metalness,
      envMap: reflection,
      envMapIntensity,
      fog: false,
    });
  const metal = standard(0.38, 0.63, 0.81),
    paint = standard(0.32, 0.09, 0.44),
    rubber = standard(0.89, 0, 0.07);
  const strap = standard(0.8, 0, 0.25);
  strap.emissive.set(0x6d3500);
  const brakeLights = new T.MeshBasicMaterial({ fog: false });
  const lamp = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
  const materials = Object.values(M).map((slot) => {
    if (slot === M.Headlamp) return brakeLights;
    if (slot === M.Metal) return metal;
    if (slot === M.Fabric) return strap;
    if (slot === M.Rubber) return rubber;
    if (slot === M.Lamp || slot === M.Red || slot === M.Amber) return lamp;
    return paint;
  });
  function mesh(geo: T.BufferGeometry, parent = root) {
    groupVehicleMaterials(geo);
    const m = new T.Mesh(geo, materials);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const b = new VehicleBuilder();
  tray(b);
  mesh(b.build());
  const tyre = wheelBack(
    buildVehicleWheel({ wheelRadius: spec.wheelRadius, wheelWidth: spec.wheelWidth } as VehicleTuning, alloy),
  );
  const wheels = spec.wheels.map((w) => {
    const pivot = new T.Group();
    const m = mesh(tyre, pivot);
    if (w.x < 0) m.rotation.y = Math.PI;
    pivot.position.x = w.x;
    root.add(pivot);
    return { pivot, m };
  });
  // The axle follows both spring ends, independent of the tray.
  const axle = new T.Mesh(
    new T.CylinderGeometry(0.036, 0.036, 1, 10),
    new T.MeshStandardMaterial({ color: dark }),
  );
  root.add(axle);
  const leaves = sides.flatMap((s) =>
    sides.map((d) => {
      const spring = new T.Mesh(new T.BoxGeometry(0.063, 0.035, 1), axle.material);
      root.add(spring);
      return { spring, mount: p(0.53 * s, -0.075, 0.418 * d), fraction: (0.82 + 0.53 * s) / 1.64 };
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
