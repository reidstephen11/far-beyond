import { end, line } from './route.js';

/** Hold the truck, the fire tower and the cloud together at the end of the drive. */
export function towerView(cam, c) {
  const portrait = cam.aspect < 1,
    x = line(end);
  cam.position.set(x + (portrait ? 7 : 10.5), c.y + (portrait ? 3 : 2.6), -end + (portrait ? 16 : 12));
  cam.lookAt(x - 2.6, c.y + (portrait ? 4 : 3.7), -end - 4);
}
