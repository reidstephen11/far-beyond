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
   * Automatic-mode shift memory. Manual modes leave these alone: the player holds the gear.
   * Filtered pedal used for the shift maps, so a flicker of throttle cannot move the lines.
   */
  shiftThrottle: number;
  /** Pedal from the previous step, for lift-off and kickdown stabs. */
  lastThrottle: number;
  /** Seconds left before another automatic shift is allowed. */
  shiftHold: number;
  /** Seconds the current upshift or downshift request has been true. */
  shiftPending: number;
  /** Seconds left in which a quick lift must not cause an upshift. */
  liftInhibit: number;
  /** Seconds left on a kickdown (floored pedal or a deliberate stab). */
  kickdownHold: number;
  /** Last automatic shift: 1 up, -1 down, 0 none. Opposite shifts wait longer. */
  lastShiftDir: number;
  /** Seconds left in which the opposite automatic shift is blocked. */
  reverseHold: number;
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
    shiftThrottle: 0,
    lastThrottle: 0,
    shiftHold: 0,
    shiftPending: 0,
    liftInhibit: 0,
    kickdownHold: 0,
    lastShiftDir: 0,
    reverseHold: 0,
  };
}

/** Pedal at or above this is a kickdown, as is a fast stab past `KICKDOWN_STAB`. */
const KICKDOWN_PEDAL = 0.96;
const KICKDOWN_STAB = 0.72;
/** Throttle units per second that count as a stab or a lift, not a squeeze. */
const KICKDOWN_RATE = 2.6;
const LIFT_RATE = -1.4;
/** How long a shift request must stay true, unless the revs are already well past the line. */
const SHIFT_CONFIRM = 0.12;
/** Extra wait after a shift before the opposite change, so the box cannot hunt. */
const OPPOSITE_HOLD = 0.9;
const SAME_DIR_HOLD = 0.1;

function follow(current: number, target: number, dt: number, tau: number): number {
  return current + (target - current) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));
}

function mix(light: number, full: number, load: number): number {
  return light + (full - light) * Math.min(1, Math.max(0, load));
}

/**
 * Choose the next automatic gear from road speed and a filtered pedal.
 * Instant throttle used to slide the upshift and downshift lines across each other,
 * so modulating the pedal in a technical section hunted between gears.
 */
function updateAutomaticShift(
  t: VehicleTuning,
  s: DrivetrainState,
  throttle: number,
  speed: number,
  dt: number,
): void {
  const g = t.gearbox;
  const range = t.ranges[s.range];
  const prevThrottle = s.lastThrottle;
  const rate = (throttle - prevThrottle) / Math.max(dt, 1e-4);
  s.lastThrottle = throttle;

  // Follow a squeeze quickly and a lift slowly: a real TCU does not treat every
  // pedal flicker as a new load. Kickdown still sees the raw pedal.
  const tau = throttle >= s.shiftThrottle ? 0.1 : 0.7;
  s.shiftThrottle = follow(s.shiftThrottle, throttle, dt, tau);

  if (rate <= LIFT_RATE || (throttle < 0.08 && s.shiftThrottle > 0.18)) s.liftInhibit = 0.75;
  else s.liftInhibit = Math.max(0, s.liftInhibit - dt);

  // A launch from rest is not a kickdown stab; the pedal was already partly open.
  const stab = prevThrottle > 0.18 && throttle >= KICKDOWN_STAB && rate >= KICKDOWN_RATE;
  if (throttle >= KICKDOWN_PEDAL || stab) s.kickdownHold = 0.85;
  else s.kickdownHold = Math.max(0, s.kickdownHold - dt);

  s.shiftHold = Math.max(0, s.shiftHold - dt);
  s.reverseHold = Math.max(0, s.reverseHold - dt);
  if (s.shiftTimer > 0 || s.gear < 0) {
    s.shiftPending = 0;
    return;
  }

  const kickdown = s.kickdownHold > 0;
  // Closed throttle uses the light-pedal map so a lift still downshifts as the car slows.
  const mapLoad = kickdown ? 1 : throttle < 0.08 ? 0 : s.shiftThrottle;
  const rpmNow = coupledRpm(t, speed, s.gear, s.range);
  const requestedUp = mix(g.upshiftRpm.light, g.upshiftRpm.full, mapLoad);
  // The FJ40's full-throttle 1–2 shift would be at 25.9 km/h, beyond its
  // 25 km/h low-range governor. Leave room to shift before power tapers.
  // Use the same limit for the kickdown check so it won't hunt on a grade.
  let up =
    s.range === 'low'
      ? Math.min(requestedUp, coupledRpm(t, (range.topSpeedKmh * 0.8) / 3.6, 0, s.range))
      : requestedUp;
  // Low range holds a lower gear while crawling, the way a 4x4 automatic does in 4L.
  // Full throttle still reaches the usual shift so the governor test can see second.
  if (s.range === 'low' && !kickdown) {
    const crawl = t.crawling.forwardKmh / 3.6;
    if (Math.abs(speed) < crawl + 1.2 && s.shiftThrottle < 0.82) up *= 1.35;
    else up *= 1 + 0.16 * (1 - s.shiftThrottle);
  }

  // Part throttle stays near the light-pedal downshift line. Only a kickdown uses
  // the full-throttle line, so 60% pedal cannot pull a lower gear at crawl speed.
  const downLoad = kickdown ? 1 : throttle < 0.08 ? 0 : Math.min(s.shiftThrottle, 0.7) * 0.32;
  let down = mix(g.downshiftRpm.light, g.downshiftRpm.full, downLoad);

  let want: 1 | -1 | 0 = 0;
  // Coasting, or lifting off, holds the gear and keeps the engine braking.
  const canUp = s.gear < g.ratios.length - 1 && throttle > 0.05 && s.liftInhibit <= 0 && rpmNow > up;
  if (canUp) want = 1;
  else if (s.gear > 0) {
    const rpmLower = coupledRpm(t, speed, s.gear - 1, s.range);
    // Keep a gap under the upshift that put us here, even if a vehicle's maps sit close.
    // Coasting keeps the light-pedal downshift so the engine stays near idle.
    // Under power, keep a gap below the upshift that selected this gear.
    if (throttle >= 0.08) {
      const lowerUp = mix(g.upshiftRpm.light, g.upshiftRpm.full, mapLoad);
      const ratioDrop = g.ratios[s.gear - 1]! / g.ratios[s.gear]!;
      down = Math.min(down, (lowerUp / ratioDrop) * 0.86);
    }
    // Don't drop into a gear that would immediately upshift again at this load.
    if (rpmNow < down && rpmLower < up * 0.92) want = -1;
  }

  if (want === 0) {
    s.shiftPending = 0;
    return;
  }

  const lugging = want < 0 && rpmNow < g.downshiftRpm.light * 0.78;
  const coasting = throttle < 0.08;
  const opposite = s.lastShiftDir !== 0 && want !== s.lastShiftDir;
  // A floored pedal may still kick down; a squeeze to 60% may not undo the last shift.
  // Closed throttle still downshifts as the car slows, including just after an upshift.
  if (s.shiftHold > 0 && !lugging && !coasting) {
    s.shiftPending = 0;
    return;
  }
  if (opposite && s.reverseHold > 0 && !lugging && !coasting && !(want < 0 && kickdown)) {
    s.shiftPending = 0;
    return;
  }

  s.shiftPending += dt;
  const wellPast = want > 0 ? rpmNow > up * 1.08 : rpmNow < down * 0.9;
  // Upshifts stay prompt so a launch still climbs the box. Downshifts wait a
  // moment unless the car is coasting or the revs are already well through the line.
  if (want < 0 && !coasting && s.shiftPending < SHIFT_CONFIRM && !wellPast) return;

  s.gear += want;
  s.shiftTimer = g.shiftTime;
  s.shiftPending = 0;
  s.lastShiftDir = want;
  s.shiftHold = SAME_DIR_HOLD;
  s.reverseHold = OPPOSITE_HOLD;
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
  if (s.shiftTimer > 0) s.shiftTimer -= dt;
  updateAutomaticShift(t, s, throttle, req.speed, dt);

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
