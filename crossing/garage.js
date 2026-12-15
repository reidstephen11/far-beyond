import { glass } from '../glasshouse/route.js';
import './garage.css';

const fleet = [
  ['shortie', 'FJ40', 'Toyota Land Cruiser FJ40', '4.2 L petrol six', 'Automatic'],
  ['perentie', 'Perentie', 'Land Rover Perentie', '3.9 L diesel', 'Manual'],
  ['triton', 'PPM Triton', 'Mitsubishi Triton', 'PPM service canopy', 'Manual'],
  ['rodeo', 'Rodeo', 'Holden Rodeo LX', '3.0 L turbo diesel', 'Manual'],
  ['ranger', 'Wildtrak', 'Ford Ranger Wildtrak', '3.0 L V6 turbo diesel', 'Automatic'],
];

export async function chooseVehicle() {
  const url = new URL(location.href);
  if (glass) document.title = 'Far Beyond Driven · Glasshouse';
  const requested = url.searchParams.get('vehicle');
  const direct = fleet.find(([id]) => id === requested);
  if (direct) return direct[0];

  const get = (id) => document.getElementById(id);
  const garage = get('garage');
  for (const track of ['wire', 'glass']) {
    const link = new URL(url);
    link.searchParams.delete('start');
    if (track === 'glass') link.searchParams.set('track', 'glasshouse');
    else link.searchParams.delete('track');
    get(track).href = link.href;
    if ((track === 'glass') === glass) get(track).setAttribute('aria-current', 'page');
  }
  const tv = window.tvConvoy;
  async function host() {
    const panel = get('convoy');
    const link = await tv.host(glass ? 'glasshouse' : 'ridge');
    if (!link) {
      panel.textContent = 'Wi-Fi unavailable · Solo drive';
      return;
    }
    panel.textContent = 'Join on home Wi-Fi   ' + link;
    url.searchParams.set('room', 'convoy');
    history.replaceState(null, '', url);
    for (const tab of ['wire', 'glass']) {
      const dest = new URL(get(tab).href);
      dest.searchParams.set('room', 'convoy');
      get(tab).href = dest.href;
    }
  }
  if (tv) {
    const panel = document.createElement('button');
    panel.id = 'convoy';
    panel.textContent = '△ / Y   Host convoy on home Wi-Fi';
    panel.onclick = host;
    const legend = document.createElement('aside');
    legend.id = 'pad-legend';
    legend.textContent = '↑ ↓   Track      ← →   Vehicle      ✕ / A   Drive';
    garage.append(panel, legend);
    if (url.searchParams.has('room')) await host();
  }
  const version = get('game-version');
  version.textContent = __GAME_VERSION__;
  version.title = __BUILD_LABEL__;
  const buttons = fleet.map(([id, label, name]) => {
    const button = document.createElement('button');
    button.setAttribute('aria-label', name);
    button.innerHTML = '<span class="rig-shot"></span><span>' + label + '</span>';
    button.firstChild.style.backgroundImage = 'url("./garage/' + id + '.webp")';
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
    get('preview').src = './garage/' + id + '.webp';
    get('rig-name').textContent = name;
    get('rig-details').textContent = engine + '   /   ' + gearbox;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(index === i)));
  }
  buttons.forEach((b, i) => (b.onclick = () => show(i)));
  show(index);
  get('trail-start').textContent = glass
    ? 'Two forks · Three finishes'
    : url.searchParams.get('start') === 'climb'
      ? 'Big Red'
      : 'Paperbark Crossing';
  get('load').hidden = true;
  garage.hidden = false;
  await new Promise((resolve) => {
    function start() {
      clearInterval(timer);
      window.removeEventListener('keydown', keys);
      resolve();
    }
    function keys(e) {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (!e.repeat && ['ArrowUp', 'ArrowDown'].includes(e.key)) {
        get(glass ? 'wire' : 'glass').click();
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
        !document.activeElement.matches('a')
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
          if (action === 'track') get(glass ? 'wire' : 'glass').click();
          else if (action === 'host') host();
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
  url.searchParams.set('vehicle', id);
  history.replaceState(null, '', url);
  return id;
}
