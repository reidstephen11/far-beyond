import { challenges, explain, requested, unavailable } from './challenge.js';

// Each row is a group on the wide layout. Portrait phones get one continuous list.
import { track, finish, wire } from './track.js';
const groups = [
  ['Personal bests', 'Time breaks a tie', ['hutrun', 'clean', 'fumes']],
  ['Restrictions', 'Fastest to ' + finish, ['opendiffs', 'barehands', 'highrange']],
  ['Breakdowns', 'The fault is there from the start', ['cv', 'leak', 'fan', 'alternator']],
];

const paths = {
  flag: 'M5 21V4c5-5 9 5 15 0v10c-6 5-10-5-15 0',
  free: 'M4 21 9 3m6 0 5 18M12 4v2m0 4v3m0 4v4',
  hutrun: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 2h4m-2 0v4m6 2 2-2m-8 8 3-4',
  clean: 'M12 2 3 6v5q0 7 9 11 9-4 9-11V6ZM8 12l3 3 5-6',
  fumes: 'M3 21h12M5 21V3h8v18M5 10h8m0 3h2q2 0 2 2v2a2 2 0 0 0 4 0V8l-4-4m1 1v4q0 2 3 2',
  opendiffs: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm2 0V6a4 4 0 0 1 8 0m-4 8v3',
  barehands: 'M4 3h16v8H4ZM1 5v4m22-4v4M8 4v6m4-6v6m4-6v6m-4 1v4a3 3 0 1 1-3 3',
  highrange: 'M5 5v14m7-14v14m7-14v14M5 12h14M3 5h4m3 0h4m3 0h4',
  cv: 'M2 8v8m1-4h5l2-3m12-1v8m-1-4h-5l-2 3M14 2l-3 5m2 10-3 5',
  leak: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-5 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21h16',
  fan: 'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-4-1C3 0 23 0 13 10m0 4C6 25 0 6 10 13m4-2c13 0 1 16-1 3',
  alternator: 'M2 7h20v13H2Zm3 0V4h3v3m8 0V4h3v3M5 13h4m6 0h4m-2-2v4',
};

const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;

/** The URL holds the committed choice. Looking around the menu never changes a drive. */
export function challengePicker({ garage, url, tv, legend, vehicle }) {
  const trigger = document.createElement('button');
  trigger.id = 'challenge';
  trigger.setAttribute('aria-haspopup', 'dialog');
  trigger.innerHTML = `${icon('flag')}<span><span>Challenges</span><b></b></span>
    <kbd>${tv ? 'R1 / RB' : 'C'}</kbd><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
  legend.before(trigger);

  const dialog = document.createElement('dialog');
  dialog.id = 'challenges';
  dialog.setAttribute('aria-labelledby', 'choose-title');
  dialog.innerHTML = `<header>
    <div><small></small><h2 id="choose-title">Choose a challenge</h2></div>
    <button data-run="free">${icon('free')}Free play</button>
    <button aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5"/></svg></button>
    </header>`;
  garage.append(dialog);
  const close = () => dialog.close();
  dialog.querySelector('[aria-label="Close"]').onclick = close;
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
      close();
  };
  for (const [title, note, ids] of groups) {
    const section = document.createElement('section');
    section.innerHTML = `<h3>${title}<span>${note}</span></h3><div>${ids
      .map(
        (id) =>
          `<button data-run="${id}">${icon(id)}<span><b>${challenges[id].name}</b><small></small></span></button>`,
      )
      .join('')}</div>`;
    dialog.append(section);
  }
  const footer = document.createElement('footer');
  footer.textContent = tv
    ? 'D-pad   Move     ✕ / A   Choose     ○ / B   Back'
    : '↑ ↓ ← →   Move     Enter   Choose     Esc   Back';
  dialog.append(footer);
  const choices = [...dialog.querySelectorAll('[data-run]')];
  const drive = garage.querySelector('#start-drive span');

  function select(id) {
    if (id === 'free') url.searchParams.delete('challenge');
    else url.searchParams.set('challenge', id);
    refresh();
    close();
    garage.querySelector('#start-drive').focus();
  }
  for (const button of choices) button.onclick = () => select(button.dataset.run);

  function blocked(def = requested(url.searchParams)) {
    return !!unavailable({ def, vehicle: vehicle()[0] });
  }
  function refresh() {
    trigger.hidden = url.searchParams.has('room');
    const params = url.searchParams;
    const active = trigger.hidden ? null : requested(params);
    if (!active) params.delete('challenge');
    if (active) {
      params.delete('start');
      if (wire) garage.querySelector('#wire-start').textContent = 'Paperbark Crossing to the hut';
    }
    for (const wire of garage.querySelectorAll('.tracks a')) {
      const link = new URL(wire.href);
      if (active) link.searchParams.set('challenge', active.id);
      else link.searchParams.delete('challenge');
      wire.href = link.href;
    }
    history.replaceState(null, '', url);
    describe();
  }
  function describe() {
    const def = requested(url.searchParams);
    const conflict = blocked(def);
    drive.textContent = conflict ? 'Change run' : 'Drive';
    trigger.classList.toggle('scored', !!def);
    trigger.querySelector('span span').textContent = conflict ? 'Unavailable' : 'Challenges';
    trigger.querySelector('b').textContent = def?.name ?? 'Free play';
  }
  function open() {
    if (trigger.hidden || dialog.open) return;
    const [truck, name] = vehicle();
    const current = requested(url.searchParams)?.id ?? 'free';
    dialog.querySelector('header small').textContent = track + '   /   ' + name;
    for (const button of choices) {
      const id = button.dataset.run;
      const def = challenges[id];
      button.setAttribute('aria-pressed', String(id === current));
      if (!def) continue;
      button.disabled = blocked(def);
      button.querySelector('small').textContent = button.disabled
        ? 'Unavailable in the ' + name
        : explain(def, truck, 'rule');
    }
    dialog.showModal();
    (dialog.querySelector('[aria-pressed="true"]:enabled') ?? choices[0]).focus();
  }
  trigger.onclick = open;

  // Use the actual layout so turning a phone or resizing also changes arrow navigation.
  function move(key) {
    const enabled = choices.filter((b) => !b.disabled);
    const from = document.activeElement;
    const i = enabled.indexOf(from);
    if (i < 0) return enabled[0].focus();
    if (i === 0 && key === 'ArrowDown') return enabled[1].focus();
    const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : -1;
    if (key === 'ArrowLeft' || key === 'ArrowRight')
      return enabled[(i + step + enabled.length) % enabled.length].focus();
    const rows = [...new Set(enabled.map((b) => b.offsetTop))];
    const y = rows[(rows.indexOf(from.offsetTop) + step + rows.length) % rows.length];
    const distance = (b) =>
      Math.abs(b.offsetLeft + b.offsetWidth / 2 - (from.offsetLeft + from.offsetWidth / 2));
    enabled
      .filter((b) => b.offsetTop === y)
      .sort((a, b) => distance(a) - distance(b))[0]
      .focus();
  }
  function keys(e) {
    if (!dialog.open) return false;
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      move(e.key);
    } else if (e.key === 'c' || e.key === 'C' || e.key === 'Backspace') {
      e.preventDefault();
      if (!e.repeat) close();
    }
    return true;
  }
  function pad(action) {
    if (action === 'back' || action === 'challenge') close();
    else if (action === 'drive') document.activeElement.click();
    else if (action.startsWith('Arrow')) move(action);
  }
  return { open, refresh, describe, blocked, keys, pad, dialog };
}
