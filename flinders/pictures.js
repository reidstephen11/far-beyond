// The ground pictures, sent to the graphics card as one stack. See tools/ground.py.
import * as T from 'three';

export const soil = { value: null },
  relief = { value: null };

/** Load a stack of `layers` square pictures from public/. */
export async function stack(name, layers, size, colour, sharpness) {
  const image = new Image();
  image.src = import.meta.env.BASE_URL + name + '.webp';
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size * layers;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, size, size * layers);
  const map = new T.DataArrayTexture(ctx.getImageData(0, 0, size, size * layers).data, size, size, layers);
  map.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = sharpness ?? (size > 600 && !globalThis.tvConvoy ? 8 : 4);
  map.needsUpdate = true;
  // The graphics card has its own copy after the first frame.
  map.onUpdate = () => {
    map.image = { width: size, height: size, depth: layers, data: null };
    map.onUpdate = null;
  };
  return map;
}
/** Phones use smaller pictures. */
export const pictureSize = () => (globalThis.matchMedia?.('(pointer: coarse)').matches ? 512 : 1024);
export async function pictures() {
  const size = pictureSize();
  [soil.value, relief.value] = await Promise.all([
    stack('flinders/ground', 6, size, true),
    stack('flinders/relief', 6, size, false),
  ]);
}
