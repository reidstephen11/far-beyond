import { stageAt, metres, length, offset } from './route.js';

export function guide(reset) {
  const get = (id) => document.getElementById(id);
  get('dialog').classList.add('ridge');
  get('load').textContent = 'Fraser Island  /  Lake McKenzie';
  get('retry').title = 'Retry this section';
  const back = document.createElement('button');
  back.textContent = 'Back to the lake';
  back.onclick = () => reset(true);
  get('again').after(back);
  return {
    mission(c) {
      const m = Math.max(0, Math.round(metres(c.s)));
      if (m > length + 6) return 'Reverse to the flags';
      if (m > length - 25)
        return Math.abs(offset(c.x, c.s)) >= 4 ? 'Line up with the flags' : 'Drive between the orange flags';
      return stageAt(c.s).name + '  ·  ' + m + ' / ' + length + ' m';
    },
    dialog(c, paused) {
      const done = c.phase === 'finished',
        h = stageAt(c.s);
      get('dialog').classList.toggle('arrival', done);
      get('dialog').querySelector('small').textContent = 'Fraser Island   /   ' + (done ? 'Finish' : h.name);
      get('title').textContent = done ? 'Seventy Five Mile Beach' : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? 'Lake McKenzie to the surf  ·  1.2 km  ·  ' +
          (c.retries || 0) +
          (c.retries === 1 ? ' retry' : ' retries')
        : h.hint;
      get('again').textContent = done ? 'Drive again' : 'Retry · ' + stageAt(c.retryAt).name;
      back.hidden = done || c.retryAt <= 10;
    },
  };
}
export function beachView(cam, c) {
  cam.position.set(c.x - 7.3, c.y + 3.05, -c.s + 6.8);
  cam.lookAt(c.x + 1.6, c.y + 0.85, -c.s - 0.5);
}
