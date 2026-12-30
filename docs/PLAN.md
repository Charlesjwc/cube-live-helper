# Cube Live Helper plan

What we build and why, agreed with Charles. The living copy is the
[plan doc](https://claude.ai/artifact/4foZFX9CRxFMHteLasmNAP); keep this file in sync with it.
How it is built is in [TECH.md](TECH.md) and [CUBE_LOGIC.md](CUBE_LOGIC.md).

## Summary

A browser app that connects to a GAN i Carry 4 smart cube, follows every turn live, and guides a
CFOP solve: the shortest white cross, then each F2L pair, then OLL and PLL, each with its case and
algorithm. Every solve is timed with automatic splits, like csTimer. It runs on the user's own
computer. **Version 1.0 is finished; v2.0 is being built, in steps v1.1 to v1.6.**

Charles directs the design and does almost no coding. Claude writes the code and explains the
logic, algorithms, frameworks and APIs while planning.

## Decisions

| Topic | Now | Later |
| --- | --- | --- |
| Method | CFOP: cross, F2L (41 standard cases), 2-look OLL, 1-look PLL | 1-look or 2-look OLL and PLL (v1.3), other methods (v4.0) |
| Main feature | Live solve helper, guided help only | Nicer UI (v1.1) and more help modes (v1.4), algorithm trainer (v3.0) |
| Algorithms | One standard algorithm per case, chosen with Charles | Alternates and your own (v1.3) |
| Cube | GAN i Carry 4 over Bluetooth | Other smart cubes (v4.0) |
| Platform | Chrome or Edge, run locally for as long as possible | Installable or online version |
| Scramble | Shown for green front, white top; the timer page shows how the cube should look and says when yours matches | |
| Solving hold | White down, green front | Other cross colors (v1.6) |
| Saved solves | In the browser on this computer, with export and import | |

## Help modes

All modes record the same data. Only guided help exists today; the rest comes in v1.4.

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

The goal is a smooth experience: everything the user needs is on screen when they need it, and the
app understands how they solve. It is built as six smaller versions and a final check. Each one is
designed in detail with Charles before it is coded.

**v1.1 New look**

- Every screen redesigned, as in the
  [mock-ups](https://claude.ai/artifact/Gp7RjTWHHJEkCVdwyZhvCP) Charles agreed to. Dark by default,
  light one click away.
- During a solve only the current step is shown. The hold and the first U turn are hard to miss.
- Algorithms and scrambles always stay on one line; they get smaller instead of wrapping.
- The cube is drawn the way the user holds it, yellow up after the cross.
- Inspection counts up to 17 s. The 8 s and 12 s warnings are big enough to read out of the corner
  of the eye, and nothing is shown after a DNF.
- Splits in two shades: one for the main steps, one for the pairs and OLL steps.
- The time and the scramble fill the window, also when it is small.
- A picture of the cube after the scramble (can be turned off), and "Scrambled correctly" when the
  connected cube matches it. The live cube is under the time, not in the scramble card.
- In the review a stuck pair looks like the other pairs: how to take the piece out, then the case
  that follows.
- History shows only the time, the stages and the date. An arrow at the end of a row opens its pairs, OLL
  steps, cases, turns and scramble. In the solve review, "Extra info" shows every move you made.
- On/off choices are buttons that light up when on, not small checkboxes.
- A button to start the current step over from the cube as it is.
- The "My cube is solved" button (today only on the debug page) on every page. During a solve it
  also stops the timer, and the solve is marked "Resynced".
- The helper is shown during inspection and a solve. A Practice button shows it without the timer.

**v1.2 Timer and mistakes**

- Tap-to-start: tap space, and the next turn starts the timer. With inspection on, the first tap
  starts inspection and the second one arms the timer.
- Turning during inspection is a DNF (WCA rule A3c1). The penalty can still be changed afterwards.
- Settings, both off by default: hide the running time, and beep at 8 s and 12 s.
- A setting that turns the moves of the scramble green as you make them, so you don't lose your place.
- A stage done more than once shows every attempt in order, for example white cross, F2L, OLL
  (mistake), F2L, OLL, PLL. A stage is a mistake when it was started, not finished, and an earlier
  stage had to be redone.
- A PLL skip that only needs a last U turn is a skip: PLL shows "skip, U 0.45". The turn's time still
  counts in the total. Solves saved before are shown this way too.
- Skipped steps are left out of the split averages, so an average says how fast you do that step.
  The split averages may then not add up to the average time.

**v1.3 Algorithms**

- Every case has one algorithm shown first and a list of well-known alternates, including
  left-hand and back-slot F2L inserts. The user picks which one shows first.
- The user can type their own algorithm. It is saved only if it solves the case.
- During a solve the helper follows all of a case's algorithms at once. A turn is wrong only when
  it fits none of them; if it fits an alternate, the helper switches to that one.
- When the turns fit several algorithms, it names them and narrows down.
- Default F2L algorithms without F moves, each chosen by Charles.
- Settings to solve OLL in one look (57 cases) or two, and PLL in one look or two. They start as
  today: 2-look OLL, 1-look PLL. The splits stay cross, F2L, OLL, PLL either way.

**v1.4 Help modes and review**

- Case only and no help modes, with the after-solve review (see [Help modes](#help-modes)).
- Replaying a solve turn by turn.

**v1.5 History and statistics**

- Select solves, with large tick boxes, to see their average and mean. The average leaves out the fastest and slowest value
  of each column separately and needs at least 3 solves; the mean uses every value. A DNF counts as
  the slowest time, and its splits are left out.
- Delete the selected solves, or clear all times. Both ask first; clearing offers an export.
- Compare splits, over the selected solves or the last 12, with typical ones for the same average
  time, highlighting a stage more than 10% slower. The typical splits start from the
  [CubeSkills splits tool](https://www.cubeskills.com/blog/cfop-solve-splits-tool).
- Often failed algorithms, worst first: how often each OLL and PLL case was failed and its average
  time, and how many extra moves each F2L case took. A fail is a wrong turn, going off the
  algorithm, or doing another case's algorithm; using an alternate is not. A case is ranked once it
  has come up 3 times.
- Sorting, filtering, charts, best splits, and cross turns over the shortest.

**v1.6 Any cross color**

- A setting, off by default: suggest the shortest cross over all six colors, and guide the rest of
  the solve in the matching colors.

**Final check**

- More design touches, chosen with Charles once every screen works.
- Organize the Settings page, once most settings exist.
- Try it on a Mac, in windows of all sizes, and on phones. An Android phone can use everything in
  Chrome. An iPhone has no Web Bluetooth, so there it is only a timer without the cube. A phone
  opens the app from this computer over a USB cable, or online if it is online by then.

*Done when:* in 10 solves in a row (4 guided, 3 case only, 3 no help) every case and review is
right, none is marked "Resynced", and the debug page or a reload is never needed. They include a
deliberate OLL or PLL mistake, an alternate, the user's own algorithm and a cross that isn't white.
Afterwards their statistics are right, and nothing on screen annoys Charles enough to change first.
The user's own mistakes don't count against it. If the app gets something wrong, it is fixed and
the 10 solves start again.

### v3.0 Algorithm memorization

An algorithm trainer for learning and drilling cases. Scope to be planned before work starts.

### v4.0 Other methods and other cubes

Other solving methods (for example Roux, one-look last layer, or X-cross) and other smart cubes
(other GAN, MoYu and QiYi models). Kept as one large version for now.

### Not placed yet

- Gyroscope support.
- Putting the app online or packaging it. Hosting can cost money, so the app runs locally for now.
  If other people need to download it, choose between an installable web app (a PWA, installed from
  Chrome) and a desktop app built with Electron. Both keep Web Bluetooth.
