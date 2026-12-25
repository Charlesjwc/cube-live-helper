# Cube live helper plan

What we build and why, agreed with Charles. The living copy is the
[plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP); keep this file in sync with it.
How it is built is in [TECH.md](TECH.md) and [CUBE_LOGIC.md](CUBE_LOGIC.md).

## Summary

A browser app that connects to a GAN i Carry 4 smart cube, follows every turn live, and guides a
CFOP solve: the shortest white cross, then each F2L pair, then OLL and PLL, each with its case and
algorithm. Every solve is timed with automatic splits, like csTimer. It runs on the user's own
computer. **Version 1.0 is finished; v2.0 is next.**

Charles directs the design and does almost no coding. Claude writes the code and explains the
logic, algorithms, frameworks and APIs while planning.

## Decisions

| Topic | Now | Later |
| --- | --- | --- |
| Method | CFOP: cross, F2L (41 standard cases), 2-look OLL, 1-look PLL | Other methods (v4.0) |
| Main feature | Live solve helper, guided help only | Nicer UI and more help modes (v2.0), algorithm trainer (v3.0) |
| Algorithms | One standard algorithm per case, chosen with Charles | Alternatives and your own (v2.0) |
| Cube | GAN i Carry 4 over Bluetooth | Other smart cubes (v4.0) |
| Platform | Chrome or Edge, run locally for as long as possible | Installable or online version |
| Scramble | Shown for green front, white top; not checked | |
| Solving hold | White down, green front | Other cross colors (v2.0) |
| Saved solves | In the browser on this computer, with export and import | |

## Help modes

All modes record the same data. Only guided help exists today; the rest comes in v2.0.

| Mode | During the solve | After the solve |
| --- | --- | --- |
| Guided | Shows the case and its algorithm; in the last layer also the progress, wrong turns and how to undo them | Summary of the solve |
| Case only | Shows the case name, not the algorithm | Shows where the user went wrong, or that they used the algorithm for a different case |
| No help | Shows nothing but the timer | Full review: each stage, its case, what the user did and the standard algorithm |

## Finished versions

| Version | What it added |
| --- | --- |
| v0.1 | Cube connection, live 3D cube, debug page (kept as a tool) |
| v0.2 | csTimer-style timer, inspection, WCA penalties, splits, saved history |
| v0.3 | Last-layer helper: 10 OLL and 21 PLL cases, progress, wrong turns |
| v0.4 | F2L helper: 41 cases in any slot, with a suggested pair |
| v0.5 | Shortest white cross |
| v1.0 | The whole solve guided: help with stuck pieces, splits per F2L pair and OLL step, review of the cross and F2L, import |

## Next versions

Each version ends with something Charles tries on his cube, and with a
[project cleanup](../CLAUDE.md#regular-cleanup).

### v2.0 Full CFOP helper with a nice UI

- A designed interface for every screen.
- Case only and no help modes, and the after-solve review.
- Choosing alternate algorithms for a case, or adding your own. This includes left-hand (mirrored)
  F2L inserts, which the helper can't follow today.
- Tap-to-start timer: tap space, the timer starts on the next turn and stops when the cube is
  solved.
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
- Mistakes: when a stage is done more than once, show every attempt as a sequence, right and
  wrong ones, for example white cross, F2L, OLL (mistake), F2L, OLL, PLL. Today the repeat counts
  as part of the stage the mistake was in.
- F2L review: "take a piece out" should look like the other F2L algorithms, and show the case
  after the piece is out.
- To decide: moves made during inspection. WCA rules make them a DNF; today they are ignored.
- To consider: when the user's turns match several algorithms, say which ones they may be
  doing (for example Dot and Line start the same), narrowing down as they go.
- To consider: replaying a solve turn by turn in the review.

*Done when:* to be defined before work on v2.0 starts.

### v3.0 Algorithm memorization

An algorithm trainer for learning and drilling cases. Scope to be planned before work starts.

### v4.0 Other methods and other cubes

Other solving methods (for example Roux, full OLL, or one-look last layer) and other smart cubes
(other GAN, MoYu and QiYi models). Kept as one large version for now.

### Not placed yet

- Gyroscope support.
- Putting the app online or packaging it. Hosting can cost money, so the app runs locally for now.
  If other people need to download it, choose between an installable web app (a PWA, installed from
  Chrome) and a desktop app built with Electron. Both keep Web Bluetooth.
