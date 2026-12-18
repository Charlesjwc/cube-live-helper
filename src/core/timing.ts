/**
 * Turn times, move counts and splits for one solve (docs/TECH.md sections 1.1 and 3.7).
 *
 * - fitTimes: puts every turn on the computer clock, corrected with the cube's own clock.
 * - countMoves: counts moves the usual way (U U is one move, U2).
 * - computeSplits: when each stage was first done, and how many moves it took.
 */

import type { FaceTurn } from './cube';
import { STAGES, type Stage } from './stages';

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
 * The split of each stage. A stage's split is taken the first time it is reached, so a stage
 * broken and rebuilt keeps its first time. A stage reached at the same turn as the one before it
 * gets the same time and 0 moves (a "skip"); a stage already done at the start gets 0 and 0.
 */
export function computeSplits(input: SplitsInput): Splits {
  const { startDone, turns, times } = input;
  // The index of the turn where each stage was first reached: -1 = done at the start,
  // null = never reached.
  const ends: (number | null)[] = STAGES.map((_, k) => {
    if (startDone >= k + 1) return -1;
    const i = turns.findIndex((t) => t.done >= k + 1);
    return i < 0 ? null : i;
  });
  const moveNumbers = countMoves(
    turns.map((t) => t.turn),
    ends.filter((e): e is number => e !== null && e >= 0),
  );
  const movesUpTo = (end: number) => (end < 0 ? 0 : moveNumbers[end]);

  const splits = {} as Splits;
  let previousEnd = -1;
  STAGES.forEach((stage, k) => {
    const end = ends[k];
    if (end === null) {
      splits[stage] = null;
      return;
    }
    splits[stage] = {
      at: end < 0 ? 0 : times[end],
      moves: movesUpTo(end) - movesUpTo(previousEnd),
    };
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
