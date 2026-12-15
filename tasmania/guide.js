import { holes, stageAt, metres, station, at, offset, end, line } from './route.js';
function travelled(c) {
  const m = station(c.s);
  const saved = c.shortcut ? Math.min(30, Math.max(0, m - 704 - (c.s - at(704)))) : 0;
  return Math.max(0, Math.min(c.shortcut ? 1170 : 1200, Math.round(m - saved)));
}
const get = (id) => document.getElementById(id);
export function guide(reset) {
  document.title = 'Far Beyond Driven · Tasmania | Blackwater Track';
  get('dialog').classList.add('ridge');
  get('load').textContent = 'Tasmania  /  Blackwater Track';
  get('retry').title = 'Retry this section';
  const back = document.createElement('button');
  back.textContent = 'Back to the start';
  back.onclick = () => reset(true);
  get('again').after(back);
  let driver,
    elapsed = 0,
    peak = 0;
  return {
    mission(c) {
      if (driver !== c) {
        if (!c.retries) {
          elapsed = peak = 0;
        } else {
          elapsed += driver?.time ?? 0;
          peak = Math.max(peak, driver?.deepest ?? 0);
        }
        driver = c;
      }
      const m = metres(c.s);
      if (station(c.s) > 1207) return 'Reverse to the white posts';
      if (m > 1197 && Math.abs(offset(c.x, c.s)) >= 2.14) return 'Line up between the posts';
      if (m >= 1184) return 'Stop between the white posts';
      const name = m > 714 && m < 824 && c.shortcut ? 'Windthrow · Cut' : stageAt(c.s).name;
      return name + '  ·  ' + travelled(c) + ' / ' + (c.shortcut ? 1170 : 1200) + ' m';
    },
    dialog(c, paused) {
      const h = stageAt(c.s),
        done = c.phase === 'finished';
      get('dialog').classList.toggle('arrival', done);
      get('dialog').querySelector('small').textContent =
        'Tasmania   /   Blackwater Track   /   ' + (done ? (c.shortcut ? 1170 : 1200) : travelled(c)) + ' m';
      get('title').textContent = paused ? h.name : done ? 'Breaker Head' : c.reason;
      get('summary').textContent = done
        ? (c.shortcut ? 'Windthrow shortcut' : 'Long route') +
          '  ·  ' +
          (elapsed + c.time).toFixed(1) +
          ' seconds  ·  ' +
          Math.round(100 * Math.max(peak, c.deepest ?? 0)) +
          ' cm at the deepest wheel  ·  ' +
          (c.retries || 0) +
          (c.retries === 1 ? ' retry.' : ' retries.')
        : h.hint;
      get('again').textContent = done ? 'Drive again' : 'Retry · ' + stageAt(c.retryAt).name;
      back.hidden = done || c.retryAt === holes[0].stop;
    },
  };
}

// Look up the headland so the final view holds the truck, shed and lantern.
export function headland(camera, c) {
  const x = line(end),
    portrait = camera.aspect < 1;
  camera.position.set(x + (portrait ? 5 : 9), c.y + (portrait ? 4.3 : 5.1), -end + (portrait ? 19 : 17));
  camera.lookAt(x + 1, c.y + (portrait ? 4.6 : 4.1), -end - 2);
}
