import type { EpisodeDef } from '../episodes';

/**
 * Episode 4, The Tip: the Jardine ferry landing to the car park at the end of the road
 * (docs/PLAN-tip.md). The trouble is sand and the sea: a beach and a creek mouth to cross,
 * then a narrow rainforest track. The tide that sets the deadline is still to come (stage 1's
 * second update); until then the sea stands at the level the run's conditions roll. History is
 * kept to what the sources in docs/HISTORY.md say.
 */
export const tipEpisode: EpisodeDef = {
  id: 'tip',
  number: 4,
  title: 'The Tip',
  route: 'The Jardine ferry to the Tip',
  mapId: 'tip',
  mission: 'Reach the Tip before dark',
  goal: 'tip-car-park',
  // Early afternoon, fine: no storm on this one.
  startHour: 13.5,
  weather: 'clear',
  deadline: {
    hour: 18.25,
    label: 'Dark at 6:15 pm',
    graceHours: 1,
    graceNote: 'Dark: reach the car park at the end of the road by 7:15 pm',
  },
  clockRate: 7,
  // The same length of route as the northern Telegraph Track, and the same lean load.
  fuelScale: 12,
  loadout: { fuel: 16, jerryCans: 0, spares: 1, plugs: 2 },
  conditions: {
    dry: {
      briefing: 'A small tide today: the sea stays well out, and the creek mouth is shallow over its bar.',
      creekRise: -0.1,
    },
    reopened: {
      briefing: 'An ordinary tide today: the creek mouth is a wade over its bar.',
      creekRise: 0,
    },
    wet: {
      briefing: 'A big tide today: the sea is high up the beach, and the creek mouth is deep over its bar.',
      creekRise: 0.15,
    },
  },
  timedSections: ['beach'],
  briefing: [
    'From the diary, Saturday 29 November 1986: “Over the Jardine on the ferry this morning, the last big river. The top of Australia today, if the car holds together.”',
    'The last stage of the trip: about two kilometres from the Jardine ferry landing to the car park at the end of the road, where the walk to the Tip begins. Up here the trouble is sand and the sea.',
    'The road runs down to the coast and along a beach to a creek mouth: cross it on the sand bar. Behind the dunes is the only camp, then a narrow track through the Lockerbie rainforest to the end of the road.',
    'The load is lean: fuel for a clean run and a little over, no jerry cans, one spare and two tyre plugs. Let the tyres down for the sand.',
  ],
  notes: {
    'ferry-landing': {
      title: 'The Jardine River',
      text: 'A council ferry carries vehicles across the Jardine River. Before there was a ferry, vehicles drove through the river upstream, at the old Telegraph Track crossing: about 100 metres wide and a metre deep over sand. That crossing is now closed.',
    },
    'the-beach': {
      title: 'The beach',
      text: 'On this coast, beaches like the one south of Ussher Point can only be driven near low tide, across the mouths of creeks. Soft sand: keep the tyres down and keep moving.',
    },
    'creek-mouth': {
      title: 'The creek mouth',
      text: 'The creek runs out across the beach to the sea. Its bar is the shallow way over: pale sand under the water. Off the bar the bed is soft and deeper, and the creek pushes a car out towards the sea.',
    },
    'dune-camp': {
      title: 'Behind the dunes',
      text: 'The only camp on this stage: from here on, a failure brings you back to this spot.',
    },
    lockerbie: {
      title: 'The Lockerbie Scrub',
      text: 'A block of vine forest at the northern tip of Cape York, ringed by open savanna. Where the road turns north for the Tip it narrows, the rainforest closes in, and there are a few small creek crossings.',
    },
  },
  wrapUp: [
    'The end of the road. From the car park the Tip is a walk over a rocky headland; at low tide you can come back along Frangipani Beach.',
    'From the diary: “Walked over the rocks to the very end, where the sign is. Nothing north of us but the water and the islands. We made it.”',
  ],
  failures: {
    time: 'Past seven and dark, and still short of the end of the road.',
    fuel: 'Out of fuel, and no jerry cans on board.',
    tyre: 'A tyre is flat and there’s nothing left to fix it with.',
    engine: 'The engine has taken in water and is wrecked.',
    swept: 'The water took the vehicle.',
  },
};
