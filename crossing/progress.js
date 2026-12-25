// Only solo, untimed drives use this store. Keep one week of stops per track and truck.
// v45.1 stored a single record. Read it until that particular drive is updated or reset.
const LEGACY = 'far-beyond-progress';
const key = (track, vehicle) => LEGACY + ':' + track + ':' + vehicle;
const WEEK = 7 * 24 * 3600 * 1000;

function read(name) {
  try {
    return JSON.parse(localStorage.getItem(name) || 'null');
  } catch {
    return null;
  }
}

function legacy(track, vehicle) {
  const p = read(LEGACY);
  return p?.track === track && p.vehicle === vehicle ? p : null;
}

export function savedStop(track, vehicle) {
  const p = read(key(track, vehicle)) ?? legacy(track, vehicle);
  if (!p || !Number.isFinite(p.when) || Date.now() - p.when >= WEEK || !Number.isFinite(p.at)) return null;
  return {
    at: p.at,
    branch: Number.isInteger(p.branch) ? p.branch : 0,
    retries: Number.isInteger(p.retries) && p.retries >= 0 ? p.retries : 0,
    shortcut: p.shortcut === true,
    churn: p.churn,
    soil: p.soil,
  };
}

export function saveStop(track, vehicle, at, branch = 0, retries = 0, shortcut = false, churn, soil) {
  const stop = { at, branch, retries, shortcut, when: Date.now() };
  try {
    try {
      localStorage.setItem(key(track, vehicle), JSON.stringify({ ...stop, churn, soil }));
    } catch {
      // A full device may still have room for the checkpoint itself.
      if (!churn) return;
      localStorage.setItem(key(track, vehicle), JSON.stringify(stop));
    }
    if (legacy(track, vehicle)) localStorage.removeItem(LEGACY);
  } catch {}
}

export function forgetStop(track, vehicle) {
  try {
    localStorage.removeItem(key(track, vehicle));
    if (legacy(track, vehicle)) localStorage.removeItem(LEGACY);
  } catch {}
}
