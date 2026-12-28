// Two flags mark the exact spots to beat: yellow for the highest any truck has been, blue for this truck's best.
// When one run holds both, they fly from the same pole.
import * as T from 'three';
import { metres, spots } from '../challenges/height.js';

const { PI, hypot, max, sin } = Math;
/** A flag isn't drawn inside the truck that has just earned it. It shows once the truck is this far away. */
const CLEAR = 3.2;
/** Beyond this many metres a flag grows with distance, so it looks the same size from here to the yard. */
const FULL = 44;
const WIDE = 2.4,
  TALL = 1.3,
  POLE = 3.8;
const kinds = {
  highest: { ink: '#1d1400', paper: '#ffe100', words: 'Highest' },
  mine: { ink: '#ffffff', paper: '#0a4fe0', words: 'Truck’s best' },
};

/** The cloth, with the height written on it. The second picture reads the right way round from behind. */
function label({ ink, paper, words }) {
  const a = document.createElement('canvas');
  a.width = 384;
  a.height = 208;
  const pictures = [0, 1].map((behind) => {
    const picture = new T.CanvasTexture(a);
    picture.colorSpace = T.SRGBColorSpace;
    picture.anisotropy = 4;
    if (behind) {
      picture.wrapS = T.RepeatWrapping;
      picture.repeat.x = -1;
      picture.offset.x = 1;
    }
    return picture;
  });
  return {
    pictures,
    write({ value, truck }) {
      const g = a.getContext('2d');
      g.fillStyle = paper;
      g.fillRect(0, 0, 384, 208);
      g.strokeStyle = ink;
      g.lineWidth = 8;
      g.strokeRect(4, 4, 376, 200);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.font = 'bold 118px "Barlow Condensed", sans-serif';
      g.fillText(metres(value), 192, 118, 340);
      g.font = 'bold 46px "Barlow Condensed", sans-serif';
      g.fillText(words + (truck ? ' · ' + truck : ''), 192, 172, 340);
      for (const picture of pictures) picture.needsUpdate = true;
    },
  };
}
export function flags(scene, land) {
  const pole = new T.CylinderGeometry(0.045, 0.055, POLE + 0.3, 7).translate(0, POLE / 2 - 0.15, 0),
    metal = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const made = Object.entries(kinds).map(([id, kind]) => {
    const group = new T.Group(),
      cloth = new T.PlaneGeometry(WIDE, TALL, 12, 1).translate(WIDE / 2, 0, 0),
      note = label(kind),
      flag = new T.Group(),
      stick = new T.Mesh(pole, metal);
    // Drawn at full brightness, so shade and haze don't dull them.
    note.pictures.forEach((map, behind) =>
      flag.add(
        new T.Mesh(
          cloth,
          new T.MeshBasicMaterial({
            map,
            color: new T.Color().setScalar(1.5),
            side: behind ? T.BackSide : T.FrontSide,
            fog: false,
          }),
        ),
      ),
    );
    group.add(stick, flag);
    group.visible = false;
    group.name = id + ' flag';
    scene.add(group);
    return { id, group, flag, stick, note, cloth, rest: cloth.attributes.position.array.slice(), at: null };
  });
  const mine = made[1];
  return (t, c) => {
    const together =
      spots.mine &&
      spots.highest &&
      hypot(spots.mine.x - spots.highest.x, spots.mine.s - spots.highest.s) < 0.6;
    for (const f of made) {
      const spot = spots[f.id];
      if (spot && f.at !== spot) {
        f.at = spot;
        f.group.position.set(spot.x, land.height(spot.x, spot.s), -spot.s);
        f.note.write(spot);
      }
      const far = spot ? hypot(c.x - spot.x, c.s - spot.s) : 0;
      f.group.visible = far > CLEAR;
      if (!f.group.visible) continue;
      // It grows from its foot, which stays on the exact spot.
      f.group.scale.setScalar(max(1, far / FULL));
      const low = f === mine && together;
      f.stick.visible = !low;
      f.flag.position.y = POLE - TALL * (low ? 1.55 : 0.5);
      // On poles of their own they fly opposite ways, so neither hides the other.
      const sway = 0.2 + 0.12 * sin(t * 0.9);
      f.flag.rotation.y = f === mine && !together ? PI - sway : sway;
      const p = f.cloth.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = f.rest[3 * i];
        p.setZ(i, 0.075 * u * sin(4.2 * u - 6.5 * t));
      }
      p.needsUpdate = true;
    }
  };
}
