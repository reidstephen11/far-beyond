import { at } from './route.js';
import './story.css';
let pan = 0,
  tilt = 0;
export function story(reset) {
  const get = (id) => document.getElementById(id),
    dialog = get('dialog');
  document.title = 'Far Beyond Driven · Wire Ridge';
  get('load').textContent = 'FAR BEYOND DRIVEN  /  WIRE RIDGE';
  dialog.classList.add('ridge');
  const full = document.createElement('button'),
    view = document.createElement('button');
  full.textContent = 'Back to the river';
  full.onclick = () => reset(true);
  view.textContent = 'Take in the view';
  view.onclick = () => {
    const off = dialog.classList.toggle('quiet');
    view.textContent = off ? 'Show results' : 'Take in the view';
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
  return {
    mission(c) {
      if (c.retryAt === 10 && c.s < 52) return 'Follow the pale gravel upstream';
      return at(c.retryAt)[1];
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
        ? 'Wire Ridge   /   Finished'
        : 'Wire Ridge   /   ' + at(c.retryAt)[1];
      get('title').textContent = won ? 'The line hut' : paused ? 'Paused' : c.reason;
      get('summary').textContent = won
        ? 'You drove the old line from Paperbark Crossing to the hut.'
        : 'Follow the old line to the hut on Wire Ridge. ' +
          (c.retryAt === 10 ? 'Follow the pale gravel upstream. Try low range, both locks and crawl.' : '') +
          (document.body.classList.contains('touch-mode') ? ' Retry from ' : ' Backspace retries from ') +
          at(c.retryAt)[1] +
          '.';
      get('again').textContent = won ? 'Drive again' : 'Retry from here';
    },
  };
}
// Leave the road and river unobstructed when the results are hidden.
export function overlook(cam, c) {
  cam.position.set(c.x - 2.45, c.y + 5.21, -c.s + 8.25);
  cam.lookAt(
    cam.position.x + 14.55 * Math.sin(0.334 + pan),
    c.y - 0.59 + 14.55 * tilt,
    cam.position.z - 14.55 * Math.cos(0.334 + pan),
  );
}
