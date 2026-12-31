/**
 * The tries of a solve with their times and turns, for the screen (docs/CUBE_LOGIC.md sections 3
 * and 7). They always add up to the whole solve; without a mistake they are the four splits.
 */

import type { CubeState, FaceTurn } from './cube';
import { STAGES, crossDone, ollEdgesDone, pairsDone, type Stage } from './stages';
import { SUB_STAGES_OF, countMoves, type Splits, type SubStage } from './timing';
import { stageTries, tryFinished, type Try } from './tries';

/** Times are ms since the timer started. `end` is null when it isn't finished. */
interface Timed {
  end: number | null;
  moves: number;
}

/** A small part: an F2L pair or an OLL step. */
export interface TimedPart extends Timed {
  part: SubStage;
  /** Null when the part before it isn't finished. */
  start: number | null;
  /** The part you were on when it went wrong. */
  failed: boolean;
}

export interface TimedTry extends Timed {
  stage: Stage;
  start: number;
  mistake: boolean;
  /** You did this step before. */
  again: boolean;
  parts: TimedPart[];
  /** The index of its first turn in the solve. */
  from: number;
  /** Your turns in this try. */
  turns: FaceTurn[];
  /** False after a resync: some turns are missing, `turns` is empty and `from` is 0. */
  turnsKnown: boolean;
}

/**
 * Every try, in order. Unless the cube is solved, the last one is the step you are on. `states` = the
 * cube after each turn, `times` = ms since the start, one per turn. `solvedAt` is when the solve ended
 * if that was later than the solving turn: you pressed space.
 */
export function timedTries(input: {
  start: CubeState;
  turns: FaceTurn[];
  states: CubeState[];
  times: number[];
  solvedAt?: number;
}): TimedTry[] {
  const { start, turns, states, times, solvedAt } = input;
  const tries = stageTries(start, states);
  const last = tries.at(-1);
  let unfinished: Try | null = last && !last.mistake && !tryFinished(last, states) ? last : null;
  if (!unfinished && (last?.stage !== 'pll' || last.mistake)) {
    // The next step, without turns so far. Only a PLL whose wrong turn solved F2L again can be a
    // mistake with nothing after it: then comes OLL.
    const next = last ? STAGES.indexOf(last.stage) + 1 : 0;
    const stage = last?.mistake ? 'oll' : STAGES[next];
    unfinished = { stage, from: turns.length, to: turns.length - 1, mistake: false };
    tries.push(unfinished);
  }
  const moveNumbers = countMoves(
    turns,
    tries.map((t) => t.to),
  );
  const timeAt = (turn: number) => (turn < 0 ? 0 : times[turn]);
  const movesTo = (turn: number) => (turn < 0 ? 0 : moveNumbers[turn]);
  /** What ends at turn `to`, after something that ended at turn `before`. */
  const timed = (before: number, to: number) => ({
    start: timeAt(before),
    end: timeAt(to),
    moves: movesTo(to) - movesTo(before),
  });
  const at = (turn: number) => (turn < 0 ? start : states[turn]);

  return tries.map((t, i) => {
    const again = tries.slice(0, i).some((earlier) => earlier.stage === t.stage);
    const ends = partEnds(t, again, t === unfinished, at);
    const parts: TimedPart[] = [];
    let before: number | null = t.from - 1;
    for (const { part, end } of ends) {
      if (before === null) parts.push({ part, start: null, end: null, moves: 0, failed: false });
      else if (end !== null) parts.push({ part, ...timed(before, end), failed: false });
      else if (t.mistake) {
        // The first part that isn't done is the one that failed.
        parts.push({ part, ...timed(before, t.to), failed: true });
        break;
      } else parts.push({ part, ...timed(before, t.to), end: null, failed: false });
      before = end;
    }
    const whole: Timed & { start: number } = timed(t.from - 1, t.to);
    if (t === unfinished) whole.end = null;
    else if (t.stage === 'pll' && !t.mistake) whole.end = solvedAt ?? whole.end;
    const { stage, mistake } = t;
    return {
      ...whole,
      stage,
      mistake,
      again,
      parts,
      from: t.from,
      turns: turns.slice(t.from, t.to + 1),
      turnsKnown: true,
    };
  });
}

/** Where each part of a try was first done; null when it wasn't. */
function partEnds(
  t: Try,
  again: boolean,
  unfinished: boolean,
  at: (turn: number) => CubeState,
): { part: SubStage; end: number | null }[] {
  /** The first turn, from the end of the try before, where this is so. */
  const first = (is: (state: CubeState) => boolean) => {
    for (let i = t.from - 1; i <= t.to; i++) if (is(at(i))) return i;
    return null;
  };
  if (t.stage === 'oll') {
    return [
      { part: 'ollEdges', end: first(ollEdgesDone) },
      { part: 'ollCorners', end: t.mistake || unfinished ? null : t.to },
    ];
  }
  if (t.stage !== 'f2l') return [];
  let home = 0;
  if (again) {
    // Only the pairs that went in after the cross was whole again.
    const whole = first(crossDone);
    if (whole === null) return [];
    home = pairsDone(at(whole));
  }
  return SUB_STAGES_OF.f2l
    .map((part, i) => ({ part, end: first((state) => pairsDone(state) > i) }))
    .slice(home);
}

/**
 * The four splits in the same form, up to the step you are on: for a resynced solve, whose tries
 * can't be known.
 */
export function splitsAsTries(splits: Splits): TimedTry[] {
  const tries: TimedTry[] = [];
  let start = 0;
  for (const stage of STAGES) {
    const split = splits[stage];
    const timed = { start, end: split?.at ?? null, moves: split?.moves ?? 0 };
    const plain = {
      mistake: false,
      again: false,
      parts: [],
      from: 0,
      turns: [],
      turnsKnown: false,
    };
    tries.push({ ...timed, ...plain, stage });
    if (!split) break;
    start = split.at;
  }
  return tries;
}

/** The steps still to come after these tries, up to PLL. */
export const stagesLeft = (tries: TimedTry[]): Stage[] =>
  STAGES.slice(STAGES.indexOf(tries.at(-1)!.stage) + 1);
