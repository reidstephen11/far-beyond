# Glasshouse | working branch glasshouse
Start locally with Node 22 and npm run dev. Open /far-beyond/?track=glasshouse.
Keep Wire Ridge as default. No publishing without Steve's approval.
1. Build seven obstacles, a support loop, six starting slots, a track picker and a lookout.
2. Connect recovery boards, winch selection and convoy progress.
3. Drive solo, test multiplayer and Wire Ridge, inspect views and tune.

Stage 1 saved. The build passed and Chrome rendered the garage route, Wall, Cauldron and lookout. The main drive runs north for 1.47 km plus bends. Seven junctions join it to the eastern support road. The lookout stays driveable. Next connect recovery boards and convoy progress, then test and finish the scenery. The draft drive in glasshouse/verify.mjs reports where a test driver stalls.

Stage 2 saved. npm run build and node checks/glasshouse.mjs passed locally. A second driver saw the boards go down and come back, received a winch pull and stayed separate from Wire Ridge in a room of the same name. B lays the boards, Shift+B reverses placement, G collects, Y chooses a winch target. Tools has the same controls. Solo line checks run with node_modules/.bin/vite-node glasshouse/verify.mjs.

Stage 3 saved. The FJ40, Ranger and Perentie each completed all seven sections in separate driving tests. The Perentie needed a different line on the Washout and Widowmaker. Wire Ridge passed npm test. Added the mountain view, textured ground and water, undergrowth and controller navigation.

Stage 4 saved. Installed on Batocera as a new Ports entry. A second device joined a hosted drive. Tested simulated controller input in Chrome. Physical controllers and a full six-driver run still need a playtest. The public website is unchanged.
