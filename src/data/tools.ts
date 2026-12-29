/** Recovery tools and light damage tuning (SPEC §6.4, §7). */
export const winchTuning = {
  /** Cable on the drum (m). */
  cableLength: 30,
  /** Winch in/out speed (m/s). */
  speed: 1.0,
  minLength: 1.2,
  /** Pull cap as a multiple of vehicle weight. */
  maxForceFactor: 1.5,
  /** Cable spring (N/m) and damper (N·s/m) when taut. */
  stiffness: 60000,
  damping: 6000,
  /** Extra slack when hooking up (m). */
  slackOnAttach: 0.3,
  /** Anchors behind the vehicle count as this much further away for quick attach. */
  behindPenalty: 2.5,
};

/**
 * The recovery boards a vehicle carries, by kind (v2.40, in place of two 2.4 m planks). Four
 * boards ride on the vehicle; each is laid tucked against a tyre. Sizes are the real boards'.
 * Mass is heavier than a real board (a MaxTrax is under 4 kg) so a spinning tyre on a
 * ray-cast wheel does not flick it away the moment it touches; grip comes from the surface.
 */
export type BoardKind = 'maxtrax' | 'channel' | 'ladder';
export interface BoardDef {
  /** What the game calls them. */
  name: string;
  length: number;
  width: number;
  /** Collision thickness: the board with its teeth or rails. */
  thickness: number;
  /** Collision width: a little wider than drawn so a ray-cast wheel doesn't slip off the edge. */
  colliderWidth: number;
  mass: number;
  friction: number;
}
export const boardKinds: Record<BoardKind, BoardDef> = {
  /** Moulded orange boards with teeth, about 1.15 by 0.33 m: every civilian vehicle. */
  maxtrax: {
    name: 'MaxTrax',
    length: 1.15,
    width: 0.33,
    thickness: 0.07,
    colliderWidth: 0.42,
    mass: 20,
    friction: 1.4,
  },
  /** Perforated pressed-steel sand channels in olive drab, the 1980s Army's: Perentie, Unimog. */
  channel: {
    name: 'sand channels',
    length: 1.5,
    width: 0.3,
    thickness: 0.06,
    colliderWidth: 0.4,
    mass: 30,
    friction: 1.15,
  },
  /**
   * Perforated aluminium sand ladders, as the Camel Trophy cars carried on the sides of their
   * racks: the size of the plates drawn there (1.84 by 0.24 m), two rows of slots, a rail
   * down each edge.
   */
  ladder: {
    name: 'sand ladders',
    length: 1.84,
    width: 0.24,
    thickness: 0.045,
    colliderWidth: 0.34,
    mass: 15,
    friction: 1.0,
  },
};
// The tyre footprint spans the ramp and the first row of teeth. Spreading
// that rise keeps four tyres meeting the teeth together from hitting a wall.
export const maxtraxRamp = { height: 0.04, length: 0.2 };

const boardsByVehicle: Record<string, BoardKind> = {
  perentie: 'channel',
  unimog: 'channel',
  camel: 'ladder',
};
/** The kind of board a vehicle carries. */
export function boardKindOf(vehicleId: string): BoardKind {
  return boardsByVehicle[vehicleId] ?? 'maxtrax';
}

/** Placing and fetching the boards. (The name is the planks' it replaced.) */
export const plankTuning = {
  count: 4,
  /** A gap (m) between the board's near end and where the tread meets it. */
  tuckGap: 0.01,
  pickupRange: 4,
  recallDistance: 150,
};

export const jackTuning = {
  tiltDeg: 60,
  stillSpeed: 0.6,
  /** Seconds tipped and nearly still before the prompt shows. */
  waitTime: 2,
  /** Seconds the player holds J. */
  holdTime: 1.5,
  /** Length of the righting animation (s). */
  animTime: 1.2,
  /** How far sideways the car ends up (m). */
  sideOffset: 1.0,
  /** Most the ground may rise and fall under the wheels where it is set down (m). */
  maxSpread: 0.5,
  /** Most it is lifted to clear a wall when nowhere nearby is clear (m). */
  maxLift: 3,
};

export const floodTuning = {
  /** Engine sputters from here (s under water). */
  sputterAt: 5,
  stallAt: 10,
  /** Intake must be clear this long before a restart. */
  restartDryTime: 20,
  /** Timer counts down at this fraction of real time when the intake is clear. */
  recoverRate: 0.25,
  /**
   * Bow wave: driven faster than `bowFromSpeed` (m/s) through water deeper than
   * `bowFromDepth` (m), the water piles up in front of the car `bowPerSpeed` m higher for
   * every m/s over, up to `bowMaxOfDepth` times the water's depth. That's what reaches the
   * intake on a crossing taken too fast.
   */
  bowFromSpeed: 2.5,
  bowPerSpeed: 0.25,
  bowFromDepth: 0.3,
  bowMaxOfDepth: 1.5,
  /**
   * Water thrown into the intake by a bow wave is gulped in far faster than still water
   * seeping in: while only the bow wave reaches it the timer runs 1 + this × (m/s over
   * `bowFromSpeed`)² times as fast, so a steady wade sputters and a fast one stalls.
   */
  bowFloodPerSpeed2: 0.7,
};

export const wearTuning = {
  /**
   * A glancing slide scuffs paint. A harder blow pushes in metal (speeds in m/s): `dentPerMs`
   * metres for each m/s over `dentThreshold` (plus 0.8). Dents were 0.023 m per m/s and at most
   * 0.245 m deep, too shallow to see from behind the truck; the depths at which glass and lights
   * break (`lensDepth` here, the rest in bodyDamage.ts) were raised with them, so those still
   * break at the same blows as before. Dents now start at 1.15 m/s (was 1.65) and scuffs at
   * 0.35 (was 0.45), so an ordinary knock on a tree or rock leaves a mark you can see; lights
   * and glass go about 0.5 m/s sooner as a result.
   */
  scrapeSpeed: 0.35,
  dentThreshold: 1.15,
  dentPerMs: 0.039,
  dentMaxDepth: 0.34,
  /**
   * Rolling: once the truck leans past about 57 degrees (`rolledUp` is the cosine), panels it lands on
   * give at lower speeds and fold much deeper than they would against a tree. The fold runs
   * `rolledSpread` metres each way along the panel at `rolledShare` of the depth. Above `roofHeight`
   * (m over the middle of the truck) it also goes down, by `roofDrop` for each 1 inwards,
   * and the far edge and the windscreen frame go with it by `roofTwist` of the depth.
   */
  rolledUp: 0.55,
  rolledThreshold: 0.6,
  rolledPerMs: 0.1,
  rolledSpread: 0.7,
  rolledShare: 0.75,
  roofHeight: 1.1,
  roofDrop: 0.8,
  roofTwist: 0.6,
  /** A crease this deep can break an exterior light. Keep it for the drive. */
  lensDepth: 0.093,
  maxDents: 28,
  /** Water washes dirt off at this rate per metre of depth (per second), down to `washFloor`. */
  washRate: 0.08,
  washFloor: 0.25,
  /** Speed (m/s) at which dirt builds at the full surface rate. */
  dirtSpeedRef: 8,
};
