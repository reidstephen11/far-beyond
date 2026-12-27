// The film that plays when the game opens: a day in the FJ40, ending on the title. The menu waits
// underneath, so nothing takes longer to load. Any key, tap or controller button skips it.
import { preferences } from './preferences.js';
import { holdUpdatesWhile } from './update.js';
import { isTouchDevice } from '../src/ui/touchControls.ts';
import './intro.css';

const FILM = './intro/opening';
/** Seconds into the film when the title arrives, and when the menu starts to show through. */
const TITLE = 19,
  END = 25;
/** Give up when the film hasn't started, or has stopped to load, for this many milliseconds. */
const PATIENCE = 3000;
const params = new URLSearchParams(globalThis.location?.search);
/**
 * Test browsers go straight to the menu and the track. Add ?intro to a link to see the intros there, or
 * ?intro=off to leave them out anywhere.
 */
export const introsOn = () =>
  params.get('intro') !== 'off' && (params.has('intro') || (preferences.intros && !navigator.webdriver));

/** A press on any controller button since the last call. Held buttons don't count. */
export function padPress() {
  let held = null;
  return () => {
    const down = Array.from(navigator.getGamepads?.() ?? []).some((p) => p?.buttons.some((b) => b.pressed));
    const fresh = down && held === false;
    held = down;
    return fresh;
  };
}

/** Catch keys before the game's own shortcuts do. Returns a function that lets them through again. */
export function takeKeys(press) {
  const down = (e) => {
    // Leave the browser's own shortcuts alone, such as reload.
    if (e.metaKey || e.ctrlKey || e.altKey || /^F\d+$/.test(e.key)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat && !['Shift', 'CapsLock'].includes(e.key)) press(e);
  };
  window.addEventListener('keydown', down, true);
  return () => window.removeEventListener('keydown', down, true);
}

export const skipLabel = () => (window.tvConvoy ? '✕ / A   Skip' : 'Skip');

/** Plays the film over the menu, then hands the menu the keys and controller. */
export function openingFilm(garage, ready) {
  const small = isTouchDevice();
  const screenEl = document.createElement('div');
  screenEl.id = 'opening';
  screenEl.innerHTML = `<video playsinline preload="auto" disablepictureinpicture></video>
    <div class="opening-title" aria-hidden="true"></div>
    <div class="intro-buttons"><button type="button" class="intro-sound" hidden>Turn on sound</button>
      <button type="button" class="intro-skip"></button></div>`;
  const video = screenEl.querySelector('video'),
    title = screenEl.querySelector('.opening-title'),
    unmute = screenEl.querySelector('.intro-sound'),
    skip = screenEl.querySelector('.intro-skip');
  title.append(garage.querySelector('h1 svg').cloneNode(true));
  skip.textContent = skipLabel();
  video.volume = preferences.volume;
  video.src = FILM + (small ? '-small' : '') + '.mp4';
  garage.inert = true;
  document.body.append(screenEl);

  let over = false,
    moved = performance.now(),
    last = 0;
  // A new version of the game would reload the page. It waits for the menu.
  holdUpdatesWhile(() => !over);
  const pressed = padPress();
  function end() {
    if (over) return;
    over = true;
    giveKeysBack();
    clearInterval(timer);
    screenEl.classList.add('leaving');
    const level = video.volume,
      from = performance.now();
    // The menu wakes once the film has faded, so the press that skipped it can't also press Drive.
    const fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - from) / 700);
      video.volume = level * (1 - k);
      if (k < 1) return;
      clearInterval(fade);
      video.pause();
      video.removeAttribute('src');
      video.load();
      screenEl.remove();
      garage.inert = false;
      ready();
    }, 40);
  }
  /** Browsers may keep a page silent until it is touched. The first tap then turns the sound on. */
  function soundOn() {
    video.muted = false;
    unmute.hidden = true;
  }
  const giveKeysBack = takeKeys((e) => {
    if (e.key.toLowerCase() !== 'm') return end();
    video.muted = !video.muted;
    unmute.hidden = !video.muted;
  });
  screenEl.onclick = (e) => {
    if (!unmute.hidden && !skip.contains(e.target)) soundOn();
    else end();
  };
  video.onended = video.onerror = end;
  const timer = setInterval(() => {
    const now = performance.now();
    if (video.currentTime !== last || document.hidden) moved = now;
    last = video.currentTime;
    screenEl.classList.toggle('titled', last >= TITLE);
    if (pressed() || last >= END || now - moved > PATIENCE) end();
  }, 50);
  const onHide = () => {
    if (over) return document.removeEventListener('visibilitychange', onHide);
    if (document.hidden) video.pause();
    else video.play().catch(end);
  };
  document.addEventListener('visibilitychange', onHide);
  video.play().catch((error) => {
    if (over) return;
    if (error.name !== 'NotAllowedError') return end();
    video.muted = true;
    unmute.hidden = false;
    video.play().catch(end);
  });
}
