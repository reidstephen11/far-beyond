# Far Beyond · Wire Ridge

[Drive the FJ40](https://reidstephen11.github.io/far-beyond/) · [Drive the Perentie](https://reidstephen11.github.io/far-beyond/?vehicle=perentie) · [Drive the PPM Triton](https://reidstephen11.github.io/far-beyond/?vehicle=triton)

Follow the old line from Paperbark Crossing to the hut on Wire Ridge. Take your time reading the water, the mud and the rock steps.

To drive the silver Ford Ranger Wildtrak, use `?vehicle=ranger` or `?vehicle=ranger&start=climb` for Big Red. This touring build uses the [Australian Wildtrak V6](https://www.ford.com.au/trucks-and-vans/ranger/wildtrak/) with a custom alloy canopy, rear spare and black wheels.

To drive the Holden Rodeo LX, add `?vehicle=rodeo` to the local game URL or `?vehicle=rodeo&start=climb` to start at Big Red.

For the PPM Triton, you can also [start at Big Red](https://reidstephen11.github.io/far-beyond/?vehicle=triton&start=climb).

For a shorter test, add `?start=climb` to the game URL to start at Big Red. Read the [track references and driving tests](ridge/references.md).

## Phone

Turn the phone sideways for the widest view. Push the stick up to drive, pull down to brake or reverse and move it sideways to steer. Pause to try separate pedals or switch hands.

Tap **4WD** for low range, crawl and the diff locks. **Tools** opens the equipment menu. **Winch** attaches or releases the cable. **View** changes camera.

On iPhone, open the game in Safari and choose **Share → Add to Home Screen**. On Android, choose **Add to Home screen** in Chrome. First open the game online and let it finish loading so it can save the files for offline play.

## Keyboard

Drive with WASD or the arrow keys. Use L for low range, P for crawl, Z and X for the locks, Space for the handbrake and Q for tools. E attaches or releases the winch. Hold R to pull in or F to pay out. C switches views, V centres the camera and Escape pauses.

## Local development

Use Node 22. Run `npm ci` and `npm run dev`, then open the local address with the path `/far-beyond/`.

- `npm test`, `RIG=perentie npm test`, `RIG=triton npm test`, `RIG=rodeo npm test` and `RIG=ranger npm test` drive the route in each vehicle.
- `npm run build` checks the source and builds the playable site in `dist/`.
- `npm run preview -- --host 127.0.0.1 --port 5240 --strictPort` serves the finished build.
- With that preview running, use `npm run test:phone` with Chrome installed. To check WebKit, run `npx playwright install webkit` once and then `WEBKIT=1 npm run test:phone`. Set `URL` to test a published build.

Pushing to main publishes the game through GitHub Pages. Use a separate branch for work in progress.
