# Tools and methods

How the cube live helper is built: the tools and libraries we use, and the methods (the cube
logic) we write ourselves. [PLAN.md](PLAN.md) decides *what* we build; this file decides *how*.
Written for Charles: each section says what a thing is and why we chose it, in plain language.

Agreed with Charles on 2026-12-16. Versions are the latest at that date. Change a choice here only
with Charles agreeing.

## 1. Tools and libraries

| Piece | Choice | What it is and why |
| --- | --- | --- |
| Runtime for building | Node.js 22.12 or newer (26 LTS recommended) and npm | Runs the build tools on your computer. Not part of the app itself; the app runs in the browser |
| Language | TypeScript 7 | JavaScript with types. A "type" says what shape data has, for example "a move is a face plus a direction", so mixing things up is caught before the app runs |
| Build tool | Vite 8 | Starts a local web server with instant reload while we work, and packs the app into a few files for hosting |
| UI | React 19 | Builds the screen from small pieces ("components"), such as Timer, CaseCard, CubeView. When data changes, React redraws only what changed |
| App state | Zustand 5 | A tiny shared "store" that holds what the screen needs (connection status, current stage, current case, timer). Components read from it; the cube logic writes to it. Simpler than the alternatives (Redux) for an app this size |
| Bluetooth | [smartcube-web-bluetooth](https://github.com/poliva/smartcube-web-bluetooth) (chosen after the v0.1 test) | See 1.1 |
| 3D cube, notation, scrambles | [cubing.js](https://js.cubing.net/cubing/) 0.66 | Draws the live 3D cube (`<twisty-player>`), parses algorithm text such as `R U R' U'`, and makes random-state scrambles. License MPL-2.0: free to use, we only publish changes to cubing.js itself, which we won't make |
| Storage | IndexedDB through Dexie 4.4 | IndexedDB is a database built into the browser. Dexie makes it easy to use ("save this solve", "give me the last 50 solves"). Data stays on your computer, no server |
| Storage tests | fake-indexeddb 6, dev-only | Pretends to be the browser's database inside the tests, so saving and loading solves is checked automatically. Not part of the app. |
| Tests | Vitest 5 | Runs automatic checks of the cube logic, for example "every OLL case is recognized in all four rotations". Most of the cube logic is tested without a cube or a browser |
| Browser tests | Playwright (`@playwright/test`), dev-only | Opens the real page in a browser and clicks through it automatically, with the simulated cube (`/?demo`) instead of Bluetooth. Used for the connection test page and the timer page (`npm run test:e2e`), run by hand before review; GitHub does not run them. Not part of the app |
| Code and hosting | GitHub repository; the app runs locally on the user's computer. If it ever goes online, a free host that supports private repos (Cloudflare Pages or Netlify) | Web Bluetooth needs HTTPS or localhost, so local runs work with no hosting. GitHub Pages would need a paid plan for a private repo. Packaging (an installable PWA from Chrome, or an Electron desktop app) is decided later |
| Automatic checks | GitHub Actions | Runs the tests, type check, formatting check and build on every pull request, so a change that breaks the cube logic is caught before it is merged. ESLint is added once `typescript-eslint` supports TypeScript 7. Free for this repository's usage |
| Code quality | Prettier now; ESLint later | Prettier formats the code the same way every time. ESLint flags likely bugs; it is added once `typescript-eslint` supports TypeScript 7, and until then TypeScript's strict checks stand in |

### 1.1 Bluetooth library

Both libraries talk to the cube through **Web Bluetooth**, the browser's built-in Bluetooth API
(Chrome, Edge, Opera; not Safari, Firefox or iPhone). They decrypt the cube's messages and give us
a stream of **events**: `MOVE` (a face turned, such as R'), `FACELETS` (the color of all 54
stickers), `BATTERY` and `GYRO`. The stream is an RxJS "Observable": we subscribe to it and a
function of ours runs for every event.

- **smartcube-web-bluetooth** (version 4.1, actively maintained) is a fork of gan-web-bluetooth
  that says it supports *all* GAN 3x3 cubes (protocol generations 1 to 4) plus MoYu, QiYi, GoCube
  and Giiker through one `connectSmartCube()` call. Not on npm: we keep a ready-built copy of
  4.1.0 in `vendor/smartcube-web-bluetooth/` (built from its GitHub source), so installing needs
  no git and no build step.
- **gan-web-bluetooth** (version 3.0.2, last release August 2024) lists named GAN models, not the
  i Carry 4.

**Chosen: smartcube-web-bluetooth** (v0.1 connection test, December 2026). Charles tested both on
the i Carry 4 with the v0.1 page (about 100 turns, sticker checks, sleep and reconnect) and both
worked equally well, so the choice was made on other grounds:

- It is maintained; gan-web-bluetooth has had no release since August 2024.
- It supports other brands (MoYu, QiYi, GoCube, Giiker) through the same call, which v4.0 (other
  cubes) needs.
- It is a fork of gan-web-bluetooth with the same event stream, so it is as easy to work with.
- Its one drawback, not being on npm, is handled by the vendored copy.

gan-web-bluetooth was removed from the app. The library picker on the v0.1 debug page now lists
smartcube-web-bluetooth (plus the simulated cube with `?demo`).

Things to know:
- **MAC address.** GAN cubes encrypt their messages with a key made from the cube's Bluetooth
  address. Chrome hides that address, so the library either reads it from the cube's advertisement
  (this may need a Chrome setting) or asks you to type it once. We store it so you are asked once.
- **Cube clock.** The cube timestamps each move with its own clock, which drifts slightly. csTimer
  fixes this with a straight-line fit between cube time and computer time. The library has such a
  function (`cubeTimestampLinearFit`), but we write our own small version in `src/core/timing.ts`
  (from v0.2): `core` may not import the Bluetooth library, and the library's version breaks on
  turns that have no computer time.

## 2. How the code is organized

```
src/
  core/        Pure cube logic. No React, no Bluetooth. Fully tested.
    cube.ts        Cube state and applying moves
    moves.ts       Frames (how the cube is held) and the algorithm notation reader: wide,
                   slice and rotation moves into center-relative turns
    algorithms.ts  The one algorithm per case (here, not in data/, because core's tests need it)
    stages.ts      Cross / F2L / OLL / PLL detection
    cases.ts       OLL and PLL recognition, AUF and how to hold the cube
    f2l.ts         F2L recognition (the lookup table) and how to hold the cube for a pair
    follow.ts      The path logic shared by both trackers (states along an algorithm)
    tracker.ts     Working out the frame, following an algorithm turn by turn, mistakes
    f2lTracker.ts  Following F2L pairs: the suggestion, which pair you do, going off
    f2lReview.ts   The F2L pairs of a saved solve, worked out from its turns
    cross.ts       The shortest cross: the distance table, the pick, following and review
    timing.ts      Splits and the cube-clock fit
    timer.ts, stats.ts  The timer and averages
  device/      Bluetooth: wraps the library, turns its events into our Move type
  data/        Dexie database, settings, export
  ui/          React components and the Zustand stores
```

The rule: `core` never imports from the other folders. That keeps the cube logic testable on its
own, and lets us replace the Bluetooth library or the screen without touching it.

## 3. Methods: the cube logic

### 3.1 Representing the cube

We store the cube the way cube solvers do, as **pieces** ("cubies") rather than stickers:

- 8 corners: for each corner slot, which corner piece is in it (**CP**, corner permutation) and
  how it is twisted, 0, 1 or 2 (**CO**, corner orientation).
- 12 edges: which edge is in each slot (**EP**) and whether it is flipped, 0 or 1 (**EO**).
- Centers never move relative to each other, so they need no storage.

Each of the 6 face turns is a small table that says "slot A's piece moves to slot B, and its twist
changes by this much". Applying a move is just applying that table. This form makes the questions
we ask easy: "is the white-green edge in its slot and not flipped?" is one comparison.

For display and for checking against the cube, we convert to the 54-sticker form (the `FACELETS`
string `UUUUUUUUURRRRRRRRR...`). Tests compare our results to cubing.js, which has its own
independent cube model, so a mistake in our tables shows up immediately.

### 3.2 Tracking the state from the move stream

1. On connect, ask the cube for its stickers (`REQUEST_FACELETS`) and set our state from them.
2. On every `MOVE` event, apply the move to our state.
3. Turns are reported **relative to the centers**: an R turn is "the face with the red center
   turned", however the cube is held. So our state never depends on how the user holds it.
4. **Safety net:** after each solve, and if anything looks wrong (for example a move counter
   gap), ask for the stickers again and compare. If they differ, take the cube's version and mark
   the solve as "resynced".

A wide turn such as `r` also moves the middle layer and its centers. The cube measures turns
relative to its core, so it reports `r` as the opposite face plus a whole-cube rotation:
`r` arrives as `L`, and from then on the cube is held rotated by `x` from the user's point of
view. This matters for 3.5.

### 3.3 Finding the stage

After each move we check, white on the bottom:

| Stage done | Check |
| --- | --- |
| Cross | The 4 white edges are in their slots and not flipped |
| F2L pair *n* | Cross done, plus the corner and edge of that slot in place and oriented. We count pairs (0 to 4) and remember which slots |
| OLL step 1 (edges) | F2L done, plus the 4 yellow edges not flipped (yellow cross on top) |
| OLL | F2L done, plus all 8 top pieces oriented (top all yellow) |
| PLL / solved | Every piece in place |

The current stage is the first one not done. Pairs can be broken and rebuilt during a solve, so a
split is taken the **first** time a stage is reached; the review notes if it was broken later.

The smaller splits (v1.0) follow the same rule. Pair *n* ends the first time the cross and any *n*
pairs are done together, and the first OLL step ends when F2L is done and the yellow edges are the
right way up. They are not saved: they are worked out from the solve's saved turns and times.

### 3.4 Recognizing the OLL and PLL case

We recognize cases the way a cuber does: by looking for **key features** that are unique to each
case, such as headlights and blocks. Each case gets a short written rule ("one headlights side,
bar on the left"), so the app can also explain *why* it named a case, which helps learning
recognition. The same features tell us where the case sits, which gives the **AUF** ("adjust U
face"), the U turn needed before the algorithm.

**OLL: where the yellow stickers are.** Only yellow matters. We read the 9 top stickers and the
12 side stickers of the top layer, and note which are yellow.

- First look (edges), by the yellow top edges: none = **dot**, two next to each other = **L**,
  two opposite = **line**, all four = skip.
- Second look (corners, yellow cross done), by the yellow top corners:
  - 0 yellow corners: **H** if the side yellows face each other in pairs on two opposite sides,
    otherwise **Pi**.
  - 1 yellow corner: **Sune** or **Antisune**, told apart by which way the side yellows point.
  - 2 yellow corners: next to each other with headlights on the side = **U**, next to each other
    without = **T**, diagonal = **L** (bowtie).
- The AUF is the U turn that puts the feature where the algorithm expects it, for example the
  Sune's one yellow corner at front-left. It is not written by hand: we try the 4 U turns and
  keep the one after which the algorithm reaches its goal, so it is always right for the chosen
  algorithm.

**PLL: headlights, blocks and the odd color out.** We read the 12 side stickers of the top layer:
on each side, left corner, edge, right corner. On each side we note:

- **Headlights:** the two corner stickers are the same color.
- **Block:** a corner and the edge next to it are the same color (on the left or the right).
- **Bar:** all three are the same color (that side is solved).
- **The odd sticker:** within headlights, whether the edge between them is the opposite color or
  a neighboring color.

The number of sides with headlights splits the 21 cases into three groups, then blocks, bars and
the odd sticker's color pick the case:

| Headlights | Cases |
| --- | --- |
| On all 4 sides (corners solved) | H, Z, Ua, Ub |
| On 1 side | Aa, Ab, T, Ja, Jb, Ra, Rb, F, Ga, Gb, Gc, Gd |
| None | E, Na, Nb, V, Y |

For example, T has headlights on one side with an opposite-colored edge between them, and a
block on each of the two neighboring sides, touching the headlights. The full rule for every case
is written in the code next to the case, in this same plain form.

**Checking the rules.** Hand-written rules can have mistakes, so the tests check them against the
algorithms: for every case we apply its algorithm backwards to a solved cube, which gives exactly
the position that algorithm solves. The rules must name that position correctly in all four
U turns, and the algorithm must solve it. 2-look OLL has 3 edge cases plus 7 corner cases; PLL
has 21.

**Big case sets later.** For methods with far more cases, such as one-look last layer (OLL and
PLL in a single algorithm, thousands of cases) or ZBLL (several hundred), writing rules by hand
is not practical. There we **precompute** instead: run every algorithm backwards, store the
resulting top-layer pattern in all four U turns, and look the live pattern up in that table.

### 3.5 Working out how the user holds the cube (the "frame")

Algorithms are written from the user's point of view (R = whatever is on their right), but the
cube reports faces by center color. Yellow is on top during OLL and PLL, so there are only 4 ways
the cube can be held: green, red, blue or orange in front. We call each one a **frame**.

- **Before the user starts:** we know the case from 3.4, so we can say it in colors. If we know
  how they held the cube for their last algorithm, we assume they still do and say "Front: red,
  then U'". Otherwise we name the front color that needs no U turn ("Front: red"); one always
  exists, because turning the whole cube and turning U have the same effect on the last layer.
  The U turns they make before starting are followed live.
- **Once they start turning:** we translate the expected algorithm into center-color turns for
  each of the 4 frames (and an optional AUF turn at the start). The frames whose translation
  matches the turns so far stay in the running; usually one is left after 1 or 2 turns. From then
  on we know their front color, and show notation and AUF from their point of view.
- **Wide, slice and rotation moves** (`r`, `M`, `x`) are handled in the translation: each becomes
  a center-relative face turn plus a change of frame, as in 3.2.

### 3.6 Following the algorithm and spotting mistakes

We compare **states**, not just turn letters, because the same result can come from different
turns: U2 may be done as U U or U' U', and U followed by U' cancels out.

1. When an algorithm starts, we compute the cube state after each of its steps in the chosen
   frame: the **path**.
2. After each turn, we look for the current state on the path. Progress = how far along it is.
3. If the state is not on the path, it is a **wrong turn**. The undo is the inverse of the turns
   made since the last state on the path (for example "you did R, undo with R'"). Once they are
   back on the path, guidance continues. A slice or half turn reported as two turns, in either
   order, is never called wrong. If the undo grows past 8 turns, the helper stops guiding ("off
   the algorithm") and picks up again when F2L is solved, or after 5 seconds without turns,
   when it looks at the cube fresh (going back to the F2L helper if F2L is broken).
4. **Wrong case:** if their turns match the first 3 or more steps of a *different* case's
   algorithm in some frame, we say which case that algorithm is for. Guided mode shows it straight away; case-only
   mode saves it for the review.

### 3.7 Timing and splits

- **Timer:** hold space, release to start (csTimer style), optional 15-second inspection. The
  timer stops on the move that solves the cube, or on space.
- **Penalties:** WCA rules. Inspection over 15 s gives +2, over 17 s DNF. Stopping with space when
  the cube is one face turn from solved gives +2, further gives DNF (the cube tells us exactly). Penalties add up as in WCA: two +2s make +4, and
  DNF beats any +2s.
- **Splits:** each stage-done moment from 3.3 is the timestamp of the move that completed it.
- **Accurate times:** we record each move's time on both the cube clock and the computer clock and
  correct the drift with the straight-line fit from 1.1.
- **Saved per solve:** scramble, all moves with times, split for each stage, cases seen, the
  frame used, mistakes, and the help mode. Everything the review screen shows is computed from
  this, so the review can improve later without losing old solves.

### 3.8 F2L cases (v0.4)

During F2L the cube is held white down, yellow up, so the same 4 frames as in 3.5 apply. A
**pair** is a white corner and the middle-layer edge next to it, named by its two colors.

**Recognition: a lookup table.** The 41 cases are few enough that a table is simpler and safer
than hand-written rules. All 41 algorithms are written for the front-right slot. When the app
starts, for each algorithm and each of the 4 frames, we run it backwards on a solved cube, which
gives exactly the position it solves, and note where that slot's corner and edge are and how they
are turned, after each of the 4 U turns. That gives 149 positions per slot (5 cases with both
pieces in the slot need no U turn; the other 36 come in 4 U turns). Recognizing a pair is then
one lookup, which also gives the U turn to make first and the color to hold in front. The tests
check that every position belongs to exactly one case in every slot, and that every algorithm
keeps the cross and the other three slots.

**Not a case.** If the corner or edge is in another pair's slot, the position is not one of the
41: the helper names that slot and shows no algorithm until the piece is out. Taking it out (for
example with R U R') makes the helper recognize the pairs again.

**Taking a piece out (v1.0).** When every unsolved pair is stuck, the helper tries R U R', R U' R'
and R U2 R' on each unsolved slot, after each possible U turn: at most 48 tries. It keeps the ones
that leave the cross and the solved pairs alone and give some pair an algorithm, and shows the one
with the fewest turns, counting the insert and that pair's algorithm.

**Which pair.** The unsolved pairs are recognized when the cross is done and after each pair
goes in. The one with the fewest turns (U turn included) is the suggestion. A U turn right before a
`d` counts as one turn with it, since both turn the same layer.

**U and d turns.** The cube reports a U turn and a `d` the same way (one turn of the top face),
so a U turn before starting could be lining a pair up or be an algorithm's own first U or d. The
helper does not decide at once: U turns of one face add up in any order, so the first turn that
is not a U picks the pair whose path it lands on, which needs the U turns before it to add up
to that pair's U turn plus the U and d turns its algorithm starts with. No algorithm is special,
so this also works for custom algorithms. Until then the screen does not change.

**Following.** As in 3.6 we compare states along each candidate pair's path, so the helper
knows which pair you are doing, even if it is not the suggestion. The screen shows no progress
and no undo turns. When the undo back to the path would need more than 5 turns, the helper stops
("off") and picks up again as soon as any pair is solved, a stuck piece is taken out, the cross comes back after being broken for 6 or more turns in a row (a new scramble or starting over), or no turns are made for 5 seconds (measured with a browser timer in the helper controller; the helper then starts fresh, which waits for the cross if it is broken). There is no other-case warning, since
most F2L algorithms start with the same moves. When the pair is in, the remaining pairs are
recognized again; after the fourth, the last-layer helper (3.4 to 3.6) takes over.

**Review after the solve.** F2L cases are not saved. When a solve's details are opened, the
saved turns are replayed from the start position (`core/f2lReview.ts`). The review lists the pair
behind each "Pair n" split: one that is home at the end of the split and was not at its starting
point, the end of the split before (or of the cross). Its case is what `recognizePairs` says at
the starting point. Nothing is listed after F2L is first done, even when a last-layer algorithm
takes pairs out and puts them back. Your moves are shown in the pair's hold next to the standard
algorithm. Both are counted and listed as in the splits table (`countMoves`: turns of one face in
a row are one move, undone turns count). When another pair's standard algorithm had fewer moves at
the starting point, the shortest one is shown as the shorter choice. Resynced solves are skipped,
since the replay would not match the cube.

### 3.9 Shortest cross (v0.5)

Only the 4 white edges matter for the cross: each can be in 12 places and flipped 2 ways, so
there are 190,080 cross positions. That is few enough to measure them all once.

**The table.** The first time it is needed (the helper controller asks for it at start), a
breadth-first search starts at the solved cross and works outward: positions one turn away get
1, new positions one turn from those get 2, and so on. Every position ends up with its exact
number of turns to the cross (at most 8; the counts per distance match the published cross
statistics). The table is stored as one byte per possible coordinate, about 330 KB, built in a
fraction of a second (`core/cross.ts`). A half turn counts as one turn.

**The shortest cross.** From a position at distance d, every turn that leads to d - 1 is a step
of a shortest cross, so walking down the table lists all the shortest crosses at once. The one
shown has the fewest B turns, then the fewest F turns, then comes first in a fixed order, so the
same cube always gives the same cross. It is written in the solving hold, white down and green
front (our U is your D, our R is your L).

**Why not smaller.** The 8 rotations and mirrors that keep the white face would shrink the
table about 8 times, at the cost of the trickiest code in the module; at this size it is not
worth it (agreed with Charles), so the tests use the symmetries as a check instead. A search
with a partial table (IDA*) would also use less memory, but it is slower and does not list
every shortest cross. Symmetry and IDA* are for bigger searches, such as an X-cross.

**Live.** While the cross is not done, the helper shows the shortest cross from the cube after
each turn. If the turn was the first one shown (or part of it, such as the first R of an R2),
the rest is kept as long as it is still a shortest cross; otherwise a new one is picked. Other
cross colors (v2.0) reuse the same table by turning the cube in the app's head first.

**Review.** The solve details replay the saved turns from the start: the shortest cross at the
start, and your moves up to the cross, counted and listed as in the splits table (undone turns
count).

## Open research

None right now. (The Bluetooth library question was settled by the v0.1 test; see 1.1.)

## Sources

- [smartcube-web-bluetooth README](https://github.com/poliva/smartcube-web-bluetooth)
- [gan-web-bluetooth on npm](https://www.npmjs.com/package/gan-web-bluetooth)
- [cubing.js](https://js.cubing.net/cubing/) and its [npm package](https://www.npmjs.com/package/cubing)
- [Can I use: Web Bluetooth](https://caniuse.com/web-bluetooth): browser support
- [Flowtimer smart cube timer](https://flowtimer.io/smart-cube-timer): lists the GAN i Carry 4 as
  confirmed over Web Bluetooth
- [About GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/about-github-pages):
  private repos need a paid plan
