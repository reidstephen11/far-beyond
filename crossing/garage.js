import { fraser } from '../fraser/route.js';
import { tas, offline as blackwater } from '../tasmania/route.js';
import { logbook, imageFor } from '../tasmania/menu.js';
import { glass } from '../glasshouse/route.js';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow/latin-600.css';
import './garage.css';
import { profile } from './profiles.js';
import { challenges, challengeIds } from '../challenges/challenge.js';
import '../challenges/challenge.css';

const photos = import.meta.glob('../fraser/garage/*.jpg', { eager: true, query: '?url', import: 'default' });
export const offline = blackwater || import.meta.env.MODE === 'fraser';
const fleet = [
  ['shortie', 'FJ40', 'Toyota Land Cruiser FJ40', '4.2 L petrol six', 'Automatic'],
  ['perentie', 'Perentie', 'Land Rover Perentie', '3.9 L diesel', 'Manual'],
  ['triton', 'PPM Triton', 'Mitsubishi Triton', 'PPM service canopy', 'Manual'],
  ['rodeo', 'Rodeo', 'Holden Rodeo LX', '3.0 L turbo diesel', 'Manual'],
  ['ranger', 'Wildtrak', 'Ford Ranger Wildtrak', '3.0 L V6 turbo diesel', 'Automatic'],
  ['gq', 'Patrol', 'Nissan Patrol GQ', '4.2 L petrol six', 'Manual'],
  ['jeep', 'Jeep', 'Jeep Wrangler TJ', '4.0 L petrol six', '5-speed manual'],
];

export async function chooseVehicle() {
  const url = new URL(location.href);
  if (fraser) document.title = 'Far Beyond Driven · Fraser Island';
  if (tas) document.title = 'Far Beyond Driven · Tasmania | Blackwater Track';
  if (glass) document.title = 'Far Beyond Driven · Glasshouse';
  const requested = url.searchParams.get('vehicle');
  const direct = fleet.find(([id]) => id === requested);
  if (direct) return direct[0];

  const get = (id) => document.getElementById(id);
  const garage = get('garage');
  const tracks = ['wire', 'glass', 'tas', 'fraser'];
  const current = fraser ? 3 : tas ? 2 : glass ? 1 : 0;
  const moveRoute = (direction) => get(tracks[(current + direction + tracks.length) % tracks.length]).click();
  if (blackwater) logbook();
  else if (offline) {
    const routes = garage.querySelector('.tracks');
    routes.setAttribute('aria-label', 'Fraser Island');
    routes.innerHTML = `<h3>K’gari &nbsp; / &nbsp; 1.2 km</h3>
      <h2>Fraser Island</h2>
      <p>Lake McKenzie to Seventy Five Mile Beach</p>
      <p>Two creeks through the rainforest. Follow the poles over the dunes to the surf.</p>`;
    garage.classList.add('island');
  } else
    for (const track of tracks) {
      const link = new URL(url);
      link.searchParams.delete('start');
      if (track === 'fraser') link.searchParams.set('track', 'fraser');
      else if (track === 'tas') link.searchParams.set('track', 'tasmania');
      else if (track === 'glass') link.searchParams.set('track', 'glasshouse');
      else link.searchParams.delete('track');
      if (track !== 'wire') link.searchParams.delete('challenge');
      get(track).href = link.href;
      if (track === tracks[current]) get(track).setAttribute('aria-current', 'page');
    }
  const tv = window.tvConvoy;
  const legend = get('pad-legend');
  legend.textContent = offline
    ? '← →   Vehicle      Enter   Drive\nWASD   Steer and drive      L   Low range'
    : tv
      ? '← →   Vehicle      ↑ ↓   Route      ✕ / A   Drive'
      : '← →   Vehicle      ↑ ↓   Route      Enter   Drive';
  if (tv) garage.classList.add('tv');
  else if (url.searchParams.has('room'))
    get('join-info').textContent = 'Room   /   ' + url.searchParams.get('room');
  // Episode 1 challenges: solo, on Wire Ridge, from the river (challenges/PLAN.md).
  const pick = document.createElement('button');
  pick.id = 'challenge';
  legend.before(pick);
  function showChallenge() {
    pick.hidden = fraser || tas || glass || url.searchParams.has('room');
    if (pick.hidden) url.searchParams.delete('challenge');
    const def = challenges[url.searchParams.get('challenge')] ?? null;
    if (def && url.searchParams.get('start') === 'climb') {
      url.searchParams.delete('start');
      get('wire-start').textContent = 'Paperbark Crossing to the hut';
    }
    pick.setAttribute('aria-pressed', String(!!def));
    pick.title = def ? def.rule : 'Choose a challenge';
    pick.innerHTML = '<span class="key"></span><span class="label">Challenge</span><b></b>';
    pick.querySelector('.key').textContent = tv ? 'R1 / RB' : 'C';
    pick.querySelector('b').textContent = def ? def.name : 'Free drive';
    if (!fraser && !tas && !glass) {
      const wire = new URL(get('wire').href);
      if (def) wire.searchParams.set('challenge', def.id);
      else wire.searchParams.delete('challenge');
      get('wire').href = wire.href;
    }
    history.replaceState(null, '', url);
  }
  function nextChallenge() {
    if (pick.hidden) return;
    const choices = [null, ...challengeIds];
    const next =
      choices[(Math.max(0, choices.indexOf(url.searchParams.get('challenge'))) + 1) % choices.length];
    if (next) url.searchParams.set('challenge', next);
    else url.searchParams.delete('challenge');
    showChallenge();
  }
  pick.onclick = nextChallenge;
  let switching = false;
  async function setMode(room) {
    if (switching) return;
    switching = true;
    const wifi = get('convoy'),
      crew = get('crew');
    const old = url.searchParams.get('room');
    const info = get('join-info');
    info.textContent = 'Solo';
    try {
      if (room === 'convoy') {
        const link = await tv.host(fraser ? 'fraser' : tas ? 'tasmania' : glass ? 'glasshouse' : 'ridge');
        if (link) info.textContent = 'Join on home Wi-Fi   ' + link;
        else {
          room = null;
          info.textContent = 'Wi-Fi unavailable · Solo drive';
        }
      } else {
        if (old === 'convoy') await tv.host(null);
        if (room) info.textContent = 'Room   /   ' + room;
      }
    } catch {
      room = null;
      info.textContent = 'Wi-Fi unavailable · Solo drive';
    }
    switching = false;
    showChallenge();
    wifi.setAttribute('aria-pressed', String(room === 'convoy'));
    crew.setAttribute('aria-pressed', String(Boolean(room && room === tv.crew)));
    for (const tab of [null, ...tracks]) {
      const dest = tab ? new URL(get(tab).href) : url;
      if (room) dest.searchParams.set('room', room);
      else dest.searchParams.delete('room');
      if (tab) get(tab).href = dest.href;
    }
    history.replaceState(null, '', url);
  }
  function toggle(room) {
    return setMode(room === url.searchParams.get('room') ? null : room);
  }
  if (tv) {
    const modes = document.createElement('div');
    modes.id = 'tv-modes';
    modes.innerHTML = `<button id="crew" aria-pressed="false">□ / X   Online multiplayer</button>
      <button id="convoy" aria-pressed="false">△ / Y   Home Wi-Fi</button>
`;
    get('controls').prepend(modes);
    get('join-info').textContent = 'Solo';
    get('crew').hidden = !tv.crew;
    get('crew').onclick = () => toggle(tv.crew);
    get('convoy').onclick = () => toggle('convoy');
    const room = url.searchParams.get('room');
    if (room) await setMode(room === tv.crew || room === 'convoy' ? room : null);
  }
  const version = get('game-version');
  version.textContent = __GAME_VERSION__;
  version.title = __BUILD_LABEL__;
  const buttons = fleet.map(([id, label, name]) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', name);
    button.innerHTML = profile(id) + '<span>' + label + '</span>';
    get('fleet').append(button);
    return button;
  });
  let index = 0;
  try {
    index = Math.max(
      0,
      fleet.findIndex(([id]) => id === localStorage.getItem('far-beyond-rig')),
    );
  } catch {}
  function show(next) {
    index = (next + fleet.length) % fleet.length;
    const [id, , name, engine, gearbox] = fleet[index];
    get('preview').src = fraser
      ? photos['../fraser/garage/' + id + '.jpg']
      : tas
        ? imageFor(id)
        : './garage/' + id + '.webp';
    get('rig-name').textContent = name;

    get('preview').animate?.(
      [
        { opacity: 0.66, transform: 'scale(1.013)' },
        { opacity: 1, transform: 'scale(1)' },
      ],
      { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 340, easing: 'ease-out' },
    );
    get('rig-details').textContent = engine + '  ·  ' + gearbox;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)));
  }
  buttons.forEach((b, i) => (b.onclick = () => show(i)));
  show(index);
  if (!fraser && !tas && !glass && url.searchParams.get('start') === 'climb')
    get('wire-start').textContent = 'From Big Red';
  showChallenge();
  get('load').hidden = true;
  garage.hidden = false;
  // The menu is drawn at one fixed size per screen shape (see garage.css) and scaled to fit.
  const sheet = garage.querySelector('.sheet');
  function fit() {
    const z = Math.min(innerWidth / sheet.offsetWidth, innerHeight / sheet.offsetHeight);
    garage.style.setProperty('--z', String(Math.round(z * 1000) / 1000));
  }
  fit();
  window.addEventListener('resize', fit);
  await new Promise((resolve) => {
    function start() {
      if (switching) return;
      clearInterval(timer);
      window.removeEventListener('keydown', keys);
      window.removeEventListener('resize', fit);
      resolve();
    }
    function keys(e) {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (!e.repeat && e.key.toLowerCase() === 'c') {
        nextChallenge();
        return;
      }
      if (!offline && !e.repeat && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        moveRoute(e.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        show(index + (e.key === 'ArrowRight' ? 1 : -1));
        if (buttons.includes(document.activeElement)) buttons[index].focus();
      } else if (
        e.key === 'Enter' &&
        !e.repeat &&
        !buttons.includes(document.activeElement) &&
        !document.activeElement.matches('a,#tv-modes button')
      ) {
        e.preventDefault();
        start();
      }
    }
    window.addEventListener('keydown', keys);
    get('start-drive').onclick = start;
    // Keep gamepad play available from the title. Require a fresh press.
    let last = null;
    function poll() {
      const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
      if (pad) {
        const pressed = (i) => pad.buttons[i]?.pressed;
        const action =
          pressed(12) || pressed(13)
            ? 'track'
            : pressed(5)
              ? 'challenge'
              : tv?.crew && pressed(2)
                ? 'crew'
                : tv && pressed(3)
                  ? 'host'
                  : pressed(0) || pressed(9)
                    ? 'drive'
                    : pressed(14) || pad.axes[0] < -0.6
                      ? -1
                      : pressed(15) || pad.axes[0] > 0.6
                        ? 1
                        : 0;
        if (last === 0 && action) {
          if (action === 'track') {
            if (!offline) moveRoute(pressed(13) ? 1 : -1);
          } else if (action === 'challenge') nextChallenge();
          else if (action === 'host') toggle('convoy');
          else if (action === 'crew') toggle(tv.crew);
          else if (action === 'drive') start();
          else show(index + action);
        }
        last = action;
      }
    }
    const timer = setInterval(poll, 65);
  });
  get('load').hidden = false;
  const id = fleet[index][0];
  try {
    localStorage.setItem('far-beyond-rig', id);
  } catch {}
  if (offline) return id;
  url.searchParams.set('vehicle', id);
  history.replaceState(null, '', url);
  return id;
}
