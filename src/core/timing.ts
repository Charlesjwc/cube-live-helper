/**
 * Turn times, move counts and splits for one solve (docs/CUBE_LOGIC.md section 7).
 *
 * - fitTimes: puts every turn on the computer clock, corrected with the cube's own clock.
 * - countMoves: counts moves the usual way (U U is one move, U2).
 * - computeSplits: when each stage was first done, and how many moves it took.
 * - computeSubSplits: the same for each F2L pair and both OLL steps.
 * - groupMoves: the turns of each move, counted the same way.
 * - isSkip: whether a part of the solve was skipped.
 * - solveEnds: where each stage and pair ended, shared with the F2L review (f2lReview.ts) so it
 *   lists and counts exactly what the splits do.
 */

import { applyTurn, type CubeState, type FaceTurn } from './cube';
import { STAGES, ollEdgesDone, pairsDone, stagesDone, type Stage } from './stages';

/**
 * One turn as the session receives it. `hostTime` is the computer clock (performance.now()
 * scale, ms) and `cubeTime` the cube's own clock (ms); each is null when unknown.
 */
export interface TimedTurn {
  turn: FaceTurn;
  hostTime: number | null;
  cubeTime: number | null;
}

/** A fitted cube clock is trusted only if it runs within 5% of the computer clock. */
const MIN_SLOPE = 0.95;
const MAX_SLOPE = 1.05;

/**
 * One time per turn on the computer clock, corrected with the cube clock (csTimer's method).
 *
 * The computer receives each turn a little late, by a varying amount (Bluetooth delay), while
 * the cube stamps it exactly but with a clock that drifts. Drawing the best straight line
 * `host = a × cube + b` through the turns that have both times gives exact gaps on the
 * computer's clock.
 */
export function fitTimes(turns: TimedTurn[]): number[] {
  const fit = fitLine(turns);
  const out: (number | null)[] = turns.map((t) => {
    if (fit && t.cubeTime !== null) return fit.a * t.cubeTime + fit.b;
    return t.hostTime;
  });
  // A turn with no time takes the previous turn's; a first turn with none takes the next known.
  const firstKnown = out.find((x) => x !== null) ?? 0;
  let previous = firstKnown;
  return out.map((x) => {
    if (x !== null) previous = x;
    return previous;
  });
}

/** Least-squares line through the turns that have both times, or null when it can't be used. */
function fitLine(turns: TimedTurn[]): { a: number; b: number } | null {
  const points = turns.filter(
    (t): t is TimedTurn & { hostTime: number; cubeTime: number } =>
      t.hostTime !== null && t.cubeTime !== null,
  );
  if (points.length < 2) return null;
  const n = points.length;
  const meanX = points.reduce((sum, p) => sum + p.cubeTime, 0) / n;
  const meanY = points.reduce((sum, p) => sum + p.hostTime, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.cubeTime - meanX) ** 2;
    sxy += (p.cubeTime - meanX) * (p.hostTime - meanY);
  }
  if (sxx === 0) return null; // all cube times equal: no line
  const a = sxy / sxx;
  if (a < MIN_SLOPE || a > MAX_SLOPE) return null; // a broken cube clock
  return { a, b: meanY - a * meanX };
}

/**
 * The move number (from 1) of each turn. A turn starts a new move when its face differs from
 * the previous turn's face, or when the previous turn completed a stage (its index is in
 * `stageEnds`). So `U U` is one move (U2), and a turn that completes a stage never joins the
 * next stage's first move.
 */
export function countMoves(turns: FaceTurn[], stageEnds: number[]): number[] {
  const ends = new Set(stageEnds);
  let move = 0;
  return turns.map((t, i) => {
    if (i === 0 || t.face !== turns[i - 1].face || ends.has(i - 1)) move++;
    return move;
  });
}

/** Turns grouped into moves the way countMoves does, with no stage ends inside. */
export function groupMoves(turns: FaceTurn[]): FaceTurn[][] {
  const moves: FaceTurn[][] = [];
  countMoves(turns, []).forEach((move, i) => (moves[move - 1] ??= []).push(turns[i]));
  return moves;
}

/**
 * One stage's split: `at` = ms since the timer started when the stage was first done (the total
 * so far), `moves` = moves made during that stage.
 */
export interface StageSplit {
  at: number;
  moves: number;
}

/** A split per stage; null when the stage was never reached. */
export type Splits = Record<Stage, StageSplit | null>;

export interface SplitsInput {
  /** stagesDone of the cube when the timer started. */
  startDone: number;
  /** Each turn, with stagesDone right after it (from the session's tracked state). */
  turns: { turn: FaceTurn; done: number }[];
  /** ms since the timer started, one per turn. */
  times: number[];
}

/**
 * The index of the turn where something was first done: -1 = done at the start, null = never.
 */
function firstDone(atStart: boolean, count: number, doneAfter: (turn: number) => boolean) {
  if (atStart) return -1;
  for (let i = 0; i < count; i++) if (doneAfter(i)) return i;
  return null;
}

/** Where each stage was first reached, and the move number of each turn that goes with it. */
function stageEndsAndMoves(startDone: number, turns: FaceTurn[], done: number[]) {
  const ends = STAGES.map((_, k) =>
    firstDone(startDone >= k + 1, turns.length, (i) => done[i] >= k + 1),
  );
  const moveNumbers = countMoves(
    turns,
    ends.filter((e): e is number => e !== null && e >= 0),
  );
  return { ends, moveNumbers };
}

/** The split of a part that ended at turn `end`, after one that ended at `previousEnd`. */
function splitAt(
  end: number,
  previousEnd: number,
  times: number[],
  moveNumbers: number[],
): StageSplit {
  const movesUpTo = (turn: number) => (turn < 0 ? 0 : moveNumbers[turn]);
  return { at: end < 0 ? 0 : times[end], moves: movesUpTo(end) - movesUpTo(previousEnd) };
}

/**
 * The split of each stage. A stage's split is taken the first time it is reached, so a stage
 * broken and rebuilt keeps its first time. A stage reached at the same turn as the one before it
 * gets the same time and 0 moves (a skip, see isSkip); a stage already done at the start gets 0 and 0.
 */
export function computeSplits(input: SplitsInput): Splits {
  const { startDone, turns, times } = input;
  const { ends, moveNumbers } = stageEndsAndMoves(
    startDone,
    turns.map((t) => t.turn),
    turns.map((t) => t.done),
  );

  const splits = {} as Splits;
  let previousEnd = -1;
  STAGES.forEach((stage, k) => {
    const end = ends[k];
    if (end === null) {
      splits[stage] = null;
      return;
    }
    splits[stage] = splitAt(end, previousEnd, times, moveNumbers);
    previousEnd = end;
  });
  return splits;
}

/** This stage's own time: its `at` minus the previous reached stage's `at` (or 0 for the cross). */
export function stageTime(splits: Splits, stage: Stage): number | null {
  const split = splits[stage];
  if (!split) return null;
  const k = STAGES.indexOf(stage);
  let before = 0;
  for (let j = k - 1; j >= 0; j--) {
    const prev = splits[STAGES[j]];
    if (prev) {
      before = prev.at;
      break;
    }
  }
  return split.at - before;
}

/**
 * Whether a part of the solve was a skip: 0 moves and no time of its own, or a PLL with at most
 * one move, whatever its time. After OLL one move can only solve the cube when it is a U turn. The
 * turns of a resynced solve are incomplete, so its PLL has no such rule.
 */
export function isSkip(
  part: Stage | SubStage,
  own: number | null,
  split: StageSplit | null,
  resynced: boolean,
): boolean {
  if (own === null || split === null) return false;
  if (own === 0 && split.moves === 0) return true;
  return part === 'pll' && !resynced && split.moves <= 1;
}

/** The cube after each turn. */
export function statesAfter(start: CubeState, turns: FaceTurn[]): CubeState[] {
  let state = start;
  return turns.map((turn) => (state = applyTurn(state, turn)));
}

/** Turn indexes: -1 = done at the start, null = never. */
export interface SolveEnds {
  /** Where each stage was first done, in STAGES order. */
  stages: (number | null)[];
  /** Where 1, 2, 3 and 4 pairs were first home at the same time, with the cross done. */
  pairs: (number | null)[];
  /** Where the four yellow edges were first turned right with F2L done. */
  ollEdges: number | null;
  /** What countMoves gives for the whole solve: each turn's move number. */
  moveNumbers: number[];
}

/** Where each stage and pair ended, and the move numbers; `states` = the cube after each turn. */
export function solveEnds(start: CubeState, turns: FaceTurn[], states: CubeState[]): SolveEnds {
  const { ends, moveNumbers } = stageEndsAndMoves(stagesDone(start), turns, states.map(stagesDone));
  const home = states.map(pairsDone);
  const pairs = [1, 2, 3, 4].map((n) =>
    firstDone(pairsDone(start) >= n, turns.length, (i) => home[i] >= n),
  );
  const ollEdges = firstDone(ollEdgesDone(start), turns.length, (i) => ollEdgesDone(states[i]));
  return { stages: ends, pairs, ollEdges, moveNumbers };
}

/** The parts of F2L (the pairs, in the order they go in) and of OLL. */
export const SUB_STAGES = ['pair1', 'pair2', 'pair3', 'pair4', 'ollEdges', 'ollCorners'] as const;
export type SubStage = (typeof SUB_STAGES)[number];
/** The parts shown under a stage: the pairs under F2L, the two steps under OLL. */
export const SUB_STAGES_OF: Record<Stage, readonly SubStage[]> = {
  cross: [],
  f2l: ['pair1', 'pair2', 'pair3', 'pair4'],
  oll: ['ollEdges', 'ollCorners'],
  pll: [],
};
/** Same meaning as Splits: `at` is since the timer started, `moves` is that part's own. */
export type SubSplits = Record<SubStage, StageSplit | null>;

/**
 * The split of each F2L pair and OLL step, each the first time it is done: pair n when any n
 * pairs are home with the cross done (so pair 4 is the F2L split), the edges when the four
 * yellow edges are turned right with F2L done, the corners with the OLL split. The move numbers
 * are the main splits' own, so the pairs add up to F2L and the OLL steps to OLL.
 *
 * `states` = the cube after each turn; `times` = ms since the start, one per turn.
 */
export function computeSubSplits(input: {
  start: CubeState;
  turns: FaceTurn[];
  states: CubeState[];
  times: number[];
}): SubSplits {
  const { start, turns, states, times } = input;
  const { stages, pairs, ollEdges: edgesEnd, moveNumbers } = solveEnds(start, turns, states);
  const [crossEnd, f2lEnd, ollEnd] = stages;

  /** [this part's end, the end of the one before it] */
  const parts: Record<SubStage, [number | null, number | null]> = {
    pair1: [pairs[0], crossEnd],
    pair2: [pairs[1], pairs[0]],
    pair3: [pairs[2], pairs[1]],
    pair4: [pairs[3], pairs[2]],
    ollEdges: [edgesEnd, f2lEnd],
    ollCorners: [ollEnd, edgesEnd],
  };
  const sub = {} as SubSplits;
  for (const stage of SUB_STAGES) {
    const [end, previousEnd] = parts[stage];
    // Each part includes the one before it, so when this one was reached, so was that one.
    sub[stage] =
      end === null || previousEnd === null ? null : splitAt(end, previousEnd, times, moveNumbers);
  }
  return sub;
}

/** A sub split's own time, from its `at` and the one before it (Splits gives cross and F2L). */
export function subStageTime(splits: Splits, sub: SubSplits, stage: SubStage): number | null {
  const split = sub[stage];
  let before: StageSplit | null;
  if (stage === 'pair1') before = splits.cross;
  else if (stage === 'ollEdges') before = splits.f2l;
  else before = sub[SUB_STAGES[SUB_STAGES.indexOf(stage) - 1]];
  return split && before ? split.at - before.at : null;
}
