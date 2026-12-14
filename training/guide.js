import { stations, stageAt } from './route.js';
import './guide.css';
export function trainingGuide(restart) {
  document.title = 'Salt to Summit · Over the Cape';
  const get = (id) => document.getElementById(id);
  get('load').textContent = 'SALT TO SUMMIT  /  TRAINING GROUND';
  const dialog = get('dialog');
  dialog.classList.add('practice');
  const beach = document.createElement('button');
  beach.textContent = 'Restart at beach';
  beach.onclick = () => restart(true);
  get('again').after(beach);
  get('retry').title = 'Retry from last marker (Backspace)';
  get('retry').setAttribute('aria-label', 'Retry from last marker');
  const tip = document.createElement('div');
  tip.id = 'lesson';
  get('hud').append(tip);
  const title = dialog.querySelector('small');
  let previous, until;
  const strip = stations.map(() => '<i></i>').join('');
  return {
    mission(c) {
      const stage = stageAt(c.retryAt);
      if (previous !== stage || (c.phase === 'ready' && until !== 7)) {
        previous = stage;
        until = c.time + 7;
        tip.innerHTML = '<div>' + strip + '</div>' + stage.tip;
        [...tip.querySelectorAll('i')].forEach((node, i) => node.classList.toggle('past', i <= stage.index));
      }
      tip.hidden = c.time > until || !get('kit').hidden;
      return stage.index + 1 + ' / ' + stations.length + ' · ' + stage.name;
    },
    dialog(c, paused) {
      const stage = stageAt(c.retryAt),
        won = c.phase === 'finished';
      title.textContent = 'Salt to Summit  /  ' + (won ? 'Training complete' : stage.name);
      get('title').textContent = won ? 'Camp reached' : paused ? 'Paused' : c.reason;
      get('summary').textContent = won
        ? 'You made it from the beach to the rainforest. ' +
          (c.retries ? c.retries + ' retries.' : 'No retries.')
        : 'Stage ' +
          (stage.index + 1) +
          ' of 7. ' +
          stage.tip +
          ' Backspace gives you a fresh vehicle at this marker.';
      get('again').textContent = won ? 'Drive again' : 'Retry section';
      beach.hidden = won || stage.index === 0;
    },
  };
}
