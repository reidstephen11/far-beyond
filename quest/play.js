import * as T from 'three';
import { glass, branch, grid } from '../glasshouse/route.js';
import { tas, stages } from '../tasmania/route.js';
import { imageFor } from '../tasmania/menu.js';
import { start, clamp, recoveryTools } from '../crossing/drive.js';
import { world } from '../crossing/world.js';
import { markerView } from '../crossing/markerPosts.js';
import { truck } from '../crossing/truck.js';
import { init, create, operate, step } from '../crossing/simulation.js';
import { trail } from '../crossing/trail.js';
import { mix, sound } from '../crossing/sound.js';
import { holdUpdatesWhile } from '../crossing/update.js';
import { seat, choices } from './cab.js';
import { controls } from './controls.js';
import { timing } from './timing.js';
import { divideScenery } from './scenery.js';
import './briefing.css';

const locations = [
  ['glasshouse', 'Glasshouse', 'Glasshouse'],
  ['wire-ridge', 'Wire Ridge', 'Paperbark Crossing'],
  ['tasmania', 'Tasmania', 'Split Log Creek'],
];
const [track, , section] = locations[glass ? 0 : tas ? 2 : 1];

function briefing() {
  const el = document.createElement('main');
  el.id = 'quest';
  document.title = 'Far Beyond Driven · Quest 3 · ' + section;
  const photo = tas ? imageFor('shortie') : './garage/' + (glass ? 'glasshouse/' : '') + 'shortie.webp';
  el.style.setProperty('--image', 'url("' + new URL(photo, location.href).href + '")');
  el.innerHTML = `
    <div class="photo"></div>
    <article>
      <header>Far Beyond Driven <small title="${__BUILD_LABEL__}">${__GAME_VERSION__} &nbsp; / &nbsp; Quest 3 trial</small></header>
      <div><h1>${section}</h1>
      <p class="subtitle">FJ40 &nbsp; / &nbsp; Automatic &nbsp; / &nbsp; Seated VR${tas ? ' &nbsp; / &nbsp; Rain' : ''}</p></div>
      <nav aria-label="Test location">${locations
        .map(
          ([id, name]) =>
            `<a href="?vr&track=${id}" ${id === track ? 'aria-current="page"' : ''}>${name}</a>`,
        )
        .join('')}</nav>
      <dl>
        <dt>Left stick</dt><dd>Steer</dd>
        <dt>Right trigger</dt><dd>Accelerate</dd>
        <dt>Left trigger</dt><dd>Brake, then hold to reverse</dd>
        <dt>Right stick</dt><dd>Click to centre your view</dd>
        <dt>X / Y</dt><dd>Pause and tools / change range</dd>
        <dt>A / B</dt><dd>Attach winch / hold to right the truck</dd>
      </dl>
      <aside><p id="instructions">Sit facing forward with both controllers. Look around while parked first. Aim for a steady 72 fps. To see results, press X, push the right stick up once and press A. No progress is saved.</p><output aria-live="polite"></output></aside>
      <footer><button disabled>Enter VR</button><a href="./">Main menu</a></footer>
      <aside aria-live="polite"><p role="status">Checking for a headset…</p></aside>
    </article>`;
  document.body.replaceChildren(el);
  return {
    button: el.querySelector('button'),
    status: el.querySelector('[role=status]'),
    result: el.querySelector('output'),
  };
}

export async function trial(difficulty) {
  const { button, status, result } = briefing();
  let busy = false;
  holdUpdatesWhile(() => busy);
  try {
    if (!(await navigator.xr?.isSessionSupported('immersive-vr'))) {
      button.hidden = true;
      status.textContent = 'Open this link in Meta Quest Browser on your Quest 3 to enter VR.';
      return;
    }
    status.textContent = 'Preparing the FJ40 and track…';
    const game = await prepare(difficulty);
    status.textContent = 'Ready. Face forward and select Enter VR.';
    button.disabled = false;
    button.onclick = async () => {
      button.disabled = busy = true;
      status.textContent = 'Entering VR…';
      let session;
      try {
        // The request must be made directly inside the button gesture.
        sound.start();
        session = await navigator.xr.requestSession('immersive-vr');
        const finish = (summary, error) => {
          document.querySelector('#quest #instructions').hidden = true;
          result.textContent = summary;
          status.textContent = error || 'Last run at ' + section + ' · Game frames, excluding pauses';
          button.textContent = 'Enter VR again';
          result.scrollIntoView({ block: 'nearest' });
          button.disabled = busy = false;
        };
        await game.enter(session, finish);
      } catch (error) {
        if (session) await session.end().catch(() => {});
        status.textContent = 'Could not enter VR. Check headset permissions and try again. ' + error.message;
        button.disabled = busy = false;
      }
    };
  } catch (error) {
    console.error(error);
    status.textContent = 'Could not prepare VR. ' + error.message;
    button.hidden = true;
  }
}

async function prepare(difficulty) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(80, 1, 0.04, 440);
  const draw = new T.WebGLRenderer({ stencil: true, antialias: false, powerPreference: 'high-performance' });
  draw.setSize(256, 256, false);
  draw.shadowMap.enabled = draw.shadowMap.needsUpdate = true;
  draw.shadowMap.type = T.PCFShadowMap;
  draw.shadowMap.autoUpdate = false;
  draw.xr.setReferenceSpaceType('local');
  draw.xr.setFoveation(0);
  // The default weather belongs to each track, including Tasmania's rain.
  const { water, obstacles, shadeRock, ready } = world(scene);
  await ready;
  const sun = scene.children.find((o) => o.isDirectionalLight);
  const showMarkers = markerView(scene, obstacles);
  const landscape = scene.children.slice();
  const [R, { pose, chase }] = await Promise.all([init(), truck(scene, camera, shadeRock, draw, 'shortie')]);
  if (!tas) divideScenery(scene, landscape);
  const tracks = trail(scene);
  chase.selectPreset('cockpit');
  chase.headMotionEnabled = false;
  const view = seat(scene, camera, chase.seat.pitch);
  const home = tas ? stages.find((s) => s.name === section).stop : start;
  const dt = 1 / 60;
  let c, bucket, clock;
  function reset(retry = false) {
    const at = retry ? c.retryAt : home;
    const fork = retry ? c.retryBranch : 0;
    const [s, side] = glass ? grid(at, 0, fork) : [at, 0];
    c?.physics.free();
    c = create(R, obstacles, 'shortie', s, side);
    c.vehicle.difficulty = difficulty;
    c.vehicle.setGearboxMode('automatic');
    c.retryAt = at;
    if (glass) c.retryBranch = branch(c.x, c.s);
    bucket = clock = 0;
  }
  function update(delta) {
    // The moving vehicle shadow has its own light camera, never the two eyes.
    const enabled = draw.xr.enabled;
    draw.xr.enabled = false;
    try {
      pose(c, delta, clamp(bucket / dt));
      water(clock, c);
      showMarkers(c, clamp(bucket / dt));
      if (recoveryTools && sun.shadow.needsUpdate) draw.shadowMap.needsUpdate = true;
      tracks(c, delta);
    } finally {
      draw.xr.enabled = enabled;
    }
    view.follow();
  }
  reset();
  update(0);
  draw.render(scene, camera);
  sound.setVehicle('shortie');
  sound.prepare();
  mix(c, false, 0, true);

  async function enter(session, finish) {
    const pad = controls(),
      meter = timing();
    let previous,
      selected = null,
      recenter = true,
      finished = false;
    let message = '',
      until = 0,
      picture = '',
      error;
    let visible = session.visibilityState === 'visible';
    function pause() {
      selected = 0;
      pad.release();
      meter.interrupt();
      mix(c, false, 0, true);
    }
    function resume() {
      selected = null;
      pad.release();
      previous = undefined;
      until = 0;
    }
    function exit() {
      if (finished) return;
      finished = true;
      draw.setAnimationLoop(null);
      draw.xr.enabled = false;
      mix(c, false, 0, true);
      finish(
        [meter.report(), picture, session.frameRate && session.frameRate + ' Hz'].filter(Boolean).join(' · '),
        error,
      );
      reset();
      update(0);
    }
    // Let Three restore its original render target before preparing another run.
    session.addEventListener('end', () => setTimeout(exit, 0), { once: true });
    session.addEventListener('visibilitychange', () => {
      visible = session.visibilityState === 'visible';
      previous = undefined;
      if (!visible) pause();
    });
    draw.xr.enabled = true;
    await draw.xr.setSession(session);
    if (finished) return;
    // Start sending frames even if the browser defers or declines a rate change.
    if (session.updateTargetFrameRate && session.supportedFrameRates?.includes(72)) {
      session.updateTargetFrameRate(72).catch(() => {});
    }
    const space = draw.xr.getReferenceSpace();
    space.addEventListener('reset', () => {
      recenter = true;
    });
    function tick(now, frame) {
      if (!frame || finished) return;
      const head = frame.getViewerPose(space);
      if (!head) {
        if (previous != null) pause();
        previous = undefined;
        return;
      }
      const delta = previous == null ? 0 : clamp((now - previous) / 1000, 0, 0.1);
      previous = now;
      const p = pad.read(session.inputSources);
      if (visible && (recenter || p.centre)) {
        view.centre(head.transform);
        recenter = false;
      }
      const stopped = c.phase === 'stuck' || c.phase === 'finished';
      function act(key) {
        message = operate(c, key, sound);
        until = now + 3000;
      }
      if (!visible || !p.paired) {
        if (selected == null && c.phase === 'driving') pause();
        pad.release();
      } else if (p.pause && !stopped) {
        if (selected == null) pause();
        else resume();
      } else if (selected != null) {
        const rows = choices(c);
        selected = (selected + p.move + rows.length) % rows.length;
        if (p.select) {
          const key = rows[selected][0];
          if (key === 'leave') {
            void session.end();
            return;
          }
          if (key === 'retry' || key === 'restart') {
            reset(key === 'retry');
            update(0);
            resume();
          } else if (key === 'resume') resume();
          else {
            act(key);
            // The work takes driving time, so go back to the cab to watch it.
            if (key === 'mend' && c.tools.repair) resume();
          }
        }
      } else if (p.armed) {
        if (p.select) act('winch');
        if (p.range) act('range');
        bucket += delta;
        clock += delta;
        while (bucket >= dt) {
          step(c, p.input, dt, sound);
          if (c.tyreNews) {
            message = c.tyreNews;
            until = now + 3200;
            c.tyreNews = '';
          }
          bucket -= dt;
          if (c.phase === 'finished' || c.phase === 'stuck') {
            pause();
            break;
          }
        }
        update(delta);
        mix(c, selected == null, delta, true);
      }
      const hz = session.frameRate || 72;
      if (visible && selected == null && p.armed) meter.tick(now, hz, c.phase === 'driving');
      else meter.interrupt();
      const hint = !p.paired
        ? 'Wake both controllers'
        : !p.armed && selected == null
          ? 'Release triggers and sticks'
          : now < until
            ? message
            : '';
      view.panels(c, meter.fps, selected, hint);
      // Always draw the tracked view, even with the simulation paused.
      draw.render(scene, view.eyes);
      if (!picture) {
        const rect = draw.xr.getCamera().cameras[0]?.viewport;
        if (rect) picture = rect.z + ' × ' + rect.w + ' per eye';
      }
    }
    draw.setAnimationLoop((now, frame) => {
      try {
        tick(now, frame);
      } catch (e) {
        console.error(e);
        error = 'VR stopped. ' + e.message;
        draw.setAnimationLoop(null);
        void session.end();
      }
    });
  }
  return { enter };
}
