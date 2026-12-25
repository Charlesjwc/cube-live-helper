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

1. **Connect.** The app pairs with the cube over Bluetooth from the browser and receives every
   turn as it happens.
2. **Track the state.** The app keeps its own copy of the cube, so it always knows the position,
   however the cube is held.
3. **Find the stage.** After each turn it checks what is solved: cross, how many F2L pairs, the
   top oriented (OLL), solved (PLL). That gives the current stage and the split times.
4. **Recognize the case.** For OLL and PLL it recognizes the case the way a cuber does, from key
   features such as headlights and blocks, and works out the U turn needed first (AUF).
5. **Work out how the cube is held.** From the user's first turns of an algorithm it works out
   which side faces front, and shows notation and AUF from the user's point of view.
6. **Guide and check.** It compares each turn with the expected algorithm, shows progress, and
   notices wrong turns or an algorithm meant for a different case.

How each step is built, and the tools used, is in [TECH.md](TECH.md).

## Help modes and splits

The user picks how much help they get in settings. All three modes record the same data.
Version 1.0 ships with guided help only; case only, no help and the after-solve review come in
version 2.0.

| Mode | During the solve | After the solve |
| --- | --- | --- |
| Guided (beginner) | Shows the case and its algorithm, highlights each turn as it is made, warns on a wrong turn and shows how to undo it | Summary of the solve |
| Case only | Shows the case name, not the algorithm | Shows where the user went wrong, or that they used the algorithm for a different case |
| No help | Shows nothing but the timer | Full review: each stage, its case, what the user did and what the standard algorithm was |

By version 1.0, every solve records total time plus splits for cross, each F2L pair, OLL (both
looks) and PLL, along with move counts and the cases seen. The per-pair and per-look splits are
worked out from the saved turns. Solves are saved in the browser so the user can look back at
them.

## Versions

Agreed with Charles on 2026-12-16; expected to change as we go. The 0.x versions are steps
towards 1.0, and each ends with something Charles can try on his cube. Everything runs locally.

### v0.1 Connection test (done)

A bare page that connects to the i Carry 4, lists each turn as it happens and shows a live 3D
cube. Both Bluetooth libraries are tried and the more reliable one is kept. The page stays in the
app afterwards as a debug tool for later versions.

*Done when:* Charles connects in Chrome, makes about 100 turns with none dropped, the 3D cube
matches the real cube, and it reconnects after the cube goes to sleep.

### v0.2 Timer and splits (done)

Scramble display, hold-space timer, optional inspection, automatic stage detection (white cross,
F2L, OLL, PLL) and saved solve history. Penalties follow WCA rules and add up: two +2s make +4,
and a DNF beats any +2s. Version 0.2 records four splits (cross, F2L, OLL, PLL); separate splits
for each F2L pair and for the two OLL steps are the v1.0 target.

*Done when:* Charles does 10 real solves and every one is saved with correct splits.

### v0.3 Last-layer helper (done)

Recognizes the 10 two-look OLL cases and the 21 PLL cases, works out how the cube is held and the
AUF, shows the algorithm, highlights each turn and warns on a wrong turn (guided help). The
default algorithms were picked together with Charles (the list is in the app). After going off
the algorithm, a 5-second pause makes the helper start over from the cube as it is, going back
to F2L if needed (agreed 2026-12-19).

*Done when:* automated tests recognize every case in all four rotations, and in Charles's solves
the app names the right case and follows his turns.

### v0.4 F2L helper (done)

Recognizes the 41 standard F2L cases for every unsolved pair, in any of the four slots, with
guided help. Agreed with Charles on 2026-12-18:

- Every algorithm is for the front-right slot; the helper says which color to hold in front, and
  the U turn to make first.
- All unsolved pairs are shown. The one that needs the fewest turns is suggested, and the helper
  follows whichever pair the user starts.
- Unlike the last layer, it shows no progress and no undo turns: the algorithm stays on screen
  until the pair is in, or until the user is more than 5 turns off it. Then the helper waits
  until a pair is solved, a stuck piece is taken out, the user starts over, or the user stops
  turning for 5 seconds; then it starts over from the cube as it is, waiting for the cross if it
  is broken (agreed 2026-12-19).
- A piece stuck in another pair's slot is named, with no algorithm (v1.0 adds an insert that takes
  it out when no pair has an algorithm). Left-hand (mirrored) inserts are not followed; they come with
  alternate algorithms in v2.0.
- The default algorithms are the solvethecube.com set (the list is in the app). F2L cases are not
  saved with the solve; instead the solve details work out each pair's case, the standard
  algorithm and the user's turns from the saved turns (agreed 2026-12-19).

*Done when:* automated tests recognize every case in every slot, and in Charles's solves the app
names the right case for each pair.

### v0.5 Cross helper (done)

Finds the shortest white cross (8 turns or fewer) from the scrambled cube and shows it during
inspection. Agreed with Charles on 2026-12-19:

- A half turn counts as one turn. When several crosses are equally short, the one with the
  fewest B turns, then the fewest F turns, is shown, written for the solving hold (white down,
  green front).
- It is worked out from the real cube, not the scramble text, and shows in the Helper panel
  whenever the cross is not done: as soon as you stop scrambling, during inspection, and while
  you build the cross. After each turn it shows the shortest cross from the cube as it is (the
  rest of the same cross when you follow it). No progress, undo turns or "off" state.
- The solve details show the shortest cross next to your own cross and their turn counts,
  worked out from the saved turns (nothing new is saved).
- White only; other cross colors come in v2.0.

*Done when:* the suggested cross is never longer than a known optimal cross in tests, and it
shows up quickly enough to use during inspection.

### v1.0 Full CFOP helper (bare-bones) (done)

The whole CFOP solve guided from cross to PLL, with the timer and splits, guided help only.
Polish and bug fixes from Charles's solves. Runs locally. Agreed with Charles on 2026-12-24:

- When every unsolved F2L pair is stuck, the helper shows a short insert that takes a piece out:
  the one that leads to the next pair in the fewest turns.
- Splits for each F2L pair (in the order they go in) and for the two OLL steps, live, in the solve
  details, and as optional columns with averages in the expanded history. They are worked out from
  the saved turns, so older solves have them too.
- Exported solves can be imported again. Import only adds solves that are missing.
- If a turn is lost in the middle of an algorithm, the helper starts over from the cube as it is.
  Keeping the place in the algorithm is added only if the final check shows it is needed.

*Done when:* Charles does 10 guided solves in a row where every case shown is right and no solve
is marked "Resynced". His own mistakes don't count against it.

### v2.0 Full CFOP helper with a nice UI

- A designed interface, plus extras, including a cleanup of the v0.1 to v0.3 screens.
- Case only and no help modes, and the after-solve review.
- Choosing alternate algorithms for a case, or adding your own.
- Tap-to-start timer that stops when the cube is solved.
- Solve history and statistics views.
- Inspection: make the 8 s and 12 s warnings bigger, so they can be read out of the corner of
  the eye; during the +2 window (15 to 17 s) keep counting instead of hiding the count; show
  nothing after a DNF.
- F2L: make the hold and U-turn instructions (which color in front, the U turn to make first)
  much easier to notice; they are easy to miss today.
- A button to abort the current algorithm, so the helper starts over from the cube as it is
  without waiting for the user to go off the algorithm or pause.
- The "My cube is solved" button (today only on the debug page) on the timer page too, to fix the
  app's cube state when it is out of step with the real cube.
- Cross in any color (color neutral): suggest the shortest cross over all six colors.
- To consider: when the user's turns match several algorithms, say which ones they may be
  doing (for example Dot and Line start the same), narrowing down as they go.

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

- **Packaging.** Run the app locally for as long as possible, since hosting can cost money. If it
  later needs to be downloaded and run offline by other people, choose between an installable web
  app (a PWA, installed from Chrome) and a desktop app built with Electron. Both keep Web Bluetooth.

## Sources

Tech sources are listed in [TECH.md](TECH.md).
