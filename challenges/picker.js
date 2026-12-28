import { challenges, explain, requested, unavailable } from './challenge.js';

import { returnTrip } from '../crossing/return.js';
import { track, finish } from './track.js';
import { heightScored } from './height.js';

// Each row is a group on the wide layout. Portrait phones get one continuous list.
const groups = [
  [
    'Personal bests',
    heightScored ? 'The highest point counts' : 'Time breaks a tie',
    ['hutrun', 'clean', 'fumes', 'boat'],
  ],
  [
    'Restrictions',
    heightScored ? 'The highest point counts' : 'Fastest to ' + finish,
    ['opendiffs', 'barehands', 'highrange'],
  ],
  ['Breakdowns', 'The fault is there from the start', ['cv', 'leak', 'fan', 'alternator']],
];

const paths = {
  default:
    'M3 13a5 5 0 0 1 8-4 5 5 0 0 1 8 3 4 4 0 1 1 0 8H6a4 4 0 0 1-3-7Zm8-7a4 4 0 0 0-7 3M6 2v1M1 5l1 1m10-3-1 1',
  clear:
    'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  overcast: 'M6 19a5 5 0 0 1-1-9 7 7 0 0 1 13.6.8A4.1 4.1 0 1 1 19 19Z',
  fog: 'M4 10a4 4 0 0 1 3-3 5.5 5.5 0 0 1 10.5 0 4 4 0 0 1 3 3M2 14h13m4 0h3M5 18h15M2 22h6m4 0h5',
  rain: 'M5 14a4 4 0 0 1 .5-8 6.4 6.4 0 0 1 12.2.3A4 4 0 1 1 19 14M9 13l-3 6m8-6-4 9m8-5-2 4',
  storm: 'M6 14a4 4 0 1 1 0-8 6 6 0 0 1 11.5.4A4 4 0 1 1 19 14M13 10l-4 6h5l-4 7M5 18l-1 2m15-2-1 2',
  top: 'M2 17 6 8l15-2v11M6 8l6 1 9-1M12 9l4 8 5-9M2 17h20M6 20h12',
  paint: 'M4 3h13v6H4ZM17 6h4v6h-9v3m-2 0h4v7h-4Z',
  truck:
    'M2 17V9l3-5h9l3 6 5 1v6h-2m-4 0H8M2 17h2m4 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm12 0a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM2 10h15M10 4v6',
  direction: 'M3 7h18l-5-5m5 15H3l5 5',
  track: 'M8 4 15 7l7-3v13l-7 3-7-3-6 3V7ZM8 4v13m7-10v13',
  group: 'M3 21v-2a6 6 0 0 1 12 0v2M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 4a3.5 3.5 0 0 1 0 7m1 3q5 0 5 7',
  flag: 'M5 21V4c5-5 9 5 15 0v10c-6 5-10-5-15 0',
  free: 'M4 21 9 3m6 0 5 18M12 4v2m0 4v3m0 4v4',
  hutrun: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM10 2h4m-2 0v4m6 2 2-2m-8 8 3-4',
  boat: 'M1 7h14l1 4q-1 3-4 3H6Q2 13 1 7ZM8 7V3h4v4M18 6h4v5h-3v5M3 18h19M14 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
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

export const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[id]}"/></svg>`;

// Keep the local name on the clock and in the records, with one name in every menu.
export function challengeLabel(def, truck) {
  return def.id === 'hutrun' && def.score === 'time'
    ? ['Time trial', def.name + ' · Fastest to ' + (def.trip?.to ?? finish)]
    : [def.name, explain(def, truck, 'rule')];
}

/** The URL holds the committed choice. Looking around the menu never changes a drive. */
export function challengePicker({ garage, url, tv, vehicle, choose }) {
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
  for (const button of choices)
    button.onclick = () => {
      close();
      choose(button.dataset.run === 'free' ? null : button.dataset.run);
    };

  function open() {
    if (dialog.open) return;
    const [truck, name] = vehicle();
    const current = url.searchParams.has('room') ? null : (requested(url.searchParams)?.id ?? 'free');
    const trip = returnTrip(url.searchParams);
    dialog.querySelector('header small').textContent =
      track + '   /   ' + name + (trip ? '   /   Reverse' : '');
    if (!heightScored)
      dialog.querySelectorAll('section h3 span')[1].textContent = 'Fastest to ' + (trip?.to ?? finish);
    for (const button of choices) {
      const id = button.dataset.run;
      const def = requested(url.searchParams, id);
      button.setAttribute('aria-pressed', String(id === current));
      if (!def) continue;
      const [title, rule] = challengeLabel(def, truck);
      button.querySelector('b').textContent = title;
      button.disabled = !!unavailable({ def, vehicle: truck });
      button.querySelector('small').textContent = button.disabled
        ? heightScored
          ? 'Not on this hill'
          : 'Unavailable in the ' + name
        : rule;
    }
    dialog.showModal();
    (dialog.querySelector('[aria-pressed="true"]:enabled') ?? choices[0]).focus();
  }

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
  return { open, keys, pad, dialog };
}
