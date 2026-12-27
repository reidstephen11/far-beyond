import { end, line } from './route.js';

/** Hold the truck, the mast and the ranges together at the end of the drive. */
export function hilltopView(cam, c) {
  const portrait = cam.aspect < 1,
    x = line(end);
  cam.position.set(x + (portrait ? 6 : 9.5), c.y + (portrait ? 3 : 2.4), -end + (portrait ? 15 : 11));
  cam.lookAt(x - 2.4, c.y + (portrait ? 3.6 : 3.2), -end - 4);
}
