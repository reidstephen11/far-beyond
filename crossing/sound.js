import { fraser } from '../fraser/route.js';
import { storm } from '../tasmania/storm.js';
import { tas } from '../tasmania/route.js';
import { AudioSystem } from '../src/audio/audioSystem.ts';
import { buildAudioFrame } from '../src/audio/frame.ts';
import { river } from './drive.js';
import { ridge } from '../ridge/route.js';
import { air, water } from '../ridge/soundscape.js';
const settings = { masterVolume: 0.8, engineVolume: 0.8, ambienceVolume: 0.7 };
export const sound = new AudioSystem(settings);
const habitat = { terrain: { index: () => 0 }, features: { creekDistance: [0] }, pois: [] };
let playing = true;
// `still` silences the truck and tools but keeps the surroundings (Wire Ridge lookout).
export function mix(c, enabled, dt, cockpit, still = !enabled) {
  if (playing !== enabled) {
    sound.setSettings({ ...settings, masterVolume: enabled ? settings.masterVolume : 0 });
    playing = enabled;
  }
  const edge = Math.max(0, Math.abs(river(c.x, c.s)) - 9);
  habitat.features.creekDistance[0] = ridge ? water(edge) : edge;
  const frame = buildAudioFrame(c.vehicle, c.winch, habitat, still, dt, cockpit);
  if (tas) storm(c, frame, sound, enabled);
  else if (fraser) frame.ambience.altitude = air(c.s < 500 ? 100 : 400);
  else if (ridge) frame.ambience.altitude = air(c.s);
  sound.update(frame);
}
