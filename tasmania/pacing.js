// Keep a 60 Hz schedule on fast screens. A late callback on a 60 Hz screen
// can leave only 9–11 ms until the next refresh. Accept that refresh without
// asking the physics engine to invent time or queuing draws after a stall.
export function phoneFrames() {
  const period = 1000 / 60;
  let due = -Infinity;
  return (now) => {
    if (now < due - 3) return false;
    due = now - due > period ? now + period : Math.max(due + period, now + period * 0.5);
    return true;
  };
}
