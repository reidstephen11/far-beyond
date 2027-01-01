import type { VehicleTuning } from '../../data/vehicle';

export type Range = 'high' | 'low';

/**
 * The gearbox mode the sim drives: 'automatic' shifts itself (every vehicle, through its
 * converter); 'manual' holds the gear the player picks with the clutch worked for them;
 * 'clutch' adds a clutch pedal, and the engine can stall. 'clutch' is not offered in
 * Settings (a controller button made a poor clutch). It remains internal to the sim and
 * its tests; the owner has ruled out wheel/pedal support and restoring this option.
 */
export type GearboxMode = 'automatic' | 'manual' | 'clutch';

export const GEARBOX_MODES: readonly GearboxMode[] = ['automatic', 'manual', 'clutch'];

export function isGearboxMode(x: unknown): x is GearboxMode {
  return typeof x === 'string' && (GEARBOX_MODES as readonly string[]).includes(x);
}

/** The gearbox choices Settings offers (controller only). */
export type GearboxSetting = 'automatic' | 'manual';

export const GEARBOX_SETTINGS: readonly GearboxSetting[] = ['automatic', 'manual'];

export function isGearboxSetting(x: unknown): x is GearboxSetting {
  return typeof x === 'string' && (GEARBOX_SETTINGS as readonly string[]).includes(x);
}

/** Time a manual gear change takes (s); the drive is out while it runs. */
export const MANUAL_SHIFT_TIME = 0.35;

/** Serialisable drivetrain state. */
export interface DrivetrainState {
  range: Range;
  /** Index into gearbox ratios; -1 = reverse. */
  gear: number;
  rpm: number;
  /** Extra tyre tread speed above rolling speed, in the selected direction (m/s). */
  wheelSlip: number;
  /** 0..1, how hard the engine is working (for sound). */
  load: number;
  shiftTimer: number;
  engineRunning: boolean;
  /** Torque converter speed ratio (turbine / engine), for the HUD and debugging. */
  slip: number;
  /** Fuel the engine is burning (L/s, before any episode scaling). */
  fuelRate: number;
  /** Manual modes only: the box is in neutral (`gear` then reads 0 but nothing drives). */
  neutral: boolean;
  /** How far the clutch is engaged, 0..1 (1 in automatic mode). */
  clutch: number;
  /** True for the one step in which the engine stalled against the clutch. */
  stalled: boolean;
  /**
   * Pedal used for the automatic upshift line. It follows a stab at once and a lift
   * only slowly, so feathering the throttle does not drop the line and upshift.
   */
  upshiftPedal: number;
  /**
   * Pedal used for the automatic downshift line. It follows a lift at once and a
   * reapplication only slowly, so feathering does not raise the line and kick down.
   */
  downshiftPedal: number;
  /** Throttle on the previous automatic step, for lift and kickdown detection. */
  prevThrottle: number;
  /** Seconds left before the automatic may reverse the last shift. */
  shiftHold: number;
  /** Last automatic shift: 1 up, -1 down, 0 none. */
  lastShiftDir: number;
  /** Seconds left in which a kickdown may still drop a gear. */
  kickHold: number;
  /** Seconds left in which a throttle lift must not cause an upshift. */
  liftHold: number;
  /** Road speed on the previous automatic step, to tell a slow-down from a pedal change. */
  prevSpeed: number;
}

export interface DriveRequest {
  /** 0..1 */
  throttle: number;
  /** true to drive backwards (auto selects reverse). */
  reverse: boolean;
  /** Vehicle speed along its heading (m/s, + forward). */
  speed: number;
  /** Resistance at the driven tyres in N. Omit for wheels rolling without slip. */
  traction?: number;
  /** Multiplier from VehicleCondition (1.0 = healthy). */
  enginePower: number;
  /** The gearbox setting (default 'automatic'). */
  mode?: GearboxMode;
  /** 'clutch' mode: the clutch pedal, 0 (out, engaged) .. 1 (pressed, free). */
  clutchPedal?: number;
  /** Work the clutch for the player even in 'clutch' mode (precision crawl). */
  autoClutch?: boolean;
  /**
   * Forward axis world-up component: positive climbing, negative descending.
   * The automatic holds a lower gear on a climb.
   */
  grade?: number;
  /** Precision crawl: stay in a low gear and let the converter slip. */
  crawl?: boolean;
}

export function createDrivetrainState(): DrivetrainState {
  return {
    range: 'high',
    gear: 0,
    rpm: 800,
    wheelSlip: 0,
    load: 0,
    shiftTimer: 0,
    engineRunning: true,
    slip: 0,
    fuelRate: 0,
    neutral: false,
    clutch: 1,
    stalled: false,
    upshiftPedal: 0,
    downshiftPedal: 0,
    prevThrottle: 0,
    shiftHold: 0,
    lastShiftDir: 0,
    kickHold: 0,
    liftHold: 0,
    prevSpeed: 0,
  };
}

/** Full-throttle engine torque (Nm) at an rpm. */
export function engineTorque(t: VehicleTuning, rpm: number): number {
  const c = t.engine.torqueCurve;
  if (rpm <= c[0][0]) return c[0][1];
  for (let i = 0; i < c.length - 1; i++) {
    if (rpm <= c[i + 1][0]) {
      const f = (rpm - c[i][0]) / (c[i + 1][0] - c[i][0]);
      return c[i][1] + (c[i + 1][1] - c[i][1]) * f;
    }
  }
  return c[c.length - 1][1];
}

/**
 * Combustion torque (Nm) at an rpm and throttle, before friction. Part throttle limits
 * the air the engine can draw per second, so torque falls as the revs rise: each
 * throttle position settles at a speed instead of always reaching the top.
 */
export function combustionTorque(t: VehicleTuning, rpm: number, throttle: number): number {
  const E = t.engine;
  const air = E.idleAir + (1 - E.idleAir) * Math.pow(Math.min(1, Math.max(0, throttle)), E.throttleCurve);
  const wideOpen = engineTorque(t, rpm) + frictionTorque(t, rpm, 1);
  // Above `topEnd.fromRpm` the engine draws more air, up to its rev limit (v2.29).
  const top = E.topEnd;
  const breath = top
    ? 1 + top.air * Math.min(1, Math.max(0, (rpm - top.fromRpm) / (E.redlineRpm - top.fromRpm)))
    : 1;
  return Math.min(wideOpen, (air * E.airflow * breath) / Math.max(E.idleRpm * 0.5, rpm));
}

/** Engine friction and pumping losses (Nm); pumping is highest with the throttle closed. */
export function frictionTorque(t: VehicleTuning, rpm: number, throttle: number): number {
  const f = t.engine.friction;
  const n = Math.max(0, rpm);
  return f.base + f.perRpm * n + f.pumpingPerRpm * n * (1 - Math.min(1, Math.max(0, throttle)));
}

/** Total ratio engine → wheel for a gear and range. */
export function totalRatio(t: VehicleTuning, gear: number, range: Range): number {
  const g = gear < 0 ? t.gearbox.reverse : t.gearbox.ratios[gear];
  return g * t.gearbox.finalDrive * t.ranges[range].ratio;
}

/** Engine rpm the wheels would turn it at in this gear. */
export function coupledRpm(t: VehicleTuning, speed: number, gear: number, range: Range): number {
  const wheelRad = Math.abs(speed) / t.wheelRadius;
  return (wheelRad * totalRatio(t, gear, range) * 60) / (2 * Math.PI);
}

/**
 * Torque converter: pump torque (Nm, + engine drives the wheels) and torque on the
 * turbine. Below the coupling point the turbine sees up to `stallRatio` × the pump
 * torque; when the wheels drive the engine (overrun) it is a plain fluid coupling.
 */
export function converterTorque(
  t: VehicleTuning,
  engineRpm: number,
  turbineRpm: number,
): { pump: number; turbine: number } {
  const C = t.converter;
  const k = 1 / (C.capacity * C.capacity);
  const ne = Math.max(0, engineRpm);
  // A turbine driven backwards (rolling back in gear) loads the pump harder.
  const pump = k * (ne * ne - Math.sign(turbineRpm) * turbineRpm * turbineRpm);
  const sr = ne > 1 ? Math.max(0, turbineRpm) / ne : 1;
  const ratio =
    pump > 0 && sr < C.couplingPoint ? C.stallRatio - (C.stallRatio - 1) * (sr / C.couplingPoint) : 1;
  return { pump, turbine: pump * ratio };
}

/** Torque the clutch passes fully engaged (Nm). */
export function clutchTorque(t: VehicleTuning): number {
  return t.gearbox.clutchTorque ?? 1.8 * Math.max(...t.engine.torqueCurve.map((p) => p[1]));
}

/**
 * One step along the sequential gate: R ← N ← 1 ← 2 … (dir -1 goes down, +1 up).
 * Returns false at either end. Starts the shift timer.
 */
export function shiftGear(t: VehicleTuning, s: DrivetrainState, dir: 1 | -1): boolean {
  const top = t.gearbox.ratios.length - 1;
  if (dir > 0) {
    if (s.gear < 0) {
      s.gear = 0;
      s.neutral = true;
    } else if (s.neutral) s.neutral = false;
    else if (s.gear < top) s.gear++;
    else return false;
  } else {
    if (s.gear < 0) return false;
    if (s.neutral) {
      s.neutral = false;
      s.gear = -1;
    } else if (s.gear === 0) s.neutral = true;
    else s.gear--;
  }
  s.shiftTimer = MANUAL_SHIFT_TIME;
  return true;
}

/** The gear as the HUD shows it: N, R or the number. */
export function gearLabel(s: DrivetrainState): string {
  return s.neutral ? 'N' : s.gear < 0 ? 'R' : String(s.gear + 1);
}

// Wheel rotation can outrun road speed. Work at the gearbox input so the same
// ground force loads a tall gear more heavily. A tyre that hooks up cannot
// slow below rolling speed. Keep shifts and direction checks on road speed.
function drivenWheels(t: VehicleTuning, s: DrivetrainState, req: DriveRequest, h: number) {
  const ratio = totalRatio(t, s.gear, s.range);
  const rpmPerSpeed = (ratio * 30) / (Math.PI * t.wheelRadius);
  const road = (s.gear < 0 ? -req.speed : req.speed) * rpmPerSpeed;
  const leverage = (ratio * t.gearbox.efficiency) / t.wheelRadius;
  const load =
    req.throttle > 0 && !s.neutral && s.shiftTimer <= 0 && (req.clutchPedal ?? 0) < 0.75
      ? (req.traction ?? Infinity) / leverage
      : Infinity;
  // Equivalent rotating mass of four tyres, rims and shafts at the tread.
  const mass = 0.07 * t.mass;
  const gain = (h * leverage * rpmPerSpeed) / mass;
  if (!Number.isFinite(load)) s.wheelSlip = 0;
  let rpm = road + s.wheelSlip * rpmPerSpeed;
  function advance(torque: number) {
    rpm = Math.max(road, rpm + (torque - load) * gain);
    s.wheelSlip = (rpm - road) / rpmPerSpeed;
  }
  return {
    get rpm() {
      return rpm;
    },
    converter() {
      const fixed = converterTorque(t, s.rpm, road);
      if (rpm === road && fixed.turbine <= load) return fixed;
      // Solve for the speed at the end of the step. Sampling the converter
      // at the old speed makes low range alternate between drive and braking.
      let lo = road;
      let hi = Math.max(rpm, s.rpm);
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2;
        const torque = converterTorque(t, s.rpm, mid).turbine;
        if (rpm + (torque - load) * gain > mid) lo = mid;
        else hi = mid;
      }
      rpm = lo;
      s.wheelSlip = (rpm - road) / rpmPerSpeed;
      return converterTorque(t, s.rpm, rpm);
    },
    clutch(torque: number, capacity: number, k: number) {
      // Torque that brings the two plates to the same speed this step.
      const match = (s.rpm - rpm + torque * k + load * gain) / (k + gain);
      const transmitted = Math.max(-capacity, Math.min(capacity, match));
      advance(transmitted);
      return transmitted;
    },
    spinning(capacity: number, torque: number) {
      return rpm > road || (capacity > load && (s.rpm > road || (s.rpm === road && torque > load)));
    },
  };
}

/**
 * Advance the gearbox, engine and torque converter or clutch and return the total
 * drive force at the wheels (N, + pushes forward; negative while engine braking).
 * Pure function of tuning + state + request.
 */
export function updateDrivetrain(
  t: VehicleTuning,
  s: DrivetrainState,
  req: DriveRequest,
  dt: number,
): number {
  s.stalled = false;
  if (!s.engineRunning || req.reverse !== s.gear < 0) s.wheelSlip = 0;
  const mode = req.mode ?? 'automatic';
  if (mode !== 'automatic') {
    return t.gearbox.kind === 'manual'
      ? updateClutchBox(t, s, req, mode, dt)
      : updateHeldAutomatic(t, s, req, dt);
  }
  s.neutral = false;
  s.clutch = 1;
  const g = t.gearbox;
  const E = t.engine;
  const range = t.ranges[s.range];
  let throttle = s.engineRunning ? Math.min(1, Math.max(0, req.throttle)) : 0;

  // Select direction.
  if (req.reverse && s.gear >= 0 && req.speed <= 0.5) s.gear = -1;
  if (!req.reverse && s.gear < 0 && req.speed >= -0.5) s.gear = 0;

  // Shift on road speed so wheelspin alone cannot cause an upshift.
  shiftAutomatic(t, s, req, throttle, dt);

  if (!s.engineRunning) {
    s.rpm = Math.max(0, s.rpm - 3000 * dt);
    s.load = 0;
    s.slip = 0;
    s.fuelRate = 0;
    return 0;
  }

  // Speed governor per range (SPEC §6.1 top speeds): eases the throttle off over the last 8%.
  const top = (s.gear < 0 ? range.reverseTopKmh : range.topSpeedKmh) / 3.6;
  const v = Math.abs(req.speed);
  throttle *= 1 - smooth01((v - top * 0.92) / (top * 0.08));

  // Turbine speed from the wheels; negative when rolling against the selected direction.
  const steps = 4;
  const h = dt / steps;
  const wheels = drivenWheels(t, s, req, h);
  const ratio = totalRatio(t, s.gear, s.range);
  const power = req.enginePower;
  // The idle governor opens the idle air as the revs sag (e.g. under creep load).
  const idleBoost = Math.min(1, Math.max(0, (E.idleRpm - s.rpm) / E.idleDroop));
  let out = 0;
  let combustion = 0;
  for (let i = 0; i < steps; i++) {
    const cut = s.rpm > E.redlineRpm ? 0 : 1;
    combustion = cut * power * combustionTorque(t, s.rpm, Math.max(throttle, idleBoost * E.idleGovernor));
    const tc = wheels.converter();
    const net = combustion - frictionTorque(t, s.rpm, throttle) - tc.pump;
    s.rpm = Math.max(E.idleRpm * 0.4, s.rpm + ((net / E.inertia) * h * 60) / (2 * Math.PI));
    out += tc.turbine / steps;
  }
  s.slip = s.rpm > 1 ? Math.max(0, wheels.rpm) / s.rpm : 0;
  // Separate the engine's idle allowance from work. The clutch/converter and engine
  // friction are tuned for driving feel, not a real engine's internal losses: charging
  // fuel for them directly made small engines idle on 3–5 L/h. Subtract friction and
  // the coupling's idle loss, then charge for positive engine work above that. A hard
  // pull or wheelspin still costs fuel even when the car isn't moving.
  const F = E.fuel;
  const omega = (s.rpm * 2 * Math.PI) / 60;
  const idleLoss = converterTorque(t, E.idleRpm, 0).pump * ((E.idleRpm * 2 * Math.PI) / 60);
  const work = Math.max(0, (combustion - frictionTorque(t, s.rpm, throttle)) * omega - idleLoss);
  s.fuelRate = F.idleLitresPerHour / 3600 + work / (F.efficiency * F.energyMJPerLitre * 1e6);
  let force = (out * ratio * g.efficiency) / t.wheelRadius;
  if (s.shiftTimer > 0) force *= 0.5;
  // Load: combustion beyond what just keeps the engine turning, against what it could give.
  const idle = frictionTorque(t, s.rpm, 0);
  s.load = Math.min(1, Math.max(0, (combustion - idle) / Math.max(1, engineTorque(t, s.rpm) - idle)));
  return s.gear < 0 ? -force : force;
}

/** Fuel burnt for the step: idle allowance plus positive engine work (shared by every mode). */
function fuelAndLoad(t: VehicleTuning, s: DrivetrainState, combustion: number, throttle: number): void {
  const E = t.engine;
  const F = E.fuel;
  const omega = (s.rpm * 2 * Math.PI) / 60;
  const idleLoss = converterTorque(t, E.idleRpm, 0).pump * ((E.idleRpm * 2 * Math.PI) / 60);
  const work = Math.max(0, (combustion - frictionTorque(t, s.rpm, throttle)) * omega - idleLoss);
  s.fuelRate = F.idleLitresPerHour / 3600 + work / (F.efficiency * F.energyMJPerLitre * 1e6);
  const idle = frictionTorque(t, s.rpm, 0);
  s.load = Math.min(1, Math.max(0, (combustion - idle) / Math.max(1, engineTorque(t, s.rpm) - idle)));
}

function engineStopped(s: DrivetrainState, dt: number): number {
  s.rpm = Math.max(0, s.rpm - 3000 * dt);
  s.load = 0;
  s.slip = 0;
  s.fuelRate = 0;
  return 0;
}

/** Engagement the auto-clutch aims for (manual mode, and precision crawl in either manual mode). */
function autoClutchTarget(t: VehicleTuning, s: DrivetrainState, turbine: number): number {
  const idle = t.engine.idleRpm;
  if (s.neutral || s.shiftTimer > 0) return 0;
  if (Math.abs(turbine) >= 1.3 * idle) return 1;
  return Math.min(1, Math.max(0, (s.rpm - 1.05 * idle) / idle));
}

/**
 * A manual gearbox behind a dry clutch ('manual' and 'clutch' modes). The player picks the
 * gear; reverse is a gear, so `req.reverse` is ignored. No speed governor: the redline cut
 * limits the revs. In 'clutch' mode the engine stalls if the engaged clutch drags it down.
 */
function updateClutchBox(
  t: VehicleTuning,
  s: DrivetrainState,
  req: DriveRequest,
  mode: GearboxMode,
  dt: number,
): number {
  const E = t.engine;
  const g = t.gearbox;
  if (s.shiftTimer > 0) s.shiftTimer = Math.max(0, s.shiftTimer - dt);
  const auto = mode === 'manual' || !!req.autoClutch;
  const pedalEngagement = smooth01((0.75 - (req.clutchPedal ?? 0)) / 0.5);

  if (!s.engineRunning) {
    // Left in gear with the clutch out, a dead engine still drags the wheels.
    s.clutch = s.neutral ? 0 : auto ? 1 : pedalEngagement;
    return engineStopped(s, dt);
  }

  const throttle = Math.min(1, Math.max(0, req.throttle));
  const steps = 4;
  const h = dt / steps;
  const wheels = drivenWheels(t, s, req, h);
  // Engagement: the auto-clutch rises at most 4/s; the pedal at most 2.5/s, so letting a
  // digital button go still feeds the clutch in over a moment. Both fall at once.
  let target = auto ? autoClutchTarget(t, s, wheels.rpm) : pedalEngagement;
  if (s.neutral || s.shiftTimer > 0) target = 0;
  const rise = (auto ? 4 : 2.5) * dt;
  let e = target < s.clutch ? target : Math.min(target, s.clutch + rise);

  const capacityFull = clutchTorque(t);
  const idleBoost = Math.min(1, Math.max(0, (E.idleRpm - s.rpm) / E.idleDroop));
  const k = (h * 60) / (2 * Math.PI * E.inertia);
  const floor = auto ? E.idleRpm * 0.4 : 0;
  let out = 0;
  let combustion = 0;
  for (let i = 0; i < steps; i++) {
    const cut = s.rpm > E.redlineRpm ? 0 : 1;
    combustion =
      cut * req.enginePower * combustionTorque(t, s.rpm, Math.max(throttle, idleBoost * E.idleGovernor));
    const tLock = combustion - frictionTorque(t, s.rpm, throttle);
    const capacity = capacityFull * e;
    let transmitted = 0;
    const turbine = wheels.rpm;
    if (e <= 0) s.rpm += tLock * k;
    else if (wheels.spinning(capacity, tLock)) {
      transmitted = wheels.clutch(tLock, capacity, k);
      s.rpm += (tLock - transmitted) * k;
    } else if (Math.abs(s.rpm - turbine) < 60 && Math.abs(tLock) <= capacity) {
      s.rpm = turbine;
      transmitted = tLock;
    } else {
      const dir = Math.sign(s.rpm - turbine) || 1;
      transmitted = capacity * dir;
      const next = s.rpm + (tLock - transmitted) * k;
      // Slipping plates can't overshoot each other: they meet and lock.
      s.rpm = Math.sign(next - turbine) !== dir ? turbine : next;
    }
    s.rpm = Math.max(floor, s.rpm);
    if (auto && e > 0 && s.rpm < 0.9 * E.idleRpm) e = 0;
    out += transmitted / steps;
  }
  s.clutch = e;
  s.slip = e > 0 && s.rpm > 1 ? Math.min(1, Math.max(0, wheels.rpm) / s.rpm) : 0;
  fuelAndLoad(t, s, combustion, throttle);
  if (!auto && (s.rpm < 0.35 * E.idleRpm || (e > 0.5 && s.rpm < 0.55 * E.idleRpm))) {
    s.engineRunning = false;
    s.rpm = 0;
    s.load = 0;
    s.fuelRate = 0;
    s.stalled = true;
    return 0;
  }
  const force = (out * totalRatio(t, s.gear, s.range) * g.efficiency) / t.wheelRadius;
  return s.gear < 0 ? -force : force;
}

/**
 * An automatic in a manual mode (the 40 Series): the converter as always, but the player
 * holds the gear (a 1-2-D lever) and reverse and neutral are gears. No clutch, no stall.
 */
function updateHeldAutomatic(t: VehicleTuning, s: DrivetrainState, req: DriveRequest, dt: number): number {
  const E = t.engine;
  if (s.shiftTimer > 0) s.shiftTimer = Math.max(0, s.shiftTimer - dt);
  s.clutch = s.neutral ? 0 : 1;
  if (!s.engineRunning) return engineStopped(s, dt);
  const throttle = Math.min(1, Math.max(0, req.throttle));
  const steps = 4;
  const h = dt / steps;
  const wheels = drivenWheels(t, s, req, h);
  const idleBoost = Math.min(1, Math.max(0, (E.idleRpm - s.rpm) / E.idleDroop));
  let out = 0;
  let combustion = 0;
  for (let i = 0; i < steps; i++) {
    const cut = s.rpm > E.redlineRpm ? 0 : 1;
    combustion =
      cut * req.enginePower * combustionTorque(t, s.rpm, Math.max(throttle, idleBoost * E.idleGovernor));
    const tc = s.neutral ? { pump: 0, turbine: 0 } : wheels.converter();
    const net = combustion - frictionTorque(t, s.rpm, throttle) - tc.pump;
    s.rpm = Math.max(E.idleRpm * 0.4, s.rpm + ((net / E.inertia) * h * 60) / (2 * Math.PI));
    out += tc.turbine / steps;
  }
  s.slip = s.rpm > 1 ? Math.max(0, wheels.rpm) / s.rpm : 0;
  fuelAndLoad(t, s, combustion, throttle);
  let force = (out * totalRatio(t, s.gear, s.range) * t.gearbox.efficiency) / t.wheelRadius;
  if (s.shiftTimer > 0) force *= 0.5;
  return s.gear < 0 ? -force : force;
}

/**
 * Drag on the wheels from a stalled engine (N, always >= 0): `engineBrake` per unit of the
 * total gear ratio, halved, so a dead car holds better in low range and a low gear. Running
 * engines brake through the converter or clutch. `engagement` scales it: 0 in neutral or
 * with the clutch pressed.
 */
export function engineBrakeForce(
  t: VehicleTuning,
  s: DrivetrainState,
  engagement = s.neutral ? 0 : (s.clutch ?? 1),
): number {
  return s.engineRunning ? 0 : (engagement * t.engine.engineBrake * totalRatio(t, s.gear, s.range)) / 2;
}

function smooth01(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}

/** Seconds for the automatic shift pedals to ease toward a change they should not follow at once. */
const UPSHIFT_LIFT_TAU = 1.05;
const DOWNSHIFT_APPLY_TAU = 0.5;
/** After a shift, wait this long before reversing it unless the driver kicks down or the engine is labouring. */
const SHIFT_HOLD_BASE = 0.55;
/** A quick lift inhibits the light-throttle upshift a real automatic would also delay. */
const LIFT_HOLD = 0.4;
const LIFT_DROP = 0.08;
/** Kickdown: floor it, or a fast stab past this opening. */
const KICKDOWN_PEDAL = 0.86;
const KICKDOWN_STAB_PEDAL = 0.72;
const KICKDOWN_STAB_RATE = 2.2;

function approach(current: number, target: number, dt: number, tau: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

/**
 * Choose the next automatic gear. Shift lines still move with load, but the pedal
 * that places them is filtered, a lift does not upshift, kickdown needs a real
 * stab, and a shift is held before it can reverse. Low range, crawl and a climb
 * keep a lower gear; near walking pace the converter slips in first.
 */
function shiftAutomatic(t: VehicleTuning, s: DrivetrainState, req: DriveRequest, throttle: number, dt: number) {
  const g = t.gearbox;
  const E = t.engine;
  const range = t.ranges[s.range];
  const shifting = s.shiftTimer > 0;
  if (shifting) s.shiftTimer -= dt;
  s.shiftHold = Math.max(0, s.shiftHold - dt);
  s.liftHold = Math.max(0, s.liftHold - dt);
  s.kickHold = Math.max(0, s.kickHold - dt);

  if (throttle >= s.upshiftPedal) s.upshiftPedal = throttle;
  else s.upshiftPedal = approach(s.upshiftPedal, throttle, dt, UPSHIFT_LIFT_TAU);
  if (throttle <= s.downshiftPedal) s.downshiftPedal = throttle;
  else s.downshiftPedal = approach(s.downshiftPedal, throttle, dt, DOWNSHIFT_APPLY_TAU);

  const rate = (throttle - s.prevThrottle) / Math.max(dt, 1e-4);
  if (s.prevThrottle - throttle >= LIFT_DROP) s.liftHold = Math.max(s.liftHold, LIFT_HOLD);
  // Kickdown is the pedal crossing into the floor, or a fast stab. Holding full
  // throttle after an upshift must not drop straight back into the lower gear.
  const kickdown =
    (throttle >= KICKDOWN_PEDAL && s.prevThrottle < KICKDOWN_PEDAL) ||
    (throttle >= KICKDOWN_STAB_PEDAL && rate >= KICKDOWN_STAB_RATE);
  if (kickdown) s.kickHold = Math.max(s.kickHold, 0.45);
  s.prevThrottle = throttle;
  const speedDropping = Math.abs(req.speed) < Math.abs(s.prevSpeed) - 0.015;
  s.prevSpeed = req.speed;

  if (shifting || s.gear < 0) return;

  const rpmNow = coupledRpm(t, req.speed, s.gear, s.range);
  const top = g.ratios.length - 1;
  const climb = Math.max(0, req.grade ?? 0);
  // A climb asks for the higher-load line; 20° of nose-up is a firm hold.
  const climbLoad = Math.min(1, climb / 0.34);
  const upPedal = Math.min(1, Math.max(s.upshiftPedal, s.range === 'low' ? 0.42 : 0, climbLoad * 0.7));
  const requestedUp = g.upshiftRpm.light + (g.upshiftRpm.full - g.upshiftRpm.light) * upPedal;
  // The FJ40's full-throttle 1–2 shift would be at 25.9 km/h, beyond its
  // 25 km/h low-range governor. Leave room to shift before power tapers.
  // Use the same limit for the kickdown check so it won't hunt on a grade.
  const up =
    s.range === 'low'
      ? Math.min(requestedUp, coupledRpm(t, (range.topSpeedKmh * 0.8) / 3.6, 0, s.range))
      : requestedUp;
  const floored = throttle >= KICKDOWN_PEDAL;
  // A modest reapplication (the 20–60% feathering of a technical climb) must not
  // raise the downshift line. Only a firm pedal, a kickdown, or a falling road
  // speed asks for a lower gear; otherwise the box holds until the vehicle slows.
  const powerDemand = throttle >= 0.68 || s.kickHold > 0 || floored;
  const downPedal =
    powerDemand || speedDropping ? Math.max(throttle, s.downshiftPedal) : Math.min(s.downshiftPedal, 0.22);
  const down = g.downshiftRpm.light + (g.downshiftRpm.full - g.downshiftRpm.light) * downPedal;
  const hold = Math.max(SHIFT_HOLD_BASE, g.shiftTime + 0.3);
  const labouring = rpmNow < E.idleRpm * 1.25;
  const nearRedline = rpmNow > E.redlineRpm * 0.96;
  const crawlHold = !!req.crawl && s.gear === 0 && !nearRedline;
  const coasting = throttle <= 0.05;
  const slowing = Math.abs(req.speed) < 1.4 || speedDropping;
  // Hold only against reversing the last shift. A launch may keep climbing.
  const reverseHeld = s.shiftHold > 0 && s.lastShiftDir !== 0;

  const canUp =
    s.gear < top &&
    throttle > 0.05 &&
    rpmNow > up &&
    s.liftHold <= 0 &&
    !crawlHold &&
    (!reverseHeld || s.lastShiftDir > 0 || nearRedline);
  if (canUp) {
    s.gear++;
    s.shiftTimer = g.shiftTime;
    s.shiftHold = hold;
    s.lastShiftDir = 1;
    return;
  }

  if (s.gear <= 0) return;
  const rpmLower = coupledRpm(t, req.speed, s.gear - 1, s.range);
  // Keep a gap after the matching upshift so the box cannot bounce straight back.
  const clearOfUpshift = rpmLower < up * 0.8;
  const wantsDown = rpmNow < down && clearOfUpshift;
  const mustDown = labouring && clearOfUpshift;
  // Flooring it drops a gear when the lower ratio would still sit below the
  // full-throttle upshift, which is how a torque-converter automatic kicks down.
  const wantsKick =
    s.kickHold > 0 && rpmLower < g.upshiftRpm.full * 0.98 && rpmLower < E.redlineRpm * 0.94;
  const mayReverse =
    !reverseHeld || s.lastShiftDir < 0 || s.kickHold > 0 || labouring || coasting || slowing;
  if ((wantsDown || mustDown || wantsKick) && mayReverse) {
    s.gear--;
    s.shiftTimer = g.shiftTime;
    s.shiftHold = hold;
    s.lastShiftDir = -1;
    if (wantsKick) s.kickHold = 0;
  }
}
