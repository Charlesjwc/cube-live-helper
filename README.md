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

If `npm start` stops with "Found another Vite dev process" or "Port 5173 is already in use", the
app (or another program) already runs at that address. Use the window that is open, or press
`Ctrl+C` in the terminal that runs it and run `npm start` again. The app always uses this one
address, because the browser keeps your solves per address.

## Use the timer

1. `npm start`. The timer page opens with a scramble at the top.
2. Hold space: the digits turn red, then green once you have held long enough. Let go to start
   the timer. Press space to stop it. Esc cancels a solve (nothing is saved). **New scramble**
   gives another scramble.
3. Tick **Inspection (15 s)** for a WCA-style countdown: tap space to start it, then hold and let
   go to start the solve. Starting after 15 s gives +2, after 17 s DNF.
4. Every solve appears in the history on the right, with best, ao5 and ao12. Click a solve to see
   its details, change its penalty, copy it as text or delete it. **Expand** opens a full table
   of every solve's cross, F2L, OLL and PLL times with their averages; Esc goes back. Tick **Show
   pairs and OLL steps** there to add a column for each F2L pair and both OLL steps.

   How the average rows work (hover the **?** next to each for the same text):

   - **Mean of last 12:** your newest 12 solves, minus any DNFs, averaged. It can use fewer
     than 12.
   - **Mean of all:** the same, starting from all your solves.
   - DNF solves are left out of every column, the time and the splits. Times include +2s.
   - Each split column counts only the solves that reached that stage, and a skip counts as 0.
   - Moves counts only solves with all four splits.
   - Pairs and OLL steps leave out resynced solves.

5. Solves are kept in this browser on this computer only. Press **Export solves** now and then to
   download them as a file, as a backup. **Import solves** reads such a file back: it adds the
   solves that aren't here yet and never changes the ones that are. A solve you deleted comes
   back if it is in the file.
6. The **Debug page** link opens the connection test page; its **Timer** link comes back.

With the cube connected (**Connect** at the top), solve with white on the bottom and green in
front:

- The splits table fills in as you finish the cross, F2L, OLL and PLL, with the time and move
  count of each stage. "skip" means a stage was already done when the one before it finished.
- Under F2L are Pair 1 to Pair 4, in the order they go in, and under OLL its two steps, Edges and
  Corners. Each counts from the one before it, so the pairs add up to F2L and the steps to OLL.
  Older solves have them too. A resynced solve shows dashes there, because a turn is missing.
- The timer stops by itself on the turn that solves the cube.
- If you stop with space before the cube is solved, WCA rules apply: one face turn away gives
  +2, further gives DNF. This adds to an inspection +2 (+2 and +2 make +4).
- Each solve keeps its turns and splits. "Resynced" on a solve means a turn was missed and the
  splits may be off.

## Use the helper

With the cube connected, the Helper panel under the timer shows what to do next, during a solve
or without the timer. The **Helper** switch at the top hides or shows it.

1. **Cross.** Hold the cube white down, green in front. The panel shows the shortest white cross
   from the cube as it is, and updates after every turn.
2. **F2L.** The panel shows the pair that takes the fewest turns, with a picture of its case.
   - Hold the cube yellow up, with the color after **Front** facing you. If it says ", then U"
     (or U2, U'), make that turn first. Then do the algorithm.
   - **Other pairs** lists the rest. You can do one of those instead: the panel switches to it.
   - When every pair left has a piece in another pair's slot, the panel says "take a piece out"
     and shows a short insert that does it. After it, a pair has an algorithm again.
3. **Last layer** (OLL edges, OLL corners, PLL). The panel names the case, with the color to hold
   in front and any U turn to make first.
   - The algorithm shows your progress: done turns turn grey and the next one is underlined.
   - After a wrong turn, it shows the turns that undo it.
   - If you are doing another case's algorithm, it says which one, and how to undo it.
   - At the end it shows the last U turn, if one is needed.

**"Off the algorithm"** means you went too far from the algorithm for the helper to follow. Go
on your own way: it picks up again when the pair is in, or for the last layer when F2L is solved
again. Or stop turning for 5 seconds, and it starts over from the cube as it is.

After a solve, click it in the history to look back:

- **Cross:** your cross next to the shortest one.
- **F2L:** each pair in the order it went in, with its case, the standard algorithm and your own
  moves, both counted. It also says whether another pair was shorter to insert at that point.
  Click a pair to see its picture.
- **OLL and PLL:** each case, with your wrong turns and whether you did it your own way.

## Test with your cube

The debug page (the **Debug page** link on the timer page, or http://localhost:5173/#debug)
connects to the cube, lists every turn, shows a 3D cube that follows it, and counts anything that
goes wrong. It stays in the app as a debug page for later versions.

Before the first test:

- In Chrome, open `chrome://flags/#enable-experimental-web-platform-features`, set it to
  **Enabled** and restart Chrome. It helps the library read the cube's MAC address by
  itself.
- If the page asks for the cube's MAC address (six pairs like `AB:12:CD:34:EF:56`): you can find it
  in Windows Bluetooth settings (the cube's device properties), or in a cube app such as
  csTimer's smart cube connect, which shows it. The page remembers it after the first time.

1. `npm start`; Chrome opens the timer page. Click **Debug page**. The cube can be solved or
   scrambled.
2. Press **Connect** and pick your cube in the Bluetooth window. If asked for the MAC, type it.
3. The status turns green and the 3D cube shows the same state as your cube. Turn the cube: each
   turn appears in the list and on the 3D cube.
4. Make about 100 turns (no need to solve). Stop now and then: "matches the cube" should appear.
5. Leave the cube alone until it sleeps (the status turns amber, "Reconnecting…"). Turn it to
   wake it: it should reconnect by itself.
6. Press **Copy report** to copy the counters and log, for example to paste into a bug report.

## Checks

- `npm test` runs the automatic tests.
- `npm run typecheck` checks the TypeScript types.
- `npm run lint` checks the code layout (Prettier); `npm run format` fixes it.
- `npm run test:e2e` runs the automatic browser test with the simulated cube (first time:
  `npx playwright install chromium`). Open http://localhost:5173/?demo to try the simulated
  cube yourself (its Connect uses the simulated cube).

GitHub runs the tests, type check, layout check and a build on every pull request. It does not run
the browser tests (`npm run test:e2e`); run those yourself before review.
