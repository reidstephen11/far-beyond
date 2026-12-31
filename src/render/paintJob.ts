import * as THREE from 'three';
import type { VehicleId } from '../data/vehicle';
import { bigBroncoColors } from './bigBroncoPaint';
import { broncoColors } from './broncoPaint';
import { f150Colors } from './f150Paint';
import { fj40Colors } from './fj40Paint';
import { gqPaint } from './gqDetails';
import { jeepColors } from './jeepSigns';
import { pradoColors } from './pradoPaint';
import { perentieColors } from './perentiePaint';
import { rangerPaint } from './rangerBody';
import { rangieColors } from './rangiePaint';
import { rodeoPaint } from './rodeoBody';
import { sooty80Colors } from './sooty80Paint';
import { drab, lip, shade } from './willysPaint';
import { willysRim } from './willysWheel';
import { xltColors } from './xltPaint';

/** The colours each body is drawn in that belong to its paint: the main colour, then its shades. */
const coats: Partial<Record<VehicleId, readonly THREE.Color[]>> = {
  shortie: [fj40Colors.paint, fj40Colors.shade, fj40Colors.under],
  perentie: [perentieColors.paint],
  rodeo: [rodeoPaint],
  ranger: [rangerPaint],
  gq: [gqPaint.paint],
  jeep: [jeepColors.red, jeepColors.lip, jeepColors.darkRed],
  sooty80: [sooty80Colors.paint],
  willys: [drab, shade, lip, willysRim.steel, willysRim.shadow, willysRim.edge],
  rangie: [rangieColors.paint],
  bronco: [broncoColors.paint, broncoColors.shade],
  bigbronco: [bigBroncoColors.paint],
  f150: [f150Colors.paint, f150Colors.dark],
  prado: [pradoColors.paint],
  xlt: [xltColors.paint],
};

const light = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** Which vertices of a geometry are painted, with which coat and how much darker than it. */
interface Mask {
  geometry: THREE.BufferGeometry;
  /** Coat number plus one, or 0 for a vertex that isn't painted. */
  coat: Uint8Array;
  share: Float32Array;
}

/**
 * One vehicle's repaint. The body builders read shared colours, so while a body is being drawn
 * those hold markers: negative numbers that no real colour has, and that survive being darkened.
 * `mask` then finds them, and `spray` can put any colour on them without building the body again.
 */
export class PaintJob {
  private readonly shared: readonly THREE.Color[];
  private readonly stock: THREE.Color[];
  private coat: THREE.Color[];
  private readonly masks: Mask[] = [];

  /** `hex` is null for the vehicle's own colour. */
  constructor(id: VehicleId, hex: string | null) {
    this.shared = coats[id] ?? [];
    this.stock = this.shared.map((c) => c.clone());
    this.coat = this.mix(hex);
  }

  /** Each shade keeps its brightness relative to the main colour. */
  private mix(hex: string | null): THREE.Color[] {
    if (!hex) return this.stock;
    const main = new THREE.Color(hex);
    return this.stock.map((c) => main.clone().multiplyScalar(light(c) / light(this.stock[0])));
  }

  private lend<T>(colours: readonly THREE.Color[], draw: () => T): T {
    this.shared.forEach((c, i) => c.copy(colours[i]));
    try {
      return draw();
    } finally {
      this.shared.forEach((c, i) => c.copy(this.stock[i]));
    }
  }

  /** Draw signs and finishes, which need the real colours. */
  inColour<T>(draw: () => T): T {
    return this.lend(this.coat, draw);
  }

  /** Build geometry with its paint marked. Pass the result to `mask`. */
  marked<T>(draw: () => T): T {
    return this.lend(
      this.stock.map((_, i) => new THREE.Color().setRGB(-1, -(i + 2), -1, THREE.LinearSRGBColorSpace)),
      draw,
    );
  }

  /** Find the marked vertices and paint them. */
  mask(geometry: THREE.BufferGeometry): void {
    const colours = geometry.getAttribute('color').array;
    const count = colours.length / 3;
    const mask: Mask = { geometry, coat: new Uint8Array(count), share: new Float32Array(count) };
    for (let i = 0; i < count; i++) {
      const r = colours[i * 3];
      if (r >= 0) continue;
      mask.coat[i] = Math.round(colours[i * 3 + 1] / r) - 1;
      mask.share[i] = -r;
    }
    this.masks.push(mask);
    this.apply(mask);
  }

  private apply({ geometry, coat, share }: Mask): void {
    const attribute = geometry.getAttribute('color');
    const colours = attribute.array;
    for (let i = 0; i < coat.length; i++) {
      if (!coat[i]) continue;
      const c = this.coat[coat[i] - 1];
      colours[i * 3] = c.r * share[i];
      colours[i * 3 + 1] = c.g * share[i];
      colours[i * 3 + 2] = c.b * share[i];
    }
    attribute.needsUpdate = true;
  }

  spray(hex: string | null): void {
    this.coat = this.mix(hex);
    for (const mask of this.masks) this.apply(mask);
  }
}
