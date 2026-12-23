import { expedition, country } from '../expeditions/route.js';
// s always measures north, even on a return trip. Keep landscape and vehicle
// controls unchanged. Only the order of the stops and the starting heading change.
import { road, start, staged } from './drive.js';
import { stops, end, clearing } from '../ridge/route.js';
import { destinations } from '../glasshouse/forks.js';
import { glass, stages, ends, line as fork, metres } from '../glasshouse/route.js';
import { tas, station } from '../tasmania/route.js';
import { fraser } from '../fraser/route.js';
import { coffs } from '../coffs/route.js';

export const lookouts = destinations.map((name) => ({ name, id: name.toLowerCase().replaceAll(' ', '-') }));
const outbound = staged ? staged.stages.map(({ stop, name }) => [stop, name]) : glass ? stages : stops;
const baseName = tas ? 'Starting clearing' : outbound[0][1];
const summit = expedition
  ? expedition.destination
  : coffs
    ? 'Pacific Lookout'
    : tas
      ? 'Breaker Head'
      : fraser
        ? 'Seventy Five Mile Beach'
        : 'The hut';
export const returnDescription = (glass ? 'Choose a lookout' : summit) + ' → ' + baseName;

function advice(s, b) {
  if (expedition) return expedition.stageAt(s - 0.01).back;
  if (glass) {
    if (b === 2 && s > 435) return 'Use low range and winch up the muddy steps';
    if (b === 2 && s > 405) return 'Red Gully · Keep right on the pale marks';
    if (b === 2 && s > 310) return 'Lay boards in the deep ruts or winch to a tree uphill';
    if (b && s > 187 && s < 224) return 'Clay Wash · Ease left on the pale marks';
    if (s > 292) return 'Stay near the centre as the shelf changes sides';
    if (s > 150) return 'Follow the tracks down to the fork';
    return 'Keep straight as the rear wheels clear each slab';
  }
  if (coffs) {
    if (s > 278) return 'Brake before each pair of steps';
    if (s > 221) return 'Choose a side of the rock island before the ruts';
    if (s > 166) return 'Aim for the worn gaps between the ribs';
    if (s > 113) return 'Keep one tyre on the ridge between the ruts';
    return 'Keep the back wheels clear of the crack';
  }
  if (fraser) {
    const m = staged.metres(s);
    if (m > 920) return 'Set 18 psi before climbing off the beach';
    if (m > 554) return 'Follow the poles over the soft sand';
    if (m > 440 || (m > 186 && m < 245)) return 'Keep moving between the creek posts';
    return 'Stay in the wheel tracks back to the lake';
  }
  if (tas) {
    const m = station(s);
    if (m > 966) return 'Keep momentum through the bogs';
    if (m > 830) return 'Brake before the hairpins and release to steer';
    if (m > 704) return 'Take the wide bends to avoid the rock step';
    if (m > 346) return 'Use boards if the chassis catches on a lip';
    if (m > 286) return 'Follow the gravel between the submerged rocks';
    if (m > 158) return 'Use the pale gravel on the right for grip';
    return 'Hold a steady pace through the final pools';
  }
  if (s < 75) return 'Follow the pale gravel on your left across the creek';
  if (s < 180) return 'Use the firm right shoulder past Pig Hollow';
  if (s > 319 && s < 347) return 'Split Gully · Take the lower left edge';
  return 'Brake before the steps and keep straight as the rear wheels drop';
}

export function returnTrip(params) {
  if (country || params.get('direction') !== 'reverse') return null;
  const b = glass
    ? Math.max(
        0,
        lookouts.findIndex((l) => l.id === params.get('lookout')),
      )
    : 0;
  const from = glass ? destinations[b] : summit;
  const origin = glass ? ends[b] : (staged?.end ?? end);
  const line = glass ? (s) => fork(s, b) : road;
  const points = [
    [origin, from],
    ...outbound
      .slice(1)
      .reverse()
      .map(([s, name]) => [
        s,
        glass && !b && s === 292
          ? 'West Spur'
          : tas && name === from
            ? 'Headland track'
            : fraser && name === from
              ? 'Beach exit'
              : name,
      ]),
  ];
  const distance = glass ? (s) => metres(s, b) : tas ? station : fraser ? staged.metres : (s) => s - start;
  return {
    from,
    to: baseName,
    points,
    line,
    origin,
    branch: b,
    key: glass ? 'reverse-' + b : 'reverse',
    name: (s) => points.find(([at]) => at === s)?.[1] ?? from,
    // Glasshouse and Coffs have wide bays for two rows. On narrower
    // roads queue down the trail, keeping the rear of the last truck on land.
    spot(at, seat = 0) {
      if (expedition) return expedition.clearing(at, true)[seat];
      let s = at,
        side = 0;
      if (glass) {
        s += (at === origin ? 0 : 2) - (seat >= 3 ? 7.1 : 0);
        side = [0, -3.75, 3.75][seat % 3];
      } else if (coffs) {
        if (at !== origin) return staged.clearing(at)[seat];
        s -= seat >= 3 ? 6.75 : 0;
        side = [0, -2.5, 2.5][seat % 3];
      } else if (at === origin) {
        if (!staged && seat >= 4) return [seat === 4 ? 420 : 413, 2.85];
        s -= seat * 7;
      } else if (!staged) return clearing(at)[seat];
      else if (seat) s += (seat % 2 ? -1 : 1) * Math.ceil(seat / 2) * 7;
      // On the sand stop just clear of the crest so the trailer can pull away.
      if (fraser && at === staged.at(742)) s -= 3;
      return [s, line(s) - road(s) + side];
    },
    heading(s) {
      return (Math.atan2(line(s - 3) - line(s), -3) * 180) / Math.PI;
    },
    cue(c) {
      if (c.s < 25) return 'Finish · ' + baseName;
      if (!staged && !glass && c.s < 75) return 'Pale gravel on the left';
      if (!staged && !glass && c.s > 319 && c.s < 347) return advice(c.s, b);
      if (glass && ((b === 2 && c.s > 405 && c.s < 435) || (b && c.s > 187 && c.s < 224)))
        return advice(c.s, b);
      if (expedition)
        return expedition.stageAt(c.s - 0.01).name + ' · ' + Math.round(c.s - start) + ' m to go';
      const left = Math.max(0, Math.ceil(distance(c.s)));
      return left + ' m  ·  ' + baseName;
    },
    hint: (c) => advice(c.s, b) + '.',
    progress(c) {
      if (c.reason || c.vehicle.up().y < 0.8 || Math.abs(c.x - line(c.s)) > 3.25) return;
      if (c.s <= start) c.phase = 'finished';
      else if (c.depth < 0.04) {
        const stop = points.findLast(([at]) => at >= c.s);
        if (stop && stop[0] < c.retryAt) c.retryAt = stop[0];
      }
    },
  };
}
