import * as THREE from 'three';
import { BodyZone as Z, type VehicleBuilder, VehicleMaterial as M } from './vehicleGeometry';

type Point = [number, number];

/** Block capitals in a box one unit wide and high: the outline, then any holes. */
const capitals: Record<string, Point[][]> = {
  A: [
    [
      [0, 0],
      [0.32, 1],
      [0.68, 1],
      [1, 0],
      [0.7, 0],
      [0.635, 0.22],
      [0.365, 0.22],
      [0.3, 0],
    ],
    [
      [0.425, 0.42],
      [0.575, 0.42],
      [0.5, 0.7],
    ],
  ],
  B: [
    [
      [0, 0],
      [0, 1],
      [0.76, 1],
      [0.94, 0.86],
      [0.94, 0.64],
      [0.83, 0.52],
      [1, 0.4],
      [1, 0.15],
      [0.82, 0],
    ],
    [
      [0.3, 0.2],
      [0.63, 0.2],
      [0.7, 0.26],
      [0.7, 0.35],
      [0.63, 0.41],
      [0.3, 0.41],
    ],
    [
      [0.3, 0.61],
      [0.58, 0.61],
      [0.65, 0.66],
      [0.65, 0.75],
      [0.58, 0.8],
      [0.3, 0.8],
    ],
  ],
  D: [
    [
      [0, 0],
      [0, 1],
      [0.68, 1],
      [1, 0.76],
      [1, 0.24],
      [0.68, 0],
    ],
    [
      [0.3, 0.21],
      [0.57, 0.21],
      [0.7, 0.33],
      [0.7, 0.67],
      [0.57, 0.79],
      [0.3, 0.79],
    ],
  ],
  E: [
    [
      [0, 0],
      [0, 1],
      [0.96, 1],
      [0.96, 0.79],
      [0.3, 0.79],
      [0.3, 0.61],
      [0.86, 0.61],
      [0.86, 0.41],
      [0.3, 0.41],
      [0.3, 0.21],
      [1, 0.21],
      [1, 0],
    ],
  ],
  F: [
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0.79],
      [0.3, 0.79],
      [0.3, 0.59],
      [0.88, 0.59],
      [0.88, 0.38],
      [0.3, 0.38],
      [0.3, 0],
    ],
  ],
  I: [
    [
      [0.33, 0],
      [0.33, 1],
      [0.67, 1],
      [0.67, 0],
    ],
  ],
  N: [
    [
      [0, 0],
      [0, 1],
      [0.3, 1],
      [0.7, 0.46],
      [0.7, 1],
      [1, 1],
      [1, 0],
      [0.7, 0],
      [0.3, 0.54],
      [0.3, 0],
    ],
  ],
  O: [
    [
      [0.28, 0],
      [0, 0.2],
      [0, 0.8],
      [0.28, 1],
      [0.72, 1],
      [1, 0.8],
      [1, 0.2],
      [0.72, 0],
    ],
    [
      [0.4, 0.21],
      [0.6, 0.21],
      [0.7, 0.29],
      [0.7, 0.71],
      [0.6, 0.79],
      [0.4, 0.79],
      [0.3, 0.71],
      [0.3, 0.29],
    ],
  ],
  R: [
    [
      [0, 0],
      [0, 1],
      [0.76, 1],
      [1, 0.84],
      [1, 0.52],
      [0.82, 0.39],
      [1, 0],
      [0.68, 0],
      [0.51, 0.36],
      [0.3, 0.36],
      [0.3, 0],
    ],
    [
      [0.3, 0.56],
      [0.62, 0.56],
      [0.7, 0.62],
      [0.7, 0.74],
      [0.62, 0.8],
      [0.3, 0.8],
    ],
  ],
  V: [
    [
      [0.34, 0],
      [0, 1],
      [0.32, 1],
      [0.5, 0.36],
      [0.68, 1],
      [1, 1],
      [0.66, 0],
    ],
  ],
  Y: [
    [
      [0.35, 0],
      [0.35, 0.4],
      [0, 1],
      [0.34, 1],
      [0.5, 0.67],
      [0.66, 1],
      [1, 1],
      [0.65, 0.4],
      [0.65, 0],
    ],
  ],
};

export interface SidewallBand {
  /** Radius and x of the outer sidewall at the letters' feet, then at their tops. */
  foot: Point;
  top: Point;
  /** Each letter's width, and the distance between letters' centres, halfway up (m). */
  width: number;
  pitch: number;
}

/**
 * Raised letters round a tyre's outer sidewall (the wheel's +x side), tops to the tread. `turn` is
 * where the words are centred, clockwise from the top as you face the wheel. The sidewall has to
 * run straight between `foot` and `top`.
 *
 * They are not in the Rubber material: the tread's spin blur takes its shape and colour from that.
 */
export function sidewallLetters(
  b: VehicleBuilder,
  words: string,
  turn: number,
  { foot, top, width, pitch }: SidewallBand,
  color: THREE.Color,
): void {
  const middle = (foot[0] + top[0]) / 2;
  b.slot = M.Fabric;
  b.tag = Z.Trim;
  Array.from(words).forEach((letter, i) => {
    if (letter === ' ') return;
    const [outline, ...holes] = capitals[letter].map((ring) => ring.map(([x, y]) => new THREE.Vector2(x, y)));
    const shape = new THREE.Shape(outline);
    shape.holes = holes.map((ring) => new THREE.Path(ring));
    // From 2 mm inside the rubber to 3 mm proud of it.
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.005, bevelEnabled: false });
    const p = g.getAttribute('position');
    const centre = turn + ((i - (words.length - 1) / 2) * pitch) / middle;
    for (let k = 0; k < p.count; k++) {
      const rise = p.getY(k),
        r = foot[0] + rise * (top[0] - foot[0]),
        a = centre + ((p.getX(k) - 0.5) * width) / middle;
      p.setXYZ(k, foot[1] + rise * (top[1] - foot[1]) - 0.002 + p.getZ(k), Math.cos(a) * r, -Math.sin(a) * r);
    }
    g.computeVertexNormals();
    b.geometry(g, color);
  });
}
