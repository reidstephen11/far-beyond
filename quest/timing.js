// Count intervals between submitted game frames. The display can repeat a
// picture independently. These numbers cannot certify headset performance.
export function timing() {
  let previous,
    elapsed = 0,
    count = 0,
    gaps = 0,
    worst = 0;
  let windowStart = 0,
    frames = 0,
    rate = null;
  const seconds = [];
  let drivingTime = 0,
    drivingFrames = 0;
  function tick(now, hz, driving = false) {
    if (previous != null) {
      const dt = now - previous;
      elapsed += dt;
      count++;
      if (driving) {
        drivingTime += dt;
        drivingFrames++;
      }
      frames++;
      if (dt > 1500 / hz) gaps++;
      worst = Math.max(worst, dt);
      const duration = elapsed - windowStart;
      if (duration >= 1000) {
        rate = (1000 * frames) / duration;
        seconds.push({ frames, duration });
        windowStart = elapsed;
        frames = 0;
      }
    }
    previous = now;
  }
  const average = (samples) =>
    (
      (1000 * samples.reduce((n, s) => n + s.frames, 0)) /
      samples.reduce((n, s) => n + s.duration, 0)
    ).toFixed(1);
  return {
    tick,
    interrupt() {
      previous = undefined;
    },
    get fps() {
      return rate == null ? '…' : Math.round(rate);
    },
    report() {
      if (elapsed < 1000) return 'Too short to measure.';
      const parts = [
        Math.round(elapsed / 1000) + ' s',
        ((1000 * count) / elapsed).toFixed(1) + ' fps average',
        gaps + (gaps === 1 ? ' long gap' : ' long gaps'),
        Math.round(worst) + ' ms longest frame',
      ];
      if (drivingTime >= 1000)
        parts.push(((1000 * drivingFrames) / drivingTime).toFixed(1) + ' fps since setting off');
      if (seconds.length >= 120)
        parts.push(
          'First minute ' + average(seconds.slice(0, 60)) + ' fps',
          'Last minute ' + average(seconds.slice(-60)) + ' fps',
        );
      return parts.join(' · ');
    },
  };
}
