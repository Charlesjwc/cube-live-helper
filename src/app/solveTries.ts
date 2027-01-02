import { bestCross } from '../core/cross';
import type { CubeState, FaceTurn } from '../core/cube';
import { reviewF2l, type PairReview } from '../core/f2lReview';
import { STAGES, crossDone, type Stage } from '../core/stages';
import type { TimedPart, TimedTry } from '../core/timedTries';
import { formatTime } from '../core/timer';
import { stageTime, statesAfter, type StageSplit } from '../core/timing';
import type { SavedLook, SavedSolve } from '../data/solve';
import { LookRecorder } from './lookRecorder';
import { inWithCross, savedStartAndTurns, triesOf } from './solveFacts';
import { STAGE_NAMES, ownTimeText } from './solveText';
import { ORDINALS } from './words';

/**
 * The tries of a saved solve as the solve page, Extra info and History show them, and the cross,
 * the pairs and the looks of each. Without a mistake there is one try for each main step.
 */

/** A look, and the last of its turns: where it ended or was left. */
export type TryLook = SavedLook & { lastTurn: number };

export interface StepTry {
  stage: Stage;
  /** When it ended and how many turns it took; null when it wasn't finished or reached. */
  split: StageSplit | null;
  /** Its own time in ms, and as text. */
  own: number | null;
  time: string;
  mistake: boolean;
  /** The step you were on when the solve ended. */
  stopped: boolean;
  /** 1 for the first try at this step. */
  nth: number;
  /** For a mistake: what had to be done again, such as "The cross and F2L". */
  redone: string;
  parts: TimedPart[];
  /** Its first and last turn in the solve; null when the turns aren't known, or it wasn't reached. */
  range: { from: number; to: number } | null;
  /** For OLL and PLL: the cases you had. In a PLL, an OLL case that came back can be one of them. */
  looks: TryLook[];
}

/** The tries of a solve in order, then the steps you didn't reach. None without a cube. */
export function stepTries(solve: SavedSolve): StepTry[] {
  const tries = triesOf(solve);
  if (!tries) return [];
  const saved = savedStartAndTurns(solve);
  if (!saved) return fromSplits(solve);

  const looks = tries.some((t) => t.mistake)
    ? looksOfTries(solve, saved, tries)
    : savedLooks(solve, tries);
  const steps = tries.map((t, i): StepTry => {
    const split = t.end === null ? null : { at: t.end, moves: t.moves };
    const own = t.end === null ? null : t.end - t.start;
    return {
      stage: t.stage,
      split,
      own,
      time: t.mistake ? formatTime(own!) : ownTimeText(t.stage, own, split, false),
      mistake: t.mistake,
      stopped: split === null,
      nth: tries.slice(0, i + 1).filter((other) => other.stage === t.stage).length,
      redone: t.mistake ? redoneText(t, tries[i + 1]) : '',
      parts: t.parts,
      range: { from: t.from, to: lastTurnOf(t) },
      looks: looks[i],
    };
  });
  const notReached = STAGES.slice(STAGES.indexOf(tries.at(-1)!.stage) + 1);
  return [...steps, ...notReached.map((stage) => ({ ...NOT_REACHED, stage }))];
}

const NOT_REACHED = {
  ...{ split: null, own: null, time: '—', mistake: false, stopped: false, nth: 1, redone: '' },
  ...{ parts: [], range: null, looks: [] },
};

/** One try for each split, for a solve whose turns aren't all known. */
function fromSplits(solve: SavedSolve): StepTry[] {
  const splits = solve.splits!;
  return STAGES.map((stage, i) => {
    const split = splits[stage];
    const own = stageTime(splits, stage);
    return {
      ...NOT_REACHED,
      stage,
      split,
      own,
      time: ownTimeText(stage, own, split, solve.resynced),
      stopped: split === null && (i === 0 || splits[STAGES[i - 1]] !== null),
      looks: (solve.lastLayer ?? [])
        .filter((look) => stageOf(look) === stage)
        .map((look) => ({ ...look, lastTurn: look.endTurn ?? look.startTurn })),
    };
  });
}

const lastTurnOf = (t: TimedTry) => t.from + t.turns.length - 1;

const stageOf = (look: SavedLook): Stage => (look.step === 'pll' ? 'pll' : 'oll');

/** After a mistake you always go on with an earlier step: the first one that broke. */
function redoneText(mistake: TimedTry, next: TimedTry): string {
  if (next.stage === 'oll') return 'OLL';
  if (next.stage === 'f2l') return 'F2L';
  return mistake.stage === 'f2l' ? 'The cross' : 'The cross and F2L';
}

/** "OLL, mistake" or "F2L, second time". */
export function tryTitle({ stage, nth, mistake }: StepTry): string {
  const time = nth > 1 ? `, ${ORDINALS[nth - 1] ?? `${nth}th`} time` : '';
  return STAGE_NAMES[stage] + time + (mistake ? ', mistake' : '');
}

// ---- the looks ---------------------------------------------------------------------------------

/** A look that wasn't finished ends where the next one starts, or at turn `end`. */
const withLastTurn = (looks: SavedLook[], end: number): TryLook[] =>
  looks.map((look) => {
    const next = looks.find((other) => other.startTurn > look.startTurn);
    return { ...look, lastTurn: look.endTurn ?? next?.startTurn ?? end };
  });

/** The looks saved with a solve without a mistake, by try. */
function savedLooks(solve: SavedSolve, tries: TimedTry[]): TryLook[][] {
  const last = tries.at(-1)!;
  const end = lastTurnOf(last);
  const looks = withLastTurn(solve.lastLayer ?? [], end);
  return tries.map((t) =>
    looks.filter((look) => {
      // A case is there after its `startTurn`, so the first turn for it is the next one.
      const inTry = tries.find((other) => lastTurnOf(other) > look.startTurn);
      // Turns after the cube was solved can give a case too.
      return (inTry ?? (last.end === null ? last : undefined)) === t;
    }),
  );
}

/**
 * The looks of a solve with a mistake. The saved ones follow the whole solve, so after a mistake
 * one can go on into the step you redo. Here each try is followed on its own.
 */
function looksOfTries(
  solve: SavedSolve,
  { start, turns }: { start: CubeState; turns: FaceTurn[] },
  tries: TimedTry[],
): TryLook[][] {
  const states = statesAfter(start, turns);
  const looks: TryLook[][] = tries.map(() => []);
  tries.forEach((t, i) => {
    if (t.stage !== 'oll' && t.stage !== 'pll') return;
    const to = lastTurnOf(t);
    const recorder = new LookRecorder();
    recorder.startFrom(stateAfter(start, states, t.from - 1), t.from - 1);
    for (let n = t.from; n <= to; n++) recorder.turn(turns[n], states[n], solve.turns[n].at, n);
    // One that starts at the last turn belongs to the next try.
    const own = recorder.finish().filter((l) => l.startTurn < to || i === tries.length - 1);
    for (const look of withLastTurn(own, to)) {
      looks[i].push(look);
    }
  });
  return looks;
}

const stateAfter = (start: CubeState, states: CubeState[], turn: number) =>
  turn < 0 ? start : states[turn];

/** The look that went wrong in a try with a mistake: the last one, which wasn't finished. */
export function failedLook(t: StepTry): TryLook | undefined {
  const last = t.looks.at(-1);
  return t.mistake && last?.endTurn === null ? last : undefined;
}

/** The looks of a try that are cases of the same step: in a PLL all of them. */
const sameStep = (t: StepTry, look: TryLook) =>
  t.stage === 'pll' ? t.looks : t.looks.filter((other) => other.step === look.step);

/** "first case" when one case of a step turned into another; empty when there was only one. */
export function nthCase(t: StepTry, look: TryLook): string {
  const cases = sameStep(t, look);
  const n = cases.indexOf(look);
  return cases.length > 1 ? `${ORDINALS[n] ?? `${n + 1}th`} case` : '';
}

/** The look that an unfinished one turned into, in the same try. */
export const turnedInto = (t: StepTry, look: TryLook): TryLook | undefined =>
  look.endTurn === null ? t.looks[t.looks.indexOf(look) + 1] : undefined;

// ---- the cross and the pairs -------------------------------------------------------------------

export interface TryCross {
  shortest: FaceTurn[];
  /** The cube when you started it. */
  state: CubeState;
  /** Your turns, from the first to the one that finished it. */
  from: number;
  to: number;
}

/** The cross of a try; null when it was skipped, wasn't finished, or the turns aren't known. */
export function crossOf(solve: SavedSolve, t: StepTry): TryCross | null {
  const saved = savedStartAndTurns(solve);
  if (!saved || !t.range || !t.split || t.range.to < t.range.from) return null;
  const states = statesAfter(saved.start, saved.turns);
  const at = (turn: number) => stateAfter(saved.start, states, turn);
  const { to } = t.range;
  let { from } = t.range;
  // A cross done again starts after the turn that broke it.
  for (let i = from - 1; i < to; i++) if (crossDone(at(i))) from = i + 2;
  const state = at(from - 1);
  return { shortest: bestCross(state), state, from, to };
}

/** A pair of a try. `index` is 0 for "Pair 1". */
export interface TryPair {
  index: number;
  review: PairReview;
  /** It was home when the cross was done. */
  withCross: boolean;
}

/** The pairs of a try, with their turns in the solve. An F2L done again has only what came out. */
export function pairsOf(solve: SavedSolve, t: StepTry): TryPair[] {
  const saved = savedStartAndTurns(solve);
  if (!saved || !t.range) return [];
  const { from, to } = t.range;
  const start = stateAfter(saved.start, statesAfter(saved.start, saved.turns), from - 1);
  const reviews = reviewF2l(start, saved.turns.slice(from, to + 1));
  return reviews
    .map((review, index) => ({
      index,
      withCross: inWithCross(reviews, index),
      review: { ...review, fromTurn: review.fromTurn + from, toTurn: review.toTurn + from },
    }))
    .filter(({ withCross }) => t.nth === 1 || !withCross);
}
