// The garage's view of a repainted vehicle. The menu photos only show each vehicle's own colour,
// so this draws the real model over the chosen track's photo, blurred. It draws one still picture
// for each choice and nothing in between, and frees the graphics card before the drive loads.
import * as T from 'three';
import { reflections } from './reflections.js';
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

export function paintPreview(frame) {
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
    scene.add(new T.HemisphereLight(0xdbeeff, 0xffbc8f, 1.48));
    const sun = new T.DirectionalLight(0xffe5af, 3.05);
    sun.position.set(6, 8, -5);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 22 });
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.03;
    const ground = new T.Mesh(
      new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
      new T.ShadowMaterial({ opacity: 0.42 }),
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
      camera: new T.PerspectiveCamera(27, 1, 0.5, 40),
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
    const floor = heights[0] - tuning.wheelRadius;
    studio.ground.position.y = floor;
    studio.contact.position.y = floor + 0.004;
    studio.scene.add(model.root);
    const box = new T.Box3().setFromObject(model.body);
    studio.contact.scale.set((box.max.x - box.min.x) * 1.5, 1, (box.max.z - box.min.z) * 1.25);
    studio.contact.position.z = (box.max.z + box.min.z) / 2;
    model.box = box.expandByPoint(new T.Vector3(0, floor, 0));
  }

  /** Fit the whole vehicle in the part of the screen the menu leaves clear. */
  function aim() {
    const { clientWidth: w, clientHeight: h } = frame;
    const { camera, renderer } = studio;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2600000 / (w * h))));
    renderer.setSize(w, h, false);
    const upright = innerWidth / innerHeight <= 9 / 8;
    // Left, right, bottom and top edges of the clear space, from -1 to 1.
    const clear = upright ? [-0.94, 0.94, -0.62, 0.52] : [-0.16, 0.94, -0.72, 0.66];
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const middle = model.box.getCenter(new T.Vector3());
    const from = new T.Vector3(1, 0.3, -1.22).normalize();
    const corner = new T.Vector3();
    const extent = () => {
      const e = [Infinity, -Infinity, Infinity, -Infinity];
      for (let i = 0; i < 8; i++) {
        corner
          .set(
            i & 1 ? model.box.min.x : model.box.max.x,
            i & 2 ? model.box.min.y : model.box.max.y,
            i & 4 ? model.box.min.z : model.box.max.z,
          )
          .project(camera);
        e[0] = Math.min(e[0], corner.x);
        e[1] = Math.max(e[1], corner.x);
        e[2] = Math.min(e[2], corner.y);
        e[3] = Math.max(e[3], corner.y);
      }
      return e;
    };
    let distance = 9,
      e;
    for (let i = 0; i < 6; i++) {
      camera.position.copy(middle).addScaledVector(from, distance);
      camera.lookAt(middle);
      camera.updateMatrixWorld();
      e = extent();
      distance *= Math.max((e[1] - e[0]) / (clear[1] - clear[0]), (e[3] - e[2]) / (clear[3] - clear[2]));
    }
    // Slide the picture sideways, which keeps the perspective of a centred view.
    camera.projectionMatrix.elements[8] += (e[0] + e[1] - clear[0] - clear[1]) / 2;
    camera.projectionMatrix.elements[9] += (e[2] + e[3] - clear[2] - clear[3]) / 2;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  function draw({ id, style, hex }) {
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
  const resized = () => {
    if (wanted && frame.classList.contains('painted')) draw(wanted);
  };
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
      studio = null;
      failed = true;
    },
  };
}
