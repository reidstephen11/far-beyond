import type { VehicleId } from './vehicle';

/**
 * Radius of each vehicle's rim at its outer edge (m), measured from the drawn wheel: what a wheel
 * runs on once its tyre has come off. checks/looseTyre.mjs compares them with the models.
 */
export const rimRadius: Record<VehicleId, number> = {
  shortie: 0.217,
  forty: 0.228,
  ute40: 0.228,
  perentie: 0.219,
  camel: 0.219,
  ranger: 0.204,
  rodeo: 0.204,
  triton: 0.221,
  hilux: 0.218,
  unimog: 0.286,
  troopy: 0.228,
  hj60: 0.218,
  mq: 0.224,
  jeep: 0.199,
  willys: 0.213,
  gq: 0.199,
  patrol: 0.204,
  lc79: 0.241,
  sooty80: 0.229,
  rangie: 0.217,
  bronco: 0.197,
  bigbronco: 0.238,
  f150: 0.197,
  prado: 0.238,
  xlt: 0.229,
  xtracab: 0.213,
};
