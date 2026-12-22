import { audioTuning } from '../data/audio';
import { burst, type NoiseBank } from './buffers';
import { filter, gain, pluck, ring, thud } from './oneShots';

/**
 * The heavy parts of the driveline: gear changes and the transfer case. Each is a run of
 * separate knocks (lever, cogs, then the slack taken up through the shafts), because a
 * single thud sounds like a bump in the road. The weight sits at 90 to 400 Hz as well as
 * below it, so it still lands on a phone's speaker.
 */

/** Where the driveline sounds play. */
export interface DrivelineOut {
  ctx: BaseAudioContext;
  noise: NoiseBank;
  /** Under the floor, muffled from the driver's seat like the rest of the vehicle. */
  floor: AudioNode;
  /** In the driver's hand, clear from every view. */
  hand: AudioNode;
}

export interface GearChange {
  /** up or down a gear, into neutral, or between forward and reverse. */
  kind: GearChangeKind;
  /** Time until the drive takes up again (s). */
  seconds: number;
  /** 0..1, how hard the drive comes back in. */
  effort: number;
  /** Vehicle mass (kg): a heavier truck's gearbox is bigger, so lower and slower to settle. */
  mass: number;
}

export type GearChangeKind = 'up' | 'down' | 'neutral' | 'direction';

/** Pitch of a truck's gearbox relative to a 2 tonne one. */
export function boxPitch(mass: number): number {
  return Math.min(1.2, Math.max(0.72, Math.pow(2000 / mass, 0.3)));
}

/** What kind of gear change happened, if any. Gears: -1 reverse, 0 first; neutral only in Manual. */
export function gearChange(
  was: { gear: number; neutral: boolean },
  now: { gear: number; neutral: boolean },
  shifting: boolean,
): GearChangeKind | null {
  if (was.gear === now.gear && was.neutral === now.neutral) return null;
  // Automatic selects forward or reverse without a shift time. Any other change without
  // one is a truck put back at the start, not a gear change.
  if (!shifting) return was.gear < 0 !== now.gear < 0 ? 'direction' : null;
  if (now.neutral) return 'neutral';
  if (was.neutral || was.gear < 0 !== now.gear < 0) return 'direction';
  return now.gear > was.gear ? 'up' : 'down';
}

/** A short hit of filtered noise: metal edges meeting. */
function clack(o: DrivelineOut, out: AudioNode, at: number, hz: number, level: number, decay: number): void {
  const n = burst(o.ctx, o.noise.white, at, decay * 3);
  const g = gain(o.ctx, out);
  n.connect(filter(o.ctx, 'bandpass', hz, 1.3)).connect(g);
  pluck(g.gain, at, level, 0.001, decay);
}

/** Cogs brushing past each other before they mesh. */
function graunch(o: DrivelineOut, at: number, seconds: number, hz: number, level: number): void {
  const n = burst(o.ctx, o.noise.rattle, at, seconds + 0.03);
  const f = filter(o.ctx, 'bandpass', hz, 1.6);
  f.frequency.setValueAtTime(hz * 1.25, at);
  f.frequency.linearRampToValueAtTime(hz * 0.8, at + seconds);
  const g = gain(o.ctx, o.floor);
  n.connect(f).connect(g);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(level, at + seconds * 0.7);
  g.gain.linearRampToValueAtTime(0, at + seconds);
}

/** A heavy lump of steel stopping dead: sub, body, edge and a short dirty ring. */
function thunk(o: DrivelineOut, at: number, pitch: number, level: number, sustain = 1): void {
  thud(o.ctx, o.floor, at, 72 * pitch, level * 0.6, 0.13 * sustain);
  thud(o.ctx, o.floor, at, 178 * pitch, level, 0.1 * sustain);
  thud(o.ctx, o.floor, at + 0.004, 390 * pitch, level * 0.65, 0.06 * sustain);
  const n = burst(o.ctx, o.noise.crunch, at, 0.12);
  const g = gain(o.ctx, o.floor);
  n.connect(filter(o.ctx, 'bandpass', 1100 * pitch, 0.6)).connect(g);
  pluck(g.gain, at, level * 1.6, 0.001, 0.06);
  clack(o, o.floor, at, 1350 * pitch, level * 1.1, 0.018);
  ring(
    o.ctx,
    o.floor,
    at,
    [287 * pitch, 451 * pitch, 768 * pitch, 1190 * pitch],
    level * 0.17,
    0.2 * sustain,
  );
}

/** The slack through the shafts and diffs taken up: two loose knocks, close together. */
function slack(o: DrivelineOut, at: number, pitch: number, level: number): void {
  thud(o.ctx, o.floor, at, 125 * pitch, level * 0.7, 0.08);
  ring(o.ctx, o.floor, at, [214 * pitch, 392 * pitch, 655 * pitch], level * 0.18, 0.13);
  const second = at + 0.045 + Math.random() * 0.02;
  thud(o.ctx, o.floor, second, 68 * pitch, level * 0.6, 0.12);
  thud(o.ctx, o.floor, second, 152 * pitch, level * 0.9, 0.08);
  clack(o, o.floor, second, 950 * pitch, level * 0.9, 0.016);
}

/** The lever pulled out of one slot and shoved into the next, the cogs, then the drive coming in. */
export function shiftClunk(o: DrivelineOut, c: GearChange): void {
  const S = audioTuning.clunk.shift;
  const at = o.ctx.currentTime;
  // No two changes land quite the same.
  const pitch = boxPitch(c.mass) * (0.95 + Math.random() * 0.1);
  const L = S.gain * (0.9 + Math.random() * 0.2);
  // Out of gear.
  clack(o, o.hand, at, 1500, L * S.lever, 0.014);
  thud(o.ctx, o.hand, at, 205, L * S.lever * 0.8, 0.04);
  if (c.kind === 'neutral') {
    thunk(o, at + 0.05, pitch * 1.15, L * 0.45, 0.7);
    return;
  }
  // Into the next: down a gear and into reverse, the cogs have further to catch up.
  const mesh = at + Math.min(S.mesh, c.seconds * 0.45);
  const rough = c.kind === 'up' ? 0.5 : c.kind === 'down' ? 0.8 : 1;
  graunch(o, mesh - 0.065, 0.065, 1050 * pitch, L * S.graunch * rough);
  thunk(o, mesh, c.kind === 'up' ? pitch : pitch * 0.92, L);
  clack(o, o.hand, mesh, 1150, L * S.lever, 0.018);
  slack(o, at + Math.max(c.seconds, S.mesh + 0.09), pitch, L * (0.3 + 0.7 * c.effort) * S.slack);
}

/**
 * The transfer case lever. Two- to four-wheel drive slides one collar home. Low range
 * swaps the gears themselves: a longer grind and the heaviest clunk on the truck.
 */
export function transferClunk(o: DrivelineOut, low: boolean, mass: number): void {
  const at = o.ctx.currentTime;
  const L = audioTuning.clunk.range;
  const pitch = boxPitch(mass) * (0.96 + Math.random() * 0.08);
  clack(o, o.hand, at, 1200, L * 0.4, 0.02);
  thud(o.ctx, o.hand, at, 170, L * 0.35, 0.05);
  if (low) {
    graunch(o, at + 0.06, 0.19, 880 * pitch, L * 0.55);
    thunk(o, at + 0.25, pitch * 0.8, L, 1.4);
    slack(o, at + 0.4, pitch * 0.85, L * 0.55);
  } else {
    graunch(o, at + 0.05, 0.08, 1150 * pitch, L * 0.35);
    thunk(o, at + 0.13, pitch * 0.95, L * 0.75);
    slack(o, at + 0.24, pitch, L * 0.35);
  }
}
