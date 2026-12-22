import { audioTuning } from '../data/audio';
import { burst, type NoiseBank } from './buffers';

/** Short percussive envelope on a gain param: quick rise, exponential fall. */
export function pluck(g: AudioParam, at: number, peak: number, attack: number, decay: number): void {
  g.setValueAtTime(0, at);
  g.linearRampToValueAtTime(peak, at + attack);
  g.setTargetAtTime(0, at + attack, decay / 3);
}

export function gain(ctx: BaseAudioContext, out: AudioNode, value = 0): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(out);
  return g;
}

export function filter(ctx: BaseAudioContext, type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = hz;
  f.Q.value = q;
  return f;
}

/** A low sine "thud" that drops in pitch. */
export function thud(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  hz: number,
  level: number,
  decay: number,
): void {
  const o = ctx.createOscillator();
  o.frequency.setValueAtTime(hz, at);
  o.frequency.exponentialRampToValueAtTime(hz * 0.6, at + decay);
  const g = gain(ctx, out);
  o.connect(g);
  pluck(g.gain, at, level, 0.004, decay);
  o.start(at);
  o.stop(at + decay * 2);
}

/** Suspension thump: low thud plus a short muffled knock. */
export function thump(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, level: number): void {
  const at = ctx.currentTime;
  const L = level * audioTuning.thump.gain;
  thud(ctx, out, at, 62 + Math.random() * 18, L, 0.16);
  const n = burst(ctx, noise.brown, at, 0.2);
  const f = filter(ctx, 'lowpass', 380);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  pluck(g.gain, at, L * 0.6, 0.003, 0.08);
}

/** Body hit hard enough to dent: crunch of noise, a thud and a short metallic ring. */
export function dentCrunch(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, level: number): void {
  const at = ctx.currentTime;
  const L = level * audioTuning.dent.gain;
  thud(ctx, out, at, 55, L, 0.25);
  const n = burst(ctx, noise.crunch, at, 0.35);
  const f = filter(ctx, 'bandpass', 1300, 0.8);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  pluck(g.gain, at, L * 0.9, 0.002, 0.18);
  for (const hz of [380, 517, 1240]) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = hz * (0.97 + Math.random() * 0.06);
    const og = gain(ctx, out);
    o.connect(og);
    pluck(og.gain, at, L * 0.12, 0.002, 0.45);
    o.start(at);
    o.stop(at + 0.8);
  }
}

/** Water splash when a wheel hits the creek at speed. */
export function splash(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, level: number): void {
  const at = ctx.currentTime;
  const n = burst(ctx, noise.white, at, 0.7);
  const f = filter(ctx, 'bandpass', 900, 0.6);
  f.frequency.setValueAtTime(1600, at);
  f.frequency.exponentialRampToValueAtTime(500, at + 0.5);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  pluck(g.gain, at, level * audioTuning.tyres.splashGain, 0.01, 0.5);
}

/** A tyre cut on a rock: a crack as the rock bites, then the air hissing out. */
export function puncture(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank): void {
  const at = ctx.currentTime;
  const P = audioTuning.puncture;
  const crack = burst(ctx, noise.white, at, 0.05);
  const cf = filter(ctx, 'bandpass', 1500, 0.8);
  const cg = gain(ctx, out);
  crack.connect(cf).connect(cg);
  pluck(cg.gain, at, P.crack, 0.001, 0.05);
  thud(ctx, out, at, 90, P.crack * 0.6, 0.1);
  const hiss = burst(ctx, noise.white, at + 0.04, P.hissSeconds);
  const hf = filter(ctx, 'highpass', 3000, 0.7);
  const hg = gain(ctx, out);
  hiss.connect(hf).connect(hg);
  hg.gain.setValueAtTime(P.hiss, at + 0.04);
  hg.gain.setTargetAtTime(0, at + 0.3, P.hissSeconds / 3);
}

/** Engine stall: a final shudder and clunk. */
export function stallClunk(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank): void {
  const at = ctx.currentTime + 0.28;
  const L = audioTuning.engine.stallClunkGain;
  thud(ctx, out, at, 48, L, 0.3);
  const n = burst(ctx, noise.crunch, at, 0.25);
  const f = filter(ctx, 'lowpass', 700);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  pluck(g.gain, at, L * 0.4, 0.004, 0.15);
}

/** Starter motor cranking before the engine catches. */
export function starter(ctx: BaseAudioContext, out: AudioNode): void {
  const s = audioTuning.engine.starter;
  const at = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(s.hz * 0.8, at);
  o.frequency.linearRampToValueAtTime(s.hz, at + s.seconds);
  const f = filter(ctx, 'bandpass', 650, 1.4);
  // Each compression stroke slows the starter: pulse the level.
  const pulse = ctx.createOscillator();
  pulse.type = 'square';
  pulse.frequency.value = s.pulseHz;
  const depth = ctx.createGain();
  depth.gain.value = 0.4;
  const g = gain(ctx, out);
  const amp = gain(ctx, g, 0.6);
  pulse.connect(depth).connect(amp.gain);
  o.connect(f).connect(amp);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(s.gain, at + 0.03);
  g.gain.setValueAtTime(s.gain, at + s.seconds - 0.08);
  g.gain.linearRampToValueAtTime(0, at + s.seconds);
  o.start(at);
  pulse.start(at);
  o.stop(at + s.seconds + 0.05);
  pulse.stop(at + s.seconds + 0.05);
}

/** Wooden creak of a taut cable: a stick-slip buzz through a narrow resonance. */
export function creak(ctx: BaseAudioContext, out: AudioNode, level: number): void {
  const at = ctx.currentTime;
  const dur = 0.12 + Math.random() * 0.3;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const f0 = 35 + Math.random() * 40;
  o.frequency.setValueAtTime(f0, at);
  o.frequency.linearRampToValueAtTime(f0 * (0.7 + Math.random() * 0.8), at + dur);
  const f = filter(ctx, 'bandpass', 900 + Math.random() * 900, 9);
  const g = gain(ctx, out);
  o.connect(f).connect(g);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level * audioTuning.winch.creakGain, at + dur * 0.3);
  g.gain.linearRampToValueAtTime(0, at + dur);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** Inharmonic ringing partials (a struck steel rail or panel), each a fast-decaying sine. */
export function ring(
  ctx: BaseAudioContext,
  out: AudioNode,
  at: number,
  partials: number[],
  level: number,
  decay: number,
): void {
  for (const hz of partials) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = hz * (0.97 + Math.random() * 0.06);
    const g = gain(ctx, out);
    o.connect(g);
    pluck(g.gain, at, level, 0.002, decay * (0.6 + Math.random() * 0.6));
    o.start(at);
    o.stop(at + decay * 2.5);
  }
}

/** The chassis knocks a rock: a dull thud, a gritty clack and the frame rails ringing. */
export function knock(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, level: number): void {
  const at = ctx.currentTime;
  const L = level * audioTuning.knock.gain;
  thud(ctx, out, at, 58 + Math.random() * 20, L, 0.18);
  const n = burst(ctx, noise.crunch, at, 0.15);
  const f = filter(ctx, 'bandpass', 700 + Math.random() * 500, 1.1);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  pluck(g.gain, at, L * 0.7, 0.002, 0.07);
  ring(ctx, out, at, [310, 523, 871, 1460], L * 0.07, 0.35);
}

/** A leaf spring or the body flexing: a short stick-slip squeak (or a lower creak). */
export function squeak(ctx: BaseAudioContext, out: AudioNode, level: number, low: boolean): void {
  const at = ctx.currentTime;
  const dur = low ? 0.18 + Math.random() * 0.3 : 0.06 + Math.random() * 0.16;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const f0 = (low ? 22 : 30) + Math.random() * 25;
  o.frequency.setValueAtTime(f0, at);
  o.frequency.linearRampToValueAtTime(f0 * (0.75 + Math.random() * 0.6), at + dur);
  const band = low ? 450 + Math.random() * 400 : 1700 + Math.random() * 1400;
  const f = filter(ctx, 'bandpass', band, low ? 7 : 12);
  const g = gain(ctx, out);
  o.connect(f).connect(g);
  const L = level * audioTuning.squeak.gain * (low ? 1.3 : 1);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(L, at + dur * 0.25);
  g.gain.linearRampToValueAtTime(0, at + dur);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/**
 * Handbrake: the pawl drops over one steel tooth after another as the lever is hauled up,
 * tighter and slower towards the top, then the cables pull the shoes on. Letting it off is
 * the button, the lever dropping onto its stop and the shoes letting go.
 */
export function ratchet(
  ctx: BaseAudioContext,
  out: AudioNode,
  hand: AudioNode,
  noise: NoiseBank,
  on: boolean,
): void {
  const at = ctx.currentTime;
  const L = audioTuning.clunk.handbrake;
  const tooth = (t: number, k: number) => {
    const level = L * (0.6 + 0.1 * k);
    const click = burst(ctx, noise.white, t, 0.03);
    const g = gain(ctx, hand);
    click.connect(filter(ctx, 'bandpass', 1900 + 130 * k, 2)).connect(g);
    pluck(g.gain, t, level, 0.001, 0.014);
    thud(ctx, hand, t, 235 + 14 * k, level * 0.7, 0.035);
    ring(ctx, hand, t, [1130 + 45 * k, 2470], level * 0.1, 0.05);
  };
  if (on) {
    let t = at;
    for (let k = 0; k < 6; k++) {
      tooth(t, k);
      t += 0.045 + 0.007 * k + Math.random() * 0.008;
    }
    thud(ctx, out, t, 105, L * 0.9, 0.09);
    squeak(ctx, hand, 0.5, true);
  } else {
    tooth(at, 0);
    thud(ctx, hand, at + 0.09, 175, L, 0.06);
    thud(ctx, out, at + 0.09, 82, L * 1.1, 0.12);
    ring(ctx, hand, at + 0.09, [420, 690, 1130], L * 0.1, 0.09);
  }
}

/**
 * The suspension out of travel: the axle slams its bump stop, the frame and everything
 * loose in the truck jumps, then the springs groan as they push back.
 */
export function bottomOut(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, level: number): void {
  const at = ctx.currentTime;
  const L = level * audioTuning.bottomOut.gain;
  thud(ctx, out, at, 54 + Math.random() * 8, L * 0.8, 0.22);
  thud(ctx, out, at, 128 + Math.random() * 14, L, 0.13);
  const n = burst(ctx, noise.crunch, at, 0.2);
  const g = gain(ctx, out);
  n.connect(filter(ctx, 'bandpass', 700, 0.6)).connect(g);
  pluck(g.gain, at, L * 1.5, 0.002, 0.09);
  ring(ctx, out, at, [228, 377, 604, 1015], L * 0.14, 0.28);
  // Jack, chains and tools landing again.
  const loose = burst(ctx, noise.rattle, at + 0.07, 0.3);
  const lg = gain(ctx, out);
  loose.connect(filter(ctx, 'bandpass', 1800, 1)).connect(lg);
  pluck(lg.gain, at + 0.07, L * 0.5, 0.01, 0.16);
  // The springs: a stick-slip groan, falling as they open out.
  const groan = at + 0.1;
  const seconds = 0.24 + 0.16 * level;
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  const hz = 46 + Math.random() * 14;
  o.frequency.setValueAtTime(hz, groan);
  o.frequency.linearRampToValueAtTime(hz * 0.55, groan + seconds);
  const og = gain(ctx, out);
  o.connect(filter(ctx, 'bandpass', 560 + Math.random() * 220, 5)).connect(og);
  og.gain.setValueAtTime(0, groan);
  og.gain.linearRampToValueAtTime(L * 0.9, groan + seconds * 0.3);
  og.gain.linearRampToValueAtTime(0, groan + seconds);
  o.start(groan);
  o.stop(groan + seconds + 0.02);
}

/** The headlight switch: a pull-knob's click, a little lower for the high-beam stalk. */
export function switchClick(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, high: boolean): void {
  const at = ctx.currentTime;
  const L = audioTuning.clunk.lightSwitch;
  const click = burst(ctx, noise.white, at, 0.012);
  const f = filter(ctx, 'bandpass', high ? 1900 : 3200, 2.5);
  const g = gain(ctx, out);
  click.connect(f).connect(g);
  pluck(g.gain, at, L, 0.001, 0.008);
  thud(ctx, out, at + 0.005, high ? 160 : 210, L * 0.35, 0.03);
}

/** Air locker: the solenoid clicks, then air hisses into (or out of) the diff. */
export function locker(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, on: boolean): void {
  const at = ctx.currentTime;
  const L = audioTuning.clunk.locker;
  const click = burst(ctx, noise.white, at, 0.02);
  const cg = gain(ctx, out);
  click.connect(filter(ctx, 'bandpass', 2400, 2)).connect(cg);
  pluck(cg.gain, at, L * 0.8, 0.001, 0.012);
  const hiss = burst(ctx, noise.white, at + 0.03, on ? 0.35 : 0.5);
  const hg = gain(ctx, out);
  hiss.connect(filter(ctx, 'highpass', on ? 3500 : 2500, 0.7)).connect(hg);
  pluck(hg.gain, at + 0.03, L * 0.35, 0.01, on ? 0.22 : 0.4);
  if (on) thud(ctx, out, at + 0.2, 90, L * 0.5, 0.08);
}

/** A tree coming down ahead: splintering cracks as it goes, then the crash of it landing `fall` s later. */
export function treeFall(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, fall: number): void {
  const at = ctx.currentTime;
  const L = audioTuning.surprise.treeGain;
  for (let k = 0; k < 4; k++) {
    const t = at + k * 0.18 * (1 + Math.random());
    const n = burst(ctx, noise.crunch, t, 0.25);
    const f = filter(ctx, 'bandpass', 1100 + Math.random() * 900, 1.2);
    const g = gain(ctx, out);
    n.connect(f).connect(g);
    pluck(g.gain, t, L * (0.35 + 0.15 * k), 0.002, 0.12);
  }
  const land = at + fall;
  thud(ctx, out, land, 46, L, 0.45);
  const n = burst(ctx, noise.brown, land, 1.2);
  const f = filter(ctx, 'lowpass', 600);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  pluck(g.gain, land, L * 0.8, 0.01, 0.6);
  // Leaves and branches settling.
  const leaves = burst(ctx, noise.white, land + 0.05, 1.4);
  const lf = filter(ctx, 'highpass', 2500);
  const lg = gain(ctx, out);
  leaves.connect(lf).connect(lg);
  pluck(lg.gain, land + 0.05, L * 0.12, 0.05, 0.9);
}

/** Rocks coming off a bank: a gritty rumble for `seconds` and a run of knocks. */
export function rockSlide(ctx: BaseAudioContext, out: AudioNode, noise: NoiseBank, seconds: number): void {
  const at = ctx.currentTime;
  const L = audioTuning.surprise.rockGain;
  const n = burst(ctx, noise.brown, at, seconds + 0.6);
  const f = filter(ctx, 'lowpass', 500);
  const g = gain(ctx, out);
  n.connect(f).connect(g);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(L * 0.7, at + 0.3);
  g.gain.setTargetAtTime(0, at + seconds, 0.2);
  for (let k = 0; k < 7; k++) {
    const t = at + 0.2 + Math.random() * seconds;
    thud(ctx, out, t, 70 + Math.random() * 50, L * (0.3 + Math.random() * 0.4), 0.12);
  }
}
