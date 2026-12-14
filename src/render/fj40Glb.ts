import { addNose, addCab, cabFit, lampShift } from './fj40Bodywork';
import { addGuards, removeFront, roadTyre } from './fj40Panels';
import { mountSpare } from './spares';
import { crebDetail } from './crebDetail';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vec3 } from '../sim/vehicle/math';
import type { VehicleTuning } from '../data/vehicle';
import { FJ40_BODY_LIFT, FJ40_CAB_DROP, useFj40Cab, vehicles } from '../data/vehicles';
import { BodyZone as Z, VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';
import { addVehicleInterior } from './vehicleInterior';
import { addFj40GlbEquipment, CREB_SPARE_Z } from './vehicleEquipment';
import { cleanGeometry } from './bodyRefinement';
import { standardLivery, type Livery } from './vehicleBody';

/**
 * The Blender-built FJ40 (public/models/fj40.glb, tools/blender/fj40) as the short-wheelbase
 * 40 Series' body and wheels. TEST BRANCH ONLY (fj40-blender-test): the GLB is loaded once
 * before the drive starts; ?fj40=code keeps the hand-coded body, and a failed load falls back
 * to it too. The GLB is Y-up, metres, nose to -Z: already the game's frame.
 *
 * Kept from the code car: the cabin and dials (the cockpit camera and instruments are laid out
 * on them), the roof rack the planks ride on, the roof spare and aerial, and the moving axles
 * and springs (VehicleSuspension). Left out of the GLB for the same reason: interior_*,
 * chassis_axle_*, chassis_spring_*; the wheel_* nodes become the shared wheel geometry.
 */

/**
 * GLB hubs are at y = -0.108 and the tyres meet the ground. The game parks its hubs at
 * y = -0.12, so 12 mm down would put the model's hubs on the axles. Since v1.86 the body
 * stands FJ40_BODY_LIFT above that (see its note). The +0.108 of v1.81 lined the roof up with
 * the code body and left a 120 mm gap above each tyre.
 */
const LIFT = -0.012 + FJ40_BODY_LIFT;
/**
 * The rear spare, as modelled, covered the left tail lamp. v1.83 moved it 0.22 m inboard, which
 * put it across the seam between the two barn doors, where no carrier could hold it. Since
 * v1.86 it is on the left door alone, 0.19 m higher: over the lamp and across the foot of that
 * door's window, as rear-34-left.jpg carries its spare, centred on the door so it stays inside
 * the body's side. 15 mm further off the door, the tyre clears the door's upper hinge.
 */
const SPARE_SHIFT = { x: 0.01, y: 0.19, z: 0.015 };
const GLB_TYRE_R = 0.392;

let gltfRoot: THREE.Object3D | null = null;
let loading: Promise<void> | null = null;

export function fj40GlbWanted(): boolean {
  if (typeof location === 'undefined') return false;
  return new URLSearchParams(location.search).get('fj40') !== 'code';
}

/** Whether the GLB is loaded and the shortie is drawn from it. */
export function fj40GlbActive(): boolean {
  return gltfRoot !== null && fj40GlbWanted();
}

/** Load the GLB (once). Never rejects: on failure the code body is used. */
export function loadFj40Glb(): Promise<void> {
  if (!fj40GlbWanted()) return Promise.resolve();
  loading ??= new GLTFLoader()
    .loadAsync(`${import.meta.env.BASE_URL}models/fj40.glb`)
    .then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      gltfRoot = gltf.scene;
      useFj40Cab(true);
      console.info('[fj40] Blender GLB loaded');
    })
    .catch((err: unknown) => {
      console.warn('[fj40] GLB failed to load; using the code body', err);
    });
  return loading;
}

/** The named part a mesh belongs to (multi-material parts load as a group of meshes). */
function partName(o: THREE.Object3D): string {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (/^(body|trim|glass|wheel|spare|lamp|chassis|interior)_?/.test(p.name)) return p.name;
  }
  return o.name;
}

function zoneOf(part: string): number {
  if (part.startsWith('body_front')) return Z.Front;
  if (part.startsWith('body_sides')) return Z.Sides;
  if (part.startsWith('body_rear')) return Z.Rear;
  if (part.startsWith('body_roof')) return Z.Roof;
  if (part.startsWith('glass_')) return Z.Glass;
  return Z.Trim;
}

function slotAndColour(part: string, mat: THREE.MeshStandardMaterial, livery: Livery): [number, THREE.Color] {
  const name = mat.name;
  const c = mat.color ? mat.color.clone() : new THREE.Color(0.5, 0.5, 0.5);
  if (name === 'paint') return [M.Paint, livery.body.clone()];
  if (name === 'paint_roof') return [M.Paint, livery.roof.clone()];
  if (name === 'glass') return [part.startsWith('trim_mirror') ? M.Mirror : M.Glass, c];
  if (name === 'lamp_lens') return [part.startsWith('lamp_head') ? M.Headlamp : M.Lamp, c];
  if (name === 'lamp_red') return [M.Red, c];
  if (name === 'lamp_amber') return [M.Amber, c];
  if (name.startsWith('interior')) return [M.Fabric, c];
  if (name === 'trim_black' || name === 'tyre_rubber' || name === 'chassis_black') return [M.Rubber, c];
  if (name === 'trim_white' || name === 'wheel_white') return [M.Paint, c];
  return [M.Metal, c];
}

interface Soup {
  pos: number[];
  nrm: number[];
  col: number[];
  tag: number[];
  slot: number[];
}

function addMesh(
  soup: Soup,
  mesh: THREE.Mesh,
  part: string,
  livery: Livery,
  map: (v: THREE.Vector3) => void,
): void {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const p = geo.getAttribute('position'),
    n = geo.getAttribute('normal');
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const groups = geo.groups.length ? geo.groups : [{ start: 0, count: p.count, materialIndex: 0 }];
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
  const v = new THREE.Vector3(),
    nv = new THREE.Vector3();
  const zone = zoneOf(part);
  const first = soup.slot.length;
  for (const g of groups) {
    const [slot, colour] = slotAndColour(
      part,
      mats[g.materialIndex ?? 0] as THREE.MeshStandardMaterial,
      livery,
    );
    for (let i = g.start; i < Math.min(g.start + g.count, p.count); i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      map(v);
      soup.pos.push(v.x, v.y, v.z);
      if (n) nv.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize();
      else nv.set(0, 1, 0);
      soup.nrm.push(nv.x, nv.y, nv.z);
      soup.col.push(colour.r, colour.g, colour.b);
      soup.tag.push(zone);
      soup.slot.push(slot);
    }
  }
  if (part.startsWith('trim_mirror')) markMirrorGlass(soup, first);
  if (geo !== mesh.geometry) geo.dispose();
}

/**
 * The door mirrors' glass is chrome in the model, so it loaded as plain metal and the working
 * mirrors (which look for the Mirror slot) found nothing on this car. The flat chrome face that
 * looks straight back is the glass; its bevels and the reflector's edge stay metal, or each
 * would count as a mirror of its own.
 */
function markMirrorGlass(soup: Soup, first: number): void {
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  for (let i = first; i + 2 < soup.slot.length; i += 3) {
    if (soup.slot[i] !== M.Metal) continue;
    a.fromArray(soup.pos, i * 3);
    b.fromArray(soup.pos, i * 3 + 3).sub(a);
    c.fromArray(soup.pos, i * 3 + 6).sub(a);
    if (b.cross(c).normalize().z > 0.99) soup.slot[i] = soup.slot[i + 1] = soup.slot[i + 2] = M.Mirror;
  }
}

function soupGeometry(s: Soup): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(s.nrm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((s.pos.length / 3) * 2), 2));
  geo.setAttribute('tag', new THREE.Float32BufferAttribute(s.tag, 1));
  geo.setAttribute('materialSlot', new THREE.Float32BufferAttribute(s.slot, 1));
  return geo;
}

/**
 * Wheels, the code cabin and the moving axles stay out. The stock bumpers are left out too:
 * the touring bull bar and the rear bar take their place, and the two together z-fought. So
 * is the model's door-mounted spare carrier: the spare hangs on the swing-away carrier in
 * vehicleEquipment.ts.
 */
const skipInBody =
  /^(wheel_|interior_|chassis_axle|chassis_spring|trim_bumper_|trim_reflector|trim_spare_carrier)/;

/** The GLB body in the game's attributes, with the code cabin, rack, roof spare and aerial. */
export function buildFj40GlbBody(
  tuning: VehicleTuning,
  wheel: THREE.BufferGeometry,
  livery: Livery = standardLivery,
): THREE.BufferGeometry {
  if (!gltfRoot) throw new Error('fj40.glb not loaded');
  // ?fj40paint=b22d1f tries another body colour (test branch only); otherwise the livery's.
  const paint = new URLSearchParams(location.search).get('fj40paint');
  if (paint && /^[0-9a-f]{6}$/i.test(paint)) livery = { ...livery, body: new THREE.Color(`#${paint}`) };
  const soup: Soup = { pos: [], nrm: [], col: [], tag: [], slot: [] };
  gltfRoot.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const part = partName(o);
    if (
      skipInBody.test(part) ||
      (crebDetail &&
        /^(spare|lamp_indicator_f|trim_indicator_housing|trim_grille_surround|trim_bonnet_vent|trim_grille_back|body_roof|trim_drip_rail|trim_wiper|trim_windscreen_frame|trim_handle_door|trim_hinges_door)/.test(
          part,
        ))
    )
      return;
    const first = soup.slot.length;
    addMesh(soup, o as THREE.Mesh, part, livery, (v) => {
      if (!crebDetail) {
        v.y += LIFT;
        if (part.startsWith('spare')) v.add(SPARE_SHIFT);
        return;
      }
      if (/^(lamp_head|trim_bezel_head)/.test(part)) {
        v.x += Math.sign(v.x) * lampShift.x;
        v.y += lampShift.y;
        v.z += lampShift.z;
      }
      if (part === 'trim_grille_mesh' || part === 'trim_badge') {
        v.y = 0.485 + (v.y - 0.475) * (part === 'trim_badge' ? 1.17 : 1.29);
        v.z -= 0.044;
      }
      if (v.y > 0.83 && !part.startsWith('trim_mirror')) cabFit(v);
      v.y += LIFT;
    });
    if (crebDetail && part === 'body_front_1') removeFront(soup, first);
  });
  const glb = soupGeometry(soup);
  const b = new VehicleBuilder();
  if (crebDetail) {
    addGuards(b, livery.body, LIFT);
    addNose(b, livery, LIFT);
    addCab(b, livery, LIFT);
    b.tag = Z.Rear;
    mountSpare(
      b,
      wheel,
      { x: -0.375 + SPARE_SHIFT.x, y: 0.56 + LIFT + SPARE_SHIFT.y, z: CREB_SPARE_Z },
      'back',
      new THREE.Color(0xffffff),
    );
  }
  // The cab sits 0.12 m lower than in the code body, the tub is narrower (0.775 m a side) and
  // the screen's inner face is at z -0.29, so the dash stops there instead of 0.11 m ahead of it.
  addVehicleInterior(b, tuning.engine.redlineRpm, {
    cabin: vehicles.shortie.cabin,
    drop: FJ40_CAB_DROP,
    detailed: crebDetail,
    // The model has its own boxes over the rear wheels (chassis_tub_l/r).
    boxOuter: 0,
    dashDepth: 0.07,
    // The tubs' inner walls are at x 0.40; a wider floor showed in the arches as a bar.
    rearFloor: 0.78,
  });
  if (crebDetail) {
    const rubber = new THREE.Color(0x282923);
    for (const sign of [-1, 1]) {
      // The hardtop's belt pressing stops either side of the door shut line.
      // The flat side wall of this GLB is 775 mm from the centreline.
      const paint = livery.body,
        lip = paint.clone().multiplyScalar(0.6);
      for (const [start, end] of [[0.467, 1.714]]) {
        const mid = (start + end) / 2,
          length = end - start;
        b.block(sign * 0.773, 0.682 + LIFT, mid, 0.022, 0.034, length, paint, M.Paint, Z.Sides, 0.009);
        b.block(sign * 0.776, 0.664 + LIFT, mid, 0.007, 0.006, length - 0.012, lip, M.Paint, Z.Sides);
      }
      // Raised windscreen pivots, scuttle vents and a rolled steel sill.
      const chrome = new THREE.Color(0xb6b6ae);
      b.block(sign * 0.78, 0.787 + LIFT, -0.292, 0.034, 0.04, 0.092, paint, M.Paint, Z.Sides, 0.009);
      b.rod(
        { x: sign * 0.781, y: 0.787 + LIFT, z: -0.291 },
        { x: sign * 0.806, y: 0.787 + LIFT, z: -0.291 },
        0.014,
        chrome,
        M.Metal,
        Z.Sides,
      );
      // Stacked vents on the narrow panel just forward of the scuttle.
      for (let i = 0; i < 6; i++) {
        const y = 0.46 + 0.022 * i;
        b.block(sign * 0.529, y + LIFT, -0.643, 0.011, 0.013, 0.151, rubber, M.Rubber, Z.Sides);
        b.block(sign * 0.535, y + 0.008 + LIFT, -0.643, 0.016, 0.011, 0.157, paint, M.Paint, Z.Sides, 0.004);
      }
      b.block(sign * 0.846, 0.077 + LIFT, 0.053, 0.041, 0.029, 0.871, paint, M.Paint, Z.Sides, 0.01);
      // Chrome backing plate on the stock rectangular mirror.
      b.block(sign * 0.95, 1.09 + LIFT, -0.274, 0.116, 0.164, 0.022, chrome, M.Metal, Z.Trim, 0.01);
    }
  }
  addFj40GlbEquipment(b, tuning, wheel);
  const code = b.build();
  const merged = mergeGeometries([glb, code]);
  glb.dispose();
  code.dispose();
  if (!merged) throw new Error('fj40: could not merge GLB and code geometry');
  return cleanGeometry(merged);
}

/**
 * The GLB's right front wheel (its outer face to +X) as the one wheel all four share: the outer
 * half mirrored onto the inner side, scaled to the physics radius. Like every wheel builder it
 * draws both faces alike; `wheelBack` (src/render/wheelBack.ts) then gives it a real inner side,
 * and the left wheels are turned round so that side faces in.
 */
export function buildFj40GlbWheel(tuning: VehicleTuning): THREE.BufferGeometry {
  if (!gltfRoot) throw new Error('fj40.glb not loaded');
  const node = gltfRoot.getObjectByName('wheel_fr');
  if (!node) throw new Error('fj40.glb has no wheel_fr');
  const hub = new THREE.Vector3().setFromMatrixPosition(node.matrixWorld);
  const k = tuning.wheelRadius / GLB_TYRE_R;
  const half: Soup = { pos: [], nrm: [], col: [], tag: [], slot: [] };
  node.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (!crebDetail || o.name !== 'wheel_fr_1'))
      addMesh(half, o as THREE.Mesh, 'wheel_fr', standardLivery, (v) => void v.sub(hub).multiplyScalar(k));
  });
  const out: Soup = { pos: [], nrm: [], col: [], tag: [], slot: [] };
  for (let t = 0; t < half.pos.length / 9; t++) {
    // Keep every triangle that reaches the outer half and flatten the rest of it onto the
    // centre plane. Dropping a triangle by its centre left half of each centre-rib quad
    // out, a see-through zig-zag round the tread.
    const xs = [half.pos[t * 9], half.pos[t * 9 + 3], half.pos[t * 9 + 6]];
    if (Math.max(...xs) <= 1e-6) continue;
    for (const mirror of [1, -1]) {
      const order = mirror === 1 ? [0, 1, 2] : [0, 2, 1];
      for (const j of order) {
        const i = t * 3 + j;
        out.pos.push(mirror * Math.max(0, half.pos[i * 3]), half.pos[i * 3 + 1], half.pos[i * 3 + 2]);
        out.nrm.push(mirror * half.nrm[i * 3], half.nrm[i * 3 + 1], half.nrm[i * 3 + 2]);
        out.col.push(half.col[i * 3], half.col[i * 3 + 1], half.col[i * 3 + 2]);
        out.tag.push(Z.Trim);
        out.slot.push(half.slot[i]);
      }
    }
  }
  if (!crebDetail) return cleanGeometry(soupGeometry(out));
  const rim = soupGeometry(out),
    tyre = roadTyre(tuning.wheelRadius);
  const result = mergeGeometries([rim, tyre]);
  rim.dispose();
  tyre.dispose();
  if (!result) throw new Error('wheel assembly failed');
  return cleanGeometry(result);
}

/** Headlamp lens centres on the GLB (lamp_head_l/r), in the game frame. */
export function fj40GlbHeadlamps(): Vec3[] {
  const out: Vec3[] = [];
  for (const name of ['lamp_head_l', 'lamp_head_r']) {
    const o = gltfRoot?.getObjectByName(name);
    if (!o) continue;
    const box = new THREE.Box3().setFromObject(o);
    const c = box.getCenter(new THREE.Vector3());
    if (!crebDetail) {
      out.push({ x: c.x, y: c.y + LIFT, z: box.min.z });
      continue;
    }
    out.push({
      x: c.x + Math.sign(c.x) * lampShift.x,
      y: c.y + LIFT + lampShift.y,
      z: box.min.z + lampShift.z,
    });
  }
  return out;
}
