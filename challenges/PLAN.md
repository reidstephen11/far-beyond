# Episode 1 challenges · Wire Ridge

**Status: stages 1–4 live on the published game, 15 Dec 2026. Stages 4–5 proposed. Steve: publish each stage as soon as it passes its tests.**

Episode 1 is route 01 in the garage: Paperbark Crossing to the hut on Wire Ridge. Station numbers are metres north (see `ridge/references.md`). Splits: Big Red 209, The Tilt 251, Split Gully 300, The Staircase 345, Wire Ridge 394, hut 420.

## Rules for every challenge

- Start at the river, never `?start=climb`. Any of the five trucks unless the challenge says otherwise.
- The clock starts on first throttle and stops at the hut clearing.
- Any restart or reset (Back to the river, righting a rolled truck) ends a scored run.
- Damage stays on Mild, as it is now (`crossing/simulation.js:348`).
- Breakdowns are set at the start, on the same wheel or axle, for everyone. No random failures in scored runs. Random breakdowns can come later for free driving.
- Bests are kept on the device, per challenge and per truck. The shared leaderboard comes later.
- Direct links work like trucks do: `?challenge=hutrun&vehicle=perentie`.
- **Prove it before it ships.** The test driver must finish each challenge in at least the FJ40 and the Perentie (ideally all five). If it can't, soften the challenge or drop it.

## Core runs

| Challenge | Rule | Score | Build |
| --- | --- | --- | --- |
| Hut run (speed run) | River to hut | Time, with splits at each named section | Small |
| Clean sheet (least damage) | River to hut | Fewest damage hits: cut tyres, bent corners, chassis knocks. Time breaks ties | Small. Count the events `updateDamage` already returns |
| On fumes (least fuel) | Start on a small ration | Fuel left at the hut. **Count only fuel burnt above idle**, so taking time to pick a line isn't penalised | Small. Set the ration from the test driver's use plus a margin |

## Restriction runs

| Challenge | Rule | Score | Build |
| --- | --- | --- | --- |
| Open diffs | Lock buttons switched off | Finish, then time | Built with the winching test driver: FJ40, PPM Triton, Rodeo and Wildtrak. Not the Perentie, which stops on The Staircase |
| Bare hands | No winch | Finish, then time | Small |
| High range only | No low range | Finish, then time | FJ40, PPM Triton, Rodeo and Wildtrak (the FJ40 and Rodeo need the winch). Not the Perentie: 10 m past The Elbow the ends of its bull bar catch a rock and it rolls |

## Breakdown runs

| Breakdown | What's broken | How it drives | Where in the code | Build |
| --- | --- | --- | --- | --- |
| Broken CV (front left) | Left front wheel gets no drive | The open front diff sends drive to the broken side, so the truck is **rear-wheel drive**. Lock the front and the right front drives too: **3WD** | Drive capacity of wheel 0 to zero where the axles are combined, `src/sim/vehicle/vehicle.ts:795`. Drive only: braking and steering unchanged | Built: all five (FJ40, Perentie and Rodeo may need the winch). The Perentie from 16 Dec 2026, once its bull bar was fixed |
| Snapped rear tailshaft | Rear axle gets no drive | Front-wheel drive only. The rear locker does nothing | Rear axle capacity to zero at the same place | **Dropped (15 Dec 2026):** without the winch the test driver stops 10 m past The Elbow in every truck; with it, only the Rodeo gets to the hut |
| Dead alternator | The winch runs off a battery that doesn't recharge | A few pulls, so you choose where to use them | New battery charge, drained while the winch pulls (`src/sim/tools/winch.ts`). New gauge. The winch stops when the battery is flat | Medium |
| Slow leak, no spare | One tyre starts with a puncture and keeps losing air | Reach the hut before it's on the rim | Start with `tyreFault` set to puncture (`src/sim/vehicle/condition.ts`). This game has no repair, so none is needed | Small |
| Failing thermo fan | The engine heats faster | You have to stop on the climb to cool. Boiling the engine damages it and ends the run | Increase the heat gain in `updateEngineHeat` (`src/sim/vehicle/damage.ts:164`). The temperature gauge is already in the HUD | Small |

Score for every breakdown run: finish, then time.

## Later

| Idea | Note | Build |
| --- | --- | --- |
| Down the ridge | Start at the hut and drive down to the river. Time and damage | Medium: a new start point and downhill testing |
| Leave no one behind | Online room: every truck reaches the hut. Score is the time the last truck arrives | Small to medium: online play and truck-to-truck winching already work |
| Five stamps | Reach the hut in all five trucks | Small: the logbook already has the truck stamps |
| Shared leaderboard | Best scores kept on the Cloudflare relay | Medium. **Times come from each player's browser, so a handy player could fake one.** Fine for family and friends, not for strangers |
| Trailer | Tow the box trailer across Paperbark Crossing to the foot of Big Red | Large: the trailer code (`src/sim/trailer.ts`, `trailerWater.ts`) is in the shared engine but not in this game. A 13-inch trailer with no brakes may not climb The Staircase at all |
| Bad day | Two breakdowns at once, e.g. broken CV and dead alternator | Small once both exist |

## Build stages

Work on a branch named `challenges`, never in `ridge/` files another session is editing. Each stage ends with a commit on that branch and a line under Progress, so a fresh session can start from the last finished stage. Merge to main (which publishes) only after a stage passes its tests.

1. **Picker, clock and bests.** Challenge choice in the garage logbook, the `?challenge=` link, a clock with splits, and best scores on the device. Ships the Hut run.
2. **Counters.** Clean sheet and On fumes.
3. **Restrictions.** Open diffs, Bare hands and High range only, each proved with the test driver.
4. **Breakdowns.** Broken CV, snapped tailshaft, failing fan and slow leak first (small), then the dead alternator battery (medium). Each proved with the test driver.
5. **Later list**, in the order above.

## Progress

- 15 Dec 2026: plan written. Nothing built.
- 15 Dec 2026: **stage 1 done** and published to main. Hut run: choose it in the garage (C, R1/RB on a pad, or tap), or link with `?challenge=hutrun`. Clock and splits at the eight stops after the river, a split card against your best, a line on the pause and finish screens, bests per truck kept on the device. A retry from a stop, righting a rollover or getting stuck ends the run; a retry back at the river starts a new one. Hidden on Glasshouse, Tasmania, online rooms and `?start=climb`. Code in `challenges/challenge.js`; checks in `npm run test:challenges` (FJ40 4:51.2, Perentie 4:52.8). Also fixed the HUD run clock showing 0:010.0 at 9.96 s. Checked in the browser: garage on desktop and both phone shapes, split card, pause and finish screens. Not checked: the TV with a real pad, a real phone.
- 15 Dec 2026: **stage 2 done** and published to main (22c0142). Clean sheet (`?challenge=clean`): counts damage hits from `crossing/simulation.js` (now kept as `c.hits`); the same part hit again within 0.5 s is one hit; the overheat warning alone is not a hit, boiling the engine is. Fewest hits wins, time breaks a tie. On fumes (`?challenge=fumes`): each new run starts on a per-truck ration (`rations` in `challenge.js`, about 3.5× the test driver's crawl use: FJ40 1.0, Perentie 0.5, Triton 0.5, Rodeo 0.4, Wildtrak 0.7 L); the run burns only fuel above idle (`c.idleFree`), running dry ends the run, most left wins and time breaks a tie. Split cards compare hits or litres against your best at each stop. The fuel gauge shows tenths under 10 L. Hut run bests from stage 1 still load. `npm run test:challenges` proves both in all five trucks: the test driver finishes with 0 hits and leaves FJ40 0.71, Perentie 0.38, Triton 0.36, Rodeo 0.29, Wildtrak 0.51 L (it must leave 60% of the ration). Wire Ridge and Tasmania drive tests unchanged. Checked in the browser: garage cycles Free drive → Hut run → Clean sheet → On fumes; HUD and pause lines for both. Not checked: a full human drive of either, the TV, a phone. **Rations are a guess at human driving**: the test driver in crawl uses a third; flat out without crawl the Wildtrak used 0.59 of its 0.7 L.
- 15 Dec 2026: **stage 3 done** and published. Bare hands (`?challenge=barehands`, all five trucks) and High range only (`?challenge=highrange`, PPM Triton and Wildtrak; other trucks get a message and free drive). A restricted control refuses with a message (`c.banned` in `operate`, `crossing/simulation.js`). Both score on time like the Hut run. Open diffs dropped: see the table. Test driver results: Bare hands as the Hut run in all five; High range only Triton 4:53.5, Wildtrak 4:44.5. Checked in the browser: the refusals on L and E, the wrong-truck message. Not checked: the TV, a phone.
- 15 Dec 2026: **stage 4 done** and published. Broken CV (`?challenge=cv`, PPM Triton and Wildtrak only: the other three stop on The Staircase or 10 m past The Elbow on three wheels; `brokenDrive` in `src/sim/vehicle/vehicle.ts`). Slow leak (`?challenge=leak`, front right, flat in 15 minutes via `c.leak`; faster leaks stopped the Perentie and Wildtrak once half down; on the rim ends the run). Failing fan (`?challenge=fan`, three times the heat from work via `condition.heatGain`; the test driver's hottest is the Perentie at 0.95 of boiling; boiling ends the run; the run panel says temp normal / running hot / near boiling). Dead alternator (`?challenge=alternator`, winch battery `c.battery` drains while the winch runs, fastest against a full pull, about 40 s of hard pulling; flat stops the winch; the run panel shows the battery). Snapped tailshaft dropped: see the table. All scored on time. A simple winch-when-stuck test driver (as in `tasmania/test.mjs`) did not rescue the CV or Open diffs runs. Proved in all five trucks by `npm run test:challenges` (now about four minutes a truck). Checked in the browser: each run panel and the wrong-truck message. Not checked: a human drive of any breakdown, the TV, a phone.
- 15 Dec 2026: **winching test driver** added to `challenges/verify.mjs` (`drive(t, { winch: true })`, used by runs marked `testWinch`). Stuck for about 1.6 s after the first 14 m, it presses the winch key (the game picks the anchor ahead), winches in, and lets go 2.8 m on, when the cable is all but wound in, or when the pull tips the truck past 45°. Without the tip rule the Perentie was pulled onto its side 10 m past The Elbow; backing off after letting go rolled it; 35° looped, 55° did no better than 45°. With it: Open diffs restored and Broken CV and High range only opened to the FJ40, PPM Triton, Rodeo and Wildtrak. The Perentie still fails all three. Snapped tailshaft stays dropped (Rodeo only). Test driver: Open diffs FJ40 5:42.1 (11 pulls), Triton 6:26.0 (18), Rodeo 5:45.9 (12), Wildtrak 5:30.6 (10); High range only FJ40 5:34.3 (7), Rodeo 5:14.0 (3); Broken CV FJ40 5:18.8 (4), Rodeo 5:03.0 (3), Wildtrak 4:49.5 (1). A run of the checks now takes about six minutes a truck.
- 16 Dec 2026: **why the Perentie fails High range only and Broken CV.** It is not the winch (mount height made no difference) and not top weight (its roll-over margin matches the Triton and Rodeo). 10 m past The Elbow (86 m) the ends of its bull bar catch a rock; driving or winching on with the bar hooked rolls it onto its right wheels. Its bull bar collision box (`src/data/perentie.ts`, the box at cz -2.16) does not match the drawn bar: it reaches 12 cm ahead of the drawn front at bumper height and 20 cm ahead of the hoop, and is a solid slab where the drawn bar is a beam and one tube loop; the drawn beam's ends are wider (±0.985 m against ±0.86). Swapped for three boxes that follow the drawn bar (scratch test only, not committed), the Perentie gets past this spot in Broken CV and Open diffs but still rolls in High range only, where the drawn bar's wide ends catch the same rock. A 10 cm lower centre of mass or a 0.6 m half-width bar also gets it through; neither is faithful to the truck.
- 16 Dec 2026: **Perentie bull bar fixed** (`src/data/perentie.ts`). The one box is now four that follow the drawn brushguard: the beam, the inner part of each swept-back end, and the tube loop. The ends' boxes stop 0.9 m out, 7 cm short of the drawn tips: boxes out to the tips hooked rock ledges beside the front wheels in Split Gully (stalling Slow leak) and 110 m into Glasshouse (stopping West Spur), so the very tips can pass into a rock. Broken CV is open to all five: the Perentie finishes it. High range only stays closed to it (the drawn bar's ends catch the rock past The Elbow), and Open diffs too (it stops on The Staircase). Elsewhere, Perentie before → after: Wire Ridge finishes, 292.8 → 292.4 s; Tasmania finishes with one winch at Breaker Head, 415 → 421 s; the Corkscrew branch unchanged; Glasshouse West Spur still finishes, and Split Rock and Red Gully still stop, now at 202.8 m (199.2 before; the Perentie already failed those two). Not checked: the online winch hook on the front of a Perentie, the TV.
- 16 Dec 2026: **Challenge menu and driving tips** on the local challenges branch. Choose a run directly with a tap, C or R1/RB. The menu shows the rule for each run, marks the current choice and explains restrictions for the selected truck. Pause repeats the starting tip. Broken CV shows rear drive or 3WD as the driver changes the front lock. Checked with the build and `checks/challenges.mjs` against Vite in desktop Chrome, both phone layouts and a simulated pad.
- 16 Dec 2026: All ten challenges passed with the FJ40. Checked all seven trucks from the garage to the track and back. The phone menu also fits at 667 × 375. Free play clears the selected challenge. No release.
- 16 Dec 2026: **All three tracks** on the challenges branch. Every track uses its own stops, start and finish. The timed run shows as Hut run, Lookout run or Lighthouse run. Glasshouse stops at the first lookout in a challenge only. Each lookout has separate bests. Tasmania ends when parked at the posts. No existing Wire Ridge score keys changed. On fumes gives Glasshouse 1.3 times the river allowance and Tasmania three times, rounded up to tenths. Tasmania gets a 25-minute tyre and double heat under load for the longer route. Fast checks in `challenges/courses.mjs` passed across 50 score records for one truck. Set CHALLENGE to a run id for the driving checks in glasshouse/verify.mjs and tasmania/test.mjs.
- 16 Dec 2026: **Drive mode, Vehicle and Track** now open from the main menu in any order. Free play, Challenges and Multiplayer sit under Drive mode. A room code and a link let players join the same track. The truck and challenge carry across track changes. Checked all seven vehicles on phone layouts, the two new finish screens, saved scores, restarts, a simulated pad and two browser players in one local room. Build passed. No live release.
- 16 Dec 2026: **Full driving checks on the two added tracks.** The FJ40 finished all ten on Tasmania and seven at West Bluff. On Glasshouse, the Jeep finished Bare hands (4:58.5) and Broken CV (5:10.7) via Split Rock. The Patrol finished Open diffs (6:41.8) on West Spur. The picker suggests these routes after the FJ40 got stuck on those challenges. Other trucks and forks remain open.
- 16 Dec 2026: Checked all four faults and all three control restrictions before the first input on each track. The tests in `challenges/courses.mjs` also cover the original Jeep fuel allowance and the two Wire Ridge restrictions for the Perentie. Verified all choices fit on each track at 390 × 844, 844 × 390, 667 × 375 and 1280 × 720. The Glasshouse TV test timed out once during loading. A rerun with separate waits for the garage, load screen and camera passed including engine audio and camera moves. Browser tests use simulated touch and controller input.
