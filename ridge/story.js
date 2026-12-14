import { at } from './route.js';
import './story.css';
const notes = [
  [
    10,
    'Dad’s track book   /   May 1986',
    'Last pole went in today. From the hut you can see the whole river turn gold.',
  ],
  [121, 'Pig Hollow   /   June 1986', 'Lost a boot here. Mick put a little cross on the map.'],
  [393, 'Wire Ridge   /   August 1986', 'Left the billy hanging on the verandah.'],
];
let pan = 0,
  tilt = 0;
export function story(reset) {
  const get = (id) => document.getElementById(id),
    dialog = get('dialog');
  document.title = 'Far Beyond Driven · Wire Ridge';
  get('load').textContent = 'FAR BEYOND DRIVEN  /  WIRE RIDGE';
  dialog.classList.add('ridge');
  const note = document.createElement('aside');
  note.id = 'logbook';
  note.innerHTML = '<small></small><p></p>';
  get('hud').append(note);
  const full = document.createElement('button'),
    view = document.createElement('button');
  full.textContent = 'Back to the river';
  full.onclick = () => reset(true);
  view.textContent = 'Take in the view';
  view.onclick = () => {
    const off = dialog.classList.toggle('quiet');
    view.textContent = off ? 'Show logbook' : 'Take in the view';
    if (!off) pan = tilt = 0;
  };
  let grip;
  dialog.onpointerdown = (e) => {
    if (!dialog.classList.contains('quiet') || e.target.closest('button')) return;
    dialog.setPointerCapture(e.pointerId);
    grip = e;
  };
  dialog.onpointermove = (e) => {
    if (!grip || grip.pointerId !== e.pointerId) return;
    pan = Math.max(-0.74, Math.min(0.8, pan - (e.clientX - grip.clientX) * 0.004));
    tilt = Math.max(-0.32, Math.min(0.23, tilt + (e.clientY - grip.clientY) * 0.004));
    grip = e;
  };
  dialog.onlostpointercapture = () => (grip = null);
  get('again').before(view);
  get('again').after(full);
  get('retry').title = 'Retry from last stop (Backspace)';
  get('retry').setAttribute('aria-label', 'Retry from last stop');
  const seen = new Set();
  let until = 0,
    previous;
  return {
    mission(c) {
      if (c !== previous) {
        if (!c.retries) seen.clear();
        previous = c;
        until = 0;
      }
      for (const [s, title, line] of notes) {
        if (c.s < s - 0.25 || seen.has(s)) continue;
        seen.add(s);
        if (c.s > s + 5) continue;
        note.firstChild.textContent = title;
        note.lastChild.textContent = line;
        until = c.time + 7;
      }
      note.hidden = c.time >= until || !get('kit').hidden;
      return c.s < 27 ? 'Reach the line hut' : at(c.retryAt)[1];
    },
    dialog(c, paused) {
      const won = c.phase === 'finished';
      pan = tilt = 0;
      dialog.classList.toggle('arrival', won);
      dialog.classList.remove('quiet');
      view.hidden = !won;
      view.textContent = 'Take in the view';
      full.hidden = won || c.retryAt === 10;
      dialog.querySelector('small').textContent = won
        ? 'Wire Ridge   /   Your entry'
        : 'Wire Ridge   /   ' + at(c.retryAt)[1];
      get('title').textContent = won ? 'The line hut' : paused ? 'Paused' : c.reason;
      get('summary').textContent = won
        ? 'The wire’s down. The billy’s still here. You were right about the river, Dad.'
        : 'Follow the old line to the hut on Wire Ridge. ' +
          (c.retryAt === 10 ? 'The pale bar bends upstream.' : '') +
          (document.body.classList.contains('touch-mode') ? ' Retry from ' : ' Backspace retries from ') +
          at(c.retryAt)[1] +
          '.';
      get('again').textContent = won ? 'Drive again' : 'Retry from here';
    },
  };
}
// Leave the road and river unobstructed when the book closes.
export function overlook(cam, c) {
  cam.position.set(c.x - 2.45, c.y + 5.21, -c.s + 8.25);
  cam.lookAt(
    cam.position.x + 14.55 * Math.sin(0.334 + pan),
    c.y - 0.59 + 14.55 * tilt,
    cam.position.z - 14.55 * Math.cos(0.334 + pan),
  );
}
