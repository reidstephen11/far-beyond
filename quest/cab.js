import * as T from 'three';
import { gearLabel } from '../src/sim/vehicle/drivetrain.ts';
import { pressurePsi } from '../src/sim/vehicle/tyrePressure.ts';
import { tyreJob, workLabel } from '../crossing/tyreWork.js';
import { recoveryTools } from '../crossing/drive.js';

// The truck supplies the position between the driver's eyes. Cancel the
// flat-screen camera's downward tilt. Only the headset moves within the cab.
export function seat(scene, camera, pitch) {
  const cab = new T.Group(),
    origin = new T.Group();
  const eyes = new T.PerspectiveCamera(70, 1, 0.04, camera.far);
  scene.add(cab);
  cab.add(origin);
  origin.add(eyes);
  const panels = instruments(cab);
  return {
    eyes,
    panels,
    follow() {
      cab.position.copy(camera.position);
      cab.quaternion.copy(camera.quaternion);
      cab.rotateX(-pitch);
    },
    centre(transform) {
      // Move the midpoint, never either eye. Preserve head tilt and roll.
      const yaw = new T.Euler().setFromQuaternion(new T.Quaternion().copy(transform.orientation), 'YXZ').y;
      origin.rotation.y = -yaw;
      origin.position.copy(transform.position).negate().applyQuaternion(origin.quaternion);
    },
  };
}

const cream = '#fff6df',
  amber = '#ffcb72',
  ink = '#10211c';
function screen(cab, width, height, metres) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const panel = new T.Mesh(
    new T.PlaneGeometry(metres, (metres * height) / width),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  // Eye layers only. The panel must not be reflected in the creek.
  panel.layers.set(1);
  panel.layers.enable(2);
  panel.renderOrder = 10000;
  cab.add(panel);
  function fill(colour, y = 0, h = height) {
    ctx.fillStyle = colour;
    ctx.fillRect(0, y, width, h);
  }
  function write(text, x, y, size, colour = cream, max = width - 42) {
    ctx.font = 'bold ' + size + 'px sans-serif';
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y, max);
  }
  return {
    panel,
    fill,
    write,
    refresh() {
      map.needsUpdate = true;
    },
  };
}

export function choices(c) {
  const v = c.vehicle;
  const items = [
    ['retry', 'Retry from last stop'],
    ['restart', 'Restart test'],
    ['leave', 'Exit VR and see results'],
  ];
  if (c.phase === 'finished' || c.phase === 'stuck') return items;
  const state = (key, title, value) => [key, title + '     ' + (value ? 'ON' : 'OFF')];
  return [
    ['resume', 'Resume driving'],
    ['range', 'Range     ' + v.transfer.mode],
    state('front', 'Front lock', v.differentials.front),
    state('rear', 'Rear lock', v.differentials.rear),
    state('crawl', 'Crawl', v.precisionCrawl),
    state('park', 'Handbrake', v.parkBrake),
    ...(c.tools.repair || tyreJob(c) ? [['mend', workLabel(c)]] : []),
    ['tyres', 'Tyres     ' + pressurePsi(v.condition) + ' psi'],
    ['winch', c.winch.attached ? 'Release winch' : 'Attach winch'],
    ...(recoveryTools
      ? [
          ['boards', 'Boards ahead'],
          ['behind', 'Boards behind'],
          ['collect', 'Collect boards'],
        ]
      : []),
    ...items,
  ];
}

function instruments(cab) {
  const dash = screen(cab, 640, 224, 0.325);
  dash.panel.position.set(-0.29, -0.26, -0.58);
  dash.panel.rotation.set(-0.27, 0.48, 0, 'YXZ');
  const menu = screen(cab, 900, 660, 0.74);
  menu.panel.position.set(0, -0.035, -0.87);
  menu.panel.renderOrder++;
  let last = '';
  return (c, fps, selected, message) => {
    const v = c.vehicle;
    const paused = selected != null;
    const speed = Math.round(Math.abs(c.v) * 3.6);
    const status =
      v.transfer.mode +
      '   ' +
      gearLabel(v.drivetrain) +
      (v.parkBrake ? '   PARK' : '') +
      (v.precisionCrawl ? '   CRAWL' : '') +
      (v.differentials.front ? '   F' : '') +
      (v.differentials.rear ? '   R' : '');
    const job = c.tools.repair;
    const cable = job
      ? job.text + ' · ' + Math.ceil(job.remaining) + ' s'
      : c.winch.attached
        ? 'Cable ' + c.winch.length.toFixed(1) + ' m   •   Stick ↑ in  ↓ out'
        : 'A   Winch      Y   Range      Hold B   Upright';
    const hint =
      c.jack.state === 'available' ? 'Hold B to stand upright' : 'X   Pause / exit       R click   Centre';
    const rows = paused ? choices(c) : null;
    const key = [fps, speed, status, cable, hint, selected, message, c.phase, rows].join('|');
    if (key === last) return;
    last = key;
    menu.panel.visible = paused;
    dash.panel.visible = !paused;
    if (!paused) {
      dash.fill(ink);
      dash.fill(amber, 0, 6);
      dash.write(fps + ' fps', 20, 67, 56, amber, 197);
      dash.write(speed + ' km/h', 246, 65, 43, cream, 180);
      dash.write(status, 452, 65, 43, cream, 166);
      dash.write(message || cable, 20, 137, 37, message ? amber : cream);
      dash.write(hint, 20, 196, 36);
      dash.refresh();
      return;
    }
    const title = c.phase === 'finished' ? 'Finished' : c.phase === 'stuck' ? c.reason || 'Stuck' : 'Paused';
    menu.fill(ink);
    menu.write(title, 32, 69, 52, amber, 580);
    menu.write(fps + ' fps', 680, 67, 42, cream, 190);
    const top = Math.min(Math.max(0, selected - 2), Math.max(0, rows.length - 5));
    rows.slice(top, top + 5).forEach(([, label], i) => {
      const y = 100 + i * 78,
        index = top + i;
      const active = index === selected;
      if (active) menu.fill(amber, y, 76);
      menu.write(label, 36, y + 54, 43, active ? ink : cream, 670);
      if (active) menu.write(index + 1 + ' / ' + rows.length, 727, y + 51, 34, ink, 143);
    });
    menu.write(
      message || 'Left stick steers   •   Right trigger drives   •   Left brakes',
      32,
      545,
      35,
      amber,
      835,
    );
    menu.write('Right stick ↑ ↓     A   Choose     X   Back', 32, 622, 41, cream, 835);
    menu.refresh();
  };
}
