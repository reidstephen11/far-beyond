import { expedition } from '../expeditions/route.js';
import { coffs } from '../coffs/route.js';
import { fraser, forest, metres, coast } from '../fraser/route.js';
import { storm, rollThunder } from '../tasmania/storm.js';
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
export function setVolumes(masterVolume, engineVolume, ambienceVolume) {
  Object.assign(settings, { masterVolume, engineVolume, ambienceVolume });
  sound.setSettings({ ...settings, masterVolume: playing ? masterVolume : 0 });
}
// `still` silences the truck and tools but keeps the surroundings (Wire Ridge lookout).
export function mix(c, enabled, dt, cockpit, still = !enabled) {
  if (playing !== enabled) {
    sound.setSettings({ ...settings, masterVolume: enabled ? settings.masterVolume : 0 });
    playing = enabled;
  }
  const edge = expedition ? expedition.creekDistance(c.s, c.x) : Math.max(0, Math.abs(river(c.x, c.s)) - 9);
  habitat.features.creekDistance[0] = ridge && !expedition ? water(edge) : edge;
  const frame = buildAudioFrame(c.vehicle, c.winch, habitat, still, dt, cockpit, 0, false, c.trailer);
  if (expedition) {
    frame.ambience.altitude =
      expedition.id === 'moab'
        ? 92 + c.y
        : expedition.id === 'smoko'
          ? 12 + 1.7 * c.y
          : expedition.id === 'cruiser'
            ? 14 + 0.5 * c.y
            : expedition.open
              ? 60
              : 14;
  } else if (coffs) frame.ambience.altitude = 28 + c.y;
  else if (tas) storm(c, frame, sound, enabled);
  else if (fraser) {
    const m = metres(c.s);
    frame.ambience.altitude = 30 + 47 * (1 - forest(m));
    if (m > 990) frame.ambience.creekDistance = Math.max(0, coast(c.s) - c.x + 2 * Math.sin(1.37 * c.time));
  } else if (ridge) frame.ambience.altitude = air(c.s);
  if (c.weather) {
    const a = frame.ambience;
    a.rain = c.weather.rain * (0.9 + 0.095 * Math.sin(c.time * 0.66));
    if (tas) a.altitude = 34;
    if (c.weather.id === 'storm') {
      a.altitude = Math.max(a.altitude, 100 + 17 * Math.sin(c.time * 0.63));
      rollThunder(c, sound, enabled);
    }
  }
  sound.update(frame);
}
