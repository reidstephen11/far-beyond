# Far Beyond Driven · Wire Ridge

[Choose your vehicle](https://reidstephen11.github.io/far-beyond/) · [Start at Big Red](https://reidstephen11.github.io/far-beyond/?start=climb)

Follow the old line from Paperbark Crossing to the hut on Wire Ridge. Select a vehicle and press **Drive**. Use **Change vehicle** from the pause screen to start a new drive. Left and right arrows change the selection and Enter starts the drive.

Direct links skip the title screen. Add `&start=climb` to start that vehicle at Big Red.

- [Toyota Land Cruiser FJ40](https://reidstephen11.github.io/far-beyond/?vehicle=shortie)
- [Land Rover Perentie](https://reidstephen11.github.io/far-beyond/?vehicle=perentie)
- [PPM Mitsubishi Triton](https://reidstephen11.github.io/far-beyond/?vehicle=triton)
- [Holden Rodeo LX](https://reidstephen11.github.io/far-beyond/?vehicle=rodeo)
- [Ford Ranger Wildtrak](https://reidstephen11.github.io/far-beyond/?vehicle=ranger)

The Ranger uses the [Australian Wildtrak V6](https://www.ford.com.au/trucks-and-vans/ranger/wildtrak/) with a custom full-length alloy canopy, rear spare and black wheels. The vehicle previews are in-game views from Big Red. Read the [track references and driving tests](ridge/references.md).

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
- Use `node checks/garage.mjs` to launch each vehicle from the title and return to it through Pause.
- With that preview running, use `npm run test:phone` with Chrome installed. To check WebKit, run `npx playwright install webkit` once and then `WEBKIT=1 npm run test:phone`. Set `URL` to test a published build.

Pushing to main publishes the game through GitHub Pages. Use a separate branch for work in progress.
