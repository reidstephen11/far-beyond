// Lowers the sharpness of the picture while the machine can't keep up, one step for each slow reading.
// A slow spell can come from something else on the machine, so with `restore` the sharpness comes back
// a step at a time once the frame rate has held. If a step back up proves too much, wait longer
// before the next try.
const LOWEST = 0.68,
  STEP = 0.12,
  WAIT = 5, // Steady readings before a step back up. The game takes a reading every two seconds.
  LONGEST = 80;
export function sharpness(restore) {
  let scale = 1,
    steady = 0,
    wait = WAIT,
    raised = Infinity; // Readings since the last step back up.
  return {
    get scale() {
      return scale;
    },
    reset() {
      scale = 1;
      steady = 0;
      wait = WAIT;
      raised = Infinity;
    },
    /** Returns true when the picture needs resizing. */
    reading(fps) {
      raised++;
      if (fps < 48) {
        steady = 0;
        if (scale <= LOWEST) return false;
        if (raised <= WAIT) wait = Math.min(LONGEST, wait * 2);
        raised = Infinity;
        scale = Math.max(LOWEST, scale - STEP);
        return true;
      }
      steady = fps >= 57 ? steady + 1 : 0;
      if (!restore || scale === 1 || steady < wait) return false;
      scale = Math.min(1, scale + STEP);
      steady = raised = 0;
      return true;
    },
  };
}
