# Cube live helper

A browser app that connects to a Bluetooth smart cube (GAN i Carry 4) and guides a CFOP solve
live. See [docs/PLAN.md](docs/PLAN.md) for the plan.

## Run it

On Windows:

1. Install Node.js LTS from [nodejs.org](https://nodejs.org/) (version 22.12 or newer; 26 LTS
   recommended).
2. Get the repo onto your computer: in GitHub Desktop choose **File > Clone repository**, or run
   `git clone https://github.com/Charlesjwc/cube-live-helper.git`.
3. Open a terminal in the repo folder (in GitHub Desktop: **Repository > Open in Command
   Prompt**).
4. Run `npm install` once.
5. Run `npm start` each time. It opens the app at http://localhost:5173. Use Chrome or Edge,
   because the cube connects over Web Bluetooth. Press `Ctrl+C` in the terminal to stop it.

## Test with your cube

The page connects to the cube, lists every turn, shows a 3D cube that follows it, and counts
anything that goes wrong, so we can compare the two Bluetooth libraries.

Before the first test:

- In Chrome, open `chrome://flags/#enable-experimental-web-platform-features`, set it to
  **Enabled** and restart Chrome. It helps the libraries read the cube's MAC address by
  themselves.
- If the page asks for the cube's MAC address (six pairs like `AB:12:CD:34:EF:56`): you can find it
  in Windows Bluetooth settings (the cube's device properties), or in a cube app such as
  csTimer's smart cube connect, which shows it. The page remembers it after the first time.

Do this once with each library (pick it in the dropdown before connecting):

1. `npm start`; Chrome opens the page. The cube can be solved or scrambled.
2. Press **Connect** and pick your cube in the Bluetooth window. If asked for the MAC, type it.
3. The status turns green and the 3D cube shows the same state as your cube. Turn the cube: each
   turn appears in the list and on the 3D cube.
4. Make about 100 turns (no need to solve). Stop now and then: "matches the cube" should appear.
5. Leave the cube alone until it sleeps (the status turns amber, "Reconnecting…"). Turn it to
   wake it: it should reconnect by itself.
6. Press **Copy report** and paste the report into the thread. Press **Start a new count** before
   the next library.

## Checks

- `npm test` runs the automatic tests.
- `npm run typecheck` checks the TypeScript types.
- `npm run lint` checks the code layout (Prettier); `npm run format` fixes it.
- `npm run test:e2e` runs the automatic browser test with the simulated cube (first time:
  `npx playwright install chromium`). Open http://localhost:5173/?demo to try the simulated
  cube yourself.

GitHub runs these and a build on every pull request.
