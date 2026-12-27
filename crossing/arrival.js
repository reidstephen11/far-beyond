// The short intro before a track: two views of what's ahead, then the camera comes in low past the truck
// and swings round to where the drive begins. Nothing moves in the game until it ends.
import * as T from 'three';
import { clamp, ground, road, smooth, staged } from './drive.js';
import { expedition } from '../expeditions/route.js';
import { route, track } from '../challenges/track.js';
import { courses } from './postcards.js';
import { views } from './arrivalShots.js';
import { padPress, skipLabel, takeKeys } from './opening.js';
import { sound } from './sound.js';

/** Seconds for each view, for the look at the truck, and to swing in behind it. The music is cut to these. */
const VIEW = 2.5,
  TRUCK = 2.2,
  SWING = 1.7;
const lerp = T.MathUtils.lerp;
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** A wide picture's angle of view, opened up on a phone held upright. */
function lens(cam, degrees) {
  const half = Math.tan((degrees * Math.PI) / 360) * Math.max(1, 1.25 / cam.aspect);
  return (Math.atan(half) * 360) / Math.PI;
}

/** Never under the ground or in the water. */
function clear(p, room) {
  const s = -p.z;
  p.y = Math.max(p.y, ground(p.x, s) + room, (staged?.waterAt?.(p.x, s) ?? -Infinity) + room);
  return p;
}
function spot([s, side, up]) {
  const x = road(s) + side;
  return new T.Vector3(x, ground(x, s) + up, -s);
}

/**
 * @param {object} game what the drive draws with: { cam, c, trip, weather, show, listen }.
 *   show(dt, time, at, aim, near) poses the truck, calls aim() to place the camera, then draws around
 *   `at`. `near` says whether the truck is the subject.
 *   listen(dt) keeps the wind, water and birds going. The driver starts the engine.
 */
export function arrival({ cam, c, trip, weather, show, listen }) {
  const course = courses[route];
  const el = document.createElement('div');
  el.id = 'arrival';
  el.innerHTML = `<div class="arrival-black"></div>
    <div class="arrival-name"><small></small><strong></strong><span></span></div>
    <div class="intro-buttons"><button type="button" class="intro-skip"></button></div>`;
  const text = (tag, value) => (el.querySelector(tag).textContent = value);
  text('small', course.region);
  text('strong', expedition?.obstacle?.name ?? track);
  text(
    'span',
    [trip ? trip.from + ' → ' + trip.to : (expedition?.obstacle?.detail ?? course.detail), weather?.name]
      .filter(Boolean)
      .join('  ·  '),
  );
  text('.intro-skip', skipLabel());
  const black = el.querySelector('.arrival-black');
  document.body.append(el);
  document.body.classList.add('arriving');

  const shots = views.map((v) => ({
    from: spot(v.from),
    to: spot(v.to),
    look: spot(v.look),
    fov: v.fov ?? 40,
  }));
  const reveal = shots.length * VIEW,
    swing = reveal + TRUCK,
    end = swing + SWING;
  const v = c.vehicle.body.translation();
  const truck = { x: v.x, y: v.y, s: -v.z };
  const heading = new T.Vector3(0, 0, -1).applyQuaternion(c.vehicle.body.rotation());
  const yaw = Math.atan2(heading.x, -heading.z);
  const centre = new T.Vector3(v.x, v.y, v.z);
  // Stand back further from a long vehicle. The FJ40's axles are 2.3 m apart.
  const size = Math.max(...c.vehicle.tuning.wheels.map((w) => Math.abs(w.z))) / 1.15;
  const look = new T.Vector3(),
    home = new T.Vector3(),
    ahead = new T.Vector3(),
    gaze = new T.Quaternion();
  /** Places the camera round the truck: angle from straight behind it, distance and height. */
  function around(angle, distance, height) {
    const a = yaw + angle;
    cam.position.set(centre.x - Math.sin(a) * distance, centre.y + height, centre.z + Math.cos(a) * distance);
    clear(cam.position, 0.35);
  }

  let time = 0,
    done = false,
    previous = performance.now();
  const skip = () => (done = true);
  const giveKeysBack = takeKeys(skip);
  const pressed = padPress();
  el.onclick = skip;
  const quiet = sound.cue('cue');

  function aim() {
    const shot = shots[Math.floor(time / VIEW)];
    if (time < reveal && shot) {
      const k = (time % VIEW) / VIEW;
      clear(cam.position.lerpVectors(shot.from, shot.to, k), 0.4);
      cam.lookAt(shot.look);
      cam.fov = lens(cam, shot.fov);
    } else {
      // The drive's own camera has just been placed. Remember it, to finish there.
      home.copy(cam.position);
      gaze.copy(cam.quaternion);
      const fov = cam.fov;
      const k = clamp((time - reveal) / TRUCK),
        turned = smooth(swing, end, time);
      const back = home.clone().sub(centre);
      const angle = Math.atan2(-back.x, back.z) - yaw;
      const a = 2.72 - 0.16 * k,
        d = (5.9 - 0.7 * k) * size,
        h = 0.05 + 0.25 * k;
      around(
        turn(a, angle, turned),
        lerp(d, Math.hypot(back.x, back.z), turned),
        lerp(h, back.y, turned) + Math.sin(turned * Math.PI) * 0.7,
      );
      // The drive's camera looks a little past the truck, so shift from one to the other on the way round.
      ahead.set(0, 0, -back.length()).applyQuaternion(gaze).add(home);
      look.copy(centre);
      look.y += 0.35;
      cam.lookAt(look.lerp(ahead, turned));
      cam.fov = lerp(lens(cam, 36), fov, turned);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  return new Promise((resolve) => {
    function finish() {
      giveKeysBack();
      document.body.classList.remove('arriving');
      el.classList.add('leaving');
      el.style.pointerEvents = 'none';
      black.remove();
      setTimeout(() => el.remove(), 1000);
      resolve();
    }
    function frame(now) {
      try {
        if (advance(now)) return finish();
        requestAnimationFrame(frame);
      } catch (error) {
        // An intro must never keep someone from the drive.
        console.error(error);
        finish();
      }
    }
    function advance(now) {
      const dt = clamp((now - previous) / 1000, 0, 0.1);
      previous = now;
      time += dt;
      if (pressed()) skip();
      const view = !done && time < reveal ? shots[Math.floor(time / VIEW)] : null;
      const at = view ? { x: view.look.x, y: view.look.y, s: -(view.look.z + view.to.z) / 2 } : truck;
      if (done || time >= end) {
        if (done) quiet();
        show(dt, time, truck, () => {}, true);
        return true;
      }
      el.classList.toggle('named', time > 0.35 && time < (reveal || swing) - 0.25);
      if (time > swing + 0.5) el.classList.add('leaving');
      black.style.opacity = String(1 - smooth(0, 0.7, time));
      show(dt, time, at, aim, !view);
      listen(dt);
      return false;
    }
    requestAnimationFrame(frame);
  });
}
