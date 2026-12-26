/** Realistic damage on all tracks. An intact part starts at 1. */
export const damageTuning = {
  tyre: {
    /**
     * A tyre landing on rock with its corner of the body falling faster than this (m/s)
     * is cut and starts to go down: a drop of about 2.2 m. Crawling up, over and down
     * the trails' rocks stays well below it (at most 3.6 m/s, measured with both vehicles).
     */
    punctureSpeed: 6.5,
    /**
     * Tyres let down: grip times this, and a soft tyre gives over a rock or a hole edge
     * instead of being cut, so landings and hole strikes need this much more to cut it.
     */
    lowPressureGrip: 1.15,
    lowPressureCut: 1.2,
    /**
     * At 12 psi there is a little more grip again, but too little air to keep the rim off the ground:
     * landings and hole strikes cut the tyre sooner than at road pressure. It also rolls heavily on
     * firm ground (rolling resistance times this).
     */
    slackGrip: 0.04,
    slackCut: 0.8,
    slackDrag: 1.8,
    /** Landing harder than this (m/s), about a 3.3 m drop, tears the sidewall instead. */
    sidewallSpeed: 8,
    /** Seconds until flat for each type of tyre failure. */
    deflateSeconds: { puncture: 40, sidewall: 5, rim: 1 },
    /**
     * Spinning a wheel hard on rock wears through the tread: this many seconds of full
     * spin (less spin counts for less) punctures the tyre. It adds up over a drive, so it has to
     * allow for a few hard climbs. Crawling in low range barely spins.
     */
    abrasionSeconds: 30,
    /** Tread slipping over the rock at this speed (m/s) under full load wears at the full rate. */
    abrasionSpeed: 10,
    /** Spin (0..1) below this on rock does no harm. */
    abrasionSpin: 0.45,
    /**
     * A wheel dropping into a pothole or washout pinches the tyre (a puncture) when the
     * strike (the vehicle's speed in m/s times the hole's depth in m, give or take a
     * quarter) is over this. Hit squarely, a 25 cm pothole pinches from 63 km/h and a 30 cm
     * washout from 53; glancing, from 106 and 88.
     */
    strike: 5.5,
    /**
     * A sharp stone can puncture a tyre at any pace, by chance: about this many punctures
     * per kilometre one tyre rolls at 20 km/h on each surface (none on soft ground or the
     * concrete strips). Slower is a little safer (half the chance at a walk), faster a lot
     * worse (twice at 45 km/h).
     */
    sharpRockPerKm: { rock: 0.06, gravel: 0.012, firm: 0.004 },
    /** Let down, a tyre wraps round a sharp rock instead of being pierced: chance times this. */
    sharpRockLowPressure: 0.35,
    /**
     * Let down, a tyre can roll off its rim when the truck slides sideways into something: a rut, a
     * bank or a rock. Cornering alone never does it. On the grippiest ground, salt at 12 psi, a truck
     * turning as hard as it can pulls about 7 m/s², and bumps take it to 8 or so. Past this sideways acceleration (m/s²) the
     * heavier-loaded tyre of each axle (the outside one) may come off...
     */
    rimRollAccel: 11,
    /** ...with this chance per second for each m/s² over it. */
    rimRollPerSecond: 0.3,
    /** At 12 psi it takes a softer blow than that, and happens more readily. */
    slackRollAccel: 9,
    slackRollPerSecond: 0.6,
    /**
     * The tightest circle a truck drives (m). Speed on it sets the most a corner can load a tyre,
     * so a knock from a rock at a crawl doesn't count as a hard corner.
     */
    tightestTurn: 5.5,
    /** How far down a cut tyre goes. */
    floor: 0,
    /** A flat tyre (health 0): its rolling radius drops this much (m), leaving the rim a few centimetres off the ground. */
    flatDrop: 0.12,
    /** ...rising and falling this much (m) once a turn as the folded tyre flaps round, which shakes the car at speed... */
    flatThump: 0.02,
    /** ...it drags: rolling resistance per newton of load... */
    flatDrag: 0.3,
    /** ...its sidewall folds under a sideways load, keeping only 1 − this of its cornering grip... */
    flatSideLoss: 0.6,
    /** ...and a flat front tyre drags the steering towards its side (degrees). */
    flatToeDeg: 1.5,
    /**
     * Driven on, a flat tyre works off its bead after rolling about this far (m) at 11 km/h: half
     * as far again at a crawl, half as far at 36 km/h, and sooner in hard corners.
     */
    unseatMetres: 600,
    /** Once off the bead it flaps about, and comes off the wheel altogether after this far (m). */
    shedMetres: 450,
    /** Off the bead: it thumps this much (m) once a turn, drags this much and grips this share. */
    looseThump: 0.045,
    looseDrag: 0.34,
    looseGrip: 0.85,
    /** The bare rim: its grip, forwards and sideways, against a sound tyre, and its drag. */
    rimGrip: 0.42,
    rimSideGrip: 0.6,
    rimDrag: 0.38,
    /** A narrow steel rim goes this much deeper into soft ground than a tyre. */
    rimSink: 1.35,
    /** A corner drops onto a flat tyre or a rim, and rises on a new tyre, this fast (m/s). */
    dropSpeed: 1.6,
    riseSpeed: 0.3,
  },
  suspension: {
    /** Landing with a corner falling faster than this (m/s), about a 1.6 m drop, bends it. */
    bendSpeed: 5.6,
    /** Health lost per m/s above it. */
    perSpeed: 0.22,
    floor: 0.15,
    /** Hitting a hole harder still (a strike, as for tyres: 25 cm squarely at 55 km/h) bends that corner... */
    strike: 4.8,
    /** ...losing this much health. */
    strikeLoss: 0.15,
    /** A bent front corner pulls the steering towards its side (degrees at health 0). */
    toeDeg: 4,
  },
  engine: {
    /**
     * Engine heat (src/sim/vehicle/damage.ts). Load is the pedal × (a quarter plus three
     * quarters of the rev share), times `lowRangeHeat` in low range, times extra `bogHeat`
     * when the wheels are spinning at high revs with little ground speed. Airflow subtracts
     * `airflowCool` per m/s; water subtracts up to `waterCool` (full at `waterFull` metres
     * at the tyres, plus `submergedCool` if the intake is under). It climbs over
     * `heatSeconds` and cools over `coolSeconds` (faster in water). Bogged in low range
     * warns in about half a minute; the same revs while moving take about a minute; a
     * gentle crawl and high-range driving stay under the warning.
     */
    heatGain: 0.85,
    lowRangeHeat: 1.3,
    airflowCool: 0.035,
    bogHeat: 0.85,
    /** Below this speed (m/s), spinning wheels count as bogged. */
    bogSpeed: 2.5,
    waterCool: 0.9,
    waterFull: 0.5,
    submergedCool: 0.35,
    heatSeconds: 150,
    coolSeconds: 200,
    /** Share of `coolSeconds` dropped when fully wet (0.45 → cooling about twice as fast). */
    waterCoolFactor: 0.45,
    /** Heat stops rising here (the dial's end stop is 1.2). */
    maxHeat: 1.3,
    /** Above full heat the engine loses power, down to this share at `maxHeat`. */
    hotPower: 0.75,
    /** Above full heat the engine loses this much health per second, and warns at `heatWarn`. */
    overheatPerSecond: 0.01,
    heatWarn: 0.85,
    /**
     * A chassis knock harder than this (impulse, N·s) cracks the sump or bends the steering
     * arms. Belly scrapes on the trails and park lines reach about 4400; a 50 km/h crash
     * into a wall about 20000.
     */
    knockImpulse: 8000,
    perImpulse: 0.00004,
    /** A crash: the body's speed changed by more than this in one step (m/s) on the nose. */
    crashSpeed: 6,
    perSpeed: 0.09,
    /** Running upside down starves the engine of oil: health lost per second. */
    invertedPerSecond: 0.06,
    /** Water drawn in through the intake bends a rod: health lost per flooding stall. */
    floodStall: 0.35,
    floor: 0,
  },
  /** Roadside jobs from the tool menu: seconds stopped while you work. */
  /** Pumping all four tyres back up takes a minute: about 4½ minutes on the CREB's clock. */
  repair: { spareSeconds: 15, plugSeconds: 10, refuelSeconds: 12, pumpSeconds: 60 },
  /** Fuel in one jerry can (L). */
  jerryCanLitres: 20,
  /** Below this health a part counts as damaged on the HUD. */
  shown: 0.97,
};
