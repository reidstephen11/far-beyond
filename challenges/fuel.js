// On fumes, in litres above idle. Estimates and measurement notes in FUEL.md.
// First number is out, second is back. The outward Glasshouse run has one
// tank because the driver can choose any fork after setting off.
const fj40 = {
  wire: [0.37, 0.2],
  glass: [0.4, 0.2, 0.22, 0.3], // back from West Bluff, The Saddle, Fern Hollow
  coffs: [0.43, 0.17],
  fraser: [0.65, 0.65],
  tas: [0.82, 0.86],
  cape: [0.57, 0.57],
  smoko: [0.43, 0.26], // an estimate, not driven yet
  cruiser: [0.62, 0.4], // an estimate, not driven yet
  flinders: [0.8], // an estimate for any five flags and back
  kimberley: [0.7], // an estimate for any three places and Range Camp
  buckleys: [1.1], // not used: On fumes isn’t run there
  salt: [1.1], // an estimate for any three places and Far Camp
  'moab-hells-gate': [0.11, 0.04],
  'moab-escalator': [0.07, 0.035],
};

const relativeUse = {
  shortie: 1,
  perentie: 0.5,
  triton: 0.55,
  rodeo: 0.46,
  ranger: 0.73,
  gq: 1.04,
  jeep: 0.71,
  sooty80: 0.97,
  willys: 0.81,
  rangie: 1.19,
  bronco: 1.17,
  bigbronco: 1.86,
  f150: 1.43,
  prado: 0.9,
  xlt: 0.85,
};

export function fuelAllowances(route, trip) {
  const litres = fj40[route][trip ? 1 + trip.branch : 0];
  const scale = route.startsWith('moab-') ? 1000 : 100;
  return Object.fromEntries(
    Object.entries(relativeUse).map(([id, factor]) => [id, Math.round(litres * factor * scale) / scale]),
  );
}
