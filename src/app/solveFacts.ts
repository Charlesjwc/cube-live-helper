import { STAGES, type Stage } from '../core/stages';
import { computeSubSplits, groupMoves, statesAfter, type SubSplits } from '../core/timing';
import { splitsAsTries, timedTries, type TimedTry } from '../core/timedTries';
import {
  fromFacelets,
  parseFaceTurn,
  sameState,
  scrambledState,
  type CubeState,
  type FaceTurn,
} from '../core/cube';
import { CROSS_HOLD, reviewCross, type CrossReview } from '../core/cross';
import { pairFrame } from '../core/f2l';
import { LL_FRAMES, userTurnText, type Frame } from '../core/moves';
import { reviewF2l, type PairReview } from '../core/f2lReview';
import type { SavedLook, SavedSolve } from '../data/solve';
import { plural } from './words';

/**
 * What is worked out from a saved solve's start and turns: the reviews of the cross and the pairs, the
 * splits of the parts, how the last-layer looks went, and your moves (docs/CUBE_LOGIC.md section 10).
 */

export const NOT_KNOWN = 'Not known, a turn was missed';

/**
 * Whether a stage was done without the app seeing its end: after a resync, when its time is there
 * or the solve ended solved ("My cube is solved" leaves the stages after the lost turn empty).
 */
export const endMissed = (solve: SavedSolve, stage: Stage): boolean =>
  solve.resynced && (solve.stoppedBy === 'cube' || solve.splits?.[stage] != null);

/**
 * How a look went, and its wrong turns. When you finished the step without following the algorithm,
 * the turn where you left it for good doesn't count: that is your own way, not a mistake
 * (docs/CUBE_LOGIC.md section 10). */
export function lookResult(solve: SavedSolve, look: SavedLook) {
  const finished = look.endTurn !== null;
  if (!finished && endMissed(solve, look.step === 'pll' ? 'pll' : 'oll')) {
    return { verdict: NOT_KNOWN, wrongTurns: 0, notFinished: false };
  }
  const ownWay = finished && !look.followed;
  const wrongTurns = Math.max(0, look.wrongTurns - (ownWay ? 1 : 0));
  const wrong = plural(wrongTurns, 'wrong turn');
  let verdict = wrongTurns > 0 ? wrong : 'Right';
  if (!finished) verdict = wrongTurns > 0 ? `Not finished, ${wrong}` : 'Not finished';
  if (ownWay) verdict = wrongTurns > 0 ? `Your own way, after ${wrong}` : 'Your own way';
  return { verdict, wrongTurns, notFinished: !finished };
}

/**
 * The F2L pairs of a solve, one for each Pair split, worked out from its saved start and
 * turns. Null when not available: no start stickers, no turns, a resync, or nothing to list.
 */
export function f2lReviews(solve: SavedSolve): PairReview[] | null {
  const saved = savedStartAndTurns(solve);
  if (!saved) return null;
  const reviews = reviewF2l(saved.start, saved.turns);
  return reviews.length > 0 ? reviews : null;
}

/**
 * Your cross compared with the shortest one, worked out from the solve's saved start and
 * turns. Null when not available: no start stickers, no turns, a resync, the
 * cross done at the start or never done.
 */
export function crossReviewOf(solve: SavedSolve): CrossReview | null {
  const saved = savedStartAndTurns(solve);
  return saved ? reviewCross(saved.start, saved.turns) : null;
}

/**
 * The splits of each F2L pair and OLL step, worked out from the solve's saved start, turns and
 * times. Null when not available: no start stickers, no turns or a resync.
 */
export function subSplitsOf(solve: SavedSolve): SubSplits | null {
  const saved = savedStartAndTurns(solve);
  if (!saved) return null;
  const states = statesAfter(saved.start, saved.turns);
  return computeSubSplits({ ...saved, states, times: solve.turns.map((t) => t.at) });
}

/** The tries of the solves you looked at: working them out takes a moment, so it is done once. */
const knownTries = new WeakMap<SavedSolve, TimedTry[] | null>();

/**
 * Every try at every step, with its times; the four splits when the turns aren't all known. Null when
 * no cube was followed.
 */
export function triesOf(solve: SavedSolve): TimedTry[] | null {
  let tries = knownTries.get(solve);
  if (tries === undefined) {
    tries = workOutTries(solve);
    knownTries.set(solve, tries);
  }
  return tries;
}

function workOutTries(solve: SavedSolve): TimedTry[] | null {
  if (!solve.splits) return null;
  const saved = savedStartAndTurns(solve);
  if (!saved) return splitsAsTries(solve.splits);
  return timedTries({
    ...saved,
    states: statesAfter(saved.start, saved.turns),
    times: solve.turns.map((t) => t.at),
    solvedAt: solve.splits.pll?.at,
  });
}

/**
 * Whether the split of a stage has the time of a mistake in it. A split ends the first time its stage
 * is done, so a mistake is in that of the first stage that wasn't done yet.
 */
export function splitHasMistake(solve: SavedSolve, stage: Stage): boolean {
  const tries = triesOf(solve) ?? [];
  return tries.some((mistake, i) => {
    const done = tries.slice(0, i).filter((t) => !t.mistake);
    return mistake.mistake && stage === STAGES.find((s) => !done.some((t) => t.stage === s));
  });
}

/**
 * Whether the solve started from the cube its scramble gives, done with white on top and green in
 * front; null when that isn't known. After a resync a difference says nothing: the app may have had
 * the cube wrong at the start.
 */
export function followedScramble(solve: SavedSolve): 'followed' | 'other' | null {
  const start = solve.startFacelets ? fromFacelets(solve.startFacelets) : null;
  const turns = solve.scramble.split(/\s+/).filter(Boolean);
  if (!start || turns.length === 0 || !turns.every(parseFaceTurn)) return null;
  if (sameState(start, scrambledState(solve.scramble))) return 'followed';
  return solve.resynced ? null : 'other';
}

/** The solve's start and turns, or null for no start stickers, no turns, a resync or a bad turn. */
export function savedStartAndTurns(
  solve: SavedSolve,
): { start: CubeState; turns: FaceTurn[] } | null {
  if (!solve.startFacelets || solve.turns.length === 0 || solve.resynced) return null;
  const start = fromFacelets(solve.startFacelets);
  if (!start) return null;
  const turns: FaceTurn[] = [];
  for (const t of solve.turns) {
    const turn = parseFaceTurn(t.turn);
    if (!turn) return null;
    turns.push(turn);
  }
  return { start, turns };
}

/**
 * One move in your notation for the hold: its turns added up (`R R` is `R2`), or in brackets when
 * they cancel out: `(F F')`.
 */
export function moveText(move: FaceTurn[], frame: Frame): string {
  const amount = move.reduce((sum, turn) => sum + turn.amount, 0) % 4;
  if (amount === 0) return `(${move.map((turn) => userTurnText(turn, frame)).join(' ')})`;
  return userTurnText({ face: move[0].face, amount: amount as 1 | 2 | 3 }, frame);
}

/** U turns as text: U is the same turn in every last-layer hold. */
export const uTurnsText = (turns: FaceTurn[]): string =>
  groupMoves(turns)
    .map((move) => moveText(move, LL_FRAMES[0]))
    .join(' ');

/** Your moves in turns `from` to `to`, one text per move. */
export function yourMoves(solve: SavedSolve, from: number, to: number, frame: Frame): string[] {
  const turns = savedStartAndTurns(solve)?.turns ?? [];
  return groupMoves(turns.slice(from, to + 1)).map((move) => moveText(move, frame));
}

/** Your cross, one text per move, held white down with green in front; [] when not available. */
export function yourCrossMoves(solve: SavedSolve): string[] {
  const review = crossReviewOf(solve);
  return review ? yourMoves(solve, 0, review.crossTurn, CROSS_HOLD) : [];
}

/**
 * Your moves for one pair, one text per move, in the pair's hold. When the review is `joined`,
 * the first one is counted in the split of the pair before.
 */
export function yourPairMoves(solve: SavedSolve, review: PairReview): string[] {
  return yourMoves(solve, review.fromTurn, review.toTurn, pairFrame(review.pair));
}

/** True when the pair took no turns of its own: a "skip" in the splits. */
export const tookNoTurns = (review: PairReview): boolean => review.toTurn < review.fromTurn;

/** True when the pair at `index` in the list was home when the cross was done. */
export const inWithCross = (reviews: PairReview[], index: number): boolean =>
  reviews.slice(0, index + 1).every(tookNoTurns);
