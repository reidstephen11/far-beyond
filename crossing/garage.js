import { expedition, country } from '../expeditions/route.js';
import { climbs } from '../expeditions/moab.js';
import { coffs } from '../coffs/route.js';
import { fraser } from '../fraser/route.js';
import { tas, offline as blackwater } from '../tasmania/route.js';
import { logbook, imageFor } from '../tasmania/menu.js';
import { glass } from '../glasshouse/route.js';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-800-italic.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/oswald/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import './garage.css';
import { framePhoto, spots } from './photoFrame.js';
import { trackPicker, courses, offered } from './postcards.js';
import { forecast, forecasts, trackWeather } from './weather.js';
import { preferences } from './preferences.js';
import { profile } from './profiles.js';
import { challenges, requested, unavailable } from '../challenges/challenge.js';
import { returnTrip, lookouts, returnDescription } from './return.js';
import { route, track } from '../challenges/track.js';
import { challengeLabel, challengePicker, icon } from '../challenges/picker.js';
import '../challenges/challenge.css';
import { introsOn, openingFilm } from './opening.js';
import { paintPreview } from './paintPreview.js';
import { paintColours, paintFor, stockPaint } from '../src/data/paintwork.ts';

const photos = import.meta.glob('../fraser/garage/*.webp', { eager: true, query: '?url', import: 'default' });
export const offline = blackwater || import.meta.env.MODE === 'fraser';
const fleet = [
  ['shortie', 'FJ40', 'Toyota Land Cruiser FJ40', '4.2 L petrol six', 'Automatic'],
  ['perentie', 'Perentie', 'Land Rover Perentie', '3.9 L diesel', 'Manual'],
  ['triton', 'PPM Triton', 'Mitsubishi Triton', 'PPM service canopy', 'Manual'],
  ['rodeo', 'Rodeo', 'Holden Rodeo LX', '3.0 L turbo diesel', 'Manual'],
  ['ranger', 'Wildtrak', 'Ford Ranger Wildtrak', '3.0 L V6 turbo diesel', 'Automatic'],
  ['gq', 'Patrol', 'Nissan Patrol GQ', '4.2 L petrol six', 'Manual'],
  ['jeep', 'Jeep', 'Jeep Wrangler TJ', '4.0 L petrol six', '5-speed manual'],
  ['sooty80', 'Sooty', 'Sooty MkII · 80 Series', '4.2 L turbo diesel six', '5-speed manual'],
  ['willys', 'Willys', 'Willys MB', '2.2 L Go Devil petrol four', '3-speed manual'],
  ['rangie', 'Range Rover', 'Range Rover two-door', '3.5 L petrol V8', '5-speed manual'],
  ['bronco', 'Bronco', '1972 Ford Bronco', '4.9 L petrol V8', '3-speed manual'],
  ['bigbronco', 'Bronco ’79', 'Ford Bronco 1979 trail rig', '545 ci big-block V8', '3-speed automatic'],
  ['f150', 'F-150', '1977 Ford F-150', '5.8 L petrol V8', '4-speed manual'],
  ['prado', 'Prado', 'LandCruiser Prado 120', '3.0 L turbo diesel', '5-speed automatic'],
  ['xlt', 'Ranger XLT', 'Ford Ranger XLT', '3.2 L turbo diesel five', '6-speed automatic'],
];

// The landscape is fixed at page load. Draw the whole run before navigating
// so the resulting link, retry and Main menu all refer to the same setup.
export function quickPlayURL(random = Math.random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const destination = offline ? route : pick(offered);
  const [vehicle] = pick(fleet);
  const runs = Object.values(challenges).filter((def) => !unavailable({ def, vehicle, route: destination }));
  const target = new URL(location.href);
  target.search = '';
  const params = target.searchParams;
  if (courses[destination].slug) params.set('track', courses[destination].slug);
  params.set('vehicle', vehicle);
  if (vehicle === 'willys') setTop(params, chosenTop(params));
  params.set('challenge', pick(runs).id);
  params.set('weather', pick(forecasts).id);
  if (destination === 'moab') params.set('obstacle', pick(climbs).id);
  // The open tracks have no direction to reverse.
  if (!['flinders', 'kimberley', 'salt', 'buckleys'].includes(destination) && random() < 0.5) {
    params.set('direction', 'reverse');
    if (destination === 'glass') params.set('lookout', pick(lookouts).id);
  }
  return target;
}

const tops = [
  ['open', 'Open', 'Windscreen up, no roof'],
  ['canvas', 'Canvas top', 'Windscreen up, open sides'],
  ['down', 'Windscreen down', 'Folded flat on the bonnet'],
];

function chosenTop(params) {
  // A shared link overrides this drive without overwriting the driver's preference.
  const top = params.get('top');
  if (top === 'canvas' || top === 'open') return top;
  if (params.get('screen') === 'down') return 'down';
  try {
    const saved = localStorage.getItem('far-beyond-willys-top');
    if (tops.some(([id]) => id === saved)) return saved;
  } catch {}
  return 'open';
}

const PAINT_KEY = 'far-beyond-paint';
/** The colour last chosen for each vehicle on this device: { shortie: 'red' }. */
function savedPaint() {
  try {
    const saved = JSON.parse(localStorage.getItem(PAINT_KEY));
    if (saved && typeof saved === 'object') return saved;
  } catch {}
  return {};
}

function setTop(params, style) {
  params.delete('screen');
  params.delete('top');
  if (style === 'down') params.set('screen', 'down');
  else if (style) params.set('top', style);
}

const get = (id) => document.getElementById(id);

function row(panel, id, symbol, label, title, detail) {
  const button = document.createElement('button');
  button.id = id;
  button.innerHTML =
    (panel === 'willys-tops' ? profile('willys', symbol) : icon(symbol)) +
    '<span><b></b><strong></strong><small></small></span>';
  button.querySelector('b').textContent = label;
  describe(button, title, detail);
  get(panel).append(button);
  return button;
}
function describe(button, title, detail) {
  button.querySelector('strong').textContent = title;
  button.querySelector('small').textContent = detail;
  fitTitles();
}
/** Keep each menu row's title on one line, in smaller type when a long name needs it. */
function fitTitles() {
  for (const title of document.querySelectorAll('#setup strong')) {
    title.style.fontSize = '';
    const room = title.clientWidth,
      wanted = title.scrollWidth;
    if (wanted > room)
      title.style.fontSize =
        Math.floor((parseFloat(getComputedStyle(title).fontSize) * room * 10) / wanted) / 10 + 'px';
  }
}
const roomCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => n.toString(16).padStart(2, '0')).join('');

export async function chooseVehicle() {
  const url = new URL(location.href);
  const params = url.searchParams;
  const tv = window.tvConvoy;
  const placed = ['start', 'obstacle', 'direction'].some((k) => params.has(k));
  // Links from when the trailer carried a quad bike now tow the boat.
  for (const k of ['trailer', 'challenge']) if (params.get(k) === 'quad') params.set(k, 'boat');
  if (expedition?.obstacle) {
    params.set('obstacle', expedition.obstacle.id);
    params.delete('start');
    history.replaceState(history.state, '', url);
  } else params.delete('obstacle');
  if (!forecast(params)) params.delete('weather');
  if (expedition) document.title = 'Far Beyond Driven · ' + expedition.name + ' | ' + expedition.title;
  if (coffs) document.title = 'Far Beyond Driven · Coffs Harbour | Sawtooth Spur';
  if (fraser) document.title = 'Far Beyond Driven · Fraser Island';
  if (tas) document.title = 'Far Beyond Driven · Tasmania | Blackwater Track';
  if (glass) document.title = 'Far Beyond Driven · Glasshouse';
  // Trailer free play, challenges and rooms are mutually exclusive, even in a shared link.
  if (params.get('trailer') !== 'boat' || params.get('room') || requested(params)) params.delete('trailer');
  const trip = returnTrip(params);
  // A mate drives the forward run on Wire Ridge only, and never in a room, a challenge or with the boat.
  if (
    offline ||
    route !== 'wire' ||
    trip ||
    params.get('room') ||
    requested(params) ||
    params.has('trailer') ||
    !fleet.some(([id]) => id === params.get('mate'))
  )
    params.delete('mate');
  if (trip) params.delete('start');
  else params.delete('direction');
  if (glass && trip) params.set('lookout', lookouts[trip.branch].id);
  else params.delete('lookout');
  let index = 0;
  try {
    const saved = localStorage.getItem('far-beyond-rig');
    index = Math.max(
      0,
      fleet.findIndex(([id]) => id === saved),
    );
  } catch {}
  // A link to a place on a track starts there in the last truck driven. Invites, challenges and the
  // menu's own address (rig, or a reload with the menu open) still offer the choice.
  if (
    placed &&
    !offline &&
    !tv &&
    !['vehicle', 'rig', 'room', 'challenge'].some((k) => params.has(k)) &&
    !history.state?.menu
  ) {
    params.set('vehicle', fleet[index][0]);
    history.replaceState(null, '', url);
  }
  const direct = fleet.find(([id]) => id === params.get('vehicle'));
  // Coming back from a drive, changing track or reloading the menu doesn't play the opening again. Someone
  // following an invite or a challenge has a drive in mind already.
  const opened = !['rig', 'room', 'challenge'].some((k) => params.has(k)) && !history.state?.menu && !offline;
  let willysStyle = chosenTop(params);
  // As with the roof, a link's colour is for this drive and doesn't change the saved one.
  const paints = savedPaint();
  const linked = params.get('paint');
  if (direct)
    return {
      id: direct[0],
      options: params,
      willysStyle,
      paint: paintFor(direct[0], linked ?? paints[direct[0]]),
    };
  params.delete('vehicle');
  if (offline || !params.get('room')) params.delete('room');
  if (params.has('room') || !requested(params)) params.delete('challenge');
  if (params.has('challenge') || params.has('room')) params.delete('start');

  const garage = get('garage');
  const sheet = garage.querySelector('.sheet');
  const tracks = garage.querySelector('.tracks');
  const legend = get('pad-legend');
  const drive = get('start-drive');
  const quick = get('quick-play');
  const back = get('back');
  const info = get('join-info');
  const titles = {
    modes: 'Drive mode',
    fleet: 'Vehicle',
    mates: 'Your mate’s vehicle',
    custom: 'Customise',
    tops: 'Roof & windscreen',
    tracks: offline ? 'Track' : 'Choose a track',
    rooms: 'Multiplayer',
    directions: 'Direction',
    lookouts: 'Starting lookout',
    climbs: 'Moab · Choose a climb',
    forecasts: 'Weather',
  };
  const panels = {
    setup: get('setup'),
    modes: get('modes'),
    tracks,
    fleet: get('fleet'),
    mates: get('mates'),
    custom: get('custom'),
    tops: get('willys-tops'),
    rooms: get('rooms'),
    directions: get('directions'),
    lookouts: get('lookouts'),
    climbs: get('climbs'),
    forecasts: get('forecasts'),
  };
  let page = 'setup',
    switching = false,
    invite = '';
  // Returning to the menu should show the truck just driven, even from a shared link.
  const returning = fleet.findIndex(([id]) => id === params.get('rig'));
  if (returning >= 0) index = returning;
  if (returning >= 0 && linked) paints[fleet[index][0]] = linked;
  if (params.has('rig')) {
    params.delete('rig');
    history.replaceState(history.state, '', url);
  }
  const saveTruck = () => {
    try {
      localStorage.setItem('far-beyond-rig', fleet[index][0]);
    } catch {}
  };
  const version = get('game-version');
  version.textContent = __GAME_VERSION__;
  version.title = __BUILD_LABEL__;
  if (tv) garage.classList.add('tv');

  const mode = row('setup', 'drive-mode', 'flag', 'Drive mode', '', '');
  const vehicle = row('setup', 'vehicle', 'truck', 'Vehicle', '', '');
  const customise = row('setup', 'customise', 'paint', 'Customise', '', '');
  customise.onclick = () => panel('custom');
  const paintOf = (i = index) => paintFor(fleet[i][0], paints[fleet[i][0]]);
  const preview = paintPreview(garage.querySelector('.photo'), route);
  // Later options go in this panel too, above the colours.
  const roof = row('custom', 'willys-top', 'top', 'Roof & windscreen', '', '');
  const colourName = document.createElement('p');
  colourName.id = 'colour-name';
  const swatches = document.createElement('div');
  swatches.id = 'colours';
  swatches.setAttribute('role', 'group');
  swatches.setAttribute('aria-label', 'Colour');
  get('custom').append(colourName, swatches);
  const swatchButtons = [null, ...paintColours].map((colour) => {
    const b = document.createElement('button');
    b.id = 'paint-' + (colour?.id ?? 'stock');
    if (colour) b.style.setProperty('--paint', colour.hex);
    else b.textContent = 'Stock';
    b.onfocus = () => tryColour(colour);
    b.onclick = () => {
      const [id] = fleet[index];
      if (colour) paints[id] = colour.id;
      else delete paints[id];
      try {
        const saved = savedPaint();
        if (colour) saved[id] = colour.id;
        else delete saved[id];
        localStorage.setItem(PAINT_KEY, JSON.stringify(saved));
      } catch {}
      selectTruck(index);
      tryColour(colour);
    };
    swatches.append(b);
    return { colour, b };
  });
  const stockName = () => 'Stock ' + stockPaint[fleet[index][0]].toLowerCase();
  function tryColour(colour) {
    colourName.textContent = 'Colour · ' + (colour?.name ?? stockName());
    preview.show(fleet[index][0], fleet[index][0] === 'willys' ? willysStyle : '', colour?.hex ?? null);
  }
  roof.onclick = () => panel('tops');
  const roofChoices = tops.map(([style, title, detail]) => {
    const b = row('willys-tops', 'top-' + style, style, '', title, detail);
    b.onfocus = () => photo(index, route, style);
    b.onclick = () => {
      willysStyle = style;
      try {
        localStorage.setItem('far-beyond-willys-top', style);
      } catch {}
      selectTruck(index);
      panel('custom', roof);
    };
    return b;
  });
  const course = row('setup', 'track', 'track', 'Track', track, '');
  const localWeather = trackWeather(route);
  const weather = row('setup', 'weather', 'default', 'Weather', '', '');
  const forward = row('directions', 'forward', 'direction', '', 'Forward', courses[route].detail);
  const reverse = row('directions', 'reverse', 'direction', '', 'Reverse', returnDescription);
  forward.onclick = () => selectDirection(false);
  reverse.onclick = () => (glass ? panel('lookouts') : selectDirection(true));
  const starts = glass
    ? lookouts.map(({ id, name }) => {
        const button = row('lookouts', id, 'track', '', name, 'Drive back to The cutting');
        button.onclick = () => selectDirection(true, id);
        return button;
      })
    : [];
  function selectDirection(reverse, lookout) {
    if (lookout) params.set('lookout', lookout);
    else params.delete('lookout');
    if (reverse) {
      params.set('direction', 'reverse');
      params.delete('mate');
    } else params.delete('direction');
    params.delete('start');
    refresh();
    panel('setup', drive);
  }
  const choices = [localWeather, ...forecasts].map((f) => {
    const button = row('forecasts', 'weather-' + f.id, f.id, '', f.name, f.detail);
    button.onclick = () => {
      if (f === localWeather) params.delete('weather');
      else params.set('weather', f.id);
      refresh();
      panel('setup', drive);
    };
    return { f, button };
  });
  const free = row('modes', 'free-play', 'free', '', 'Free play', 'Explore at your own pace');
  const tow = row('modes', 'free-tow', 'boat', '', 'Free play + trailer', 'Tow the boat without a timer');
  const challenge = row('modes', 'challenge', 'flag', '', 'Challenges', 'Time trial, Boat Run and more');
  const multiplayer = row(
    'modes',
    'multiplayer',
    'group',
    '',
    'Multiplayer',
    'Drive with friends in the same room',
  );
  multiplayer.hidden = offline;
  const withMate = row('modes', 'with-mate', 'truck', '', 'Drive with a mate', '');
  withMate.hidden = offline;
  const direction = row('modes', 'direction', 'direction', '', '', '');
  direction.onclick = () => panel('directions');
  direction.hidden = !!country;
  const picker = challengePicker({
    garage,
    url,
    tv,
    vehicle: () => fleet[index],
    choose: (id) => setMode(id, null),
  });
  get('garage-settings').querySelector('small').textContent = tv ? 'L1 / LB' : 'S';
  get('garage-settings').onclick = () => preferences.show();
  mode.onclick = () => panel('modes');
  vehicle.onclick = () => panel('fleet');
  course.onclick = () => panel('tracks');
  weather.onclick = () => panel('forecasts');
  free.onclick = () => setMode(null, null);
  tow.onclick = () => setMode(null, null, true);
  challenge.onclick = picker.open;
  multiplayer.onclick = () => panel('rooms');
  withMate.onclick = () => panel('mates');
  back.onclick = goBack;

  const buttons = fleet.map(([id, label, name], i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', name);
    b.innerHTML = profile(id) + '<span></span>';
    b.querySelector('span').textContent = name;
    b.onfocus = () => photo(i);
    b.onclick = () => {
      selectTruck(i);
      panel('setup', drive);
    };
    get('fleet').append(b);
    return b;
  });
  // The mate's truck. Choosing one from another track goes to Wire Ridge, the only one they know so far.
  const mateButtons = fleet.map(([id, , name]) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', name);
    b.innerHTML = profile(id) + '<span></span>';
    b.querySelector('span').textContent = name;
    b.onclick = () => {
      if (switching) return;
      if (route === 'wire' && !params.has('direction')) return setMode(null, null, false, id);
      saveTruck();
      const target = new URL(url);
      for (const k of ['start', 'direction', 'obstacle', 'lookout', 'challenge', 'room', 'trailer'])
        target.searchParams.delete(k);
      if (courses.wire.slug) target.searchParams.set('track', courses.wire.slug);
      else target.searchParams.delete('track');
      target.searchParams.set('mate', id);
      target.searchParams.set('rig', fleet[index][0]);
      location.assign(target.href);
    };
    get('mates').append(b);
    return { id, b };
  });
  const photoId = (i, style) =>
    fleet[i][0] === 'willys' && style !== 'open' ? 'willys-' + style : fleet[i][0];
  function imageSource(course, i = index, style = willysStyle) {
    const id = photoId(i, style);
    if (
      ['cape', 'moab', 'coffs', 'flinders', 'smoko', 'cruiser', 'kimberley', 'salt', 'buckleys'].includes(
        course,
      )
    )
      return './garage/' + course + '/' + id + '.webp';
    if (course === 'fraser') return photos['../fraser/garage/' + id + '.webp'];
    if (course === 'tas') return imageFor(id);
    if (course === 'glass') return './garage/glasshouse/' + id + '.webp';
    return './garage/' + id + '.webp';
  }
  let spot;
  const reframe = () => framePhoto(get('preview'), garage.querySelector('.photo'), spot);
  function photo(i, course = route, style = willysStyle) {
    spot = spots[course]?.[photoId(i, style)];
    reframe();
    const painted = paintOf(i);
    if (course === route && (painted || page === 'custom'))
      preview.show(fleet[i][0], fleet[i][0] === 'willys' ? style : '', painted?.hex ?? null);
    else preview.hide();
    const img = get('preview');
    const src = imageSource(course, i, style);
    if (img.getAttribute('src') === src) return;
    img.src = src;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      img.animate?.(
        [
          { opacity: 0.66, transform: 'scale(1.013)' },
          { opacity: 1, transform: 'scale(1)' },
        ],
        { duration: 280, easing: 'ease-out' },
      );
  }
  function selectTruck(i) {
    index = (i + fleet.length) % fleet.length;
    const [id, , name, engine, gearbox] = fleet[index];
    setTop(params, id === 'willys' ? willysStyle : null);
    const painted = paintOf();
    if (painted) params.set('paint', painted.id);
    else params.delete('paint');
    customise.hidden = !Object.hasOwn(stockPaint, id);
    if (!customise.hidden) {
      describe(
        customise,
        painted?.name ?? stockName(),
        id === 'willys' ? 'Colour, roof and windscreen' : 'Vehicle colour',
      );
      swatchButtons.forEach(({ colour, b }) => {
        b.setAttribute('aria-label', colour?.name ?? stockName());
        b.setAttribute('aria-pressed', String(colour === painted));
      });
    }
    if (id === 'willys') {
      get('custom').prepend(roof);
      const selected = tops.findIndex(([style]) => style === willysStyle);
      describe(roof, tops[selected][1], tops[selected][2]);
      roofChoices.forEach((b, n) => b.setAttribute('aria-pressed', String(n === selected)));
    } else roof.remove();
    describe(vehicle, name, engine + ' · ' + gearbox);
    buttons.forEach((b, n) => b.setAttribute('aria-pressed', String(n === index)));
    photo(index);
    refresh();
  }

  // A track determines the landscape at page load. Keep the truck, mode and room across that load.
  let postcards;
  function selectTrack(id, obstacle) {
    if (switching) return;
    if (id === route && obstacle === expedition?.obstacle?.id) {
      params.delete('start');
      refresh();
      panel('setup', drive);
      return;
    }
    saveTruck();
    const target = new URL(url);
    target.searchParams.delete('start');
    if (obstacle) target.searchParams.set('obstacle', obstacle);
    else target.searchParams.delete('obstacle');
    if (courses[id].slug) target.searchParams.set('track', courses[id].slug);
    else target.searchParams.delete('track');
    target.searchParams.set('rig', fleet[index][0]);
    location.assign(target.href);
  }
  for (const climb of climbs) {
    const button = row('climbs', climb.id, 'track', '', climb.name, climb.detail);
    const view = document.createElement('img');
    view.alt = '';
    view.src = './moab/' + climb.id + '.webp';
    button.querySelector('svg').replaceWith(view);
    button.setAttribute('aria-pressed', String(climb.id === expedition?.obstacle?.id));
    button.onfocus = () => {
      get('preview').src = view.src;
    };
    button.onclick = () => selectTrack('moab', climb.id);
  }
  if (blackwater) logbook();
  else if (offline) {
    tracks.setAttribute('aria-label', 'Fraser Island');
    tracks.innerHTML = `<h3>K’gari · 1.2 km</h3>
      <h2>Fraser Island</h2>
      <p>Lake McKenzie to Seventy Five Mile Beach</p>
      <p>Cross two creeks in the rainforest. Follow the poles over the dunes to the surf.</p>`;
    garage.classList.add('island');
  } else {
    postcards = trackPicker(
      tracks,
      imageSource,
      (id) => photo(index, id),
      (id) => (id === 'moab' ? panel('climbs') : selectTrack(id)),
    );
  }
  function refresh() {
    const trip = returnTrip(params);
    starts.forEach((button, b) => button.setAttribute('aria-pressed', String(trip?.branch === b)));
    forward.setAttribute('aria-pressed', String(!trip));
    reverse.setAttribute('aria-pressed', String(!!trip));
    describe(
      direction,
      'Direction · ' + (trip ? 'Reverse' : 'Forward'),
      trip ? trip.from + ' → ' + trip.to : 'Reverse this track',
    );
    const room = params.get('room');
    const def = requested(params);
    const conflict = unavailable({ def, vehicle: fleet[index][0] });
    const mateTruck = fleet.find(([id]) => id === params.get('mate'));
    describe(
      withMate,
      'Drive with a mate',
      mateTruck ? 'They’re in the ' + mateTruck[1] : 'Help each other up Wire Ridge',
    );
    for (const { id, b } of mateButtons) b.setAttribute('aria-pressed', String(id === mateTruck?.[0]));
    const active = room
      ? multiplayer
      : def
        ? challenge
        : params.has('trailer')
          ? tow
          : mateTruck
            ? withMate
            : free;
    for (const b of [free, tow, challenge, multiplayer, withMate])
      b.setAttribute('aria-pressed', String(b === active));
    drive.querySelector('svg').toggleAttribute('hidden', !!conflict);
    drive.querySelector('span').textContent = conflict ? 'Change challenge' : 'Drive';
    const [title, detail] = def
      ? challengeLabel(def, fleet[index][0])
      : [active.querySelector('strong').textContent, active.querySelector('small').textContent];
    describe(
      mode,
      room ? 'Multiplayer' : title,
      room ? invite || 'Room · ' + room : conflict ? 'Unavailable in the ' + fleet[index][1] : detail,
    );
    const selected = forecast(params) ?? localWeather;
    describe(weather, selected.name, selected.detail);
    for (const { f, button } of choices) {
      button.setAttribute('aria-pressed', String(f === selected));
      if (f === selected)
        weather.querySelector('svg').replaceWith(button.querySelector('svg').cloneNode(true));
    }
    const start = params.get('start');
    const description =
      offline && fraser
        ? 'Lake McKenzie to the beach · 1.2 km'
        : offline
          ? 'Blackwater Track · 1.2 km'
          : (expedition?.obstacle?.name ?? courses[route].detail);
    describe(
      course,
      track,
      trip
        ? 'Reverse · From ' + trip.from
        : start && (expedition || coffs || tas || fraser)
          ? 'From ' + start.replaceAll('-', ' ')
          : start === 'climb' && route === 'wire'
            ? 'From Big Red'
            : description,
    );
    if (tv) {
      get('convoy').setAttribute('aria-pressed', String(room === 'convoy'));
      get('crew').setAttribute('aria-pressed', String(!!room && room === tv.crew));
    }
    if (offline) return;
    history.replaceState({ menu: true }, '', url);
  }

  async function setMode(id, room, trailer = false, mate = null) {
    if (switching) return;
    switching = true;
    info.textContent = '';
    invite = '';
    try {
      if (tv && room === 'convoy') {
        const link = await tv.host(expedition?.key ?? courses[route].slug ?? 'ridge');
        if (!link) throw Error();
        invite = 'Join on Wi-Fi · ' + link;
      } else if (tv && params.get('room') === 'convoy') await tv.host(null);
    } catch {
      room = null;
      info.textContent = 'Wi-Fi unavailable · Free play';
    }
    if (room) params.set('room', room);
    else params.delete('room');
    if (trailer) params.set('trailer', 'boat');
    else params.delete('trailer');
    if (mate) params.set('mate', mate);
    else params.delete('mate');
    if (id) params.set('challenge', id);
    else params.delete('challenge');
    if (id || room) params.delete('start');
    switching = false;
    refresh();
    panel('setup', drive);
  }
  const toggleRoom = (room) => setMode(null, room === params.get('room') ? null : room);
  if (tv) {
    get('rooms').innerHTML =
      '<button id="crew">□ / X　Online multiplayer</button><button id="convoy">△ / Y　Home Wi-Fi</button>';
    get('crew').hidden = !tv.crew;
    get('crew').onclick = () => toggleRoom(tv.crew);
    get('convoy').onclick = () => toggleRoom('convoy');
    const room = params.get('room');
    if (room) await setMode(null, room === tv.crew || room === 'convoy' ? room : null);
  } else if (!offline) {
    get('rooms').innerHTML = `<form id="room-form">
      <label for="room-name">Room code</label>
      <input id="room-name" maxlength="32" pattern="[A-Za-z0-9_\\-]{1,32}" required autocomplete="off" autocapitalize="none" spellcheck="false" title="Use letters, numbers, dashes or underscores">
      <p>Share this code or enter a friend's. Match the track, direction and starting point.</p>
      <div><button type="button" id="new-code">New code</button><button type="button" id="copy-room">Copy invite link</button></div>
      <button id="use-room">Use room</button></form>`;
    const input = get('room-name');
    input.value = params.get('room') || roomCode();
    const copy = get('copy-room');
    input.oninput = () => (copy.textContent = 'Copy invite link');
    get('new-code').onclick = () => {
      input.value = roomCode();
      input.oninput();
    };
    copy.onclick = async () => {
      if (!input.reportValidity()) return;
      const link = new URL(url);
      for (const k of ['start', 'vehicle', 'challenge', 'trailer', 'mate', 'top', 'screen', 'paint'])
        link.searchParams.delete(k);
      link.searchParams.set('room', input.value);
      try {
        await navigator.clipboard.writeText(link.href);
        copy.textContent = 'Link copied';
      } catch {
        input.select();
        copy.textContent = 'Copy code instead';
      }
    };
    get('room-form').onsubmit = (e) => {
      e.preventDefault();
      setMode(null, input.value);
    };
  }

  function panel(next, focus) {
    const wasMap = garage.classList.contains('postcards');
    page = next;
    sheet.dataset.page = page;
    const mapOpen = page === 'tracks' && !!postcards;
    garage.classList.toggle('postcards', mapOpen);
    for (const [key, el] of Object.entries(panels)) el.hidden = key !== page;
    const home = page === 'setup';
    get('drive-actions').hidden = !home;
    get('garage-settings').hidden = !home;
    back.hidden = home;
    get('menu-title').hidden = home;
    get('menu-title').textContent = titles[page] ?? '';
    legend.textContent = tv
      ? home
        ? '↑ ↓   Choose     ✕ / A   Select     R1 / RB   Challenges'
        : '↑ ↓   Choose     ✕ / A   Select     ○ / B   Back'
      : home
        ? '↑ ↓   Choose     Enter   Select     C   Challenges'
        : '↑ ↓   Choose     Enter   Select     Esc   Back';
    if (mapOpen) {
      legend.textContent = tv
        ? '← →   Preview     ✕ / A   Select     ○ / B   Back'
        : '← →   Preview     Enter   Select     Esc   Back';
      focus = postcards.open(route);
    }
    if (wasMap && !mapOpen) fit();
    if (home || page === 'fleet') photo(index);
    else if (page === 'custom') tryColour(paintOf());
    else if (page !== 'tops') preview.hide();
    if (page === 'climbs') {
      spot = undefined;
      get('preview').src = './moab/' + (expedition?.obstacle?.id ?? climbs[0].id) + '.webp';
    }
    reframe();
    if (page === 'rooms' && !tv) {
      get('copy-room').textContent = 'Copy invite link';
      if (params.has('room')) get('room-name').value = params.get('room');
    }
    if (!home && !focus)
      focus = panels[page].querySelector('[aria-pressed="true"],[aria-current],#use-room') ?? items()[0];
    focus?.focus({ preventScroll: true });
  }
  function goBack() {
    if (page === 'climbs') {
      panel('tracks');
      get('moab').focus();
    } else if (page === 'tops') panel('custom', roof);
    else if (page === 'lookouts') panel('directions', reverse);
    else if (page === 'directions') panel('modes', direction);
    else if (page === 'rooms') panel('modes', multiplayer);
    else if (page === 'mates') panel('modes', withMate);
    else if (page !== 'setup')
      panel(
        'setup',
        { modes: mode, tracks: course, fleet: vehicle, forecasts: weather, custom: customise }[page],
      );
  }
  function items() {
    return [...sheet.querySelectorAll('button,a,input')].filter((b) => !b.disabled && b.offsetWidth);
  }
  /** Up and down between rows of colours. Left and right go through them in order. */
  function moveInColours(dir) {
    const from = document.activeElement?.getBoundingClientRect();
    if (!from || !swatches.contains(document.activeElement)) return false;
    const middle = (r) => r.left + r.width / 2;
    const rows = swatchButtons
      .map(({ b }) => ({ b, r: b.getBoundingClientRect() }))
      .filter(({ r }) => (r.top - from.top) * dir > from.height / 2)
      .sort(
        (a, b) =>
          Math.abs(a.r.top - from.top) - Math.abs(b.r.top - from.top) ||
          Math.abs(middle(a.r) - middle(from)) - Math.abs(middle(b.r) - middle(from)),
      );
    if (rows[0]) rows[0].b.focus();
    else (dir > 0 || roof.isConnected === false ? back : roof).focus();
    return true;
  }
  function navigate(dir) {
    const list = items().filter((item) => item !== get('garage-settings')),
      i = list.indexOf(document.activeElement);
    list[i < 0 ? (dir > 0 ? 0 : list.length - 1) : (i + dir + list.length) % list.length]?.focus();
  }
  garage.addEventListener('pointerdown', () => garage.classList.remove('pad'));
  selectTruck(index);
  panel('setup');
  get('load').hidden = true;
  garage.hidden = false;
  drive.focus({ preventScroll: true });
  if (opened && introsOn() && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    openingFilm(garage, () => drive.focus({ preventScroll: true }));
  function fit() {
    if (garage.classList.contains('postcards')) return;
    garage.style.setProperty(
      '--z',
      String(Math.min(innerWidth / sheet.offsetWidth, innerHeight / sheet.offsetHeight)),
    );
    reframe();
  }
  fit();
  window.addEventListener('resize', fit);
  // Runs when the rows appear or change size; the lettering can arrive later still.
  const rows = new ResizeObserver(fitTitles);
  rows.observe(get('setup'));
  document.fonts.ready.then(fitTitles);
  await new Promise((resolve) => {
    function start() {
      if (switching || picker.dialog.open || preferences.open || page !== 'setup') return;
      if (unavailable({ def: requested(params), vehicle: fleet[index][0] })) return picker.open();
      switching = true;
      clearInterval(timer);
      window.removeEventListener('keydown', keys);
      window.removeEventListener('resize', fit);
      rows.disconnect();
      const loading = get('load');
      loading.textContent = 'Loading ' + track + '…';
      loading.hidden = false;
      garage.inert = true;
      // Give the browser a paint before building the landscape on the main thread.
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }
    drive.onclick = start;
    quick.onclick = async () => {
      if (switching || page !== 'setup' || picker.dialog.open || preferences.open) return;
      if (tv && params.get('room') === 'convoy') {
        switching = true;
        try {
          await tv.host(null);
        } catch {
          info.textContent = 'Could not close the Wi-Fi room. Try again.';
          return;
        } finally {
          switching = false;
        }
      }
      location.assign(quickPlayURL());
    };
    function action(key, controller = false) {
      if (switching) return;
      if (preferences.open) return preferences.pad(key);
      if (picker.dialog.open) return picker.pad(key);
      const main = page === 'setup';
      if (main && key === 'settings') preferences.show();
      else if (key === 'back') goBack();
      else if (page === 'tracks' && postcards && key.startsWith('Arrow')) postcards.move(key);
      else if (page === 'tracks' && postcards && key === 'drive' && document.activeElement !== back)
        get('select-track').click();
      else if (key === 'challenge') picker.open();
      else if (key === 'crew') toggleRoom(tv.crew);
      else if (key === 'host') toggleRoom('convoy');
      else if (key === 'drive') {
        if (items().includes(document.activeElement)) document.activeElement.click();
        else if (main) start();
      } else if (main && (key === 'ArrowLeft' || key === 'ArrowRight')) {
        const right = key === 'ArrowRight';
        if (tv || controller) {
          if (document.activeElement === vehicle) selectTruck(index + (right ? 1 : -1));
          else if (document.activeElement === drive || document.activeElement === quick)
            (right ? drive : quick).focus();
        } else selectTruck(index + (right ? 1 : -1));
      } else if (
        page === 'custom' &&
        (key === 'ArrowDown' || key === 'ArrowUp') &&
        moveInColours(key === 'ArrowDown' ? 1 : -1)
      )
        return;
      else navigate(key === 'ArrowDown' || key === 'ArrowRight' ? 1 : -1);
    }
    function keys(e) {
      if (preferences.open || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.repeat && e.key === 'Enter') {
        e.preventDefault();
        return;
      }
      if (picker.keys(e)) return;
      if (e.key === 'Escape') {
        goBack();
        return;
      }
      if (page === 'tracks' && postcards && e.key === 'Enter') {
        e.preventDefault();
        action('drive');
        return;
      }
      if (e.target.matches('input')) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          action(e.key);
        }
        return;
      }
      if (!e.repeat && e.key.toLowerCase() === 's' && page === 'setup') return action('settings');
      if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        action(e.key);
      } else if (!e.repeat && e.key.toLowerCase() === 'c') action('challenge');
      else if (e.key === 'Enter' && !items().includes(e.target)) {
        e.preventDefault();
        action('drive');
      }
    }
    window.addEventListener('keydown', keys);
    let last = null;
    function poll() {
      const pad = Array.from(navigator.getGamepads?.() ?? []).find(Boolean);
      if (!pad) return;
      const pressed = (i) => pad.buttons[i]?.pressed;
      let key = 0;
      if (pressed(12) || pad.axes[1] < -0.6) key = 'ArrowUp';
      else if (pressed(13) || pad.axes[1] > 0.6) key = 'ArrowDown';
      else if (pressed(4) && page === 'setup') key = 'settings';
      else if (pressed(5)) key = 'challenge';
      else if (pressed(1)) key = 'back';
      else if (tv?.crew && pressed(2)) key = 'crew';
      else if (tv && pressed(3)) key = 'host';
      else if (pressed(0) || pressed(9)) key = 'drive';
      else if (pressed(14) || pad.axes[0] < -0.6) key = 'ArrowLeft';
      else if (pressed(15) || pad.axes[0] > 0.6) key = 'ArrowRight';
      // Asleep under the opening film.
      if (last === 0 && key && !garage.inert) {
        garage.classList.add('pad');
        action(key, true);
      }
      last = key;
    }
    const timer = setInterval(poll, 65);
  });
  preview.close();
  saveTruck();
  const id = fleet[index][0];
  if (!offline) {
    params.set('vehicle', id);
    history.replaceState(null, '', url);
  }
  return { id, options: params, willysStyle, paint: paintOf(), chosen: true };
}
