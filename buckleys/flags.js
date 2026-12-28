// Two flags mark the exact spots to beat: gold for the highest any truck has been, blue for this truck's best.
// When one run holds both, they fly from the same pole.
import * as T from 'three';
import { metres, spots } from '../challenges/height.js';

const { hypot, sin } = Math;
/** A flag isn't drawn inside the truck that has just earned it. It shows once the truck is this far away. */
const CLEAR = 3.2;
const kinds = {
  highest: { colour: 0xffb612, ink: '#3a2600', paper: '#ffc53a', words: 'Highest' },
  mine: { colour: 0x1f7ae0, ink: '#ffffff', paper: '#1c62b8', words: 'Truck’s best' },
};

function label({ ink, paper, words }) {
  const a = document.createElement('canvas');
  a.width = 384;
  a.height = 200;
  const picture = new T.CanvasTexture(a);
  picture.colorSpace = T.SRGBColorSpace;
  picture.anisotropy = 4;
  return {
    picture,
    write({ value, truck }) {
      const g = a.getContext('2d');
      g.fillStyle = paper;
      g.fillRect(0, 0, 384, 200);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.font = 'bold 108px "Barlow Condensed", sans-serif';
      g.fillText(metres(value), 192, 106, 360);
      g.font = 'bold 48px "Barlow Condensed", sans-serif';
      g.fillText(words + (truck ? ' · ' + truck : ''), 192, 170, 360);
      picture.needsUpdate = true;
    },
  };
}
export function flags(scene, land) {
  const pole = new T.CylinderGeometry(0.028, 0.035, 3.7, 7).translate(0, 1.65, 0),
    metal = new T.MeshLambertMaterial({ color: 0xf2efe8 });
  const made = Object.entries(kinds).map(([id, kind]) => {
    const group = new T.Group(),
      cloth = new T.PlaneGeometry(1.6, 0.8, 12, 1).translate(0.8, 0, 0),
      note = label(kind);
    const flag = new T.Mesh(
      cloth,
      new T.MeshLambertMaterial({
        color: kind.colour,
        side: T.DoubleSide,
        emissive: kind.colour,
        emissiveIntensity: 0.45,
      }),
    );
    const board = new T.Mesh(new T.PlaneGeometry(0.92, 0.48), new T.MeshBasicMaterial({ map: note.picture }));
    board.position.z = 0.05;
    const stick = new T.Mesh(pole, metal);
    group.add(stick, flag, board);
    group.visible = false;
    group.name = id + ' flag';
    scene.add(group);
    return {
      id,
      group,
      flag,
      board,
      stick,
      note,
      cloth,
      rest: cloth.attributes.position.array.slice(),
      at: null,
    };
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
      const away = spot && hypot(c.x - spot.x, c.s - spot.s) > CLEAR;
      f.group.visible = !!away;
      if (!away) continue;
      const low = f === mine && together;
      f.stick.visible = !low;
      f.flag.position.y = low ? 2.25 : 3.08;
      f.board.position.y = low ? 0.85 : 1.4;
      f.flag.rotation.y = 0.3 + 0.14 * sin(t * 0.9);
      const p = f.cloth.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = f.rest[3 * i];
        p.setZ(i, 0.09 * u * sin(6 * u - 6.5 * t));
      }
      p.needsUpdate = true;
    }
  };
}
