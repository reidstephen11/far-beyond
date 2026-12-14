import type { MapDef } from '../sim/world/mapTypes';
import { bendMap as crebMap } from './episodes/firstBend';
import { telegraphMap } from './episodes/telegraphMap';
import { telegraphNorthMap } from './episodes/telegraphNorthMap';
import { tipMap } from './episodes/tipMap';

/** One map per episode, in story order. */
export type MapId = 'creb' | 'telegraph' | 'telegraphNorth' | 'tip';

export interface MapEntry {
  def: MapDef;
  /** One line for menus. */
  blurb: string;
}

export const maps: Record<MapId, MapEntry> = {
  creb: {
    def: crebMap,
    blurb: 'Cross the Daintree and climb Big Red to the linesman’s hut.',
  },
  telegraph: {
    def: telegraphMap,
    blurb:
      'Bramwell Junction to Gunshot Creek on the Old Telegraph Track: short, sandy and cut by steep creeks.',
  },
  telegraphNorth: {
    def: telegraphNorthMap,
    blurb:
      'The Bamaga Road turn-off to Nolans Brook on the northern Old Telegraph Track: deep crossings and a log bridge.',
  },
  tip: {
    def: tipMap,
    blurb:
      'The Jardine ferry to the Tip: a beach and a creek mouth, then a narrow track through the Lockerbie rainforest.',
  },
};

export const mapOrder: readonly MapId[] = ['creb', 'telegraph', 'telegraphNorth', 'tip'];

export function isMapId(x: unknown): x is MapId {
  return typeof x === 'string' && x in maps;
}
