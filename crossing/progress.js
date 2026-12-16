// A solo drive's progress outlasts a reload, or the app being closed on a phone: the last
// stop passed on this track in this truck, and the retries so far. Kept on the device
// (localStorage) for a week. Finishing, or driving again from the start, clears it.
// Challenges and online rooms keep their own: a challenge is timed from the start, and a
// room remembers its truck for the tab (crossing/online.js).
const KEY = 'far-beyond-progress';
const WEEK = 7 * 24 * 3600 * 1000;

function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}

/** The saved stop for this track and truck: { at, branch, retries }, or null. */
export function savedStop(track, vehicle) {
  const p = read();
  if (!p || p.track !== track || p.vehicle !== vehicle) return null;
  if (!(Date.now() - p.when < WEEK) || !Number.isFinite(p.at)) return null;
  return {
    at: p.at,
    branch: Number.isInteger(p.branch) ? p.branch : 0,
    retries: Number.isInteger(p.retries) && p.retries >= 0 ? p.retries : 0,
  };
}

/** Remember a stop passed (only writes when something changed). */
export function saveStop(track, vehicle, at, branch = 0, retries = 0) {
  const p = read();
  if (p && p.track === track && p.vehicle === vehicle && p.at === at && p.branch === branch && p.retries === retries)
    return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ track, vehicle, at, branch, retries, when: Date.now() }));
  } catch {}
}

/** Start this track afresh next time. */
export function forgetStop() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
