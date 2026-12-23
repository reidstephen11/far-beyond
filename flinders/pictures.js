// The six ground pictures, sent to the graphics card as one stack. See tools/ground.py.
import * as T from 'three';

const LAYERS = 6;
export const soil = { value: null },
  relief = { value: null };

async function stack(name, size, colour) {
  const image = new Image();
  image.src = import.meta.env.BASE_URL + 'flinders/' + name + '.webp';
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size * LAYERS;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, size, size * LAYERS);
  const map = new T.DataArrayTexture(ctx.getImageData(0, 0, size, size * LAYERS).data, size, size, LAYERS);
  map.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = size > 600 && !globalThis.tvConvoy ? 8 : 4;
  map.needsUpdate = true;
  // The graphics card has its own copy after the first frame.
  map.onUpdate = () => {
    map.image = { width: size, height: size, depth: LAYERS, data: null };
    map.onUpdate = null;
  };
  return map;
}
export async function pictures() {
  const size = globalThis.matchMedia?.('(pointer: coarse)').matches ? 512 : 1024;
  [soil.value, relief.value] = await Promise.all([stack('ground', size, true), stack('relief', size, false)]);
}
