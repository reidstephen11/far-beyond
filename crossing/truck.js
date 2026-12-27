import { expedition } from '../expeditions/route.js';
import { markVehicle } from './tyreView.js';
import { coffs } from '../coffs/route.js';
import { fraser } from '../fraser/route.js';
import { cabinView } from './cabinView.js';
import { cabinSpaces } from '../src/data/cabins.ts';
import { panels } from '../tasmania/panels.js';
import { withMovingWipers } from '../src/render/wipers.ts';
import { windscreen } from '../tasmania/windscreen.js';
import { tas } from '../tasmania/route.js';
import { boards } from '../glasshouse/recovery.js';
import * as T from 'three';
import { creekLight, vehicleLight } from './fj40Light.js';
import { ground, recoveryTools } from './drive.js';

import { reflections } from './reflections.js';
import { ropeView } from './ropeView.js';
import { lostTyreView } from './lostTyres.js';
import { winchCue } from './winchCue.js';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { mistOver } from './mist.js';
import { boatView } from '../src/render/boatTrailer.ts';
import { ChaseCamera } from '../src/render/chaseCamera.ts';
import { vehicles } from '../src/data/vehicles.ts';
export async function truck(scene, cam, shadeRock, renderer, id, tuning = vehicles[id].tuning, colour) {
  const kit = recoveryTools ? boards(scene, id) : null;
  const buildModel = () => new VehicleModel(tuning, false, colour);
  const rain = scene.userData.weather?.rain ?? (tas ? 1 : 0);
  // With the panes on the bonnet the parked blades fold down too. Rain
  // and mud still reach the body, but there's no glass in front of the driver.
  const wiping = rain && tuning.willysStyle !== 'down';
  const model = wiping ? withMovingWipers(buildModel) : buildModel();
  const creek = scene.getObjectByName('flowing creek') ?? scene.getObjectByName('mud pools');
  if (creek) creek.visible = false;
  const swamp = scene.getObjectByName('Glasshouse swamp');
  if (swamp) swamp.visible = false;
  const bog = scene.getObjectByName('Blackwater');
  if (bog) bog.visible = false;
  const reflection = creekLight(renderer, scene);
  for (const mesh of scene.children) {
    if (mesh.userData.creekReflection) mesh.userData.creekReflection.value = reflection;
  }
  if (bog) {
    bog.visible = true;
    // Reuse the truck's forest reflection, captured once while loading.
    Object.assign(scene.getObjectByName('ford terrain').material, {
      envMap: reflection,
      envMapIntensity: 0.24,
    });
  }
  if (swamp) {
    swamp.visible = true;
    Object.assign(swamp.material, { envMap: reflection, combine: T.MixOperation, reflectivity: 0.29 });
  }
  if (creek?.name === 'mud pools') {
    Object.assign(scene.getObjectByName('ford terrain').material, {
      envMap: reflection,
      envMapIntensity: 0.38,
    });
  }
  if (creek) {
    creek.material.uniforms.canopySky.value = reflection;
    creek.visible = true;
  }
  const canopyUte = id === 'triton' || id === 'rodeo' || id === 'ranger';
  const wagon =
    id === 'sooty80' ||
    id === 'gq' ||
    id === 'rangie' ||
    id === 'bronco' ||
    id === 'bigbronco' ||
    id === 'f150' ||
    id === 'prado' ||
    id === 'xlt';
  reflections(model, id, reflection);
  // Dry dust and creek rinses change the same colours as mud in the rain.
  // Send just the dirt levels instead of recolouring the entire truck each time.
  if (globalThis.matchMedia?.('(pointer: coarse)').matches) model.useDirtShader();
  const coat = tas || rain ? panels(model, rain, tas) : null;
  const cast = vehicleLight(renderer, scene, model, tuning);
  // The landscape shadows are cached. Don't bake a parked truck into the road.
  model.root.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = false;
      for (const mat of [m.material].flat()) mat.fog = false;
    }
  });
  // In fog the truck stands in the same air as the ground around it.
  mistOver(model.root, scene.userData.weather, true);
  markVehicle(model.root);
  scene.add(model.root);
  const flood = cabinSpaces[id] ? cabinView(scene, model.root, cabinSpaces[id]) : null;
  const wipe = wiping ? windscreen(model, id, rain) : null;
  // From the cab the reflection first sees the truck halfway into the creek.
  // Some drivers defer compiling until the first draw. Warm that path offscreen
  // while loading, using the same lights and target as the actual reflection.
  if (bog) {
    const target = renderer.getRenderTarget();
    const hidden = scene.children.filter((o) => o.visible && o !== model.root && !o.isLight);
    const preview = cam.clone();
    preview.position.set(2, -1.5, -7);
    preview.lookAt(0, 0.45, 0);
    const shadows = renderer.shadowMap.needsUpdate;
    try {
      for (const o of hidden) o.visible = false;
      renderer.shadowMap.needsUpdate = false;
      // Allocate the depth texture read by the truck materials on this first draw.
      cast();
      renderer.setRenderTarget(bog.getRenderTarget());
      renderer.render(scene, preview);
    } finally {
      for (const o of hidden) o.visible = true;
      renderer.shadowMap.needsUpdate = shadows;
      renderer.setRenderTarget(target);
    }
  }
  // Fade foreground plants instead of pulling the camera into the truck.
  // The chase camera still follows the ground height on steep slopes.
  const chase = new ChaseCamera(
    cam,
    (_from, _dir, distance) => distance,
    (x, z) => ground(x, -z),
  );
  chase.seat = vehicles[id].cabin;
  chase.zoom(fraser ? 0.55 : tas ? 0.35 : 1.5);
  if (expedition?.id === 'moab') chase.orbit(0, -0.18);
  if (fraser) chase.orbit(0, -0.098);
  if (coffs) chase.orbit(0, 0.075);
  if (tas) chase.orbit(0, 0.085);
  const forward = new T.Vector3(),
    q = new T.Quaternion();
  const rope = ropeView(scene);
  const cue = winchCue(scene, cam);
  const lostTyres = lostTyreView(scene, model);
  const fairlead = new T.Vector3();
  function head(c, dt) {
    const v = c.vehicle,
      eye = chase.seat.eye,
      seat = v.localToWorld(eye.x, eye.y, eye.z);
    chase.headMotion.step(dt, {
      position: seat,
      velocity: v.body.velocityAtPoint(seat),
      rotation: q.copy(v.rotation),
    });
  }
  let tow;
  function pose(c, dt, alpha) {
    if (c.trailer) {
      if (!tow) {
        tow = boatView(reflection);
        mistOver(tow.root, scene.userData.weather, true);
        markVehicle(tow.root);
        scene.add(tow.root);
        chase.towing = true;
      }
    }
    const v = c.vehicle;
    // Keep long vehicles clear of the instruments.
    if (canopyUte || wagon) {
      const close = chase.preset === 'rear',
        side = chase.preset === 'frontLeft' || chase.preset === 'frontRight';
      if (close && id === 'ranger') chase.scale = cam.aspect < 1 ? 1.65 : 1.34;
      else if (id === 'ranger' && chase.preset === 'follow') chase.scale = cam.aspect < 1 ? 1.21 : 1.095;
      else if (close) chase.scale = cam.aspect < 1 ? 1.49 : 1.2;
      else if (side && cam.aspect < 1) chase.scale = 1.95;
      else chase.scale = side && (id === 'rodeo' || id === 'ranger') && cam.aspect > 1.85 ? 0.92 : 1;
    }
    model.setCockpitView(chase.preset === 'cockpit');
    wipe?.(dt, chase.preset === 'cockpit', c);
    model.update(v, alpha, dt);
    if (c.cabinWater) flood?.(c, dt);
    tow?.update(c.trailer, alpha, model.root);
    if (kit) {
      kit.local(c.tools.planks);
      model.setPlanksOnRack(c.tools.planks.carried);
    }
    model.applyCondition(v.condition);
    coat?.(c, dt);

    forward.set(0, 0, -1).applyQuaternion(model.root.quaternion);
    chase.update(dt, {
      position: model.root.position,
      trailer: tow?.root.position,
      ready: c.phase === 'ready',
      rotation: model.root.quaternion,
      alpha,
      forward,
      speed: v.speed,
      slopeDeg: (Math.abs(Math.asin(T.MathUtils.clamp(forward.y, -1, 1))) * 180) / Math.PI,
    });
    const w = c.winch;
    if (w.attached)
      fairlead.copy(v.tuning.winchMount).applyQuaternion(model.root.quaternion).add(model.root.position);
    const line = w.attached && [fairlead, ...w.bends, w.anchorPos];
    rope.show(line);
    const behind = chase.preset === 'follow' || chase.preset === 'rear';
    cue.show(behind && (c.phase === 'ready' || c.phase === 'driving') && line);
    cast(tow?.root, lostTyres(c, alpha));
    shadeRock(c);
  }
  // The chooser draws its own preview cable. pose() restores the driving view.
  function anchorView() {
    rope.show(null);
    cue.show(null);
    model.setCockpitView(false);
  }
  return { pose, chase, head, anchorView };
}
