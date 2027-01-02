# Cube logic

The methods behind `src/core/`, one section per topic. Read only the section you need. Each says
the idea, the rules agreed with Charles, and why. The code comments hold the details. Change a
rule here only with Charles agreeing.

| Section | Code |
| --- | --- |
| [1. Cube state and colors](#1-cube-state-and-colors) | `cube.ts` |
| [2. Tracking the turns](#2-tracking-the-turns) | `moves.ts`, and `session.ts` outside core |
| [3. Stages](#3-stages) | `stages.ts` |
| [4. OLL and PLL cases](#4-oll-and-pll-cases) | `cases.ts`, `algorithms.ts` |
| [5. How the cube is held](#5-how-the-cube-is-held) | `moves.ts`, `cases.ts`, `tracker.ts`, `view.ts` |
| [6. Following a last-layer algorithm](#6-following-a-last-layer-algorithm) | `follow.ts`, `tracker.ts` |
| [7. Timer, times and splits](#7-timer-times-and-splits) | `timer.ts`, `timing.ts`, `stats.ts` |
| [8. F2L](#8-f2l) | `f2l.ts`, `f2lTracker.ts` |
| [9. Shortest cross](#9-shortest-cross) | `cross.ts` |
| [10. Reviewing a solve](#10-reviewing-a-solve) | `f2lReview.ts`, `cross.ts`, and `solveFacts.ts` and `solveReview.ts` outside core |

## 1. Cube state and colors

The cube is stored as **pieces**, not stickers: for each of the 8 corner slots, which corner is in
it and its twist (0, 1, 2); for each of the 12 edge slots, which edge and its flip (0, 1). A face
turn is a table of which slot moves where and how the twist or flip changes. The tests compare
these tables with cubing.js, which has its own cube model.

**Letters in the model are center colors:** U white, R red, F green, D yellow, L orange, B blue.
The user solves white down, so **their top layer is our D**. With green in front, their R is our L.
"Your" in the code means the user's point of view; "our" means the model's.

## 2. Tracking the turns

1. On connect, ask the cube for its 54 stickers and set our state from them.
2. Apply every reported turn to our state. The cube reports turns **relative to the centers**
   ("the face with the red center turned"), so the state never depends on how it is held.
3. **Sticker check:** after 1.2 s without a turn, ask for the stickers again and compare. If they
   differ, a turn was missed: take the cube's state ("resync") and mark a running solve
   "Resynced".

**Wide, slice and rotation moves.** A wide turn also moves the centers, so `r` arrives as L, and
from then on the cube is held rotated by `x`. A slice arrives as two turns, in either order. A
rotation is not reported at all.

**Losing the connection.** Reconnect automatically: a new attempt 3 s after the last one, 20 s
limit per attempt, give up after 10 minutes. The remembered device is reused, so no picker opens.
If the state differs after any reconnect during a solve (automatic or by hand), the solve is
marked "Resynced" and **the timer keeps running** even when the cube turns out solved, because the
missed turns have no times. A failed sticker check while connected does stop the timer if the
cube is solved, at the time of the last recorded turn. With Stop on Press space it only fills in the
stages that are missing.

**"My cube is solved"** (in the cube menu) sets our state and the cube's to solved. The app had lost
track, so during a solve it also always stops the timer, with no penalty for stopping early:

| The solve so far | Stops at | Saved as |
| --- | --- | --- |
| Turns were recorded | The last recorded turn's time | "Resynced" |
| Recorded, but no turn yet | The moment of the press | "Resynced" |
| Not recorded (cube connected after the start) | The moment of the press | Total time only, as without a cube |

More than the last turn may be missing, so every stage never reached stays empty (a dash) and the
averages leave it out. After a failed check only the solving turn is missing, so there the stages
not yet reached end at the final time.

## 3. Stages

| Done | Check |
| --- | --- |
| Cross | The 4 white edges are home and not flipped |
| F2L pair *n* | Cross done, and any *n* corner-and-edge pairs are home |
| F2L | Cross and all 4 pairs |
| OLL edges | F2L, and the 4 yellow edges have yellow up |
| OLL | F2L, and the whole top is yellow |
| PLL | Solved |

A split is taken the **first** time a stage is reached, even if it is broken and rebuilt later,
so the time lost to a mistake counts on the step that failed.

**Every try** (`tries.ts`). When you redo steps after a mistake, the app lists each try in order, such
as cross, F2L, OLL (mistake), F2L, OLL, PLL. It is worked out from the start and the turns, never saved.
Every turn up to the one that solves the cube is in one try. Without a mistake the tries are the four
splits.

- **OLL and PLL** are a mistake when F2L was broken and is solved again without the step being done.
  Not when the cube is back where the step began (U turns don't count), or on the path of any of the
  app's algorithms from a place in this try where F2L was solved: that algorithm kept F2L.
- **Your own algorithm** is no mistake either. In PLL: OLL is still done, or the cube is solved next
  without OLL being done first. In OLL: the edges were wrong the last time F2L was solved and are right
  now. This misses some real mistakes, because a repair can turn the edges right by chance.
- **It ends** at the turn that left the algorithm of the case for good. When you never were on it, any
  other algorithm counts, and without one it is the first turn after your U turns. When that same turn
  solves F2L again, an OLL is no mistake, and a PLL has no F2L after it.
- **After it** comes the cross, when it stays broken for 6 or more turns, up to the turn that repairs
  it. Then F2L, and OLL (a skip when it is done at the same time).
- **F2L** is a mistake when the cross stays broken for 6 or more turns before F2L is done. It ends at
  the turn that broke the cross.
- The step you stop in is not a mistake but not finished.

A try's time starts at the end of the one before, so the tries add up to the whole solve. A turn never
joins across two tries. An F2L done again only has the pairs that went in after the cross was whole.

## 4. OLL and PLL cases

We recognize cases the way a cuber does, by **key features**, so the app can also say why ("one
headlights side, ...").

- **OLL edges:** by the yellow top edges: none is Dot, two neighbors is L, two opposite is Line.
- **OLL corners:** by the number of yellow top corners and where the side yellows point: H, Pi,
  Sune, Antisune, U, T, L.
- **PLL:** by the 12 side stickers: headlights (a side's two corners match), blocks (a corner and
  its edge match), bars (all three match) and the color between headlights.

The exact rule of every case is in `cases.ts`. The tests check the rules on all 62,208 last-layer
positions. One algorithm per case is in `algorithms.ts`.

**The U turn first (AUF)** is not written by hand: we try the 4 U turns and keep the one after
which the algorithm reaches its goal, so it is right for any algorithm.

**Bigger sets later** (one-look last layer, ZBLL): don't write rules; build a lookup table by
running every algorithm backwards, as F2L does.

## 5. How the cube is held

Algorithms are written from the user's point of view, but the cube reports center colors. A
**frame** says which center is on each of the user's sides. With yellow up there are 4 frames,
one per front color.

- **Before starting:** if we know the hold from the last algorithm, keep it and add the U turn
  ("Front: red, then U'"). Otherwise name the front color that needs no U turn; one always exists.
- **After starting:** the frames whose translated algorithm matches the turns so far stay in the
  running. Usually one is left after a turn or two.

**Pictures** (`view.ts`) show the top, front and right side as you see them in a frame, before the
first U turn. An F2L picture has color only on the centers, the cross, the pairs already in and the
shown pair, wherever their pieces are.

## 6. Following a last-layer algorithm

We compare **states**, not turn letters, because U2 may be done as U U, and U U' cancels.

1. The **path** is the cube state after each step of the algorithm, in a given frame.
2. After each turn, look for the current state on the path: that is the progress. Partway through
   a half turn, a slice, or two neighboring steps of opposite faces is never a wrong turn.
3. **Wrong turn:** the state is not on the path. Show the undo: the turns since the path, reversed
   and simplified.
4. **Another case's algorithm:** the turns match 3 or more steps of a different algorithm, and at
   least 2 turns were made since the last full step, so one slip is never called another case.
5. **Off:** the undo grows past **8** turns, unless the turns match another case's algorithm (rule 4
   keeps showing). The helper stops guiding, and starts again when F2L is
   solved or after **5 seconds without a turn**. Then it looks at the cube fresh, going back to F2L
   or the cross if needed.

The **scramble** is followed the same way, from a solved cube with white on top and green in front
(`scrambleProgress.ts`). It has no other cases, and once off it waits for a cube that is on the path.

Each case met is a "look". The solve recorder runs its own tracker, so the saved looks line up
exactly with the saved turns.

## 7. Timer, times and splits

**Timer.** `timer.ts` is a state machine: each event moves it from one state to the next by a fixed
rule. Two settings, and without a connected cube always the first way to start:

- **Start.** Hold space (300 ms) and release, as in csTimer. Or tap space: the next turn starts the
  timer, and is the first turn of the solve at 0.00.
- **Stop.** On the turn that solves the cube, or on space. Or only on space: the last step then ends
  at the press, as the total does, and the other splits don't change.

**Penalties** follow WCA rules and add up (+2 and +2 is +4; DNF beats all):

- Inspection over 15 s is +2, over 17 s DNF.
- Turning the cube after inspection starts and before the timer is ready for a tap start is a DNF
  (A3c1). A resync is not a turn.
- Stopping with space one face turn from solved is +2, further is DNF. A half turn is one turn.

**Turn times.** The cube's own clock is precise but drifts, and the computer's clock is delayed by
Bluetooth. We fit a straight line between the two and use the line (csTimer's method). A slope
outside 0.95 to 1.05 means a broken clock, and then computer times are used. We don't use the
library's version because it breaks on turns with no computer time.

**Counting moves.** One rule everywhere (`countMoves`): turns of the same face in a row are one
move, and turns made and undone **do** count. A move never joins across two of the four stages. It
can join across two F2L pairs or the two OLL steps, and then counts for the earlier one. On the screen a move
is called a turn.

**Small splits** (Pair 1 to 4, OLL Edges and Corners) add up to F2L and OLL. They are worked out
from the saved turns, never saved. A resynced solve has none, because its turns are incomplete.

**Skips** (`isSkip`). A part of the solve is a skip when it has 0 moves and no time of its own. A PLL
is one with 0 moves whatever its time, and with 1 move: after OLL a single face turn can only solve
the cube when it is a U turn. A resynced solve has only the first kind, because its turns are incomplete.

**Averages.** ao5 and ao12 drop the best and worst; more than one DNF makes the average DNF. The
means of the splits and turns leave out DNF solves and skips, and count only solves that reached the
stage. The mean time counts every turn, skips too, so the split means may not add up to it.

## 8. F2L

A **pair** is a white corner and the middle-layer edge next to it. All 41 algorithms are written
for the front-right slot, so the helper names the color to hold in front.

**Recognition is a lookup table.** At start, each algorithm is run backwards on a solved cube in
each of the 4 frames and after each U turn, which gives the positions it solves (149 per slot).
Recognizing a pair is one lookup, which also gives the U turn to make first. When that U turn and
the algorithm's own first U turn can be added up, they are.

**Which pair.** The one with the fewest turns is suggested, counting the U turn first. A U turn
right before a `d` counts as one with it, because both turn the same layer for the cube. The
helper follows whichever pair the user starts.

**Stuck pieces.** A piece in another pair's slot is not one of the 41 cases. The helper names the
slot. When every unsolved pair is stuck, it tries `R U R'`, `R U' R'` and `R U2 R'` in each unsolved
slot after each U turn (48 tries) and shows the one that leads to the next pair in the fewest
turns, as long as the cross and the solved pairs stay solved. In about 1 in
10,000 of those positions no single insert works, and the text only says to take the piece out.

**U and d turns.** The cube reports U and `d` the same way, so a U turn before starting could be
either. U turns add up in any order, so nothing is decided until the first other turn: it picks
the pair whose path it lands on. No algorithm is special, so this also works for custom ones.

**Following** compares states as in section 6, with these differences (Charles's choice):

- No progress, no undo turns, no other-case warning. The screen stays still until the pair is in.
- **Off** after more than **5** turns. It starts again when a pair goes in, a stuck piece comes
  out, the cross is done again after 6 or more turns broken (a new scramble), or after 5 seconds
  without a turn.
- "A stuck piece came out" is checked only before starting and when off, because algorithms
  themselves lift stuck pieces out partway.

## 9. Shortest cross

Only the 4 white edges matter, which gives 190,080 positions: few enough to measure them all.

- **The table** (about 330 KB, built in a fraction of a second at start) holds every position's
  exact distance to the cross, at most 8. A half turn is one turn. It is filled outward from the
  solved cross.
- **The shortest crosses:** every turn that lowers the distance by 1 is a step of one. We pick the
  one with the fewest B turns, then the fewest F turns, then a fixed order, so the same cube always
  gives the same cross. It is written for white down, green in front.
- **Live:** after each turn, the rest of the shown cross is kept while it is still a shortest one;
  otherwise a new one is picked. There is no progress, undo or "off".
- **Not made smaller on purpose:** using symmetry or a search (IDA*) would save memory for much
  trickier code. They are for bigger searches, such as an X-cross. Other cross colors (v1.6) can
  reuse this table by turning the cube first.

## 10. Reviewing a solve

The cross and the pairs are worked out from the saved turns alone. For OLL and PLL each look is saved
with the solve: its case, its wrong turns and whether you followed the algorithm. Moves are counted
with the one counting rule (section 7).

**A resynced solve** has no review of the cross and the pairs, because turns are missing. Its OLL and
PLL looks are still shown, and can be marked. A step whose end the app missed says "Not known, a turn
was missed", and is not marked.

**After a mistake** every try (section 3) is reviewed on its own. The looks are then not the saved ones,
because a saved look can go on into the step you redo: they are followed again from the start of each
try. A cross done again is compared with the shortest one from right after the turn that broke it. A
pair is compared from where the cross was whole again, or from the end of the pair before it. The last
right turn is the one before the turn where the try ended, as "Yours" writes them. In History a mistake marks the split its
time is in: that of the first stage that wasn't done yet.

**More than one case in a step.** An OLL step or PLL can go from one case to another without an earlier
step being redone, as in two-look PLL. That is one try with a first and a second case, and the first has
no mark. In a PLL an OLL case can be one of them. Last solve, the solve page, Extra info, History and
Copy always have the same steps, in the same order, with the same mistakes.

**Marked as wrong:** a mistake, a cross or pair with one or more extra moves, an OLL step or PLL with a
wrong turn, and a step that was not finished. Not marked: your own way, a pair that was stuck, and a
shorter pair you could have inserted.

**Cross.** The shortest cross from the solve's start, next to the user's own moves.

**F2L pairs.** Entry *n* belongs to the "Pair *n*" split, so there are at most four in a try.
Its **starting point** is the end of the split before; its case is the pair's case there. If another
pair had a shorter standard algorithm at the starting point, that is shown as the shorter choice.

For a pair that was stuck, the standard is the way to take it out and then its case. This is the
same search as in section 8, but for that pair, also when another pair could be inserted: the
fewest moves for the inserts and the case together. When its corner and edge are stuck in two
different slots it takes two inserts, never more. Your moves and a shorter choice are compared with
all of it together.

**OLL and PLL.** A step you finished without following the shown algorithm is "your own way". The
turn where you left the algorithm for good is then not a wrong turn; earlier ones, where you went
off and came back, still are.

"Yours" is the shown algorithm after your own first U turn when you followed it without a wrong
turn, because the cube reports wide and slice turns as other faces. Otherwise it is the reported
turns, in the hold of the step.
