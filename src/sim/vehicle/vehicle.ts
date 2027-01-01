import type RAPIER from '@dimforge/rapier3d-compat';
import { solidAxlePose } from './solidAxle';
import {
  SurfaceId,
  saltTuning,
  surfaceGrip,
  surfaces,
  sweptTuning,
  tyreLock,
  waterDrag,
  waterLift,
} from '../../data/surfaces';
import { crashTuning, type VehicleTuning } from '../../data/vehicle';
import { nextHeadlightMode, type HeadlightMode } from '../../data/headlights';
import { damageTuning } from '../../data/damage';
import { rimRadius } from '../../data/rims';
import { floodTuning } from '../../data/tools';
import { carriedKg, type PackWeights } from '../../data/packing';
import type { ChurnMap } from '../world/churn';
import type { WashoutWear } from '../world/washoutWear';
import { Groups, groups, type Physics } from '../physics';
import type { VehicleInput } from '../input/vehicleInput';
import {
  createCondition,
  enginePowerMultiplier,
  suspensionStiffnessMultiplier,
  tyreDragShare,
  tyreDrop,
  tyreGripMultiplier,
  tyreSideGripMultiplier,
  tyreThump,
} from './condition';
import {
  coupledRpm,
  createDrivetrainState,
  engineBrakeForce,
  shiftGear,
  updateDrivetrain,
  type GearboxMode,
} from './drivetrain';
import { DentedCorners } from './dentShape';
import { floodPower, updateFlood, type FloodEvent } from './flooding';
import { pressureSlack, pressureSoftness, sandPressure } from './tyrePressure';
import { mulberry32 } from '../world/rng';
import { smoothstep } from '../world/noise';
import { type Quat, type Vec3, dot, headingToYaw, rotate, v3, yawQuat } from './math';
import { WALL_SPEED, WallSide, WheelContacts } from './wheelContacts';
import { axleDriveCapacity } from './differential';
import { rutFeel } from '../../data/rutFeel';
import { softened, softGround, soilTuning } from '../../data/soil';
import type { RutField as SoilField } from '../world/ruts';
import {
  createTransferState,
  frontDriven,
  shiftTransfer,
  transferShiftReason,
  transferDrive,
  updateWindup,
} from './transferCase';

/** Sand, dry or under water: low tyre pressures cut its sink and drag. */
const isSand = (surface: SurfaceId): boolean => surface === SurfaceId.Sand || surface === SurfaceId.SoftBed;

/** How freely a powered tyre can move across loose ground while spinning. */
const SIDE_SLIP: Partial<Record<SurfaceId, number>> = {
  [SurfaceId.Mud]: 48,
  [SurfaceId.BlackSoil]: 44,
  [SurfaceId.Clay]: 25,
  [SurfaceId.Gravel]: 21,
  [SurfaceId.Dirt]: 18,
  [SurfaceId.Sand]: 12,
  [SurfaceId.Salt]: 12,
  [SurfaceId.Grass]: 10,
};

/**
 * How far the tail hangs out in 2H before the rear tyres bite again, as the sideways share of
 * the truck's speed: from about 35 degrees, fully by about 60.
 */
const TAIL_BITE = [0.57, 0.87] as const;
/** Extra sideways freedom of the spinning rear tyres in 2H, at donut speed and from about 35 km/h. */
const TAIL_FREE = 150;
const TAIL_FREE_FAST = 5;
/** Share of full lock at which the tail starts to come loose, and is loosest. */
const TAIL_LOCK = [0.53, 0.95] as const;
/** Seconds of full lock and full throttle before the tail is at its loosest. */
const TAIL_BUILD = 0.8;

/** Seconds for the rear tyres to roll and grip again after the handbrake is let off in a slide. */
const HANDBRAKE_REGRIP = 0.35;
/**
 * Measured, not from Rapier's documents: at full stiffness its wheels take out this share of
 * their sideways speed each step. Turns a wanted sideways force into a stiffness.
 */
const SIDE_DAMPING = 0.72;

/**
 * Rolling against the selected gear faster than this (m/s), pressing the brake/reverse pedal brakes.
 * Held down since before then, it stays the throttle it was.
 */
const SLIP_BACK = 1.5;
/** Slower than this with its brakes on, a truck is parked (m/s). */
const PARKED_SPEED = 0.15;
/** Share of a parked truck's creep that is taken out each step. */
const PARKED_CATCH = 0.1;

/** Rapier's positive steering turns left; our input is + = right. */
const STEER_SIGN = -1;
/** Allowed on top of the speed two things met at, for gravity, the engine and the winch in that step (m/s). */
const SQUEEZE = 0.25;
/** How much harder (m/s) two trucks still in contact must meet to count as another crash. */
const PEER_HARDER = 1;
/** Until then they only rub: the most this can mark a panel, as a speed (m/s). */
const PEER_RUB = 0.5;
/** How fast the last crash is forgotten (m/s each second). */
const PEER_FADE = 10;
/**
 * How a wheel is drawn, and knocks (`WheelState.shown`). A tyre against a rock face can flick
 * between two footholds every step or few (the footprint's samples crossing from one facet to
 * the next) and the suspension follows; that flick helps trucks over some ledges, so the
 * physics keeps it. Drawn raw, the wheel jumped up to 14 cm and knocked several times a second.
 * At a crawl (below SHOWN_SPEED, m/s) the drawn length follows any change of up to SHOWN_JUMP
 * (m) a step at once, and a bigger one only after the suspension has stayed that far to the
 * same side for SHOWN_HOLD steps (50 ms). Over eight test drives up Glasshouse this cut the
 * drawn flicker from 330 bursts to 6, and kept the drawn wheel within 0.3 mm of the physics
 * on average.
 */
/** The most `panelLever` may multiply a blow by. */
const PANEL_LEVER_MAX = 4;
const SHOWN_SPEED = 3;
const SHOWN_JUMP = 0.035;
const SHOWN_HOLD = 4;
/**
 * How fast the drawn wheel may move up or down over the ground (m/s): DRAWN_SPEED standing still, and
 * DRAWN_ROLLING more for each m/s the truck makes headway, with no limit from SHOWN_SPEED. A truck
 * hung up and rocking makes none, however hard it rocks. There the tyre's foothold can switch between
 * a rock and the ground beside it, and the wheel jumped 15 cm while the body hardly moved.
 */
const DRAWN_SPEED = 0.4;
const DRAWN_ROLLING = 1;
/** Seconds of driving that count as headway, so that rocking back and forth cancels out. */
const HEADWAY_TIME = 0.5;

/** Seconds for an anti-roll bar to let go when a wheel lifts, or take hold when it lands. */
const BAR_EASE = 0.15;

/**
 * World-space axle of a wheel steered by `steer`: Rapier turns the axle (1, 0, 0) about +y,
 * which takes it to (cos s, 0, −sin s). Its side impulse acts along this.
 */
export function steeredAxle(q: Quat, steer: number): Vec3 {
  return rotate(q, Math.cos(steer), 0, -Math.sin(steer));
}

export interface WheelState {
  contact: boolean;
  surface: SurfaceId;
  /** Suspension length: hard point to wheel centre. */
  suspension: number;
  /** The suspension length the wheel knocks by, without the flicker (see SHOWN_JUMP). */
  shown: number;
  /** The length the wheel is drawn at: `shown`, but never jumping there (see DRAWN_SPEED). */
  drawn: number;
  /** `drawn` a step earlier, to draw frames that fall between two steps. */
  prevDrawn: number;
  /** How fast the suspension is compressing (m/s, + = compressing). */
  compression: number;
  /** Accumulated spin (rad). */
  rotation: number;
  /** Actual wheel rotation in rad/s and signed powered slip at the tread in m/s. */
  turnRate: number;
  treadSlip: number;
  /** Steering angle (rad, + = right). */
  steer: number;
  /** 0..1 how much the wheel is spinning beyond grip. */
  spin: number;
  /** Sideways sliding speed at the contact (m/s). */
  slide: number;
  /** Braked past its grip: the wheel is locked and the tyre skids (m/s of skid, 0 = rolling). */
  skid: number;
  /** Mud sink (m). */
  sink: number;
  /** How far through a salt crust the wheel has gone: 0 on top, 1 as deep as it gets. */
  bog: number;
  /** How far down in soft ground the wheel stands (m). */
  dug: number;
  /** Normal load (N). */
  load: number;
  contactPoint: Vec3;
  /** Water depth at the wheel (m). */
  water: number;
}

export interface SpawnPose {
  x: number;
  y: number;
  z: number;
  headingDeg: number;
}

/** Environment values the vehicle reads each step. */
export interface VehicleEnv {
  wetness: number;
  waterLevelOffset: number;
  /** Show wheel lock and tune full-braking grip on especially slippery surfaces. */
  skidGrip?: Partial<Record<SurfaceId, { slideGrip: number; sideGrip: number }>>;
  /** Churned-up clay and mud, worse where wheels have spun (absent: none). */
  churn?: ChurnMap;
  /** The washouts' edges, worn by wheels rolling over them and dug by wheels spinning at them. */
  washouts?: WashoutWear;
  /**
   * Where wheels have pressed the ground into ruts, for a level that wants them felt (4WD
   * Simulator v0.31; absent: none, and the car drives as it always has). See `rutFeel`.
   */
  ruts?: RutField;
  /** How much harder soft sand drags than usual, on a level whose loose ground is deeper (absent: 1). */
  looseDrag?: number;
  /** Soft ground that wheels sink into and leave tracks in (absent: none, and no wheel sinks). */
  soil?: SoilField;
  /** Salt that wheels break through when they stop, crawl or spin (absent: none). */
  crust?: CrustField;
  /**
   * Floodwater that turns the truck as well as pushing it (absent: the current only pushes). `turn`
   * scales how hard it swings the end standing in faster water, `surge` how much the flow comes and goes.
   */
  flood?: { turn: number; surge: number };
}

/** How weak a salt crust is at a point: 0 where the ground is solid, 1 for the wettest salt. */
export interface CrustField {
  weakAt(x: number, z: number): number;
}

/** How deep the ground is pressed in at a point (m). */
export interface RutField {
  metresAt(x: number, z: number): number;
}

const WHEEL_FILTER = groups(Groups.VEHICLE, Groups.TERRAIN | Groups.STATIC | Groups.DYNAMIC | Groups.VEHICLE);

/**
 * A drivable vehicle entity (SPEC §6): Rapier rigid body + ray-cast wheels, with our
 * own drivetrain, open-diff traction split, surfaces, brakes and resistances.
 */
export class Vehicle {
  readonly body: RAPIER.RigidBody;
  readonly controller: RAPIER.DynamicRayCastVehicleController;
  readonly colliders: RAPIER.Collider[] = [];
  readonly drivetrain = createDrivetrainState();
  readonly transfer = createTransferState();
  readonly condition = createCondition();
  /** Keeps the corners of the collision boxes in line with the dents. */
  private readonly corners: DentedCorners;
  /**
   * What the packing weighs against the standard load the tuned mass carries (null: no
   * packing, the tuned mass as it is). Fuel burnt and cans emptied lighten the car again.
   */
  packing: PackWeights | null = null;
  /** Weight on board beyond the standard load (kg, negative when packed light). */
  payload = 0;
  private massPayload = 0;
  readonly differentials = { front: false, rear: false };
  /** Only Assisted gives the suspension extra flex in low range. */
  difficulty: 'assisted' | 'realistic' = 'assisted';
  precisionCrawl = false;
  readonly wheels: WheelState[];
  /** Speed along the heading (m/s, + forward). */
  speed = 0;
  throttle = 0;
  /** 0..1 how far full lock and full throttle have worked the tail loose in 2H. */
  private tailHold = 0;
  /** 1 while the handbrake has the rear wheels locked on the move, easing to 0 once they roll again. */
  private handSlide = 0;
  brake = 0;
  /** The handbrake is holding the rear wheels this step (park brake or a hold). */
  handbrake = false;
  /** The latching park brake: on until the driver lets it off. */
  parkBrake = false;
  horn = false;
  /** Headlights: off, low beam or high beam. */
  lights: HeadlightMode = 'off';
  /** When true the hold brake stays off (e.g. while winching). */
  freeRoll = false;
  /** External pull this step (winch), for audio/UI. */
  externalLoad = 0;
  /** Water lifting the body this step, as a share of the vehicle's weight. */
  afloat = 0;
  /** The water's velocity at the vehicle this step (m/s, horizontal). */
  readonly current = { x: 0, z: 0 };
  /** How weak the salt under each wheel is. */
  private readonly wetSalt = [0, 0, 0, 0];
  /** Seconds of floodwater so far, for its surges. */
  private floodTime = 0;
  /** Seconds the current has been carrying the vehicle off (see sweptTuning). */
  swept = 0;
  /** Set when flooding stalls or restarts the engine this step. */
  floodEvent: FloodEvent = null;
  /** How high the bow wave stands above the water in front of the car (m). */
  bowWave = 0;
  /**
   * Seconds of cranking left: the starter turns the engine over and nothing drives
   * until it catches. Starting up, after a vehicle swap and after a flooded stall.
   */
  crank = 0;
  /**
   * The engine is switched off, as on arriving at the start of a run: silent until the
   * pedal is pressed, which turns it over on the starter.
   */
  engineOff = false;
  /** Set when pressing the pedal turned the switched-off engine over this step. */
  startedByPedal = false;
  /**
   * The gearbox setting this vehicle drives with (Automatic unless the game sets a manual
   * mode). See `setGearboxMode`.
   */
  gearboxMode: GearboxMode = 'automatic';
  /**
   * Set for the first step of a pedal press that couldn't start the engine: in the
   * sim-level 'clutch' mode it starts only in neutral or with the clutch pressed.
   */
  startBlocked = false;
  private startBlockHeld = false;
  /** Set for the step in which the engine stalled against the clutch. */
  stalledLugged = false;
  /** The engine is off because it stalled against the clutch (the HUD lights STALLED). */
  clutchStalled = false;
  /** Engine power multiplier applied this step (dips while flooding sputters). */
  enginePower = 1;
  /**
   * The chassis (not the tyres) touching the ground this step: how hard it presses
   * (N), how fast it slides at the contact (m/s), what it's on, and the sharpest
   * new knock (impulse, N·s; 0 = none). Sound and the HUD read these.
   */
  readonly bodyContact = {
    force: 0,
    slide: 0,
    surface: SurfaceId.Rock as SurfaceId,
    knock: 0,
    // Strongest contact on a body panel this step, in the car's own coordinates.
    point: v3(),
    inward: v3(),
    /** Which of the tuning's body boxes that was. */
    box: 0,
    /**
     * How hard that panel was hit, as the impulse (N·s) that would change the whole body's
     * speed by as much as the blow changed the panel's (see `panelLever`).
     */
    impulse: 0,
    rub: 0,
    /** Touching another driver's truck this step (online). */
    peer: false,
    /** Closing speed (m/s) along the contact with another driver's truck, and the way it pushes. */
    peerClosing: 0,
    peerPush: v3(),
  };
  /**
   * Rigid bodies of other drivers' trucks (online). They follow the network and push
   * like a wall, so a nudge from one is neither a crash nor a knock, and the push it
   * gives this truck is limited (postStep).
   */
  readonly softBodies = new Set<number>();
  /** Compression speed of each wheel that hit hard this step (0 = no hit). */
  readonly wheelImpacts = [0, 0, 0, 0];
  /**
   * How fast each corner of the body was moving down (m/s) as its wheel landed or
   * bottomed this step, 0 otherwise. Unlike the compression speed it ignores a rock step
   * rising under a slowly rolling wheel: only a corner that was falling counts.
   */
  readonly wheelLandings = [0, 0, 0, 0];
  /**
   * How hard each wheel dropped into a pothole or washout this step: the vehicle's speed
   * (m/s) times the hole's depth (m), give or take a quarter for how squarely it hit, once
   * per hole; 0 otherwise.
   */
  readonly wheelStrikes = [0, 0, 0, 0];
  /** How far each corner is down on a soft or flat tyre, or on its bare rim (m). */
  readonly tyreDown = [0, 0, 0, 0];
  private readonly inHole = [false, false, false, false];
  /** Each corner's downward speed after the last step. */
  private readonly cornerFall = [0, 0, 0, 0];
  private readonly impactCooldown = [0.5, 0.5, 0.5, 0.5];
  /** Per axle, how much of the anti-roll bar's push is on (0..1), and that push while both wheels stand (m). */
  private readonly barHold = [1, 1];
  private readonly barShift = [0, 0];
  /** The truck's speed, averaged over HEADWAY_TIME (m/s). */
  private headway = 0;
  /** Where each wheel is mounted on the body, a step ago (world). */
  private readonly mounts = [v3(), v3(), v3(), v3()];
  /** Per wheel, steps the suspension has stayed more than SHOWN_JUMP to one side of `shown`, and that side. */
  private readonly shownAway = [0, 0, 0, 0];
  private readonly shownSide = [0, 0, 0, 0];
  /** Draw the wheels where the physics has them on the next step (after a teleport). */
  private shownStale = true;
  /** World position of the air intake (updated each step). */
  readonly intakePos = v3();
  private sputterRand = 0;
  /** Seeded so the simulation stays deterministic. */
  /** This vehicle's own random numbers (seeded by its id, so a run repeats). */
  readonly rand: () => number;
  readonly prevPosition = v3();
  readonly prevRotation: Quat = { x: 0, y: 0, z: 0, w: 1 };
  /** Biggest velocity change in the last step (m/s), for impacts/dents. */
  lastImpact = 0;
  readonly lastImpactDir = v3();
  /**
   * Sideways acceleration of the truck's path (m/s², smoothed over about a fifth of a
   * second). Speed times yaw rate overstates it many times over in a slide or a spin,
   * when the body turns but its path barely bends.
   */
  cornering = 0;
  private readonly lastVel = v3();
  private readonly lastAng = v3();
  private readonly tmpFwd = v3();
  private readonly tmpUp = v3();
  private readonly tmpRight = v3();
  private readonly liftPoint = v3();
  private caps = [0, 0, 0, 0];
  /**
   * Wheels whose drive shaft is broken (a breakdown challenge: a CV joint or a tailshaft).
   * They get no drive and never spin; braking and steering are unchanged.
   */
  brokenDrive = [false, false, false, false];
  private requests = [0, 0, 0, 0];
  private preload = [0, 0, 0, 0];
  /** The collider each wheel stands on (its handle, -1 in the air). */
  private readonly groundHandle = [-1, -1, -1, -1];
  /** How deep a rut each wheel sits in (m), and the sideways pull back into it (N, + = right). */
  private wheelRut = [0, 0, 0, 0];
  private rutPull = [0, 0, 0, 0];
  /** Where soil gives way, `sink` no longer holds the body up off it. Eased, so changing ground isn't a jolt. */
  private readonly lift = [0, 0, 0, 0];
  /** Depth of the track a wheel would leave by rolling, and where it last pressed one. */
  private readonly pressed = [0, 0, 0, 0];
  private readonly stamped = [0, 1, 2, 3].map(() => ({ x: Infinity, z: 0, depth: 0 }));
  /** Sideways grip kept by each tyre in running water or going flat (1 = all of it). */
  private readonly sideCreep = [1, 1, 1, 1];
  /** What holds a parked truck on a slope, besides its tyres (N·s a step). See `stayParked`. */
  private readonly parkedPush = v3();
  private readonly parkedAt = v3();
  private readonly wheelContacts: WheelContacts;
  private readonly rawWheelRotation = [0, 0, 0, 0];
  private readonly wheelRotationDelta = [0, 0, 0, 0];
  /** Wheels held still by the brakes, at any speed. `skid` counts only faster slides. */
  private readonly brakeLocked = [false, false, false, false];
  /** The brake/reverse pedal is driving the truck backwards. */
  private reversing = false;
  /** The brake/reverse pedal is braking a slip back in a forward gear. */
  private slipBraking = false;
  /** Speed crawl control is asking for (m/s), in the selected direction. */
  private crawlTarget = 0;
  /** 0..1, how close the drive is to the most the driven tyres can grip. */
  private driveUse = 0;
  private articulationBlend = 0;
  /** Ground cleared with the shovel: local, temporary, and lost to wheelspin. */
  dugGround: { x: number; z: number; relief: number } | null = null;
  /** Lateral hub positions on the rigid beams (the track narrows in projection as they roll). */
  readonly wheelX: number[];
  /** Seconds the hill-start assist has held the brakes for this pull-away. */
  private hillHold = 0;

  constructor(
    readonly id: string,
    readonly physics: Physics,
    readonly tuning: VehicleTuning,
    spawn: SpawnPose,
    readonly env: VehicleEnv = { wetness: 0, waterLevelOffset: 0 },
  ) {
    const R = physics.R;
    const t = tuning;
    this.condition.fuel = t.engine.fuel.tankLitres;
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0;
    this.rand = mulberry32(h);
    const desc = R.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, spawn.y, spawn.z)
      .setRotation(yawQuat(headingToYaw(spawn.headingDeg)))
      .setAdditionalMassProperties(t.mass, t.com, t.inertia, { x: 0, y: 0, z: 0, w: 1 })
      .setLinearDamping(0.02)
      .setAngularDamping(0.15)
      .setCanSleep(false)
      .setCcdEnabled(true);
    this.body = physics.world.createRigidBody(desc);
    const member = groups(Groups.VEHICLE, 0xffff);
    for (const b of t.bodyBoxes) {
      const c = physics.world.createCollider(
        R.ColliderDesc.cuboid(b.hx, b.hy, b.hz)
          .setTranslation(b.cx, b.cy, b.cz)
          .setDensity(0)
          .setFriction(t.bodyFriction)
          .setRestitution(0.05)
          .setCollisionGroups(member),
        this.body,
      );
      this.colliders.push(c);
    }
    this.corners = new DentedCorners(R, t, this.colliders);
    const minLen = t.suspensionRestLength - t.suspensionTravel;
    for (const w of t.wheels) {
      // Bump stops: a sphere where the wheel sits at full compression, so wheels can't
      // pass through walls, ledges or logs (the suspension itself is just a ray).
      const c = physics.world.createCollider(
        R.ColliderDesc.ball(t.bumpRadius)
          .setTranslation(w.x, w.y - minLen, w.z)
          .setDensity(0)
          .setFriction(0.35)
          .setRestitution(0)
          .setCollisionGroups(member),
        this.body,
      );
      this.colliders.push(c);
    }

    this.controller = physics.world.createVehicleController(this.body);
    this.controller.indexUpAxis = 1;
    this.controller.setIndexForwardAxis = 2;
    t.wheels.forEach((w) => {
      this.controller.addWheel(
        { x: w.x, y: w.y, z: w.z },
        { x: 0, y: -1, z: 0 },
        { x: 1, y: 0, z: 0 },
        t.suspensionRestLength,
        t.wheelRadius,
      );
    });
    this.applyTuning();
    this.wheelX = t.wheels.map((w) => w.x);
    this.wheelContacts = new WheelContacts(physics, tuning);
    this.wheels = t.wheels.map(() => ({
      contact: false,
      surface: SurfaceId.Dirt,
      suspension: t.suspensionRestLength,
      shown: t.suspensionRestLength,
      drawn: t.suspensionRestLength,
      prevDrawn: t.suspensionRestLength,
      compression: 0,
      rotation: 0,
      turnRate: 0,
      treadSlip: 0,
      steer: 0,
      spin: 0,
      slide: 0,
      skid: 0,
      sink: 0,
      bog: 0,
      dug: 0,
      load: 0,
      contactPoint: v3(),
      water: 0,
    }));
    this.snapshot();
  }

  /** Push tuning values that are set once into Rapier (call again after live edits). */
  applyTuning(): void {
    const t = this.tuning;
    for (let i = 0; i < t.wheels.length; i++) {
      this.controller.setWheelMaxSuspensionTravel(i, t.suspensionTravel);
      this.controller.setWheelSuspensionCompression(i, t.damperCompression);
      this.controller.setWheelSuspensionRelaxation(i, t.damperRelaxation);
      this.controller.setWheelMaxSuspensionForce(i, t.maxSuspensionForce);
      this.controller.setWheelSideFrictionStiffness(i, 1);
    }
    this.setMass();
  }

  /** The tuned mass plus the payload. */
  get mass(): number {
    return this.tuning.mass + this.payload;
  }

  private setMass(): void {
    const t = this.tuning;
    const k = this.mass / t.mass;
    const inertia = { x: t.inertia.x * k, y: t.inertia.y * k, z: t.inertia.z * k };
    this.body.setAdditionalMassProperties(this.mass, t.com, inertia, { x: 0, y: 0, z: 0, w: 1 }, true);
    this.massPayload = this.payload;
  }

  /** Weigh what's on board now, and give the body that mass once it has changed by a kilo. */
  private weighLoad(): void {
    const c = this.condition;
    const p = this.packing;
    this.payload = p ? carriedKg(c, p.spareKg) - p.baseKg : 0;
    if (Math.abs(this.payload - this.massPayload) >= 1) this.setMass();
  }

  get position(): Vec3 {
    return this.body.translation();
  }

  get rotation(): Quat {
    return this.body.rotation();
  }

  forward(out: Vec3 = v3()): Vec3 {
    return rotate(this.body.rotation(), 0, 0, -1, out);
  }

  up(out: Vec3 = v3()): Vec3 {
    return rotate(this.body.rotation(), 0, 1, 0, out);
  }

  /** Angle between the body's up axis and world up (degrees). */
  tiltDeg(): number {
    const u = this.up(this.tmpUp);
    return (Math.acos(Math.max(-1, Math.min(1, u.y))) * 180) / Math.PI;
  }

  /** World position of a local point. */
  /**
   * A tyre against a wall (the far edge of a hole it dropped into, `WheelContacts.walls`):
   * stop that corner moving into it, as the tyre's face against the edge would. Only the
   * part of the corner's velocity along the tyre's rolling direction, into the wall, is
   * taken away; the car can still back out, or be winched or driven sideways.
   */
  private meetWalls(q: Quat): void {
    const walls = this.wheelContacts.walls;
    const t = this.tuning;
    const com = this.body.worldCom();
    const pushes: { hub: Vec3; dx: number; dz: number }[] = [];
    for (let i = 0; i < t.wheels.length; i++) {
      const sides = walls[i];
      if (sides === 0) continue;
      const w = t.wheels[i];
      const hub = this.localToWorld(w.x, w.y - this.wheels[i].suspension, w.z);
      const sx = this.wheelContacts.steerSin[i];
      const sz = this.wheelContacts.steerCos[i];
      for (const [bit, lx, lz] of [
        [WallSide.Ahead, sx, sz],
        [WallSide.Behind, -sx, -sz],
        [WallSide.Right, sz, -sx],
        [WallSide.Left, -sz, sx],
      ] as const) {
        if (!(sides & bit)) continue;
        // Towards the wall, level.
        const d = rotate(q, lx, 0, lz, this.wallDir);
        const len = Math.hypot(d.x, d.z) || 1;
        pushes.push({ hub, dx: d.x / len, dz: d.z / len });
      }
    }
    for (const { hub, dx, dz } of pushes) {
      // Velocity of the hub point, recomputed as each push changes it.
      const v = this.body.linvel();
      const o = this.body.angvel();
      const rx = hub.x - com.x,
        ry = hub.y - com.y,
        rz = hub.z - com.z;
      const vx = v.x + o.y * rz - o.z * ry;
      const vz = v.z + o.x * ry - o.y * rx;
      const into = vx * dx + vz * dz;
      if (into <= 0) continue;
      // Enough to stop the corner: the whole car's mass, since its other wheels push it on. That can
      // send the corner back out, but never faster than it came. Jammed between two walls it only
      // stops, or each wall would throw it at the other, harder every step.
      const corner = this.sideMass(hub, { x: dx, y: 0, z: dz });
      const jammed = pushes.some((o) => o.dx * dx + o.dz * dz < -0.5);
      const j = into * (jammed ? corner : Math.min(this.mass, 2 * corner));
      this.body.applyImpulseAtPoint({ x: -dx * j, y: 0, z: -dz * j }, hub, true);
    }
  }
  private readonly wallDir = v3();

  localToWorld(x: number, y: number, z: number, out: Vec3 = v3()): Vec3 {
    const p = this.body.translation();
    rotate(this.body.rotation(), x, y, z, out);
    out.x += p.x;
    out.y += p.y;
    out.z += p.z;
    return out;
  }

  /** Turn the engine over on the starter; it drives once it catches. False if it's already starting. */
  startEngine(): boolean {
    if (this.crank > 0) return false;
    this.engineOff = false;
    this.clutchStalled = false;
    this.crank = this.tuning.engine.crankSeconds;
    this.drivetrain.engineRunning = false;
    this.drivetrain.rpm = this.tuning.engine.crankRpm;
    return true;
  }

  /** Switch the engine off: it stays off until the pedal is pressed. */
  switchOff(): void {
    this.engineOff = true;
    this.crank = 0;
    this.drivetrain.engineRunning = false;
    this.drivetrain.rpm = 0;
  }

  /** A manual gearbox setting: the player picks the gear (reverse is a gear). */
  get manualGearbox(): boolean {
    return this.gearboxMode !== 'automatic';
  }

  /** A manual gearbox setting on a vehicle with a real clutch (not the 40 Series' automatic). */
  get clutchGearbox(): boolean {
    return this.manualGearbox && this.tuning.gearbox.kind === 'manual';
  }

  /**
   * Change the gearbox setting. Into a manual mode with the engine off, the box goes to
   * neutral so the pedal can start it; back to Automatic, neutral is dropped.
   */
  setGearboxMode(mode: GearboxMode): void {
    if (mode === this.gearboxMode) return;
    this.gearboxMode = mode;
    const d = this.drivetrain;
    if (mode === 'automatic') {
      if (d.neutral) d.gear = 0;
      d.neutral = false;
      d.clutch = 1;
    } else if (!d.engineRunning || this.engineOff) {
      d.gear = 0;
      d.neutral = true;
    }
  }

  rangeShiftReason(): string | null {
    return transferShiftReason(this.tuning, this.transfer, this.speed);
  }

  toggleCentre(): boolean {
    if (this.tuning.transfer !== 'fullTime' || (!this.transfer.centreLocked && Math.abs(this.speed) > 0.5))
      return false;
    this.transfer.centreLocked = !this.transfer.centreLocked;
    if (!this.transfer.centreLocked) this.transfer.windup = 0;
    return true;
  }

  toggleRange(): boolean {
    // Direct range assignments in headless labs remain supported.
    if (this.drivetrain.range === 'low') this.transfer.mode = '4L';
    if (!shiftTransfer(this.tuning, this.transfer, this.speed)) return false;
    const d = this.drivetrain;
    d.range = this.transfer.mode === '4L' ? 'low' : 'high';
    d.shiftTimer = Math.max(d.shiftTimer, 0.5);
    // In the manual settings the player keeps the gear they picked.
    if (this.manualGearbox) return true;
    // Changing range on the move, pick the gear that suits the new range, so the engine
    // neither labours nor overruns (the Unimog's road and field gears are far apart).
    const g = this.tuning.gearbox;
    if (d.gear > 0) {
      while (d.gear > 0 && coupledRpm(this.tuning, this.speed, d.gear, d.range) < g.downshiftRpm.full)
        d.gear--;
      while (
        d.gear < g.ratios.length - 1 &&
        coupledRpm(this.tuning, this.speed, d.gear, d.range) > g.upshiftRpm.full
      )
        d.gear++;
    }
    return true;
  }

  /** Engage at walking pace; unlocking is always allowed. */
  toggleDiff(axle: 'front' | 'rear'): boolean {
    if (
      !this.differentials[axle] &&
      Math.abs(dot(this.body.linvel(), this.forward())) > this.tuning.crawling.diffLockMaxKmh / 3.6
    )
      return false;
    this.differentials[axle] = !this.differentials[axle];
    return true;
  }

  teleport(pose: SpawnPose): void {
    this.body.setTranslation({ x: pose.x, y: pose.y, z: pose.z }, true);
    this.body.setRotation(yawQuat(headingToYaw(pose.headingDeg)), true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    for (const w of this.wheels) w.sink = w.bog = w.dug = 0;
    this.lift.fill(0);
    this.wheelRut.fill(0);
    this.rutPull.fill(0);
    this.dugGround = null;
    this.swept = 0;
    this.cornerFall.fill(0);
    // Settling onto the ground after a teleport isn't a hit.
    this.impactCooldown.fill(0.5);
    this.shownStale = true;
    this.headway = 0;
    this.drivetrain.gear = 0;
    this.drivetrain.wheelSlip = 0;
    this.body.setBodyType(this.physics.R.RigidBodyType.Dynamic, true);
    this.lastVel.x = this.lastVel.y = this.lastVel.z = 0;
    this.cornering = 0;
    this.lastAng.x = this.lastAng.y = this.lastAng.z = 0;
    this.snapshot();
  }

  /**
   * Stop simulating this vehicle: drop the wheel controller and disable the body. The
   * caller removes the body after a physics step; removing it straight away leaves a
   * vehicle added in the same step frozen in place (Rapier 0.21).
   */
  retire(): void {
    this.physics.world.removeVehicleController(this.controller);
    this.body.setEnabled(false);
  }

  /** Remember the pose before a physics step (for render interpolation). */
  snapshot(): void {
    const p = this.body.translation();
    const q = this.body.rotation();
    this.prevPosition.x = p.x;
    this.prevPosition.y = p.y;
    this.prevPosition.z = p.z;
    this.prevRotation.x = q.x;
    this.prevRotation.y = q.y;
    this.prevRotation.z = q.z;
    this.prevRotation.w = q.w;
  }

  /**
   * Hold a parked truck still. The tyres only push back against speed the truck already has, so on a
   * slope they always let it pick up one step's worth: up to 7 cm/s, a few metres in a minute. Build up the
   * push that stops it, as far as the tyres still have grip to spare.
   */
  private stayParked(parked: boolean, dt: number): void {
    const push = this.parkedPush;
    // How far it really went last step. Its speed at the end of the step leaves out the way gravity
    // builds up during it.
    const now = this.body.translation(),
      was = this.parkedAt;
    const vel = { x: (now.x - was.x) / dt, y: (now.y - was.y) / dt, z: (now.z - was.z) / dt };
    was.x = now.x;
    was.y = now.y;
    was.z = now.z;
    let n = 0,
      spare = 0;
    const at = { x: 0, y: 0, z: 0 },
      up = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      if (!w.contact || !(w.load > 0)) continue;
      const normal = this.controller.wheelContactNormal(i);
      if (!normal) continue;
      n++;
      spare +=
        this.caps[i] * dt -
        Math.hypot(this.controller.wheelForwardImpulse(i) ?? 0, this.controller.wheelSideImpulse(i) ?? 0);
      for (const k of ['x', 'y', 'z'] as const) {
        at[k] += w.contactPoint[k];
        up[k] += normal[k];
      }
    }
    const flowing = Math.hypot(this.current.x, this.current.z) > 0.05;
    if (!parked || n < 3 || flowing || Math.hypot(vel.x, vel.y, vel.z) > PARKED_SPEED) {
      push.x = push.y = push.z = 0;
      return;
    }
    const l = Math.hypot(up.x, up.y, up.z);
    const rise = (vel.x * up.x + vel.y * up.y + vel.z * up.z) / (l * l);
    for (const k of ['x', 'y', 'z'] as const) {
      at[k] /= n;
      push[k] -= (vel[k] - rise * up[k]) * this.mass * PARKED_CATCH;
    }
    const most = Math.max(0, spare),
      size = Math.hypot(push.x, push.y, push.z);
    if (size > most) for (const k of ['x', 'y', 'z'] as const) push[k] *= most / size;
    if (size > 0) this.body.applyImpulseAtPoint(push, at, true);
  }

  /** The mass (kg) a sideways push at a wheel's contact point has to move, turning the truck included. */
  private sideMass(point: Vec3, side: Vec3): number {
    const com = this.body.worldCom();
    const x = point.x - com.x,
      y = point.y - com.y,
      z = point.z - com.z;
    const a = { x: y * side.z - z * side.y, y: z * side.x - x * side.z, z: x * side.y - y * side.x };
    const m = this.body.effectiveWorldInvInertia();
    const turn =
      m.m11 * a.x * a.x +
      m.m22 * a.y * a.y +
      m.m33 * a.z * a.z +
      2 * (m.m12 * a.x * a.y + m.m13 * a.x * a.z + m.m23 * a.y * a.z);
    return 1 / (this.body.invMass() + turn);
  }

  /** Apply one step of driver input. Call before the physics world steps. */
  step(input: VehicleInput, dt: number): void {
    this.snapshot();
    this.weighLoad();
    this.corners.match(this.condition.dents);
    const t = this.tuning;
    const c = this.controller;
    const q = this.body.rotation();
    const fwd = rotate(q, 0, 0, -1, this.tmpFwd);
    const right = rotate(q, 1, 0, 0, this.tmpRight);
    const vel = this.body.linvel();
    this.speed = dot(vel, fwd);
    this.horn = input.horn;
    if (input.toggleParkBrake) this.parkBrake = !this.parkBrake;
    const handbrake = input.handbrake || this.parkBrake;
    this.handbrake = handbrake;
    if (input.toggleRange) this.toggleRange();
    if (input.toggleFrontDiff) this.toggleDiff('front');
    if (input.toggleRearDiff) this.toggleDiff('rear');
    if (input.togglePrecision) this.precisionCrawl = !this.precisionCrawl;
    if (input.cycleLights) this.lights = nextHeadlightMode(this.lights);
    if (this.manualGearbox) {
      if (input.shiftUp) shiftGear(t, this.drivetrain, 1);
      if (input.shiftDown) shiftGear(t, this.drivetrain, -1);
    }

    // Throttle / brake / reverse, automatic-style. Accelerating against the way the
    // car is rolling brakes it, unless it is rolling back against the selected gear
    // (slipping back down a rock): then the throttle fights the roll, as in a real car, and
    // wheels without drive roll back freely. The other pedal brakes a fast slip.
    let throttle = 0;
    let brake = 0;
    const inReverse = this.drivetrain.gear < 0;
    let reverse = inReverse;
    const f = input.throttle;
    const b = input.brake;
    if (this.manualGearbox) {
      // Manual settings: the pedal is throttle in the selected gear, the brake only brakes.
      if (f > 0.02) throttle = f;
      if (b > 0.02) brake = b;
    } else if (f > 0.02 && b > 0.02) brake = Math.max(f, b);
    else if (f > 0.02) {
      if (this.speed < -0.5 && inReverse) brake = f;
      else {
        throttle = f;
        reverse = false;
      }
    } else if (b > 0.02) {
      const slipped = !inReverse && this.speed < (this.slipBraking ? -0.5 : -SLIP_BACK);
      if (this.speed > 0.5 && (!inReverse || (this.speed > SLIP_BACK && !this.reversing))) brake = b;
      else if (slipped) brake = b;
      else {
        throttle = b;
        reverse = true;
      }
    }
    this.reversing = throttle > 0 && reverse;
    this.slipBraking = brake > 0 && !inReverse && this.speed < 0;
    // Pressing the pedal (either way) with the engine switched off turns it over first.
    // In the 'clutch' mode it only starts in neutral or with the clutch pressed; Manual has
    // no clutch button, so it starts in any gear (the clutch is worked for the player).
    const canStart =
      !this.clutchGearbox || this.gearboxMode === 'manual' || this.drivetrain.neutral || input.clutch > 0.5;
    const blocked = this.engineOff && throttle > 0 && !canStart;
    this.startBlocked = blocked && !this.startBlockHeld;
    this.startBlockHeld = blocked;
    this.startedByPedal = this.engineOff && throttle > 0 && canStart && this.startEngine();
    if (this.precisionCrawl && throttle > 0) {
      const crawl = t.crawling;
      const target = (throttle * (reverse ? crawl.reverseKmh : crawl.forwardKmh)) / 3.6;
      this.crawlTarget = target;
      const error = target - this.speed * (reverse ? -1 : 1);
      throttle = Math.max(0, Math.min(1, error * crawl.speedGain));
      // Regulate descents as well as level ground. Driver braking above still has full authority.
      if (error < -0.05) brake = Math.min(1, -error * crawl.brakeGain);
    } else if (this.precisionCrawl && throttle === 0 && brake === 0 && Math.abs(this.speed) > 0.05)
      // Controls released: crawl control brakes to a stop instead of letting it idle on.
      brake = Math.min(1, Math.abs(this.speed) * t.crawling.brakeGain);
    this.throttle = throttle;
    this.brake = brake;

    // Engine flooding: is the air intake under the water surface?
    this.localToWorld(t.intake.x, t.intake.y, t.intake.z, this.intakePos);
    const ws = this.physics.ground.waterSurfaceAt(this.intakePos.x, this.intakePos.z);
    const bed = this.physics.ground.heightAt?.(this.intakePos.x, this.intakePos.z);
    const wading = ws !== null && bed !== undefined ? ws + this.env.waterLevelOffset - bed : 0;
    const F = floodTuning;
    this.bowWave =
      wading > F.bowFromDepth
        ? Math.min(
            wading * F.bowMaxOfDepth,
            Math.max(0, Math.abs(this.speed) - F.bowFromSpeed) * F.bowPerSpeed,
          )
        : 0;
    const still = ws !== null && this.intakePos.y < ws + this.env.waterLevelOffset;
    const submerged =
      still || (ws !== null && this.intakePos.y < ws + this.env.waterLevelOffset + this.bowWave);
    this.floodEvent = updateFlood(
      this.condition.flood,
      submerged,
      f,
      dt,
      still ? 1 : 1 + F.bowFloodPerSpeed2 * Math.max(0, Math.abs(this.speed) - F.bowFromSpeed) ** 2,
    );
    // A flooded engine that's dried out restarts on the starter like any other.
    if (this.floodEvent === 'restarted') this.crank = t.engine.crankSeconds;
    const cranking = this.crank > 0;
    if (cranking) {
      this.crank = Math.max(0, this.crank - dt);
      // It catches straight to idle.
      if (this.crank === 0) this.drivetrain.rpm = t.engine.idleRpm;
    }
    // A wrecked engine (realistic damage) or an empty tank turns over on the starter but never runs.
    this.drivetrain.engineRunning =
      !this.engineOff &&
      !this.condition.flood.stalled &&
      !cranking &&
      this.condition.engine > 0 &&
      this.condition.fuel > 0;
    if (this.rand() < dt * 6) this.sputterRand = this.rand();
    this.enginePower =
      enginePowerMultiplier(this.condition) * floodPower(this.condition.flood, this.sputterRand);

    // Grip available at each wheel. In running water the tyres creep sideways on the
    // washed bed, so the current pushes the vehicle downstream before it breaks loose;
    // rolling tyres creep more than standing ones.
    const running =
      Math.min(1, Math.hypot(this.current.x, this.current.z) / waterLift.creepFlow) *
      (waterLift.standingCreep + (1 - waterLift.standingCreep) * Math.min(1, Math.abs(this.speed) / 1.5));
    // The way the car is driving, for the wheels working a washout's edges.
    const washoutHeading = this.forward();
    const driveSign = reverse ? -1 : 1;
    const looseSpeed =
      this.precisionCrawl || this.drivetrain.range === 'low' || handbrake || brake > 0
        ? 0
        : smoothstep(1.5, 4.2, this.speed);
    // In 2H the rear can come right around, as in a donut. The truck then travels partly
    // sideways, so go by its speed over the ground instead of its speed along the heading.
    const travel = Math.hypot(vel.x, vel.z);
    // Pulled on the move, the handbrake locks the rear wheels and drops their drive.
    const handLocked = handbrake && travel > tyreLock.minSpeed;
    this.handSlide = handLocked ? 1 : handbrake ? 0 : Math.max(0, this.handSlide - dt / HANDBRAKE_REGRIP);
    const twoWheel =
      this.precisionCrawl || this.transfer.mode !== '2H' || frontDriven(t, this.transfer)
        ? 0
        : smoothstep(0.6, 2, travel);
    // The big swing takes full lock and full throttle, held for a moment. Less of either only
    // slides a little, so an ordinary bend under power doesn't bring the tail round.
    const asked =
      twoWheel && !reverse && !handbrake && brake === 0
        ? smoothstep(TAIL_LOCK[0], TAIL_LOCK[1], Math.abs(input.steer)) * smoothstep(0.7, 0.98, throttle)
        : 0;
    this.tailHold += Math.max(-dt * 4, Math.min(dt / TAIL_BUILD, asked - this.tailHold));
    const tail = twoWheel && !reverse && !handbrake && brake === 0 ? twoWheel * this.tailHold : 0;
    const rearSlide = (this.wheels[2].slide + this.wheels[3].slide) / 2;
    // Off the pedal in 2H the tyres still scrub until the slide ends, so they don't grab and trip it.
    // With the handbrake on the front tyres keep their full grip, to pull the nose round.
    const sliding = handLocked ? 0 : Math.max(looseSpeed, twoWheel) * smoothstep(0.45, 2.5, rearSlide);
    const oppositeLock = smoothstep(0, 0.55, input.steer * dot(vel, right));
    // Loosest at donut speed. Faster, the tail slides but can still be caught with opposite lock.
    const tailFree = tail * (TAIL_FREE + (TAIL_FREE_FAST - TAIL_FREE) * smoothstep(5, 9.5, travel));
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const churn = this.env.churn;
      if (churn && w.contact) {
        const p = w.contactPoint;
        churn.work(p.x, p.z, w.surface, w.spin, this.speed, this.env.wetness, dt);
      }
      if (this.env.washouts && w.contact && this.groundHandle[i] >= 0)
        this.env.washouts.work(
          this.groundHandle[i],
          w.contactPoint.x,
          w.contactPoint.z,
          washoutHeading.x * driveSign,
          washoutHeading.z * driveSign,
          w.spin,
          this.speed,
          this.throttle,
          dt,
        );
      const grip =
        surfaceGrip(w.surface, this.env.wetness) *
        tyreGripMultiplier(this.condition, i) *
        (churn && w.contact ? churn.grip(w.contactPoint.x, w.contactPoint.z, w.surface) : 1) *
        (1 - saltTuning.gripLoss * w.bog);
      this.caps[i] = w.contact ? t.longitudinalGrip * grip * w.load : 0;
      // A sliding tyre ploughs through loose ground. Ease the peak force as it
      // regrips so the truck settles back onto its line without tripping over.
      const peak = t.lateralGrip * grip;
      const scrub = SIDE_SLIP[w.surface] ? sliding : 0;
      const slidePeak =
        Math.min(peak, 0.64) * (t.wheels[i].front ? 0.64 + 0.36 * Math.max(oppositeLock, tail) : 1);
      c.setWheelFrictionSlip(i, peak + scrub * (slidePeak - peak));
      const deep = Math.min(1, Math.max(0, (w.water - 0.15) / (t.wheelRadius + 0.05)));
      this.sideCreep[i] =
        (1 - waterLift.creep * running * deep * deep * (3 - 2 * deep)) *
        tyreSideGripMultiplier(this.condition, i);
    }

    // Open axles are limited by the weak tyre; locked axles can use both tyres' grip.
    // A broken shaft turns freely, so an open diff sends that axle's drive to it and loses it.
    const driveCap = (k: number) => (this.brokenDrive[k] ? 0 : this.caps[k]);
    const axleCaps = [
      axleDriveCapacity(driveCap(0), driveCap(1), this.differentials.front, t.openDiffLeak),
      axleDriveCapacity(driveCap(2), driveCap(3), this.differentials.rear, t.openDiffLeak),
    ];
    const four = frontDriven(t, this.transfer);
    const grip = !four
      ? axleCaps[1]
      : t.transfer === 'fullTime' && !this.transfer.centreLocked
        ? 2 * Math.min(...axleCaps)
        : axleCaps[0] + axleCaps[1];
    let drive = updateDrivetrain(
      t,
      this.drivetrain,
      {
        throttle,
        reverse,
        speed: this.speed,
        traction: handbrake || brake > 0 || this.precisionCrawl ? Infinity : grip,
        enginePower: this.enginePower,
        mode: this.gearboxMode,
        clutchPedal: input.clutch,
        autoClutch: this.precisionCrawl,
        grade: fwd.y,
        crawl: this.precisionCrawl,
      },
      dt,
    );
    // Stalled against the clutch: the engine is off until the pedal cranks it again.
    this.stalledLugged = this.drivetrain.stalled;
    if (this.stalledLugged) {
      this.switchOff();
      this.clutchStalled = true;
    }
    // Off the throttle while the winch pulls, the gearbox sits in neutral so the car
    // neither creeps on the cable nor drags against it.
    if (this.freeRoll && throttle === 0) drive = 0;
    if (cranking) this.drivetrain.rpm = t.engine.crankRpm;

    const axleRequests = transferDrive(t, this.transfer, drive, axleCaps[0], axleCaps[1]);
    updateWindup(t, this.transfer, this.wheels, this.speed, input.steer, dt);
    // With the engine stopped (empty tank, cranking, flooded) the pedal turns nothing; nor in
    // neutral, between gears or with the clutch held in, where it only revs the engine (v2.26).
    const engaged = !this.drivetrain.neutral && this.drivetrain.clutch > 0.05;
    const driving = this.drivetrain.engineRunning && engaged ? throttle : 0;
    // A tyre needs grip to turn as well as to drive. Estimate the sideways demand
    // in g from the steering angle and wheelbase, before the front starts to push wide.
    const wb = Math.abs(t.wheels[0].z - t.wheels[2].z);
    const turn = Math.abs(Math.tan((this.wheels[0].steer + this.wheels[1].steer) / 2));
    const corner = (this.speed * this.speed * turn) / (9.81 * wb);
    const rearDrive = !frontDriven(t, this.transfer);
    for (const [i, j] of [
      [0, 1],
      [2, 3],
    ]) {
      const perAxle = axleRequests[i < 2 ? 0 : 1];
      const a = driveCap(i);
      const bb = driveCap(j);
      const locked = this.differentials[t.wheels[i].front ? 'front' : 'rear'];
      const axleCap = axleDriveCapacity(a, bb, locked, t.openDiffLeak);
      const deliver = Math.sign(perAxle) * Math.min(Math.abs(perAxle), axleCap);
      const sum = a + bb;
      this.requests[i] = sum > 0 ? (deliver * a) / sum : 0;
      this.requests[j] = sum > 0 ? (deliver * bb) / sum : 0;
      const want = Math.abs(perAxle) / 2;
      const driveUse = sum > 0 ? Math.max(0, perAxle / sum) : 0;
      const power = smoothstep(0.04, 0.24, driveUse) * smoothstep(0.45, 1, driving);
      for (const k of [i, j]) {
        const got = Math.abs(this.requests[k]);
        let spin = want > 1 && driving > 0.05 ? Math.max(0, 1 - got / want) : 0;
        const w = this.wheels[k];
        if (looseSpeed && power && SIDE_SLIP[w.surface] && w.contact && w.load > 0) {
          const grip = this.caps[k] / (t.longitudinalGrip * w.load);
          const available = t.lateralGrip * grip * Math.sqrt(Math.max(0.25, 1 - driveUse * driveUse));
          const turning = smoothstep(0.4, 1, corner / available);
          spin = Math.max(spin, 0.55 * power * looseSpeed * turning);
        }
        // In 2H a bootful of throttle on lock spins the rear tyres at any speed, and they keep
        // spinning through the slide while the driver steers into it.
        if (tail && k >= 2 && SIDE_SLIP[w.surface] && w.contact && w.load > 0)
          spin = Math.max(
            spin,
            0.55 *
              tail *
              smoothstep(0.02, 0.12, driveUse) *
              Math.max(
                smoothstep(0.35, 0.8, Math.abs(input.steer)),
                smoothstep(0.15, 0.35, rearSlide / Math.max(travel, 1)),
              ),
          );
        // A stuck truck can be lugging with stationary tyres. Use actual
        // tread speed for churning, heat and spray instead of pedal position.
        if ((i >= 2 || four) && driving > 0) {
          const slip = this.drivetrain.wheelSlip;
          const poweredSpin = Math.min(1, slip / Math.max(3, Math.abs(this.speed)));
          spin = Math.max(poweredSpin, spin * smoothstep(0, 1.2, Math.abs(this.speed)));
        }
        if (this.driveLost(k)) spin = 0;
        w.spin += (spin - w.spin) * Math.min(1, dt * 8);
      }
      if (locked && !this.brokenDrive[i] && !this.brokenDrive[j]) {
        const spin = Math.min(this.wheels[i].spin, this.wheels[j].spin);
        this.wheels[i].spin = this.wheels[j].spin = spin;
      }
    }
    let used = 0,
      available = 0;
    for (let k = four ? 0 : 2; k < 4; k++) {
      used += Math.abs(this.requests[k]);
      available += driveCap(k);
    }
    this.driveUse = available > 0 ? used / available : 0;

    // Brakes.
    const stopped = Math.abs(this.speed) < 0.5;
    const engineBrake = throttle === 0 && brake === 0 && !stopped ? engineBrakeForce(t, this.drivetrain) : 0;
    // The brakes also hold the car while the engine is being started.
    let hold =
      (throttle === 0 || cranking) && brake === 0 && stopped && !this.freeRoll ? t.holdBrakeForce : 0;
    // Hill-start assist: pulling away on a slope, the brakes stay on while the engine
    // and converter build up enough drive to hold the car (for at most a moment).
    const pull = 9.81 * this.mass * fwd.y * (reverse ? -1 : 1);
    if (
      throttle > 0 &&
      Math.abs(this.speed) < 0.3 &&
      this.hillHold < t.hillStartHold &&
      Math.abs(drive) < pull
    ) {
      this.hillHold += dt;
      hold = t.brakeForce;
    } else if (throttle === 0 || Math.abs(this.speed) >= 0.3) this.hillHold = 0;
    else this.hillHold = t.hillStartHold;
    const holding = hold > 0 && throttle > 0;
    // Only a firm pedal press should break extra grip. Keep engine braking and crawl control intact.
    const hardBrake = Math.min(1, Math.max(0, (Math.min(b, brake) - 0.45) / 0.45));
    for (let i = 0; i < 4; i++) {
      const front = t.wheels[i].front;
      let bf = (brake * t.brakeForce * (front ? t.brakeFrontBias : 1 - t.brakeFrontBias)) / 2;
      bf += hold / 4 + (frontDriven(t, this.transfer) ? engineBrake / 4 : front ? 0 : engineBrake / 2);
      const w = this.wheels[i];
      const grounded = w.contact && w.load > 0;
      let sideGrip = handbrake && !front ? t.handbrakeSideGrip : 1;
      const loose = SIDE_SLIP[w.surface];
      const slip = front ? looseSpeed : Math.max(looseSpeed, tail);
      if (loose && slip && grounded && !this.brokenDrive[i] && (!front || !rearDrive)) {
        // A spinning rear tyre lets the tail swing out. Keep the front responsive
        // to opposite lock, and let the rear bite again as the slide gets wide.
        const spin = smoothstep(0.05, 0.45, w.spin);
        // In 2H under power it lets the tail come much further round before it bites.
        const planted = smoothstep(0.25, 0.55, w.slide / Math.max(0.5, this.speed));
        const swung = smoothstep(TAIL_BITE[0], TAIL_BITE[1], rearSlide / Math.max(travel, 1));
        const wide = planted + tail * (swung - planted);
        const catchGrip = 1 + 3 * wide + 2 * oppositeLock;
        const bias = front ? 0.08 : rearDrive ? 1.45 : 1;
        sideGrip /=
          1 + ((loose * bias * slip + (front ? 0 : tailFree * (1 - 0.7 * oppositeLock))) * spin) / catchGrip;
      }
      c.setWheelSideFrictionStiffness(i, sideGrip * this.sideCreep[i]);
      const moving = Math.abs(this.speed) > tyreLock.minSpeed;
      // Stopping hard, a load-sensing valve keeps the rear brakes from locking first.
      if (!front && grounded && moving) bf = Math.min(bf, w.load * tyreLock.rearValve);
      if (handbrake && !front) bf += t.handbrakeForce / 2;
      // A tyre brakes only as hard as it grips (less on wet ground). Asked for more it
      // locks and skids, gripping less and no longer steering.
      const cap = this.caps[i] * tyreLock.peak;
      this.brakeLocked[i] = grounded && brake > 0 && bf > cap;
      const lockedUp = grounded && moving && bf > cap;
      w.skid = lockedUp ? Math.abs(this.speed) : 0;
      if (lockedUp) {
        const slick = this.env.skidGrip?.[w.surface];
        const pressure = handbrake && !front ? 1 : hardBrake;
        const slide = tyreLock.slideGrip + (slick ? pressure * (slick.slideGrip - tyreLock.slideGrip) : 0);
        const side = tyreLock.sideGrip + (slick ? pressure * (slick.sideGrip - tyreLock.sideGrip) : 0);
        bf = cap * slide;
        c.setWheelSideFrictionStiffness(i, side * this.sideCreep[i]);
      } else if (grounded) bf = Math.min(bf, cap);
      if (!front && this.handSlide > 0 && grounded) {
        // A locked tyre drags straight back against the way it is sliding, so the further round
        // the truck comes, the less it brakes and the more it holds the tail.
        const slick = this.env.skidGrip?.[w.surface]?.slideGrip ?? tyreLock.slideGrip;
        const drag = (cap * slick) / Math.max(travel, tyreLock.minSpeed);
        const side = Math.min(1, (drag * dt) / (SIDE_DAMPING * this.sideMass(w.contactPoint, right)));
        if (handLocked) {
          bf = drag * Math.abs(this.speed);
          w.skid = travel;
          c.setWheelSideFrictionStiffness(i, side * this.sideCreep[i]);
        } else {
          const rolling = c.wheelSideFrictionStiffness(i) ?? 1;
          c.setWheelSideFrictionStiffness(i, rolling + this.handSlide * (Math.min(rolling, side) - rolling));
        }
      }
      if (handLocked && !front) {
        c.setWheelEngineForce(i, 0);
        c.setWheelBrake(i, bf * dt);
      } else if (bf > 0 && (holding || !(throttle > 0 && !handbrake))) {
        c.setWheelEngineForce(i, 0);
        c.setWheelBrake(i, bf * dt);
      } else {
        c.setWheelEngineForce(i, handbrake && !front ? 0 : this.requests[i]);
        c.setWheelBrake(i, handbrake && !front ? (t.handbrakeForce / 2) * dt : 0);
      }
    }

    // Steering narrows with speed; simple Ackermann so the inner wheel turns more.
    const sp = Math.min(1, Math.abs(this.speed) / t.steering.minAngleSpeed);
    const maxA =
      ((t.steering.maxAngleDeg + (t.steering.minAngleDeg - t.steering.maxAngleDeg) * sp * sp * (3 - 2 * sp)) *
        Math.PI) /
      180;
    // A locked front axle resists the different wheel speeds needed for a tight turn.
    // A bent front corner knocks its wheel out of line, pulling the car towards that side.
    const susp = this.condition.suspension;
    // A flat front tyre drags its wheel back, steering the car towards it.
    const tyres = this.condition.tyres;
    const toe =
      ((damageTuning.suspension.toeDeg * Math.PI) / 180) *
        (frontHealth(t, susp, -1) - frontHealth(t, susp, 1)) +
      ((damageTuning.tyre.flatToeDeg * Math.PI) / 180) *
        (frontHealth(t, tyres, -1) - frontHealth(t, tyres, 1));
    const angle =
      Math.max(-1, Math.min(1, input.steer)) *
        maxA *
        (1 - this.transfer.windup * 0.22) *
        (this.differentials.front ? t.crawling.frontLockSteering : 1) +
      toe;
    const halfTrack = Math.abs(t.wheels[0].x);
    for (let i = 0; i < 4; i++) {
      if (!t.wheels[i].front) continue;
      let a = angle;
      if (Math.abs(angle) > 1e-4) {
        const radius = wb / Math.tan(Math.abs(angle));
        const inner = (angle > 0 && t.wheels[i].x > 0) || (angle < 0 && t.wheels[i].x < 0);
        a = Math.sign(angle) * Math.atan(wb / (radius + (inner ? -halfTrack : halfTrack)));
      }
      this.wheels[i].steer = a;
      c.setWheelSteering(i, STEER_SIGN * a);
    }

    // Ease the whole assist in or out together, including a change from Pause.
    // Match added sag with added rest length to preserve ride height and bump stops.
    const assist = this.difficulty === 'assisted' && this.drivetrain.range === 'low';
    this.articulationBlend += ((assist ? 1 : 0) - this.articulationBlend) * Math.min(1, dt * 4);
    const flex = this.articulationBlend;
    const extraDroop = t.crawling.extraDroop * flex;
    const parkedSag = 9.81 / (4 * t.springStiffness);
    // Rapier scales the springs with the body's mass: hold them at the tuned mass's, so a
    // heavy load squats the car.
    const stiffness = (t.springStiffness * (t.mass / this.mass)) / (1 + extraDroop / parkedSag);
    // A heavier car presses its tyres deeper into the mud.
    const loadSink = Math.min(1.6, Math.max(0.7, (this.mass / t.mass) ** 3));
    const barScale = 1 + (t.crawling.antiRollScale - 1) * flex;

    const dug = this.dugGround;
    if (dug) {
      const p = this.body.translation();
      if (Math.hypot(p.x - dug.x, p.z - dug.z) > 3) this.dugGround = null;
      else dug.relief = Math.max(0, dug.relief - (Math.max(...this.wheels.map((w) => w.spin)) * dt) / 12);
    }
    const relief = this.dugGround?.relief ?? 0;

    // Suspension: condition multiplier, mud sink and anti-roll bars. A bar shifts load
    // from the less compressed wheel to the more compressed one on the same axle; we do
    // that by moving spring preload (rest length) between them.
    for (const [i, j, k] of [
      [0, 1, t.antiRoll.front],
      [2, 3, t.antiRoll.rear],
    ]) {
      const wi = this.wheels[i];
      const wj = this.wheels[j];
      // The bar lets go gradually when a wheel lifts, and takes hold again gradually. All at once,
      // it could lift the wheel straight off again, and the pair hopped 3 cm every step.
      const axleBar = i / 2;
      const both = wi.contact && wj.contact;
      this.barHold[axleBar] = both
        ? Math.min(1, this.barHold[axleBar] + dt / BAR_EASE)
        : Math.max(0, this.barHold[axleBar] - dt / BAR_EASE);
      if (both) {
        const springRate = stiffness * this.mass;
        const full = (k * barScale * (wj.suspension - wi.suspension)) / springRate;
        this.barShift[axleBar] = Math.max(-0.08, Math.min(0.08, full));
      }
      const shift = this.barShift[axleBar] * this.barHold[axleBar];
      this.preload[i] = shift;
      this.preload[j] = -shift;
      const left = t.wheels[i],
        right = t.wheels[j];
      const axle = solidAxlePose(right.x - left.x, left.y - wi.suspension, right.y - wj.suspension);
      const mid = (left.x + right.x) / 2;
      this.wheelX[i] = mid + (left.x - mid) * axle.cos;
      this.wheelX[j] = mid + (right.x - mid) * axle.cos;
      // Contact forces stay tangent to the ground. Camber belongs to the rigid beam,
      // not a vertical component added to Rapier's calibrated lateral tyre impulses.
    }
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const sinkTarget = w.contact
        ? surfaces[w.surface].sink *
          (isSand(w.surface) ? sandPressure(this.condition).sink : 1) *
          (1 - 0.65 * relief) *
          loadSink *
          Math.min(1, 0.4 + w.spin + (Math.abs(this.speed) < 2 ? 0.4 : 0))
        : 0;
      w.sink += (sinkTarget - w.sink) * Math.min(1, dt * (sinkTarget > w.sink ? 0.8 : 2.5));
      // A bare rim cuts in where a tyre would press.
      const weight = loadSink * (this.condition.tyreFault[i] === 'gone' ? damageTuning.tyre.rimSink : 1);
      this.wetSalt[i] = this.env.crust ? this.breakCrust(this.env.crust, w, travel, weight, relief, dt) : 0;
      if (this.env.soil) this.standInSoil(this.env.soil, i, travel, weight, relief, dt);
      this.lift[i] = this.env.soil
        ? this.lift[i] + ((softGround[w.surface] ? 0 : w.sink) - this.lift[i]) * Math.min(1, dt * 3)
        : w.sink;
      // A wheel in a rut sits that much lower, and takes the corner of the car down with it.
      const ruts = this.env.ruts;
      if (ruts) {
        // Only on ground that holds a rut: a wheel on a plank or a rock over one feels nothing.
        const rut =
          w.contact && rutFeel.surfaces.includes(w.surface)
            ? ruts.metresAt(w.contactPoint.x, w.contactPoint.z)
            : 0;
        this.wheelRut[i] += (rut - this.wheelRut[i]) * Math.min(1, dt / rutFeel.settle);
      }
      c.setWheelMaxSuspensionTravel(i, t.suspensionTravel + extraDroop);
      c.setWheelSuspensionCompression(
        i,
        t.damperCompression + (t.crawling.damperCompression - t.damperCompression) * flex,
      );
      c.setWheelSuspensionRelaxation(
        i,
        t.damperRelaxation + (t.crawling.damperRelaxation - t.damperRelaxation) * flex,
      );
      c.setWheelSuspensionRestLength(
        i,
        t.suspensionRestLength + extraDroop + this.lift[i] + this.preload[i] - this.wheelRut[i],
      );
      c.setWheelSuspensionStiffness(i, stiffness * suspensionStiffnessMultiplier(this.condition, i));
      // A tyre going down rolls on a smaller radius, dropping that corner.
      // One that has gone into soft ground stands in its hole, with the ground part way up the tyre.
      this.lowerCorner(i, dt);
      c.setWheelRadius(
        i,
        Math.max(
          t.wheelRadius * 0.2,
          t.wheelRadius - Math.max(saltTuning.depth * w.bog * t.wheelRadius, w.dug) - this.tyreDown[i],
        ),
      );
    }

    // At a crawl, with the car on at least two wheels, a tyre meets the far edge of a hole
    // as a wall (v2.01) rather than climbing it.
    const grounded = this.wheels.reduce((n, w) => n + (w.contact ? 1 : 0), 0);
    const lookForWalls = Math.abs(this.speed) < WALL_SPEED && grounded >= 2;
    this.wheelContacts.update(
      this.body,
      c,
      WHEEL_FILTER,
      this.wheelX,
      lookForWalls,
      this.wheels.map((w) => w.contact),
    );
    c.updateVehicle(dt, this.physics.R.QueryFilterFlags.EXCLUDE_SENSORS, WHEEL_FILTER);
    this.meetWalls(q);
    this.addRollTorque(q);
    this.pushDynamicGround(q, dt);
    this.stayParked(throttle === 0 && !this.freeRoll && (handbrake || hold > 0), dt);

    // Rolling resistance, aero drag and water drag.
    let rr = 0;
    // The wall of salt ahead of each wheel that has gone through (N).
    let wall = 0;
    const sv = Math.max(-1, Math.min(1, this.speed / 0.6));
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      // Off the ground a wheel is pulled by no rut, and lands with no pull left over (v2.37).
      if (!w.contact) {
        this.rutPull[i] = 0;
        continue;
      }
      const softGround =
        w.surface === SurfaceId.Mud || w.surface === SurfaceId.BlackSoil || isSand(w.surface);
      rr +=
        surfaces[w.surface].rollingResistance *
        w.load *
        (softGround ? 1 - 0.65 * relief : 1) *
        (isSand(w.surface)
          ? sandPressure(this.condition).drag * (this.env.looseDrag ?? 1)
          : softGround || w.surface === SurfaceId.Salt
            ? 1
            : 1 + (damageTuning.tyre.slackDrag - 1) * pressureSlack(this.condition));
      const wet = this.wetSalt[i];
      if (wet > 0) {
        const hard = 1 - pressureSoftness(this.condition);
        rr += saltTuning.cling * (1 + saltTuning.hardCling * hard) * wet * wet * w.load * (1 - 0.65 * relief);
      }
      if (w.bog > 0)
        wall += (saltTuning.drag + saltTuning.dragDeep * w.bog) * w.bog * w.load * (1 - 0.65 * relief);
      // Soil piled against the front of a tyre that is down its own hole.
      if (w.dug > this.pressed[i] && w.surface !== SurfaceId.Salt)
        rr += ((soilTuning.drag * (w.dug - this.pressed[i])) / t.wheelRadius) * w.load * (1 - 0.65 * relief);
      // A rut drags at the tyre's sides, and pulls the wheel back in when it tries to climb
      // out sideways: the ground beside it is felt a little way to each side.
      const ruts = this.env.ruts;
      if (ruts) {
        rr += rutFeel.drag * (this.wheelRut[i] / rutFeel.fullDepth) * w.load;
        const cp = w.contactPoint;
        const reach = rutFeel.reach;
        const toLeft = ruts.metresAt(cp.x - right.x * reach, cp.z - right.z * reach);
        const toRight = ruts.metresAt(cp.x + right.x * reach, cp.z + right.z * reach);
        const moving = Math.min(1, Math.abs(this.speed) / rutFeel.pullFromSpeed);
        const inRut = rutFeel.surfaces.includes(w.surface) ? 1 : 0;
        const pull = ((rutFeel.hold * w.load * (toRight - toLeft)) / rutFeel.fullDepth) * moving * inRut;
        this.rutPull[i] += (pull - this.rutPull[i]) * Math.min(1, dt / rutFeel.settle);
        const j = this.rutPull[i] * dt;
        if (j !== 0) this.body.applyImpulseAtPoint({ x: right.x * j, y: 0, z: right.z * j }, cp, true);
      }
      // A soft or flat tyre drags at its own corner, which also pulls the car that way.
      const drag = tyreDragShare(this.condition, i) * w.load * sv * dt;
      if (drag !== 0)
        this.body.applyImpulseAtPoint(
          { x: -fwd.x * drag, y: -fwd.y * drag, z: -fwd.z * drag },
          w.contactPoint,
          true,
        );
    }
    if (this.transfer.mode === '2H') {
      rr *= 0.97;
      this.drivetrain.fuelRate *= 0.98;
    }
    rr += this.mass * 9.81 * 0.025 * this.transfer.windup * Math.abs(input.steer);
    let fx = -fwd.x * rr * sv;
    let fy = -fwd.y * rr * sv;
    let fz = -fwd.z * rr * sv;
    const vmag = Math.hypot(vel.x, vel.y, vel.z);
    const aero = 0.5 * 1.2 * t.dragArea * vmag;
    fx -= aero * vel.x;
    fy -= aero * vel.y;
    fz -= aero * vel.z;
    const depth = this.bodyWaterDepth();
    const flow = this.current;
    flow.x = flow.z = 0;
    if (depth > 0) {
      // Drag against the water, which may be running: then the current pushes the car.
      const at = this.body.translation();
      this.physics.ground.waterFlowAt?.(at.x, at.z, flow);
      if (this.env.flood) this.swingInFlood(this.env.flood, fwd, right, vel, dt);
      const rx = vel.x - flow.x;
      const rz = vel.z - flow.z;
      const d = Math.min(depth, waterDrag.maxDepth);
      const k = d * (waterDrag.quadratic * Math.hypot(rx, vel.y, rz) + waterDrag.linear);
      // Across the vehicle the water meets its whole side.
      const across = (waterDrag.side - 1) * (rx * right.x + vel.y * right.y + rz * right.z);
      fx -= k * (rx + across * right.x);
      fy -= k * (vel.y + across * right.y);
      fz -= k * (rz + across * right.z);
    }
    this.body.applyImpulse({ x: fx * dt, y: fy * dt, z: fz * dt }, true);
    // Rolling drag fades out as the truck stops, but a hole has a wall. Tyres that can't push harder than
    // it holds get nowhere, instead of creeping along for ever.
    if (wall > 0) {
      const now = this.body.linvel();
      const ahead = now.x * fwd.x + now.y * fwd.y + now.z * fwd.z;
      const j = -Math.sign(ahead) * Math.min(wall * dt, this.mass * Math.abs(ahead));
      this.body.applyImpulse({ x: fwd.x * j, y: fwd.y * j, z: fwd.z * j }, true);
    }
    this.afloat = depth > 0 ? this.applyLift(q, fwd, right, dt) / (this.mass * 9.81) : 0;
    // Lifted off its tyres and drifting downstream: the current has the vehicle.
    const flowSpeed = Math.hypot(flow.x, flow.z);
    const downstream = flowSpeed > 0.1 ? (vel.x * flow.x + vel.z * flow.z) / flowSpeed : 0;
    if (this.afloat >= sweptTuning.lift && downstream > sweptTuning.speed) this.swept += dt;
    else this.swept = Math.max(0, this.swept - 2 * dt);
  }

  /** Let a corner down onto a flat tyre or a bare rim, or up again on a sound tyre, without a jolt. */
  private lowerCorner(i: number, dt: number): void {
    const T = damageTuning.tyre;
    const target = tyreDrop(this.condition, i, this.tuning.wheelRadius - rimRadius[this.tuning.id]);
    const gap = target - this.tyreSag[i];
    this.tyreSag[i] += Math.max(-T.riseSpeed * dt, Math.min(T.dropSpeed * dt, gap));
    this.tyreDown[i] = this.tyreSag[i] - tyreThump(this.condition, i, this.wheels[i].rotation);
  }
  private readonly tyreSag = [0, 0, 0, 0];

  /**
   * One wheel on a salt lake. On the crust it goes down while it stands, crawls or spins, and rides
   * back up once the truck is moving fast enough. On anything firm it climbs straight out. Returns how
   * weak the salt under it is.
   */
  private breakCrust(
    crust: CrustField,
    w: WheelState,
    travel: number,
    loadSink: number,
    relief: number,
    dt: number,
  ): number {
    const K = saltTuning;
    // A wheel hanging in its own hole, with the belly on the salt, can still reach the bottom. Any other
    // wheel off the ground, in a jump or on a truck lying on its side, has nothing to go through.
    if (!w.contact && !(w.bog > 0.05 && this.hangingInHole(travel))) {
      w.bog = Math.max(0, w.bog - K.firm * dt);
      return 0;
    }
    const p = w.contactPoint;
    const weak = !w.contact || w.surface === SurfaceId.Salt ? crust.weakAt(p.x, p.z) : 0;
    if (weak <= 0.01) {
      w.bog = Math.max(0, w.bog - K.firm * dt);
      return 0;
    }
    // Let down, the tyres spread the weight, as they do on sand.
    const press = weak * loadSink * sandPressure(this.condition).sink * (1 - 0.65 * relief);
    // Hard tyres stand on a smaller patch, so weak crust needs more speed to hold them.
    const hard = 1 - pressureSoftness(this.condition);
    const extra = K.hardCarry * hard - K.slackCarry * pressureSlack(this.condition);
    const carry = K.carry + K.carryWeak * weak * weak * (1 + extra);
    const slow = 1 - smoothstep(carry * 0.55, carry, travel);
    const down = press * (K.standing * slow + K.spinning * w.spin ** 1.4);
    const up = w.bog > 0 ? K.climb * travel * (1 - slow) : 0;
    w.bog = Math.max(0, Math.min(1, w.bog + (down - up) * dt));
    return w.contact ? weak : 0;
  }

  /**
   * One wheel on soft ground. It presses a track as it rolls, digs itself down as it spins, drops into
   * tracks already there and climbs out of its hole only by rolling.
   */
  private standInSoil(
    soil: SoilField,
    i: number,
    travel: number,
    loadSink: number,
    relief: number,
    dt: number,
  ): void {
    const w = this.wheels[i];
    // In the air a wheel keeps its depth: held up by the belly, it is still down its hole.
    if (!w.contact) {
      if (!this.hangingInHole(travel)) w.dug = Math.max(0, w.dug - soilTuning.firm * dt);
      return;
    }
    const g = softGround[w.surface];
    const r = this.tuning.wheelRadius;
    if (!g) {
      this.pressed[i] = 0;
      w.dug = Math.max(0, w.dug - soilTuning.firm * dt);
      return;
    }
    const p = w.contactPoint;
    const deepest = soilTuning.deepest * r;
    const wet = softened(g, this.env.wetness);
    const give =
      wet * loadSink * (isSand(w.surface) ? sandPressure(this.condition).sink : 1) * (1 - 0.65 * relief);
    const press = (this.pressed[i] = Math.min(deepest, g.press * give));
    const floor = Math.max(press, Math.min(deepest, soil.depthAt(p.x, p.z)));
    if (floor > w.dug) w.dug += (floor - w.dug) * Math.min(1, dt / soilTuning.settle);
    const dig = Math.min(deepest, g.dig * Math.min(1.15, give));
    if (floor <= w.dug) {
      // Rolling lifts a wheel out of its hole, but one that spins as it goes keeps a trench cut.
      const cut =
        dig * (g.trench ?? 0) * w.spin ** 1.4 * (1 - smoothstep(0.5, soilTuning.churnSpeed, travel));
      w.dug = Math.max(floor, Math.min(w.dug, cut), w.dug - soilTuning.climb * travel * dt);
    }
    if (w.spin > 0.05 && w.dug < dig) w.dug = Math.min(dig, w.dug + g.rate * give * w.spin ** 1.4 * dt);
    const depth = Math.max(w.dug, w.surface === SurfaceId.Salt ? saltTuning.depth * w.bog * r : 0);
    // Press the ground each time the wheel has moved, or gone down, far enough to see.
    const last = this.stamped[i];
    if (Math.hypot(p.x - last.x, p.z - last.z) < 0.06 && depth < last.depth + 0.006) return;
    last.x = p.x;
    last.z = p.z;
    last.depth = depth;
    const f = this.forward(this.soilForward);
    const width = this.tuning.wheelWidth * (this.condition.tyreFault[i] === 'gone' ? 0.75 : 1);
    soil.press(p.x, p.z, Math.atan2(f.x, f.z) - w.steer, width / 2, r, depth);
  }
  private readonly soilForward = v3();

  /** Whether a wheel off the ground can still be down its hole: the truck is upright and hardly moving. */
  private hangingInHole(travel: number): boolean {
    return travel < 1 && this.up(this.tmpUp).y > 0.7;
  }

  /**
   * Water running at different speeds past the nose and the tail turns the truck. Driving into a
   * current the nose meets it first and is carried round; on the way out it is the tail.
   */
  private swingInFlood(
    flood: { turn: number; surge: number },
    fwd: Vec3,
    right: Vec3,
    vel: Vec3,
    dt: number,
  ): void {
    this.floodTime += dt;
    const T = this.floodTime;
    const at = this.body.translation();
    const yaw = this.body.angvel().y;
    const reach = Math.abs(this.tuning.wheels[0].z - this.tuning.wheels[2].z) * 0.62;
    // The whole current swells and slackens, and each end meets its own eddies.
    const swell = 1 + flood.surge * Math.sin(T * 0.9) * Math.sin(T * 0.37 + 1);
    let turn = 0;
    for (const end of [1, -1]) {
      const [i, j] = end > 0 ? [0, 1] : [2, 3];
      const depth = Math.min((this.wheels[i].water + this.wheels[j].water) / 2, waterDrag.maxDepth);
      if (depth <= 0) continue;
      const flow = this.endFlow;
      flow.x = flow.z = 0;
      this.physics.ground.waterFlowAt?.(at.x + fwd.x * reach * end, at.z + fwd.z * reach * end, flow);
      const eddy = swell + flood.surge * Math.sin(T * 1.7 + end * 1.3 + at.x * 0.3);
      // Sideways speed of the water past this end, whose own swing carries it along.
      const side = (flow.x * eddy - vel.x) * right.x + (flow.z * eddy - vel.z) * right.z + yaw * reach * end;
      turn +=
        end * 0.5 * depth * (waterDrag.quadratic * Math.abs(side) + waterDrag.linear) * waterDrag.side * side;
    }
    this.current.x *= swell;
    this.current.z *= swell;
    this.body.applyTorqueImpulse({ x: 0, y: -turn * reach * flood.turn * dt, z: 0 }, true);
  }
  private readonly endFlow = { x: 0, z: 0 };

  /**
   * Deep water lifts each part of the body by a share of the water it displaces, pushing
   * up at the middle of the part under water, and the tyres by all of theirs. Returns the
   * total lift (N).
   */
  private applyLift(q: Quat, fwd: Vec3, right: Vec3, dt: number): number {
    const ground = this.physics.ground;
    const p = this.liftPoint;
    const upY = rotate(q, 0, 1, 0, this.tmpUp).y;
    let lift = 0;
    for (const b of this.tuning.bodyBoxes) {
      this.localToWorld(b.cx, b.cy, b.cz, p);
      const ws = ground.waterSurfaceAt(p.x, p.z);
      if (ws === null) continue;
      // Half the box's height as it lies now.
      const e = Math.abs(right.y) * b.hx + Math.abs(upY) * b.hy + Math.abs(fwd.y) * b.hz;
      const under = Math.min(1, (ws + this.env.waterLevelOffset - (p.y - e)) / (2 * e));
      if (under <= 0) continue;
      const force = 8 * b.hx * b.hy * b.hz * under * waterLift.weight * waterLift.share;
      p.y += e * (under - 1);
      this.body.applyImpulseAtPoint({ x: 0, y: force * dt, z: 0 }, p, true);
      lift += force;
    }
    // The tyres are sealed: all the water they displace lifts the wheel off the bed.
    const r = this.tuning.wheelRadius;
    for (let i = 0; i < 4; i++) {
      const hp = this.tuning.wheels[i];
      this.localToWorld(hp.x, hp.y - this.wheels[i].suspension, hp.z, p);
      const ws = ground.waterSurfaceAt(p.x, p.z);
      if (ws === null) continue;
      const h = Math.min(2 * r, ws + this.env.waterLevelOffset - (p.y - r));
      if (h <= 0) continue;
      // Area of the circle's slice under the water, over the whole circle.
      const a = r - h;
      const under =
        (r * r * Math.acos(a / r) - a * Math.sqrt(Math.max(0, 2 * r * h - h * h))) / (Math.PI * r * r);
      const sealed = this.condition.tyreFault[i] === 'gone' ? 0.1 : 1;
      const force = Math.PI * r * r * this.tuning.wheelWidth * under * waterLift.weight * sealed;
      this.body.applyImpulseAtPoint({ x: 0, y: force * dt, z: 0 }, p, true);
      lift += force;
    }
    return lift;
  }

  /**
   * Rapier applies wheel side forces near the centre-of-mass height (fixed 10% "roll
   * influence"), which makes rollovers nearly impossible. Add back the missing torque.
   */
  private addRollTorque(q: Quat): void {
    const scale = this.tuning.rollTorqueScale * 0.9;
    if (scale <= 0) return;
    const c = this.controller;
    const up = rotate(q, 0, 1, 0, this.tmpUp);
    const com = this.body.worldCom();
    let tx = 0;
    let ty = 0;
    let tz = 0;
    for (let i = 0; i < 4; i++) {
      if (!c.wheelIsInContact(i)) continue;
      const j = c.wheelSideImpulse(i) ?? 0;
      if (j === 0) continue;
      const cp = c.wheelContactPoint(i);
      const n = c.wheelContactNormal(i);
      if (!cp || !n) continue;
      // Not `steeredAxle`: the roll tuning (rollTorqueScale, the trailer tests) was calibrated
      // with this mirrored direction for the steered wheels, which gives them about half the
      // roll torque at full lock. With the true axle a full-lock turn while towing rolls the
      // car. Retuning the roll with the true axle is on the roadmap.
      const s = c.wheelSteering(i) ?? 0;
      const axle = rotate(q, Math.cos(s), 0, Math.sin(s));
      const proj = axle.x * n.x + axle.y * n.y + axle.z * n.z;
      let ax = axle.x - n.x * proj;
      let ay = axle.y - n.y * proj;
      let az = axle.z - n.z * proj;
      const al = Math.hypot(ax, ay, az) || 1;
      ax /= al;
      ay /= al;
      az /= al;
      const d = up.x * (cp.x - com.x) + up.y * (cp.y - com.y) + up.z * (cp.z - com.z);
      const k = scale * d * j;
      // (up × axle) · k
      tx += (up.y * az - up.z * ay) * k;
      ty += (up.z * ax - up.x * az) * k;
      tz += (up.x * ay - up.y * ax) * k;
    }
    this.body.applyTorqueImpulse({ x: tx, y: ty, z: tz }, true);
  }

  /**
   * Rapier's wheels don't push back on what they stand on. Apply each wheel's load and
   * tyre forces to dynamic ground (planks, the Fallen Tree) so the car's weight presses
   * a plank onto its supports and drive force can shove it.
   */
  private pushDynamicGround(q: Quat, dt: number): void {
    const c = this.controller;
    for (let i = 0; i < 4; i++) {
      if (!c.wheelIsInContact(i)) continue;
      const col = c.wheelGroundObject(i);
      const body = col?.parent();
      if (!body || !body.isDynamic()) continue;
      const n = c.wheelContactNormal(i);
      const cp = c.wheelContactPoint(i);
      if (!n || !cp) continue;
      const load = Math.min(this.tuning.maxSuspensionForce, c.wheelSuspensionForce(i) ?? 0) * dt;
      const steer = c.wheelSteering(i) ?? 0;
      // Wheel axle and forward directions (forward = normal × axle, as in Rapier).
      const ax = steeredAxle(q, steer);
      const fx = n.y * ax.z - n.z * ax.y;
      const fy = n.z * ax.x - n.x * ax.z;
      const fz = n.x * ax.y - n.y * ax.x;
      const fwdImp = c.wheelForwardImpulse(i) ?? 0;
      const sideImp = c.wheelSideImpulse(i) ?? 0;
      body.applyImpulseAtPoint(
        {
          x: -n.x * load - fx * fwdImp - ax.x * sideImp,
          y: -n.y * load - fy * fwdImp - ax.y * sideImp,
          z: -n.z * load - fz * fwdImp - ax.z * sideImp,
        },
        cp,
        true,
      );
    }
  }

  /** Depth of water around the body centre (m above the ground under it). */
  bodyWaterDepth(): number {
    let max = 0;
    for (const w of this.wheels) max = Math.max(max, w.water);
    return max;
  }

  /** The speed (m/s) of the last meeting with another driver's truck, fading so that a later one counts. */
  private peerMet = 0;

  /** Sum the chassis boxes' contacts with the world (skid plates and rails on rock). */
  private senseBodyContact(dt: number, vel: Vec3, ang: Vec3, com: Vec3): void {
    const world = this.physics.world;
    const bc = this.bodyContact;
    const wasTouching = bc.force > 0;
    let impulse = 0;
    let blow = 0;
    bc.impulse = 0;
    bc.peer = false;
    bc.peerClosing = 0;
    let met = 0;
    let panelObstacle: RAPIER.Collider | undefined;
    let panelCap = Infinity;
    let slideSum = 0;
    let surface: SurfaceId = bc.surface;
    let biggest = 0;
    const own = this.colliders;
    for (let k = 0; k < this.tuning.bodyBoxes.length; k++) {
      const box = own[k];
      world.contactPairsWith(box, (other) => {
        if (other.parent() === this.body) return;
        // A loose tyre gives way. It doesn't dent a panel or hold up the belly.
        if (other.collisionGroups() >>> 16 === Groups.LOOSE) return;
        world.contactPair(box, other, (m, flipped) => {
          const n = m.numSolverContacts();
          if (n === 0) {
            this.senseGround(k, m, flipped, dt, vel, ang, com);
            return;
          }
          let j = 0;
          for (let i = 0; i < m.numContacts(); i++) j += m.contactImpulse(i);
          if (j <= 0) return;
          const p = m.solverContactPoint(0);
          if (!p) return;
          const peer = this.softBodies.has(other.parent()?.handle ?? -1);
          // The most of this contact's impulse that can be a blow (another truck's shove is capped below).
          let jCap = this.mostBlow(m.normal(), p, com, other);
          if (peer) {
            const closing = this.meetPeer(m.normal(), other.parent()!);
            met = Math.max(met, closing);
            // A truck that follows the network shoves like a wall: dent by the speed they met at.
            jCap = Math.min(closing, this.freshCrash(closing) ? Infinity : PEER_RUB) * this.mass;
          }
          const normal = m.normal();
          // Chassis velocity at the contact, minus its component along the normal.
          const rx = p.x - com.x;
          const ry = p.y - com.y;
          const rz = p.z - com.z;
          const vx = vel.x + ang.y * rz - ang.z * ry;
          const vy = vel.y + ang.z * rx - ang.x * rz;
          const vz = vel.z + ang.x * ry - ang.y * rx;
          const vn = vx * normal.x + vy * normal.y + vz * normal.z;
          const slide = Math.hypot(vx - normal.x * vn, vy - normal.y * vn, vz - normal.z * vn);
          impulse += j;
          if (!peer) blow += Math.min(j, jCap);
          slideSum += slide * j;
          // The chassis boxes are translated, never rotated relative to the car.
          // Weight by impulse so a square hit spans the bumper and a glancing
          // strike stays on the corner. Exclude the underside and frame rails.
          const b = this.tuning.bodyBoxes[k];
          const out = flipped ? m.localNormal2() : m.localNormal1();
          // A low bumper can sit entirely below the usual frame-rail cutoff.
          if (
            out.y > -0.65 &&
            (b.panel || b.cy + b.hy > 0.13) &&
            Math.min(j * PANEL_LEVER_MAX, jCap) > bc.impulse
          ) {
            let x = b.cx,
              y = b.cy,
              z = b.cz;
            for (let i = 0; i < m.numContacts(); i++) {
              const pt = flipped ? m.localContactPoint2(i) : m.localContactPoint1(i);
              if (!pt) continue;
              const share = m.contactImpulse(i) / j;
              x += pt.x * share;
              y += pt.y * share;
              z += pt.z * share;
            }
            const jPanel = Math.min(j * this.panelLever(x, y, z, out.x, out.y, out.z), jCap);
            if (jPanel > bc.impulse) {
              bc.point.x = x;
              bc.point.y = y;
              bc.point.z = z;
              this.corners.unbend(k, bc.point);
              bc.inward.x = -out.x;
              bc.inward.y = -out.y;
              bc.inward.z = -out.z;
              bc.impulse = jPanel;
              bc.box = k;
              bc.rub = slide;
              panelObstacle = other;
              panelCap = peer ? jCap : Infinity;
            }
          }
          if (j > biggest) {
            biggest = j;
            surface = this.physics.surfaceOfCollider(other, p.x, p.z);
          }
        });
      });
    }
    // A post wedged between a tyre and its guard loads the guard too.
    // Require the same object to be pressing on the adjacent panel and
    // the upper half of the tyre. Ignore the weight carried by the tread.
    if (panelObstacle) {
      const obstacle = panelObstacle;
      this.tuning.wheels.forEach((w, i) => {
        if (Math.abs(bc.point.x - w.x) > 0.4 || Math.abs(bc.point.z - w.z) > 0.6) return;
        const tyre = own[this.tuning.bodyBoxes.length + i];
        world.contactPair(tyre, obstacle, (m, flipped) => {
          if (!m.numSolverContacts() || !m.numContacts()) return;
          const out = flipped ? m.localNormal2() : m.localNormal1();
          const lateral = Math.hypot(out.x, out.z);
          if (out.y < 0 || lateral < 0.6) return;
          const push = Math.min(
            panelCap,
            m.contactImpulse(0) *
              lateral *
              this.panelLever(w.x, bc.point.y, w.z, out.x / lateral, 0, out.z / lateral),
          );
          if (push <= bc.impulse) return;
          bc.impulse = push;
          bc.point.x = w.x;
          bc.inward.x = -out.x / lateral;
          bc.inward.y = 0;
          bc.inward.z = -out.z / lateral;
        });
      });
    }
    // The other truck can meet a tyre first.
    if (this.softBodies.size)
      for (let k = this.tuning.bodyBoxes.length; k < own.length; k++)
        world.contactPairsWith(own[k], (other) => {
          const body = other.parent();
          if (!body || !this.softBodies.has(body.handle)) return;
          world.contactPair(own[k], other, (m) => {
            if (m.numSolverContacts() > 0) met = Math.max(met, this.meetPeer(m.normal(), body));
          });
        });
    this.peerMet = Math.max(met, this.peerMet - PEER_FADE * dt);
    bc.force = impulse / dt;
    bc.slide = impulse > 0 ? slideSum / impulse : 0;
    bc.surface = surface;
    // Another driver's truck pressing on this one is not a knock on the sump.
    bc.knock = !wasTouching && blow > this.tuning.bodyKnockImpulse ? blow : 0;
  }

  /**
   * Rapier gives no force for a contact with a mesh, which is what the ground is, so rolling down a hill
   * once left no mark. Judge it by the speed the ground takes off that point of the body instead, the
   * same thing the panel lever works out from a force. This only marks and dents panels: the engine
   * and the sump are not hurt by it.
   */
  private senseGround(
    k: number,
    m: RAPIER.TempContactManifold,
    flipped: boolean,
    dt: number,
    vel: Vec3,
    ang: Vec3,
    com: Vec3,
  ): void {
    const b = this.tuning.bodyBoxes[k];
    if (!b.panel && b.cy + b.hy <= 0.13) return;
    const count = m.numContacts();
    if (!count) return;
    const out = flipped ? m.localNormal2() : m.localNormal1();
    if (out.y <= -0.65) return;
    let near = Infinity;
    for (let i = 0; i < count; i++) near = Math.min(near, m.contactDist(i));
    let x = 0,
      y = 0,
      z = 0,
      touching = 0;
    for (let i = 0; i < count; i++) {
      if (m.contactDist(i) > near + 0.01) continue;
      const p = flipped ? m.localContactPoint2(i) : m.localContactPoint1(i);
      if (!p) continue;
      x += p.x;
      y += p.y;
      z += p.z;
      touching++;
    }
    if (!touching) return;
    x = b.cx + x / touching;
    y = b.cy + y / touching;
    z = b.cz + z / touching;
    const q = this.body.rotation(),
      t = this.body.translation(),
      at = rotate(q, x, y, z),
      n = rotate(q, out.x, out.y, out.z);
    const rx = at.x + t.x - com.x,
      ry = at.y + t.y - com.y,
      rz = at.z + t.z - com.z;
    /** Speed of this point into the ground, and along it. */
    const towards = (v: Vec3, a: Vec3) =>
      (v.x + a.y * rz - a.z * ry) * n.x +
      (v.y + a.z * rx - a.x * rz) * n.y +
      (v.z + a.x * ry - a.y * rx) * n.z;
    const before = towards(this.lastVel, this.lastAng);
    // Close by is not touching, unless it would have got there in this step.
    if (near > Math.max(0, before) * dt + 0.005) return;
    const after = towards(vel, ang);
    const blow = before - after;
    const bc = this.bodyContact;
    const impulse = Math.max(blow, 0.02) * this.mass;
    if (impulse <= bc.impulse) return;
    const sx = vel.x + ang.y * rz - ang.z * ry - n.x * after,
      sy = vel.y + ang.z * rx - ang.x * rz - n.y * after,
      sz = vel.z + ang.x * ry - ang.y * rx - n.z * after;
    bc.point.x = x;
    bc.point.y = y;
    bc.point.z = z;
    this.corners.unbend(k, bc.point);
    bc.inward.x = -out.x;
    bc.inward.y = -out.y;
    bc.inward.z = -out.z;
    bc.impulse = impulse;
    bc.box = k;
    bc.rub = Math.hypot(sx, sy, sz);
  }

  /**
   * Note a contact with another driver's truck, and give how fast (m/s) the two met: this truck's
   * speed before the step against the other's along its path. A crash is judged on this, not on the shove.
   */
  private meetPeer(n: Vec3, other: RAPIER.RigidBody): number {
    const bc = this.bodyContact;
    const pv = other.linvel();
    const closing =
      (this.lastVel.x - pv.x) * n.x + (this.lastVel.y - pv.y) * n.y + (this.lastVel.z - pv.z) * n.z;
    const speed = Math.abs(closing);
    bc.peer = true;
    if (this.freshCrash(speed) && speed > bc.peerClosing) {
      bc.peerClosing = speed;
      const k = closing > 0 ? -1 : 1;
      bc.peerPush.x = n.x * k;
      bc.peerPush.y = n.y * k;
      bc.peerPush.z = n.z * k;
    }
    return speed;
  }

  /**
   * The shove from another truck is spread over many steps, but it is one crash: it counts when they
   * meet, and again only if they meet harder.
   */
  private freshCrash(speed: number): boolean {
    return speed > this.peerMet + PEER_HARDER;
  }

  /**
   * The hardest blow (N·s) this contact can be, from the speed the two met at. Wedged between two
   * rocks, each side pushes back many times harder than the truck arrived. That is a squeeze, not a hit.
   */
  private mostBlow(n: Vec3, at: Vec3, com: Vec3, other: RAPIER.Collider): number {
    const { lastVel: v, lastAng: a } = this;
    const x = at.x - com.x,
      y = at.y - com.y,
      z = at.z - com.z;
    const o = other.parent()?.linvel() ?? { x: 0, y: 0, z: 0 };
    const closing =
      (v.x + a.y * z - a.z * y - o.x) * n.x +
      (v.y + a.z * x - a.x * z - o.y) * n.y +
      (v.z + a.x * y - a.y * x - o.z) * n.z;
    return (Math.abs(closing) + SQUEEZE) * this.mass;
  }

  /**
   * How much harder a blow lands on a body panel than its impulse alone says: the speed it
   * knocks off that point of the body (spin included) over the speed it knocks off the whole
   * body. 1 through the centre of mass; 2 to 3 on a roof rail or door top landing in a roll or
   * a tip-over, where the body is mostly turning. Point and outward normal in the car's frame.
   */
  private panelLever(px: number, py: number, pz: number, nx: number, ny: number, nz: number): number {
    const t = this.tuning;
    const rx = px - t.com.x,
      ry = py - t.com.y,
      rz = pz - t.com.z;
    const cx = ry * nz - rz * ny,
      cy = rz * nx - rx * nz,
      cz = rx * ny - ry * nx;
    const lever = 1 + t.mass * ((cx * cx) / t.inertia.x + (cy * cy) / t.inertia.y + (cz * cz) / t.inertia.z);
    return Math.min(PANEL_LEVER_MAX, lever);
  }

  /**
   * No drive turns wheel `k`: its shaft is broken, or the other one on its axle is and the open
   * diff spends the drive spinning that.
   */
  private driveLost(k: number): boolean {
    const locked = this.differentials[this.tuning.wheels[k].front ? 'front' : 'rear'];
    return this.brokenDrive[k] || (!locked && this.brokenDrive[k ^ 1]);
  }

  /** Read back wheel state after the physics step. */
  postStep(dt: number): void {
    const c = this.controller;
    const vel = this.body.linvel();
    const ang = this.body.angvel();
    const com = this.body.worldCom();
    const q = this.body.rotation();
    const right = rotate(q, 1, 0, 0, this.tmpRight);
    const up = rotate(q, 0, 1, 0, this.tmpUp);
    const pos = this.body.translation();
    this.headway += (this.speed - this.headway) * Math.min(1, dt / HEADWAY_TIME);
    // Neither rocking on the spot nor the moment a rolling truck turns back counts as headway.
    const pace = Math.min(Math.abs(this.headway), Math.abs(this.speed));
    // How far the drawn wheel may move over the ground this step (m).
    const most =
      this.shownStale || pace >= SHOWN_SPEED
        ? Infinity
        : ((DRAWN_SPEED + DRAWN_ROLLING * pace) * dt) / (1 - (pace / SHOWN_SPEED) ** 2);
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const wasContact = w.contact;
      w.contact = c.wheelIsInContact(i);
      const susp = c.wheelSuspensionLength(i) ?? w.suspension;
      w.compression = (w.suspension - susp) / dt;
      w.suspension = susp;
      // Resting on a rock, though it carries nothing there (see `WheelContacts.touch`).
      const stop = this.tuning.suspensionRestLength - this.tuning.suspensionTravel;
      const seen = Math.min(susp, Math.max(stop, this.wheelContacts.touch[i]));
      const away = seen - w.shown;
      let shown = seen;
      if (this.shownStale || Math.abs(this.speed) >= SHOWN_SPEED || Math.abs(away) <= SHOWN_JUMP)
        this.shownAway[i] = 0;
      else {
        const side = Math.sign(away);
        this.shownAway[i] = this.shownSide[i] === side ? this.shownAway[i] + 1 : 1;
        this.shownSide[i] = side;
        if (this.shownAway[i] < SHOWN_HOLD) shown = w.shown;
        else this.shownAway[i] = 0;
      }
      const knock = this.shownStale ? 0 : (w.shown - shown) / dt;
      w.shown = shown;
      // The body is free to move over a wheel that stays put, and to carry a hanging wheel with it.
      const hub = this.tuning.wheels[i];
      const m = rotate(q, hub.x, hub.y, hub.z);
      const last = this.mounts[i];
      const rose =
        (pos.x + m.x - last.x) * up.x + (pos.y + m.y - last.y) * up.y + (pos.z + m.z - last.z) * up.z;
      last.x = pos.x + m.x;
      last.y = pos.y + m.y;
      last.z = pos.z + m.z;
      const low = w.drawn + Math.min(0, rose) - most;
      const high = w.drawn + Math.max(0, rose) + most;
      const drawn = Math.max(low, Math.min(high, shown));
      w.prevDrawn = this.shownStale ? drawn : w.drawn;
      w.drawn = drawn;
      this.wheelImpacts[i] = 0;
      this.impactCooldown[i] = Math.max(0, this.impactCooldown[i] - dt);
      if (w.contact && knock > this.tuning.wheelImpactSpeed && this.impactCooldown[i] === 0) {
        this.wheelImpacts[i] = knock;
        this.impactCooldown[i] = 0.12;
      }
      const hit = w.contact && (!wasContact || w.compression > this.tuning.wheelImpactSpeed);
      this.wheelLandings[i] = hit ? Math.max(0, this.cornerFall[i]) : 0;
      // The corner's velocity now (body velocity plus spin about the centre of mass).
      const hp = this.tuning.wheels[i];
      const k = rotate(q, hp.x, hp.y, hp.z);
      const kx = pos.x + k.x - com.x,
        ky = pos.y + k.y - com.y,
        kz = pos.z + k.z - com.z;
      this.cornerFall[i] = -(
        (vel.x + ang.y * kz - ang.z * ky) * up.x +
        (vel.y + ang.z * kx - ang.x * kz) * up.y +
        (vel.z + ang.x * ky - ang.y * kx) * up.z
      );
      const rotation = c.wheelRotation(i) ?? this.rawWheelRotation[i];
      // The controller reports rolling distance even in a skid. Keep tracking its angle
      // while the tyre is locked so it starts rolling again without a jump.
      const rolling = rotation - this.rawWheelRotation[i];
      // Include powered spin in the angle shared with other drivers, once per
      // physics step. A locked tyre cannot spin even with the throttle down.
      const powered = this.throttle > 0 && !this.driveLost(i) && !(this.handbrake && !hp.front);
      const slip = this.drivetrain.wheelSlip / this.tuning.wheelRadius;
      const rate =
        hp.front && !frontDriven(this.tuning, this.transfer)
          ? 0
          : Math.max(
              slip,
              w.spin *
                25 *
                smoothstep(
                  1.5,
                  4.2,
                  this.transfer.mode === '2H' ? Math.hypot(vel.x, vel.z) : Math.abs(this.speed),
                ),
            );
      const gearSign = this.drivetrain.gear < 0 ? -1 : 1;
      let extra = powered ? rate * dt * gearSign : 0;
      // Slipping back in crawl control, driven tyres keep turning at the crawl speed.
      if (
        powered &&
        this.precisionCrawl &&
        this.speed * gearSign < 0 &&
        (!hp.front || frontDriven(this.tuning, this.transfer))
      )
        extra =
          smoothstep(0.8, 0.95, this.driveUse) *
          ((this.crawlTarget * dt * gearSign) / this.tuning.wheelRadius - rolling);
      // The handbrake holds a rear wheel still even while it is off the ground.
      const held = w.skid > 0 || this.brakeLocked[i] || (this.handbrake && !hp.front);
      this.wheelRotationDelta[i] = held ? 0 : rolling + extra;
      w.turnRate = dt > 0 ? this.wheelRotationDelta[i] / dt : 0;
      w.treadSlip = dt > 0 && !held ? (extra * this.tuning.wheelRadius) / dt : 0;
      this.rawWheelRotation[i] = rotation;
      w.rotation += this.wheelRotationDelta[i];
      w.load = w.contact ? Math.min(this.tuning.maxSuspensionForce, c.wheelSuspensionForce(i) ?? 0) : 0;
      const cp = c.wheelContactPoint(i);
      if (cp) {
        w.contactPoint.x = cp.x;
        w.contactPoint.y = cp.y;
        w.contactPoint.z = cp.z;
      }
      const ground = w.contact ? c.wheelGroundObject(i) : null;
      this.groundHandle[i] = ground ? ground.handle : -1;
      if (w.contact) {
        w.surface = this.physics.surfaceOfCollider(ground, w.contactPoint.x, w.contactPoint.z);
        // Velocity of the chassis at the contact point, sideways component.
        const rx = w.contactPoint.x - com.x;
        const ry = w.contactPoint.y - com.y;
        const rz = w.contactPoint.z - com.z;
        const px = vel.x + ang.y * rz - ang.z * ry;
        const py = vel.y + ang.z * rx - ang.x * rz;
        const pz = vel.z + ang.x * ry - ang.y * rx;
        w.slide = Math.abs(px * right.x + py * right.y + pz * right.z);
      } else w.slide = 0;
      const ws = this.physics.ground.waterSurfaceAt(w.contactPoint.x, w.contactPoint.z);
      w.water = ws === null ? 0 : Math.max(0, ws + this.env.waterLevelOffset - w.contactPoint.y);
      const hole = w.contact ? (this.physics.ground.holeAt?.(w.contactPoint.x, w.contactPoint.z) ?? 0) : 0;
      // How squarely the tyre meets the hole's far edge varies.
      this.wheelStrikes[i] =
        hole > 0 && !this.inHole[i] ? Math.abs(this.speed) * hole * (0.75 + 0.5 * this.rand()) : 0;
      this.inHole[i] = hole > 0;
    }
    this.shownStale = false;
    // Locked wheels share angular travel, including a tyre hanging in the air. A broken shaft
    // leaves its wheel turning on its own.
    for (const [i, j] of [
      [0, 1],
      [2, 3],
    ]) {
      if (!this.differentials[this.tuning.wheels[i].front ? 'front' : 'rear']) continue;
      if (this.brokenDrive[i] || this.brokenDrive[j]) continue;
      const a = this.wheels[i],
        b = this.wheels[j];
      const load = a.load + b.load;
      const delta =
        load > 0
          ? (this.wheelRotationDelta[i] * a.load + this.wheelRotationDelta[j] * b.load) / load
          : (this.wheelRotationDelta[i] + this.wheelRotationDelta[j]) / 2;
      a.rotation += delta - this.wheelRotationDelta[i];
      b.rotation += delta - this.wheelRotationDelta[j];
      a.turnRate = b.turnRate = dt > 0 ? delta / dt : 0;
    }
    this.senseBodyContact(dt, vel, ang, com);
    if (this.bodyContact.peer) this.softenPeerPush(vel, ang);
    const hx = vel.x - this.lastVel.x,
      hz = vel.z - this.lastVel.z;
    if (
      Math.hypot(hx, hz) > crashTuning.minDeltaV &&
      Math.hypot(this.lastVel.x, this.lastVel.z) > crashTuning.minDeltaV &&
      hx * this.lastVel.x + hz * this.lastVel.z < 0
    ) {
      // Crumple: a hard stop against something. What the contact solver hands back
      // sideways or in reverse is mostly absorbed.
      const k = crashTuning.keepSpeed;
      this.body.setLinvel({ x: vel.x * k, y: Math.min(vel.y, vel.y * k), z: vel.z * k }, true);
      const s = crashTuning.keepSpin;
      this.body.setAngvel({ x: ang.x * s, y: ang.y * s, z: ang.z * s }, true);
      this.speed *= k;
    }
    // Impact detection: sudden change in velocity, including what a crumple absorbed.
    const after = this.body.linvel();
    const dvx = after.x - this.lastVel.x;
    const dvy = after.y - this.lastVel.y;
    const dvz = after.z - this.lastVel.z;
    const dv = Math.sqrt(dvx * dvx + dvy * dvy + dvz * dvz);
    // Ignore gravity's own contribution.
    this.lastImpact = Math.max(0, dv - 9.81 * dt * 1.5);
    if (dv > 1e-6) {
      this.lastImpactDir.x = dvx / dv;
      this.lastImpactDir.y = dvy / dv;
      this.lastImpactDir.z = dvz / dv;
    }
    // Meeting another driver's truck: the impact is the speed the two met at.
    const bc = this.bodyContact;
    if (bc.peer && bc.peerClosing > this.lastImpact) {
      this.lastImpact = bc.peerClosing;
      this.lastImpactDir.x = bc.peerPush.x;
      this.lastImpactDir.y = bc.peerPush.y;
      this.lastImpactDir.z = bc.peerPush.z;
    }
    // Sideways part of the change in horizontal velocity: how hard the path bends.
    const flat = Math.hypot(after.x, after.z);
    const bend = flat > 0.5 && dt > 0 ? Math.abs(dvx * after.z - dvz * after.x) / (flat * dt) : 0;
    this.cornering += (Math.min(bend, 30) - this.cornering) * Math.min(1, dt / 0.2);
    this.lastVel.x = after.x;
    this.lastVel.y = after.y;
    this.lastVel.z = after.z;
    const spin = this.body.angvel();
    this.lastAng.x = spin.x;
    this.lastAng.y = spin.y;
    this.lastAng.z = spin.z;
  }

  /**
   * Another driver's truck is a body that follows the network, not a mass the contact
   * solver can move, so it can shove this truck out at many times the closing speed.
   * Keep at most `peerDeltaV` of this step's change in speed and `peerDeltaSpin` of its
   * change in spin: a bump stays a bump and doesn't roll the truck or wreck its engine.
   */
  private softenPeerPush(vel: Vec3, ang: Vec3): void {
    const limit = (now: Vec3, before: Vec3, max: number) => {
      const dx = now.x - before.x,
        dy = now.y - before.y,
        dz = now.z - before.z;
      const d = Math.hypot(dx, dy, dz);
      if (d <= max) return false;
      const k = max / d;
      now.x = before.x + dx * k;
      now.y = before.y + dy * k;
      now.z = before.z + dz * k;
      return true;
    };
    if (limit(vel, this.lastVel, crashTuning.peerDeltaV)) this.body.setLinvel(vel, true);
    if (limit(ang, this.lastAng, crashTuning.peerDeltaSpin)) this.body.setAngvel(ang, true);
  }
}

/** Health of the front suspension corner (or tyre) on one side (+1 right, -1 left). */
function frontHealth(t: VehicleTuning, suspension: readonly number[], side: 1 | -1): number {
  const i = t.wheels.findIndex((w) => w.front && Math.sign(w.x) === side);
  return i < 0 ? 1 : suspension[i];
}
