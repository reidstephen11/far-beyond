import { station, band } from './route.js';

// Both sounds run through the game's ambience mixer so pausing, focus
// changes, mute and volume settings behave like the rest of the weather.
function thunder({ ctx, noise, ambienceBus }) {
  const now = ctx.currentTime;
  const rumble = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    volume = ctx.createGain();
  rumble.buffer = noise.brown;
  rumble.loop = true;
  rumble.playbackRate.value = 0.73;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(370, now);
  filter.frequency.exponentialRampToValueAtTime(84, now + 2.8);
  rumble.connect(filter).connect(volume).connect(ambienceBus);
  volume.gain.setValueAtTime(0.001, now);
  for (const [t, gain] of [
    [0.19, 0.83],
    [0.55, 0.37],
    [0.76, 0.61],
    [1.61, 0.22],
    [2.1, 0.35],
    [4.8, 0.001],
  ])
    volume.gain.exponentialRampToValueAtTime(gain, now + t);
  rumble.start();
  rumble.stop(now + 5);
}
function horn({ ctx, ambienceBus }, distance = 1) {
  const t = ctx.currentTime + 0.38;
  for (const [hz, gain] of [
    [97, 0.23],
    [98.4, 0.094],
    [194, 0.126],
    [291, 0.039],
  ]) {
    const tone = ctx.createOscillator(),
      volume = ctx.createGain();
    tone.frequency.setValueAtTime(hz * 0.97, t);
    tone.frequency.linearRampToValueAtTime(hz, t + 0.19);
    tone.frequency.linearRampToValueAtTime(hz * 0.994, t + 2.31);
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(gain * distance, t + 0.18);
    volume.gain.linearRampToValueAtTime(gain * distance * 0.81, t + 1.91);
    volume.gain.exponentialRampToValueAtTime(0.0001, t + 3.74);
    tone.connect(volume).connect(ambienceBus);
    tone.start(t);
    tone.stop(t + 4);
  }
}
let arrival,
  lastHorn = -50;
export function storm(c, frame, sound, enabled) {
  const m = station(c.s),
    a = frame.ambience;
  if (!c.weather) a.rain = 0.9 + 0.095 * Math.sin(c.time * 0.66);
  a.altitude = 82 + 34 * band(m, 520, 697, 16) + 24 * band(m, 945, 1200, 44) + 15 * Math.sin(c.time * 0.63);
  a.creekDistance = Math.max(0, Math.abs(m - 324) - 14);
  if (!c.weather) rollThunder(c, sound, enabled);
  if (!enabled) return;
  if (c.phase === 'finished') {
    frame.engine.running = false;
    if (arrival !== c && sound.playAmbience(horn)) arrival = c;
  } else {
    if (c.time < 0.1) {
      lastHorn = -50;
    }
    if (
      m > 972 &&
      m < 1158 &&
      c.time - lastHorn > 29 &&
      sound.playAmbience((graph) => horn(graph, 0.15 + (0.28 * (m - 972)) / 190))
    )
      lastHorn = c.time;
  }
}

export function rollThunder(c, sound, enabled) {
  // Let lightning keep its own time when the player has muted sound.
  c.thunder ??= 6;
  if (c.time >= c.thunder && c.phase !== 'finished') {
    if (enabled) sound.playAmbience(thunder);
    c.thunder = c.time + 16 + Math.random() * 17;
  }
}
