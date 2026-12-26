import type { VehicleId } from './vehicle';

/** A colour to choose in the garage. `id` goes in links, saves and online messages, so keep it. */
export interface PaintColour {
  id: string;
  name: string;
  hex: string;
}

export const paintColours: readonly PaintColour[] = [
  { id: 'white', name: 'White', hex: '#E9E8E1' },
  { id: 'sand', name: 'Sand', hex: '#C2A878' },
  { id: 'yellow', name: 'Yellow', hex: '#DDA51F' },
  { id: 'orange', name: 'Orange', hex: '#CC5A1C' },
  { id: 'red', name: 'Red', hex: '#A81F1D' },
  { id: 'maroon', name: 'Maroon', hex: '#561A22' },
  { id: 'sky', name: 'Sky blue', hex: '#6F9DB8' },
  { id: 'blue', name: 'Blue', hex: '#1F4B8C' },
  { id: 'green', name: 'Green', hex: '#24513A' },
  { id: 'olive', name: 'Olive', hex: '#5B6140' },
  { id: 'silver', name: 'Silver', hex: '#A9AFB3' },
  { id: 'grey', name: 'Grey', hex: '#4B5157' },
  { id: 'black', name: 'Black', hex: '#17191B' },
];

/**
 * The name of each vehicle's own colour, the first choice in the garage. A vehicle that isn't
 * listed can't be repainted: the PPM Triton keeps its business livery.
 */
export const stockPaint: Partial<Record<VehicleId, string>> = {
  shortie: 'Beige',
  perentie: 'Army green',
  rodeo: 'White',
  ranger: 'Silver',
  gq: 'Grey',
  jeep: 'Red',
  sooty80: 'Silver blue',
  willys: 'Olive drab',
  rangie: 'Green',
  bronco: 'Gold',
  bigbronco: 'Burnt orange',
  f150: 'Two-tone blue',
  prado: 'White',
  xlt: 'Metallic grey',
};

/** The chosen colour, or null for the vehicle's own (also for unknown ids and unpaintable vehicles). */
export function paintFor(vehicle: string, id: unknown): PaintColour | null {
  if (!Object.hasOwn(stockPaint, vehicle)) return null;
  return paintColours.find((c) => c.id === id) ?? null;
}
