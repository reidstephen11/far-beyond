// Where a repainted vehicle stands in the menu. Each track has a picture of a clear, level spot with
// no vehicle in it (public/garage/places), taken by crossing/tools/menuPlates.mjs with the camera
// below. paintPreview.js draws the vehicle with that same camera, lit from the same side.
import * as T from 'three';

/** Aim this high above the ground, from this far away. */
const AIM = 0.95;
const AWAY = 9.5;
const from = new T.Vector3(1, 0.3, -1.22).normalize();
// How far the picture reaches left, right, down and up. It reaches furthest left, behind the menu.
const [left, right, bottom, top] = [-0.95, 0.5, -0.5, 0.5];

/** The camera for the pictures and for the vehicle, which stands at the origin facing -z. */
export function view(camera) {
  const near = 0.1;
  camera.position.copy(from).multiplyScalar(AWAY);
  camera.position.y += AIM;
  camera.lookAt(0, AIM, 0);
  camera.projectionMatrix.makePerspective(left * near, right * near, top * near, bottom * near, near, 1600);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
  camera.userData.aim = AIM;
  camera.userData.shape = (right - left) / (top - bottom);
  return camera;
}

// Light in each picture, printed by menuPlates.mjs: the way to the sun as the vehicle stands, the
// sun's colour and strength, and the sky's. `shade` is how much sun the trees let through.
export const places = {
  // 12,0,-39
  wire: {
    picture: 'wire',
    sun: [0.8, 0.58, -0.17],
    light: [0xffd795, 4.44],
    sky: [0xc3e0ff, 0xf7b284, 1.39],
    shade: 0.7,
  },
  // 14,0,-39
  glass: {
    picture: 'glasshouse',
    sun: [0.76, 0.64, 0.09],
    light: [0xffd795, 3.97],
    sky: [0xc3e0ff, 0xf7b284, 1.66],
    shade: 0.4,
  },
  // 14,0,141
  tas: {
    picture: 'tasmania',
    sun: [0.08, 0.76, 0.65],
    light: [0xe1e9f4, 2.23],
    sky: [0xe2f1ff, 0xd8bd9a, 2.23],
  },
  // 14,0,-39
  fraser: {
    picture: 'fraser',
    sun: [0.92, 0.37, -0.16],
    light: [0xffdea3, 3.68],
    sky: [0xb2dbeb, 0xe1b085, 1.63],
  },
  // 60,0,141
  coffs: {
    picture: 'coffs',
    sun: [-0.22, 0.85, -0.48],
    light: [0xffe4b8, 3.68],
    sky: [0xc3e0ff, 0xf7b284, 2.18],
    shade: 0.45,
  },
  // 112,0,141
  cape: {
    picture: 'cape',
    sun: [0.58, 0.81, 0.07],
    light: [0xffedcf, 3.44],
    sky: [0xd4ebff, 0xf6b484, 1.87],
  },
  // 0,0,111
  flinders: {
    picture: 'flinders',
    sun: [0.54, 0.51, 0.67],
    light: [0xffe2bd, 4.5],
    sky: [0xbcd3f5, 0xb98d6c, 1.75],
  },
  // 540,0,141
  smoko: {
    picture: 'smoko',
    sun: [-0.79, 0.6, 0.13],
    light: [0xffd3a0, 4.9],
    sky: [0xcfdcf5, 0xd9a482, 2.05],
  },
  // 550,0,141
  cruiser: {
    picture: 'cruiser',
    sun: [-0.75, 0.66, 0.04],
    light: [0xfff0d2, 4.3],
    sky: [0xcfe4ff, 0xd2a27c, 1.75],
  },
  // -44,116,60
  kimberley: {
    picture: 'kimberley',
    sun: [0.16, 0.46, -0.87],
    light: [0xffd6a0, 4.7],
    sky: [0xb9d3fa, 0xc4844f, 1.6],
  },
  // 200,20,170
  salt: { picture: 'salt', sun: [0.53, 0.62, 0.58], light: [0xfff0da, 3.7], sky: [0xbcd2f4, 0xd8cbbb, 1.75] },
  // -44,4,168
  buckleys: {
    picture: 'buckleys',
    sun: [0.83, 0.56, 0.04],
    light: [0xffe6c4, 4.2],
    sky: [0xbfd4f2, 0xb39a72, 1.7],
  },
  // 12,0,-39
  moab: {
    picture: 'moab',
    sun: [0.09, 0.76, 0.65],
    light: [0xfff1da, 3.55],
    sky: [0xc0d9ff, 0xf0b694, 1.42],
  },
};
