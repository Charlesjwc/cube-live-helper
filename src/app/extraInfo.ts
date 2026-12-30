import { parseFaceTurn } from '../core/cube';
import { CROSS_HOLD } from '../core/cross';
import { pairFrame } from '../core/f2l';
import type { Frame } from '../core/moves';
import { formatTime } from '../core/timer';
import { groupMoves, solveEnds, statesAfter } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { LOOK_NAMES, inFront, missingText, pairName, yourLookMoves } from './solveReview';
import {
  crossReviewOf,
  f2lReviews,
  moveText,
  movesText,
  savedStartAndTurns,
  tookNoTurns,
  yourMoves,
} from './solveText';

/** What "Extra info" shows on the page of a solve. */
export interface ExtraInfo {
  facts: { name: string; value: string }[];
  /** Every move you made, step by step. */
  lines: MoveLine[];
  /** Above the moves: how they are written, or why there are none. */
  note?: string;
}

export interface MoveLine {
  /** The step; empty when the steps are not known. */
  name: string;
  /** The number of moves, and the hold. */
  about: string;
  moves: string[];
}

/** Turns `from` to `to` of the solve, written in the hold of the step they belong to. */
interface Part {
  name: string;
  from: number;
  to: number;
  frame: Frame;
  moves: string[];
  count: number;
}

export function extraInfo(solve: SavedSolve): ExtraInfo {
  const inspection = { name: 'Inspection', value: inspectionValue(solve) };
  if (solve.turns.length === 0) {
    const known = solve.inspection || solve.splits !== null;
    return {
      facts: known ? [inspection] : [],
      lines: [],
      note: solve.inspection ? undefined : (missingText(solve) ?? undefined),
    };
  }
  const parts = solveParts(solve);
  const asReported = parts ? null : reportedMoves(solve);
  const count = asReported ? asReported.length : parts!.reduce((sum, part) => sum + part.count, 0);
  const perSecond = { name: 'Moves per second', value: ((count * 1000) / solve.timeMs).toFixed(1) };
  return {
    facts: [
      inspection,
      { name: 'Moves', value: String(count) },
      ...(solve.timeMs > 0 ? [perSecond] : []),
    ],
    lines: asReported
      ? [{ name: '', about: movesText(count), moves: asReported }]
      : withTries(parts!).map(({ name, count, frame, moves }) => ({
          name,
          about: `${movesText(count)}, ${inFront(frame)}`,
          moves,
        })),
    note: asReported ? 'Written with white on top, green in front' : undefined,
  };
}

function inspectionValue({ inspection, inspectionMs }: SavedSolve): string {
  if (!inspection) return 'off';
  return inspectionMs === null ? 'on' : `${formatTime(inspectionMs)} s`;
}

/** The cube's own faces: white on top, green in front. */
const AS_REPORTED: Frame = { U: 'U', D: 'D', F: 'F', B: 'B', R: 'R', L: 'L' };

/** All moves as the cube reported them, for a solve whose steps are not known. */
function reportedMoves(solve: SavedSolve): string[] {
  const turns = solve.turns.flatMap(({ turn }) => parseFaceTurn(turn) ?? []);
  // A turn we can't read: the texts as they were saved.
  if (turns.length < solve.turns.length) return solve.turns.map(({ turn }) => turn);
  return groupMoves(turns).map((move) => moveText(move, AS_REPORTED));
}

/**
 * The steps of the solve in order, which together have every turn: the cross, the pairs and the
 * looks as the solve page writes them, and the turns between them that belong to none. Null when
 * the turns can't be followed.
 */
function solveParts(solve: SavedSolve): Part[] | null {
  const saved = savedStartAndTurns(solve);
  if (!saved || !solve.splits) return null;
  const part = (name: string, from: number, to: number, frame: Frame): Part => {
    const moves = yourMoves(solve, from, to, frame);
    return { name, from, to, frame, moves, count: moves.length };
  };

  const steps: Part[] = [];
  const cross = crossReviewOf(solve);
  if (cross) steps.push(part('Cross', 0, cross.crossTurn, CROSS_HOLD));
  f2lReviews(solve)?.forEach((review, i) => {
    if (tookNoTurns(review)) return;
    steps.push(part(pairName(i, review), review.fromTurn, review.toTurn, pairFrame(review.pair)));
  });
  for (const look of solve.lastLayer ?? []) {
    const yours = yourLookMoves(solve, look);
    if (yours) steps.push({ name: LOOK_NAMES[look.step].title, ...yours });
  }

  const nameAt = stepNames(saved);
  const parts: Part[] = [];
  /** The turns up to `end` that are in no step, one part for each name. */
  const fillUpTo = (end: number, frame: Frame) => {
    let from = (parts.at(-1)?.to ?? -1) + 1;
    for (let i = from; i <= end; i++) {
      if (i < end && nameAt(i + 1) === nameAt(i)) continue;
      const name = nameAt(i);
      const uTurns = saved.turns.slice(from, i + 1).every((turn) => turn.face === 'D');
      const lastTurn = name === PLL && parts.at(-1)?.name === PLL && uTurns;
      parts.push(part(lastTurn ? `${PLL}, last turn` : name, from, i, frame));
      from = i + 1;
    }
  };
  for (const step of steps) {
    fillUpTo(step.from - 1, step.frame);
    const from = (parts.at(-1)?.to ?? -1) + 1;
    if (step.to < from) continue;
    parts.push(step.from === from ? step : part(step.name, from, step.to, step.frame));
  }
  fillUpTo(saved.turns.length - 1, parts.at(-1)?.frame ?? CROSS_HOLD);
  return parts;
}

const PLL = LOOK_NAMES.pll.title;

/** The step that a turn belongs to by where the steps were first done. */
function stepNames({ start, turns }: NonNullable<ReturnType<typeof savedStartAndTurns>>) {
  const ends = solveEnds(start, turns, statesAfter(start, turns));
  const [cross, f2l, oll, pll] = ends.stages;
  const steps: [string, number | null][] = [
    ['Cross', cross],
    ['F2L', f2l],
    [LOOK_NAMES['oll-edges'].title, ends.ollEdges],
    [LOOK_NAMES['oll-corners'].title, oll],
    [PLL, pll],
  ];
  return (turn: number) =>
    steps.find(([, end]) => end === null || turn <= end)?.[0] ?? 'After the solve';
}

const TRIES = ['first', 'second', 'third', 'fourth', 'fifth'];

/** "PLL, first try" and "PLL, second try" for a step that is there more than once. */
function withTries(parts: Part[]): Part[] {
  const seen = new Map<string, number>();
  return parts.map((part) => {
    if (parts.filter(({ name }) => name === part.name).length === 1) return part;
    const n = seen.get(part.name) ?? 0;
    seen.set(part.name, n + 1);
    return { ...part, name: `${part.name}, ${TRIES[n] ?? `${n + 1}th`} try` };
  });
}
