import { willysBody, willysBoards, willysLamps } from './willysBody';
import { willysFinish } from './willysPaint';
import { willysWheel } from './willysWheel';
import { jeepBody, jeepBoards, jeepFinish } from './jeepBody';
import { jeepWheel } from './jeepWheel';
import { gqFinish, gqBoards } from './gqDetails';
import { gqWheel } from './gqWheel';
import type * as THREE from 'three';
import type { Vec3 } from '../sim/vehicle/math';
import type { VehicleId, VehicleTuning } from '../data/vehicle';
import { buildVehicleBody } from './vehicleBody';
import { buildVehicleWheel } from './vehicleWheel';
import { buildFj40Body } from './fj40Body';
import { buildFj40Boards } from './fj40Gear';
import { fj40Finish } from './fj40Paint';
import { HEADLAMPS as FJ40_HEADLAMPS } from './fj40Shape';
import { buildFj40Wheel } from './fj40Wheel';
import { buildRackPlank } from './vehicleEquipment';
import {
  WIDEN as PATROL_WIDEN,
  DRIVING_LAMP_X as PATROL_LAMP_X,
  buildPatrolBody,
  buildPatrolPlank,
  buildPatrolWheel,
} from './patrolBody';
import { buildRangerBody, rangerWheel, rangerBoards } from './rangerBody';
import { rangerFinish } from './rangerFinish';
import { buildRodeoBody, rodeoWheel, rodeoBoards } from './rodeoBody';
import { rodeoFinish } from './rodeoFinish';
import { buildTritonBody, tritonBoards, tritonWheel } from './tritonBody';
import { tritonFinish } from './tritonSigns';
import { buildPerentieBody, buildPerentiePlank, buildPerentieWheel } from './perentieBody';
import { perentieFinish } from './perentiePaint';
import { buildCamelBody, buildCamelPlank } from './camelBody';
import { buildCamelWheel } from './camelWheel';
import { buildHiluxBody, buildHiluxPlank, buildHiluxWheel } from './hiluxBody';
import { buildUnimogBody, buildUnimogPlank, buildUnimogWheel } from './unimogBody';
import {
  buildTroopyBody,
  buildTroopyPlank,
  buildTroopyWheel,
  GRILLE_Y as TROOPY_GRILLE_Y,
  NOSE_Z as TROOPY_NOSE_Z,
} from './troopyBody';
import { LC79_DRIVING_LAMPS, buildLc79Body, buildLc79Plank, buildLc79Wheel } from './lc79Body';
import { SOOTY80_HEADLAMPS, buildVehicleBody as buildSooty80Body } from './sooty80Body';
import { SOOTY80_DRIVING_LAMPS, SOOTY80_LIGHT_BAR, buildSooty80Boards } from './sooty80Gear';
import { sooty80Finish } from './sooty80Paint';
import { buildVehicleWheel as buildSooty80Wheel } from './sooty80Wheel';
import { buildHj60Body, buildHj60Plank, buildHj60Wheel } from './hj60Body';
import { weatherUte } from './ute40Paint';
import { UTE_NOSE, buildUte40Body, buildUte40Plank, buildUte40Wheel } from './ute40Body';
import { NOSE as MQ_NOSE, buildMqBody, buildMqPlank, buildMqWheel } from './mqBody';
import { buildRangieBody, buildRangiePlank, buildRangieWheel } from './rangieBody';
import {
  BIG_BRONCO_HEADLAMPS,
  buildBigBroncoBody,
  buildBigBroncoPlank,
  buildBigBroncoWheel,
} from './bigBroncoBody';
import { bigBroncoFinish } from './bigBroncoPaint';
import { BIG_BRONCO_LAMPS } from './bigBroncoGear';
import { rangieFinish } from './rangiePaint';
import { RANGIE_DRIVING_LAMPS } from './rangieGear';
import { buildBroncoBoards, buildBroncoBody, buildBroncoWheel } from './broncoBody';
import { broncoFinish } from './broncoPaint';
import { LAMP as BRONCO_LAMP } from './broncoShape';
import { F150_HEADLAMPS, buildF150Body } from './f150Body';
import { buildF150Boards, buildF150Wheel } from './f150Gear';
import { f150Finish } from './f150Paint';
import { PRADO_HEADLAMPS, buildPradoBody } from './pradoBody';
import { PRADO_DRIVING_LAMPS, buildPradoBoards, buildPradoWheel } from './pradoGear';
import { pradoFinish } from './pradoPaint';
import { buildXltBody } from './xltBody';
import { buildXltBoards, buildXltWheel } from './xltGear';
import { XLT_HEADLAMPS } from './xltNose';
import { xltFinish } from './xltPaint';
import { buildXtracabBody, buildXtracabPlank, buildXtracabWheel } from './xtracabBody';
import { F as XTRACAB_NOSE, XTRACAB_DRIVING_LAMPS } from './xtracabLayout';
import { DEFAULT_LAYOUT, type Springs, type SuspensionLayout } from './vehicleSuspension';

/** How each vehicle is drawn: its body, wheels, carried planks, paint and springs. */
export interface VehicleLook {
  name: string;
  body(tuning: VehicleTuning, wheel: THREE.BufferGeometry): THREE.BufferGeometry;
  wheel(tuning: VehicleTuning): THREE.BufferGeometry;
  plank(index: number): THREE.BufferGeometry;
  paint: { roughness: number; metalness: number; clearcoat: number; clearcoatRoughness: number };
  finish?(material: THREE.MeshPhysicalMaterial): void;
  springs: Springs;
  suspension?: SuspensionLayout;
  /** Lens centres: the headlamps, and any driving lamps that come on with high beam. */
  lamps: { head: readonly Vec3[]; roof?: readonly Vec3[] };
}

const fortySeriesHeadlamps: Vec3[] = [
  { x: -0.427, y: 0.515, z: -1.7 },
  { x: 0.427, y: 0.515, z: -1.7 },
];

export const vehicleLooks: Record<VehicleId, VehicleLook> = {
  sooty80: {
    name: 'sooty-mkii-80-series',
    body: buildSooty80Body,
    wheel: buildSooty80Wheel,
    plank: buildSooty80Boards,
    finish: sooty80Finish,
    paint: { roughness: 0.58, metalness: 0.16, clearcoat: 0.1, clearcoatRoughness: 0.55 },
    springs: 'coil',
    suspension: { coilInboard: 0.42, radiusArmAxleX: 0.36, radiusArmChassisX: 0.4, rearDamperOffset: -0.1 },
    lamps: {
      head: SOOTY80_HEADLAMPS,
      roof: [
        ...SOOTY80_DRIVING_LAMPS,
        ...[-0.5, 0, 0.5].map((x) => ({ x, y: SOOTY80_LIGHT_BAR.y, z: SOOTY80_LIGHT_BAR.z - 0.02 })),
      ],
    },
  },
  shortie: {
    name: '40-series-4wd',
    body: (t) => buildFj40Body(t),
    wheel: (t) => buildFj40Wheel(t),
    plank: buildFj40Boards,
    paint: { roughness: 0.39, metalness: 0.14, clearcoat: 0.7, clearcoatRoughness: 0.24 },
    finish: fj40Finish,
    springs: 'leaf',
    // The shocks hang from brackets on the inner guards and the wheel boxes, not from open
    // towers. Their lower eyes are 0.52 m out on the axle, 75 mm inboard of the tyres' inner faces.
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.32, rear: 0.38, axleX: 0.52 } },
    lamps: { head: FJ40_HEADLAMPS },
  },
  forty: {
    name: '40-series-4wd-code',
    body: buildVehicleBody,
    wheel: buildVehicleWheel,
    plank: buildRackPlank,
    paint: { roughness: 0.39, metalness: 0.14, clearcoat: 0.7, clearcoatRoughness: 0.24 },
    springs: 'leaf',
    lamps: { head: fortySeriesHeadlamps },
  },
  ute40: {
    name: 'ute40-farm-ute',
    body: buildUte40Body,
    wheel: buildUte40Wheel,
    plank: buildUte40Plank,
    // Old white enamel gone chalky: little gloss left.
    paint: { roughness: 0.63, metalness: 0.05, clearcoat: 0.09, clearcoatRoughness: 0.55 },
    finish: weatherUte,
    springs: 'leaf',
    // The upper eyes hang off the inner wing (underside y .56) and the tray crossmember.
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.52, rear: 0.3, axleX: 0.52 } },
    lamps: {
      // The 40's headlamps, moved forward with the cab.
      head: fortySeriesHeadlamps.map((p) => ({ ...p, z: UTE_NOSE - 0.02 })),
      // The three spotlights on the bull bar's hoop come on with high beam.
      roof: [-0.26, 0, 0.26].map((x) => ({ x, y: 1.02, z: UTE_NOSE - 0.125 })),
    },
  },
  camel: {
    name: 'camel-trophy-land-rover-90',
    body: buildCamelBody,
    wheel: buildCamelWheel,
    plank: buildCamelPlank,
    paint: { roughness: 0.39, metalness: 0.14, clearcoat: 0.7, clearcoatRoughness: 0.24 },
    springs: 'coil',
    lamps: {
      head: [
        { x: -0.626, y: 0.467, z: -1.72 },
        { x: 0.626, y: 0.467, z: -1.72 },
      ],
      roof: [-0.58, -0.26, 0.26, 0.58].map((x) => ({ x, y: 1.86, z: -0.42 })),
    },
  },
  rangie: {
    name: 'range-rover-two-door',
    body: buildRangieBody,
    wheel: buildRangieWheel,
    finish: rangieFinish,
    plank: buildRangiePlank,
    // Solid single-stage paint kept polished: a little more gloss than the 60's.
    paint: { roughness: 0.38, metalness: 0.07, clearcoat: 0.55, clearcoatRoughness: 0.28 },
    springs: 'coil',
    suspension: { coilInboard: 0.4, radiusArmAxleX: 0.34, radiusArmChassisX: 0.4, rearDamperOffset: -0.08 },
    lamps: {
      head: [-0.527, 0.527].map((x) => ({ x, y: 0.348, z: -1.95 })),
      // The two driving lamps on the bar come on with high beam.
      roof: RANGIE_DRIVING_LAMPS,
    },
  },
  bronco: {
    name: 'ford-bronco-1972',
    body: buildBroncoBody,
    wheel: buildBroncoWheel,
    finish: broncoFinish,
    plank: buildBroncoBoards,
    // Polished metallic gold.
    paint: { roughness: 0.34, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.18 },
    springs: 'coilLeaf',
    suspension: {
      coilInboard: 0.28,
      radiusArmAxleX: 0.4,
      radiusArmChassisX: 0.34,
      rearDamperOffset: 0,
      leafShockTop: { front: 0.3, rear: 0.3, axleX: 0.43 },
    },
    lamps: { head: [-1, 1].map((s) => ({ ...BRONCO_LAMP, x: s * BRONCO_LAMP.x })) },
  },
  bigbronco: {
    name: 'ford-bronco-79-trail-rig',
    body: buildBigBroncoBody,
    wheel: buildBigBroncoWheel,
    finish: bigBroncoFinish,
    plank: buildBigBroncoPlank,
    paint: { roughness: 0.34, metalness: 0.12, clearcoat: 0.7, clearcoatRoughness: 0.22 },
    springs: 'coil',
    suspension: {
      coilInboard: 0.4,
      radiusArmAxleX: 0.36,
      radiusArmChassisX: 0.38,
      rearDamperOffset: -0.08,
      heavyAxles: true,
    },
    // The four lamps on the roof come on with high beam.
    lamps: { head: BIG_BRONCO_HEADLAMPS, roof: BIG_BRONCO_LAMPS },
  },
  f150: {
    name: 'ford-f150-1977',
    body: buildF150Body,
    wheel: buildF150Wheel,
    finish: f150Finish,
    plank: buildF150Boards,
    paint: { roughness: 0.34, metalness: 0.2, clearcoat: 0.8, clearcoatRoughness: 0.18 },
    springs: 'coilLeaf',
    suspension: {
      coilInboard: 0.34,
      radiusArmAxleX: 0.42,
      radiusArmChassisX: 0.4,
      rearDamperOffset: 0,
      leafShockTop: { front: 0.36, rear: 0.3, axleX: 0.55 },
    },
    lamps: { head: F150_HEADLAMPS },
  },
  prado: {
    name: 'toyota-prado-120',
    body: buildPradoBody,
    wheel: buildPradoWheel,
    finish: pradoFinish,
    plank: buildPradoBoards,
    paint: { roughness: 0.36, metalness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.24 },
    springs: 'coil',
    suspension: {
      coilInboard: 0.33,
      radiusArmAxleX: 0.42,
      radiusArmChassisX: 0.4,
      rearDamperOffset: -0.02,
      independentFront: true,
    },
    lamps: { head: PRADO_HEADLAMPS, roof: PRADO_DRIVING_LAMPS },
  },
  xlt: {
    name: 'ford-ranger-xlt',
    body: buildXltBody,
    wheel: buildXltWheel,
    finish: xltFinish,
    plank: buildXltBoards,
    paint: { roughness: 0.32, metalness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.14 },
    springs: 'coilLeaf',
    suspension: {
      coilInboard: 0.33,
      radiusArmAxleX: 0.42,
      radiusArmChassisX: 0.4,
      rearDamperOffset: 0,
      independentFront: true,
      leafShockTop: { front: 0.36, rear: 0.3, axleX: 0.52 },
    },
    lamps: { head: XLT_HEADLAMPS },
  },
  ranger: {
    name: 'ford-ranger-wildtrak',
    body: buildRangerBody,
    wheel: rangerWheel,
    plank: rangerBoards,
    paint: { roughness: 0.345, metalness: 0.31, clearcoat: 0.53, clearcoatRoughness: 0.25 },
    finish: rangerFinish,
    springs: 'leaf',
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.42, rear: 0.324, axleX: 0.55 } },
    lamps: { head: [-0.767, 0.767].map((x) => ({ x, y: 0.548, z: -2.32 })) },
  },
  rodeo: {
    name: 'holden-rodeo-lx',
    body: buildRodeoBody,
    wheel: rodeoWheel,
    plank: rodeoBoards,
    paint: { roughness: 0.41, metalness: 0.065, clearcoat: 0.38, clearcoatRoughness: 0.31 },
    finish: rodeoFinish,
    springs: 'leaf',
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.4, rear: 0.304, axleX: 0.51 } },
    lamps: {
      head: [-0.625, 0.625].map((x) => ({ x, y: 0.414, z: -2.272 })),
      roof: [-0.39, 0, 0.39].map((x) => ({ x, y: 1.396, z: 0.734 })),
    },
  },
  triton: {
    name: 'ppm-mitsubishi-triton',
    body: buildTritonBody,
    wheel: tritonWheel,
    plank: tritonBoards,
    paint: { roughness: 0.42, metalness: 0.04, clearcoat: 0.24, clearcoatRoughness: 0.32 },
    finish: tritonFinish,
    springs: 'leaf',
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.43, rear: 0.33, axleX: 0.52 } },
    lamps: { head: [-0.744, 0.744].map((x) => ({ x, y: 0.576, z: -2.23 })) },
  },
  perentie: {
    name: 'land-rover-110-perentie',
    body: buildPerentieBody,
    wheel: buildPerentieWheel,
    plank: buildPerentiePlank,
    finish: perentieFinish,
    // Army enamel is flat: no clearcoat and a dull sheen.
    paint: { roughness: 0.72, metalness: 0.05, clearcoat: 0, clearcoatRoughness: 1 },
    springs: 'coil',
    lamps: {
      head: [
        { x: -0.58, y: 0.39, z: -1.922 },
        { x: 0.58, y: 0.39, z: -1.922 },
      ],
    },
  },
  hilux: {
    name: 'hilux-single-cab',
    body: buildHiluxBody,
    wheel: buildHiluxWheel,
    plank: buildHiluxPlank,
    // Single-stage enamel: some gloss, a little worn.
    paint: { roughness: 0.42, metalness: 0.08, clearcoat: 0.45, clearcoatRoughness: 0.32 },
    springs: 'leaf',
    // Each shock hangs from a bracket under the roof of its wheel well (v2.09), not from an
    // open tower of two braces whose top stood in the arch.
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.415, rear: 0.415, axleX: 0.52 } },
    lamps: {
      head: [
        { x: -0.58, y: 0.4, z: -2.21 },
        { x: 0.58, y: 0.4, z: -2.21 },
      ],
    },
  },
  xtracab: {
    name: 'hilux-sr5-xtra-cab',
    body: buildXtracabBody,
    wheel: buildXtracabWheel,
    plank: buildXtracabPlank,
    // Gloss black under a clear coat.
    paint: { roughness: 0.3, metalness: 0.1, clearcoat: 0.8, clearcoatRoughness: 0.18 },
    springs: 'leaf',
    lamps: {
      head: [-0.575, 0.575].map((x) => ({ x, y: 0.41, z: XTRACAB_NOSE - 0.022 })),
      // The four round lamps on the roll bar and the two on the front hoop come on with high beam.
      roof: XTRACAB_DRIVING_LAMPS,
    },
  },
  unimog: {
    name: 'unimog-ul1700l',
    body: buildUnimogBody,
    wheel: buildUnimogWheel,
    plank: buildUnimogPlank,
    // Army enamel, as on the Perentie.
    paint: { roughness: 0.72, metalness: 0.05, clearcoat: 0, clearcoatRoughness: 1 },
    springs: 'coil',
    lamps: {
      head: [
        { x: -0.86, y: 0.3, z: -2.966 },
        { x: 0.86, y: 0.3, z: -2.966 },
      ],
    },
  },
  hj60: {
    name: 'hj60-wagon',
    body: buildHj60Body,
    wheel: buildHj60Wheel,
    plank: buildHj60Plank,
    // Solid single-stage enamel with some gloss left.
    paint: { roughness: 0.42, metalness: 0.06, clearcoat: 0.45, clearcoatRoughness: 0.32 },
    springs: 'leaf',
    lamps: { head: [-0.625, 0.625].map((x) => ({ x, y: 0.385, z: -2.04 })) },
  },
  mq: {
    name: 'mq-patrol-hardtop',
    body: buildMqBody,
    wheel: buildMqWheel,
    plank: buildMqPlank,
    // Solid single-stage enamel with some gloss left, as on the HJ60.
    paint: { roughness: 0.42, metalness: 0.06, clearcoat: 0.45, clearcoatRoughness: 0.32 },
    springs: 'leaf',
    lamps: { head: [-0.6, 0.6].map((x) => ({ x, y: 0.35, z: MQ_NOSE + 0.016 })) },
  },
  troopy: {
    name: 'troop-carrier',
    body: buildTroopyBody,
    wheel: buildTroopyWheel,
    plank: buildTroopyPlank,
    // Factory white enamel with a little gloss left.
    paint: { roughness: 0.45, metalness: 0.05, clearcoat: 0.4, clearcoatRoughness: 0.35 },
    springs: 'leaf',
    // Each shock hangs from a bracket under the roof of its wheelhouse (v2.11), not from an open
    // tower of two braces whose top stood in the arch; the lower eyes are 0.52 m out on the axle,
    // 7.5 cm inboard of the tyres.
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.385, rear: 0.385, axleX: 0.52 } },
    lamps: {
      head: [
        { x: -0.6, y: TROOPY_GRILLE_Y, z: TROOPY_NOSE_Z - 0.024 },
        { x: 0.6, y: TROOPY_GRILLE_Y, z: TROOPY_NOSE_Z - 0.024 },
      ],
    },
  },
  willys: {
    name: 'willys-mb',
    body: willysBody,
    wheel: willysWheel,
    plank: willysBoards,
    finish: willysFinish,
    paint: { roughness: 0.8, metalness: 0.05, clearcoat: 0, clearcoatRoughness: 1 },
    springs: 'leaf',
    suspension: { ...DEFAULT_LAYOUT, leafShockTop: { front: 0.254, rear: 0.29, axleX: 0.44 } },
    lamps: { head: willysLamps },
  },
  jeep: {
    name: 'jeep-wrangler-tj',
    body: jeepBody,
    wheel: jeepWheel,
    plank: jeepBoards,
    finish: jeepFinish,
    paint: { roughness: 0.315, metalness: 0.16, clearcoat: 0.77, clearcoatRoughness: 0.22 },
    springs: 'coil',
    lamps: {
      head: [-0.411, 0.411].map((x) => ({ x, y: 0.498, z: -1.737 })),
      roof: [-0.458, 0.458].map((x) => ({ x, y: 0.289, z: -1.87 })),
    },
  },
  gq: {
    name: 'nissan-gq-petrol',
    body: buildPatrolBody,
    wheel: gqWheel,
    plank: gqBoards,
    paint: { roughness: 0.31, metalness: 0.29, clearcoat: 0.73, clearcoatRoughness: 0.21 },
    finish: gqFinish,
    springs: 'coil',
    lamps: { head: [-0.64, 0.64].map((x) => ({ x: x * PATROL_WIDEN, y: 0.427, z: -2.356 })) },
  },
  patrol: {
    name: 'gq-patrol',
    body: buildPatrolBody,
    wheel: buildPatrolWheel,
    plank: buildPatrolPlank,
    paint: { roughness: 0.36, metalness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.28 },
    springs: 'coil',
    lamps: {
      head: [
        { x: -0.645 * PATROL_WIDEN, y: 0.48, z: -2.3 },
        { x: 0.645 * PATROL_WIDEN, y: 0.48, z: -2.3 },
      ],
      // The two driving lamps on the bull bar come on with high beam.
      roof: [
        { x: -PATROL_LAMP_X * PATROL_WIDEN, y: 0.48, z: -2.417 },
        { x: PATROL_LAMP_X * PATROL_WIDEN, y: 0.48, z: -2.417 },
      ],
    },
  },
  lc79: {
    name: 'lc79-single-cab',
    body: buildLc79Body,
    wheel: buildLc79Wheel,
    plank: buildLc79Plank,
    // Factory paint with a fresh clear coat.
    paint: { roughness: 0.38, metalness: 0.06, clearcoat: 0.6, clearcoatRoughness: 0.25 },
    // Coils at both ends since the conversion.
    springs: 'coil',
    lamps: {
      head: [
        { x: -0.585, y: 0.68, z: -2.412 },
        { x: 0.585, y: 0.68, z: -2.412 },
      ],
      // The driving lamps on the bar come on with high beam.
      roof: LC79_DRIVING_LAMPS,
    },
  },
};
