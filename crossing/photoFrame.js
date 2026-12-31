// On a phone held upright, the menu covers most of the garage photo. This moves and sizes each photo
// so the whole vehicle shows between the Settings button and the first menu row.

/**
 * Where the vehicle is in each photo: left, right, top and bottom, as percentages of the photo.
 * A new track or vehicle needs its line here. Without one the photo is simply centred.
 */
export const spots = {
  wire: {
    shortie: [50, 84, 20, 71],
    perentie: [53, 81, 22, 73],
    rodeo: [43, 83, 41, 76],
    ranger: [51, 81, 26, 73],
    gq: [51, 81, 28, 73],
    jeep: [51, 87, 21, 67],
    sooty80: [46, 86, 26, 81],
    willys: [45, 91, 25, 79],
    'willys-canvas': [45, 91, 21, 79],
    'willys-down': [45, 91, 33, 80],
    rangie: [52, 79, 24, 72],
    bronco: [54, 86, 29, 78],
    bigbronco: [46, 72, 36, 73],
    f150: [51, 94, 39, 82],
    prado: [50, 91, 30, 79],
    xlt: [50, 90, 34, 80],
    triton: [44, 88, 15, 66],
  },
  glass: {
    shortie: [62, 84, 53, 99],
    perentie: [50, 75, 38, 72],
    rodeo: [39, 61, 50, 90],
    ranger: [50, 78, 42, 73],
    gq: [50, 76, 42, 73],
    jeep: [41, 59, 50, 84],
    sooty80: [52, 95, 37, 86],
    willys: [45, 91, 26, 80],
    'willys-canvas': [45, 91, 21, 80],
    'willys-down': [45, 91, 32, 80],
    rangie: [51, 74, 40, 72],
    bronco: [60, 87, 34, 69],
    bigbronco: [51, 79, 34, 68],
    f150: [51, 93, 39, 81],
    prado: [50, 91, 32, 79],
    xlt: [50, 90, 32, 78],
    triton: [38, 61, 50, 93],
  },
  tas: {
    shortie: [50, 85, 21, 69],
    perentie: [50, 82, 33, 74],
    rodeo: [48, 91, 41, 81],
    ranger: [48, 83, 34, 75],
    gq: [48, 82, 36, 75],
    jeep: [50, 83, 27, 65],
    sooty80: [46, 86, 26, 71],
    willys: [45, 91, 26, 79],
    'willys-canvas': [45, 91, 21, 79],
    'willys-down': [45, 91, 32, 79],
    rangie: [49, 81, 34, 73],
    bronco: [55, 88, 31, 71],
    bigbronco: [45, 73, 33, 74],
    f150: [51, 94, 39, 85],
    prado: [44, 84, 31, 78],
    xlt: [39, 78, 36, 79],
    triton: [29, 72, 25, 69],
  },
  fraser: {
    shortie: [53, 89, 20, 76],
    perentie: [48, 79, 31, 72],
    rodeo: [44, 82, 41, 80],
    ranger: [42, 80, 35, 74],
    gq: [47, 79, 36, 74],
    jeep: [47, 85, 41, 89],
    sooty80: [44, 98, 24, 84],
    willys: [45, 92, 26, 80],
    'willys-canvas': [45, 92, 22, 80],
    'willys-down': [45, 92, 32, 80],
    rangie: [50, 79, 32, 70],
    bronco: [55, 86, 34, 78],
    bigbronco: [47, 80, 34, 80],
    f150: [51, 93, 39, 83],
    prado: [50, 91, 31, 79],
    xlt: [50, 90, 33, 78],
    triton: [43, 82, 39, 80],
  },
  coffs: {
    shortie: [53, 88, 20, 71],
    perentie: [46, 79, 28, 73],
    rodeo: [48, 90, 41, 81],
    ranger: [45, 83, 32, 76],
    gq: [46, 80, 34, 77],
    jeep: [50, 85, 25, 70],
    sooty80: [51, 94, 25, 75],
    willys: [45, 91, 27, 80],
    'willys-canvas': [45, 91, 22, 80],
    'willys-down': [45, 91, 32, 80],
    rangie: [46, 79, 30, 73],
    bronco: [51, 85, 31, 75],
    bigbronco: [43, 73, 35, 76],
    f150: [47, 89, 39, 83],
    prado: [50, 91, 31, 78],
    xlt: [50, 90, 33, 78],
    triton: [48, 89, 24, 69],
  },
  cape: {
    shortie: [49, 85, 21, 64],
    perentie: [46, 79, 34, 70],
    rodeo: [44, 83, 41, 80],
    ranger: [45, 81, 37, 75],
    gq: [45, 80, 40, 76],
    jeep: [47, 83, 28, 82],
    sooty80: [44, 97, 24, 82],
    willys: [49, 83, 28, 77],
    'willys-canvas': [49, 83, 25, 77],
    'willys-down': [49, 83, 35, 77],
    rangie: [46, 79, 34, 73],
    bronco: [54, 91, 30, 80],
    bigbronco: [47, 74, 35, 73],
    f150: [51, 94, 39, 86],
    prado: [50, 91, 31, 80],
    xlt: [50, 90, 32, 78],
    triton: [50, 83, 31, 77],
  },
  flinders: {
    shortie: [61, 92, 34, 80],
    perentie: [57, 95, 43, 83],
    rodeo: [44, 83, 41, 80],
    ranger: [56, 98, 48, 83],
    gq: [56, 95, 48, 83],
    jeep: [59, 93, 49, 83],
    sooty80: [50, 93, 40, 86],
    willys: [63, 90, 52, 81],
    'willys-canvas': [63, 90, 51, 81],
    'willys-down': [63, 91, 56, 82],
    rangie: [57, 94, 45, 82],
    bronco: [59, 93, 48, 82],
    bigbronco: [57, 95, 41, 82],
    f150: [46, 89, 39, 83],
    prado: [50, 91, 31, 78],
    xlt: [50, 90, 32, 78],
    triton: [57, 96, 48, 83],
  },
  smoko: {
    shortie: [56, 83, 51, 89],
    perentie: [54, 86, 50, 90],
    rodeo: [54, 87, 55, 91],
    ranger: [52, 86, 54, 90],
    gq: [54, 87, 55, 90],
    jeep: [55, 83, 55, 89],
    sooty80: [50, 94, 41, 89],
    willys: [57, 80, 60, 87],
    'willys-canvas': [57, 80, 56, 87],
    'willys-down': [57, 80, 60, 87],
    rangie: [54, 86, 53, 89],
    bronco: [55, 83, 55, 88],
    bigbronco: [53, 86, 50, 89],
    f150: [53, 86, 55, 89],
    prado: [50, 91, 31, 79],
    xlt: [50, 90, 32, 78],
    triton: [53, 86, 54, 89],
  },
  cruiser: {
    shortie: [55, 76, 57, 91],
    perentie: [52, 77, 58, 92],
    rodeo: [52, 77, 62, 92],
    ranger: [52, 78, 61, 92],
    gq: [52, 77, 61, 92],
    jeep: [54, 76, 62, 91],
    sooty80: [50, 93, 39, 87],
    willys: [57, 75, 65, 91],
    'willys-canvas': [57, 75, 63, 91],
    'willys-down': [57, 75, 68, 91],
    rangie: [52, 76, 60, 90],
    bronco: [55, 75, 62, 90],
    bigbronco: [52, 77, 57, 92],
    f150: [52, 77, 61, 93],
    prado: [52, 76, 59, 92],
    xlt: [52, 77, 62, 92],
    triton: [52, 78, 61, 92],
  },
  kimberley: {
    shortie: [60, 88, 44, 82],
    perentie: [56, 90, 45, 84],
    rodeo: [55, 90, 44, 81],
    ranger: [56, 90, 48, 84],
    gq: [55, 89, 49, 84],
    jeep: [58, 88, 49, 84],
    sooty80: [49, 95, 35, 86],
    willys: [61, 85, 54, 81],
    'willys-canvas': [61, 85, 51, 81],
    'willys-down': [61, 85, 57, 81],
    rangie: [56, 90, 47, 83],
    bronco: [59, 88, 50, 83],
    bigbronco: [56, 90, 41, 83],
    f150: [55, 90, 48, 86],
    prado: [50, 91, 31, 79],
    xlt: [50, 90, 32, 78],
    triton: [55, 90, 48, 85],
  },
  salt: {
    shortie: [33, 62, 29, 79],
    perentie: [31, 66, 29, 80],
    rodeo: [45, 82, 44, 87],
    ranger: [30, 66, 36, 83],
    gq: [31, 67, 37, 83],
    jeep: [32, 63, 37, 81],
    sooty80: [48, 95, 35, 85],
    willys: [34, 60, 40, 77],
    'willys-canvas': [34, 60, 38, 77],
    'willys-down': [34, 60, 45, 77],
    rangie: [32, 66, 32, 80],
    bronco: [32, 63, 36, 79],
    bigbronco: [30, 66, 29, 84],
    f150: [31, 67, 35, 81],
    prado: [32, 66, 31, 81],
    xlt: [50, 90, 32, 77],
    triton: [31, 66, 35, 81],
  },
  moab: {
    shortie: [53, 89, 21, 77],
    perentie: [50, 79, 28, 72],
    rodeo: [44, 83, 41, 81],
    ranger: [50, 80, 32, 74],
    gq: [50, 79, 34, 74],
    jeep: [54, 88, 38, 80],
    sooty80: [44, 97, 24, 81],
    willys: [54, 87, 37, 79],
    'willys-canvas': [54, 87, 35, 79],
    'willys-down': [54, 87, 43, 79],
    rangie: [50, 78, 30, 72],
    bronco: [53, 88, 31, 78],
    bigbronco: [45, 74, 35, 79],
    f150: [51, 94, 39, 84],
    prado: [50, 91, 31, 79],
    xlt: [50, 90, 32, 77],
    triton: [54, 87, 39, 76],
  },
  buckleys: {
    bigbronco: [60, 81, 56, 93],
    f150: [60, 81, 63, 93],
    bronco: [63, 79, 71, 92],
    gq: [60, 81, 64, 93],
    jeep: [62, 80, 66, 92],
    perentie: [61, 80, 53, 92],
    prado: [61, 80, 62, 93],
    ranger: [60, 81, 65, 93],
    rangie: [61, 80, 63, 92],
    shortie: [63, 79, 61, 92],
    rodeo: [61, 81, 62, 93],
    sooty80: [54, 92, 47, 87],
    triton: [61, 81, 64, 93],
    willys: [64, 79, 69, 92],
    'willys-canvas': [64, 79, 67, 92],
    xlt: [61, 80, 72, 93],
    'willys-down': [64, 79, 72, 92],
  },
};

export const upright = () => innerWidth / innerHeight <= 9 / 8;

/** The part of the garage photo's frame that the menu leaves clear: left, right, top and bottom, 0 to 1. */
export function clearSpace(frame) {
  if (!upright()) return [0.42, 0.97, 0.17, 0.86];
  const { top, height } = frame.getBoundingClientRect();
  // The page's title, or the first row on the opening page.
  const rows = [...document.querySelectorAll('#menu-title, #setup')].find((e) => e.offsetHeight);
  const bottom = rows ? (rows.getBoundingClientRect().top - top) / height - 0.015 : 0.77;
  return [0.03, 0.97, 0.24, Math.min(0.95, Math.max(0.5, bottom))];
}

const SHAPE = 16 / 9;

/** Fit `img` into `frame` for this vehicle, or go back to the stylesheet's framing. */
export function framePhoto(img, frame, spot) {
  const set = (style) =>
    Object.assign(img.style, {
      width: '',
      height: '',
      left: '',
      top: '',
      right: '',
      bottom: '',
      maskImage: '',
      objectPosition: '',
      ...style,
    });
  if (document.querySelector('#garage.postcards')) return set({});
  const { clientWidth: w, clientHeight: h } = frame;
  if (!w || !h) return;
  if (!upright()) {
    // A very wide screen cuts off the top and bottom of the photo. Keep the wheels in it.
    const tall = w / SHAPE;
    const cut = spot && tall > h ? ((spot[3] / 100) * tall - 0.96 * h) / (tall - h) : 0;
    return set(cut > 0.6 ? { objectPosition: `62% ${Math.min(100, cut * 100)}%` } : {});
  }
  const [left, right, top, bottom] = clearSpace(frame);
  const [x0, x1, y0, y1] = (spot ?? [30, 80, 25, 80]).map((v) => v / 100);
  // As large as fits. It still has to reach the first row, and a small vehicle isn't blown up until it blurs.
  const height = Math.min(
    h * 1.15,
    Math.max(
      h * (bottom + 0.03),
      Math.min(((right - left) * w) / (x1 - x0) / SHAPE, ((bottom - top) * h) / (y1 - y0)),
    ),
  );
  const width = height * SHAPE;
  const x = ((left + right) / 2) * w - ((x0 + x1) / 2) * width;
  // Wheels just above the first row. A photo with little sky over the vehicle only comes down far
  // enough to clear the Settings button, and its top edge fades out.
  const room = Math.min(h * 0.12, Math.max(0, top * h - y0 * height));
  const y = Math.min(room, bottom * h - y1 * height);
  set({
    width: width + 'px',
    height: height + 'px',
    left: Math.min(0, Math.max(w - width, x)) + 'px',
    top: y + 'px',
    right: 'auto',
    bottom: 'auto',
    maskImage: y > 0 ? 'linear-gradient(transparent, black 14% 93%, transparent)' : '',
  });
}
