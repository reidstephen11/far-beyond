import { damageTuning } from '../src/data/damage.ts';
import { mendTyre } from '../src/sim/vehicle/damage.ts';

// Fixing a tyre beside the track. A plug seals a puncture. A torn sidewall, or a tyre off its rim,
// takes the spare wheel, and so does a wheel that has lost its tyre. The truck stays parked while the clock runs.
/** What every truck carries. A retry brings a sound truck with a full kit. */
const kit = { spares: 1, plugs: 3 };
const corners = ['front left', 'front right', 'rear left', 'rear right'];
/** Metres a second. Faster than this, the truck is no longer parked. */
const PARKED = 0.5;
/** Metres of water at the tyres. */
const DEEP = 0.5;

export function stock(c) {
  Object.assign(c.vehicle.condition, kit);
}

function speed(v) {
  const p = v.body.linvel();
  return Math.hypot(p.x, p.y, p.z);
}

/**
 * The tyre to fix next: the flattest one the kit can mend. If the kit can't mend any, the flattest
 * one, with no `kind`. Null when every tyre is sound.
 */
export function tyreJob(c) {
  const k = c.vehicle.condition;
  const jobs = [];
  for (let wheel = 0; wheel < 4; wheel++) {
    if (k.tyreFault[wheel] === 'none') continue;
    const plug = k.tyreFault[wheel] === 'puncture' && k.plugs > 0;
    const kind = plug ? 'plug' : k.spares > 0 ? 'spare' : null;
    jobs.push({ wheel, kind, where: corners[wheel], air: k.tyres[wheel] });
  }
  // The trailer's wheels are a different size, so the truck's spare won't fit.
  c.trailer?.tyres.forEach((air, wheel) => {
    if (air < 1)
      jobs.push({ wheel, kind: k.plugs > 0 ? 'plug' : null, where: 'trailer', air, trailer: true });
  });
  jobs.sort(
    (a, b) => Number(!a.kind) - Number(!b.kind) || Number(!!a.trailer) - Number(!!b.trailer) || a.air - b.air,
  );
  return jobs[0] ?? null;
}

const name = (job) => (job.kind === 'spare' ? 'Fit spare ' + job.where : 'Plug ' + job.where + ' tyre');

/** Why the work can't start here, or an empty string. */
function refusal(c, job) {
  if (!job) return 'All tyres are sound';
  if (!job.kind)
    return job.trailer ? 'No plugs left' : 'No spare or plug left for the ' + job.where + ' tyre';
  if (speed(c.vehicle) > PARKED) return 'Stop to fix the tyre';
  if (c.vehicle.tiltDeg() > 30) return 'Too steep to fix a tyre here';
  if (c.depth > DEEP) return 'Too deep to fix a tyre here';
  return '';
}

/** What the driver could do now, for the prompt on the screen. */
export function offer(c) {
  const job = c.banned?.mend ? null : tyreJob(c);
  return job && !refusal(c, job) ? { kind: job.kind, possible: true, text: name(job) } : null;
}

/** The Tools button's label. */
export function workLabel(c) {
  if (c.tools.repair) return 'Stop tyre work';
  const job = tyreJob(c);
  if (!job) return 'Fix tyre  all sound';
  return job.kind ? name(job) : 'Fix tyre  ' + (job.trailer ? 'no plugs' : 'no spare');
}

/** Start the next job, or stop the one under way. */
export function mend(c, sound) {
  if (c.tools.repair) {
    c.tools.repair = null;
    return 'Tyre work stopped';
  }
  const job = tyreJob(c);
  const why = refusal(c, job);
  if (why) return why;
  const { spareSeconds, plugSeconds } = damageTuning.repair;
  const total = job.kind === 'spare' ? spareSeconds : plugSeconds;
  const text = (job.kind === 'spare' ? 'Fitting spare' : 'Plugging tyre') + ' · ' + job.where;
  c.tools.repair = { kind: job.kind, remaining: total, total, text, job };
  sound?.tyreWork(job.kind);
  return text;
}

/** One step of the work under way. The truck being dragged or sliding off stops it. */
export function work(c, dt, sound) {
  const task = c.tools.repair;
  if (!task) return;
  if (speed(c.vehicle) > PARKED) {
    c.tools.repair = null;
    c.tyreNews = 'The truck moved · tyre work stopped';
    return;
  }
  const beat = Math.floor(task.remaining);
  task.remaining -= dt;
  if (task.remaining > 0) {
    if (Math.floor(task.remaining) !== beat && beat % 2) sound?.tyreWork(task.kind);
    return;
  }
  c.tools.repair = null;
  const k = c.vehicle.condition;
  const { kind, wheel, trailer, where } = task.job;
  if (kind === 'spare') k.spares--;
  else k.plugs--;
  if (trailer) c.trailer.tyres[wheel] = 1;
  else mendTyre(k, wheel);
  sound?.tyreWork('done');
  c.tyreNews = (kind === 'spare' ? 'Spare fitted' : 'Tyre plugged') + ' · ' + where;
}

/** Tell the driver about a tyre cut this step, and what will fix it. */
export function reportCut(c, event) {
  const k = c.vehicle.condition;
  const what = { puncture: 'punctured', sidewall: 'torn', rim: 'off its rim', gone: 'has come off' }[
    event.fault
  ];
  if (!what) return;
  const fix = event.fault === 'puncture' && k.plugs > 0 ? 'plug it' : k.spares > 0 ? 'fit the spare' : '';
  const where = corners[event.wheel];
  c.tyreNews =
    where[0].toUpperCase() +
    where.slice(1) +
    ' tyre ' +
    what +
    (c.banned?.mend ? '' : fix ? ' · stop and ' + fix + ' from Tools' : ' · no spare left');
}
