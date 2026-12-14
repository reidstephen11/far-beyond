import { sections } from './sections.js';
const storeKey = (s) => 'cape.playground.v1.' + s.key;
export function readNote(s) {
  try {
    return localStorage.getItem(storeKey(s)) || '';
  } catch {
    return '';
  }
}
export function noteField(s) {
  const row = document.createElement('label');
  row.className = 'driver-note';
  const caption = document.createElement('span'),
    field = document.createElement('textarea'),
    status = document.createElement('em');
  caption.textContent = s.label + ' · ' + s.name;
  field.placeholder = 'What looked right? How did it drive?';
  field.rows = 2;
  field.value = readNote(s);
  status.textContent = field.value ? 'Saved here' : 'Private to this browser';
  field.oninput = () => {
    try {
      localStorage.setItem(storeKey(s), field.value);
      status.textContent = 'Saved here';
    } catch {
      status.textContent = 'Unable to save';
    }
  };
  row.append(caption, status, field);
  return row;
}
export function target(s) {
  const url = new URL('crossing.html', location.href);
  url.search = location.search;
  url.searchParams.set('run', s.key);
  url.hash = location.hash;
  return url.href;
}
export function shortcut(event) {
  if (
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.repeat ||
    event.target.matches('input,textarea')
  )
    return false;
  const section = sections[Number(event.key) - 1];
  if (!section) return false;
  location.assign(target(section));
  return true;
}
