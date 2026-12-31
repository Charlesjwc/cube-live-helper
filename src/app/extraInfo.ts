import { parseFaceTurn } from '../core/cube';
import { CROSS_HOLD } from '../core/cross';
import { pairFrame } from '../core/f2l';
import type { Frame } from '../core/moves';
import { ollEdgesDone } from '../core/stages';
import { groupMoves, statesAfter } from '../core/timing';
import type { SavedSolve } from '../data/solve';
import { LOOK_NAMES, yourLookMoves } from './reviewLastLayer';
import { inFront } from './reviewMain';
import { missingText } from './solveReview';
import { pairName } from './reviewPairs';
import { moveText, savedStartAndTurns, tookNoTurns, yourMoves } from './solveFacts';
import { STAGE_NAMES, inspectionText } from './solveText';
import { crossOf, failedLook, pairsOf, stepTries, type StepTry } from './solveTries';
import { ORDINALS, turnsText } from './words';

/** What "Extra info" shows on the page of a solve. */
export interface ExtraInfo {
  facts: { name: string; value: string }[];
  /** Every move you made, step by step. */
  lines: MoveLine[];
  /** Above the moves: how they are written, or why there are none. */
  note?: string;
}

interface MoveLine {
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
  /** The try it is in, as an index in the tries of the solve. */
  nth: number;
}

export function extraInfo(solve: SavedSolve): ExtraInfo {
  const inspection = { name: 'Inspection', value: inspectionText(solve) };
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
  const perSecond = { name: 'Turns per second', value: ((count * 1000) / solve.timeMs).toFixed(1) };
  return {
    facts: [
      inspection,
      { name: 'Turns', value: String(count) },
      ...(solve.timeMs > 0 ? [perSecond] : []),
    ],
    lines: asReported
      ? [{ name: '', about: turnsText(count), moves: asReported }]
      : withTries(parts!).map(({ name, count, frame, moves }) => ({
          name,
          about: `${turnsText(count)}, ${inFront(frame)}`,
          moves,
        })),
    note: asReported ? 'Written with white on top, green in front' : undefined,
  };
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
  const part = (name: string, from: number, to: number, frame: Frame, nth: number): Part => {
    const moves = yourMoves(solve, from, to, frame);
    return { name, from, to, frame, moves, count: moves.length, nth };
  };

  const tries = stepTries(solve);
  const steps: Part[] = tries.flatMap((t, nth) => {
    const cross = t.stage === 'cross' && crossOf(solve, t);
    // A cross done again: also the turns that broke it.
    if (cross) return [part('Cross', t.range!.from, cross.to, CROSS_HOLD, nth)];
    if (t.stage === 'f2l') {
      return pairsOf(solve, t)
        .filter(({ review }) => !tookNoTurns(review))
        .map(({ index, review }) => {
          const { pair, fromTurn, toTurn } = review;
          return part(pairName(index, review), fromTurn, toTurn, pairFrame(pair), nth);
        });
    }
    return t.looks.flatMap((look) => {
      const yours = yourLookMoves(solve, look);
      const failed = look === failedLook(t);
      return yours ? [{ name: LOOK_NAMES[look.step].title + mistake(failed), ...yours, nth }] : [];
    });
  });
  steps.sort((a, b) => a.from - b.from);

  const nameAt = stepNames(saved, tries);
  const parts: Part[] = [];
  /** The turns up to `end` that are in no step, one part for each name. */
  const fillUpTo = (end: number, frame: Frame) => {
    let from = (parts.at(-1)?.to ?? -1) + 1;
    for (let i = from; i <= end; i++) {
      const { name, nth } = nameAt(i);
      const next = i < end ? nameAt(i + 1) : null;
      if (next?.name === name && next.nth === nth) continue;
      const uTurns = saved.turns.slice(from, i + 1).every((turn) => turn.face === 'D');
      const before = parts.at(-1);
      const lastTurn = name === PLL && before?.name === PLL && before.nth === nth && uTurns;
      parts.push(part(lastTurn ? `${PLL}, last turn` : name, from, i, frame, nth));
      from = i + 1;
    }
  };
  for (const step of steps) {
    fillUpTo(step.from - 1, step.frame);
    const from = (parts.at(-1)?.to ?? -1) + 1;
    if (step.to < from) continue;
    parts.push(step.from === from ? step : part(step.name, from, step.to, step.frame, step.nth));
  }
  fillUpTo(saved.turns.length - 1, parts.at(-1)?.frame ?? CROSS_HOLD);
  return parts;
}

const PLL = LOOK_NAMES.pll.title;

const mistake = (failed: boolean) => (failed ? ', mistake' : '');

/** The step that a turn belongs to, and which try that is. */
function stepNames(
  { start, turns }: NonNullable<ReturnType<typeof savedStartAndTurns>>,
  tries: StepTry[],
) {
  const states = statesAfter(start, turns);
  return (turn: number): { name: string; nth: number } => {
    const nth = tries.findIndex(({ range }) => range && turn >= range.from && turn <= range.to);
    if (nth < 0) return { name: 'After the solve', nth };
    const t = tries[nth];
    if (t.stage !== 'oll') return { name: STAGE_NAMES[t.stage] + mistake(t.mistake), nth };
    // The turn that finishes the edges is still theirs.
    const before = [start, ...states].slice(t.range!.from, turn + 1);
    const step = before.some(ollEdgesDone) ? 'oll-corners' : 'oll-edges';
    const part = t.parts.find((p) => p.part === (step === 'oll-edges' ? 'ollEdges' : 'ollCorners'));
    return { name: LOOK_NAMES[step].title + mistake(part?.failed ?? false), nth };
  };
}

/** "OLL corners, first try" and "OLL corners, second try" for a step twice in one try. */
function withTries(parts: Part[]): Part[] {
  return parts.map((part) => {
    const same = parts.filter(({ name, nth }) => name === part.name && nth === part.nth);
    if (same.length === 1) return part;
    const n = same.indexOf(part);
    return { ...part, name: `${part.name}, ${ORDINALS[n] ?? `${n + 1}th`} try` };
  });
}
