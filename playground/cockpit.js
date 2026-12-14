import { run, sections } from './sections.js';
import { noteField, shortcut, target } from './notes.js';
import './cockpit.css';
export function fieldControls() {
  const other = sections[run.index ^ 1];
  const menu = new URL('playground.html', location.href);
  menu.search = location.search;
  menu.searchParams.delete('run');
  document.title = run.label + ' · ' + run.name + ' | Over the Cape';
  document.getElementById('load').textContent = run.label.toUpperCase() + ' / ' + run.name.toUpperCase();
  const panel = document.getElementById('dialog');
  panel.classList.add('testing');
  panel.querySelector('small').textContent = 'Over the Cape  /  ' + run.label;
  const link = (to, text) => {
    const a = document.createElement('a');
    a.href = to;
    a.textContent = text;
    return a;
  };
  const nav = document.createElement('div');
  nav.className = 'test-links';
  nav.append(link(menu, 'All sections'), link(target(other), 'Try ' + other.label + '  →'));
  panel.append(noteField(run), nav);
  const bar = document.createElement('div');
  bar.id = 'switch-run';
  bar.append(link(menu, '‹  Playground'), link(target(other), 'Swap A/B'));
  document.getElementById('hud').append(bar);
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('textarea') || e.metaKey || e.ctrlKey || e.altKey || e.repeat || shortcut(e)) return;
    if (e.code === 'KeyB') location.assign(target(other));
    if (e.code === 'KeyG') location.assign(menu);
  });
  return (c, paused) => {
    const cleared = c.phase === 'finished';
    document.getElementById('title').textContent = paused ? run.name : cleared ? 'Section clear' : c.reason;
    document.getElementById('summary').textContent = cleared
      ? run.name + ' · 40 m in ' + c.time.toFixed(1) + ' seconds'
      : run.hint;
  };
}
