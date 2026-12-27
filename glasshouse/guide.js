import { climbingLine } from './lines.js';
import { branch, ends, metres, stageAt, stages } from './route.js';
import { destinations, names } from './forks.js';

function approach(c) {
  if (!c.lookout && Math.cos(c.yaw) > 0) return climbingLine(c.s, branch(c.x, c.s));
}
function turn(s, b) {
  if (s >= 139 && s < 164) return '↖ West Spur    ·    Clay Wash ↗';
  if (b !== 0 && s >= 279 && s < 306) return '↖ Split Rock    ·    Red Gully ↗';
}
function locationName(s, b) {
  if (s < 150) return stages[stageAt(s)][1];
  if (b !== 0 && s < 293) return 'Clay Wash';
  return names[b];
}
function advice(s, b) {
  if (s < 139) return stages[stageAt(s)][2];
  if (s < 164) return stages[3][2];
  if (b === 0) {
    if (s < 222)
      return 'Climb the inside bank before you reach the rock. Pull the rear axle clear of the low rut.';
    if (s < 292)
      return 'The shelf runs out on the left. Let a second truck get above the ledge before following.';
    if (s < 362)
      return 'Ease down the tilted wash. Take a wide turn into the uphill steps and winch from the upper bank.';
    return 'Work across the last face one wheel at a time. Park clear of the lip at West Bluff.';
  }
  if (s < 222)
    return 'Let the front wheels drop in slowly. The clay breaks away under the downhill rear wheel.';
  if (s < 279)
    return 'Lay boards before the deep rut. A truck on the bench can pull you clear of the second step.';
  if (s < 306) return stages[5][2];
  if (b === 1)
    return 'The shelf swaps sides. Approach the high end at an angle and winch from above the gap.';
  return 'Follow the firm edge into Fern Hollow. Keep a truck on the high bank to pull the last driver out.';
}
export function guide(reset, keepDriving) {
  const get = (id) => document.getElementById(id);
  document.title = 'Far Beyond Driven · Glasshouse';
  get('load').textContent = 'FAR BEYOND DRIVEN  /  GLASSHOUSE';
  const back = document.createElement('button');
  back.textContent = 'Back to the start';
  back.onclick = () => reset(true);
  get('again').after(back);
  const onward = document.createElement('button');
  onward.textContent = 'Keep driving';
  onward.onclick = keepDriving;
  get('again').after(onward);
  get('retry').title = 'Retry from last stop';
  return {
    approachTip: (c) => approach(c)?.advice,
    mission(c, net) {
      const b = branch(c.x, c.s);
      if (c.lookout) {
        if (!net) return destinations[b] + ' · ' + metres(ends[b], b) + ' m complete';
        const [done, total] = net.convoy();
        return destinations[b] + ' · ' + done + '/' + total + ' home';
      }
      return approach(c)?.cue ?? turn(c.s, b) ?? locationName(c.s, b) + ' · ' + metres(c.s, b) + ' m';
    },
    dialog(c, paused) {
      const b = branch(c.x, c.s);
      const done = c.phase === 'finished';
      back.hidden = done;
      // Turn back for another driver or the other fork. A scored run is over.
      onward.hidden = !done || !!c.scored;
      if (done) {
        get('dialog').querySelector('small').textContent = 'Glasshouse   /   ' + names[b];
        get('title').textContent = destinations[b];
        get('summary').textContent =
          'You reached ' + destinations[b] + ' after ' + metres(ends[b], b) + ' m.';
        get('again').textContent = 'Drive again';
        return;
      }
      // Where the run is headed: before a fork, how many lookouts are still open to it.
      const goal =
        c.s < 164
          ? 'Three lookouts ahead'
          : b !== 0 && c.s < 306
            ? 'Two lookouts ahead'
            : 'To ' + destinations[b];
      get('dialog').querySelector('small').textContent =
        'Glasshouse   /   ' + metres(c.s, b) + ' m in   /   ' + goal;
      get('title').textContent = paused
        ? c.lookout
          ? destinations[b]
          : (turn(c.s, b) ?? locationName(c.s, b))
        : c.reason;
      get('summary').textContent = c.lookout
        ? 'You made it. Turn back for another driver or head down to try the other fork.'
        : (approach(c)?.advice ?? advice(c.s, b));
      get('again').textContent =
        'Retry · ' + (c.retryAt === 292 && c.retryBranch === 0 ? 'West Spur' : stages[stageAt(c.retryAt)][1]);
    },
  };
}
