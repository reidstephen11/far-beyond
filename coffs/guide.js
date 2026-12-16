import { stageAt, stages, base, rise, end } from './route.js';

export function guide(reset) {
  const get = (id) => document.getElementById(id);
  get('dialog').classList.add('ridge');
  get('load').textContent = 'Coffs Harbour  /  Sawtooth Spur';
  get('retry').title = 'Retry this climb';
  const back = document.createElement('button');
  back.textContent = 'Back to the start';
  back.onclick = () => reset(true);
  get('again').after(back);
  return {
    mission(c) {
      if (c.s > end - 9) return 'Between the posts · Pacific Lookout';
      const h = stageAt(Math.max(c.s, c.retryAt));
      const left = Math.round(base(end) - base(c.s));
      return (
        stages.indexOf(h) +
        1 +
        ' / ' +
        stages.length +
        '   ·   ' +
        h.name +
        (left ? '   ·   ' + left + ' m to climb' : '')
      );
    },
    dialog(c, paused) {
      const done = c.phase === 'finished',
        h = stageAt(Math.max(c.s, c.retryAt));
      get('dialog').classList.toggle('arrival', done);
      get('dialog').querySelector('small').textContent =
        'Coffs Harbour   /   ' + (done ? 'Sawtooth Spur' : h.name);
      get('title').textContent = done ? 'Pacific Lookout' : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? 'Six climbs  ·  ' +
          rise +
          ' m gained  ·  ' +
          (c.retries || 0) +
          (c.retries === 1 ? ' retry' : ' retries')
        : h.hint;
      get('again').textContent = done ? 'Drive again' : 'Retry · ' + stageAt(c.retryAt).name;
      back.hidden = done || c.retryAt <= 10;
    },
  };
}
export function lookout(cam, c) {
  cam.position.set(c.x - 5.4, c.y + 3.4, -c.s + 6.8);
  cam.lookAt(c.x + 1.5, c.y + 1.36, -c.s - 1.8);
}
