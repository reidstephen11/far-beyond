import { expedition as route } from './route.js';

export function guide(reset) {
  const get = (id) => document.getElementById(id);
  const dialog = get('dialog');
  dialog.classList.add('ridge');
  get('load').textContent = route.name + '  /  ' + route.title;
  get('retry').title = 'Retry this section';
  const back = document.createElement('button');
  back.textContent = 'Back to the start';
  back.onclick = () => reset(true);
  get('again').after(back);
  const current = (c) => route.stageAt(Math.max(c.s, c.retryAt));
  return {
    mission(c) {
      if (c.s > route.end - 13) return 'Between the posts · ' + route.destination;
      const stage = current(c);
      if (route.obstacle) return route.title + ' · ' + Math.round(route.end - c.s) + ' m to go';
      return (
        route.stages.indexOf(stage) +
        1 +
        ' / ' +
        route.stages.length +
        ' · ' +
        stage.name +
        ' · ' +
        Math.round(route.end - c.s) +
        ' m to go'
      );
    },
    dialog(c, paused) {
      const done = c.phase === 'finished';
      dialog.classList.toggle('arrival', done);
      dialog.querySelector('small').textContent =
        route.name + '  /  ' + (done ? route.title : current(c).name);
      get('title').textContent = done ? route.destination : paused ? 'Paused' : c.reason;
      get('summary').textContent = done
        ? route.stages[0].name +
          ' to ' +
          route.destination +
          ' · ' +
          (c.retries || 0) +
          (c.retries === 1 ? ' retry' : ' retries')
        : current(c).hint;
      get('again').textContent = done ? 'Drive again' : 'Retry · ' + route.stageAt(c.retryAt).name;
      back.hidden = done || c.retryAt <= 10;
    },
  };
}
