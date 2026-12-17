import { track } from '../challenges/track.js';

export function returnGuide(trip, reset) {
  const get = (id) => document.getElementById(id);
  const dialog = get('dialog');
  dialog.classList.add('ridge');
  get('load').textContent = track + '  /  Reverse';
  const back = document.createElement('button');
  back.textContent = 'Back to the start';
  back.onclick = () => reset(true);
  get('again').after(back);
  get('retry').title = 'Retry from last stop';
  get('retry').setAttribute('aria-label', 'Retry from last stop');
  return {
    approachTip: trip.hint,
    mission: trip.cue,
    dialog(c, paused) {
      const done = c.phase === 'finished';
      back.hidden = done || c.retryAt === trip.origin;
      dialog.classList.toggle('arrival', done);
      dialog.querySelector('small').textContent = track + '  /  Reverse  /  ' + trip.from;
      get('title').textContent = done ? trip.to : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? trip.from +
          ' to ' +
          trip.to +
          '  ·  ' +
          (c.retries || 0) +
          (c.retries === 1 ? ' retry' : ' retries')
        : trip.hint(c) + ' Finish at ' + trip.to + '.';
      get('again').textContent = done ? 'Drive again' : 'Retry · ' + trip.name(c.retryAt);
    },
  };
}
