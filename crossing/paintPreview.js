// The garage's view of a repainted vehicle. The menu photos only show each vehicle's own colour,
// so this draws the real model standing in a picture of the chosen track (menuPlaces.js). It draws one
// still picture for each choice and nothing in between, and frees the graphics card before the drive loads.
import * as T from 'three';
import { reflections } from './reflections.js';
import { filmLook } from './film.js';
import { places, view } from './menuPlaces.js';
import { clearSpace } from './photoFrame.js';
import { VehicleModel } from '../src/render/vehicleModel.ts';
import { willysFor } from '../src/data/willys.ts';
import { vehicles } from '../src/data/vehicles.ts';

/** Sky, tree line and ground for the paint and glass to reflect. */
function surroundings(renderer) {
  const scene = new T.Scene();
  const sphere = new T.SphereGeometry(20, 32, 24);
  const colours = [];
  const [ground, trees, haze, sky] = ['#6d5742', '#4d5644', '#f3e6cf', '#8fb3cf'].map((c) => new T.Color(c));
  const mixed = new T.Color();
  for (let i = 0; i < sphere.attributes.position.count; i++) {
    const h = sphere.attributes.position.getY(i) / 20;
    if (h < 0) mixed.copy(ground);
    else if (h < 0.14) mixed.copy(trees);
    else mixed.copy(haze).lerp(sky, Math.min(1, (h - 0.14) / 0.45));
    colours.push(mixed.r, mixed.g, mixed.b);
  }
  sphere.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
  const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide });
  scene.add(new T.Mesh(sphere, material));
  const cube = new T.WebGLCubeRenderTarget(128, {
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  });
  new T.CubeCamera(0.1, 50, cube).update(renderer, scene);
  sphere.dispose();
  material.dispose();
  return cube;
}

/** The soft dark patch under a parked vehicle. */
function contactShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  const fade = c.createRadialGradient(64, 64, 18, 64, 64, 64);
  fade.addColorStop(0, 'rgba(14,10,7,.8)');
  fade.addColorStop(0.55, 'rgba(14,10,7,.5)');
  fade.addColorStop(1, 'rgba(14,10,7,0)');
  c.fillStyle = fade;
  c.fillRect(0, 0, 128, 128);
  const mesh = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  mesh.renderOrder = -1;
  return mesh;
}

export function paintPreview(frame, track) {
  const place = places[track];
  // The track with no vehicle in it, behind the one drawn here. Fetched the first time it is needed.
  const scenery = document.createElement('img');
  scenery.id = 'paint-place';
  scenery.alt = '';
  let arrived = null;
  const fetched = () =>
    (arrived ??= new Promise((done) => {
      scenery.onload = scenery.onerror = done;
      scenery.src = `./garage/places/${place.picture}.webp`;
      frame.append(scenery);
    }));
  let studio = null,
    failed = false,
    model = null,
    shown = '',
    timer = 0;

  function open() {
    const canvas = document.createElement('canvas');
    canvas.id = 'paint-preview';
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    const scene = new T.Scene();
    filmLook(renderer);
    scene.add(new T.HemisphereLight(...place.sky));
    const [colour, strength] = place.light;
    const sun = new T.DirectionalLight(colour, strength * (place.shade ?? 1));
    sun.position.fromArray(place.sun).multiplyScalar(11);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 22 });
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.03;
    const ground = new T.Mesh(
      new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
      new T.ShadowMaterial({ opacity: 0.5 * (place.shade ?? 1) }),
    );
    ground.receiveShadow = true;
    const contact = contactShadow();
    scene.add(sun, ground, contact);
    frame.append(canvas);
    return {
      canvas,
      renderer,
      scene,
      ground,
      contact,
      cube: surroundings(renderer),
      camera: view(new T.PerspectiveCamera()),
    };
  }

  function park(id, style) {
    model?.dispose();
    model?.root.removeFromParent();
    const tuning = id === 'willys' ? willysFor(style) : vehicles[id].tuning;
    model = new VehicleModel(tuning, false, null);
    reflections(model, id, studio.cube.texture);
    // Settled on its springs, front wheels turned a little.
    const sag = 9.81 / (4 * tuning.springStiffness);
    const heights = tuning.wheels.map((w) => w.y - tuning.suspensionRestLength + sag);
    model.poseWheels(heights, [-0.28, -0.28, 0, 0]);
    model.root.traverse((m) => {
      if (m.isMesh) for (const mat of [m.material].flat()) mat.fog = false;
    });
    // Its tyres rest on the ground in the picture.
    model.root.position.y = tuning.wheelRadius - heights[0];
    studio.contact.position.y = 0.004;
    studio.scene.add(model.root);
    model.root.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(model.body);
    studio.contact.scale.set((box.max.x - box.min.x) * 1.5, 1, (box.max.z - box.min.z) * 1.25);
    studio.contact.position.z = (box.max.z + box.min.z) / 2;
    model.box = box.expandByPoint(new T.Vector3());
  }

  /** Fit the whole vehicle in the part of the screen the menu leaves clear. */
  function aim() {
    const { clientWidth: w, clientHeight: h } = frame;
    const { camera, renderer } = studio;
    view(camera);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (w * h))));
    renderer.setSize(w, h, false);
    // Left, right, top and bottom edges of the clear space, as shares of the frame.
    const clear = clearSpace(frame);
    // Where the vehicle is in the whole picture, also as shares.
    const car = [1, 0, 1, 0];
    const corner = new T.Vector3();
    for (let i = 0; i < 8; i++) {
      corner
        .set(
          i & 1 ? model.box.min.x : model.box.max.x,
          i & 2 ? model.box.min.y : model.box.max.y,
          i & 4 ? model.box.min.z : model.box.max.z,
        )
        .project(camera);
      const [x, y] = [(1 + corner.x) / 2, (1 - corner.y) / 2];
      car[0] = Math.min(car[0], x);
      car[1] = Math.max(car[1], x);
      car[2] = Math.min(car[2], y);
      car[3] = Math.max(car[3], y);
    }
    // Size the picture to fit the vehicle in the clear space, but never too small to fill the frame.
    const { shape } = camera.userData;
    const height = Math.max(
      h,
      w / shape,
      Math.min(
        ((clear[1] - clear[0]) * w) / (car[1] - car[0]) / shape,
        ((clear[3] - clear[2]) * h) / (car[3] - car[2]),
      ),
    );
    const width = height * shape;
    const centred = (size, room, [a, b], [c, d]) =>
      Math.min(0, Math.max(room - size, ((a + b) / 2) * room - ((c + d) / 2) * size));
    const x = centred(width, w, clear.slice(0, 2), car.slice(0, 2));
    const y = centred(height, h, clear.slice(2), car.slice(2));
    Object.assign(scenery.style, {
      width: width + 'px',
      height: height + 'px',
      left: x + 'px',
      top: y + 'px',
    });
    // Draw the same part of the view that the frame shows of the picture.
    camera.projectionMatrix.premultiply(
      new T.Matrix4().set(
        width / w,
        0,
        0,
        (2 * x + width) / w - 1,
        0,
        height / h,
        0,
        1 - (2 * y + height) / h,
        0,
        0,
        1,
        0,
        0,
        0,
        0,
        1,
      ),
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  async function draw(choice) {
    await fetched();
    // Another choice, or leaving the menu, came first.
    if (choice !== wanted || failed) return;
    const { id, style, hex } = choice;
    try {
      studio ??= open();
      const car = id + ':' + style;
      if (shown !== car) {
        park(id, style);
        shown = car;
      }
      model.repaint(hex);
      aim();
      studio.renderer.render(studio.scene, studio.camera);
      frame.classList.add('painted');
      frame.dataset.shown = id + ' ' + (hex ?? 'stock');
    } catch (e) {
      // The photo stays up, and the colour still applies to the drive.
      failed = true;
      console.warn('No paint preview', e);
      hide();
    }
  }

  let wanted = null;
  function hide() {
    clearTimeout(timer);
    wanted = null;
    frame.classList.remove('painted');
    delete frame.dataset.shown;
  }
  // The menu fits itself to the new size first.
  const resized = () =>
    requestAnimationFrame(() => {
      if (wanted && frame.classList.contains('painted')) draw(wanted);
    });
  window.addEventListener('resize', resized);

  return {
    /** `hex` is null for the vehicle's own colour. A new vehicle waits a moment, so flicking past it is quick. */
    show(id, style, hex) {
      if (failed) return;
      const same = shown === id + ':' + style;
      // Leave the photo of a different vehicle up until its picture is ready.
      if (!same) frame.classList.remove('painted');
      clearTimeout(timer);
      wanted = { id, style, hex };
      timer = setTimeout(() => draw(wanted), same ? 0 : 220);
    },
    hide,
    close() {
      hide();
      window.removeEventListener('resize', resized);
      if (!studio) return;
      model?.dispose();
      studio.cube.dispose();
      studio.contact.material.map.dispose();
      studio.renderer.dispose();
      studio.renderer.forceContextLoss();
      studio.canvas.remove();
      scenery.remove();
      studio = null;
      failed = true;
    },
  };
}
