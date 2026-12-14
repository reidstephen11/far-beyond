import { AudioSystem } from '../src/audio/audioSystem.ts';
import { buildAudioFrame } from '../src/audio/frame.ts';
import { river } from './drive.js';
const settings = { masterVolume: 0.8, engineVolume: 0.8, ambienceVolume: 0.7 };
export const sound = new AudioSystem(settings);
const habitat = { terrain: { index: () => 0 }, features: { creekDistance: [0] }, pois: [] };
let playing = true;
export function mix(c, enabled, dt, cockpit) {
  if (playing !== enabled) {
    sound.setSettings({ ...settings, masterVolume: enabled ? settings.masterVolume : 0 });
    playing = enabled;
  }
  habitat.features.creekDistance[0] = Math.max(0, Math.abs(river(c.x, c.s)) - 9);
  sound.update(buildAudioFrame(c.vehicle, c.winch, habitat, !enabled, dt, cockpit));
}
