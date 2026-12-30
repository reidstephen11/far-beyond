import { expedition, country } from '../expeditions/route.js';
import { guide as stationGuide, campView } from '../flinders/guide.js';
import { guide as riverGuide, rangeView } from '../kimberley/guide.js';
import { guide as saltGuide, islandView } from '../salt/guide.js';
import { guide as hillGuide, topView } from '../buckleys/guide.js';
import { willysFor } from '../src/data/willys.ts';
import { forecast, wetness } from './weather.js';
import { mistOver } from './mist.js';
import { weatherView } from './sky.js';
import { tyreView } from './tyreView.js';
import { markerView } from './markerPosts.js';
import { guide as expeditionGuide } from '../expeditions/guide.js';
import { coffs } from '../coffs/route.js';
import { guide as spurGuide, lookout } from '../coffs/guide.js';
import { towerView } from '../smoko/view.js';
import { hilltopView } from '../cruiser/view.js';
import * as island from '../fraser/route.js';
const { fraser } = island;
import { guide as islandGuide, beachView } from '../fraser/guide.js';
import { tas, stageAt as tasStop, waterAt as tasWater } from '../tasmania/route.js';
import { phoneFrames } from '../tasmania/pacing.js';
import { guide as tasGuide, headland } from '../tasmania/guide.js';
import { winchView } from './winchView.js';
import { glass, branch, grid, stages, stageAt } from '../glasshouse/route.js';
import { guide as glassGuide } from '../glasshouse/guide.js';
import { chooseVehicle, offline, quickPlayURL } from './garage.js';
import { preferences, pictureRatio } from './preferences.js';
import { TouchControls, isTouchDevice } from '../src/ui/touchControls.ts';
import { throttleBrakeFromStick } from '../src/data/touch.ts';
import './phone.css';
import './drive.css';
import { ridge, at as ridgeStop } from '../ridge/route.js';
import { returnTrip } from './return.js';
import { arrival } from './arrival.js';
import { introsOn } from './opening.js';
import { returnGuide } from './returnGuide.js';
import { savedStop, saveStop, forgetStop } from './progress.js';
import { story, overlook } from '../ridge/story.js';
import { challenges, requested, unavailable, tracker, explain } from '../challenges/challenge.js';
import { heightScored } from '../challenges/height.js';
import { training } from '../training/route.js';
import { trainingGuide } from '../training/guide.js';
import { run } from '../playground/sections.js';
import { fieldControls } from '../playground/cockpit.js';
import * as T from 'three';
import { filmLook } from './film.js';
import { floorDetail } from '../forest/floor.js';
import { trail } from './trail.js';
import { shadeTracks } from './rutMesh.js';
import { world } from './world.js';
import { truck } from './truck.js';
import { clamp, start, ground, road, staged, recoveryTools } from './drive.js';
import { online } from './online.js';
import { mate, mateFor } from './mate.js';
import { courses } from './postcards.js';
import { takeUpdates, holdUpdatesWhile, newerGame } from './update.js';
import { init, create, operate, step, engineHurt, shift } from './simulation.js';
import { gearLabel } from '../src/sim/vehicle/drivetrain.ts';
import { sound, mix } from './sound.js';
import { Hud } from '../src/ui/hud.ts';
import { buildHudState } from '../src/core/hudState.ts';
import { applyUiSize } from '../src/ui/uiScale.ts';
import { defaultUiSize } from '../src/data/uiSize.ts';
import { applyHudStyle } from '../src/data/hudStyles.ts';
import { pressurePsi, tyrePressures } from '../src/sim/vehicle/tyrePressure.ts';
import { offer, tyreJob, workLabel } from './tyreWork.js';
import { nextHeadlightMode } from '../src/data/headlights.ts';
import { cameraPresets } from '../src/data/camera.ts';
import { jackTuning } from '../src/data/tools.ts';
import { sceneryQuality } from './sceneryQuality.js';
import { tvScenery } from './tvScenery.js';
import { depthFirst } from './depthFirst.js';
import { sharpness } from './sharpness.js';
const $ = (id) => document.getElementById(id);
/** Online starting spots on Wire Ridge, by seat: [distance up the track, metres right of centre]. */
// Each checked with every truck: it starts level and dry and drives out to the creek.
const GRID = [
  [10, 0],
  [19, 0],
  [4, 0],
  [-2, 0],
  [-8, 0],
  [10, -2.5],
];
const finishView = country
  ? ({ kimberley: rangeView, salt: islandView, buckleys: topView }[country.id] ?? campView)
  : expedition?.id === 'smoko'
    ? towerView
    : expedition?.id === 'cruiser'
      ? hilltopView
      : expedition || coffs
        ? lookout
        : fraser
          ? beachView
          : tas
            ? headland
            : overlook;
const knownTracks = [
  ...Object.values(courses).map((course) => course.slug),
  'wire',
  'ridge',
  'wire-ridge',
  'cape-york',
  'capeyork',
];
if (!offline) takeUpdates();
async function play() {
  const query = new URLSearchParams(location.search);
  if (!offline && query.has('vr')) {
    if (!['glasshouse', 'wire-ridge', 'tasmania'].includes(query.get('track'))) {
      location.replace('?vr&track=glasshouse');
      return;
    }
    const { trial } = await import('../quest/play.js');
    return trial(preferences.difficulty);
  }
  // A saved copy of the game can be older than the link. Without this it would open Wire Ridge.
  if (!offline && query.get('track') && !knownTracks.includes(query.get('track'))) {
    $('load').textContent = 'Getting the new track';
    await newerGame();
  }
  if (query.get('quick') === '1') {
    location.replace(quickPlayURL());
    return;
  }
  // Batocera allows autoplay. Polling the pad never fires a browser audio gesture.
  if (window.tvConvoy) sound.start();
  const { id, options, willysStyle, paint, chosen } = await chooseVehicle();
  const weather = forecast(options);
  const trip = returnTrip(options);
  const pastStart = (c) =>
    trip ? c.retryAt < trip.origin : country ? c.retryAt !== start || !!c.found : c.retryAt > start;
  $('garage')?.remove();
  $('change-vehicle').textContent = 'Main menu';
  $('hud').hidden = false;
  $('change-vehicle').onclick = () => {
    const url = new URL(location.href);
    if (offline && !url.searchParams.has('vehicle')) return location.reload();
    url.searchParams.delete('vehicle');
    url.searchParams.set('rig', id);
    location.assign(url);
  };
  const keys = new Set();
  const phone = isTouchDevice();
  const held = new Set();
  let touchX = 0,
    touchY = 0;
  const touchActions = { precision: 'crawl', handbrake: 'park', frontDiff: 'front', rearDiff: 'rear' };
  const touch = new TouchControls($('ui'), {
    touchPress(a) {
      padMode = false;
      if (a === 'toolMenu') tools();
      else if (a === 'winch' && !c.winch.attached) act('target');
      else if (a === 'shiftUp' || a === 'shiftDown') changeGear(a === 'shiftUp' ? 1 : -1);
      else act(touchActions[a] ?? a);
    },
    touchHold(a, on) {
      if (on) held.add(a);
      else held.delete(a);
      if (on && a === 'handbrake') handbrake();
    },
    touchJoystick(x, y) {
      touchX = x;
      touchY = y;
    },
  });
  touch.el.inert = true;
  let pedals = false,
    right = false;
  try {
    pedals = localStorage.getItem('far-beyond-pedals') === 'true';
    right = localStorage.getItem('far-beyond-right') === 'true';
  } catch {}
  function layout() {
    touch.setDriveScheme(pedals ? 'pedals' : 'stick');
    touch.setStickSide(right ? 'right' : 'left');
    $('scheme').textContent = pedals ? 'Use joystick only' : 'Use pedals';
    $('swap').textContent = right ? 'Move stick left' : 'Move stick right';
    try {
      localStorage.setItem('far-beyond-pedals', String(pedals));
      localStorage.setItem('far-beyond-right', String(right));
    } catch {}
  }
  $('scheme').onclick = () => {
    pedals = !pedals;
    layout();
  };
  $('swap').onclick = () => {
    right = !right;
    layout();
  };
  layout();
  function releaseInputs() {
    keys.clear();
    touch.clear();
  }
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') {
        padMode = false;
        touch.setActive(true);
      }
    },
    true,
  );
  window.addEventListener('orientationchange', releaseInputs);
  window.addEventListener('resize', () => touch.measure());

  const forwardGuide = country
    ? ({ kimberley: riverGuide, salt: saltGuide, buckleys: hillGuide }[country.id] ?? stationGuide)
    : expedition
      ? expeditionGuide
      : coffs
        ? spurGuide
        : fraser
          ? islandGuide
          : tas
            ? tasGuide
            : glass
              ? glassGuide
              : ridge
                ? story
                : training
                  ? trainingGuide
                  : null;
  const guide = trip
    ? returnGuide(trip, reset)
    : forwardGuide?.(reset, glass ? keepDriving : travel, id, weather?.id);
  const sectionDialog = guide?.dialog ?? (run ? fieldControls() : null);
  sound.setVehicle(id);
  $('rig').textContent = {
    shortie: 'FJ40',
    perentie: 'Perentie',
    ranger: 'Ranger Wildtrak',
    rodeo: 'Holden Rodeo',
    triton: 'PPM Triton',
    gq: 'GQ Patrol',
    jeep: 'Wrangler TJ',
    sooty80: 'Sooty MkII',
    willys: 'Willys MB',
    rangie: 'Range Rover',
    bronco: 'Ford Bronco',
    bigbronco: 'Bronco ’79',
    f150: 'Ford F-150',
    prado: 'Prado 120',
    xlt: 'Ranger XLT',
  }[id];
  applyHudStyle('dash');
  applyUiSize(defaultUiSize);
  const hud = new Hud($('ui'), (action) =>
    act({ precision: 'crawl', frontDiff: 'front', rearDiff: 'rear' }[action]),
  );
  const phoneMenu = hud.el.querySelector('[data-tap=pause]');
  phoneMenu.onclick = pause;
  hud.onCameraPreset = () => act('view');
  hud.onCameraReset = () => chase.recenter();
  let paused = false,
    audio = true,
    focused = true,
    menu = false,
    selection = 0,
    padMode = !!window.tvConvoy;
  if (window.tvConvoy) document.body.classList.add('television');
  let previous = performance.now(),
    bucket = 0,
    clock = 0,
    frames = 0,
    elapsed = 0;
  const sharp = sharpness(!phone && !country && !window.tvConvoy);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(52, 1, 0.046, country ? 1500 : 440);
  // Supersample the wet track on desktop. Multisampled edges on very small
  // grass triangles otherwise leave dark flecks in the distance on Metal.
  function renderer() {
    try {
      return new T.WebGLRenderer({
        stencil: true,
        antialias: !phone && !tas,
        powerPreference: 'high-performance',
      });
    } catch (e) {
      $('load').textContent = 'Enable WebGL in your browser to drive.';
      throw e;
    }
  }
  const draw = renderer();
  draw.domElement.id = 'game-canvas';
  document.body.prepend(draw.domElement);
  filmLook(draw);
  draw.shadowMap.enabled = true;
  draw.shadowMap.type = T.PCFShadowMap;
  draw.shadowMap.autoUpdate = false;
  draw.shadowMap.needsUpdate = true;
  function resize() {
    cam.aspect = innerWidth / innerHeight;
    cam.fov = cam.aspect < 1 ? 68 : 54;
    cam.updateProjectionMatrix();
    const ratio =
      Math.min(
        tas && !phone ? Math.max(1.4, devicePixelRatio) : devicePixelRatio,
        Math.sqrt((phone ? 620000 : 1800000) / (innerWidth * innerHeight)),
      ) * sharp.scale;
    // Set both together. setPixelRatio followed by setSize reallocates the
    // canvas twice, just when a struggling phone needs a cheaper frame.
    draw.setDrawingBufferSize(innerWidth, innerHeight, pictureRatio(ratio, innerWidth, innerHeight));
    draw.domElement.style.width = innerWidth + 'px';
    draw.domElement.style.height = innerHeight + 'px';
  }
  resize();
  window.addEventListener('resize', resize);
  scene.userData.weather = weather;
  const { water, obstacles, shadeRock, ready, quality } = world(scene);
  if (ready) await ready;
  // Draw the ground after the plants, rocks and vehicles, so what they hide is never painted.
  const land = scene.getObjectByName('ford terrain');
  if (land && !country) land.renderOrder = 2.4;
  const sky = weatherView(scene);
  // How wet each track's soil is just below the surface, before any rain.
  const damp = expedition || fraser ? 0.1 : tas ? 0.7 : glass ? 0.85 : coffs || training ? 0.2 : 0.3;
  shadeTracks(scene, expedition?.crust ? 0 : wetness(damp, weather?.rain ?? 0));
  const showMarkers = markerView(scene, obstacles);
  function surroundings(t, c, alpha = 1) {
    sky?.(t, c);
    water(t, c, alpha);
    showMarkers(c, alpha);
  }
  const clearTyres = tyreView(scene);
  const continuous = ridge && !tas && !fraser && !training && !run;
  const scenery = window.tvConvoy
    ? null
    : (quality ??
      sceneryQuality(scene, draw, continuous, phone && continuous && !expedition, continuous && !expedition));
  scenery?.set(preferences.low);
  floorDetail(preferences.low);
  // Online test: drivers who open the same ?room= drive together (crossing/online.js).
  const room = offline ? null : options.get('room');
  // A computer mate drives the forward run on Wire Ridge (crossing/mate.js).
  const mateId =
    !room && ridge && !recoveryTools && !training && !run && !trip && !requested(options)
      ? mateFor(options)
      : null;
  let buddy = null;
  let net = room
    ? online({ room, trip, vehicle: id, paint: paint?.id, scene, server: options.get('server') })
    : null;
  const tuning = id === 'willys' ? willysFor(willysStyle) : undefined;
  const [R, { pose, chase, head, anchorView }] = await Promise.all([
    init(),
    truck(scene, cam, shadeRock, draw, id, tuning, paint?.hex),
    net?.ready,
  ]);
  if (mateId) {
    buddy = mate({
      R,
      obstacles,
      scene,
      vehicle: id,
      paint: paint?.id,
      id: mateId,
      weather,
      difficulty: () => preferences.difficulty,
      say: mateSays,
    });
    net = buddy.net;
  }
  if (window.tvConvoy) quality?.set(true);
  const updateScenery = (scenery ?? quality)?.update ?? tvScenery(scene);
  // Tasmania's leaves lie many deep, and Fraser's default morning lights the mist in front of each one.
  if (!phone && (tas || (window.tvConvoy && (glass || expedition?.id === 'cape')) || (fraser && !weather)))
    depthFirst(scene, ['canopy', 'fern']);
  if (options.get('camera') === 'cockpit') chase.selectPreset('cockpit');
  const climbStart = !recoveryTools && options.get('start') === 'climb' ? 209 : undefined;
  // Where this driver starts: [distance up the track, metres right of its centre line].
  const seat = net?.seat ?? 0;
  const beachSpot = expedition
    ? expedition.clearing(start)[seat]
    : staged
      ? [start - 6.4 * seat, 0]
      : glass
        ? grid(start, seat)
        : net && ridge
          ? // Online on Wire Ridge: in single file on the beach, so nobody starts on the creek rocks.
            GRID[seat % GRID.length]
          : [start + 9 * seat, 0];
  const section =
    !net &&
    staged?.stages.find(
      (h) => (tas ? h.name.toLowerCase().replaceAll(' ', '-') : h.id) === options.get('start'),
    );
  let home = trip
    ? trip.spot(trip.origin, seat)
    : section
      ? country
        ? country.clearing(section.stop)[0]
        : [section.stop, 0]
      : climbStart === undefined
        ? beachSpot
        : [climbStart + 9 * seat, 0];
  // Online, a reloaded tab picks up where its truck had safely got to.
  const resume = net?.resumeAt;
  // Solo, a reload (or reopening the app) carries on from the last stop passed (crossing/progress.js).
  const trackName = expedition
    ? (expedition.key ?? expedition.id)
    : coffs
      ? 'coffs'
      : fraser
        ? 'fraser'
        : tas
          ? 'tasmania'
          : glass
            ? 'glasshouse'
            : 'wire-ridge';
  const trackId = trip ? trackName + ':' + trip.key : trackName;
  let ownProgress = !net && !training && !section && climbStart === undefined && !requested(options);
  const saved = ownProgress ? savedStop(trackId, id) : null;
  const carryOn =
    saved &&
    (trip
      ? trip.points.slice(1).some(([s]) => s === saved.at)
      : country
        ? country.at(saved.at).stop === saved.at
        : saved.at > home[0] + 0.5)
      ? saved
      : null;
  const stopName =
    trip?.name ??
    ((s) => (staged ? staged.stageAt(s).name : glass ? stages[stageAt(s)][1] : ridgeStop(s)[1]));
  const freeTow = !net && !requested(options) && options.get('trailer') === 'boat';
  const spawn = ([at, side], worn) => {
    const drive = create(R, obstacles, id, at, side, weather, trip, tuning, worn?.churn, worn?.soil);
    drive.vehicle.difficulty = preferences.difficulty;
    drive.vehicle.setGearboxMode(preferences.gearbox);
    // Manual starts in first, not neutral, so the first press of GAS moves off and starts the clock fairly.
    if (drive.vehicle.manualGearbox) Object.assign(drive.vehicle.drivetrain, { gear: 0, neutral: false });
    // Each driver's place is a little apart, so ask which area it belongs to.
    if (country) drive.retryAt = country.nearest(side, at).stop;
    if (freeTow) drive.towBoat();
    return drive;
  };
  let initial = home;
  if (resume) initial = [resume.s, resume.side];
  else if (carryOn)
    initial = trip
      ? trip.spot(carryOn.at)
      : country
        ? country.clearing(carryOn.at)[0]
        : glass
          ? grid(carryOn.at, 0, carryOn.branch)
          : [carryOn.at, 0];
  let c = spawn(initial);
  c.vehicle.env.churn.restore((resume ?? carryOn)?.churn);
  c.vehicle.env.soil.restore((resume ?? carryOn)?.soil);
  // Retry from there goes to the last stop passed, not back to the spot it reloaded at.
  if (trip) c.retryAt = trip.origin;
  else if (glass || ((expedition || coffs) && net)) c.retryAt = start;
  if (resume && !trip && !country)
    c.retryAt = staged
      ? staged.stageAt(resume.s).stop
      : glass
        ? stages[stageAt(resume.s)][0]
        : ridgeStop(resume.s)[0];
  if (resume?.retryAt != null) c.retryAt = resume.retryAt;
  if (country && resume) c.found = resume.found;
  if (glass) c.retryBranch = trip?.branch ?? branch(c.x, c.s);
  if (carryOn) {
    c.retryAt = carryOn.at;
    if (glass && !trip) c.retryBranch = carryOn.branch;
    if (country) c.found = carryOn.branch;
    c.retries = carryOn.retries;
    if (tas && carryOn.shortcut) c.shortcut = true;
  }
  /** Keep the solo run's last stop on the device; forget it at the finish or back at the start. */
  const progressKey = () =>
    [c.retryAt, c.retries || 0, c.found ?? c.retryBranch ?? 0, !!c.shortcut].join(':');
  let kept = carryOn ? progressKey() : '';
  let savedRevision = 0,
    nextSave = 0;
  function keepProgress(flush = false) {
    if (!ownProgress) return;
    const passed = c.phase !== 'finished' && (trip || country ? pastStart(c) : c.retryAt > home[0] + 0.5);
    const now = passed ? progressKey() : '';
    const { churn, soil } = c.vehicle.env,
      revision = churn.revision + soil.revision;
    // Save a new stop immediately. Between stops, batch damage rather than
    // serialising every touched square on every physics step.
    if (now === kept && (!passed || revision === savedRevision || (!flush && performance.now() < nextSave)))
      return;
    kept = now;
    savedRevision = revision;
    nextSave = performance.now() + 2000;
    if (passed)
      saveStop(
        trackId,
        id,
        c.retryAt,
        c.found ?? c.retryBranch ?? 0,
        c.retries || 0,
        !!c.shortcut,
        churn.snapshot(),
        soil.snapshot(),
      );
    else forgetStop(trackId, id);
  }
  window.addEventListener('pagehide', () => keepProgress(true));
  attachOthers(true, resume);
  // For checks/online.mjs: the run and the other drivers, as this game sees them.
  if (net) window.farBeyondOnline = { net, buddy, run: () => c, retry: () => reset() };
  // Development checks for challenges and trees obscuring the driving camera.
  if (import.meta.env.DEV) {
    window.farBeyondRun = () => c;
    window.farBeyondView = () => ({ T, scene, cam, draw, clearTyres, chase, updateScenery, surroundings });
  }
  /** Put the other trucks in a new run: a start, a restart (`whole`) or a retry. */
  function attachOthers(whole, spot) {
    if (buddy) buddy.attach(c, whole);
    else net?.attach(c, spot);
  }
  function mateSays(text) {
    hud.toast('Mate · ' + text, 4200, true);
  }
  holdUpdatesWhile(() => c.phase !== 'ready');
  const tracks = trail(scene);
  mistOver(scene, weather);
  touch.el.inert = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keepProgress(true);
      releaseInputs();
      if (!paused && !menu && c.phase === 'driving') pause();
    }
  });
  const tell = (text) => hud.toast(text, 1500);
  // Settings can switch the gearbox mid-drive, from Pause. The truck keeps its current gear.
  preferences.onGearbox((mode) => {
    c.vehicle.setGearboxMode(mode);
    gearHint = { brake: 0, idle: 0, shown: -99 };
    updateTouch();
  });
  /** Manual gearbox: change up (1) or down (-1). Neutral and reverse are in the sequence. */
  function changeGear(dir) {
    if (!active() || paused || menu || !c.vehicle.manualGearbox) return;
    if (shift(c, dir)) {
      navigator.vibrate?.(12);
      updateTouch();
    }
  }
  // Show once in a while how to get going, if the pedals are doing nothing in Manual.
  let gearHint = { brake: 0, idle: 0, shown: -99 };
  function coachGears(input, dt) {
    const v = c.vehicle,
      d = v.drivetrain;
    if (!v.manualGearbox || !active() || paused || menu) return;
    const stopped = Math.abs(v.speed) < 0.3;
    gearHint.brake = stopped && input.drive < -0.3 && d.gear >= 0 ? gearHint.brake + dt : 0;
    gearHint.idle = stopped && input.drive > 0.3 && d.neutral ? gearHint.idle + dt : 0;
    const now = performance.now() / 1000;
    if (now - gearHint.shown < 9) return;
    const device = padMode ? 'pad' : document.body.classList.contains('touch-mode') ? 'touch' : 'keys';
    const down = { pad: 'D-pad ←', touch: '▼', keys: ',' }[device],
      up = { pad: 'D-pad →', touch: '▲', keys: '.' }[device];
    let text = '';
    if (gearHint.brake > 1.2) text = `Manual · change down with ${down} through N to R to reverse`;
    else if (gearHint.idle > 1.2) text = `In neutral · change up with ${up} for first gear`;
    if (!text) return;
    gearHint.shown = now;
    hud.toast(text, 3200);
  }
  // All challenges are solo runs from the beginning of the selected track.
  // On a hill climb, free play counts too.
  const wanted = requested(options) ?? (heightScored && !room && !freeTow ? challenges.hutrun : null);
  const blocked = wanted
    ? unavailable({
        room,
        climb: !heightScored && (climbStart !== undefined || !!section),
        def: wanted,
        vehicle: id,
      })
    : '';
  let store = null;
  try {
    store = localStorage;
  } catch {}
  const challenge = wanted && !blocked ? tracker(wanted, id, store, weather?.id, tuning?.willysStyle) : null;
  if (challenge?.def.score === 'height') challenge.truck = $('rig').textContent;
  // Apply the fault or restriction before even the first input, including on a restart.
  challenge?.update(c);
  if (blocked) hud.toast(blocked + ' · Free play', 5000);
  else if (carryOn)
    hud.toast(
      'Carrying on from ' +
        stopName(carryOn.at) +
        (phone ? ' · Menu to start again' : ' · Pause to start again'),
      5000,
    );
  const challengeNote = document.createElement('p');
  challengeNote.id = 'challenge-note';
  challengeNote.hidden = true;
  $('summary').after(challengeNote);
  $('pause-settings').onclick = () =>
    preferences.show({
      // Once the clock starts, keep this attempt on one set of rules.
      currentRun: c.phase === 'driving' && challenge?.counting(c) ? c.vehicle.difficulty : null,
      onDifficulty(mode) {
        c.vehicle.difficulty = mode;
        if (challenge) showScore();
      },
      onPicture() {
        sharp.reset();
        frames = elapsed = 0;
        scenery?.set(preferences.low);
        floorDetail(preferences.low);
        resize();
        redraw();
      },
    });
  // A restriction challenge's banned controls (challenges/challenge.js), by touch button.
  const touchName = { front: 'frontDiff', rear: 'rearDiff' };
  function updateTouch() {
    const v = c.vehicle;
    touch.update({
      covered: menu || paused || !active(),
      mode: 'drive',
      lowRange: v.transfer.mode === '4L',
      transferMode: v.transfer.mode,
      parkBrake: v.parkBrake,
      frontLocked: v.differentials.front,
      rearLocked: v.differentials.rear,
      precision: v.precisionCrawl,
      lightsOn: v.lights !== 'off',
      winchAttached: c.winch.attached,
      jackAvailable: c.jack.state === 'available',
      mate: !!buddy,
      manual: v.manualGearbox,
      gear: gearLabel(v.drivetrain),
      banned: Object.keys(c.banned ?? {}).map((k) => touchName[k] ?? k),
    });
    phoneMenu.hidden = !touch.visible;
  }
  const active = () => c.phase === 'ready' || c.phase === 'driving';
  const discovered = new Set(country?.areas.map((a) => a.id));
  const compact = matchMedia('(orientation: portrait) and (max-height: 700px)');
  const smallTip = challenge ? explain(wanted, id, 'rule') : '';
  const crossingTip = 'Follow the pale gravel upstream. Use low range, both locks and crawl.';
  const nearCreek = () => !trip && !recoveryTools && !training && ridge && c.retryAt === start && c.s < 60;
  function info() {
    const v = c.vehicle;
    updateTouch();
    keepProgress();
    // Say what just hurt the engine, while the driver can still change what they're doing.
    const hurt = c.engineNews;
    c.engineNews = null;
    if (hurt && hurt.health > 0)
      hud.toast(
        `${engineHurt[hurt.cause] ?? 'Engine damaged'} · engine ${Math.round(hurt.health * 100)}%`,
        2600,
      );
    if (c.tyreNews) hud.toast(c.tyreNews, 3200);
    c.tyreNews = '';
    if (c.flagNews) {
      if (!challenge)
        hud.toast(
          c.flagNews + (!country || country.id === 'flinders' ? ' · Flag reached' : ' · Found'),
          3200,
        );
      c.flagNews = '';
    }
    for (const text of guide?.news?.(c) ?? []) hud.toast(text, 4200);
    const device = padMode
      ? 'gamepad'
      : document.body.classList.contains('touch-mode')
        ? 'touch'
        : 'keyboard';
    hud.cameraHelp(device, !menu && !touch.visible, true, chase.preset, v.manualGearbox);
    hud.cockpitView = chase.preset === 'cockpit';
    const ahead = cam.getWorldDirection(direction);
    const state = buildHudState({
      vehicle: v,
      tools: c.tools,
      device,
      touchDrive: pedals ? 'pedals' : 'stick',
      mode: 'drive',
      cameraHeading: (360 + (Math.atan2(ahead.x, -ahead.z) * 180) / Math.PI) % 360,
      pois: guide?.marks?.(c) ?? [],
      discovered,
      supplies: true,
      repair: offer(c),
      anchorInReach:
        c.phase === 'driving' &&
        !c.banned?.winch &&
        // Out on the salt there is nothing to hook up to, so don't offer.
        (!country?.crust || c.anchors.some((a) => Math.hypot(a.point.x - c.x, a.point.z + c.s) < 31)) &&
        (!!expedition || coffs || (tas && c.depth > 0.01) || (!tas && c.s > 27) || !!net?.inReach()),
      episode: {
        title: expedition
          ? expedition.name + '  /  ' + expedition.title
          : coffs
            ? 'Coffs Harbour  /  Sawtooth Spur'
            : fraser
              ? 'Fraser Island'
              : tas
                ? 'Tasmania  /  Blackwater Track'
                : glass
                  ? 'Glasshouse'
                  : ridge
                    ? 'Wire Ridge'
                    : (run?.name ?? 'River crossing'),
        mission: buddy?.mission()
          ? buddy.mission()
          : guide
            ? guide.mission(c, net)
            : run
              ? run.label + ' · ' + run.name
              : c.s < 59
                ? 'Climb the far bank'
                : 'Pass between the flags',
        clock: '',
        deadline: '',
        urgent: !!guide?.approachTip?.(c) || !!buddy?.mission(),
      },
    });
    if (staged && c.phase === 'ready' && device === 'keyboard')
      state.prompts.push({ keys: 'WASD', text: 'Drive' });
    const ask = c.phase === 'driving' && buddy?.prompt();
    if (ask)
      state.prompts.push({ keys: { gamepad: 'A / ✕', touch: 'MATE', keyboard: 'U' }[device], text: ask });
    if (challenge) {
      state.run = challenge.hud(c, device === 'touch');
      // The needle shows the real tank, so On fumes starts near empty. Warn at 15% of the ration.
      if (c.fuelRation) state.supplies.ration = c.fuelRation;
      if (state.run.tip && device === 'touch' && compact.matches) {
        // There is room for one short line above the cab. Restore the stage as soon as we move.
        state.run.tip = nearCreek() && wanted.id === 'hutrun' ? 'Follow the pale gravel upstream.' : smallTip;
        state.episode = null;
      }
      // The warning sits on the Upright prompt, next to the button it is about.
      if (challenge.counting(c) && c.jack.state === 'available') {
        const upright = state.prompts.find((p) => p.text === 'Right vehicle');
        if (upright) upright.text = 'Right vehicle (ends this attempt)';
        else state.run.note = 'Righting ends this attempt';
      }
    }
    if (freeTow) {
      // Show each warning once, without putting a timer on the screen.
      const t = c.trailer;
      const warning = t.jackknifed
        ? 'Pull forward to straighten the trailer'
        : t.tiltDeg() >= 35
          ? 'Trailer tipping · ease off'
          : '';
      if (warning && warning !== c.towWarning) hud.toast(warning, 2400);
      c.towWarning = warning;
    }
    if (c.phase === 'ready' && device !== 'touch')
      state.prompts.push({ keys: padMode ? 'LB' : 'Q', text: 'Tools' });
    if (c.phase === 'ready' && device !== 'touch' && v.manualGearbox)
      state.prompts.push({ keys: padMode ? 'D-pad ← →' : ', .', text: 'Change gear' });
    if (recoveryTools) {
      // Offered beside the boards, and from anywhere once the truck has stopped.
      const left = c.tools.planks.placed.length && Math.abs(v.speed) < 0.45;
      const offer = state.prompts.find((p) => p.text === 'Pick up boards');
      const keys = device === 'touch' ? 'Tools' : 'G';
      if (offer) offer.keys = keys;
      else if (left) state.prompts.push({ keys, text: 'Pick up boards' });
    }
    hud.update(state);
  }
  const direction = new T.Vector3();
  function showScore() {
    const mode = preferences.difficultyName(c.vehicle.difficulty);
    challengeNote.textContent = mode + ' · ' + challenge.summary(c, $('rig').textContent);
    if (paused) {
      const tip = nearCreek() ? crossingTip : guide?.approachTip?.(c);
      if (tip) challengeNote.textContent += ' ' + tip;
    }
  }
  function dialog() {
    const end = !active();
    updateTouch();
    $('phoneSettings').hidden = !(paused && document.body.classList.contains('touch-mode'));
    $('dialog').hidden = !paused && !end;
    $('hud').hidden = paused || end;
    hud.setVisible(!paused && !end);
    $('resume').hidden = end;
    $('pause-settings').hidden = !paused;
    if (!paused && !end) return;
    $('title').textContent = paused ? 'Paused' : c.phase === 'finished' ? 'Across the creek' : c.reason;
    $('summary').textContent = paused
      ? 'Cross the creek and pass between the orange flags. Press Q for tools when driving.'
      : c.phase === 'finished'
        ? c.time.toFixed(1) + ' seconds · Peak average wheel depth ' + c.peak.toFixed(2) + ' m'
        : 'Try the pale gravel on the upstream side.';
    $('again').textContent = end ? 'Drive again' : 'Restart';
    sectionDialog?.(c, paused);
    if (freeTow && c.trailer.tipped)
      $('summary').textContent = 'Retry to put the trailer upright at your last stop.';
    challengeNote.hidden = !challenge;
    if (challenge) {
      if (paused) {
        $('summary').textContent = challenge.tip;
        if (recoveryTools) $('title').textContent = 'Paused';
      }
      showScore();
      if (pastStart(c) && c.phase !== 'finished') $('again').textContent = 'Retry for practice';
    }
    if (!$('phoneSettings').hidden) {
      $('title').textContent = 'Menu';
      $('view-name').textContent = cameraPresets[chase.preset].label;
      showFullscreenChoice();
    }
    if (padMode) $(paused ? 'resume' : 'again').focus();
    releaseInputs();
    mix(c, false, 0, false);
  }
  // A quick retry from a later stop would silently end the scored attempt.
  // Use the same choice as Pause, leaving the player free to resume.
  function quickRetry() {
    if (challenge?.counting(c) && pastStart(c) && active()) {
      if (menu) tools();
      if (!paused) pause();
      $('again').focus();
      return;
    }
    reset();
  }
  function reset(beach = false) {
    if (staged || trip) beach = beach === true || c.phase === 'finished';
    const retry = (ridge || training) && !beach && c.phase !== 'finished';
    if ((beach || c.phase === 'finished') && (climbStart !== undefined || section) && home !== beachSpot) {
      home = beachSpot;
      options.delete('start');
      const url = new URL(location.href);
      url.searchParams.delete('start');
      history.replaceState(history.state, '', url);
      ownProgress = !net && !training && !wanted;
      if (ownProgress) forgetStop(trackId, id);
    }
    const old = c,
      v = old.vehicle;
    const psi = pressurePsi(v.condition);
    const drive = v.transfer.mode,
      lights = v.lights,
      front = v.differentials.front,
      rear = v.differentials.rear,
      crawl = v.precisionCrawl;
    // Pick a place before freeing the old run. A full stop may have no safe spot yet.
    const back = beach || staged ? beachSpot : home;
    const later =
      retry && (trip || country ? pastStart(old) : !glass && old.retryAt > Math.max(back[0], start));
    let spot = back;
    if (trip) {
      const at = later ? old.retryAt : trip.origin;
      spot = net ? net.retrySpot(at) : trip.spot(at);
    } else if (glass && retry) spot = grid(old.retryAt, seat, old.retryBranch);
    else if (later)
      spot = net ? net.retrySpot(old.retryAt) : country ? country.clearing(old.retryAt)[0] : [old.retryAt, 0];
    if (spot == null) {
      const message = 'The stop is full. Retry when a truck moves clear.';
      if (paused || !active()) $('summary').textContent = message;
      else tell(message);
      return;
    }
    old.physics.free();
    // A checkpoint replaces the truck, but the ground still belongs to
    // this attempt. Starting the entire course again gets untouched ground.
    c = spawn(spot, retry && pastStart(old) ? v.env : undefined);
    if (trip) {
      c.retryAt = later ? old.retryAt : trip.origin;
      if (glass) c.retryBranch = trip.branch;
    } else if (glass && retry) {
      c.retryAt = old.retryAt;
      c.retryBranch = old.retryBranch;
    }
    // Moved along to clear another truck: it is still that stop's retry.
    else if (later) c.retryAt = old.retryAt;
    if (country && retry) {
      c.found = old.found;
      // The lap clock keeps running through a retry.
      if (old.race && c.retryAt >= country.circuit?.stop)
        c.race = { ...old.race, base: old.race.base + old.time };
    }
    attachOthers(
      !(retry && pastStart(old)),
      retry && pastStart(old) && (later || glass) ? { s: c.s, side: c.x - road(c.s) } : null,
    );
    if (retry) {
      if (tas && old.shortcut && (trip ? tasStop(old.retryAt).m <= 704 : tasStop(old.retryAt).m >= 830))
        c.shortcut = old.shortcut;
      c.retries = (old.retries || 0) + 1;
      // Every truck starts in 4H. The lever goes round through 4L to 2H.
      for (let i = 0; i < 2 && c.vehicle.transfer.mode !== drive; i++) operate(c, 'range');
      c.vehicle.lights = lights;
      if (front) operate(c, 'front');
      if (rear) operate(c, 'rear');
      if (crawl) operate(c, 'crawl');
      for (let i = 1; i < tyrePressures.length && pressurePsi(c.vehicle.condition) !== psi; i++)
        operate(c, 'tyres');
    }
    keepProgress();
    challenge?.update(c);
    chase.reset();
    if (fraser) chase.orbit(0, -0.098);
    if (coffs) chase.orbit(0, 0.075);
    if (tas) chase.orbit(0, 0.085);
    if ((ridge || training) && options.get('camera') === 'cockpit') chase.selectPreset('cockpit');
    paused = false;
    choosing?.dispose();
    choosing = null;
    menu = false;
    $('kit').hidden = true;
    releaseInputs();
    bucket = 0;
    dialog();
  }
  /** Open tracks only: put the truck at any area chosen on the map. */
  function travel(stop) {
    if (c.timed) return;
    c.retryAt = stop;
    reset();
  }
  /** Glasshouse only: carry on from a lookout after finishing there. */
  function keepDriving() {
    if (c.phase !== 'finished') return;
    c.phase = 'driving';
    bucket = 0;
    dialog();
  }
  function pause() {
    if (menu) {
      tools();
      return;
    }
    if (!active()) return;
    paused = !paused;
    dialog();
  }
  // Tools holds the settings chosen at the start of a trip, handbrake included.
  const actions = ['range', 'crawl', 'front', 'rear', 'park', 'tyres', 'winch', 'lights', 'view'];
  if (recoveryTools) actions.push('boards', 'behind', 'collect');
  actions.push('target', 'mend');
  if (mateId) actions.push('mate', 'swap', 'bring');
  let choosing = null;
  let showShortcuts = false;
  function drawTools() {
    const v = c.vehicle;
    $('kit-name').textContent = 'Field tools';
    const labels = [
      'L · Range  ' + v.transfer.mode,
      'P · Crawl ' + (v.precisionCrawl ? 'on' : 'off'),
      'Z · Front diff  ' + (v.differentials.front ? 'locked' : 'open'),
      'X · Rear diff  ' + (v.differentials.rear ? 'locked' : 'open'),
      'Space · Handbrake  ' + (v.parkBrake ? 'on' : 'off'),
      'T · Tyres  ' + pressurePsi(v.condition) + ' psi',
      c.winch.attached ? 'E · Release cable' : 'E · Quick attach',
      'N · Lights ' + v.lights,
      'C · View  ' + cameraPresets[chase.preset].label,
    ];
    if (recoveryTools) {
      labels.push(
        'B · Boards ahead',
        'Shift+B · Boards behind',
        'G · Pick up (' + c.tools.planks.placed.length + ')',
      );
    }
    labels.push(c.winch.attached ? 'Y · Change anchor' : 'Y · Choose anchor');
    labels.push('K · ' + workLabel(c));
    if (buddy)
      labels.push(
        'U · ' + (buddy.prompt() ?? 'Mate: give me a hand'),
        'O · ' + (buddy.driver.order === 'lead' ? 'Mate: follow me' : 'Mate: go ahead'),
        ' · Mate: back to last stop',
      );
    // Keep the same controls under the pointer and preserve tab focus between changes.
    $('close').classList.toggle('selected', selection === actions.length);
    actions.forEach((k, i) => {
      const b = $('options').children[i] ?? document.createElement('button');
      b.dataset.action = k;
      const [shortcut, label] = labels[i].split(' · ');
      // Switched off by a restriction challenge: say so instead of the setting.
      const off = c.banned?.[k === 'target' ? 'winch' : k];
      b.textContent = off ? label.split('  ')[0] + ' · off' : label;
      b.setAttribute('aria-disabled', String(!!off));
      b.title = off || '';
      if (showShortcuts && shortcut.trim()) {
        const key = document.createElement('kbd');
        key.textContent = shortcut;
        b.append(key);
      }
      const engaged = [
        v.transfer.mode === '4L',
        v.precisionCrawl,
        v.differentials.front,
        v.differentials.rear,
        v.parkBrake,
        pressurePsi(v.condition) < 36,
        c.winch.attached,
        v.lights !== 'off',
      ];
      if (k === 'mend') b.classList.toggle('needed', !off && !!tyreJob(c));
      if (i < engaged.length) b.setAttribute('aria-pressed', String(engaged[i]));
      b.classList.toggle('selected', i === selection);
      b.onclick = () => {
        selection = i;
        act(k);
      };
      if (!b.isConnected) $('options').append(b);
    });
  }
  function previewTools() {
    // Show the selected camera, lights, boards and cable without advancing the truck or timer.
    pose(c, 0, clamp(bucket / dt));
    clearTyres(cam, c, chase.preset);
    updateScenery?.(cam);
    draw.render(scene, cam);
  }
  // Resizing clears the picture. Behind Pause, the tools and the end screens nothing else draws it again.
  function redraw() {
    if (!paused && !menu && active()) return;
    updateScenery?.(cam);
    draw.render(scene, cam);
  }
  window.addEventListener('resize', () => {
    if (menu && !choosing) previewTools();
    else redraw();
  });
  function tools() {
    if (paused || !active()) return;
    choosing?.dispose();
    choosing = null;
    menu = !menu;
    $('kit').hidden = !menu;
    releaseInputs();
    if (menu) {
      if (selection === actions.length) selection = 0;
      // With a tyre to fix, one press of Cross/A or Enter starts the work.
      if (c.tools.repair || offer(c)) selection = actions.indexOf('mend');
      // The touch controls are covered once the panel opens. Remember the input style.
      showShortcuts = !touch.visible && !padMode && !window.tvConvoy;
      $('kit-status').hidden = false;
      $('kit-status').textContent = 'Stop to change range or tyre pressure.';
      $('close').textContent = showShortcuts ? 'Back to driving  ·  Q or Esc' : 'Back to driving';
      $('kit').querySelector('p').textContent = touch.visible
        ? 'Hold IN to pull. Hold UPRIGHT after a rollover.'
        : padMode || window.tvConvoy
          ? 'D-pad to choose · Cross / A to use · Circle / B to close. Hold ↑ to winch in or ↓ to pay out.'
          : 'R pulls in, F pays out. Hold J to right a rolled truck.';
      if (recoveryTools)
        $('kit').querySelector('p').textContent += ' Stop to lay boards or pick them up from any distance.';
      drawTools();
      mix(c, false, 0, false);
    }
    info();
  }
  function act(key) {
    if (!active() || paused) return;
    // The anchor chooser can attach directly, so it must respect the same ban as E.
    if (key === 'target' && c.banned?.winch) key = 'winch';
    if (key === 'target') {
      const fromTools = menu;
      if (!menu) tools();
      const done = (message) => {
        if (fromTools) {
          choosing?.dispose();
          choosing = null;
          if (message) $('kit-status').textContent = message;
          drawTools();
          previewTools();
        } else {
          tools();
          if (message) tell(message);
        }
      };
      choosing = winchView(
        c,
        (camera) => {
          anchorView();
          clearTyres(camera, c, 'follow');
          updateScenery?.(camera);
          draw.render(scene, camera);
        },
        (anchor) => {
          if (!anchor) return done();
          const attached = c.anchors.includes(anchor) && c.winch.attach(c.vehicle, anchor);
          done(
            attached
              ? anchor.label + ' attached · ' + c.winch.distance().toFixed(1) + ' m'
              : c.winch.refused === 'blocked'
                ? 'No clear way for the rope'
                : 'Out of reach',
          );
        },
        padMode || !!window.tvConvoy,
        touch.visible || document.body.classList.contains('touch-mode'),
      );
      if (!choosing) done('Face a tree, rock or truck within 30 m');
      return;
    }
    if (['mate', 'swap', 'bring'].includes(key)) {
      if (!buddy) return;
      if (c.phase === 'ready' && key !== 'swap') {
        const wait = 'Set off first. Your mate is right behind you.';
        if (menu) $('kit-status').textContent = wait;
        else tell(wait);
        return;
      }
      const reply = { mate: buddy.help, swap: buddy.swap, bring: buddy.bringBack }[key]();
      // They answer on the track, so go back to it.
      if (menu) tools();
      if (reply) mateSays(reply);
      return;
    }
    const v = c.vehicle;
    let result;
    if (key === 'view') {
      chase.cyclePreset(menu);
      result = cameraPresets[chase.preset].label;
    } else if (key === 'lights') {
      v.lights = nextHeadlightMode(v.lights);
      sound.lightSwitch(v.lights === 'high');
      result = 'Lights ' + v.lights;
    } else result = operate(c, key, sound);
    // The work takes driving time, so go back to the track to watch it.
    if (key === 'mend' && menu && c.tools.repair) tools();
    if (menu) {
      $('kit-status').textContent = result;
      drawTools();
      if (['view', 'lights', 'winch', 'boards', 'behind', 'collect'].includes(key)) previewTools();
    } else tell(result);
  }
  function showFullscreenChoice() {
    const full = $('phone-fullscreen');
    full.hidden =
      !document.fullscreenElement &&
      (!document.fullscreenEnabled ||
        matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches);
    full.textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
  }
  document.addEventListener('fullscreenchange', showFullscreenChoice);
  $('phone-fullscreen').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      $('phone-fullscreen').hidden = true;
    }
  };
  $('phone-view').onclick = () => {
    chase.cyclePreset(true);
    $('view-name').textContent = cameraPresets[chase.preset].label;
  };
  $('phone-reset').onclick = () => {
    chase.recenter();
    $('view-name').textContent = cameraPresets[chase.preset].label;
  };
  function mute() {
    audio = !audio;
    $('wave').setAttribute('d', audio ? 'M17 8q4 4 0 8m3-11q6 7 0 14' : 'm17 10 5 5m0-5-5 5');
    $('phone-sound').textContent = audio ? 'Mute sound' : 'Enable sound';
    $('sound').setAttribute('aria-label', audio ? 'Mute sound' : 'Enable sound');
  }
  for (const [id, fn] of Object.entries({
    pause,
    resume: pause,
    retry: quickRetry,
    again: reset,
    sound: mute,
    'phone-sound': mute,
    camera: () => act('view'),

    tools,
    close: tools,
  })) {
    $(id).onclick = () => {
      $(id).blur();
      fn();
    };
  }
  const hotkeys = {
    KeyM: mute,
    KeyI: () => {
      hud.gaugeMode = hud.gaugeMode === 'auto' ? 'on' : hud.gaugeMode === 'on' ? 'off' : 'auto';
      tell('Gauges · ' + hud.gaugeMode);
    },
    KeyQ: tools,
    Escape: pause,
    Backspace: () => (menu ? tools() : quickRetry()),
    KeyV: () => chase.recenter(),
    Numpad5: () => chase.recenter(),
    Period: () => changeGear(1),
    Comma: () => changeGear(-1),
  };
  const binding = {
    KeyL: 'range',
    KeyZ: 'front',
    KeyX: 'rear',
    KeyP: 'crawl',
    KeyE: 'winch',
    KeyT: 'tyres',
    KeyK: 'mend',
    KeyC: 'view',
    KeyN: 'lights',
    KeyU: 'mate',
    KeyO: 'swap',
    Space: 'park',
  };
  function move(n) {
    if (choosing) {
      choosing.move(Math.sign(n), Math.abs(n) === 1);
      return;
    }
    const end = actions.length;
    // The full-width return button sits beneath both columns.
    if (selection === end) selection = n > 0 ? 0 : end - 1;
    else selection = selection + n < 0 ? end : Math.min(end, selection + n);
    drawTools();
    (selection === end ? $('close') : $('options').children[selection]).focus();
  }
  function useSelection() {
    if (selection === actions.length) tools();
    else act(actions[selection]);
  }
  window.addEventListener('keydown', (e) => {
    if (preferences.open) return;
    if (choosing) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.code === 'Tab') return;
      if (
        ['Enter', 'Space'].includes(e.code) &&
        e.target.matches('#winch-view button:focus-visible') &&
        !e.target.matches('.hook')
      )
        return;
      e.preventDefault();
      if (e.repeat) return;
      if (e.code.startsWith('Arrow')) {
        move({ ArrowUp: -2, ArrowDown: 2, ArrowLeft: -1, ArrowRight: 1 }[e.code]);
        $('winch-view').querySelector('.hook').focus();
      }
      if (['KeyE', 'Enter', 'Space'].includes(e.code)) choosing.attach();
      if (['Escape', 'KeyQ', 'KeyY', 'Backspace'].includes(e.code)) choosing.cancel();
      return;
    }
    if (e.target.matches('#kit button') && ['Enter', 'Space'].includes(e.code)) {
      if (e.repeat) e.preventDefault();
      return;
    }
    if (e.target.matches('#dialog button') && ['Enter', 'Space'].includes(e.code)) return;
    if (e.target.matches('textarea,input')) {
      if (e.code === 'Escape') {
        e.target.blur();
        if (paused) pause();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    padMode = false;
    if (e.code === 'Space' || e.code === 'Backspace' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!e.repeat) {
      if (e.code === 'KeyY' || (recoveryTools && ['KeyB', 'KeyG'].includes(e.code)))
        act(
          e.code === 'KeyB' ? (e.shiftKey ? 'behind' : 'boards') : e.code === 'KeyG' ? 'collect' : 'target',
        );
      else if (menu && e.code.startsWith('Arrow'))
        move({ ArrowUp: -2, ArrowDown: 2, ArrowLeft: -1, ArrowRight: 1 }[e.code]);
      else if (e.code === 'Enter') {
        if (menu) useSelection();
        else if (!active()) reset();
        else if (paused) pause();
      } else if (e.code === 'Space' && !menu) handbrake();
      else if (binding[e.code]) act(binding[e.code]);
      else hotkeys[e.code]?.();
    }
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('focus', () => (focused = true));
  window.addEventListener('blur', () => {
    focused = false;
    releaseInputs();
    // Online, clicking into a second window must not stop this truck for everyone else.
    if (!menu && !paused && c.phase === 'driving' && (!net || buddy)) pause();
    mix(c, false, 0, false);
  });
  const canvas = draw.domElement;
  // A right swipe or right stick should look right. The cab already turns that way.
  function pan(dx, dy) {
    chase.orbit(chase.preset === 'cockpit' ? dx : -dx, dy);
  }
  // Only touches that start on the scenery count. The pedals capture their own fingers.
  const pointers = new Map();
  canvas.style.touchAction = 'none';
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
  };
  canvas.onpointermove = (e) => {
    const drag = pointers.get(e.pointerId);
    if (!drag) return;
    pointers.set(e.pointerId, e);
    if (menu || paused) return;
    if (pointers.size === 2 && e.pointerType === 'touch' && chase.preset !== 'cockpit') {
      const [a, b] = pointers.values();
      const other = a === e ? b : a;
      if (other.pointerType !== 'touch') return;
      const gap = (p) => Math.max(24, Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY));
      chase.pinch(gap(e) / gap(drag));
    } else if (pointers.size === 1) {
      const dx = (e.clientX - drag.clientX) * 0.006;
      const dy = (e.clientY - drag.clientY) * 0.006;
      if (e.pointerType === 'touch') pan(dx, dy);
      else chase.orbit(dx, dy);
    }
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        pointers.delete(e.pointerId);
      };
  canvas.onwheel = (e) => chase.zoom(Math.sign(e.deltaY));
  const down = (...names) => Number(names.some((k) => keys.has(k)));
  let padPrev = [];
  // A short press latches the handbrake on or off. A longer one holds it on until the button is let go.
  const handTap = 300;
  let handPulled = null;
  function handbrake() {
    act('park');
    handPulled = !menu && !paused && c.vehicle.parkBrake ? performance.now() : null;
  }
  function letHandbrakeGo() {
    const long = performance.now() - handPulled >= handTap;
    handPulled = null;
    // Opening Tools or Pause lets the button go too, so this works behind them.
    if (long && c.vehicle.parkBrake) operate(c, 'park', sound);
    if (menu) drawTools();
  }
  function controls(delta) {
    const pad = Array.from(navigator.getGamepads?.() || []).find(Boolean);
    const btn = (i) => pad?.buttons[i]?.value || 0;
    const edge = (i) => !!btn(i) && !padPrev[i];
    const axis = (i) => {
      const v = pad?.axes[i] || 0;
      return Math.sign(v) * Math.max(0, (Math.abs(v) - 0.12) / 0.88);
    };
    if (pad && !document.activeElement.matches('textarea')) {
      if (pad.buttons.some((b) => b.value > 0.1) || axis(0)) padMode = true;
      if (preferences.open) {
        if (edge(1) || edge(9)) preferences.pad('back');
        else if (edge(0)) preferences.pad('drive');
        else
          for (const [k, action] of [
            [12, 'ArrowUp'],
            [13, 'ArrowDown'],
            [14, 'ArrowLeft'],
            [15, 'ArrowRight'],
          ]) {
            if (edge(k)) preferences.pad(action);
          }
      } else if (edge(9)) {
        if (active()) pause();
        else reset();
      } else if (paused || !active()) {
        const items = [...$('dialog').querySelectorAll('button')].filter((b) => b.offsetWidth);
        const moveBy = edge(14) || edge(12) ? -1 : edge(15) || edge(13) ? 1 : 0;
        if (moveBy && items.length)
          items[(items.indexOf(document.activeElement) + items.length + moveBy) % items.length].focus();
        if (edge(0)) {
          if (items.includes(document.activeElement)) document.activeElement.click();
          else if (paused) pause();
          else reset();
        }
        if (edge(1) && paused) pause();
      } else if (menu) {
        if (choosing && (edge(4) || edge(1))) choosing.cancel();
        else if (edge(11) && !choosing) act('view');
        else if (edge(4) || edge(1)) tools();
        else if (edge(0)) {
          if (!choosing) useSelection();
          else choosing.attach();
        } else
          for (const [k, inc] of [
            [12, -2],
            [13, 2],
            [14, -1],
            [15, 1],
          ])
            if (edge(k)) move(inc);
      } else if (!paused) {
        if (edge(4)) tools();
        if (edge(0)) act('mate');
        if (edge(3)) act('range');
        if (edge(2)) handbrake();
        if (edge(5)) act('winch');
        if (edge(11)) act('view');
        if (edge(8)) chase.recenter();
        // Circle/B is also held to right a rolled truck, so it only sets crawl while on the wheels.
        if (edge(1) && c.jack.state === 'idle' && c.vehicle.tiltDeg() <= jackTuning.tiltDeg) act('crawl');
        pan(axis(2) * delta * 1.8, axis(3) * delta * 1.8);
        // In Manual, D-pad left and right change gear instead of zooming, as in Over the Cape.
        if (c.vehicle.manualGearbox) {
          if (edge(15)) changeGear(1);
          if (edge(14)) changeGear(-1);
        } else if (btn(14) || btn(15)) chase.zoom((btn(15) - btn(14)) * 6 * delta);
      }
    }
    if (handPulled !== null && !keys.has('Space') && !btn(2) && !held.has('handbrake')) letHandbrakeGo();
    padPrev = pad?.buttons.map((b) => b.value) || [];
    const stick = throttleBrakeFromStick(pedals ? 0 : touchY, touchX);
    const pedal = Number(held.has('accelerate')) - Number(held.has('brake'));
    return {
      drive: clamp(
        pedal +
          stick.throttle -
          stick.brake +
          down('KeyW', 'ArrowUp') -
          down('KeyS', 'ArrowDown') +
          btn(7) -
          btn(6),
        -1,
        1,
      ),
      steer: down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft'),
      axis: Math.abs(touchX) > Math.abs(axis(0)) ? touchX : axis(0),
      horn: down('KeyH') || btn(10),
      jack: held.has('jack') || down('KeyJ') || btn(1),
      winchIn: held.has('winchIn') || down('KeyR') || btn(12),
      winchOut: held.has('winchOut') || down('KeyF') || btn(13),
    };
  }
  const dt = 1 / 60;
  // A 12 ms cutoff would discard every other refresh on a 90 Hz phone.
  const due = phone ? phoneFrames() : null;
  let lastVista = 0,
    resizePending = false;
  function frame(now) {
    const raw = (now - previous) / 1000;
    if (due ? !due(now) : raw < 0.0095) {
      requestAnimationFrame(frame);
      return;
    }
    previous = now;
    const delta = clamp(raw, 0, 0.1);
    const input = controls(delta);
    coachGears(input, delta);
    net?.frame(c, now);
    if (!trip && ridge && !glass && c.phase === 'finished' && now - lastVista > 33) {
      const gap = Math.min(0.1, (now - lastVista) / 1000);
      clock += gap;
      lastVista = now;
      surroundings(clock, c);
      finishView(cam, c);
      // Take in the view keeps a little wind; the truck and tools stay silent.
      mix(c, audio && focused && (staged || $('dialog').classList.contains('quiet')), gap, false, true);
      updateScenery?.(cam);
      draw.render(scene, cam);
    }
    if (!paused && !menu && c.phase !== 'finished' && c.phase !== 'stuck') {
      // Changing the drawing buffer erases it. Do this only on a frame that
      // will immediately draw the new size, never after presenting a frame.
      if (resizePending) {
        // Fewer pixels alone don't help a machine that is held up by the number of shapes.
        if (phone || country)
          (scenery ?? quality)?.set(preferences.low || !!window.tvConvoy, sharp.scale < 1);
        floorDetail(preferences.low || sharp.scale < 1);
        resize();
        resizePending = false;
      }
      bucket += delta;
      clock += delta;
      while (bucket >= dt) {
        buddy?.tick(dt);
        net?.beforeStep(c, dt);
        step(c, input, dt, sound);
        buddy?.step(dt);
        const split = challenge?.update(c);
        if (split?.kind === 'split') hud.runResult(...challenge.card(split), 3000);
        head(c, dt);
        bucket -= dt;
        if (c.phase === 'finished' || c.phase === 'stuck') {
          dialog();
          break;
        }
      }
      if (!trip && ridge && !glass && c.phase === 'finished') chase.selectPreset('follow');
      pose(c, delta, clamp(bucket / dt));
      buddy?.draw(now, clamp(bucket / dt), dt);
      clearTyres(cam, c, chase.preset);
      surroundings(clock, c, clamp(bucket / dt));
      if (recoveryTools && scene.children.find((o) => o.isDirectionalLight).shadow.needsUpdate)
        draw.shadowMap.needsUpdate = true;
      if (!trip && ridge && !glass && c.phase === 'finished') {
        finishView(cam, c);
      }
      tracks(c, delta);
      info();
      mix(c, audio && $('dialog').hidden, delta, chase.preset === 'cockpit');
      updateScenery?.(cam);
      draw.render(scene, cam);
      if (raw < 0.25) {
        frames++;
        elapsed += raw;
      }
      if (elapsed > 2) {
        const fps = frames / elapsed;
        $('perf').textContent =
          Math.round(fps) +
          ' fps · ' +
          draw.domElement.width +
          ' × ' +
          draw.domElement.height +
          ' · ' +
          draw.info.render.calls +
          ' draws · ' +
          sound.info().engineVoice;
        if (sharp.reading(fps)) resizePending = true;
        frames = elapsed = 0;
      }
    }
    $('load').hidden = true;
    requestAnimationFrame(frame);
  }
  $('perf').hidden = !location.hash.includes('fps');
  sound.prepare();
  // Dust, flung dirt and the like stay hidden until they are needed. Prepare their shaders now, as
  // building one during the drive holds the picture for up to a second on slower machines.
  await draw.compileAsync(scene, cam);
  // Not before a retry, a reload or a link straight to the drive, and not while friends wait in a room.
  if (chosen && (!net || buddy) && !offline && introsOn()) {
    const shadow = scene.children.find((o) => o.isDirectionalLight).shadow;
    await arrival({
      cam,
      c,
      trip,
      weather,
      show(delta, time, at, aim, near) {
        pose(c, delta, 1);
        buddy?.draw(performance.now(), 1, dt);
        aim();
        // Leaves thin out in front of the truck, but not in the views of the track.
        clearTyres(cam, c, near ? chase.preset : 'cockpit');
        // The sky, water, shadows and nearby plants are drawn round the truck, so stand it in the picture.
        surroundings(time, Object.create(c, Object.getOwnPropertyDescriptors(at)));
        if (shadow.needsUpdate) draw.shadowMap.needsUpdate = true;
        updateScenery?.(cam);
        draw.render(scene, cam);
        $('load').hidden = true;
      },
      listen: (delta) => mix(c, focused && !document.hidden, delta, false, true),
    });
    draw.shadowMap.needsUpdate = true;
    previous = performance.now();
  }
  requestAnimationFrame(frame);
}
play().catch((error) => {
  console.error(error);
  $('load').textContent = 'Unable to load the track · ' + error.message;
});
