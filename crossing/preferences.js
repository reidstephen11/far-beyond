import { offeredQualities, qualityFor, shownQuality } from '../src/data/quality.ts';
import { isTouchDevice } from '../src/ui/touchControls.ts';
import { setVolumes } from './sound.js';
import three from '../node_modules/three/LICENSE?raw';
import rapier from '../node_modules/@dimforge/rapier3d-compat/LICENSE?raw';
import barlow from '../node_modules/@fontsource/barlow/LICENSE?raw';
import condensed from '../node_modules/@fontsource/barlow-condensed/LICENSE?raw';
import semiCondensed from '../node_modules/@fontsource/barlow-semi-condensed/LICENSE?raw';
import oswald from '../node_modules/@fontsource/oswald/LICENSE?raw';
import './preferences.css';

const KEY = 'far-beyond-settings';
const defaults = {
  masterVolume: 80,
  engineVolume: 80,
  ambienceVolume: 70,
  picture: 'medium',
  difficulty: 'assisted',
  gearbox: 'automatic',
  intros: true,
};
const difficulties = {
  assisted: { name: 'Assisted', detail: 'Low range softens the suspension and adds wheel travel.' },
  realistic: { name: 'Realistic', detail: 'Low range leaves the suspension and wheel travel unchanged.' },
};
const phone = isTouchDevice();
// Manual works the clutch for the driver, like Over the Cape: pick the gear, no stalling.
const gearboxes = {
  automatic: {
    name: 'Automatic',
    detail: 'The truck changes gear itself. Hold brake when stopped to reverse.',
  },
  manual: {
    name: 'Manual',
    detail: phone
      ? 'Change gear with the ▼ ▲ buttons on screen. Go down through N to R to reverse.'
      : 'Change gear with . and , or the D-pad ← →. Go down through N to R to reverse.',
  },
};
const levels = offeredQualities(phone);
const labels = { low: 'Low', medium: 'Auto', high: 'High' };
const captions = {
  low: 'Simpler shadows and less distant detail for smoother driving.',
  medium: 'Adjust the picture automatically as you drive.',
  high: 'Draw a sharper picture on a fast computer.',
};
const volumes = { masterVolume: 'Master', engineVolume: 'Engine', ambienceVolume: 'Surroundings' };
const options = { ...defaults };
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
  for (const k of Object.keys(volumes)) {
    if (Number.isInteger(saved[k]) && saved[k] >= 0 && saved[k] <= 100) options[k] = saved[k];
  }
  if (Object.hasOwn(labels, saved.picture)) options.picture = shownQuality(saved.picture, phone);
  if (typeof saved.difficulty === 'string' && Object.hasOwn(difficulties, saved.difficulty))
    options.difficulty = saved.difficulty;
  if (typeof saved.gearbox === 'string' && Object.hasOwn(gearboxes, saved.gearbox))
    options.gearbox = saved.gearbox;
  if (typeof saved.intros === 'boolean') options.intros = saved.intros;
} catch {}

// Auto keeps each track's original pixel budget. Only the 3D scene changes resolution.
export function pictureRatio(normal, width, height) {
  const preset = qualityFor(options.picture, phone);
  if (options.picture === 'low')
    return Math.min(
      normal * 0.78,
      preset.pixelRatio,
      Math.sqrt((phone ? 320000 : 950000) / (width * height)),
    );
  if (options.picture === 'high')
    return Math.max(normal, Math.min(preset.pixelRatio, normal * 1.3, Math.sqrt(3200000 / (width * height))));
  return normal;
}

const panel = document.createElement('dialog');
panel.id = 'preferences';
panel.setAttribute('aria-labelledby', 'preferences-title');
panel.innerHTML = `
  <header><div><small>Far Beyond Driven</small><h2 id="preferences-title">Settings</h2></div>
    <button type="button" id="preferences-done">Done</button></header>
  <section id="preferences-main">
    <fieldset id="difficulty" aria-describedby="difficulty-caption difficulty-next">
      <legend>Difficulty</legend>
      <div class="choices">${Object.entries(difficulties)
        .map(([key, mode]) => `<button type="button" data-difficulty="${key}">${mode.name}</button>`)
        .join('')}</div>
      <p id="difficulty-caption" aria-live="polite"></p>
      <p id="difficulty-next" role="status" hidden></p>
    </fieldset>
    <fieldset id="gearbox"><legend>Gearbox</legend>
      <div class="choices">${Object.entries(gearboxes)
        .map(([k, g]) => `<button type="button" data-gearbox="${k}">${g.name}</button>`)
        .join('')}</div>
      <p id="gearbox-caption" aria-live="polite"></p>
    </fieldset>
    <fieldset id="sound-levels"><legend>Sound</legend>
      ${Object.entries(volumes)
        .map(
          ([k, label]) => `<label for="${k}"><span>${label}</span>
      <input type="range" id="${k}" min="0" max="100" step="5"><output for="${k}"></output></label>`,
        )
        .join('')}
    </fieldset>
    <fieldset><legend>Picture quality</legend>
      <div class="choices">${levels.map((k) => `<button type="button" data-level="${k}">${labels[k]}</button>`).join('')}</div>
      <p id="picture-caption"></p>
    </fieldset>
    <fieldset><legend>Intros</legend>
      <div class="choices"><button type="button" data-intros="true">On</button><button type="button" data-intros="false">Off</button></div>
      <p>The film when the game opens, and the look around before each track.</p>
    </fieldset>
    <footer><button type="button" id="about-game">About &amp; credits</button><button type="button" id="defaults">Restore defaults</button></footer>
    <p class="save-warning" role="status" hidden></p>
  </section>
  <section id="preferences-about" hidden>
    <p class="version">Far Beyond Driven · ${__GAME_VERSION__}<br>${__BUILD_LABEL__}</p>
    <p>Off-road drives in Australia and Utah. The routes and challenges are fictional.</p>
    <h3>Track map and Glasshouse skyline</h3>
    <p>Map boundaries from <a href="https://www.naturalearthdata.com/" target="_blank" rel="noopener">Natural Earth</a>. The pins mark regions. Mt Coramba inspired part of Wire Ridge. Trial Harbour represents Tasmania’s west coast.</p>
    <p>Adapted from <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen Terrain Tiles</a>. Australian terrain © Commonwealth of Australia (Geoscience Australia) 2017, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Global elevation data from NASA, NGA and USGS.</p>
    <h3>Gear change sound</h3>
    <p>Made from public domain recordings by BigSoundBank and Joseph Sardin, by way of <a href="https://github.com/Leonxlnx/earshot" target="_blank" rel="noopener">earshot</a> by Leon Lin (MIT Licence).</p>
    <h3>Rock, rain, starters and birds</h3>
    <p>Rock scraping, rain and starter motors are made from public domain recordings, also from earshot. The kookaburras are a public domain <a href="https://freesound.org/people/Sassaby/sounds/427327/" target="_blank" rel="noopener">recording</a> by Sassaby.</p>
    <p>The magpie is cut and cleaned up from <a href="https://freesound.org/people/digifishmusic/sounds/42189/" target="_blank" rel="noopener">Australian Magpie - Gymnorhina Tibicen - Carroling</a> by digifishmusic, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>.</p>
    <h3>Intro music</h3>
    <p>Arranged from orchestra recordings in <a href="https://github.com/sgossner/VSCO-2-CE" target="_blank" rel="noopener">VSCO 2 Community Edition</a> and the <a href="https://github.com/sgossner/VCSL" target="_blank" rel="noopener">Versilian Community Sample Library</a>, both public domain, with effects from earshot.</p>
    <h3>Software and type</h3>
    <p>Three.js draws the world. Rapier simulates the trucks and terrain. The Barlow Project supplied Barlow, Barlow Condensed and Barlow Semi Condensed. The Oswald Project supplied Oswald.</p>
  </section>`;
document.body.append(panel);
const find = (selector) => panel.querySelector(selector);
const main = find('#preferences-main'),
  about = find('#preferences-about'),
  done = find('#preferences-done');
for (const [label, text] of [
  ['Three.js · MIT', three],
  ['Rapier · Apache 2.0', rapier],
  ['Barlow · SIL Open Font Licence', barlow],
  ['Barlow Condensed · SIL Open Font Licence', condensed],
  ['Barlow Semi Condensed · SIL Open Font Licence', semiCondensed],
  ['Oswald · SIL Open Font Licence', oswald],
]) {
  const row = document.createElement('details'),
    title = document.createElement('summary'),
    body = document.createElement('pre');
  title.textContent = label;
  body.textContent = text;
  row.append(title, body);
  about.append(row);
}
let context = {};
function renderDifficulty() {
  const mode = difficulties[options.difficulty];
  for (const b of panel.querySelectorAll('[data-difficulty]'))
    b.setAttribute('aria-pressed', String(b.dataset.difficulty === options.difficulty));
  find('#difficulty-caption').textContent = mode.detail;
  const next = find('#difficulty-next');
  next.hidden = !context.currentRun || context.currentRun === options.difficulty;
  next.textContent = next.hidden
    ? ''
    : `This run stays ${difficulties[context.currentRun].name}. ${mode.name} starts on retry.`;
  const badge = document.getElementById('garage-difficulty');
  if (badge) badge.textContent = mode.name;
}
const gearboxListeners = new Set();
function render() {
  for (const b of panel.querySelectorAll('[data-gearbox]'))
    b.setAttribute('aria-pressed', String(b.dataset.gearbox === options.gearbox));
  find('#gearbox-caption').textContent = gearboxes[options.gearbox].detail;
  for (const name of Object.keys(volumes)) {
    find('#' + name).value = options[name];
    find('output[for=' + name + ']').value = options[name] + '%';
    find('#' + name).setAttribute('aria-valuetext', options[name] + '%');
  }
  for (const b of panel.querySelectorAll('[data-level]'))
    b.setAttribute('aria-pressed', String(b.dataset.level === options.picture));
  for (const b of panel.querySelectorAll('[data-intros]'))
    b.setAttribute('aria-pressed', String(b.dataset.intros === String(options.intros)));
  find('#picture-caption').textContent = captions[options.picture];
  setVolumes(options.masterVolume / 100, options.engineVolume / 100, options.ambienceVolume / 100);
}
function change(values) {
  const { picture, difficulty, gearbox } = options;
  Object.assign(options, values);
  render();
  if (picture !== options.picture) context.onPicture?.();
  if (gearbox !== options.gearbox) for (const fn of gearboxListeners) fn(options.gearbox);
  if (difficulty !== options.difficulty) {
    renderDifficulty();
    if (!context.currentRun) context.onDifficulty?.(options.difficulty);
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(options));
  } catch {
    const warning = find('.save-warning');
    warning.textContent = 'These settings will last until you close this page.';
    warning.hidden = false;
  }
}
for (const k of Object.keys(volumes))
  find('#' + k).oninput = (e) => change({ [k]: e.currentTarget.valueAsNumber });
for (const b of panel.querySelectorAll('[data-level]'))
  b.onclick = () => change({ picture: b.dataset.level });
for (const b of panel.querySelectorAll('[data-difficulty]'))
  b.onclick = () => change({ difficulty: b.dataset.difficulty });
for (const b of panel.querySelectorAll('[data-gearbox]'))
  b.onclick = () => change({ gearbox: b.dataset.gearbox });
for (const b of panel.querySelectorAll('[data-intros]'))
  b.onclick = () => change({ intros: b.dataset.intros === 'true' });
find('#defaults').onclick = () => change(defaults);
function showCredits(show) {
  main.hidden = show;
  about.hidden = !show;
  find('h2').textContent = show ? 'About & credits' : 'Settings';
  done.textContent = show ? 'Back' : 'Done';
  panel.scrollTop = 0;
  if (panel.open) (show ? done : find('#about-game')).focus({ preventScroll: true });
}
function back() {
  if (about.hidden) panel.close();
  else showCredits(false);
}
done.onclick = back;
find('#about-game').onclick = () => showCredits(true);
panel.oncancel = (e) => {
  e.preventDefault();
  back();
};
// Leave arrow keys on the sliders. Keep game and garage shortcuts out of the dialog.
panel.onkeydown = (e) => e.stopPropagation();
render();
renderDifficulty();
export const preferences = {
  get difficulty() {
    return options.difficulty;
  },
  difficultyName(key) {
    return difficulties[key].name;
  },
  get intros() {
    return options.intros;
  },
  /** Master volume, 0 to 1. */
  get volume() {
    return options.masterVolume / 100;
  },
  get low() {
    return options.picture === 'low';
  },
  get open() {
    return panel.open;
  },
  /** 'automatic' or 'manual'. */
  get gearbox() {
    return options.gearbox;
  },
  /** Call fn(mode) whenever the gearbox setting changes, from the garage or Pause. */
  onGearbox(fn) {
    gearboxListeners.add(fn);
  },
  show(settings = {}) {
    context = settings;
    renderDifficulty();
    showCredits(false);
    panel.showModal();
    panel.scrollTop = 0;
  },
  pad(action) {
    const focus = document.activeElement;
    if (action === 'back') return back();
    if (action === 'drive') return focus?.click();
    if (!action.startsWith('Arrow')) return;
    const dir = action === 'ArrowUp' || action === 'ArrowLeft' ? -1 : 1;
    if (focus?.type === 'range' && (action === 'ArrowLeft' || action === 'ArrowRight')) {
      if (dir > 0) focus.stepUp();
      else focus.stepDown();
      focus.dispatchEvent(new Event('input'));
      return;
    }
    const items = [...panel.querySelectorAll('button,input,summary,a')].filter((el) => el.offsetWidth);
    items[(items.indexOf(focus) + dir + items.length) % items.length]?.focus();
  },
};
