# Cube live helper plan

Canonical plan for the project, agreed with Charles on 2026-12-16. The living copy is the
[plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP); keep this file in sync with it.
Version-by-version scope is planned separately and is not part of this file yet.

## Summary

We are building a browser app that connects to a GAN i Carry 4 smart cube, follows every turn
live, and tells a CFOP solver which case they are on and which algorithm solves it. Version 1
covers OLL and PLL first, then F2L, then the cross. Every solve is also timed with automatic
splits, like csTimer.

Charles directs the design and does almost no coding. Claude writes the code and explains the
logic, algorithms, frameworks and APIs as they come in.

## Decisions

| Topic | Decision for v1 | Later |
| --- | --- | --- |
| Method | CFOP: cross, F2L (41 standard cases), 2-look OLL, 1-look PLL | User picks a method (Roux, beginner, full OLL) |
| Main feature | Live solve helper | Algorithm trainer, other tools |
| Cube | GAN i Carry 4 3x3 (SSL Limited) over Bluetooth | Other GAN, MoYu, QiYi cubes |
| Platform | Web app in Chrome or Edge (desktop and Android) | Desktop app wrapper, other platforms |
| Scramble | App shows a scramble with green front, white top, and does not check it | |
| Solve orientation | White down, green front | Other cross colors |
| Timing | Automatic splits for every solve, like csTimer | |

## How it works

1. **Connect.** The browser's Web Bluetooth API pairs with the cube. An open-source library
   decodes the cube's messages into turns (such as "R'") and the full sticker state. This works
   in Chrome, Edge and Opera, not in Safari, Firefox or on iPhone.
2. **Track the state.** The app keeps its own copy of the cube and applies each turn. The cube
   reports turns by face color (the centers never move), so the state is always right no matter
   how the cube is held.
3. **Find the stage.** After each turn the app checks what is solved: cross, how many F2L pairs,
   whether the top is oriented (OLL), whether the cube is solved (PLL). That gives the current
   stage and the split times.
4. **Recognize the case.** For OLL and PLL, the app reads the top-layer stickers and matches them
   against every case in all four rotations. That gives the case name and the AUF (the U turn
   needed before the algorithm).
5. **Work out how the cube is held.** Turns come in as colors, but algorithms are written as
   R, U, F. During F2L we assume white down; which side faces front is unknown. When the user
   starts an algorithm, the app tests which of the four ways of holding it makes the turns match
   the expected algorithm, and uses that to show notation and AUF from the user's point of view.
6. **Guide and check.** The app compares each turn with the expected algorithm, shows progress,
   and notices wrong turns or an algorithm meant for a different case.

## Help modes and splits

The user picks how much help they get in settings. All three modes record the same data.

| Mode | During the solve | After the solve |
| --- | --- | --- |
| Guided (beginner) | Shows the case and its algorithm, highlights each turn as it is made, warns on a wrong turn and shows how to undo it | Summary of the solve |
| Case only | Shows the case name, not the algorithm | Shows where the user went wrong, or that they used the algorithm for a different case |
| No help | Shows nothing but the timer | Full review: each stage, its case, what the user did and what the standard algorithm was |

Every solve records total time plus splits for cross, each F2L pair, OLL (both looks) and PLL,
along with move counts and the cases seen. Solves are saved in the browser so the user can look
back at them.

## Tech stack

| Piece | Choice | What it is and why |
| --- | --- | --- |
| Language | TypeScript | JavaScript with types, so mistakes in cube logic show up before the app runs |
| Build tool | Vite | Runs the app locally with instant reload and bundles it for the web |
| UI | React | Common library for building screens from small components |
| Bluetooth | [gan-web-bluetooth](https://github.com/afedotov/gan-web-bluetooth) or its multi-brand fork [smartcube-web-bluetooth](https://github.com/poliva/smartcube-web-bluetooth) | Already decode GAN cube messages into turns and sticker state; the fork makes other brands easier later. The one that works more reliably with the i Carry 4 in the connection test is chosen |
| 3D cube and notation | [cubing.js](https://js.cubing.net/cubing/) | Draws a live 3D cube, parses algorithms, generates scrambles |
| Cube logic | Our own code | State tracking, stage detection, case recognition, orientation inference, and later the cross solver. This is the part Charles will want to follow closely |
| Storage | IndexedDB (built into the browser) | Saves solves and settings on the user's computer, no server needed |
| Tests | Vitest | Checks the cube logic automatically, for example that every OLL and PLL case is recognized in all four rotations |
| Code and hosting | GitHub repository; run locally while building; deploy the finished version to a free host that supports private repos (Cloudflare Pages or Netlify) | Web Bluetooth needs HTTPS or localhost, so local runs work with no hosting. GitHub Pages would need a paid plan for a private repo |

## Build order

Each milestone ends with something Charles can try on his cube.

1. **Connection test.** A bare page that connects to the i Carry 4 and shows turns and a live 3D
   cube. This confirms the library works with this exact cube before anything else is built.
2. **Solve tracking and timer.** Scramble display, inspection, solve timer, automatic stage
   detection and splits, saved solve history.
3. **OLL and PLL helper.** Case recognition for 2-look OLL (10 cases) and PLL (21 cases),
   orientation and AUF inference, and the three help modes.
4. **F2L helper.** Recognition of the 41 standard cases in any of the four slots, with the same
   help modes.
5. **Cross helper.** A small search that finds the shortest cross (at most 8 turns) from the
   scrambled state and shows it during inspection.
6. **Later.** Other methods, algorithm trainer, other cubes and platforms.

## Timer, algorithms and setup

- **Timer.** Works like csTimer: hold space, and the timer starts when space is released.
  Inspection time is an optional setting. A later mode: tap space, the timer starts on the next
  turn and stops automatically when the cube is solved.
- **Algorithms.** One standard algorithm per case to start, chosen together with Charles when the
  first version's specifics are planned. Swapping in your own comes later.
- **Repository.** Private GitHub repository Charlesjwc/cube-live-helper. CLAUDE.md in the repo
  points every coding session to this file.
- **Gyroscope.** Not used for now; revisit later.

## Open research

- **Bluetooth library.** Test gan-web-bluetooth and smartcube-web-bluetooth on the i Carry 4
  during the connection test: connection success, dropped or late turns, and reconnecting after
  sleep. Record the results here and pick the more reliable one.
- **Hosting.** Pick the host (Cloudflare Pages or Netlify) when the first version is ready to
  deploy.

## Sources

- [Can I use: Web Bluetooth](https://caniuse.com/web-bluetooth): browser support
- [Flowtimer smart cube timer](https://flowtimer.io/smart-cube-timer): lists the GAN i Carry 4 as
  confirmed over Web Bluetooth
- [gan-web-bluetooth](https://github.com/afedotov/gan-web-bluetooth) and
  [smartcube-web-bluetooth](https://github.com/poliva/smartcube-web-bluetooth): cube Bluetooth
  libraries
- [cubing.js](https://js.cubing.net/cubing/): 3D cube, notation, scrambles
- [About GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages):
  private repos need a paid plan
