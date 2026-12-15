import { metres, stageAt, stages } from './route.js';
export function guide(reset) {
  const get = (id) => document.getElementById(id);
  document.title = 'Far Beyond Driven · Glasshouse';
  get('load').textContent = 'FAR BEYOND DRIVEN  /  GLASSHOUSE';
  const back = document.createElement('button');
  back.textContent = 'Back to the start';
  back.onclick = () => reset(true);
  get('again').after(back);
  get('retry').title = 'Retry from last stop';
  return {
    mission(c, net) {
      if (c.lookout) {
        if (!net) return '150 m · Cutting complete';
        const [done, total] = net.convoy();
        return done === total ? 'Convoy home · ' + total + '/' + total : 'At the top · ' + done + '/' + total;
      }
      return stages[stageAt(c.s)][1] + ' · ' + metres(c.s) + ' / 150 m';
    },
    dialog(c, paused) {
      const [, name, tip] = stages[stageAt(c.s)];
      get('dialog').querySelector('small').textContent = 'Glasshouse   /   ' + metres(c.s) + ' m of 150 m';
      get('title').textContent = paused ? (c.lookout ? 'Top of the cutting' : name) : c.reason;
      get('summary').textContent = c.lookout
        ? 'End of the playtest. Turn back to help a mate or start again.'
        : tip;
      get('again').textContent = 'Retry · ' + stages[stageAt(c.retryAt)][1];
    },
  };
}
