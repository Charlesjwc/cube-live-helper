# Tools and code structure

The tools we use and how the code is organized. The methods for the cube itself are in
[CUBE_LOGIC.md](CUBE_LOGIC.md); what we build is in [PLAN.md](PLAN.md). Change a choice here only
with Charles agreeing.

## 1. Tools and libraries

Exact versions are in `package.json`.

| Piece | Choice | What it is and why |
| --- | --- | --- |
| Building | Node.js 22.12 or newer, npm | Runs the build tools on the computer. The app itself runs in the browser |
| Language | TypeScript 7 | JavaScript with types, so mix-ups are caught before the app runs |
| Build tool | Vite 8 | Local web server with instant reload; also packs the app into a few files |
| Screen | React 19 | Builds the screen from components; when data changes, only what changed is redrawn |
| App state | Zustand 5 | Small shared "stores" that components read and the controllers write |
| Bluetooth | smartcube-web-bluetooth 4.1 | See [Bluetooth](#2-bluetooth) |
| Event streams | RxJS 7 | The Bluetooth library reports the cube's events through it, and the simulated cube does the same |
| 3D cube, scrambles | cubing.js | Draws the 3D cube and makes random-state scrambles. MPL-2.0: free to use |
| Fonts | Barlow, Barlow Semi Condensed (`@fontsource/…`) | Text, and algorithms. The font files are packed into the app, so it works without internet. OFL license: free to use |
| Storage | IndexedDB through Dexie 4 | The browser's own database, with an easier API. Settings use localStorage |
| Unit tests | Vitest 5, fake-indexeddb | Tests without a browser or cube; fake-indexeddb stands in for the database |
| Browser tests | Playwright | Clicks through the real page with the simulated cube (`/?demo`) |
| Formatting | Prettier | ESLint is added once `typescript-eslint` supports TypeScript 7 |
| Automatic checks | GitHub Actions | Type check, unit tests, formatting and build on every pull request, not the browser tests |

The app runs locally for now. Web Bluetooth needs HTTPS or localhost.

## 2. Bluetooth

The library talks to the cube through **Web Bluetooth** (Chrome and Edge, not Safari, Firefox or
iPhone), decrypts its messages and gives a stream of events: turns, stickers, battery. We chose
smartcube-web-bluetooth after trying two libraries on the real cube: both worked, but this one is
maintained and supports other brands, which v4.0 needs.

- **It is a ready-built copy** in `vendor/smartcube-web-bluetooth/`, because it is not on npm.
  Never read or edit that folder; it is large, and `src/device/smartcube.ts` is our only use of it.
- **MAC address.** GAN cubes encrypt with a key made from the cube's Bluetooth address, which
  Chrome hides. The library reads it if it can (a Chrome setting helps); otherwise the user types
  it once and we remember it.
- **Simulated cube.** `/?demo` replaces Bluetooth with `src/device/demo.ts`. Tests control it with
  `window.demoCube`; its functions are described at the top of that file.

## 3. Code structure

```
src/
  core/     Cube logic: no React, no Bluetooth, no storage. See CUBE_LOGIC.md for each file
  device/   Bluetooth: connect, remember the cube and its MAC, the simulated cube. Turns the
            library's events into our own types (types.ts)
  data/     Saved solves (solve.ts, db.ts), export and import files, settings
  app/      What drives the screen, without React:
    page.ts               Which page the address asks for: '#' timer, '#history', '#solve-12', '#settings', '#debug'
    theme.ts              The dark or light theme: a small store, and data-theme on <html>
    session.ts            The connection: tracked state, sticker checks, reconnecting. Writes store.ts
    timerController.ts    Keys, the timer, saving a solve. Writes timerStore.ts
    scrambleFollower.ts   Follows the cube while you scramble. Writes timerStore.ts
    beep.ts               The beeps during inspection, made with the browser's Web Audio API
    savedSolves.ts        Changing, deleting, exporting and importing solves; the timer page's settings
    solveRecorder.ts      Records a solve's turns and splits, and with lookRecorder.ts its last-layer cases
    helperController.ts   Runs the cross, F2L and last-layer trackers. Writes helperStore.ts
    solveFacts.ts         Worked out from a saved solve: every try, reviews, small splits, your moves
    solveTries.ts         Every try of a saved solve for the review: its cross, pairs and last-layer cases
    solveText.ts          The words for a saved solve, and the text to copy
    solveReview.ts        The steps the solve page shows. Made in reviewMain.ts (the main steps),
                          reviewPairs.ts and reviewLastLayer.ts
    extraInfo.ts          Its "Extra info": the numbers and every move of the solve
    historyDetails.ts     What an opened row of the History page shows
    f2lText.ts            Words for F2L pairs and stuck pieces
    words.ts              Small text helpers: "8 turns", a capital or small first letter
  ui/       The React components and their styles. App.tsx starts the controllers and shows TopBar and
            the page. SettingsPage and DebugPage are here, the rest is in folders:
    timer/                TimerPage: the scramble and the time. ConnectCard until there is a cube,
                          RecentSolves on the right, ScramblePicture (with CubeNet, the unfolded cube)
    solving/              SolveScreen, instead of it during a solve, inspection (InspectionBand) and
                          Practice: the time, the stages and CurrentStep, which picks CrossView,
                          F2lView or LastLayerView. They fill in the one StepCard
    solves/               HistoryPage and SolvePage: every solve, and one solve
    shared/               AlgLine (every algorithm and scramble, on one line), CubePicture (the cube
                          as you hold it), CubeView (the live 3D cube, with toKPattern.ts),
                          SplitParts (the pairs and OLL steps of a try), SolveFiles (Export and Import),
                          useCubeHere (is there a cube to help with), stickerColors.ts
    styles/               One file per page and shared.css, in the order of index.css. The app's
                          colors are only at the top of shared.css
e2e/        Browser tests, one file per area. demoCube.ts connects and turns the simulated cube
vendor/     The Bluetooth library's built copy
start-windows.bat   Double-click starter: installs when package-lock.json changed, then npm start
```

**The rules:** `core` imports only from `core`; `device` and `data` import only from `core`; `app`
never imports from `ui`. This keeps the cube logic testable by itself and lets us change the
screen or library without touching it.

**On the screen:**

- App colors and sticker colors are separate: an app color never stands for a side of the cube.
- An algorithm or scramble never wraps; it gets smaller. Only the full list of a solve's turns may wrap.
- The timer page and the solve screen don't scroll in a window of 1280×640 or larger.
- An on/off choice is a button that lights up, not a small checkbox.
- The app says "turn", never "move". In the code a move is what `countMoves` counts.

**How a turn flows:** `device` → `session.ts` (updates the state) → the timer controller (with the
recorder) and the helper controller → their stores → React.

## 4. Saved solves

- A solve is saved with its scramble, times, penalty, start stickers, every turn with its time,
  the four splits and the last-layer cases (`src/data/solve.ts` explains each field). Reviews and
  small splits are **worked out from the turns**, so they can improve without losing old solves.
- **Format:** adding a field raises `format`, and older solves must still open. Format 2 added the
  last-layer cases.
- **Import** adds solves that are missing and never changes one that is here. Two solves are the
  same when their start time (`date`) is the same. A file with one bad solve adds nothing, and a
  newer format is refused.
- **One address only:** the browser keeps solves per address, so the app always uses
  `localhost:5173` and stops with an error if that is taken (`strictPort`).

## 5. Running the checks

| Command | What |
| --- | --- |
| `npm test` | Unit tests. One file: `npx vitest run src/core/f2l.test.ts` |
| `npm run typecheck`, `npm run lint` | Types; formatting (`npm run format` fixes it) |
| `npm run test:e2e` | Browser tests, about two minutes. One file: `npm run test:e2e -- e2e/f2l.spec.ts` |

In a cloud session, install with `npm ci` and run the browser tests with
`CHROMIUM_PATH=/opt/pw-browsers/chromium npm run test:e2e`.
