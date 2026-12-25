/** Surface table (SPEC §6.3). Sampled under each wheel. */
export const SurfaceId = {
  Dirt: 0,
  Grass: 1,
  Gravel: 2,
  Rock: 3,
  Mud: 4,
  Water: 5,
  Wood: 6,
  Clay: 7,
  BlackSoil: 8,
  Sand: 9,
  SoftBed: 10,
  /** A recovery board's top: toothed plastic, pressed steel or a ladder's slots (v2.42). */
  Board: 11,
  /** The crust of a salt lake, over wet mud. See `VehicleEnv.crust` for what breaks it. */
  Salt: 12,
} as const;
export type SurfaceId = (typeof SurfaceId)[keyof typeof SurfaceId];

export interface SurfaceDef {
  id: SurfaceId;
  name: string;
  grip: number;
  rollingResistance: number;
  /** Max wheel sink depth in metres. */
  sink: number;
  /** Emits dust when dry. */
  dust: boolean;
  /** Emits mud spray. */
  spray: boolean;
  /** How strongly wetness reduces grip on this surface (0..1). */
  wetGripLoss: number;
  /** Dirt build-up rate on the body (per second at speed). */
  dirtRate: number;
}

export const surfaces: Record<SurfaceId, SurfaceDef> = {
  [SurfaceId.Dirt]: {
    id: SurfaceId.Dirt,
    name: 'Dirt track',
    grip: 1.0,
    rollingResistance: 0.02,
    sink: 0,
    dust: true,
    spray: false,
    wetGripLoss: 0.35,
    dirtRate: 0.01,
  },
  [SurfaceId.Grass]: {
    id: SurfaceId.Grass,
    name: 'Dry grass',
    grip: 0.85,
    rollingResistance: 0.04,
    sink: 0,
    dust: false,
    spray: false,
    // Wet grass is slick as soap on a slope: no better than the greasy clay beside it.
    wetGripLoss: 0.5,
    dirtRate: 0.004,
  },
  [SurfaceId.Gravel]: {
    id: SurfaceId.Gravel,
    name: 'Gravel / scree',
    grip: 0.75,
    rollingResistance: 0.03,
    sink: 0,
    dust: true,
    spray: false,
    wetGripLoss: 0.15,
    dirtRate: 0.006,
  },
  [SurfaceId.Rock]: {
    id: SurfaceId.Rock,
    name: 'Rock',
    grip: 1.1,
    rollingResistance: 0.015,
    sink: 0,
    dust: false,
    spray: false,
    wetGripLoss: 0.4,
    dirtRate: 0.001,
  },
  [SurfaceId.Mud]: {
    id: SurfaceId.Mud,
    name: 'Mud',
    grip: 0.45,
    rollingResistance: 0.25,
    sink: 0.15,
    dust: false,
    spray: true,
    wetGripLoss: 0.1,
    dirtRate: 0.08,
  },
  [SurfaceId.Water]: {
    id: SurfaceId.Water,
    name: 'Water (creek bed)',
    grip: 0.6,
    rollingResistance: 0.03,
    sink: 0,
    dust: false,
    spray: false,
    wetGripLoss: 0,
    dirtRate: -0.05,
  },
  // Red clay grips like dirt when dry; after rain it greases over and grips little better than mud.
  [SurfaceId.Clay]: {
    id: SurfaceId.Clay,
    name: 'Red clay',
    grip: 0.95,
    rollingResistance: 0.03,
    sink: 0.04,
    dust: true,
    spray: true,
    wetGripLoss: 0.55,
    dirtRate: 0.03,
  },
  // Wet black soil off the tracks turns to glue: the wheels sink and spin, and barely move
  // the car on the flat. Dry, it is firm enough to drive slowly.
  [SurfaceId.BlackSoil]: {
    id: SurfaceId.BlackSoil,
    name: 'Black soil',
    grip: 0.5,
    rollingResistance: 0.3,
    sink: 0.2,
    dust: false,
    spray: true,
    wetGripLoss: 0.45,
    dirtRate: 0.07,
  },
  // Dry river sand gives under the tyres: it drags hard and lets the wheels dig in.
  // Momentum carries a vehicle across; stopped in it, it has to climb out of its own ruts.
  [SurfaceId.Sand]: {
    id: SurfaceId.Sand,
    name: 'Soft sand',
    grip: 0.55,
    rollingResistance: 0.17,
    sink: 0.14,
    dust: true,
    spray: false,
    wetGripLoss: 0,
    dirtRate: 0.008,
  },
  // The soft sandy bottom of a creek that asks for one (`CreekDef.softBed`), off its bars:
  // under water the sand gives and drags like dry river sand, a little less (it is wet and
  // packed). Low tyre pressures help as they do on sand. Water washes the car as on any bed.
  [SurfaceId.SoftBed]: {
    id: SurfaceId.SoftBed,
    name: 'Soft sand under water',
    grip: 0.42,
    rollingResistance: 1.4,
    sink: 0.2,
    dust: false,
    spray: false,
    wetGripLoss: 0,
    dirtRate: -0.05,
  },
  // Fast and fairly grippy while the crust holds. What happens once a wheel goes through it is
  // worked out for each wheel (saltTuning).
  [SurfaceId.Salt]: {
    id: SurfaceId.Salt,
    name: 'Salt crust',
    grip: 0.8,
    rollingResistance: 0.03,
    sink: 0,
    dust: true,
    spray: false,
    wetGripLoss: 0.25,
    dirtRate: 0.004,
  },
  [SurfaceId.Wood]: {
    id: SurfaceId.Wood,
    name: 'Timber plank',
    grip: 1.05,
    rollingResistance: 0.015,
    sink: 0,
    dust: false,
    spray: false,
    wetGripLoss: 0.3,
    dirtRate: 0,
  },
  /**
   * The top of a recovery board (v2.42; the boards were timber until then). Their teeth, holes
   * or slots bite into the tread whether wet or dry: on wet timber a car with its front wheels in
   * the CREB's washout could not climb out on them. Dry, they grip as the timber did: higher
   * grip made the climb out of a washout worse, not better (see DECISIONS v2.42).
   */
  [SurfaceId.Board]: {
    id: SurfaceId.Board,
    name: 'Recovery board',
    grip: 1.05,
    rollingResistance: 0.015,
    sink: 0,
    dust: false,
    spray: false,
    wetGripLoss: 0.05,
    dirtRate: 0,
  },
};

/**
 * Braking past the grip a tyre has locks the wheel (no ABS on either vehicle): it slides
 * with a share of its grip and barely steers until the driver eases off.
 */
export const tyreLock = {
  /** Peak braking grip against the grip used for driving: a tyre just short of locking. */
  peak: 1.12,
  /** Grip of a sliding, locked tyre against its peak grip. */
  slideGrip: 0.75,
  /** Sideways grip of a locked tyre against a rolling one. */
  sideGrip: 0.3,
  /** Below this speed (m/s) the brakes just hold the car. */
  minSpeed: 1.5,
  /**
   * The rear brakes' load-sensing valve lets them brake up to this share of the rear
   * wheels' load (about dry grip), so on dry ground the rears, light under hard braking,
   * don't lock; on wet ground they still can.
   */
  rearValve: 0.95,
};

/** Water drag (SPEC §6.3: scales with depth and speed). */
export const waterDrag = {
  /** N per (m depth · (m/s)^2) */
  quadratic: 260,
  /** N per (m depth · m/s) */
  linear: 900,
  /** Depth (m) at which drag stops increasing (body fully in water). */
  maxDepth: 1.0,
  /** Water moving across the vehicle meets its whole side: this many times the drag head-on. */
  side: 2.2,
};

/**
 * Deep water lifts the body off its tyres, so running water can push it sideways and
 * at last carry it off.
 */
export const waterLift = {
  /** Share of the water the body's parts displace that lifts them (the rest leaks in). */
  share: 0.3,
  /** Weight of water (N per m³). */
  weight: 9810,
  /**
   * Tyres in running water over their hubs creep sideways, keeping only 1 − this of
   * their side grip against a steady push, once the water runs at `creepFlow` (m/s).
   */
  creep: 0.85,
  creepFlow: 1.5,
  /** Share of that creep while standing still (it rises to all of it by 1.5 m/s). */
  standingCreep: 0.75,
};

/**
 * A wheel on a salt lake. The crust carries a truck that keeps moving. Stand still, crawl or spin a
 * wheel and it goes through into the mud. `bog` is how far down a wheel is, 0 to 1.
 */
export const saltTuning = {
  /** A wheel all the way down has sunk by this share of its radius, which puts the sills on the salt. */
  depth: 0.62,
  /** Share of that depth lost each second at a standstill, and to a fully spinning wheel, on the weakest crust. */
  standing: 0.15,
  spinning: 0.8,
  /** Speed (m/s) at which the crust carries the truck: on the firmest salt, and how much more on the weakest. */
  carry: 3.4,
  carryWeak: 6.5,
  /** How much more of that extra speed tyres at 36 psi need, over tyres let down to 18, and their extra drag. */
  hardCarry: 0.83,
  hardCling: 0.6,
  /** How much less of it tyres at 12 psi need. */
  slackCarry: 0.3,
  /** Drag of wet salt on a wheel riding on top, as a share of its load on the weakest crust. */
  cling: 0.3,
  /** Depth climbed back out of per metre travelled at speed. */
  climb: 0.045,
  /** Depth lost each second once the wheel is on firm ground or a recovery board. */
  firm: 1.6,
  /** Drag as a share of the wheel's load: this much times the depth, and times its square. */
  drag: 0.1,
  dragDeep: 0.72,
  /** Share of its grip a wheel has lost at the bottom of its hole. */
  gripLoss: 0.5,
} as const;

/** When the current has taken the vehicle (an episode ends on Mild and Realistic damage). */
export const sweptTuning = {
  /** Lifted by at least this share of its weight... */
  lift: 0.45,
  /** ...and moving downstream faster than this (m/s)... */
  speed: 0.5,
  /** ...for this long (s). It counts back down twice as fast once it isn't. */
  seconds: 4,
};

/** Grip multiplier for a surface given wetness (0..1). */
export function surfaceGrip(id: SurfaceId, wetness: number): number {
  const s = surfaces[id];
  return s.grip * (1 - s.wetGripLoss * Math.min(1, Math.max(0, wetness)));
}
