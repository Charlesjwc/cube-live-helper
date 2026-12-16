# Cube live helper plan

Canonical plan for the project, agreed with Charles on 2026-12-16. The living copy is the
[plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP); keep this file in sync with it.
The version plan is under [Versions](#versions).

## Summary

We are building a browser app that connects to a GAN i Carry 4 smart cube, follows every turn
live, and tells a CFOP solver which case they are on and which algorithm solves it. Version 1.0
is a bare-bones full CFOP helper with guided help only, built in small steps: OLL and PLL
first, then F2L, then the cross. Every solve is also timed with automatic splits, like csTimer.
The app runs on the user's own computer; it is not put online for now.

Charles directs the design and does almost no coding. Claude writes the code and explains the
logic, algorithms, frameworks and APIs as they come in.

## Decisions

| Topic | Decision for v1 | Later |
| --- | --- | --- |
| Method | CFOP: cross, F2L (41 standard cases), 2-look OLL, 1-look PLL | User picks a method (Roux, beginner, full OLL) |
| Main feature | Live solve helper | Nicer UI and extra help modes (v2.0), algorithm trainer (v3.0) |
| Cube | GAN i Carry 4 3x3 (SSL Limited) over Bluetooth | Other GAN, MoYu, QiYi cubes |
| Platform | Web app in Chrome or Edge, run locally on the user's computer | Installable or online version, other platforms |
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
Version 1.0 ships with guided help only; case only, no help and the after-solve review come in
version 2.0.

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
| Code and hosting | GitHub repository; the app runs locally on the user's computer. If it ever goes online, a free host that supports private repos (Cloudflare Pages or Netlify) | Web Bluetooth needs HTTPS or localhost, so local runs work with no hosting. GitHub Pages would need a paid plan for a private repo |

## Versions

Agreed with Charles on 2026-12-16; expected to change as we go. The 0.x versions are steps
towards 1.0, and each ends with something Charles can try on his cube. Everything runs locally.

### v0.1 Connection test

A bare page that connects to the i Carry 4, lists each turn as it happens and shows a live 3D
cube. Both Bluetooth libraries are tried and the more reliable one is kept.

*Done when:* Charles connects in Chrome, makes about 100 turns with none dropped, the 3D cube
matches the real cube, and it reconnects after the cube goes to sleep.

### v0.2 Timer and splits

Scramble display, hold-space timer, optional inspection, automatic stage detection (cross, each
F2L pair, OLL, PLL) and saved solve history.

*Done when:* Charles does 10 real solves and every one is saved with correct splits.

### v0.3 Last-layer helper

Recognizes the 10 two-look OLL cases and the 21 PLL cases, works out how the cube is held and the
AUF, shows the algorithm, highlights each turn and warns on a wrong turn (guided help). The
default algorithms are picked together at the start of this version.

*Done when:* automated tests recognize every case in all four rotations, and in Charles's solves
the app names the right case and follows his turns.

### v0.4 F2L helper

Recognizes the 41 standard F2L cases in any of the four slots, with guided help.

*Done when:* automated tests recognize every case in every slot, and in Charles's solves the app
names the right case for each pair.

### v0.5 Cross helper

Finds the shortest cross (8 turns or fewer) from the scrambled cube and shows it during
inspection.

*Done when:* the suggested cross is never longer than a known optimal cross in tests, and it
shows up quickly enough to use during inspection.

### v1.0 Full CFOP helper (bare-bones)

The whole CFOP solve guided from cross to PLL, with the timer and splits, guided help only.
Polish and bug fixes from Charles's solves. Runs locally.

*Done when:* Charles can do a full solve with guidance at every stage, and a run of solves
finishes without wrong cases or lost turns.

### v2.0 Full CFOP helper with a nice UI

- A designed interface, plus extras.
- Case only and no help modes, and the after-solve review.
- Choosing alternate algorithms for a case, or adding your own.
- Tap-to-start timer that stops when the cube is solved.
- Solve history and statistics views.

*Done when:* to be defined before work on v2.0 starts.

### v3.0 Algorithm memorization

An algorithm trainer for learning and drilling cases. Scope to be planned before work starts.

### v4.0 Other methods and other cubes

Other solving methods and strategies (for example Roux, full OLL, or one-look last layer) and
other smart cubes (other GAN, MoYu and QiYi models). Kept as one large version for now.

### Not placed yet

- Gyroscope support.
- Putting the app online or packaging it for download (see [Open research](#open-research)).

## Timer, algorithms and setup

- **Timer.** Works like csTimer: hold space, and the timer starts when space is released.
  Inspection time is an optional setting. A later mode (v2.0): tap space, the timer starts on the
  next turn and stops automatically when the cube is solved.
- **Algorithms.** One standard algorithm per case to start, chosen together with Charles at the
  start of v0.3. Choosing alternate algorithms or adding your own comes in v2.0.
- **Repository.** Private GitHub repository Charlesjwc/cube-live-helper. CLAUDE.md in the repo
  points every coding session to this file.
- **Gyroscope.** Not used for now; revisit later.

## Open research

- **Bluetooth library.** Test gan-web-bluetooth and smartcube-web-bluetooth on the i Carry 4
  during the connection test: connection success, dropped or late turns, and reconnecting after
  sleep. Record the results here and pick the more reliable one.
- **Packaging.** Run the app locally for as long as possible, since hosting can cost money. If it
  later needs to be downloaded and run offline by other people, choose between an installable web
  app (a PWA, installed from Chrome) and a desktop app built with Electron. Both keep Web Bluetooth.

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
