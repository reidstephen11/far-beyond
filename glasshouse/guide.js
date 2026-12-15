import { line, spur, stageAt, stages } from './route.js';
export function guide(reset) {
  const get = (id) => document.getElementById(id);
  document.title = 'Far Beyond Driven · Glasshouse';
  get('load').textContent = 'FAR BEYOND DRIVEN  /  GLASSHOUSE';
  const back = document.createElement('button');
  back.textContent = 'Back to base camp';
  back.onclick = () => reset(true);
  get('again').after(back);
  get('retry').title = 'Retry from last stop';
  return {
    mission(c, net) {
      if (c.lookout && c.cleared.size === 7) {
        if (!net) return 'Glasshouse complete · 7/7';
        const [done, total] = net.convoy();
        return done === total
          ? 'Convoy home · ' + total + '/' + total
          : 'At the lookout · ' + done + '/' + total;
      }
      if (Math.abs(c.x - line(c.s) - spur(c.s)) < 6) return 'Forestry Rd · South to camp';
      return stages[stageAt(c.s)][1] + ' · ' + c.cleared.size + '/7';
    },
    dialog(c, paused) {
      const [, name, tip] = stages[stageAt(c.s)];
      get('dialog').querySelector('small').textContent = 'Glasshouse   /   ' + c.cleared.size + ' of 7 clear';
      get('title').textContent = paused ? name : c.reason;
      get('summary').textContent = tip;
      get('again').textContent = 'Retry · ' + stages[stageAt(c.retryAt)][1];
    },
  };
}
