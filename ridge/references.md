# The climb above the Window

The track is fictional. All terrain and stone are made in the game. The references below are for the shape of the ground and the decisions it creates.

- [Glasshouse Mountains photos, Aaron Schubert](https://www.4wdingaustralia.com/travel-queensland/glasshouse-mountains-4wd-tracks/). Look at the downhill photo above the track list. Pale troughs deepen out of step, with ribs of exposed earth and a thin dark seam of rock running across the worn clay. The uphill view shows a shelf breaking through one side of a bowl. Carve the troughs into the road and let the stone disappear under it.
- [4WD 24/7, Glass House Mountains, 2m35](https://www.youtube.com/watch?v=8vZPTkOa1vM&t=155s) and [11m03](https://www.youtube.com/watch?v=8vZPTkOa1vM&t=663s). The crew describes a sloping slab, another step and a tight turn partway up. Put the cross slope before the next lip so the rear wheels still have work to do when the front has to turn.
- [TRED on Morbid Trail, Mt Coramba](https://tredoutdoors.com/blogs/news/tred-trips-coffs-harbour-part-1) and [4WD 24/7 at Coffs, Morbid Trail from 15m31](https://www.youtube.com/watch?v=P1KduEaROmI&t=931s). The sustained series of different challenges matters as much as the individual rock steps. Leave short places to regroup between the long pitches. Keep trees at the edges for recovery.

Steve wants a compulsory climb. Test holding the centre with both diffs locked as well as placing the wheels. The centre should hang up repeatedly. The chosen line must work in both wheelbases without changing their physics. Keep the hut and the view as the reward.

## What to preserve

The whole level still starts at Paperbark Crossing. Append `?start=climb` to the game URL to test Big Red directly. Append `&vehicle=perentie` to change vehicle. Choose **Back to the river** from pause to run the whole route.

Station numbers are metres north on the map. From 209 to 394 the rolling centre of the road covers about 211 m and gains 39.4 m, excluding small irregularities. The 23 rock bands, alternating gutters, short rests and four pitches are compulsory on the drive to the hut.

| Start | Place | What the driver has to read |
| --- | --- | --- |
| 209 | Big Red | The first high end is on the left. The next sharp step runs in from the other bank. |
| 251 | The Tilt | The shelf runs across sloping ground. Leave room for the rear wheels when the road turns. |
| 300 | Split Gully | Uneven holes either side of a raised spine, then a broken slab across the bend. |
| 345 | The Staircase | Steps come in pairs. A good front wheel position can leave the back axle on a lip. |
| 394 | Wire Ridge | The track opens to the hut at 420. Leave the sunlit river visible from the finish camera. |

In `ridge/climb.js`, each row describes the position, angle in plan, high side, height and length of a bed. The road mesh and tyre grip use the same bands. The solid blocks in `ridge/stone.js` feed both the renderer and physics. Only the small chips are decoration. Keep truck tuning unchanged. `ridge/line.mjs` steers the test vehicles. It has no role in live driving.

## Repeatable tests

Run each command with the default FJ40 and again with `RIG=perentie` before the command.

- `npm test` drives from the creek to the finish.
- `CLIMB=1 SPLIT=1 npm test` restarts at each of the five stops and must reach the next stop or the hut.
- `CHECK=1 START=209 UNTIL=252 PROBE=centre,-1.2,1.2,rush,rejoin npm test` checks four failed lines followed by a recovery. The first three use low range, both locks and crawl. The fourth charges the centre in high range. The last reverses off a failed approach, selects a new angle, pulls in the winch and releases it.
- Run the phone checks from the README against the built preview using the climb URL. Include a retry with low range selected.

The driver in the test can complete the climb cleanly. High range with precise placement also cleared the first pitch in testing. There is no artificial gear requirement or failure trigger.
