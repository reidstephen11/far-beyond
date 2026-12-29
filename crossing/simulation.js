import { expedition, country } from '../expeditions/route.js';
import { wetness } from './weather.js';
import { coffs } from '../coffs/route.js';
import * as island from '../fraser/route.js';
const { fraser } = island;
import * as bogland from '../tasmania/route.js';
const { tas } = bogland;
import { recovery } from '../glasshouse/recovery.js';
import { glass, branch, line, offset, bog, waterAt, surface as glassSurface } from '../glasshouse/route.js';
import { progress } from '../glasshouse/course.js';
import { ridge, at, wet, surface as ridgeSurface } from '../ridge/route.js';
import { training, waterline, surface, clay, peat, stageAt } from '../training/route.js';
import { run } from '../playground/sections.js';
import { materialAt } from '../playground/course.js';
import {
  ground,
  road,
  river,
  bar,
  clamp,
  start,
  finish,
  softness,
  smooth,
  staged,
  recoveryTools,
} from './drive.js';
import { Physics, loadRapier, Groups, groups } from '../src/sim/physics.ts';
import { Trailer, clearPoseBehind } from '../src/sim/trailer.ts';
import { boatLoad, boatTrailer } from '../src/data/trailers.ts';
import { Vehicle } from '../src/sim/vehicle/vehicle.ts';
import { ChurnMap } from '../src/sim/world/churn.ts';
import { RutField } from '../src/sim/world/ruts.ts';
import { vehicles } from '../src/data/vehicles.ts';
import { SurfaceId as S } from '../src/data/surfaces.ts';
import { VehicleTools } from '../src/sim/tools/tools.ts';
import { RopeRoute } from '../src/sim/tools/ropeRoute.ts';
import { bodyBlockedIn } from '../src/sim/tools/jack.ts';
import { setPressure, pressurePsi, nextPressure } from '../src/sim/vehicle/tyrePressure.ts';
import { stock, mend, work, reportCut } from './tyreWork.js';
import { shedTyre, stepLostTyres } from './lostTyres.js';
import { trackTyres, solids, pressTyres, followTyres } from './trackTyres.js';
import { markerPosts, ropeShape, pushPosts } from './markerPosts.js';
import { updateWear } from '../src/sim/vehicle/wear.ts';
import { updateDamage } from '../src/sim/vehicle/damage.ts';
import { emptyInput, SteeringSmoother } from '../src/sim/input/vehicleInput.ts';
import { rotate } from '../src/sim/vehicle/math.ts';
import { CabinWater } from '../src/sim/vehicle/cabinWater.ts';
import { cabinSpaces } from '../src/data/cabins.ts';
import { Bottoming } from '../src/sim/vehicle/bottoming.ts';
import { shiftGear, gearLabel } from '../src/sim/vehicle/drivetrain.ts';

const heightAt = (x, z) => ground(x, -z);
const terrain = {
  heightAt,
  waterSurfaceAt: (x, z) =>
    expedition
      ? expedition.waterAt(x, -z)
      : fraser
        ? island.waterAt(x, -z)
        : tas
          ? bogland.waterAt(x, -z)
          : glass
            ? waterAt(x, -z)
            : training
              ? waterline(x, -z)
              : Math.abs(river(x, -z)) < 15 && heightAt(x, z) < 0
                ? 0
                : null,
  waterFlowAt(x, z, out) {
    if (expedition) return expedition.flow(x, -z, out);
    if (fraser) return island.flow(x, -z, out);
    if (tas) return bogland.flow(x, -z, out);
    const strength =
      (1.94 + 1.4 * smooth(0.4, 1.08, -heightAt(x, z))) * (1 - smooth(4, 12, Math.abs(river(x, -z))));
    if (training) {
      out.x = -1.65 * (1 - smooth(4, 10, Math.abs(river(x, -z))));
      out.z = out.x * -0.13;
      return out;
    }
    out.x = -strength;
    out.z = strength * (0.09 + 0.392 * Math.cos(x * 0.28));
    return out;
  },
  surfaceAt(x, z) {
    if (staged) return staged.surface(x, -z);
    if (glass) return glassSurface(x, -z);
    if (ridge && -z > 75) return ridgeSurface(x, -z, x - road(-z));
    if (training) return surface(x, -z);
    if (run) return materialAt(x, -z);
    const d = Math.abs(river(x, -z)),
      off = Math.abs(x - road(-z));
    if (d < 15 && heightAt(x, z) < 0) return Math.abs(x - bar(-z)) > 2.45 ? S.SoftBed : S.Water;
    if (d < 13) return off > 2.5 ? S.Sand : S.Gravel;
    if (off > 2.5) return S.Grass;
    return d < 18 ? S.Clay : S.Dirt;
  },
};
export const init = loadRapier;
const shapes = new WeakMap();
/**
 * The ground and rocks stay the same from one run to the next, and the ground is around a million
 * triangles. Build each shape once, then let every retry's new physics world share it.
 */
function sharedShape(R, obstacle, build) {
  let shape = shapes.get(obstacle);
  if (!shape) {
    shape = build().shape;
    const raw = shape.intoRaw();
    if (!raw) throw Error('Invalid sandstone hull on the approach');
    // Rapier frees this handle after making a collider from it. Keep it for the next run.
    raw.free = () => {};
    shape.intoRaw = () => raw;
    shapes.set(obstacle, shape);
  }
  return new R.ColliderDesc(shape);
}
/** `side`: metres to the right of the track's centre line, for trucks starting side by side. */
export function create(
  R,
  obstacles,
  id = 'shortie',
  spawn = start,
  side = 0,
  weather,
  trip,
  tuning = vehicles[id].tuning,
  churn = new ChurnMap(),
  soil = new RutField(),
) {
  const physics = new Physics(R, terrain);
  // Directly reuse the renderer's indexed triangles. A vertical ray through
  // the seam of two heightfield cells can otherwise miss the shared edge.
  {
    const land = obstacles.find((o) => o.terrain);
    const flags = R.TriMeshFlags.FIX_INTERNAL_EDGES;
    physics.terrainCollider = physics.world.createCollider(
      sharedShape(R, land, () => R.ColliderDesc.trimesh(land.points, land.indices, flags))
        .setFriction(0.8)
        .setCollisionGroups(groups(Groups.TERRAIN, 0xffff)),
    );
  }
  const anchors = [];
  const posts = markerPosts(
    obstacles.filter((o) => o.marker),
    heightAt,
  );
  let nextPost = 0;
  for (const obstacle of obstacles) {
    const {
      terrain,
      rubber,
      wood,
      part,
      turn,
      eye,
      y: cy,
      w: width,
      h: height,
      d: length,
      bedTriangles,
      bedIndices,
      x,
      s,
      r,
      tree,
      post,
      tie,
      foot,
      knee,
      fork,
      rock,
      vertices,
      anchor,
      topY,
      marker,
    } = obstacle;
    if (terrain || rubber) continue;
    // Knocked over by a truck instead of stopping it (crossing/markerPosts.js).
    const gives = marker && posts[nextPost++];
    if (gives && !tree) continue;
    if (eye) {
      anchors.push({
        id: 'eye-' + anchors.length,
        kind: 'rock',
        label: 'Rock bolt',
        radius: 0.12,
        point: tie,
      });
      continue;
    }
    if (wood) {
      // A shaped piece gives its corners in world space. Anything else is a plain box.
      const shape = vertices
        ? R.ColliderDesc.convexHull(vertices)
        : R.ColliderDesc.cuboid(width / 2, height / 2, length / 2).setTranslation(x, cy, -s);
      if (turn && !vertices) shape.setRotation(turn);
      const hit = physics.world.createCollider(shape.setCollisionGroups(groups(Groups.STATIC, 0xffff)));
      physics.colliderSurface.set(hit.handle, part === 'fill' ? S.Sand : S.Wood);
      continue;
    }
    if (bedTriangles) {
      // Small submerged cobbles share one triangle mesh. Convex hull
      // simplification can lose the crowns of the smallest stones.
      const shape = sharedShape(R, obstacle, () =>
        R.ColliderDesc.trimesh(
          bedTriangles,
          bedIndices
            ? Uint32Array.from(bedIndices)
            : new Uint32Array(Array.from({ length: bedTriangles.length / 3 }, (_, i) => i)),
          R.TriMeshFlags.FIX_INTERNAL_EDGES,
        ),
      );
      const hit = physics.world.createCollider(
        shape.setFriction(0.92).setCollisionGroups(groups(Groups.STATIC, 0xffff)),
      );
      physics.colliderSurface.set(hit.handle, S.Rock);
      continue;
    }
    if (
      country
        ? !country.contains(x, s)
        : expedition
          ? s < -30 || s > finish + 14 || Math.abs(x - road(s)) > 27
          : coffs
            ? s < -35 || s > finish + 14 || Math.abs(x - road(s)) > 16
            : fraser
              ? s < -35 || s > finish + 20 || Math.abs(island.offset(x, s)) > 24
              : tas
                ? s < -35 || s > finish + 14 || Math.abs(bogland.offset(x, s)) > 16
                : glass
                  ? s < -19 || s > finish + 14 || Math.abs(offset(x, s)) > 22
                  : s < -16 || s > (training || ridge ? finish + 18 : 102) || Math.abs(x) > (ridge ? 36 : 26)
    )
      continue;
    const y = ground(x, s);
    if (tree) {
      // Rotate both sections with the visible leaning trunk. The cable wraps
      // around the trunk at waist height, not around the centre of the stump.
      for (const [a, b, radius] of [
        [foot, knee, r],
        [knee, fork, r * 0.55],
      ]) {
        const l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        const w = l + b.y - a.y,
          norm = Math.sqrt(2 * l * w);
        const shape = R.ColliderDesc.cylinder(l * 0.5, radius)
          .setRotation({ x: (b.z - a.z) / norm, y: 0, z: (a.x - b.x) / norm, w: w / norm })
          .setTranslation((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
        if (gives) {
          gives.colliders.push(ropeShape(physics, shape));
          continue;
        }
        const hit = physics.world.createCollider(shape.setCollisionGroups(groups(Groups.STATIC, 0xffff)));
        physics.colliderSurface.set(hit.handle, S.Wood);
      }
      anchors.push({
        id: 'tree-' + anchors.length,
        kind: 'tree',
        label: post ? 'Winch post' : 'Tree',
        radius: r,
        point: tie,
      });
      if (gives) gives.anchor = anchors.at(-1);
      continue;
    }
    const shape = rock
      ? sharedShape(R, obstacle, () => R.ColliderDesc.convexHull(vertices))
      : R.ColliderDesc.ball(r);
    // Hull vertices are already in world space, as used by the visible rock.
    shape.setTranslation(rock ? 0 : x, rock ? 0 : y - r * 0.18, rock ? 0 : -s);
    if (rock) shape.setFriction(0.92);
    const hit = physics.world.createCollider(shape.setCollisionGroups(groups(Groups.STATIC, 0xffff)));
    physics.colliderSurface.set(hit.handle, S.Rock);
    if (rock && anchor)
      anchors.push({
        id: String(hit.handle),
        kind: 'rock',
        label: 'Rock',
        radius: r,
        // Just clear of the top, so the rope runs over the rock and not through it.
        point: { x, y: topY + 0.03, z: -s },
      });
  }
  const v = new Vehicle(
    'first-crossing',
    physics,
    tuning,
    {
      x: road(spawn) + side,
      y: ground(road(spawn) + side, spawn) + 0.74,
      z: -spawn,
      headingDeg: trip
        ? trip.heading(spawn)
        : country
          ? country.headingAt(side, spawn)
          : glass
            ? (Math.atan2(
                line(spawn + 3, branch(road(spawn) + side, spawn)) -
                  line(spawn, branch(road(spawn) + side, spawn)),
                3,
              ) *
                180) /
              Math.PI
            : staged || training || (ridge && spawn > 10)
              ? (Math.atan2(road(spawn + 3) - road(spawn), 3) * 180) / Math.PI
              : run
                ? 0
                : 14,
    },
    {
      wetness: wetness(run?.wetness ?? 0.25, weather?.rain ?? 0),
      waterLevelOffset: 0,
      churn,
      soil,
      skidGrip: tas ? bogland.skidGrip : undefined,
      crust: country?.crust,
      looseDrag: country?.looseDrag,
      flood: country?.flood,
    },
  );
  const rates = v.tuning.steering;
  const tools = new VehicleTools();
  tools.winch.route = new RopeRoute(physics);
  const c = {
    weather,
    trip,
    physics,
    vehicle: v,
    towBoat() {
      // If a collision interrupts a step, advance the truck and trailer together
      // through the time left. Otherwise the hitch can stretch, then snap back.
      physics.world.maxCcdSubsteps = 4;
      const pose = clearPoseBehind(v, boatTrailer, heightAt, boatLoad.mass);
      const trailer = new Trailer('boat', physics, boatTrailer, pose, v.env);
      trailer.setLoad(boatLoad.mass, boatLoad.com, boatLoad.half);
      trailer.hitch(v);
      for (const w of trailer.wheels) {
        w.suspension -= (trailer.mass * 9.81) / (2 * boatTrailer.springRate);
        w.shown = w.suspension;
      }
      trailer.snapshot();
      c.trailer = trailer;
    },
    anchors,
    tools,
    winch: tools.winch,
    jack: tools.jack,
    ...(glass ? { lookout: false } : {}),
    retryAt: spawn,
    time: 0,
    peak: 0,
    phase: 'ready',
    reason: '',
    ...(country?.banned ? { banned: country.banned } : {}),
    steering: new SteeringSmoother(rates.keyboardRiseRate, rates.keyboardReturnRate),
    pad: 0,
    tyres: [{}, {}, {}, {}],
    // Tyres that have come right off, lying where they rolled to.
    lostTyres: [],
    // Marker tyres and tyre walls beside a race circuit.
    trackTyres: trackTyres(
      physics,
      obstacles.filter((o) => o.rubber),
    ),
    markerPosts: posts,
    cabinWater: cabinSpaces[id] ? new CabinWater(cabinSpaces[id]) : null,
  };
  stock(c);
  v.switchOff();
  const hold = { ...emptyInput(), handbrake: true };
  for (let i = 0; i < 75; i++) {
    v.step(hold, 1 / 60);
    physics.step();
    v.postStep(1 / 60);
  }
  v.snapshot();
  read(c);
  return c;
}
function read(c) {
  const v = c.vehicle,
    p = v.position,
    f = v.forward();
  c.x = p.x;
  c.s = -p.z;
  c.y = p.y;
  c.v = v.speed;
  c.yaw = Math.atan2(f.x, -f.z);
  c.steer = (v.wheels[0].steer + v.wheels[1].steer) * 0.5;
  c.depth = 0;
  c.spin = 0;
  v.wheels.forEach((w, i) => {
    const pt = w.contact
      ? w.contactPoint
      : v.localToWorld(v.tuning.wheels[i].x, 0.32 - w.suspension - 0.38, v.tuning.wheels[i].z);
    const t = c.tyres[i];
    t.x = pt.x;
    t.s = -pt.z;
    t.h = pt.y;
    t.depth = expedition
      ? expedition.depth(t.x, t.s, t.h)
      : fraser
        ? Math.max(0, (island.waterAt(t.x, t.s) ?? t.h) - t.h)
        : tas
          ? Math.max(0, (bogland.waterAt(t.x, t.s) ?? t.h) - t.h)
          : glass
            ? Math.max(0, (waterAt(t.x, t.s) ?? t.h) - t.h)
            : training
              ? Math.max(0, (waterline(t.x, t.s) ?? t.h) - t.h)
              : Math.abs(river(t.x, t.s)) < 15
                ? Math.max(0, -t.h)
                : 0;
    // Broken salt is mud underneath.
    t.soft = Math.max(softness(t.x, t.s), w.bog);
    t.contact = w.contact;
    c.depth += t.depth / 4;
    if (tas && w.contact) c.deepest = Math.max(c.deepest ?? 0, t.depth);
    c.spin = Math.max(c.spin, w.spin);
  });
  c.peak = Math.max(c.peak, c.depth);
}
/** What hurt the engine, as the driver would put it: for a hit as it happens, and for the wreck. */
export const engineHurt = {
  crash: 'Front-end crash',
  knock: 'Sump knocked on a rock',
  inverted: 'Upside down: the engine is losing oil',
  overheat: 'Overheating',
  water: 'Water drawn into the engine',
};
const wreckText = {
  crash: 'Engine wrecked in a crash',
  knock: 'Sump holed on the rocks',
  inverted: 'Engine ran dry upside down',
  overheat: 'Engine cooked',
  water: 'Water in the engine',
};
/** The title of a run that ended with the engine wrecked: by whatever did the most harm. */
function wreckedBy(condition) {
  const lost = Object.entries(condition.engineLoss ?? {}).sort((a, b) => b[1] - a[1]);
  return wreckText[lost[0]?.[0]] ?? 'Engine wrecked';
}
export function operate(c, key, sound) {
  const v = c.vehicle,
    w = c.winch;
  // A restriction challenge switches a control off (challenges/challenge.js).
  if (c.banned?.[key]) return c.banned[key];
  if (recoveryTools && ['boards', 'behind', 'collect'].includes(key)) {
    const carried = c.tools.planks.carried,
      news = recovery(c, key);
    // Laying boards for a bogged truck means digging the wheels out first. Spinning them fills the holes again.
    const bogged = v.env.crust || v.wheels.some((w) => w.dug > 0.08);
    if (bogged && c.tools.planks.carried < carried) v.dugGround = { x: c.x, z: -c.s, relief: 1 };
    return news;
  }
  if (key === 'range') {
    const why = v.rangeShiftReason();
    if (why) return why;
    const wasLow = v.transfer.mode === '4L';
    v.toggleRange();
    sound?.drivetrainClunk(wasLow || v.transfer.mode === '4L' ? 'range' : 'fourWheel');
    return v.transfer.mode;
  }
  if (key === 'front' || key === 'rear') {
    if (!v.toggleDiff(key)) return 'Slow to walking pace to lock the axle';
    const on = v.differentials[key];
    sound?.drivetrainClunk(on ? 'lockOn' : 'lockOff');
    return (key === 'front' ? 'Front' : 'Rear') + (on ? ' locked' : ' unlocked');
  }
  if (key === 'crawl') {
    v.precisionCrawl = !v.precisionCrawl;
    return v.precisionCrawl ? 'Crawl control on' : 'Crawl control off';
  }
  if (key === 'park') {
    v.parkBrake = !v.parkBrake;
    sound?.parkBrake(v.parkBrake);
    return v.parkBrake ? 'Handbrake on' : 'Handbrake off';
  }
  if (key === 'tyres') {
    if (Math.abs(v.speed) > 0.35) return 'Stop to change tyre pressure';
    setPressure(v.condition, nextPressure(pressurePsi(v.condition)));
    return pressurePsi(v.condition) + ' psi';
  }
  if (key === 'mend') return mend(c, sound);
  if (key === 'winch') {
    if (w.attached) {
      w.detach();
      return 'Cable released';
    }
    const dir = v.forward();
    const options = [];
    for (const a of c.anchors) {
      const dx = a.point.x - c.x,
        dz = a.point.z + c.s;
      const d = Math.hypot(dx, dz),
        align = (dx * dir.x + dz * dir.z) / d;
      if (align < 0.48 || d < 3 || d > 31) continue;
      // Online, a mate's truck in front is the anchor the driver means.
      const kind = a.kind === 'vehicle' ? -1 : a.kind === 'tree' ? 0 : 0.5;
      options.push({ a, score: d * 0.028 + (1 - align) * 3.6 + kind });
    }
    for (const { a } of options.sort((a, b) => a.score - b.score)) {
      if (w.attach(v, a)) return a.label + ' attached · ' + Math.round(w.length) + ' m';
    }
    return c.anchors.some((a) => a.kind === 'vehicle')
      ? 'Face a tree, boulder or truck within 30 m'
      : 'Face a tree or boulder within 30 m';
  }
}
/**
 * Manual gearbox: change up (1) or down (-1) through R, N, 1, 2… as in Over the Cape. The
 * clutch is worked for the driver. Works on the start line without starting the clock.
 * Returns the new gear, or null at either end or in Automatic.
 */
export function shift(c, dir) {
  const v = c.vehicle;
  if (!v.manualGearbox || !shiftGear(v.tuning, v.drivetrain, dir)) return null;
  return gearLabel(v.drivetrain);
}
export function step(c, i, dt = 1 / 60, sound) {
  if (c.phase === 'finished' || c.phase === 'stuck') return;
  const { physics, vehicle: v, winch, jack } = c;
  if (
    c.phase === 'ready' &&
    !i.drive &&
    !(i.winchIn && winch.attached) &&
    !(recoveryTools && c.tools.planks.placed.length)
  ) {
    // The horn should sound before setting off without starting a timed drive.
    v.horn = !!i.horn;
    return;
  }
  if (
    recoveryTools &&
    c.tools.planks.placed.length &&
    c.tools.planks.placed.every(({ body }) => {
      const p = body.translation();
      return Math.hypot(c.s + p.z, c.x - p.x) > 18;
    })
  )
    c.tools.planks.recall(physics);

  c.phase = 'driving';
  c.time += dt;
  // Working on a tyre: the truck stays parked until it is done or the driver stops it in Tools.
  if (c.tools.repair) i = { hold: true, horn: i.horn };
  const kb = c.steering.update(i.steer || 0, dt),
    rate = v.tuning.steering.padRate * dt;
  c.pad += clamp((i.axis || 0) - c.pad, -rate, rate);
  const input = {
    ...emptyInput(),
    throttle: Math.max(0, i.drive),
    brake: Math.max(0, -i.drive),
    steer: Math.abs(kb) > Math.abs(c.pad) ? kb : c.pad,
    horn: !!i.horn,
    handbrake: !!i.hold,
  };
  input.winchIn = !!i.winchIn;
  input.winchOut = !!i.winchOut;
  c.tools.updateFreeRoll(v, input);
  // Online: another driver's winch on this truck lets it roll too (crossing/online.js).
  if (c.towed) v.freeRoll = true;
  // Winching with a mate, a truck with its handbrake on is the anchor for the other one.
  if (c.together && (input.handbrake || v.parkBrake)) v.freeRoll = false;
  if (expedition)
    v.env.wetness =
      expedition.id === 'moab'
        ? 0.04
        : country && !c.depth
          ? 0.05 + 0.6 * softness(c.x, c.s)
          : c.depth > 0
            ? 0.87
            : 0.12 + 0.7 * softness(c.x, c.s);
  else if (coffs) v.env.wetness = 0.19 + 0.56 * softness(c.x, c.s);
  else if (fraser) v.env.wetness = c.depth > 0 ? 0.76 : 0.14;
  else if (tas) v.env.wetness = 0.46 + 0.51 * softness(c.x, c.s);
  else if (glass) v.env.wetness = 0.34 + 0.63 * bog(offset(c.x, c.s), c.s, branch(c.x, c.s));
  else if (ridge) v.env.wetness = 0.25 + 0.68 * wet(c.s);
  if (training) v.env.wetness = 0.19 + 0.69 * Math.max(clay(c.s), peat(c.s));
  if (c.weather?.rain) v.env.wetness = wetness(v.env.wetness, c.weather.rain);
  v.step(input, dt);
  if (v.startedByPedal) sound?.engineEvent('starting');
  if (v.floodEvent) sound?.engineEvent(v.floodEvent);
  // A dead alternator (a breakdown challenge): the winch runs a battery down and stops when
  // it is flat. Reeling in against a full pull drains it fastest.
  const flat = c.battery !== undefined && c.battery <= 0;
  winch.step(v, !!i.winchIn && !flat, !!i.winchOut && !flat, dt);
  if (c.battery !== undefined && !flat) {
    const load = winch.motor > 0 ? Math.min(1, winch.tension / (1.5 * v.tuning.mass * 9.81)) : 0;
    const draw = winch.motor !== 0 ? (0.3 + 0.7 * load) / c.batterySeconds : 0;
    // Only driving steps reach here. Waiting on the grid or in Pause costs nothing.
    const remaining = c.battery - dt * (draw + (c.batteryLife ? 1 / c.batteryLife : 0));
    c.battery = remaining < 1e-10 ? 0 : remaining;
  }
  // Set a rolled truck down clear of banks and rocks, not inside them.
  jack.step(v, !!i.jack, dt, physics.R, heightAt, bodyBlockedIn(physics.world, physics.R, v));
  if (jack.state === 'righting') winch.detach();
  if (c.tools.planks.placed.length) c.tools.planks.pressBoards(v, dt);
  c.trailer?.step(dt);
  const trucks = solids(c);
  pressTyres(c, trucks, dt);
  pushPosts(c, trucks, dt, sound);
  physics.step();
  c.trailer?.absorb();
  v.postStep(dt);
  stepLostTyres(c, dt);
  followTyres(c, sound);
  if (c.trailer) {
    for (const event of c.trailer.postStep(dt)) {
      if (event.type === 'jackknifed' || event.type === 'tipped') sound?.trailerEvent(event.type, 0);
      if (event.type === 'tyreCut') {
        sound?.damage('tyre', true);
        c.tyreNews =
          'Trailer tyre flat' +
          (v.condition.plugs > 0 ? ' · stop and plug it from Tools' : ' · no plugs left');
      }
    }
    if (c.trailer.bump) sound?.trailerBump(c.trailer.bump, 0);
  }
  for (const impact of v.wheelImpacts) if (impact > 0) sound?.wheelImpact(impact);
  if (c.cabinWater) {
    const p = v.position;
    c.cabinWater.update(
      { y: p.y, right: rotate(v.rotation, 1, 0, 0).y, up: v.up().y, back: -v.forward().y },
      terrain.waterSurfaceAt(p.x, p.z),
      dt,
    );
  }
  c.bottoming ??= new Bottoming();
  const slam = c.bottoming.update(v, dt);
  if (slam > 0) sound?.bottomOut(slam);
  if (v.bodyContact.knock > 0) sound?.bodyKnock(v.bodyContact.knock);
  if (updateWear(v, dt)) sound?.dent(v.lastImpact);
  // This step's damage, kept for the Clean sheet challenge (challenges/challenge.js).
  c.hits = updateDamage(v, dt);
  work(c, dt, sound);
  for (const event of c.hits) {
    if (event.fault === 'gone') shedTyre(c, event.wheel);
    if (event.cause === 'drivenOn') sound?.tyreLoose(event.fault === 'gone');
    else sound?.damage(event.part, event.health <= 0);
    // The game shows what hurt the engine or cut a tyre (crossing/game.js).
    if (event.part === 'engine') c.engineNews = event;
    if (event.part === 'tyre') reportCut(c, event);
  }
  // A slow leak (a breakdown challenge): that tyre goes down to its rim over `seconds`.
  if (c.leak) {
    const tyres = v.condition.tyres;
    tyres[c.leak.wheel] = Math.max(0, tyres[c.leak.wheel] - dt / c.leak.seconds);
  }
  // On fumes takes only fuel burnt above idle from its ration, so waiting costs nothing.
  const idle = c.idleFree && v.drivetrain.engineRunning ? v.tuning.engine.fuel.idleLitresPerHour / 3600 : 0;
  v.condition.fuel = Math.max(0, v.condition.fuel - Math.max(0, v.drivetrain.fuelRate - idle) * dt);
  read(c);
  if (v.swept > 0 || v.afloat > 0.25) c.wetAt = c.time;
  if (training && Math.abs(c.x - road(c.s)) < 3.4 && v.up().y > 0.79)
    c.retryAt = Math.max(c.retryAt, stageAt(c.s).s);
  if (!c.trip && !recoveryTools && ridge && Math.abs(c.x - road(c.s)) < 3.25 && v.up().y > 0.84)
    c.retryAt = Math.max(c.retryAt, at(c.s)[0]);
  // A rolled trailer also ends a run on the frame the truck reaches the finish.
  if (c.trailer?.tipped) c.reason = 'Trailer rolled';
  else if (c.fuelRation && v.condition.fuel <= 0) c.reason = 'Ran out of fuel';
  else if (v.condition.engine <= 0) c.reason = wreckedBy(v.condition);
  else if (staged) staged.progress(c);
  else if (glass) progress(c);
  else if (training && (Math.abs(c.x - road(c.s)) > 20 || c.s < -6 || c.s > finish + 9))
    c.reason = 'Outside the training ground';
  else if (ridge && (Math.abs(c.x - road(c.s)) > 21 || c.s < -10 || c.s > finish + 9))
    // The creek carried it off, or it drove off.
    c.reason = c.time - (c.wetAt ?? -99) < 5 ? 'Washed downstream' : 'Off the ridge';
  else if (c.trip) c.trip.progress(c);
  else if (!ridge && !training && (Math.abs(c.x) > 23 || c.s < -11 || c.s > 99))
    c.reason = 'Outside the test track';
  if (c.reason) c.phase = 'stuck';
  else if (
    !c.trip &&
    !recoveryTools &&
    c.s >= finish &&
    Math.abs(c.x - road(finish)) < 3.6 &&
    v.up().y > 0.5 &&
    // Driving with a mate, both trucks have to make it (crossing/mate.js).
    (!c.together || c.together())
  )
    c.phase = 'finished';
}
